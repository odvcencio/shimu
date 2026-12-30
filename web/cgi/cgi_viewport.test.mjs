import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { mountCgiViewport, probeWebGpu } from './cgi_viewport.js';

const META_BYTES = 128;
const OFF_CAM_POS = 0;
const OFF_TAN_HALF_FOV = 12;
const OFF_CAM_FWD = 16;
const OFF_ASPECT = 28;
const OFF_CAM_RIGHT = 32;
const OFF_WIDTH = 44;
const OFF_CAM_UP = 48;
const OFF_HEIGHT = 60;
const OFF_SPP = 64;
const OFF_FRAME = 72;

const BUF_UNIFORM_DST = 72;
const BUF_STORAGE_DST = 136;
const BUF_STORAGE = 128;

function resolveNagaBin() {
  const which = spawnSync('naga', ['--version'], { stdio: 'ignore' });
  if (which.status === 0) return 'naga';
  const cargoNaga = path.join(os.homedir(), '.cargo', 'bin', 'naga');
  return fs.existsSync(cargoNaga) ? cargoNaga : null;
}

function makeMetaBuffer({ w = 32, h = 24, spp = 2, frame = 0, pos = [0, 0.2, 3.4], fwd = [0, -0.05, -0.99875], right = [1, 0, 0], up = [0, 0.99875, -0.05] } = {}) {
  const buf = new ArrayBuffer(META_BYTES);
  const dv = new DataView(buf);
  dv.setFloat32(OFF_CAM_POS, pos[0], true);
  dv.setFloat32(OFF_CAM_POS + 4, pos[1], true);
  dv.setFloat32(OFF_CAM_POS + 8, pos[2], true);
  dv.setFloat32(OFF_TAN_HALF_FOV, 0.445, true);
  dv.setFloat32(OFF_CAM_FWD, fwd[0], true);
  dv.setFloat32(OFF_CAM_FWD + 4, fwd[1], true);
  dv.setFloat32(OFF_CAM_FWD + 8, fwd[2], true);
  dv.setFloat32(OFF_ASPECT, w / h, true);
  dv.setFloat32(OFF_CAM_RIGHT, right[0], true);
  dv.setFloat32(OFF_CAM_RIGHT + 4, right[1], true);
  dv.setFloat32(OFF_CAM_RIGHT + 8, right[2], true);
  dv.setUint32(OFF_WIDTH, w, true);
  dv.setFloat32(OFF_CAM_UP, up[0], true);
  dv.setFloat32(OFF_CAM_UP + 4, up[1], true);
  dv.setFloat32(OFF_CAM_UP + 8, up[2], true);
  dv.setUint32(OFF_HEIGHT, h, true);
  dv.setUint32(OFF_SPP, spp, true);
  dv.setUint32(68, 2, true);
  dv.setUint32(OFF_FRAME, frame, true);
  dv.setUint32(76, 1337, true);
  return buf;
}

function makeFakeElement(tag = 'div') {
  const attrs = new Map();
  const listeners = new Map();
  return {
    tagName: tag.toUpperCase(),
    value: '',
    max: '',
    width: 0,
    height: 0,
    textContent: '',
    style: {},
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, ev = {}) {
      const fns = listeners.get(type) || [];
      for (const fn of fns) fn(ev);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: Math.max(1, this.width), height: Math.max(1, this.height) };
    },
  };
}

