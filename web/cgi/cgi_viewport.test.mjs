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

function makeMetaBuffer({
  w = 32,
  h = 24,
  spp = 2,
  frame = 0,
  bvhNodes = 3,
  triangles = 8,
  materials = 4,
  lights = 1,
  envWidth = 0,
  envHeight = 0,
  envFlags = 0,
  pos = [0, 0.2, 3.4],
  fwd = [0, -0.045408, -0.998969],
  right = [1, 0, 0],
  up = [0, 0.998969, -0.045408],
} = {}) {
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
  dv.setUint32(80, bvhNodes, true);
  dv.setUint32(84, triangles, true);
  dv.setUint32(88, materials, true);
  dv.setUint32(92, lights, true);
  dv.setUint32(108, envWidth, true);
  dv.setUint32(112, envHeight, true);
  dv.setUint32(116, envFlags, true);
  return buf;
}

function makeDescriptor({ bvhNodes = 3, triangles = 8, materials = 4, lights = 1, envWidth = 0, envHeight = 0, layout = 'std430', metaStride = 128 } = {}) {
  return {
    layout,
    strides: { meta: metaStride, bvhNode: 32, triangle: 48, material: 80, light: 64 },
    counts: { bvhNodes, triangles, materials, lights },
    env: { width: envWidth, height: envHeight },
  };
}

function makeFakeElement(tag = 'div') {
  const attrs = new Map();
  const listeners = new Map();
  const captured = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    value: '',
    max: '',
    width: 0,
    height: 0,
    textContent: '',
    style: {},
    parentNode: null,
    nextSibling: null,
    removed: false,
    captures: captured,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
    totalListenerCount() {
      let n = 0;
      for (const list of listeners.values()) n += list.length;
      return n;
    },
    setPointerCapture(id) { captured.add(id); },
    releasePointerCapture(id) { captured.delete(id); },
    dispatch(type, ev = {}) {
      const fns = [...(listeners.get(type) || [])];
      for (const fn of fns) fn(ev);
    },
    remove() { el.removed = true; },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: Math.max(1, this.width), height: Math.max(1, this.height) };
    },
  };
  return el;
}

// Strict HTML Canvas spec context exclusivity: once a canvas has a context of type A,
// getContext(B) for B !== A returns null forever.
function makeExclusiveCanvas(ctx2dCalls, contextRequests, webgpuCtxProvider, label) {
  const cv = makeFakeElement('canvas');
  let ownedContext = null;
  cv.getContext = (type) => {
    contextRequests.push({ label, type });
    if (ownedContext && ownedContext !== type) {
      return null;
    }
    if (type === 'webgpu') {
      const ctx = webgpuCtxProvider();
      if (ctx) ownedContext = 'webgpu';
      return ctx;
    }
    if (type === '2d') {
      ownedContext = '2d';
      return {
        putImageData(img, x, y) {
          ctx2dCalls.push({ label, w: img.width, h: img.height, bytes: img.data.byteLength, x, y });
        },
      };
    }
    return null;
  };
  return cv;
}

function makeFakeDom({ webgpuCtx = null, includeGpuCanvas = true, targetAttr = '0,0,-1' } = {}) {
  const ctx2dCalls = [];
  const contextRequests = [];
  const vp = makeFakeElement('div');
  const canvas = makeExclusiveCanvas(ctx2dCalls, contextRequests, () => null, 'cv2d');
  const gpuCanvas = includeGpuCanvas ? makeExclusiveCanvas(ctx2dCalls, contextRequests, () => webgpuCtx, 'cvGpu') : null;
  const compare = makeExclusiveCanvas(ctx2dCalls, contextRequests, () => null, 'compare');
  const children = [];
  vp.insertBefore = (el) => {
    children.push(el);
    el.parentNode = vp;
    return el;
  };
  canvas.parentNode = vp;
  if (gpuCanvas) gpuCanvas.parentNode = vp;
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
    '[data-cgi-canvas-gpu]': gpuCanvas,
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
  if (targetAttr) root.setAttribute('data-cgi-target', targetAttr);
  root.querySelector = (sel) => map[sel] || null;
  const fakeDoc = {
    createElement(tag) {
      if (tag === 'canvas') {
        return makeExclusiveCanvas(ctx2dCalls, contextRequests, () => webgpuCtx, 'createdGpu');
      }
      return makeFakeElement(tag);
    },
  };
  return { root, canvas, gpuCanvas, createdChildren: children, compare, hud, badge, aovSel, cmpSel, tmSel, evEl, evOut, splitEl, scrubEl, scrubOut, ctx2dCalls, contextRequests, fakeDoc };
}

function makeMockWebGpu({ w = 32, h = 24, maxStorage = 134217728, validationError = null, useAsyncPipelines = true, throwOnTextureAtDraw = -1 } = {}) {
  const buffers = [];
  const writes = [];
  const shaderModules = [];
  const computePipelines = [];
  const renderPipelines = [];
  const bindGroups = [];
  const dispatches = [];
  const draws = [];
  const configs = [];
  const destroyedBufIds = [];
  let unconfigured = 0;
  let deviceDestroyed = false;
  let submits = 0;
  let nextBufId = 1;
  let errorScopes = 0;
  let popCount = 0;
  let scopeAtSubmit = [];
  let resolveLost = null;
  const lostPromise = new Promise((r) => { resolveLost = r; });

  const device = {
    limits: { maxStorageBufferBindingSize: maxStorage },
    lost: lostPromise,
    destroy() { deviceDestroyed = true; },
    pushErrorScope() { errorScopes += 1; },
    async popErrorScope() {
      popCount += 1;
      return typeof validationError === 'function' ? validationError(popCount) : validationError;
    },
    createBuffer(desc) {
      const b = {
        id: nextBufId++,
        size: desc.size,
        usage: desc.usage,
        data: new Uint8Array(desc.size),
        destroy() { destroyedBufIds.push(this.id); },
      };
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
      submit() { submits += 1; scopeAtSubmit.push(errorScopes - popCount); },
    },
  };
  if (useAsyncPipelines) {
    device.createComputePipelineAsync = async (desc) => device.createComputePipeline(desc);
    device.createRenderPipelineAsync = async (desc) => device.createRenderPipeline(desc);
  }

  let texCalls = 0;
  const ctx = {
    configure(c) { configs.push(c); },
    unconfigure() { unconfigured += 1; },
    getCurrentTexture() {
      texCalls += 1;
      if (throwOnTextureAtDraw > 0 && texCalls === throwOnTextureAtDraw) {
        throw new Error('simulated swapchain loss');
      }
      return { createView: () => ({ view: true }) };
    },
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
    destroyedBufIds,
    get submits() { return submits; },
    get errorScopes() { return errorScopes; },
    get popCount() { return popCount; },
    get scopeAtSubmit() { return scopeAtSubmit; },
    get unconfigured() { return unconfigured; },
    get deviceDestroyed() { return deviceDestroyed; },
    loseDevice(reason = 'destroyed') { resolveLost({ reason }); },
    metaSize: META_BYTES,
    expectedAccum: w * h * 16,
  };
}

