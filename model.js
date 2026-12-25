/* Pure state geometry. Coordinates in the editor are the complex amplitude of |1>. */
const Quantum = (() => {
  'use strict';
  const TAU = Math.PI * 2;
  const LIMIT = 0.83;
  const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

  function state([x, y]) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x * x + y * y > 1) {
      throw new RangeError('The amplitude must lie in the unit disk.');
    }
    return [Math.sqrt(1 - x * x - y * y), 0, x, y];
  }

  function rotate([a, b, c, d], angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [a * cos - b * sin, a * sin + b * cos, c * cos - d * sin, c * sin + d * cos];
  }

  function bloch([a, b, c, d]) {
    return [2 * (a * c + b * d), 2 * (a * d - b * c), a * a + b * b - c * c - d * d];
  }

  // Parallel transport makes the overlap of each successive pair real and positive.
  function transport(states) {
    if (states.length < 2) throw new RangeError('Draw a longer path.');
    const angles = [0];
    for (let i = 0; i < states.length; i++) {
      const [a, b, c, d] = states[i];
      const [e, f, g, h] = states[(i + 1) % states.length];
      const real = a * e + b * f + c * g + d * h;
      const imag = a * f - b * e + c * h - d * g;
      if (Math.hypot(real, imag) < 1e-10) {
        throw new RangeError('Adjacent orthogonal states have no unique phase connection.');
      }
      angles.push(angles[i] - Math.atan2(imag, real));
    }
    return { angles, phase: wrap(angles.at(-1)) };
  }

  function probability(phase, reference, passes = 1) {
    return (1 + Math.cos(passes * phase + reference)) / 2;
  }

  function directionScan(phase, passes) {
    const samples = Array.from({ length: 361 }, (_, i) => {
      const degrees = i - 180;
      const offset = degrees * TAU / 360;
      return {
        degrees,
        forward: probability(phase, offset, passes),
        reverse: probability(-phase, offset, passes),
      };
    });
    // Forward minus reverse is -sin(nγ) sin(δ). Prefer a brighter forward port.
    const contrast = Math.sin(passes * phase);
    const best = Math.abs(contrast) < 1e-12 ? null : -Math.sign(contrast) * 90;
    return { samples, best };
  }

  // Stereographic projection from the real |1> axis, outside our editable patch.
  function project([a, b, c, d]) {
    return [a / (1 - c), b / (1 - c), d / (1 - c)];
  }

  function resample(points, count = 240) {
    const lengths = [0];
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      const [u, v] = points[(i + 1) % points.length];
      lengths.push(lengths[i] + Math.hypot(u - x, v - y));
    }
    const perimeter = lengths.at(-1);
    if (!Number.isFinite(perimeter) || perimeter < 0.08) throw new RangeError('Draw a longer path.');
    let edge = 0;
    return Array.from({ length: count }, (_, index) => {
      const position = perimeter * index / count;
      while (lengths[edge + 1] <= position) edge++;
      const u = (position - lengths[edge]) / (lengths[edge + 1] - lengths[edge]);
      const [x, y] = points[edge];
      const [x1, y1] = points[(edge + 1) % points.length];
      return [x + (x1 - x) * u, y + (y1 - y) * u];
    });
  }

  const shapes = {
    'Bloom': t => {
      const r = 0.55 + 0.22 * Math.cos(3 * t + 0.45);
      return [r * Math.cos(t), r * Math.sin(t)];
    },
    'Spindle': t => [0.72 * Math.cos(t), 0.42 * Math.sin(2 * t) + 0.12 * Math.sin(t)],
    'Orbit': t => [0.51 * Math.cos(t), 0.51 * Math.sin(t)],
    'Clover': t => [0.76 * Math.cos(2 * t) * Math.cos(t), 0.76 * Math.cos(2 * t) * Math.sin(t)],
    'Echo': t => [0.69 * Math.sin(t), 0.48 * Math.sin(2 * t)],
  };

  function preset(name) {
    return resample(Array.from({ length: 720 }, (_, i) => shapes[name](i * TAU / 720)));
  }

  function analyze(points) {
    const states = points.map(state);
    return { points, states, ...transport(states) };
  }

  // Solve arg(1 - r² + r² exp(i Δ)) = |γ| / N for the circle radius.
  function twin(phase, count = 240) {
    if (Math.abs(phase) < 1e-12) return preset('Echo').map(([x, y]) => [-y, x]);
    const delta = TAU / count;
    const step = Math.abs(phase) / count;
    const radius = Math.sqrt(Math.sin(step) / (Math.sin(step) + Math.sin(delta - step)));
    // A fixed unitary tilt also gives an already circular drawing a distinct twin.
    const cos = Math.cos(0.15), sin = Math.sin(0.15);
    return Array.from({ length: count }, (_, i) => {
      const t = -Math.sign(phase) * delta * i;
      const a = Math.sqrt(1 - radius * radius), x = radius * Math.cos(t), y = radius * Math.sin(t);
      const tilted = [a * cos - x * sin, -y * sin, a * sin + x * cos, y * cos];
      return rotate(tilted, -Math.atan2(tilted[1], tilted[0])).slice(2);
    });
  }

  return { TAU, LIMIT, wrap, state, rotate, bloch, transport, probability, directionScan, project,
    resample, preset, names: Object.keys(shapes), analyze, twin };
})();

if (typeof module !== 'undefined') module.exports = Quantum;