function makeFakeDom({ canvas2dOnly = false, webgpuCtx = null } = {}) {
  const ctx2dCalls = [];
  const contextRequests = [];
  const canvas = makeFakeElement('canvas');
  canvas.getContext = (type) => {
    contextRequests.push(type);
    if (type === 'webgpu') {
      return canvas2dOnly ? null : webgpuCtx;
    }
    if (type === '2d') {
      return {
        putImageData(img, x, y) {
          ctx2dCalls.push({ w: img.width, h: img.height, bytes: img.data.byteLength, x, y });
        },
      };
    }
    return null;
  };
  const compare = makeFakeElement('canvas');
  compare.getContext = (type) => {
    if (type === '2d') {
      return {
        putImageData(img, x, y) {
          ctx2dCalls.push({ compare: true, w: img.width, h: img.height, bytes: img.data.byteLength, x, y });
        },
      };
    }
    return null;
  };
  const hud = makeFakeElement('code');
  const badge = makeFakeElement('span');
  const aovSel = makeFakeElement('select');
  const cmpSel = makeFakeElement('select');
  const tmSel = makeFakeElement('select');
  const evEl = makeFakeElement('input');
  const evOut = makeFakeElement('span');
  const splitEl = makeFakeElement('input');
  const scrubEl = makeFakeElement('input');
  const scrubOut = makeFakeElement('span');
  const map = {
    '[data-cgi-canvas]': canvas,
    '[data-cgi-compare]': compare,
    '[data-cgi-pick-hud]': hud,
    '[data-cgi-backend-hud]': badge,
    '[data-cgi-aov]': aovSel,
    '[data-cgi-compare-aov]': cmpSel,
    '[data-cgi-tonemap]': tmSel,
    '[data-cgi-ev]': evEl,
    '[data-cgi-ev-out]': evOut,
    '[data-cgi-split]': splitEl,
    '[data-cgi-shrp-scrub]': scrubEl,
    '[data-cgi-shrp-out]': scrubOut,
  };
  const root = makeFakeElement('main');
  root.querySelector = (sel) => map[sel] || null;
  return { root, canvas, compare, hud, badge, aovSel, cmpSel, tmSel, evEl, evOut, splitEl, scrubEl, scrubOut, ctx2dCalls, contextRequests };
}

function makeMockWebGpu({ w = 32, h = 24 } = {}) {
  const buffers = [];
  const writes = [];
  const shaderModules = [];
  const computePipelines = [];
  const renderPipelines = [];
  const bindGroups = [];
  const dispatches = [];
  const draws = [];
  const configs = [];
  let submits = 0;
  let nextBufId = 1;

  const device = {
    createBuffer(desc) {
      const b = { id: nextBufId++, size: desc.size, usage: desc.usage, data: new Uint8Array(desc.size) };
      buffers.push(b);
      return b;
    },
    createShaderModule(desc) {
      const m = { code: desc.code };
      shaderModules.push(m);
      return m;
    },
    createComputePipeline(desc) {
      const layout = { kind: 'compute-bgl-0' };
      const p = { desc, getBindGroupLayout: () => layout };
      computePipelines.push(p);
      return p;
    },
    createRenderPipeline(desc) {
      const layout = { kind: 'render-bgl-0' };
      const p = { desc, getBindGroupLayout: () => layout };
      renderPipelines.push(p);
      return p;
    },
    createBindGroup(desc) {
      const bg = { layout: desc.layout, entries: desc.entries };
      bindGroups.push(bg);
      return bg;
    },
    createCommandEncoder() {
      return {
        beginComputePass() {
          let pipe = null;
          let bg = null;
          return {
            setPipeline(p) { pipe = p; },
            setBindGroup(i, g) { bg = { i, g }; },
            dispatchWorkgroups(x, y, z) { dispatches.push({ x, y, z, pipe, bg }); },
            end() {},
          };
        },
        beginRenderPass(desc) {
          let pipe = null;
          let bg = null;
          return {
            setPipeline(p) { pipe = p; },
            setBindGroup(i, g) { bg = { i, g }; },
            draw(vc, ic, fv, fi) { draws.push({ vc, ic, fv, fi, pipe, bg, desc }); },
            end() {},
          };
        },
        finish() { return { cmd: true }; },
      };
    },
    queue: {
      writeBuffer(buf, offset, data) {
        const u8 = data instanceof Uint8Array
          ? data
          : new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength);
        const copy = new Uint8Array(u8);
        buf.data.set(copy, offset);
        writes.push({ bufId: buf.id, offset, data: copy });
      },
      submit() { submits += 1; },
    },
  };

  const ctx = {
    configure(c) { configs.push(c); },
    getCurrentTexture() { return { createView: () => ({ view: true }) }; },
  };

  const gpu = {
    getPreferredCanvasFormat: () => 'bgra8unorm',
    requestAdapter: async () => ({
      requestDevice: async () => device,
    }),
  };

  return {
    gpu,
    ctx,
    buffers,
    writes,
    shaderModules,
    computePipelines,
    renderPipelines,
    bindGroups,
    dispatches,
    draws,
    configs,
    get submits() { return submits; },
    metaSize: META_BYTES,
    expectedAccum: w * h * 16,
  };
}