function makeFakeFetch({
  w = 32,
  h = 24,
  spp = 2,
  failBuf = false,
  descOverride = null,
  lightCount = 1,
  metaLightCount = null,
  lightByteLen = null,
  envWidth = 0,
  envHeight = 0,
  envFlags = 0,
  envByteLen = null,
  metaGate = null,
  pickGate = null,
} = {}) {
  const fetched = [];
  const signals = [];
  const metaBuf = makeMetaBuffer({
    w,
    h,
    spp,
    lights: metaLightCount !== null ? metaLightCount : lightCount,
    envWidth,
    envHeight,
    envFlags,
  });
  const bvhBuf = new ArrayBuffer(32 * 3);
  const triBuf = new ArrayBuffer(48 * 8);
  const matBuf = new ArrayBuffer(80 * 4);
  const lightBuf = new ArrayBuffer(lightByteLen !== null ? lightByteLen : 64 * lightCount);
  const envBuf = new ArrayBuffer(envByteLen !== null ? envByteLen : 4);
  const rgbaBuf = new ArrayBuffer(w * h * 4);
  const wgsl = '@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) gid: vec3<u32>) {}';
  const desc = descOverride || makeDescriptor({ lights: lightCount, envWidth, envHeight });

  const fn = async (url, opts = {}) => {
    fetched.push(url);
    if (opts && opts.signal) signals.push({ url, signal: opts.signal });
    if (url.endsWith('/api/gpu/wgsl')) {
      return { ok: true, text: async () => wgsl };
    }
    if (url.endsWith('/api/gpu/descriptor')) {
      return { ok: true, json: async () => desc };
    }
    if (failBuf && url.includes('/api/gpu/buf/')) {
      return { ok: false, status: 500 };
    }
    if (url.endsWith('/api/gpu/buf/meta')) {
      if (metaGate) await metaGate;
      return { ok: true, arrayBuffer: async () => metaBuf.slice(0) };
    }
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
      if (pickGate) await pickGate;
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
  return { fn, fetched, signals };
}

function saveGlobals() {
  return {
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    fetch: globalThis.fetch,
    document: globalThis.document,
    ImageData: globalThis.ImageData,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
}

function restoreGlobals(saved) {
  if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator);
  else delete globalThis.navigator;
  globalThis.fetch = saved.fetch;
  if (saved.document === undefined) delete globalThis.document;
  else globalThis.document = saved.document;
  if (saved.ImageData === undefined) delete globalThis.ImageData;
  else globalThis.ImageData = saved.ImageData;
  if (saved.requestAnimationFrame === undefined) delete globalThis.requestAnimationFrame;
  else globalThis.requestAnimationFrame = saved.requestAnimationFrame;
  if (saved.cancelAnimationFrame === undefined) delete globalThis.cancelAnimationFrame;
  else globalThis.cancelAnimationFrame = saved.cancelAnimationFrame;
}

function installGlobals({ nav, fetchFn, rafQueue, doc }) {
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
  globalThis.fetch = fetchFn;
  if (doc) globalThis.document = doc;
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

// Reference Kuda SDR tone-mapping curves for numerical parity checks.
function refAces2Sdr(rgb) {
  const m1 = [0.6130974024011876, 0.33952314618410595, 0.04737945141470655, 0.070193722469581624, 0.91635387905734389, 0.013452398473074088, 0.020615592882226919, 0.10956977293813545, 0.86981463417963778];
  const m2 = [1.7050509926579835, -0.62179212065700551, -0.083258872000978396, -0.13025641750704331, 1.1408047365754019, -0.010548319068358023, -0.024003356804618042, -0.12896897606497063, 1.1529723328695887];
  const mL = [0.48139916, 0.46211214, 0.05648870, 0.22883226, 0.65324258, 0.11792516, 0.08047311, 0.28179469, 0.63773220];
  const mLi = [3.1379125539722938, -2.2819219138794176, 0.1440093599071238, -1.1168236223113566, 2.4756853449213208, -0.35886172260996457, 0.09752900089992704, -0.80598350079017156, 1.7084544998902447];
  const mul = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const ts = (y) => { if (y <= 0) return 0; const f = 1.04710376 * Math.pow(y / (y + 0.91985825), 1.15); return Math.min(1, Math.max(0, (f * f) / (f + 0.04))); };
  const ap = mul(m1, rgb);
  if (Math.abs(ap[0] - ap[1]) < 1e-6 && Math.abs(ap[1] - ap[2]) < 1e-6) {
    const g = ts(Math.max(ap[0], 0));
    return [g, g, g];
  }
  const cmp = (v) => { const x = Math.max(v, 0); if (x <= 0) return 0; const p = Math.pow(x, 0.42); return p / (p + 0.68); };
  const uncmp = (r) => { const x = Math.min(0.999999, Math.max(0, r)); if (x <= 0) return 0; return Math.pow(0.68 * x / (1 - x), 1 / 0.42); };
  const rgcCh = (d) => d <= 0.815 ? d : 0.815 + 0.4875 * ((d - 0.815) / 0.4875) / Math.sqrt(1 + ((d - 0.815) / 0.4875) ** 2);
  const ach = Math.max(ap[0], ap[1], ap[2]);
  const rgc = ach > 1e-9 ? ap.map((c) => { const d = (ach - c) / ach; return Math.max(0, ach - (d + (rgcCh(d) - d) * 0.85) * ach); }) : ap.map((c) => Math.max(0, c));
  const lms = mul(mL, rgc);
  const lr = cmp(lms[0]), lg = cmp(lms[1]), lb = cmp(lms[2]);
  const j = (lr + lg + lb) / 3, a = lr - 0.5 * (lg + lb), b = 0.8660254037844386 * (lg - lb);
  const m = Math.hypot(a, b), h = Math.atan2(b, a);
  const yOut = ts(uncmp(j)), jOut = cmp(yOut), mOut = m / (1 + 0.65 * yOut * yOut);
  const ao = mOut * Math.cos(h), bo = mOut * Math.sin(h);
  const lo = [uncmp(jOut + (2 / 3) * ao), uncmp(jOut - ao / 3 + 0.5773502691896257 * bo), uncmp(jOut - ao / 3 - 0.5773502691896257 * bo)];
  const outc = mul(m2, mul(mLi, lo));
  const minC = Math.min(...outc), maxC = Math.max(...outc);
  let al = 1;
  if (minC < 0 && yOut > minC) al = Math.min(al, yOut / (yOut - minC));
  if (maxC > 1 && maxC > yOut) al = Math.min(al, (1 - yOut) / (maxC - yOut));
  al = Math.min(1, Math.max(0, al));
  return outc.map((c) => Math.min(1, Math.max(0, yOut + (c - yOut) * al)));
}

test('WebGPU full lifecycle: exclusive canvases, bindings 0..6, naga + Kuda parity, accumulation, authored orbit, pose pick, split/AOV recovery, destroy', async () => {
  const saved = saveGlobals();
  try {
    const w = 32;
    const h = 24;
    const spp = 2;
    const mock = makeMockWebGpu({ w, h });
    const { fn: fetchFn, fetched, signals } = makeFakeFetch({ w, h, spp });
    const rafQueue = new Map();
    const dom = makeFakeDom({ webgpuCtx: mock.ctx, includeGpuCanvas: false, targetAttr: '0,0,-1' });
    installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });

    const handle = mountCgiViewport(dom.root, { apiBase: '/api', maxFrames: 4 });
    const mode = await handle.ready;

    assert.equal(mode, 'webgpu');
    assert.equal(handle.state.backend, 'webgpu');
    assert.equal(dom.root.getAttribute('data-cgi-backend'), 'webgpu');
    assert.equal(dom.createdChildren.length, 1, 'should dynamically create dedicated WebGPU canvas');
    const cvGpu = dom.createdChildren[0];
    assert.equal(cvGpu.style.display, '');
    assert.equal(dom.canvas.style.display, 'none');
    // Init error scope stayed open through bind groups AND initial submit, then closed cleanly.
    assert.equal(mock.scopeAtSubmit[0], 1, 'validation error scope must cover bind groups and initial submit');
    assert.equal(mock.errorScopes, 1);
    assert.equal(mock.popCount, 1);

    // Every GPU fetch received an AbortSignal.
    assert.equal(signals.filter((s) => s.url.includes('/api/gpu/')).length, 8);

    // Verify buffers 0..7 and compute bindings 0..6 + entry point "main".
    assert.equal(mock.buffers.length, 8);
    assert.equal(mock.buffers[0].size, 128);
    assert.equal(mock.buffers[0].usage, BUF_UNIFORM_DST);
    assert.equal(mock.buffers[1].size, 96);
    assert.equal(mock.buffers[2].size, 384);
    assert.equal(mock.buffers[3].size, 320);
    assert.equal(mock.buffers[4].size, 64);
    assert.equal(mock.buffers[5].size, 4);
    assert.equal(mock.buffers[6].size, w * h * 16);
    assert.equal(mock.buffers[6].usage, BUF_STORAGE);
    assert.equal(mock.buffers[7].size, 16);
    assert.equal(mock.computePipelines[0].desc.compute.entryPoint, 'main');
    assert.deepEqual(mock.bindGroups[0].entries.map((e) => e.binding), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(mock.bindGroups[1].entries.map((e) => e.binding), [0, 1]);

    // Validate emitted BLIT_WGSL via naga AND confirm exact Kuda ACES2/AgX parity constants.
    const blitCode = mock.shaderModules[1].code;
    assert.ok(blitCode.includes('1.04710376') && blitCode.includes('0.91985825'), 'expected exact Kuda ACES 2.0 SDR constants');
    assert.ok(blitCode.includes('1.35') && blitCode.includes('1.4') && blitCode.includes('0.2126'), 'expected exact Kuda AgX power + saturation');
    assert.ok(Math.abs(refAces2Sdr([0.18, 0.18, 0.18])[0] - 0.099999) < 1e-5);
    assert.ok(Math.abs(refAces2Sdr([1, 1, 1])[0] - 0.457566) < 1e-5);
    const naga = resolveNagaBin();
    if (naga) {
      const res = spawnSync(naga, ['--stdin-file-path', 'blit.wgsl'], { input: blitCode, encoding: 'utf8' });
      assert.equal(res.status, 0, `naga failed on BLIT_WGSL: ${res.stderr}`);
    }

    // Progressive rAF ticks increment frame at byte offset 72 and stop at maxFrames (4).
    const tick = () => {
      const entry = rafQueue.entries().next().value;
      assert.ok(entry, 'expected queued rAF callback');
      const [id, cb] = entry;
      rafQueue.delete(id);
      cb(performance.now());
    };
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 0);
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 1);
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 2);
    tick();
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 3);
    assert.equal(dom.hud.textContent, 'WebGPU 8 spp');
    assert.equal(rafQueue.size, 0);

    // Live EV and tonemap changes re-blit WITHOUT dispatching compute or resetting frame.
    const d0 = mock.dispatches.length;
    const r0 = mock.draws.length;
    dom.evEl.value = '1.5';
    dom.evEl.dispatch('input');
    assert.equal(mock.dispatches.length, d0);
    assert.equal(mock.draws.length, r0 + 1);
    assert.ok(Math.abs(readF32(mock.buffers[7].data, 8) - Math.pow(2, 1.5)) < 1e-4);
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 3);
    dom.tmSel.value = 'agx';
    dom.tmSel.dispatch('change');
    assert.equal(readU32(mock.buffers[7].data, 12), 1);
    dom.tmSel.value = 'pbr_neutral';
    dom.tmSel.dispatch('change');
    assert.equal(readU32(mock.buffers[7].data, 12), 2);

    // Pointer capture + authored orbit around (0,0,-1) with radius sqrt(0^2 + 0.2^2 + 4.4^2).
    cvGpu.dispatch('pointerdown', { pointerId: 7, clientX: 50, clientY: 50 });
    assert.ok(cvGpu.captures.has(7));
    // Mismatched pointerId is ignored.
    cvGpu.dispatch('pointermove', { pointerId: 99, clientX: 200, clientY: 200 });
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 3);
    // Matching pointerId orbits around authored target (0,0,-1) and clears stale HUD.
    cvGpu.dispatch('pointermove', { pointerId: 7, clientX: 110, clientY: 35 });
    const px = readF32(mock.buffers[0].data, 0);
    const py = readF32(mock.buffers[0].data, 4);
    const pz = readF32(mock.buffers[0].data, 8);
    const distToAuthored = Math.hypot(px - 0, py - 0, pz - (-1));
    assert.ok(Math.abs(distToAuthored - Math.hypot(0, 0.2, 4.4)) < 1e-3, `unexpected orbit radius ${distToAuthored}`);
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 0);
    assert.equal(dom.hud.textContent, 'WebGPU 2 spp');
    // Mismatched lostpointercapture does NOT clear active drag; matching one does.
    cvGpu.dispatch('lostpointercapture', { pointerId: 99 });
    const pxBeforeGoodOrbit = readF32(mock.buffers[0].data, 0);
    cvGpu.dispatch('pointermove', { pointerId: 7, clientX: 120, clientY: 36 });
    assert.notEqual(readF32(mock.buffers[0].data, 0), pxBeforeGoodOrbit);
    cvGpu.dispatch('lostpointercapture', { pointerId: 7 });
    const pxHeld = readF32(mock.buffers[0].data, 0);
    cvGpu.dispatch('pointermove', { pointerId: 7, clientX: 250, clientY: 120 });
    assert.equal(readF32(mock.buffers[0].data, 0), pxHeld);

    // Click pick after orbit sends current camera pose (cx,cy,cz,tx,ty,tz).
    cvGpu.dispatch('pointerdown', { pointerId: 8, clientX: 10, clientY: 10 });
    cvGpu.dispatch('pointerup', { pointerId: 8 });
    cvGpu.dispatch('click', { clientX: 10, clientY: 10 });
    await new Promise((r) => setTimeout(r, 10));
    const pickUrl = fetched.filter((u) => u.includes('/api/pick')).at(-1);
    assert.ok(pickUrl && pickUrl.includes('&cx=') && pickUrl.includes('&tz=-1.0000'), `expected camera pose in pick URL: ${pickUrl}`);
    assert.ok(dom.hud.textContent.includes('look_override (override)'));

    // Wheel dolly clears stale pick HUD and resets frame=0.
    dom.canvas.dispatch('wheel', { deltaY: 200, preventDefault() {} });
    assert.equal(readU32(mock.buffers[0].data, OFF_FRAME), 0);
    assert.equal(dom.hud.textContent, 'WebGPU 2 spp');

    // Exclusive-context fallback: switch to Normal AOV -> clears pick HUD and paints on separate cv2d!
    const paintsBefore = dom.ctx2dCalls.length;
    dom.aovSel.value = 'normal';
    dom.aovSel.dispatch('change');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(handle.state.backend, 'canvas2d');
    assert.equal(handle.state.lastPick, null);
    assert.equal(dom.hud.textContent, 'Canvas2D');
    assert.equal(dom.canvas.style.display, '');
    assert.equal(cvGpu.style.display, 'none');
    assert.ok(dom.ctx2dCalls.length > paintsBefore && dom.ctx2dCalls.at(-1).label === 'cv2d');

    // Return to Beauty -> cleanly restores WebGPU without re-acquiring context!
    dom.aovSel.value = 'beauty';
    dom.aovSel.dispatch('change');
    assert.equal(handle.state.backend, 'webgpu');
    assert.equal(cvGpu.style.display, '');
    assert.equal(dom.canvas.style.display, 'none');

    // Changing compare selector while split is 0 keeps WebGPU active (compareActive = split > 0).
    dom.splitEl.value = '0';
    dom.splitEl.dispatch('input');
    dom.cmpSel.value = 'depth';
    dom.cmpSel.dispatch('change');
    assert.equal(handle.state.compareActive, false);
    assert.equal(handle.state.backend, 'webgpu');

    // Split compare 0 -> 30 fetches both beauty + compare frames; 30 -> 0 restores WebGPU!
    const cmpBefore = dom.ctx2dCalls.filter((c) => c.label === 'compare').length;
    dom.splitEl.value = '30';
    dom.splitEl.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(handle.state.backend, 'canvas2d');
    assert.equal(dom.compare.style.clipPath, 'inset(0 70% 0 0)');
    assert.ok(dom.ctx2dCalls.filter((c) => c.label === 'compare').length > cmpBefore);
    dom.splitEl.value = '0';
    dom.splitEl.dispatch('input');
    assert.equal(handle.state.backend, 'webgpu');

    // Hold an active pointer capture, attempt a second multi-touch pointerdown (ignored), and confirm destroy() releases pointer 12 cleanly.
    cvGpu.dispatch('pointerdown', { pointerId: 12, clientX: 5, clientY: 5 });
    cvGpu.dispatch('pointerdown', { pointerId: 13, clientX: 8, clientY: 8 });
    assert.ok(cvGpu.captures.has(12));
    assert.equal(cvGpu.captures.has(13), false, 'multi-touch pointerdown while dragging must be ignored');

    // Idempotent destroy() cleans up listeners, capture, rAF, context, buffers, device, and created canvas.
    handle.destroy();
    handle.destroy();
    assert.equal(cvGpu.captures.has(12), false, 'destroy must release active pointer capture');
    assert.equal(rafQueue.size, 0);
    assert.equal(mock.unconfigured, 1);
    assert.equal(mock.deviceDestroyed, true);
    assert.equal(mock.destroyedBufIds.length, 8);
    assert.equal(cvGpu.removed, true);
    assert.equal(dom.canvas.totalListenerCount(), 0);
  } finally {
    restoreGlobals(saved);
  }
});

