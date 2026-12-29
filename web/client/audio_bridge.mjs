// Standardized AudioWorklet + 16-byte CueRecord16 sink bridge for Shimu clients.
// Transfers compiled WASM audio kernels into a generic AudioWorkletProcessor
// with zero JS-side synthesis (no oscillators, filters, or buffer sources).

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function readStoredMute(storage, key) {
  if (!storage || !key) return false;
  try {
    return storage.getItem(key) === 'off';
  } catch {
    return false;
  }
}

function writeStoredMute(storage, key, muted) {
  if (!storage || !key) return;
  try {
    storage.setItem(key, muted ? 'off' : 'on');
  } catch {
    // Ignore storage errors (private mode / quota).
  }
}

function normalizeCue(cueRecord16) {
  if (!cueRecord16) return null;
  if (cueRecord16 instanceof Uint8Array) {
    if (cueRecord16.byteLength < 16) return null;
    const dv = new DataView(cueRecord16.buffer, cueRecord16.byteOffset, 16);
    return {
      code: cueRecord16[0],
      bus: cueRecord16[1],
      combo: cueRecord16[2],
      actorId: cueRecord16[3],
      intensity: dv.getUint16(4, true) / 1000,
      pan: dv.getInt16(6, true) / 1000,
      depth: dv.getInt16(8, true) / 1000,
      flags: dv.getUint16(10, true),
      seq: dv.getUint32(12, true),
    };
  }
  if (typeof cueRecord16 === 'object' && typeof cueRecord16.code === 'number') {
    return {
      code: cueRecord16.code >>> 0,
      bus: (cueRecord16.bus ?? 0) >>> 0,
      combo: (cueRecord16.combo ?? 0) >>> 0,
      actorId: (cueRecord16.actorId ?? cueRecord16.charId ?? 0) >>> 0,
      intensity: typeof cueRecord16.intensity === 'number'
        ? cueRecord16.intensity
        : ((cueRecord16.intensityQ1000 ?? 1000) / 1000),
      pan: typeof cueRecord16.pan === 'number'
        ? cueRecord16.pan
        : ((cueRecord16.panQ1000 ?? 0) / 1000),
      depth: typeof cueRecord16.depth === 'number'
        ? cueRecord16.depth
        : ((cueRecord16.depthQ1000 ?? 0) / 1000),
      flags: (cueRecord16.flags ?? 0) >>> 0,
      seq: (cueRecord16.seq ?? 0) >>> 0,
    };
  }
  return null;
}

/**
 * Create a standardized AudioWorklet + CueRecord16 sink bridge.
 */