function makeFakeFetch({ w = 32, h = 24, spp = 2, failBuf = false } = {}) {
  const fetched = [];
  const metaBuf = makeMetaBuffer({ w, h, spp });
  const bvhBuf = new ArrayBuffer(32 * 3);
  const triBuf = new ArrayBuffer(48 * 8);
  const matBuf = new ArrayBuffer(80 * 4);
  const lightBuf = new ArrayBuffer(64 * 1);
  const envBuf = new ArrayBuffer(4);
  const rgbaBuf = new ArrayBuffer(w * h * 4);
  const wgsl = '@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) gid: vec3<u32>) {}';
  const desc = { layout: 'std430', counts: { bvhNodes: 3, triangles: 8, materials: 4, lights: 1 } };

  const fn = async (url) => {
    fetched.push(url);
    if (url.endsWith('/api/gpu/wgsl')) {
      return { ok: true, text: async () => wgsl };
    }
    if (url.endsWith('/api/gpu/descriptor')) {
      return { ok: true, json: async () => desc };
    }
    if (failBuf && url.includes('/api/gpu/buf/')) {
      return { ok: false, status: 500 };
    }
    if (url.endsWith('/api/gpu/buf/meta')) return { ok: true, arrayBuffer: async () => metaBuf.slice(0) };
    if (url.endsWith('/api/gpu/buf/bvh')) return { ok: true, arrayBuffer: async () => bvhBuf.slice(0) };
    if (url.endsWith('/api/gpu/buf/tri')) return { ok: true, arrayBuffer: async () => triBuf.slice(0) };
    if (url.endsWith('/api/gpu/buf/mat')) return { ok: true, arrayBuffer: async () => matBuf.slice(0) };
    if (url.endsWith('/api/gpu/buf/light')) return { ok: true, arrayBuffer: async () => lightBuf.slice(0) };
    if (url.endsWith('/api/gpu/buf/env')) return { ok: true, arrayBuffer: async () => envBuf.slice(0) };
    if (url.includes('/api/render/frame')) {
      return {
        ok: true,
        headers: { get: (k) => (k === 'X-CGI-Width' ? String(w) : k === 'X-CGI-Height' ? String(h) : null) },
        arrayBuffer: async () => rgbaBuf.slice(0),
      };
    }
    if (url.includes('/api/pick')) {
      return {
        ok: true,
        json: async () => ({
          hit: true,
          primPath: '/studio/back_wall',
          materialSlug: 'plaster_warm',
          winningLayer: 'look_override',
          winningArc: 'override',
          depth: 5.4,
        }),
      };
    }
    return { ok: false, status: 404 };
  };
  return { fn, fetched };
}

function saveGlobals() {
  return {
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    fetch: globalThis.fetch,
    ImageData: globalThis.ImageData,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
}

function restoreGlobals(saved) {
  if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator);
  else delete globalThis.navigator;
  globalThis.fetch = saved.fetch;
  if (saved.ImageData === undefined) delete globalThis.ImageData;
  else globalThis.ImageData = saved.ImageData;
  if (saved.requestAnimationFrame === undefined) delete globalThis.requestAnimationFrame;
  else globalThis.requestAnimationFrame = saved.requestAnimationFrame;
  if (saved.cancelAnimationFrame === undefined) delete globalThis.cancelAnimationFrame;
  else globalThis.cancelAnimationFrame = saved.cancelAnimationFrame;
}

function installGlobals({ nav, fetchFn, rafQueue }) {
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
  globalThis.fetch = fetchFn;
  globalThis.ImageData = class FakeImageData {
    constructor(data, width, height) { this.data = data; this.width = width; this.height = height; }
  };
  let nextRaf = 1;
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextRaf++;
    rafQueue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
}

function readU32(u8, off = 0) {
  return new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(off, true);
}

function readF32(u8, off = 0) {
  return new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getFloat32(off, true);
}