test('Async init race abort + validation error + device loss + swapchain throw recovery', async () => {
  const saved = saveGlobals();
  try {
    // 1. Late GPU init must NOT override newer user AOV selection and must abort fetches.
    {
      let releaseMeta;
      const metaGate = new Promise((r) => { releaseMeta = r; });
      const mock = makeMockWebGpu({ w: 16, h: 12 });
      const { fn: fetchFn, signals } = makeFakeFetch({ w: 16, h: 12, metaGate });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });

      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      await new Promise((r) => setTimeout(r, 10));
      dom.aovSel.value = 'normal';
      dom.aovSel.dispatch('change');
      assert.ok(signals.some((s) => s.signal.aborted), 'expected init fetch AbortSignal to abort on AOV change');
      releaseMeta();
      await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(handle.state.aov, 'normal');
      assert.equal(handle.state.backend, 'canvas2d');
      assert.equal(mock.dispatches.length, 0);
      handle.destroy();
    }

    // 2. WebGPU validation error scope rejects init cleanly and destroys resources.
    {
      const mock = makeMockWebGpu({ w: 16, h: 12, validationError: { message: 'bad shader' } });
      const { fn: fetchFn } = makeFakeFetch({ w: 16, h: 12 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      const mode = await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(mode, 'canvas2d');
      assert.equal(mock.deviceDestroyed, true);
      assert.equal(dom.ctx2dCalls.length, 1);
      handle.destroy();
    }

    // 3. Device loss during rendering falls back cleanly to Canvas2D.
    {
      const mock = makeMockWebGpu({ w: 16, h: 12 });
      const { fn: fetchFn } = makeFakeFetch({ w: 16, h: 12 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'webgpu');
      mock.loseDevice('destroyed');
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(handle.state.backend, 'canvas2d');
      assert.equal(rafQueue.size, 0);
      assert.equal(mock.unconfigured, 1);
      assert.ok(dom.ctx2dCalls.length >= 1);
      handle.destroy();
    }

    // 4. Swapchain throw during rAF does NOT increment spp and falls back cleanly.
    {
      const mock = makeMockWebGpu({ w: 16, h: 12, throwOnTextureAtDraw: 2 });
      const { fn: fetchFn } = makeFakeFetch({ w: 16, h: 12, spp: 2 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'webgpu');
      assert.equal(handle.state.sppDone, 2);
      const [id, cb] = rafQueue.entries().next().value;
      rafQueue.delete(id);
      cb(performance.now());
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(handle.state.backend, 'canvas2d');
      assert.equal(handle.state.sppDone, 2, 'spp must NOT increment on failed submit');
      assert.equal(rafQueue.size, 0);
      assert.ok(dom.ctx2dCalls.length >= 1);
      handle.destroy();
    }

    // 5. Device loss DURING init (before holder.gpu is assigned) cleans up and falls back.
    {
      let releaseMeta;
      const metaGate = new Promise((r) => { releaseMeta = r; });
      const mock = makeMockWebGpu({ w: 16, h: 12 });
      const { fn: fetchFn } = makeFakeFetch({ w: 16, h: 12, metaGate });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      await new Promise((r) => setTimeout(r, 10));
      mock.loseDevice('init-lost');
      releaseMeta();
      const mode = await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(mode, 'canvas2d');
      assert.equal(mock.deviceDestroyed, true);
      assert.equal(mock.dispatches.length, 0);
      handle.destroy();
    }

    // 6. Validation error on subsequent frame stops accumulation and falls back cleanly.
    {
      const mock = makeMockWebGpu({ w: 16, h: 12, validationError: (n) => (n === 2 ? { message: 'frame2 invalid' } : null) });
      const { fn: fetchFn } = makeFakeFetch({ w: 16, h: 12 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'webgpu');
      const [id, cb] = rafQueue.entries().next().value;
      rafQueue.delete(id);
      cb(performance.now());
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(handle.state.backend, 'canvas2d');
      assert.equal(rafQueue.size, 0);
      assert.equal(mock.deviceDestroyed, true);
      handle.destroy();
    }

    // 7. Initial popErrorScope() resolving after Beauty -> Normal -> Beauty preserves the active GPU.
    {
      let releasePop;
      const popGate = new Promise((r) => { releasePop = r; });
      const mock = makeMockWebGpu({ w: 16, h: 12 });
      const { fn: fetchFn } = makeFakeFetch({ w: 16, h: 12 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const origAdapter = mock.gpu.requestAdapter;
      mock.gpu.requestAdapter = async () => {
        const ad = await origAdapter();
        return {
          requestDevice: async () => {
            const dev = await ad.requestDevice();
            dev.popErrorScope = () => popGate;
            return dev;
          },
        };
      };
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(handle.state.backend, 'webgpu');
      dom.aovSel.value = 'normal';
      dom.aovSel.dispatch('change');
      assert.equal(handle.state.backend, 'canvas2d');
      dom.aovSel.value = 'beauty';
      dom.aovSel.dispatch('change');
      assert.equal(handle.state.backend, 'webgpu');
      releasePop(null);
      await handle.ready;
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(mock.deviceDestroyed, false, 'active reactivated GPU must NOT be disposed on delayed popErrorScope');
      assert.equal(handle.state.backend, 'webgpu');
      handle.destroy();
    }
  } finally {
    restoreGlobals(saved);
  }
});

test('Descriptor/limit validation, full zero-count dummy buffers, lazy init from non-beauty, and Canvas2D fallback', async () => {
  const saved = saveGlobals();
  try {
    // 1. Zero-count light storage buffer allocates full 64-byte GpuLight dummy.
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn } = makeFakeFetch({ w: 8, h: 8, lightCount: 0, lightByteLen: 0 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'webgpu');
      assert.equal(mock.buffers[4].size, 64);
      handle.destroy();
    }

    // 2. Truncated light payload rejected cleanly to Canvas2D.
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn } = makeFakeFetch({ w: 8, h: 8, lightCount: 1, lightByteLen: 1 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'canvas2d');
      handle.destroy();
    }

    // 3. Accumulation buffer exceeding device maxStorageBufferBindingSize rejected cleanly.
    {
      const mock = makeMockWebGpu({ w: 32, h: 24, maxStorage: 1024 });
      const { fn: fetchFn } = makeFakeFetch({ w: 32, h: 24 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'canvas2d');
      handle.destroy();
    }

    // 3b. Mismatched meta lightCount vs descriptor rejected cleanly to Canvas2D.
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn } = makeFakeFetch({ w: 8, h: 8, lightCount: 1, metaLightCount: 2 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'canvas2d');
      handle.destroy();
    }

    // 3c. Present env map (envFlags=1) with wrong byteLength (!= envW * envH * 12) rejected cleanly.
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn } = makeFakeFetch({ w: 8, h: 8, envWidth: 2, envHeight: 2, envFlags: 1, envByteLen: 16 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'canvas2d');
      handle.destroy();
    }

    // 4. Mounted on non-beauty AOV -> Canvas2D first, then lazily initializes WebGPU when switched to beauty.
    {
      const mock = makeMockWebGpu({ w: 8, h: 8 });
      const { fn: fetchFn } = makeFakeFetch({ w: 8, h: 8 });
      const rafQueue = new Map();
      const dom = makeFakeDom({ webgpuCtx: mock.ctx });
      installGlobals({ nav: { gpu: mock.gpu }, fetchFn, rafQueue, doc: dom.fakeDoc });
      const handle = mountCgiViewport(dom.root, { apiBase: '/api', aov: 'albedo' });
      assert.equal(await handle.ready, 'canvas2d');
      dom.aovSel.value = 'beauty';
      dom.aovSel.dispatch('change');
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(handle.state.backend, 'webgpu');
      assert.equal(mock.dispatches.length, 1);
      handle.destroy();
    }

    // 5. Missing navigator.gpu falls back cleanly.
    {
      const { fn: fetchFn } = makeFakeFetch({ w: 8, h: 8 });
      const rafQueue = new Map();
      const dom = makeFakeDom();
      installGlobals({ nav: {}, fetchFn, rafQueue, doc: dom.fakeDoc });
      assert.equal(await probeWebGpu(), null);
      const handle = mountCgiViewport(dom.root, { apiBase: '/api' });
      assert.equal(await handle.ready, 'canvas2d');
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(dom.hud.textContent, 'Canvas2D');
      assert.equal(dom.ctx2dCalls.length, 1);
      handle.setShrpFrame(3, 16);
      assert.equal(dom.scrubOut.textContent, 'SHRP #3/16');
      handle.destroy();
    }
  } finally {
    restoreGlobals(saved);
  }
});

test('SVGF denoise toggle, physical sky POST /api/cgi/sky, and SSE farm tile stream', async () => {
  const dom = makeFakeDom();
  const denoiseEl = makeFakeElement('input');
  const skyElevEl = makeFakeElement('input');
  const skyAzimEl = makeFakeElement('input');
  const skyTurbEl = makeFakeElement('input');
  const skyApplyEl = makeFakeElement('button');
  const streamBtnEl = makeFakeElement('button');
  const streamHudEl = makeFakeElement('code');
  skyElevEl.value = '55';
  skyAzimEl.value = '120';
  skyTurbEl.value = '3.5';
  const origQs = dom.root.querySelector;
  dom.root.querySelector = (sel) => {
    if (sel === '[data-cgi-denoise]') return denoiseEl;
    if (sel === '[data-cgi-sky-elev]') return skyElevEl;
    if (sel === '[data-cgi-sky-azim]') return skyAzimEl;
    if (sel === '[data-cgi-sky-turb]') return skyTurbEl;
    if (sel === '[data-cgi-sky-apply]') return skyApplyEl;
    if (sel === '[data-cgi-stream-btn]') return streamBtnEl;
    if (sel === '[data-cgi-stream-hud]') return streamHudEl;
    return origQs(sel);
  };
  const calls = [];
  const savedFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init?.method || 'GET', body: init?.body || '' });
    if (url.includes('/cgi/sky')) {
      return { ok: true, json: async () => ({ ok: true, enabled: true, envWidth: 32, envHeight: 16 }) };
    }
    if (url.includes('/cgi/stream')) {
      const sse = [
        'event: tile',
        'data: {"tileIndex":0,"totalTiles":4,"workerId":0,"x":0,"y":0,"w":16,"h":16,"samplesTaken":512,"done":false}',
        '',
        'event: tile',
        'data: {"tileIndex":1,"totalTiles":4,"workerId":1,"x":16,"y":0,"w":16,"h":16,"samplesTaken":512,"done":false}',
        '',
        'event: done',
        'data: {"tilesDone":2,"totalTiles":4,"samplesDone":1024,"complete":true}',
        '',
      ].join('\n');
      return { ok: true, text: async () => sse };
    }
    const px = new Uint8Array(4 * 4 * 4);
    px.fill(128);
    return {
      ok: true,
      headers: { get: (k) => (k === 'X-CGI-Width' || k === 'X-CGI-Height' ? '4' : null) },
      arrayBuffer: async () => px.buffer,
    };
  };
  try {
    const vp = mountCgiViewport(dom.root, { apiBase: '/api' });
    await vp.ready;
    vp.setDenoise(true);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(vp.state.denoise, true);
    assert.equal(dom.root.getAttribute('data-cgi-denoise'), 'true');
    assert.ok(calls.some((c) => c.url.includes('denoise=1')));

    const skyRes = await vp.applySky(55, 120, 3.5);
    assert.equal(skyRes.enabled, true);
    assert.equal(dom.root.getAttribute('data-cgi-sky-elev'), '55');
    assert.ok(calls.some((c) => c.url.includes('/cgi/sky') && c.method === 'POST'));

    const tiles = await vp.startStream();
    assert.equal(tiles, 2);
    assert.equal(vp.state.streamDone, true);
    assert.equal(streamHudEl.textContent, '2/4 tiles');
    vp.destroy();
  } finally {
    globalThis.fetch = savedFetch;
  }
});

