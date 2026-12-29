// Zero-dependency, dormant-by-default live Lookdev & Fighting-Game Inspector
// for Shimu web hosts. Allocates zero DOM nodes and runs zero RAF loops until
// toggled via F9 (configurable) or opened with ?devtools=1.

export const GRADE_SPECS = Object.freeze([
  Object.freeze({ key: 'exposure', label: 'Exposure', min: 0.4, max: 2.2, step: 0.01, def: 1.12 }),
  Object.freeze({ key: 'contrast', label: 'Contrast', min: 0.6, max: 1.6, step: 0.01, def: 1.14 }),
  Object.freeze({ key: 'saturation', label: 'Saturation', min: 0.0, max: 1.8, step: 0.01, def: 1.16 }),
  Object.freeze({ key: 'bloomThreshold', label: 'Bloom Threshold', min: 0.2, max: 2.0, step: 0.01, def: 0.92 }),
  Object.freeze({ key: 'bloomStrength', label: 'Bloom Strength', min: 0.0, max: 1.2, step: 0.01, def: 0.44 }),
  Object.freeze({ key: 'vignette', label: 'Vignette', min: 0.0, max: 0.8, step: 0.01, def: 0.24 }),
  Object.freeze({ key: 'fogDensity', label: 'Fog Density', min: 0.0, max: 0.15, step: 0.002, def: 0.024 }),
  Object.freeze({ key: 'ambientIntensity', label: 'Ambient Intensity', min: 0.0, max: 2.0, step: 0.01, def: 0.38 }),
  Object.freeze({ key: 'rimGain', label: 'Rim Gain', min: 0.0, max: 3.0, step: 0.02, def: 1.25 }),
]);

export const MOOD_PRESETS = Object.freeze({
  Foundry: Object.freeze({
    exposure: 1.12, contrast: 1.14, saturation: 1.16,
    bloomThreshold: 0.92, bloomStrength: 0.44, vignette: 0.24,
    fogDensity: 0.024, ambientIntensity: 0.38, rimGain: 1.25,
  }),
  Eclipse: Object.freeze({
    exposure: 0.96, contrast: 1.26, saturation: 1.22,
    bloomThreshold: 0.78, bloomStrength: 0.62, vignette: 0.42,
    fogDensity: 0.042, ambientIntensity: 0.20, rimGain: 1.85,
  }),
  Dojo: Object.freeze({
    exposure: 1.18, contrast: 1.06, saturation: 1.04,
    bloomThreshold: 1.08, bloomStrength: 0.26, vignette: 0.16,
    fogDensity: 0.012, ambientIntensity: 0.58, rimGain: 0.95,
  }),
  Dusk: Object.freeze({
    exposure: 1.04, contrast: 1.16, saturation: 1.18,
    bloomThreshold: 0.86, bloomStrength: 0.48, vignette: 0.32,
    fogDensity: 0.032, ambientIntensity: 0.30, rimGain: 1.45,
  }),
});

export function defaultGrade() {
  const g = {};
  for (let i = 0; i < GRADE_SPECS.length; i++) g[GRADE_SPECS[i].key] = GRADE_SPECS[i].def;
  return g;
}

function clampGradeValue(spec, v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return spec.def;
  return Math.max(spec.min, Math.min(spec.max, n));
}

function fmtF32(v) {
  const n = Number(v);
  return `${(Number.isFinite(n) ? n : 0).toFixed(3)}f32`;
}

export function formatKudaLookdevPreset(grade = {}, name = 'CUSTOM') {
  const g = { ...defaultGrade(), ...grade };
  return [
    `// Preset: ${name}`,
    'LookdevGrade.{',
    `    exposure: ${fmtF32(g.exposure)},`,
    `    contrast: ${fmtF32(g.contrast)},`,
    `    saturation: ${fmtF32(g.saturation)},`,
    `    bloom_thresh: ${fmtF32(g.bloomThreshold)},`,
    `    bloom_strength: ${fmtF32(g.bloomStrength)},`,
    `    vignette: ${fmtF32(g.vignette)},`,
    `    fog_density: ${fmtF32(g.fogDensity)},`,
    `    env_intensity: ${fmtF32(g.ambientIntensity)},`,
    `    rim_gain: ${fmtF32(g.rimGain)},`,
    '}',
  ].join('\n');
}