test('WebGPU path: fetches WGSL + 6 std430 buffers, binds 0..6, accumulates, orbits, re-blits live EV/tonemap, picks, and falls back for non-beauty AOV', async () => {
  const saved = saveGlobals();
  try {
    const w = 32;
    const h = 24;
    const spp = 2;
    const mock = makeMockWebGpu({ w, h });
    const { fn: fetchFn, fetched } = makeFakeFetch({ w, h, spp });
    const rafQueue = new Map();
    installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue });

    const dom = makeFakeDom({ webgpuCtx: mock.ctx });
    const handle = mountCgiViewport(dom.root, { apiBase: '/api', maxFrames: 4 });
    const mode = await handle.ready;

    assert.equal(mode, 'webgpu');
    assert.equal(handle.state.backend, 'webgpu');
    assert.equal(dom.root.getAttribute('data-cgi-backend'), 'webgpu');
    assert.equal(dom.root.getAttribute('data-cgi-webgpu'), 'available');
    assert.equal(dom.ctx2dCalls.length, 0);
    assert.deepEqual(dom.contextRequests, ['webgpu']);

    // Verify all GPU endpoints fetched.
    for (const ep of [
      '/api/gpu/wgsl',
      '/api/gpu/descriptor',
      '/api/gpu/buf/meta',
      '/api/gpu/buf/bvh',
      '/api/gpu/buf/tri',
      '/api/gpu/buf/mat',
      '/api/gpu/buf/light',
      '/api/gpu/buf/env',
    ]) {
      assert.ok(fetched.includes(ep), `missing fetch for ${ep}`);
    }

    // Verify buffers created with exact sizes and usages: meta(0), bvh(1), tri(2), mat(3), light(4), env(5), accum(6), blit(uniform).
    assert.equal(mock.buffers.length, 8);
    assert.equal(mock.buffers[0].size, 128);
    assert.equal(mock.buffers[0].usage, BUF_UNIFORM_DST);
    assert.equal(mock.buffers[1].size, 96);
    assert.equal(mock.buffers[1].usage, BUF_STORAGE_DST);
    assert.equal(mock.buffers[2].size, 384);
    assert.equal(mock.buffers[3].size, 320);
    assert.equal(mock.buffers[4].size, 64);
    assert.equal(mock.buffers[5].size, 4);
    assert.equal(mock.buffers[6].size, w * h * 16);
    assert.equal(mock.buffers[6].usage, BUF_STORAGE);
    assert.equal(mock.buffers[7].size, 16);
    assert.equal(mock.buffers[7].usage, BUF_UNIFORM_DST);

    // Compute pipeline uses exact std.render entry point "main" and bindings 0..6.
    assert.equal(mock.computePipelines.length, 1);
    assert.equal(mock.computePipelines[0].desc.compute.entryPoint, 'main');
    const computeBg = mock.bindGroups[0];
    assert.deepEqual(computeBg.entries.map((e) => e.binding), [0, 1, 2, 3, 4, 5, 6]);
    for (let i = 0; i <= 6; i++) {
      assert.equal(computeBg.entries[i].resource.buffer, mock.buffers[i]);
    }

    // Render blit pipeline binds blitParams (0) and accum_rgba (1).
    assert.equal(mock.renderPipelines.length, 1);
    assert.equal(mock.renderPipelines[0].desc.vertex.entryPoint, 'vsMain');
    assert.equal(mock.renderPipelines[0].desc.fragment.entryPoint, 'fsMain');
    const blitBg = mock.bindGroups[1];
    assert.deepEqual(blitBg.entries.map((e) => e.binding), [0, 1]);
    assert.equal(blitBg.entries[0].resource.buffer, mock.buffers[7]);
    assert.equal(blitBg.entries[1].resource.buffer, mock.buffers[6]);

    // Validate emitted BLIT_WGSL with naga if available.
    const naga = resolveNagaBin();
    if (naga) {
      const tmpWgsl = path.join(os.tmpdir(), `cgi-blit-${process.pid}.wgsl`);
      fs.writeFileSync(tmpWgsl, mock.shaderModules[1].code);
      try {
        const res = spawnSync(naga, [tmpWgsl], { encoding: 'utf8' });
        assert.equal(res.status, 0, `naga failed on BLIT_WGSL: ${res.stderr}`);
      } finally {
        fs.unlinkSync(tmpWgsl);
      }
    }

    // First frame dispatched (8x8 workgroups -> 4x3) and drawn as fullscreen triangle.
    assert.equal(mock.dispatches.length, 1);
    assert.equal(mock.dispatches[0].x, Math.ceil(w / 8));
    assert.equal(mock.dispatches[0].y, Math.ceil(h / 8));
    assert.equal(mock.dispatches[0].z, 1);
    assert.equal(mock.draws.length, 1);
    assert.equal(mock.draws[0].vc, 3);
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 0);
    assert.equal(dom.hud.textContent, 'WebGPU 2 spp');
    assert.equal(dom.badge.textContent, 'WebGPU 2 spp');
    assert.equal(dom.root.getAttribute('data-cgi-spp'), '2');

    // Progressive rAF ticks increment frame at byte offset 72 and stop at maxFrames (4).
    const tick = () => {
      const entry = rafQueue.entries().next().value;
      assert.ok(entry, 'expected queued rAF callback');
      const [id, cb] = entry;
      rafQueue.delete(id);
      cb(performance.now());
    };
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 1);
    assert.equal(dom.hud.textContent, 'WebGPU 4 spp');
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 2);
    assert.equal(dom.hud.textContent, 'WebGPU 6 spp');
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 3);
    assert.equal(dom.hud.textContent, 'WebGPU 8 spp');
    assert.equal(rafQueue.size, 0, 'rAF loop should stop at maxFrames');

    // Live EV and tonemap changes re-blit WITHOUT dispatching compute or resetting frame!
    const dispatchesBeforeBlit = mock.dispatches.length;
    const drawsBeforeBlit = mock.draws.length;
    dom.evEl.value = '1.5';
    dom.evEl.dispatch('input');
    assert.equal(mock.dispatches.length, dispatchesBeforeBlit);
    assert.equal(mock.draws.length, drawsBeforeBlit + 1);
    assert.ok(Math.abs(readF32(mock.buffers[7].data, 8) - Math.pow(2, 1.5)) < 1e-4);
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 3);
    assert.equal(dom.evOut.textContent, '1.5 EV');

    dom.tmSel.value = 'pbr_neutral';
    dom.tmSel.dispatch('change');
    assert.equal(mock.dispatches.length, dispatchesBeforeBlit);
    assert.equal(mock.draws.length, drawsBeforeBlit + 2);
    assert.equal(readU32(mock.buffers[7].data, 12), 2);

    dom.tmSel.value = 'agx';
    dom.tmSel.dispatch('change');
    assert.equal(readU32(mock.buffers[7].data, 12), 1);

    // Pick click (no drag) shows backend + SPP alongside provenance.
    dom.canvas.dispatch('pointerdown', { clientX: 10, clientY: 10 });
    dom.canvas.dispatch('pointerup', {});
    dom.canvas.dispatch('click', { clientX: 10, clientY: 10 });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(dom.hud.textContent, 'WebGPU 8 spp | /studio/back_wall | plaster_warm | look_override (override) z=5.400');

    // Pointer drag orbits camera, updates cam_pos/fwd/right/up, resets frame=0, and skips pick!
    const camPosBeforeX = readF32(mock.buffers[0].data, OFF_CAM_POS);
    const camFwdBeforeX = readF32(mock.buffers[0].data, OFF_CAM_FWD);
    const picksBefore = fetched.filter((u) => u.includes('/api/pick')).length;
    dom.canvas.dispatch('pointerdown', { clientX: 50, clientY: 50 });
    dom.canvas.dispatch('pointermove', { clientX: 110, clientY: 35 });
    dom.canvas.dispatch('pointerup', {});
    dom.canvas.dispatch('click', { clientX: 110, clientY: 35 });
    assert.equal(fetched.filter((u) => u.includes('/api/pick')).length, picksBefore);
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 0);
    assert.equal(handle.state.sppDone, 2);
    const camPosAfterX = readF32(mock.buffers[0].data, OFF_CAM_POS);
    const camFwdAfterX = readF32(mock.buffers[0].data, OFF_CAM_FWD);
    assert.notEqual(camPosAfterX, camPosBeforeX);
    assert.notEqual(camFwdAfterX, camFwdBeforeX);

    // Verify orthonormal basis written at exact offsets.
    const fwd = [readF32(mock.buffers[0].data, 16), readF32(mock.buffers[0].data, 20), readF32(mock.buffers[0].data, 24)];
    const right = [readF32(mock.buffers[0].data, 32), readF32(mock.buffers[0].data, 36), readF32(mock.buffers[0].data, 40)];
    const up = [readF32(mock.buffers[0].data, 48), readF32(mock.buffers[0].data, 52), readF32(mock.buffers[0].data, 56)];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    assert.ok(Math.abs(dot(fwd, fwd) - 1) < 1e-4);
    assert.ok(Math.abs(dot(right, right) - 1) < 1e-4);
    assert.ok(Math.abs(dot(up, up) - 1) < 1e-4);
    assert.ok(Math.abs(dot(fwd, right)) < 1e-4);
    assert.ok(Math.abs(dot(fwd, up)) < 1e-4);
    assert.ok(Math.abs(dot(right, up)) < 1e-4);

    // Advance one rAF tick, then dolly via wheel and verify frame resets to 0.
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 1);
    const posBeforeWheel = [readF32(mock.buffers[0].data, 0), readF32(mock.buffers[0].data, 4), readF32(mock.buffers[0].data, 8)];
    dom.canvas.dispatch('wheel', { deltaY: 200, preventDefault() {} });
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 0);
    const posAfterWheel = [readF32(mock.buffers[0].data, 0), readF32(mock.buffers[0].data, 4), readF32(mock.buffers[0].data, 8)];
    assert.notDeepEqual(posAfterWheel, posBeforeWheel);

    // Switching to non-beauty AOV cancels rAF and falls back to Canvas2D /api/render/frame.
    dom.aovSel.value = 'normal';
    dom.aovSel.dispatch('change');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(handle.state.backend, 'canvas2d');
    assert.equal(dom.root.getAttribute('data-cgi-backend'), 'canvas2d');
    assert.equal(rafQueue.size, 0);
    assert.ok(fetched.some((u) => u.includes('/api/render/frame?aov=normal')));
    assert.ok(dom.ctx2dCalls.length >= 1);
    assert.ok(dom.hud.textContent.startsWith('Canvas2D'));
  } finally {
    restoreGlobals(saved);
  }
});

