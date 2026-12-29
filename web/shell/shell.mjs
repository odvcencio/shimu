// Thin, zero-game-logic Shimu Browser Shell booting a Kuda .wasm module and
// wiring keyboard/gamepad/resize/WebSocket, fixed-step rAF clamping, KST1 ->
// renderer, KDB1 -> applyKdb, 16-byte LE audio cues -> sink/worklet, and
// "SHSV"/"SHST" binary persistence -> storage.
import { applyKdb } from '../kdb/kdb.js';

export const STAGE_MAGIC_KST1 = 0x3154534b;
export const UI_MAGIC_KDB1 = 0x3142444b;
export const SAVE_MAGIC_SHSV = 0x56534853;
export const SETTINGS_MAGIC_SHST = 0x54534853;
export const AUDIO_RECORD_BYTES = 16;

export function decodeAudioCues16(bytes) {
  if (!bytes || bytes.byteLength < AUDIO_RECORD_BYTES) return [];
  const u8 = bytes instanceof Uint8Array
    ? bytes
    : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const out = [];
  for (let off = 0; off + AUDIO_RECORD_BYTES <= u8.byteLength; off += AUDIO_RECORD_BYTES) {
    // Matches audio/mixer/mixer.kd CueRecord16 wire layout (16B LE):
    // 0:code(u8), 1:bus(u8), 2:combo(u8), 3:char_id(u8),
    // 4:intensity_q1000(u16), 6:pan_q1000(i16), 8:depth_q1000(i16),
    // 10:flags(u16), 12:seq(u32).
    const intensityQ1000 = dv.getUint16(off + 4, true);
    const panQ1000 = dv.getInt16(off + 6, true);
    out.push({
      code: u8[off],
      bus: u8[off + 1],
      combo: u8[off + 2],
      charId: u8[off + 3],
      intensityQ1000,
      panQ1000,
      depthQ1000: dv.getInt16(off + 8, true),
      flags: dv.getUint16(off + 10, true),
      seq: dv.getUint32(off + 12, true),
      gain: intensityQ1000 / 1000,
      pan: panQ1000 / 1000,
    });
  }
  return out;
}

function toBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(str) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function saveEnvelope(storage, key, bytes, expectedMagic) {
  if (!storage || !key || !bytes || bytes.byteLength < 8) return false;
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (expectedMagic && dv.getUint32(0, true) !== expectedMagic) return false;
  try {
    storage.setItem(key, toBase64(u8));
    return true;
  } catch {
    return false;
  }
}

export function loadEnvelope(storage, key, expectedMagic) {
  if (!storage || !key) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const u8 = fromBase64(raw);
    if (u8.byteLength < 8) return null;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (expectedMagic && dv.getUint32(0, true) !== expectedMagic) return null;
    return u8;
  } catch {
    return null;
  }
}

export async function loadWasmModule(source, imports = {}, signal) {
  if (source instanceof WebAssembly.Module) {
    const inst = await WebAssembly.instantiate(source, imports);
    return inst.exports;
  }
  if (source instanceof Uint8Array || source instanceof ArrayBuffer) {
    const res = await WebAssembly.instantiate(source, imports);
    return (res.instance || res).exports;
  }
  const resp = await fetch(String(source), { signal });
  if (!resp.ok) throw new Error(`wasm fetch failed: ${resp.status}`);
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      const res = await WebAssembly.instantiateStreaming(resp.clone(), imports);
      return res.instance.exports;
    } catch {
      // Fall back to ArrayBuffer when server omits application/wasm.
    }
  }
  const buf = await resp.arrayBuffer();
  const res = await WebAssembly.instantiate(buf, imports);
  return res.instance.exports;
}

