// AudioWorkletProcessor ('shimu-synth-score') driving freestanding 0-import
// Kuda audio/synth + audio/score WASM at 48 kHz with zero per-block heap alloc.

export const PROCESSOR_NAME = 'shimu-synth-score';
export const CUE_PACKET_BYTES = 16;
const MAX_BATCH_CUES = 64;
const CUE_SLAB_BYTES = MAX_BATCH_CUES * CUE_PACKET_BYTES;
const ENG_SLAB_BYTES = 65536;
const SEQ_SLAB_BYTES = 4096;
const DEFAULT_BLOCK_FRAMES = 128;

export function createSynthScoreProcessor(BaseClass) {
  return class ShimuSynthScoreProcessor extends BaseClass {
    constructor(options = {}) {
      super();
      const opts = options.processorOptions || {};
      const sr = Number.isFinite(opts.sampleRate) ? opts.sampleRate
        : (typeof globalThis.sampleRate === 'number' ? globalThis.sampleRate : 48000);
      this.sr = sr;
      this.disposed = false;
      this.muted = false;
      this.masterGain = 1.0;
      this.musicGain = 0.72;
      this.sfxGain = 0.95;
      this.timeScale = 1.0;
      this.intensity = 1;
      this.meterTick = 0;
      this.meterOut = new Float32Array(4);
      this.meterMsg = { type: 'meter', levels: this.meterOut };

      const mod = opts.module;
      const inst = (mod && mod.exports)
        ? mod
        : new WebAssembly.Instance(mod, opts.imports || {});
      this.ex = inst.exports;
      this.mem = this.ex.memory;

      // Preallocate all linear-memory slabs ONCE (zero per-block allocation).
      const base = ((this.mem.buffer.byteLength + 15) & ~15);
      this.engPtr = base;
      this.seqPtr = base + ENG_SLAB_BYTES;
      this.cuePtr = this.seqPtr + SEQ_SLAB_BYTES;
      this.leftPtr = this.cuePtr + CUE_SLAB_BYTES;
      this.maxFrames = DEFAULT_BLOCK_FRAMES;
      this.rightPtr = this.leftPtr + this.maxFrames * 4;
      const needed = this.rightPtr + this.maxFrames * 4;
      if (needed > this.mem.buffer.byteLength) {
        this.mem.grow(Math.ceil((needed - this.mem.buffer.byteLength) / 65536));
      }
      this._bindViews(this.maxFrames);

      this.hasScore = typeof this.ex.ScoreInit === 'function';
      this.hasScoreRender = typeof this.ex.ScoreRenderBlock === 'function';
      if (typeof this.ex.SynthInit === 'function') this.ex.SynthInit(this.engPtr, 1, sr);
      if (this.hasScore) this.ex.ScoreInit(this.seqPtr, 1, sr);

      if (this.port) {
        this.port.onmessage = (ev) => this._onMessage(ev?.data);
        this.port.postMessage({ type: 'ready', sampleRate: sr, hasScore: this.hasScore });
      }
    }

    _bindViews(frames) {
      if (frames > this.maxFrames) {
        this.maxFrames = frames;
        this.rightPtr = this.leftPtr + this.maxFrames * 4;
        const needed = this.rightPtr + this.maxFrames * 4;
        if (needed > this.mem.buffer.byteLength) {
          this.mem.grow(Math.ceil((needed - this.mem.buffer.byteLength) / 65536));
        }
      }
      const buf = this.mem.buffer;
      this.cueView = new Uint8Array(buf, this.cuePtr, CUE_SLAB_BYTES);
      this.cueDv = new DataView(buf, this.cuePtr, CUE_SLAB_BYTES);
      this.leftView = new Float32Array(buf, this.leftPtr, frames);
      this.rightView = new Float32Array(buf, this.rightPtr, frames);
    }

    _applyParams(msg) {
      if (typeof msg.muted === 'boolean') this.muted = msg.muted;
      if (Number.isFinite(msg.masterGain)) this.masterGain = Math.max(0, Math.min(2, msg.masterGain));
      if (Number.isFinite(msg.musicGain)) {
        this.musicGain = Math.max(0, Math.min(1.5, msg.musicGain));
        if (typeof this.ex.SynthSetMusicGain === 'function') {
          this.ex.SynthSetMusicGain(this.engPtr, 1, this.musicGain);
        }
      }
      if (Number.isFinite(msg.sfxGain)) this.sfxGain = Math.max(0, Math.min(2, msg.sfxGain));
      if (Number.isFinite(msg.timeScale)) {
        this.timeScale = Math.max(0.25, Math.min(2.0, msg.timeScale));
        if (typeof this.ex.SynthSetTimeScale === 'function') {
          this.ex.SynthSetTimeScale(this.engPtr, 1, this.timeScale);
        }
        if (typeof this.ex.ScoreSetTimeScale === 'function') {
          this.ex.ScoreSetTimeScale(this.seqPtr, 1, this.timeScale);
        }
      }
      if (Number.isInteger(msg.intensity)) {
        this.intensity = Math.max(0, Math.min(4, msg.intensity));
        if (typeof this.ex.ScoreSetIntensity === 'function') {
          this.ex.ScoreSetIntensity(this.seqPtr, 1, this.intensity);
        }
      }
    }

    _applyCues(bytes) {
      if (!bytes || bytes.byteLength < CUE_PACKET_BYTES) return;
      const u8 = bytes instanceof Uint8Array
        ? bytes
        : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
      const count = Math.min(MAX_BATCH_CUES, (u8.byteLength / CUE_PACKET_BYTES) | 0);
      const copyLen = count * CUE_PACKET_BYTES;
      this.cueView.set(u8.subarray(0, copyLen), 0);
      for (let i = 0; i < count; i++) {
        const off = i * CUE_PACKET_BYTES;
        if (typeof this.ex.ApplyCuePacket === 'function') {
          this.ex.ApplyCuePacket(this.engPtr, 1, this.cuePtr, copyLen, BigInt(off), 1.0);
        }
        if (typeof this.ex.ScoreNotifyCue === 'function') {
          const code = this.cueDv.getUint16(off + 4, true) & 0xff;
          const intensityQ = this.cueDv.getUint16(off + 8, true);
          this.ex.ScoreNotifyCue(this.seqPtr, 1, code, intensityQ);
        }
      }
    }

    _onMessage(msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'dispose') { this.disposed = true; return; }
      if (msg.type === 'params') { this._applyParams(msg); return; }
      if (msg.type === 'cues') { this._applyCues(msg.bytes); }
    }

    process(_inputs, outputs) {
      if (this.disposed) return false;
      const out = outputs?.[0];
      if (!out || out.length === 0) return true;
      const chL = out[0];
      const chR = out[1] || chL;
      const n = chL.length;
      if (this.leftView.length !== n) this._bindViews(n);

      if (this.hasScoreRender) {
        this.ex.ScoreRenderBlock(this.seqPtr, 1, this.engPtr, 1, this.leftPtr, n, this.rightPtr, n, n);
      } else if (typeof this.ex.RenderBlock === 'function') {
        this.ex.RenderBlock(this.engPtr, 1, this.leftPtr, n, this.rightPtr, n, n);
      } else {
        this.leftView.fill(0);
        this.rightView.fill(0);
      }

      const gain = this.muted ? 0 : this.masterGain;
      let peakL = 0, peakR = 0, sumL = 0, sumR = 0;
      for (let i = 0; i < n; i++) {
        let l = gain === 0 ? 0 : this.leftView[i] * gain;
        let r = gain === 0 ? 0 : this.rightView[i] * gain;
        if (!Number.isFinite(l)) l = 0;
        if (!Number.isFinite(r)) r = 0;
        if (l > 1) l = 1; else if (l < -1) l = -1;
        if (r > 1) r = 1; else if (r < -1) r = -1;
        chL[i] = l;
        chR[i] = r;
        const al = l < 0 ? -l : l;
        const ar = r < 0 ? -r : r;
        if (al > peakL) peakL = al;
        if (ar > peakR) peakR = ar;
        sumL += l * l;
        sumR += r * r;
      }

      // Throttled meter emission (~30 Hz).
      this.meterTick += 30 * n;
      if (this.meterTick >= this.sr && this.port) {
        this.meterTick %= this.sr;
        this.meterOut[0] = peakL;
        this.meterOut[1] = peakR;
        this.meterOut[2] = Math.sqrt(sumL / n);
        this.meterOut[3] = Math.sqrt(sumR / n);
        this.port.postMessage(this.meterMsg);
      }
      return true;
    }
  };
}

if (typeof globalThis.registerProcessor === 'function' && typeof globalThis.AudioWorkletProcessor === 'function') {
  globalThis.registerProcessor(PROCESSOR_NAME, createSynthScoreProcessor(globalThis.AudioWorkletProcessor));
}