test('Canvas2D fallback when navigator.gpu is absent', async () => {
  const saved = saveGlobals();
  try {
    const { fn: fetchFn, fetched } = makeFakeFetch({ w: 16, h: 12 });
    const rafQueue = new Map();
    installGlobals({ nav: {}, fetchFn, rafQueue });

    assert.equal(await probeWebGpu(), null);
    const dom = makeFakeDom();
    const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
    const mode = await handle.ready;
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(mode, 'canvas2d');
    assert.equal(handle.state.backend, 'canvas2d');
    assert.equal(dom.root.getAttribute('data-cgi-webgpu'), 'unavailable');
    assert.equal(dom.root.getAttribute('data-cgi-backend'), 'canvas2d');
    assert.equal(dom.hud.textContent, 'Canvas2D');
    assert.ok(fetched.some((u) => u.includes('/api/render/frame?aov=beauty')));
    assert.equal(dom.ctx2dCalls.length, 1);
    assert.equal(dom.ctx2dCalls[0].w, 16);
    assert.equal(dom.ctx2dCalls[0].h, 12);
    assert.equal(dom.ctx2dCalls[0].bytes, 16 * 12 * 4);
    assert.equal(rafQueue.size, 0);

    // SHRP scrubber helper still works.
    handle.setShrpFrame(3, 16);
    assert.equal(dom.scrubOut.textContent, 'SHRP #3/16');
  } finally {
    restoreGlobals(saved);
  }
});

