// Main-thread AudioWorklet bridge for Shimu's 0-import Kuda audio/synth +
// audio/score WASM engine. Provides gesture-unlock resume(), seq-deduped
// 16-byte LE cue batching, time-scale / intensity / gain control, throttled
// metering callbacks, graceful silent fallback, and clean dispose().

export const PROCESSOR_NAME = 'shimu-synth-score';
export const CUE_PACKET_BYTES = 16;

export async function createSynthAudioHost(options = {}) {
  const {
    wasmUrl = '',
    wasmModule = null,
    workletUrl = './synth_worklet.mjs',
    sampleRate = 48000,
    AudioContextImpl = globalThis.AudioContext || globalThis.webkitAudioContext || null,
    WorkletNodeImpl = globalThis.AudioWorkletNode || null,
    fetchImpl = globalThis.fetch || null,
    onMeter = null,
    onError = null,
  } = options;

  let disposed = false;
  let ready = false;
  let status = 'fallback';
  let ctx = null;
  let node = null;
  let lastSeq = -1;
  let pendingCues = [];
  let muted = false;
  let masterGain = 1.0;
  let musicGain = 0.72;
  let sfxGain = 0.95;
  let timeScale = 1.0;
  let intensity = 1;

  const postParams = () => {
    if (!node?.port) return;
    node.port.postMessage({
      type: 'params',
      intensity,
      timeScale,
      masterGain,
      musicGain,
      sfxGain,
      muted,
    });
  };

  const flushCues = () => {
    if (disposed || !node?.port || pendingCues.length === 0) return 0;
    const n = pendingCues.length;
    const packed = new Uint8Array(n * CUE_PACKET_BYTES);
    for (let i = 0; i < n; i++) packed.set(pendingCues[i], i * CUE_PACKET_BYTES);
    pendingCues = [];
    node.port.postMessage({ type: 'cues', bytes: packed }, [packed.buffer]);
    return n;
  };

  const enqueueCue = (packet) => {
    if (disposed || !packet || packet.byteLength < CUE_PACKET_BYTES) return false;
    const u8 = packet instanceof Uint8Array
      ? packet
      : new Uint8Array(packet.buffer || packet, packet.byteOffset || 0, packet.byteLength);
    let accepted = false;
    for (let off = 0; off + CUE_PACKET_BYTES <= u8.byteLength; off += CUE_PACKET_BYTES) {
      const dv = new DataView(u8.buffer, u8.byteOffset + off, CUE_PACKET_BYTES);
      const seq = dv.getUint32(0, true);
      if (seq <= lastSeq) continue;
      lastSeq = seq;
      pendingCues.push(u8.slice(off, off + CUE_PACKET_BYTES));
      accepted = true;
    }
    return accepted;
  };

  const sendCue = (packet) => {
    const ok = enqueueCue(packet);
    if (ok) flushCues();
    return ok;
  };

  // Graceful silent fallback when AudioWorklet/WebAudio is unavailable.
  if (typeof AudioContextImpl === 'function' && typeof WorkletNodeImpl === 'function' && (wasmModule || (wasmUrl && typeof fetchImpl === 'function'))) {
    try {
      ctx = new AudioContextImpl({ sampleRate });
      if (!ctx?.audioWorklet?.addModule) {
        throw new Error('AudioWorklet not supported');
      }
      let mod = wasmModule;
      if (!mod) {
        const resp = await fetchImpl(wasmUrl);
        if (!resp.ok) throw new Error(`synth wasm fetch failed: ${resp.status}`);
        mod = await WebAssembly.compile(await resp.arrayBuffer());
      }
      await ctx.audioWorklet.addModule(workletUrl);
      node = new WorkletNodeImpl(ctx, PROCESSOR_NAME, {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { module: mod, sampleRate: ctx.sampleRate || sampleRate },
      });
      if (node.port) {
        node.port.onmessage = (ev) => {
          const d = ev?.data;
          if (!d) return;
          if (d.type === 'ready') { ready = true; postParams(); flushCues(); }
          else if (d.type === 'meter') onMeter?.(d.levels);
        };
      }
      if (typeof node.connect === 'function' && ctx.destination) {
        node.connect(ctx.destination);
      }
      status = 'worklet';
      postParams();
    } catch (err) {
      status = 'fallback';
      node = null;
      try { await ctx?.close?.(); } catch {}
      ctx = null;
      onError?.(err);
    }
  }

  return {
    getStatus: () => status,
    isReady: () => ready,
    async resume() {
      if (disposed || !ctx) return false;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          await ctx.resume();
        }
        return ctx.state === 'running';
      } catch (err) {
        onError?.(err);
        return false;
      }
    },
    enqueueCue,
    sendCue,
    flushCues,
    setTimeScale(scale) {
      const n = Number(scale);
      if (!Number.isFinite(n)) return;
      timeScale = Math.max(0.25, Math.min(2.0, n));
      postParams();
    },
    setIntensity(tier) {
      if (!Number.isFinite(tier)) return;
      intensity = Math.max(0, Math.min(4, tier | 0));
      postParams();
    },
    setGains(gains = {}) {
      if (Number.isFinite(gains.masterGain)) masterGain = Math.max(0, Math.min(2, gains.masterGain));
      if (Number.isFinite(gains.musicGain)) musicGain = Math.max(0, Math.min(1.5, gains.musicGain));
      if (Number.isFinite(gains.sfxGain)) sfxGain = Math.max(0, Math.min(2, gains.sfxGain));
      postParams();
    },
    setMuted(v) {
      muted = !!v;
      postParams();
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      ready = false;
      pendingCues = [];
      try { node?.port?.postMessage?.({ type: 'dispose' }); } catch {}
      try { node?.disconnect?.(); } catch {}
      try { await ctx?.close?.(); } catch {}
      node = null;
      ctx = null;
      status = 'disposed';
    },
  };
}