export async function createShimuShell(options = {}) {
  const {
    wasmSource,
    wasmImports = {},
    root = globalThis.document?.body || null,
    canvas = root?.querySelector?.('canvas') || null,
    renderer = null,
    audioSink = null,
    storage = globalThis.localStorage || null,
    wsUrl = '',
    stepHz = 60,
    maxDtSec = 0.05,
    maxSteps = 4,
    kdbFn = applyKdb,
    onStep = null,
    onExport = null,
    onWsMessage = null,
    onError = null,
  } = options;

  const doc = globalThis.document;
  const win = globalThis.window;
  const nav = globalThis.navigator;
  const raf = globalThis.requestAnimationFrame || ((cb) => setTimeout(() => cb(Date.now()), 16));
  const caf = globalThis.cancelAnimationFrame || ((id) => clearTimeout(id));
  const abort = new AbortController();
  const { signal } = abort;
  const fixedDt = 1 / Math.max(1, stepHz);
  const keys = new Set();

  let disposed = false;
  let paused = false;
  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let accum = 0;
  let frameCount = 0;
  let stepCount = 0;
  let ws = null;
  let ro = null;
  let exports = null;
  let lastAudioSeq = -1;

  if (wasmSource) exports = await loadWasmModule(wasmSource, wasmImports, signal);

  const samplePads = () => {
    try {
      const raw = nav?.getGamepads?.();
      if (!raw) return [];
      const out = [];
      for (let i = 0; i < raw.length; i++) {
        const p = raw[i];
        if (!p?.connected) continue;
        out.push({
          index: p.index ?? i,
          axes: p.axes ? Array.from(p.axes) : [],
          buttons: p.buttons ? Array.from(p.buttons, (b) => (typeof b === 'number' ? b : (b?.value ?? (b?.pressed ? 1 : 0)))) : [],
        });
      }
      return out;
    } catch {
      return [];
    }
  };

  const pumpOutputs = (out) => {
    if (!out) return;
    if (out.stageBytes?.byteLength >= 16 && renderer?.render) {
      const dv = new DataView(out.stageBytes.buffer, out.stageBytes.byteOffset, out.stageBytes.byteLength);
      if (dv.getUint32(0, true) === STAGE_MAGIC_KST1) {
        renderer.render({
          stageBytes: out.stageBytes,
          jointPalettes: out.jointPalettes || null,
          particles: out.particles || null,
          particleCount: out.particleCount || 0,
          dt: fixedDt,
        });
      }
    }
    if (out.kdbBytes?.byteLength >= 8 && root && typeof kdbFn === 'function') {
      const dv = new DataView(out.kdbBytes.buffer, out.kdbBytes.byteOffset, out.kdbBytes.byteLength);
      if (dv.getUint32(0, true) === UI_MAGIC_KDB1) {
        kdbFn(out.kdbBytes, root);
      }
    }
    if (out.audioBytes?.byteLength >= AUDIO_RECORD_BYTES && audioSink) {
      const cues = decodeAudioCues16(out.audioBytes);
      for (let i = 0; i < cues.length; i++) {
        const c = cues[i];
        if (c.seq > lastAudioSeq) {
          lastAudioSeq = c.seq;
          if (typeof audioSink.play === 'function') audioSink.play(c);
          else if (typeof audioSink.postMessage === 'function') audioSink.postMessage(c);
        }
      }
    }
  };

  const tick = (nowMs, scheduleNext = false) => {
    if (disposed) return;
    if (scheduleNext && running) rafId = raf(tickFrame);
    const rawDt = lastTs > 0 ? (nowMs - lastTs) / 1000 : fixedDt;
    lastTs = nowMs;
    if (paused) return;
    const dt = Math.max(0, Math.min(maxDtSec, Number.isFinite(rawDt) ? rawDt : fixedDt));
    accum += dt;
    let steps = 0;
    const input = { keys, pads: samplePads() };
    while (accum >= fixedDt && steps < maxSteps) {
      accum -= fixedDt;
      steps++;
      stepCount++;
      try {
        onStep?.(fixedDt, input, { exports, stepCount, frameCount });
      } catch (err) {
        onError?.(err);
      }
    }
    frameCount++;
    try {
      pumpOutputs(onExport?.({ exports, stepCount, frameCount, dt }));
    } catch (err) {
      onError?.(err);
    }
  };
  const tickFrame = (nowMs) => tick(nowMs, true);

  // Input & lifecycle listeners.
  if (doc?.addEventListener) {
    doc.addEventListener('keydown', (e) => { if (e.code) keys.add(e.code); }, { signal });
    doc.addEventListener('keyup', (e) => { if (e.code) keys.delete(e.code); }, { signal });
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) keys.clear(); }, { signal });
  }
  if (win?.addEventListener) {
    win.addEventListener('blur', () => keys.clear(), { signal });
  }
  if (canvas && renderer?.resize && typeof globalThis.ResizeObserver === 'function') {
    const syncSize = () => {
      const rect = canvas.getBoundingClientRect?.();
      const dpr = Math.min(2, win?.devicePixelRatio || 1);
      const w = Math.max(1, Math.round((rect?.width || canvas.clientWidth || 1280) * dpr));
      const h = Math.max(1, Math.round((rect?.height || canvas.clientHeight || 720) * dpr));
      renderer.resize(w, h);
    };
    ro = new globalThis.ResizeObserver(syncSize);
    ro.observe(canvas);
    syncSize();
  }
  if (wsUrl && typeof globalThis.WebSocket === 'function') {
    ws = new globalThis.WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    ws.addEventListener?.('message', (ev) => {
      if (disposed) return;
      const bytes = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : null;
      if (bytes) onWsMessage?.(bytes);
    }, { signal });
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    running = false;
    if (rafId) {
      caf(rafId);
      rafId = 0;
    }
    abort.abort();
    ro?.disconnect?.();
    ro = null;
    try { ws?.close?.(); } catch {}
    ws = null;
    keys.clear();
  };

  return {
    exports,
    start() { if (!disposed && !running) { running = true; rafId = raf(tickFrame); } },
    stepFrame(nowMs) { tick(nowMs, false); },
    setPaused(v) { paused = !!v; if (paused) keys.clear(); },
    send(bytes) {
      if (ws?.readyState === 1) { ws.send(bytes); return true; }
      return false;
    },
    saveGame: (key, bytes) => saveEnvelope(storage, key, bytes, SAVE_MAGIC_SHSV),
    loadGame: (key) => loadEnvelope(storage, key, SAVE_MAGIC_SHSV),
    saveSettings: (key, bytes) => saveEnvelope(storage, key, bytes, SETTINGS_MAGIC_SHST),
    loadSettings: (key) => loadEnvelope(storage, key, SETTINGS_MAGIC_SHST),
    stats: () => ({ frameCount, stepCount, disposed, paused, heldKeys: keys.size }),
    dispose,
  };
}