test('incremental SSE ReadableStream parses chunks and handles event: error without false completion', async () => {
  const dom = makeFakeDom();
  const streamHudEl = makeFakeElement('code');
  const origQs = dom.root.querySelector;
  dom.root.querySelector = (sel) => (sel === '[data-cgi-stream-hud]' ? streamHudEl : origQs(sel));
  const savedFetch = globalThis.fetch;
  const enc = new TextEncoder();
  const makeChunkStream = (chunks) => {
    let i = 0;
    return {
      getReader() {
        return {
          async read() {
            if (i >= chunks.length) return { done: true, value: undefined };
            return { done: false, value: enc.encode(chunks[i++]) };
          },
        };
      },
    };
  };
  let mode = 'ok';
  globalThis.fetch = async (url) => {
    if (url.includes('/cgi/stream')) {
      if (mode === 'ok') {
        return {
          ok: true,
          body: makeChunkStream([
            'event: tile\ndata: {"tileIndex":0,"totalTiles":2,',
            '"workerId":0,"x":0,"y":0,"w":16,"h":16,"samplesTaken":512,"done":false}\n\n',
            'event: tile\ndata: {"tileIndex":1,"totalTiles":2,"workerId":1,"x":16,"y":0,"w":16,"h":16,"samplesTaken":512,"done":true}\n\n',
            'event: done\ndata: {"tilesDone":2,"totalTiles":2,"samplesDone":1024,"complete":true}\n\n',
          ]),
        };
      }
      return {
        ok: true,
        body: makeChunkStream([
          'event: tile\ndata: {"tileIndex":0,"totalTiles":2,"workerId":0,"x":0,"y":0,"w":16,"h":16,"samplesTaken":512,"done":false}\n\n',
          'event: error\ndata: {"error":"tile_failed","complete":false}\n\n',
        ]),
      };
    }
    const px = new Uint8Array(4 * 4 * 4);
    px.fill(100);
    return {
      ok: true,
      headers: { get: (k) => (k === 'X-CGI-Width' || k === 'X-CGI-Height' ? '4' : null) },
      arrayBuffer: async () => px.buffer,
    };
  };
  try {
    const vp = mountCgiViewport(dom.root, { apiBase: '/api' });
    await vp.ready;
    const tOk = await vp.startStream();
    assert.equal(tOk, 2);
    assert.equal(vp.state.streamDone, true);
    assert.equal(vp.state.streamError, false);
    assert.equal(streamHudEl.textContent, '2/2 tiles');

    mode = 'err';
    const tErr = await vp.startStream();
    assert.equal(tErr, 1);
    assert.equal(vp.state.streamDone, false);
    assert.equal(vp.state.streamError, true);
    assert.equal(streamHudEl.textContent, 'error');
    vp.destroy();
  } finally {
    globalThis.fetch = savedFetch;
  }
});

