'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const { TAU, LIMIT, wrap, preset, resample, analyze, twin, probability } = Quantum;
  const canvas = byId('weave');
  const editor = byId('disk');
  const select = byId('preset');
  const passes = byId('passes');
  const reference = byId('reference');
  const hint = byId('hint');
  const instruction = hint.textContent;
  const camera = { ...Weave.home };
  let loop = analyze(preset('Bloom'));
  let original = null;
  let scene;
  let spinning = false;
  let dragging = null;
  let drawing = null;
  let frame = null;
  let refine;
  let previousTime;

  for (const name of [...Quantum.names, 'Freehand', 'Phase twin']) {
    const option = new Option(name, name);
    option.disabled = !Quantum.names.includes(name);
    select.add(option);
  }
  select.value = 'Bloom';

  function disk(points, closed) {
    const ctx = editor.getContext('2d');
    const center = editor.width / 2, rim = center - 40;
    const pixel = ([x, y]) => [center + rim * x / LIMIT, center - rim * y / LIMIT];
    ctx.clearRect(0, 0, editor.width, editor.height);
    ctx.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(center, center, rim * i / 4, 0, TAU);
      ctx.strokeStyle = i === 4 ? '#46536e' : '#26334a';
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const angle = TAU * i / 48;
      const tick = i % 12 === 0 ? 0 : rim + 4;
      ctx.moveTo(center + tick * Math.cos(angle), center + tick * Math.sin(angle));
      ctx.lineTo(center + (rim + 12) * Math.cos(angle), center + (rim + 12) * Math.sin(angle));
    }
    ctx.strokeStyle = '#35445d';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a8b6cd';
    ctx.font = '23px Consolas, monospace';
    ctx.fillText('Im', center, 22);
    ctx.fillText('Re', editor.width - 19, center + 7);
    ctx.beginPath();
    ctx.moveTo(...pixel(points[0]));
    for (const point of points.slice(1)) ctx.lineTo(...pixel(point));
    if (closed) ctx.closePath();
    const gradient = ctx.createLinearGradient(65, 40, 570, 520);
    gradient.addColorStop(0, '#ff91c4');
    gradient.addColorStop(0.46, '#b29afa');
    gradient.addColorStop(1, '#4ff7e0');
    ctx.strokeStyle = gradient;
    ctx.shadowColor = '#7d85f0';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.shadowBlur = 0;
    const [sx, sy] = pixel(points[0]);
    ctx.beginPath();
    ctx.arc(sx, sy, 9, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    if (!closed || points.length < 3) return;
    const mid = Math.floor(points.length * 0.28);
    const [x, y] = pixel(points[mid]);
    const [u, v] = pixel(points[mid + 1]);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(v - y, u - x));
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-10, 12);
    ctx.fill();
    ctx.restore();
  }

  // Interactions use a smaller raster. The settled view and exports keep all fibers.
  function paint(target, width, height, lite) {
    const pixels = Weave.draw(scene, camera, width, height, lite);
    target.width = width;
    target.height = height;
    target.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  }

  function schedule(lite = false) {
    clearTimeout(refine);
    if (frame !== null) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(time => {
      frame = null;
      if (spinning) {
        if (previousTime) camera.yaw += Math.min(time - previousTime, 100) * 0.00032;
        previousTime = time;
      }
      const fast = lite || spinning || dragging !== null;
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = fast ? Math.min(1, 600 / width) : Math.min(1.6, 1550 / width, 1020 / height);
      paint(canvas, Math.round(width * ratio), Math.round(height * ratio), fast);
      if (spinning) schedule(true);
      else if (fast && !dragging) refine = setTimeout(() => schedule(), 135);
    });
  }

  function degrees(angle) {
    const value = angle * 360 / TAU;
    return (Math.abs(value) < 0.005 ? 0 : value).toFixed(2) + '°';
  }

  function refresh(fast = false) {
    const n = passes.valueAsNumber;
    const offset = reference.valueAsNumber * TAU / 360;
    const a = probability(loop.phase, offset, n);
    const percent = Math.round(a * 1000) / 10;
    byId('phase').textContent = degrees(wrap(n * loop.phase));
    byId('single').textContent = degrees(loop.phase) + ' per pass';
    byId('a').textContent = percent.toFixed(1) + '%';
    byId('b').textContent = (100 - percent).toFixed(1) + '%';
    byId('a-fill').style.width = percent + '%';
    byId('count').textContent = n;
    byId('angle').textContent = reference.value + '°';
    byId('twin').textContent = original ? 'Restore path' : 'Phase twin';
    scene = Weave.build(loop, n, offset);
    schedule(fast);
  }

  function setPath(next, name, note = instruction) {
    loop = next;
    select.value = name;
    hint.textContent = note;
    disk(loop.points, true);
    refresh();
  }

  select.addEventListener('change', () => {
    original = null;
    setPath(analyze(preset(select.value)), select.value);
  });
  byId('reverse').addEventListener('click', () => {
    const points = [loop.points[0], ...loop.points.slice(1).reverse()];
    setPath(analyze(points), select.value, 'Direction reversed. The geometric phase changes sign.');
  });
  byId('twin').addEventListener('click', () => {
    if (original) {
      const saved = original;
      original = null;
      setPath(saved.loop, saved.name);
    } else {
      original = { loop, name: select.value };
      const note = Math.abs(loop.phase) < 1e-12
        ? 'The two lobes cancel. Both paths have zero phase.'
        : 'The new path has the same phase and detector probabilities.';
      setPath(analyze(twin(loop.phase)), 'Phase twin', note);
    }
  });
  for (const slider of [passes, reference]) {
    slider.addEventListener('input', () => refresh(true));
  }

  function sample(event) {
    const rect = editor.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * editor.width / 280;
    const y = (0.5 - (event.clientY - rect.top) / rect.height) * editor.height / 280;
    const scale = LIMIT / Math.max(1, Math.hypot(x, y));
    return [x * scale, y * scale];
  }

  editor.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drawing) return;
    editor.setPointerCapture(event.pointerId);
    drawing = { id: event.pointerId, points: [sample(event)] };
    disk(drawing.points, false);
    hint.textContent = 'Release to join the ends.';
  });
  editor.addEventListener('pointermove', event => {
    if (drawing?.id !== event.pointerId) return;
    const [x, y] = sample(event);
    const [u, v] = drawing.points.at(-1);
    if (Math.hypot(x - u, y - v) < 0.009) return;
    drawing.points.push([x, y]);
    disk(drawing.points, false);
  });
  editor.addEventListener('pointerup', event => {
    if (drawing?.id !== event.pointerId) return;
    const stroke = drawing.points;
    drawing = null;
    try {
      const next = analyze(resample(stroke));
      original = null;
      setPath(next, 'Freehand');
    } catch (error) {
      hint.textContent = error.message;
      disk(loop.points, true);
    }
  });
  editor.addEventListener('lostpointercapture', () => {
    if (drawing) {
      drawing = null;
      disk(loop.points, true);
      hint.textContent = instruction;
    }
  });

  function spin(active) {
    spinning = active;
    previousTime = null;
    byId('spin').setAttribute('aria-pressed', String(active));
    byId('spin').textContent = active ? 'Pause' : 'Spin';
    schedule();
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || dragging) return;
    canvas.setPointerCapture(event.pointerId);
    dragging = { x: event.clientX, y: event.clientY, id: event.pointerId };
    spin(false);
  });
  canvas.addEventListener('pointermove', event => {
    if (dragging?.id !== event.pointerId) return;
    camera.yaw += (event.clientX - dragging.x) * 0.009;
    camera.pitch += (event.clientY - dragging.y) * 0.009;
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    schedule(true);
  });
  canvas.addEventListener('lostpointercapture', () => {
    dragging = null;
    schedule();
  });
  canvas.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    spin(false);
    if (event.key === 'ArrowLeft') camera.yaw -= 0.12;
    if (event.key === 'ArrowRight') camera.yaw += 0.12;
    if (event.key === 'ArrowUp') camera.pitch -= 0.12;
    if (event.key === 'ArrowDown') camera.pitch += 0.12;
    schedule(true);
  });
  byId('spin').addEventListener('click', () => spin(!spinning));
  byId('home').addEventListener('click', () => {
    Object.assign(camera, Weave.home);
    spin(false);
  });
  byId('help').addEventListener('click', () => byId('guide').showModal());
  byId('save').addEventListener('click', () => {
    const image = document.createElement('canvas');
    const button = byId('save');
    button.disabled = true;
    try {
      paint(image, 2400, 1800, false);
      image.toBlob(blob => {
        button.disabled = false;
        if (!blob) {
          hint.textContent = 'PNG export failed. Try again in another browser.';
          return;
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'quantum-loom.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }, 'image/png');
    } catch {
      button.disabled = false;
      hint.textContent = 'The browser could not allocate the export canvas.';
    }
  });

  setPath(loop, 'Bloom');
  new ResizeObserver(() => schedule()).observe(canvas);
})();
