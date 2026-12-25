const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('./model.js');
const Weave = require('./weave.js');

test('the scan matches both traversal directions at all 361 reference angles', () => {
  const points = Q.preset('Bloom');
  const forward = Q.analyze(points);
  const reverse = Q.analyze(points.reverse());
  const { samples, best } = Q.directionScan(forward.phase, 3);
  assert.equal(samples.length, 361);
  const peak = samples[best + 180];
  for (const sample of samples) {
    const ref = sample.degrees * Math.PI / 180;
    close(sample.forward, Q.probability(forward.phase, ref, 3));
    close(sample.reverse, Q.probability(reverse.phase, ref, 3));
    assert.ok(peak.forward - peak.reverse >= Math.abs(sample.forward - sample.reverse) - 1e-12);
  }
});

test('whole and half turns make the directions indistinguishable', () => {
  for (const [phase, passes] of [[0, 1], [Math.PI / 2, 2], [-Math.PI / 3, 6]]) {
    const { samples, best } = Q.directionScan(phase, passes);
    assert.equal(best, null);
    for (const point of samples) close(point.forward, point.reverse);
  }
});

function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' differs from ' + expected);
}

test('the spherical octant has phase minus pi/4 and reversing flips its sign', () => {
  const r = Math.SQRT1_2;
  const points = [[0, 0], [r, 0], [0, r]];
  close(Q.analyze(points).phase, -Math.PI / 4);
  close(Q.analyze(points.reverse()).phase, Math.PI / 4);
});

test('independent phase choices at every vertex leave holonomy invariant', () => {
  const { phase, states } = Q.analyze(Q.preset('Bloom'));
  const gauged = states.map((point, i) => Q.rotate(point, 31 * Math.sin(i * 1.7)));
  close(Q.wrap(Q.transport(gauged).phase - phase), 0);
});

test('every transported neighbor has positive real overlap and zero imaginary part', () => {
  const { states, angles } = Q.analyze(Q.preset('Spindle'));
  for (let i = 0; i < states.length; i++) {
    const [a, b, c, d] = Q.rotate(states[i], angles[i]);
    const [e, f, g, h] = Q.rotate(states[(i + 1) % states.length], angles[i + 1]);
    close(a * f - b * e + c * h - d * g, 0);
    assert.ok(a * e + b * f + c * g + d * h > 0);
  }
});

test('all points on one Hopf fiber project to the same unit Bloch vector', () => {
  const state = Q.state([0.21, -0.46]);
  const expected = Q.bloch(state);
  close(Math.hypot(...expected), 1);
  for (let i = 0; i < 64; i++) {
    const spinor = Q.rotate(state, i * Q.TAU / 64);
    Q.bloch(spinor).forEach((component, k) => close(component, expected[k]));
    assert.ok(Q.project(spinor).every(Number.isFinite));
  }
});

test('all presets stay in the editor and Echo cancels its two lobes', () => {
  for (const name of Q.names) {
    const points = Q.preset(name);
    assert.ok(points.every(point => Math.hypot(...point) <= Q.LIMIT));
  }
  close(Q.analyze(Q.preset('Echo')).phase, 0);
});

test('a phase twin preserves the full interference scan, including the branch cut', () => {
  for (const phase of [0, 0.00001, -0.32, 1.9, -Math.PI, Math.PI]) {
    const twin = Q.analyze(Q.twin(phase));
    close(Q.wrap(twin.phase - phase), 0);
    for (let i = 1; i <= 8; i++) {
      close(Q.probability(twin.phase, i / 2, i), Q.probability(phase, i / 2, i));
    }
  }
});

test('equal and opposite reference phases give the expected port extrema', () => {
  close(Q.probability(-0.3, 0.6, 2), 1);
  close(Q.probability(-0.3, Math.PI + 0.6, 2), 0);
});

test('repeated input points are safe and degenerate or orthogonal paths fail clearly', () => {
  const path = Q.resample([[0, 0], [0, 0], [0.2, 0.5], [0.1, 0], [0, 0]]);
  assert.ok(Number.isFinite(Q.analyze(path).phase));
  assert.throws(() => Q.resample([[0, 0], [0, 0]]), /longer/);
  assert.throws(() => Q.state([1, 1]), /unit disk/);
  assert.throws(() => Q.analyze([[0, 0], [1, 0]]), /orthogonal/);
});

test('the renderer produces a nonblank opaque image and responds to the reference', () => {
  const loop = Q.analyze(Q.preset('Bloom'));
  const render = ref => Weave.draw(Weave.build(loop, 2, ref), Weave.home, 256, 192);
  const first = render(0);
  const second = render(Math.PI);
  let lit = 0, changed = 0;
  assert.equal(first.length, 256 * 192 * 4);
  for (let i = 0; i < first.length; i += 4) {
    if (first[i + 1] > 60) lit++;
    if (Math.abs(first[i + 1] - second[i + 1]) > 8) changed++;
    assert.equal(first[i + 3], 255);
  }
  assert.ok(lit > 1000 && changed > 500);
});