test('Canvas2D fallback when requestAdapter returns null or /api/gpu/buf/* fails', async () => {
  const saved = saveGlobals();
  try {
    // Case 1: adapter is null
    {
      const { fn: fetchFn, fetched } = makeFakeFetch({ w: 8, h: 8 });
      const rafQueue = new Map();
      installGlobals({ nav: { gpu: { requestAdapter: async () => null } }, fetchFn, rafQueue });
      const dom = makeFakeDom();
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      const mode = await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(mode, 'canvas2d');
      assert.equal(dom.root.getAttribute('data-cgi-webgpu'), 'unavailable');
      assert.ok(fetched.some((u) => u.includes('/api/render/frame')));
      assert.equal(dom.ctx2dCalls.length, 1);
    }

    // Case 2: adapter exists, binary buffer fetch fails (500)
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn, fetched } = makeFakeFetch({ w: 8, h: 8, failBuf: true });
      const rafQueue = new Map();
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue });
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      const mode = await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(mode, 'canvas2d');
      assert.equal(dom.root.getAttribute('data-cgi-webgpu'), 'available');
      assert.equal(dom.root.getAttribute('data-cgi-backend'), 'canvas2d');
      assert.ok(fetched.some((u) => u.includes('/api/render/frame')));
      assert.equal(dom.ctx2dCalls.length, 1);
    }

    // Case 3: split-compare mode bypasses WebGPU and renders both canvases via Canvas2D
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn, fetched } = makeFakeFetch({ w: 8, h: 8 });
      const rafQueue = new Map();
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue });
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api', compareActive: true, split: 40 });
      const mode = await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(mode, 'canvas2d');
      assert.ok(!dom.contextRequests.includes('webgpu'));
      assert.ok(fetched.some((u) => u.includes('/api/render/frame?aov=beauty')));
      assert.ok(fetched.some((u) => u.includes('/api/render/frame?aov=albedo')));
      assert.equal(dom.compare.style.clipPath, 'inset(0 60% 0 0)');
    }
  } finally {
    restoreGlobals(saved);
  }
});
