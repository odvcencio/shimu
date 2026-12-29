import test from 'node:test';
import assert from 'node:assert/strict';
import { CUE_PACKET_BYTES, createSynthScoreProcessor } from './synth_worklet.mjs';
import { createSynthAudioHost } from './synth_bridge.mjs';

function makeCue(seq, code, intensityQ = 800, bus = 1) {
  const b = new Uint8Array(CUE_PACKET_BYTES);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, seq, true);
  dv.setUint16(4, code, true);
  b[6] = bus;
  b[7] = 0;
  dv.setUint16(8, intensityQ, true);
  return b;
}

function makeFakeWasmInstance() {
  const calls = { init: 0, scoreInit: 0, cues: [], scoreCues: [], timeScale: 1, intensity: 0, musicGain: 0.72, renders: 0 };
  const memory = new WebAssembly.Memory({ initial: 4 });
  const exports = {
    memory,
    SynthInit: () => { calls.init++; },
    ScoreInit: () => { calls.scoreInit++; },
    SynthSetTimeScale: (_e, _n, s) => { calls.timeScale = s; },
    ScoreSetTimeScale: (_s, _n, ts) => { calls.timeScale = ts; },
    SynthSetMusicGain: (_e, _n, g) => { calls.musicGain = g; },
    ScoreSetIntensity: (_s, _n, tier) => { calls.intensity = tier; },
    ApplyCuePacket: (_e, _n, ptr, len, off) => {
      const dv = new DataView(memory.buffer, ptr + Number(off), CUE_PACKET_BYTES);
      calls.cues.push(dv.getUint32(0, true));
      return 1;
    },
    ScoreNotifyCue: (_s, _n, code, iq) => { calls.scoreCues.push({ code, iq }); return 1; },
    ScoreRenderBlock: (_s, _sn, _e, _en, lp, _ln, rp, _rn, frames) => {
      calls.renders++;
      const l = new Float32Array(memory.buffer, lp, frames);
      const r = new Float32Array(memory.buffer, rp, frames);
      for (let i = 0; i < frames; i++) {
        l[i] = 0.5;
        r[i] = -0.25;
      }
      return frames;
    },
  };
  return { instance: { exports }, calls };
}

class MockBaseProcessor {
  constructor() {
    this.posted = [];
    this.port = {
      onmessage: null,
      postMessage: (m) => this.posted.push(m),
    };
  }
}

test('synth_worklet ingests batched 16B cues, applies params, renders stereo PCM, meters, and disposes', () => {
  const { instance, calls } = makeFakeWasmInstance();
  const Proc = createSynthScoreProcessor(MockBaseProcessor);
  const proc = new Proc({ processorOptions: { module: instance, sampleRate: 48000 } });
  assert.equal(calls.init, 1);
  assert.equal(calls.scoreInit, 1);
  assert.equal(proc.posted[0].type, 'ready');

  // Batch 2 cues (32 B).
  const batch = new Uint8Array(32);
  batch.set(makeCue(1, 7, 900), 0);
  batch.set(makeCue(2, 17, 1000), 16);
  proc.port.onmessage({ data: { type: 'cues', bytes: batch } });
  assert.deepEqual(calls.cues, [1, 2]);
  assert.equal(calls.scoreCues.length, 2);
  assert.equal(calls.scoreCues[1].code, 17);

  // Params update.
  proc.port.onmessage({ data: { type: 'params', intensity: 3, timeScale: 0.5, masterGain: 0.8, musicGain: 0.4, muted: false } });
  assert.equal(calls.intensity, 3);
  assert.equal(calls.timeScale, 0.5);
  assert.equal(calls.musicGain, 0.4);

  // Process enough 128-frame blocks to emit at least one ~30Hz meter packet.
  const outL = new Float32Array(128);
  const outR = new Float32Array(128);
  let keep = true;
  for (let i = 0; i < 16; i++) keep = proc.process([], [[outL, outR]]);
  assert.equal(keep, true);
  assert.ok(Math.abs(outL[0] - 0.4) < 1e-5);
  assert.ok(Math.abs(outR[0] + 0.2) < 1e-5);
  const meter = proc.posted.find((m) => m.type === 'meter');
  assert.ok(meter);
  assert.ok(Math.abs(meter.levels[0] - 0.4) < 1e-5);

  // Mute zeroes output.
  proc.port.onmessage({ data: { type: 'params', muted: true } });
  proc.process([], [[outL, outR]]);
  assert.equal(outL[0], 0);
  assert.equal(outR[0], 0);

  // Dispose stops processing cleanly.
  proc.port.onmessage({ data: { type: 'dispose' } });
  assert.equal(proc.process([], [[outL, outR]]), false);
});

test('synth_bridge handles resume, seq dedup, batching, timeScale, metering, and dispose', async () => {
  const sent = [];
  let closed = false;
  let resumed = false;
  let disconnected = false;
  let meters = [];

  class MockCtx {
    constructor() {
      this.state = 'suspended';
      this.sampleRate = 48000;
      this.destination = {};
      this.audioWorklet = { addModule: async () => {} };
    }
    async resume() { resumed = true; this.state = 'running'; }
    async close() { closed = true; this.state = 'closed'; }
  }
  class MockNode {
    constructor() {
      this.port = {
        onmessage: null,
        postMessage: (m) => sent.push(m),
      };
    }
    connect() {}
    disconnect() { disconnected = true; }
  }

  const host = await createSynthAudioHost({
    wasmModule: {},
    workletUrl: './synth_worklet.mjs',
    AudioContextImpl: MockCtx,
    WorkletNodeImpl: MockNode,
    onMeter: (l) => meters.push(Array.from(l)),
  });
  assert.equal(host.getStatus(), 'worklet');
  assert.equal(await host.resume(), true);
  assert.equal(resumed, true);

  // Seq dedup + batching.
  assert.equal(host.enqueueCue(makeCue(1, 6)), true);
  assert.equal(host.enqueueCue(makeCue(1, 6)), false); // duplicate seq dropped
  assert.equal(host.enqueueCue(makeCue(3, 17)), true);
  assert.equal(host.enqueueCue(makeCue(2, 9)), false); // out-of-order old seq dropped
  assert.equal(host.flushCues(), 2);
  const cueMsg = sent.find((m) => m.type === 'cues');
  assert.equal(cueMsg.bytes.byteLength, 32);

  host.setTimeScale(0.4);
  host.setIntensity(4);
  host.setGains({ masterGain: 0.7, musicGain: 0.5 });
  host.setMuted(true);
  assert.equal(sent.at(-1).timeScale, 0.4);
  assert.equal(sent.at(-1).intensity, 4);
  assert.equal(sent.at(-1).muted, true);

  await host.dispose();
  assert.equal(disconnected, true);
  assert.equal(closed, true);
  assert.equal(host.getStatus(), 'disposed');
  assert.equal(meters.length, 0);
});

test('synth_bridge falls back silently when AudioWorklet is unavailable', async () => {
  const host = await createSynthAudioHost({
    AudioContextImpl: null,
    WorkletNodeImpl: null,
  });
  assert.equal(host.getStatus(), 'fallback');
  assert.equal(await host.resume(), false);
  assert.equal(host.sendCue(makeCue(1, 7)), true);
  await host.dispose();
  assert.equal(host.getStatus(), 'disposed');
});
