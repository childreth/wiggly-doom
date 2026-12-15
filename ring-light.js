// A warm screen border doubles as a fill light. Meter the unmodified camera
// frame, so the game's masks, flashes and background never affect the reading.
export function setupRingLight(video) {
  const ring = document.getElementById('ring-light');
  const panel = document.getElementById('light-panel');
  const status = document.getElementById('light-state');
  const power = document.getElementById('light-power');
  const note = document.getElementById('light-note');
  const level = document.getElementById('light-level');
  const meter = document.createElement('canvas');
  meter.width = 24;
  meter.height = 18;
  const ctx = meter.getContext('2d', { willReadFrequently: true });
  let mode;
  let autoLevel = 0;
  let mean = null;
  let nextSample = 0;
  let lastFace = null;
  let lastSeen = 0;

  function render() {
    const ceiling = Number(power.value) / 100;
    const intensity = mode === 'auto' ? autoLevel * ceiling : mode === 'on' ? ceiling : 0;
    const percent = Math.round(intensity * 100);
    ring.style.opacity = String(intensity);
    document.body.classList.toggle('lit', percent > 0);
    status.textContent = mode === 'auto' ? (percent ? `Auto ${percent}%` : 'Auto')
      : mode === 'on' ? `${percent}%` : 'Off';
    level.hidden = mode === 'off';
    document.getElementById('light-level-title').textContent = mode === 'auto' ? 'Max brightness' : 'Brightness';
    level.querySelector('output').value = power.value + '%';
    note.textContent = mode === 'off' ? 'Screen light is off.'
      : mode === 'on' ? 'Keeps the screen edges lit at a steady level.'
      : mean === null ? 'Start the camera to adjust the light automatically.'
      : percent ? 'Adjusting to the light on your face.' : 'Enough light detected. Standing by.';
  }

  function reset() {
    autoLevel = 0;
    mean = lastFace = null;
    nextSample = 0;
    render();
  }

  function selectMode() {
    mode = panel.querySelector('input:checked').value;
    reset();
  }
  panel.querySelector('.light-modes').addEventListener('change', selectMode);
  power.addEventListener('input', render);
  video.addEventListener('emptied', reset);
  video.addEventListener('ended', reset);
  document.addEventListener('pointerdown', e => {
    if (panel.open && !panel.contains(e.target)) panel.open = false;
  });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      panel.open = false;
      panel.querySelector('summary').focus();
    }
  });
  selectMode();

  return function sampleLight(now, landmarks) {
    if (mode !== 'auto' || now < nextSample || !video.videoWidth || !video.videoHeight) return;
    nextSample = now + 250;
    // Keep the most recent face region through brief gaps, then look in the
    // center so Auto can help the detector acquire a face in a dark room.
    if (landmarks) {
      const a = landmarks[234], b = landmarks[454], top = landmarks[10], chin = landmarks[152];
      const w = Math.max(.06, Math.abs(b.x - a.x) * .64);
      const h = Math.max(.08, Math.abs(chin.y - top.y) * .6);
      lastFace = { x:(a.x + b.x - w)/2, y:(top.y + chin.y - h)/2, w, h };
      lastSeen = now;
    }
    const region = lastFace && now - lastSeen < 1500 ? lastFace : { x:.3, y:.22, w:.4, h:.56 };
    const x = Math.max(0, Math.min(1 - region.w, region.x));
    const y = Math.max(0, Math.min(1 - region.h, region.y));
    let pixels;
    try {
      ctx.drawImage(video, x * video.videoWidth, y * video.videoHeight,
        region.w * video.videoWidth, region.h * video.videoHeight, 0, 0, meter.width, meter.height);
      pixels = ctx.getImageData(0, 0, meter.width, meter.height).data;
    } catch {
      // A failed brightness read must never interrupt face detection.
      note.textContent = 'Auto unavailable. Choose On for a steady light.';
      return;
    }
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      sum += .2126 * pixels[i] + .7152 * pixels[i+1] + .0722 * pixels[i+2];
    }
    const luma = sum / (pixels.length / 4);
    const first = mean === null;
    mean = first ? luma : mean + (luma - mean) * .3;
    // Smooth the feedback from camera auto-exposure. Ignore small changes
    // and dim more slowly than we brighten to avoid pulsing near a threshold.
    const target = Math.min(1, Math.max(0, (118 - mean) / 76));
    const delta = target - autoLevel;
    if (!first && Math.abs(delta) < .06 && target !== 0 && target !== 1) return;
    if (!first && delta === 0) return;
    autoLevel += Math.max(-.10, Math.min(.18, delta));
    render();
  };
}