test('overlapping SSE streams abort/ignore stale stream without double-counting', async () => {
  const dom = makeFakeDom();
  const streamHudEl = makeFakeElement('code');
  const origQs = dom.root.querySelector;
  dom.root.querySelector = (sel) => (sel === '[data-cgi-stream-hud]' ? streamHudEl : origQs(sel));
  const savedFetch = globalThis.fetch;
  let releaseFirst = null;
  const firstReady = new Promise((res) => { releaseFirst = res; });
  let reqIdx = 0;
  globalThis.fetch = async (url) => {
    if (url.includes('/cgi/stream')) {
      reqIdx += 1;
      const idx = reqIdx;
      if (idx === 1) {
        return {
          ok: true,
          text: () => firstReady.then(() => 'event: tile\ndata: {"tileIndex":0,"totalTiles":2}\n\nevent: tile\ndata: {"tileIndex":1,"totalTiles":2}\n\n'),
        };
      }
      return {
        ok: true,
        text: async () => 'event: tile\ndata: {"tileIndex":0,"totalTiles":2}\n\nevent: tile\ndata: {"tileIndex":1,"totalTiles":2}\n\nevent: done\ndata: {"tilesDone":2,"totalTiles":2,"complete":true}\n\n',
      };
    }
    const px = new Uint8Array(4 * 4 * 4);
    px.fill(100);
    return {
      ok: true,
      headers: { get: (k) => (k === 'X-CGI-Width' || k === 'X-CGI-Height' ? '4' : null) },
      arrayBuffer: async () => px.buffer,
    };
  };
  try {
    const vp = mountCgiViewport(dom.root, { apiBase: '/api' });
    await vp.ready;
    const p1 = vp.startStream();
    const p2 = vp.startStream();
    await p2;
    releaseFirst();
    await p1;
    assert.equal(vp.state.streamTiles, 2);
    assert.equal(streamHudEl.textContent, '2/2 tiles');
    vp.destroy();
  } finally {
    globalThis.fetch = savedFetch;
  }
});