export function createAudioWorkletBridge(options = {}) {
  const {
    workletUrl = '',
    processorName = 'shimu-audio',
    kernelWasmUrl = '',
    cueMap = null,
    storageKey = '',
    sampleRate = 48000,
    baseGain = 0.85,
    processorOptions = {},
    onReady = null,
    onMessage = null,
    onError = null,
  } = options;

  const AudioCtxCtor = options.AudioContextCtor ?? globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null;
  const WorkletNodeCtor = options.AudioWorkletNodeCtor ?? globalThis.AudioWorkletNode ?? null;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  let storage = options.storage;
  if (storage === undefined && storageKey) {
    try { storage = globalThis.localStorage; } catch { storage = null; }
  }
  const setTimer = options.setTimeoutFn ?? globalThis.setTimeout;
  const clearTimer = options.clearTimeoutFn ?? globalThis.clearTimeout;

  let ctx = null;
  let node = null;
  let gainNode = null;
  let unlockPromise = null;
  let ready = false;
  let disposed = false;
  let muted = readStoredMute(storage, storageKey);
  let currentState = '';
  let duckTimer = 0;
  let duckLevel = 1.0;
  let lastError = '';
  const macros = new Map();
  const gestureCleanups = [];

  function applyGain() {
    if (!gainNode?.gain || !ctx) return;
    const target = muted ? 0 : clamp(baseGain * duckLevel, 0, 1.5);
    const now = ctx.currentTime ?? 0;
    if (typeof gainNode.gain.setTargetAtTime === 'function') {
      gainNode.gain.setTargetAtTime(target, now, 0.015);
    } else {
      gainNode.gain.value = target;
    }
  }

  function post(msg) {
    if (!node?.port || disposed) return false;
    try {
      node.port.postMessage(msg);
      return true;
    } catch (err) {
      lastError = String(err?.message ?? err);
      onError?.(err);
      return false;
    }
  }

  function reportError(err) {
    lastError = String(err?.message ?? err);
    onError?.(err);
  }

  async function initWorklet() {
    if (disposed) return false;
    if (!AudioCtxCtor || !WorkletNodeCtor || !workletUrl) {
      return false;
    }
    try {
      ctx = new AudioCtxCtor({ sampleRate });
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        await ctx.resume();
      }
      if (disposed) return false;
      await ctx.audioWorklet.addModule(workletUrl);
      if (disposed) return false;

      let wasmModule = options.wasmModule ?? null;
      if (!wasmModule && kernelWasmUrl && typeof fetchFn === 'function') {
        const res = await fetchFn(kernelWasmUrl);
        if (!res.ok) {
          throw new Error(`failed to fetch audio kernel ${kernelWasmUrl}: HTTP ${res.status}`);
        }
        const bytes = await res.arrayBuffer();
        wasmModule = await WebAssembly.compile(bytes);
      }

      if (disposed) return false;

      node = new WorkletNodeCtor(ctx, processorName, {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: {
          ...processorOptions,
          ...(wasmModule ? { m: wasmModule } : {}),
        },
      });
      if (node.port) {
        node.port.onmessage = (evt) => {
          onMessage?.(evt.data);
        };
      }
      if (typeof ctx.createGain === 'function') {
        gainNode = ctx.createGain();
        node.connect(gainNode);
        gainNode.connect(ctx.destination);
      } else {
        node.connect(ctx.destination);
      }
      ready = true;
      applyGain();

      // Replay any state/macros set before unlock completed.
      if (currentState) {
        post({ t: 'state', state: currentState });
      }
      for (const [name, value] of macros.entries()) {
        post({ t: 'macro', name, value });
      }
      onReady?.({ ctx, node, gainNode });
      return true;
    } catch (err) {
      if (disposed) return false;
      reportError(err);
      if (ctx) {
        try { await ctx.close?.(); } catch { /* ignore */ }
      }
      ctx = null;
      node = null;
      gainNode = null;
      ready = false;
      return false;
    }
  }

  function unlock() {
    if (disposed) return Promise.resolve(false);
    if (ready) {
      if (ctx?.state === 'suspended' && typeof ctx.resume === 'function') {
        return ctx.resume().then(() => true, () => false);
      }
      return Promise.resolve(true);
    }
    if (!unlockPromise) {
      unlockPromise = initWorklet().finally(() => { unlockPromise = null; });
    }
    return unlockPromise;
  }

  function bindUnlock(target) {
    if (disposed || !target?.addEventListener) return () => {};
    const evts = ['pointerdown', 'keydown'];
    const remove = () => {
      for (const ev of evts) target.removeEventListener?.(ev, handler, true);
      const i = gestureCleanups.indexOf(remove);
      if (i >= 0) gestureCleanups.splice(i, 1);
    };
    const handler = async () => {
      // A blocked resume or a transient module failure can be retried
      // on the next user gesture.
      if (await unlock()) {
        while (gestureCleanups.length) gestureCleanups.pop()();
      }
    };
    for (const ev of evts) target.addEventListener(ev, handler, true);
    gestureCleanups.push(remove);
    return remove;
  }

  function play(cueRecord16) {
    if (disposed) return false;
    const cue = normalizeCue(cueRecord16);
    if (!cue || cue.code === 0) return false;
    const mapped = cueMap && typeof cueMap === 'object' ? (cueMap[cue.code] ?? null) : null;
    if (cueMap && !mapped) return false;
    return post({
      t: 'cue',
      name: mapped,
      cue,
    });
  }

  function setState(state) {
    if (disposed || typeof state !== 'string') return false;
    currentState = state;
    if (!ready) return false;
    return post({ t: 'state', state });
  }

  function setMacro(name, value) {
    if (disposed || typeof name !== 'string') return false;
    const v = clamp(Number(value), 0, 1);
    macros.set(name, v);
    if (!ready) return false;
    return post({ t: 'macro', name, value: v });
  }

  function setMuted(nextMuted) {
    muted = !!nextMuted;
    writeStoredMute(storage, storageKey, muted);
    applyGain();
    post({ t: 'muted', muted });
    return muted;
  }

  function duck(level = 0.25, holdMs = 350) {
    if (disposed) return;
    duckLevel = clamp(Number(level), 0.05, 1.0);
    applyGain();
    if (duckTimer) {
      clearTimer(duckTimer);
      duckTimer = 0;
    }
    const ms = Math.max(0, Number(holdMs) || 0);
    duckTimer = setTimer(() => {
      duckTimer = 0;
      duckLevel = 1.0;
      applyGain();
    }, ms);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    ready = false;
    if (duckTimer) {
      clearTimer(duckTimer);
      duckTimer = 0;
    }
    while (gestureCleanups.length) gestureCleanups.pop()();
    if (node?.port) node.port.onmessage = null;
    try { node?.disconnect?.(); } catch { /* ignore */ }
    try { gainNode?.disconnect?.(); } catch { /* ignore */ }
    try { Promise.resolve(ctx?.close?.()).catch(() => {}); } catch { /* already closed */ }
    node = null;
    gainNode = null;
    ctx = null;
  }

  return {
    unlock,
    bindUnlock,
    play,
    setState,
    setMacro,
    setMuted,
    isMuted: () => muted,
    duck,
    getState: () => ({
      ready,
      disposed,
      muted,
      state: currentState,
      duckLevel,
      lastError,
      macroCount: macros.size,
    }),
    dispose,
  };
}
