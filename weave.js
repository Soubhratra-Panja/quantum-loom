/* The same additive light renderer runs in a browser and in the Node test suite. */
const Weave = (() => {
  'use strict';
  const Q = typeof module === 'undefined' ? Quantum : require('./model.js');
  const { TAU, project, rotate, probability } = Q;
  const home = { yaw: -0.62, pitch: 0.84 };
  const colors = [
    [0.05, 0.92, 0.86], [0.045, 0.39, 1], [0.37, 0.12, 1],
    [0.93, 0.16, 0.55], [1, 0.43, 0.13], [0.12, 0.94, 0.72],
  ];

  function tint(fraction) {
    const value = (fraction % 1) * colors.length;
    const i = Math.floor(value);
    const blend = value - i;
    return colors[i].map((c, k) => c + (colors[(i + 1) % colors.length][k] - c) * blend);
  }

  function build(loop, passes, reference) {
    const rings = [];
    const segments = 160;
    const weights = Array.from({ length: segments }, (_, j) =>
      0.24 + 0.76 * probability(loop.phase, reference + TAU * j / segments, passes));
    for (let i = 0; i < loop.states.length; i++) {
      const state = loop.states[i];
      const circle = Array.from({ length: segments }, (_, j) =>
        project(rotate(state, TAU * j / segments)));
      rings.push({ circle, color: tint(i / loop.states.length + 0.035) });
    }
    const lift = [];
    for (let lap = 0; lap < passes; lap++) {
      loop.states.forEach((state, i) => {
        lift.push(project(rotate(state, loop.angles[i] + lap * loop.phase)));
      });
    }
    lift.push(project(rotate(loop.states[0], passes * loop.phase)));
    return { rings, weights, lift };
  }

  // A bilinear splat keeps very fine filaments visible between pixels.
  function draw(scene, camera, width, height, lite = false) {
    const stride = width * 3;
    const light = new Float32Array(stride * height);
    const output = new Uint8ClampedArray(width * height * 4);
    const { rings, weights, lift } = scene;
    const yawCos = Math.cos(camera.yaw);
    const yawSin = Math.sin(camera.yaw);
    const pitchCos = Math.cos(camera.pitch);
    const pitchSin = Math.sin(camera.pitch);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    let back = Infinity, front = -Infinity;

    function view([x, y, z]) {
      const u = yawCos * x - yawSin * y;
      const v = yawSin * x + yawCos * y;
      const h = pitchCos * v + pitchSin * z;
      const depth = -pitchSin * v + pitchCos * z;
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, h);
      bottom = Math.max(bottom, h);
      back = Math.min(back, depth);
      front = Math.max(front, depth);
      return [u, h, depth];
    }

    const mesh = rings.map(ring => ring.circle.map(view));
    const thread = lift.map(view);
    const scale = Math.min(0.89 * width / (right - left), 0.84 * height / (bottom - top));
    const dx = width / 2 - scale * (left + right) / 2;
    const dy = height / 2 - scale * (top + bottom) / 2;
    function screen(point) {
      point[0] = dx + scale * point[0];
      point[1] = dy + scale * point[1];
      point[2] = 0.24 + 0.76 * ((point[2] - back) / Math.max(1e-10, front - back)) ** 2;
    }
    mesh.forEach(row => row.forEach(screen));
    thread.forEach(screen);

    function glow(index, color, power) {
      light[index] += color[0] * power;
      light[index + 1] += color[1] * power;
      light[index + 2] += color[2] * power;
    }

    function line(start, end, color, strength) {
      const x = start[0], y = start[1];
      const vx = end[0] - x, vy = end[1] - y;
      const length = Math.sqrt(vx * vx + vy * vy);
      const steps = Math.max(1, Math.ceil(length));
      const power = strength * length / steps;
      for (let i = 0; i < steps; i++) {
        const px = x + vx * i / steps, py = y + vy * i / steps;
        const ix = Math.floor(px), iy = Math.floor(py);
        if (ix < 0 || iy < 0 || ix >= width - 1 || iy >= height - 1) continue;
        const sx = px - ix, sy = py - iy;
        const offset = iy * stride + ix * 3;
        glow(offset, color, power * (1 - sx) * (1 - sy));
        glow(offset + 3, color, power * sx * (1 - sy));
        glow(offset + stride, color, power * (1 - sx) * sy);
        glow(offset + stride + 3, color, power * sx * sy);
      }
    }

    const density = Math.min(width, height) / 650;
    const step = lite ? 2 : 1;
    for (let i = 0; i < rings.length; i += step) {
      const row = mesh[i];
      const next = mesh[(i + step) % mesh.length];
      const color = rings[i].color;
      const accent = i % 12 === 0 ? 1.85 : 1;
      for (let j = 0; j < row.length; j++) {
        const power = weights[j] * row[j][2] * density;
        line(row[j], row[(j + 1) % row.length], color, accent * step * 0.93 * power);
        if (j % 4 === 0) line(row[j], next[j], color, power * 0.55);
      }
    }

    const white = [0.86, 1, 0.98];
    const strokes = Math.max(1, Math.round(density * 1.5));
    for (let i = 1; i < thread.length; i++) {
      const a = thread[i - 1], b = thread[i];
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const length = Math.hypot(vx, vy) || 1;
      for (let k = 0; k < strokes; k++) {
        const normal = (k - (strokes - 1) / 2) / length;
        const offset = p => [p[0] - vy * normal, p[1] + vx * normal];
        line(offset(a), offset(b), white, 1.7 + a[2]);
      }
    }

    // Multi-scale bloom spreads each thread's light without blurring its core.
    const glowLayers = (lite ? [9] : [4, 18, 54]).map(size => {
      const block = Math.max(2, Math.round(size * density));
      const columns = Math.ceil(width / block) + 2;
      const rows = Math.ceil(height / block) + 2;
      const blurred = new Float32Array(columns * rows * 3);
      for (let y = 0; y < height; y++) {
        const row = (Math.floor(y / block) + 1) * columns;
        for (let x = 0; x < width; x++) {
          const index = 3 * (row + Math.floor(x / block) + 1);
          const source = 3 * (y * width + x);
          for (let c = 0; c < 3; c++) blurred[index + c] += light[source + c];
        }
      }
      return { block, columns, blurred, gain: (lite ? 0.72 : 0.34) / (block * block) };
    });

    for (const { block, columns, blurred, gain } of glowLayers) {
      for (let y = 0; y < height; y++) {
        const v = y / block + 0.5;
        const row = Math.floor(v), fy = v - row;
        for (let x = 0; x < width; x++) {
          const u = x / block + 0.5;
          const col = Math.floor(u), fx = u - col;
          const source = 3 * (row * columns + col);
          const target = 3 * (y * width + x);
          for (let c = 0; c < 3; c++) {
            const a = source + c, b = a + 3 * columns;
            const upper = blurred[a] * (1 - fx) + blurred[a + 3] * fx;
            const lower = blurred[b] * (1 - fx) + blurred[b + 3] * fx;
            light[target + c] += gain * (upper * (1 - fy) + lower * fy);
          }
        }
      }
    }

    const floor = [6, 10, 21];
    for (let i = 0; i < width * height; i++) {
      for (let c = 0; c < 3; c++) {
        const power = light[i * 3 + c];
        output[i * 4 + c] = floor[c] + (255 - floor[c]) * power / (power + 0.57);
      }
      output[i * 4 + 3] = 255;
    }
    return output;
  }
  return { build, draw, home };
})();

if (typeof module !== 'undefined') module.exports = Weave;