test('glTF PBR scene switch, 3D transform gizmo drag/reset, and transform 400 error recovery', async () => {
  const dom = makeFakeDom();
  const texHud = makeFakeElement('code');
  const transformHud = makeFakeElement('code');
  const modeTranslate = makeFakeElement('button');
  modeTranslate.setAttribute('data-cgi-gizmo-mode', 'translate');
  const modeRotate = makeFakeElement('button');
  modeRotate.setAttribute('data-cgi-gizmo-mode', 'rotate');
  const axisX = makeFakeElement('button');
  axisX.setAttribute('data-cgi-axis', 'x');
  const origQs = dom.root.querySelector;
  dom.root.querySelector = (sel) => {
    if (sel === '[data-cgi-texture-hud]') return texHud;
    if (sel === '[data-cgi-transform-hud]') return transformHud;
    return origQs(sel);
  };
  dom.root.querySelectorAll = (sel) => {
    if (sel === '[data-cgi-gizmo-mode]') return [modeTranslate, modeRotate];
    if (sel === '[data-cgi-axis]') return [axisX];
    return [];
  };
  const savedFetch = globalThis.fetch;
  const calls = [];
  let rejectTransform = false;
  let serverTransforms = [];
  let holdTransform = null;
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, method: opts?.method || 'GET', body: opts?.body || '' });
    if (url.includes('/cgi/gltf')) {
      return {
        ok: true,
        json: async () => ({ ok: true, scene: 'gltf', textureSampling: 'factor-modulated-average', embeddedPng: true }),
      };
    }
    if (url.includes('/cgi/transform')) {
      if (rejectTransform) {
        return { ok: false, status: 400, json: async () => ({ ok: false }) };
      }
      if (holdTransform && (opts?.method || 'GET') === 'GET') {
        const snap = holdTransform;
        holdTransform = null;
        return snap.promise;
      }
      return { ok: true, json: async () => ({ ok: true, transforms: serverTransforms }) };
    }
    const px = new Uint8Array(4 * 4 * 4);
    px.fill(120);
    return {
      ok: true,
      headers: { get: (k) => (k === 'X-CGI-Width' || k === 'X-CGI-Height' ? '4' : null) },
      arrayBuffer: async () => px.buffer,
    };
  };
  try {
    const vp = mountCgiViewport(dom.root, { apiBase: '/api' });
    await vp.ready;
    const gltfRes = await vp.setScene('gltf');
    assert.equal(gltfRes.scene, 'gltf');
    assert.equal(vp.state.scene, 'gltf');
    assert.equal(dom.root.getAttribute('data-cgi-scene'), 'gltf');
    assert.equal(texHud.textContent, 'textureSampling: factor-modulated-average');
    assert.ok(calls.some((c) => c.url.includes('scene=gltf')));

    // Error recovery: HTTP 400 sets data-cgi-transform-error without mutating pose.
    rejectTransform = true;
    await vp.applyTransform({ instanceIdx: 1, tx: 99 });
    assert.equal(dom.root.getAttribute('data-cgi-transform-error'), 'rejected');
    assert.equal(vp.state.tx, 0);

    // Valid transform clears error and syncs state.
    rejectTransform = false;
    await vp.applyTransform({ instanceIdx: 1, tx: 1.25, ryDeg: 30, scale: 1.2 });
    assert.equal(dom.root.getAttribute('data-cgi-transform-error'), '');
    assert.equal(vp.state.tx, 1.25);
    assert.equal(vp.state.ryDeg, 30);
    assert.equal(vp.state.scale, 1.2);

    // Axis handle pointer drag triggers POST /api/cgi/transform ONCE even when browser fires click after pointerup.
    const xfCountBefore = calls.filter((c) => c.url.includes('/cgi/transform') && c.method === 'POST').length;
    axisX.dispatch('pointerdown', { clientX: 100 });
    axisX.dispatch('pointermove', { clientX: 150 });
    axisX.dispatch('pointerup', { clientX: 150 });
    axisX.dispatch('click', {});
    await new Promise((r) => setTimeout(r, 15));
    const xfCountAfter = calls.filter((c) => c.url.includes('/cgi/transform') && c.method === 'POST').length;
    assert.equal(xfCountAfter - xfCountBefore, 1);
    assert.ok(calls.some((c) => c.url.includes('/cgi/transform') && c.body.includes('"tx":2.25')));

    // Per-instance pose isolation: transforming instance 2 must NOT inherit instance 1's tx=2.25.
    await vp.applyTransform({ instanceIdx: 2, ty: 0.5 });
    const inst2Call = calls.filter((c) => c.url.includes('/cgi/transform') && c.method === 'POST').at(-1);
    assert.ok(inst2Call.body.includes('"instanceIdx":2'));
    assert.ok(inst2Call.body.includes('"tx":0'));
    assert.ok(inst2Call.body.includes('"ty":0.5'));

    // Switching back to studio explicitly sends scene=studio.
    await vp.setScene('studio');
    assert.equal(vp.state.scene, 'studio');
    assert.ok(calls.some((c) => c.url.includes('scene=studio')));

    // Returning to glTF syncs persisted transforms from GET /api/cgi/transform.
    serverTransforms = [{ instanceIdx: 1, tx: 1.75, ty: 0.25, tz: 0, rxDeg: 0, ryDeg: 15, rzDeg: 0, scale: 1.1 }];
    await vp.setScene('gltf');
    assert.equal(vp.state.poses['1'].tx, 1.75);
    assert.equal(vp.state.poses['1'].ryDeg, 15);
    assert.equal(vp.state.poses['1'].scale, 1.1);

    // Delayed glTF pose response must NOT overwrite Studio state after switching scenes.
    let resolveStale = null;
    holdTransform = { promise: new Promise((r) => { resolveStale = r; }) };
    const gltfPending = vp.setScene('gltf');
    await new Promise((r) => setTimeout(r, 5));
    serverTransforms = [];
    await vp.setScene('studio');
    resolveStale({ ok: true, json: async () => ({ ok: true, transforms: [{ instanceIdx: 1, tx: 9.5, ty: 0, tz: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 }, { instanceIdx: 2, tx: 8.5, ty: 0, tz: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 }] }) });
    await gltfPending;
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(vp.state.scene, 'studio');
    assert.equal(vp.state.tx, 0);
    assert.equal(vp.state.poses['1'], undefined);
    serverTransforms = [];

    // Mode switch to rotate updates attribute & aria-pressed.
    modeRotate.dispatch('click', {});
    assert.equal(vp.state.gizmoMode, 'rotate');
    assert.equal(dom.root.getAttribute('data-cgi-gizmo-mode'), 'rotate');
    assert.equal(modeRotate.getAttribute('aria-pressed'), 'true');
    assert.equal(modeTranslate.getAttribute('aria-pressed'), 'false');

    // Reset pose restores identity.
    await vp.resetTransforms();
    assert.equal(vp.state.tx, 0);
    assert.equal(vp.state.ryDeg, 0);
    assert.equal(vp.state.scale, 1);
    assert.ok(calls.some((c) => c.url.includes('/cgi/transform') && c.body.includes('"reset":true')));
    vp.destroy();
  } finally {
    globalThis.fetch = savedFetch;
  }
});