function shouldAutoOpen(search) {
  if (!search) return false;
  try {
    return new URLSearchParams(search).get('devtools') === '1';
  } catch {
    return String(search).includes('devtools=1');
  }
}

export function createDevTools(options = {}) {
  const {
    canvas = null,
    initialGrade = null,
    onGradeChange = null,
    onCommand = null,
    hotkey = 'F9',
    doc = globalThis.document || null,
    win = globalThis.window || null,
    nav = globalThis.navigator || null,
    mount = doc?.body || null,
    search = win?.location?.search ?? globalThis.location?.search ?? '',
  } = options;

  const grade = defaultGrade();
  if (initialGrade) {
    for (let i = 0; i < GRADE_SPECS.length; i++) {
      const s = GRADE_SPECS[i];
      if (s.key in initialGrade) grade[s.key] = clampGradeValue(s, initialGrade[s.key]);
    }
  }

  const abort = new AbortController();
  const { signal } = abort;
  const frameBuf = new Float32Array(60);
  const sortBuf = new Float32Array(60);
  const sliderEls = new Map();
  const valueEls = new Map();

  let frameIdx = 0;
  let frameCount = 0;
  let open = false;
  let disposed = false;
  let paused = false;
  let timeScale = 1.0;
  let activeMood = 'Custom';
  let panel = null;
  let telemetryEl = null;
  let pauseBtn = null;
  let copyStatusEl = null;

  const emitGrade = () => {
    try { onGradeChange?.({ ...grade }, activeMood); } catch {}
  };

  const emitCmd = (cmd) => {
    try { onCommand?.(cmd); } catch {}
  };

  const syncSliders = () => {
    for (let i = 0; i < GRADE_SPECS.length; i++) {
      const s = GRADE_SPECS[i];
      const v = grade[s.key];
      const input = sliderEls.get(s.key);
      if (input) input.value = String(v);
      const out = valueEls.get(s.key);
      if (out) out.textContent = v.toFixed(s.step < 0.01 ? 3 : 2);
    }
  };

  const getTelemetry = () => {
    const n = frameCount;
    if (n === 0) return { frames: 0, avgMs: 0, maxMs: 0, p95Ms: 0, fps: 0 };
    let sum = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      const v = frameBuf[i];
      sum += v;
      if (v > max) max = v;
      sortBuf[i] = v;
    }
    sortBuf.subarray(0, n).sort();
    const avgMs = sum / n;
    const p95Ms = sortBuf[Math.min(n - 1, Math.floor(n * 0.95))];
    return { frames: n, avgMs, maxMs: max, p95Ms, fps: avgMs > 0 ? 1000 / avgMs : 0 };
  };

  const updateTelemetryDOM = () => {
    if (!open || !telemetryEl) return;
    const t = getTelemetry();
    telemetryEl.textContent = t.frames > 0
      ? `${t.fps.toFixed(1)} fps · avg ${t.avgMs.toFixed(2)}ms · p95 ${t.p95Ms.toFixed(2)}ms · max ${t.maxMs.toFixed(2)}ms`
      : 'No frame samples yet';
  };

  const setGradeValue = (key, raw) => {
    const spec = GRADE_SPECS.find((s) => s.key === key);
    if (!spec) return;
    grade[key] = clampGradeValue(spec, raw);
    activeMood = 'Custom';
    syncSliders();
    emitGrade();
  };

  const applyMood = (name) => {
    const preset = MOOD_PRESETS[name];
    if (!preset) return false;
    for (let i = 0; i < GRADE_SPECS.length; i++) {
      const s = GRADE_SPECS[i];
      grade[s.key] = clampGradeValue(s, preset[s.key]);
    }
    activeMood = name;
    syncSliders();
    emitGrade();
    return true;
  };

  const copyPreset = async () => {
    const text = formatKudaLookdevPreset(grade, activeMood);
    let copied = false;
    try {
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        copied = true;
      }
    } catch {}
    if (copyStatusEl) copyStatusEl.textContent = copied ? 'Copied' : 'Ready';
    emitCmd({ type: 'copy', text, copied });
    return text;
  };

  const togglePause = () => {
    paused = !paused;
    if (pauseBtn) pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    emitCmd({ type: 'pause', paused });
    return paused;
  };

  const stepFrame = () => {
    emitCmd({ type: 'step', frames: 1 });
  };

  const setTimeScale = (scale) => {
    const n = Number(scale);
    if (!Number.isFinite(n) || n <= 0) return timeScale;
    timeScale = n;
    emitCmd({ type: 'timescale', scale: timeScale });
    return timeScale;
  };

  const buildPanel = () => {
    if (panel || !doc || !mount) return;
    panel = doc.createElement('aside');
    panel.className = 'shimu-devtools';
    panel.setAttribute?.('data-shimu-devtools', 'true');
    if (panel.style) {
      Object.assign(panel.style, {
        position: 'fixed', top: '12px', right: '12px', width: '272px', zIndex: '9999',
        padding: '10px', borderRadius: '8px', background: 'rgba(10, 12, 18, 0.90)',
        color: '#e8edf5', font: '12px/1.35 ui-monospace, SFMono-Regular, monospace',
        border: '1px solid rgba(255, 180, 90, 0.35)', boxShadow: '0 8px 28px rgba(0,0,0,0.5)',
      });
    }

    const header = doc.createElement('div');
    if (header.style) Object.assign(header.style, { display: 'flex', justifyContent: 'space-between', marginBottom: '6px' });
    const title = doc.createElement('strong');
    title.textContent = 'SHIMU LOOKDEV';
    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.addEventListener?.('click', () => setOpen(false), { signal });
    header.append?.(title, closeBtn);
    panel.append?.(header);

    telemetryEl = doc.createElement('div');
    telemetryEl.setAttribute?.('data-devtools-telemetry', 'true');
    if (telemetryEl.style) Object.assign(telemetryEl.style, { fontSize: '11px', opacity: '0.82', marginBottom: '8px' });
    panel.append?.(telemetryEl);

    // Mood preset row.
    const moodRow = doc.createElement('div');
    if (moodRow.style) Object.assign(moodRow.style, { display: 'flex', gap: '4px', marginBottom: '8px', flexWrap: 'wrap' });
    for (const name of Object.keys(MOOD_PRESETS)) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute?.('data-mood', name);
      b.addEventListener?.('click', () => applyMood(name), { signal });
      moodRow.append?.(b);
    }
    panel.append?.(moodRow);

    // Live grade sliders.
    for (let i = 0; i < GRADE_SPECS.length; i++) {
      const s = GRADE_SPECS[i];
      const row = doc.createElement('label');
      if (row.style) Object.assign(row.style, { display: 'grid', gridTemplateColumns: '1fr 44px', gap: '2px 6px', marginBottom: '4px' });
      const lbl = doc.createElement('span');
      lbl.textContent = s.label;
      const val = doc.createElement('span');
      val.textContent = grade[s.key].toFixed(s.step < 0.01 ? 3 : 2);
      const input = doc.createElement('input');
      input.type = 'range';
      input.min = String(s.min);
      input.max = String(s.max);
      input.step = String(s.step);
      input.value = String(grade[s.key]);
      input.setAttribute?.('data-grade', s.key);
      if (input.style) input.style.gridColumn = '1 / span 2';
      input.addEventListener?.('input', (e) => setGradeValue(s.key, e.target?.value ?? input.value), { signal });
      sliderEls.set(s.key, input);
      valueEls.set(s.key, val);
      row.append?.(lbl, val, input);
      panel.append?.(row);
    }

    // Transport bar.
    const bar = doc.createElement('div');
    if (bar.style) Object.assign(bar.style, { display: 'flex', gap: '4px', marginTop: '8px', flexWrap: 'wrap' });
    pauseBtn = doc.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    pauseBtn.setAttribute?.('data-cmd', 'pause');
    pauseBtn.addEventListener?.('click', togglePause, { signal });
    const stepBtn = doc.createElement('button');
    stepBtn.type = 'button';
    stepBtn.textContent = '+1f';
    stepBtn.setAttribute?.('data-cmd', 'step');
    stepBtn.addEventListener?.('click', stepFrame, { signal });
    bar.append?.(pauseBtn, stepBtn);
    for (const scale of [0.25, 0.5, 1.0]) {
      const sb = doc.createElement('button');
      sb.type = 'button';
      sb.textContent = `${scale}x`;
      sb.setAttribute?.('data-timescale', String(scale));
      sb.addEventListener?.('click', () => setTimeScale(scale), { signal });
      bar.append?.(sb);
    }
    panel.append?.(bar);

    // Copy Kuda Preset button.
    const copyRow = doc.createElement('div');
    if (copyRow.style) Object.assign(copyRow.style, { display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px' });
    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Copy Kuda Preset';
    copyBtn.setAttribute?.('data-cmd', 'copy');
    copyBtn.addEventListener?.('click', () => { copyPreset(); }, { signal });
    copyStatusEl = doc.createElement('span');
    copyStatusEl.setAttribute?.('data-copy-status', 'true');
    copyRow.append?.(copyBtn, copyStatusEl);
    panel.append?.(copyRow);

    mount.append?.(panel);
    if (canvas?.setAttribute) canvas.setAttribute('data-devtools-open', 'true');
    updateTelemetryDOM();
  };

  const setOpen = (next) => {
    if (disposed) return false;
    open = !!next;
    if (open) {
      buildPanel();
      if (panel) panel.hidden = false;
      if (canvas?.setAttribute) canvas.setAttribute('data-devtools-open', 'true');
      updateTelemetryDOM();
    } else if (panel) {
      panel.hidden = true;
      if (canvas?.setAttribute) canvas.setAttribute('data-devtools-open', 'false');
    }
    return open;
  };

  if (doc?.addEventListener && hotkey) {
    doc.addEventListener('keydown', (e) => {
      if (disposed || e?.repeat) return;
      if (e?.code === hotkey || e?.key === hotkey) {
        e.preventDefault?.();
        setOpen(!open);
      }
    }, { signal });
  }

  if (shouldAutoOpen(search)) setOpen(true);

  const dispose = () => {
    if (disposed) return;
    if (open) canvas?.setAttribute?.('data-devtools-open', 'false');
    disposed = true;
    abort.abort();
    panel?.remove?.();
    panel = null;
    telemetryEl = null;
    pauseBtn = null;
    copyStatusEl = null;
    sliderEls.clear();
    valueEls.clear();
    open = false;
  };

  return {
    isOpen: () => open,
    setOpen,
    toggle: () => setOpen(!open),
    getGrade: () => ({ ...grade }),
    setGradeValue,
    applyMood,
    copyPreset,
    togglePause,
    stepFrame,
    setTimeScale,
    recordFrame(ms) {
      if (!open || disposed) return;
      const v = Number(ms);
      if (!Number.isFinite(v) || v < 0) return;
      frameBuf[frameIdx] = v;
      frameIdx = (frameIdx + 1) % 60;
      if (frameCount < 60) frameCount++;
      updateTelemetryDOM();
    },
    getTelemetry,
    dispose,
  };
}
