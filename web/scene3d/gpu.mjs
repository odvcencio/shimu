// Minimal WebGPU FFI executor for Shimu's pure-Kuda 3D engine.
//
// Strict boundary:
// - ZERO GLB JSON parsing (accepts flat vertex/index BIN slices from Kuda WASM)
// - ZERO SLERP / skeletal hierarchy math (consumes flat joint mat4 palettes)
// - ZERO particle / ribbon / decal physics (consumes flat packed f32 buffers)

import { SHADERS, SHADER_STRIDES } from './shaders.mjs';

export { SHADERS, SHADER_STRIDES };

// ---------------------------------------------------------------------------
// KST1 wire format constants (must match shimu/scene3d/stage/stage.kd)
// ---------------------------------------------------------------------------
export const STAGE_MAGIC = 0x3154534b; // "KST1" little-endian
export const STAGE_VERSION = 1;
export const STAGE_HEADER_SIZE = 16;
export const COMMAND_HEADER_SIZE = 4;

export const KIND_CAMERA = 1;
export const KIND_MODEL = 2;
export const KIND_LIGHT = 3;
export const KIND_UNIFORMS = 4;
export const KIND_RIBBON = 5;
export const KIND_BURST = 6;
export const KIND_DECAL = 7;
export const KIND_POSTFX = 8;
export const KIND_MORPH = 9;
export const MORPH_MAX_WEIGHTS = 8;
export const KIND_ATMOSPHERE = 10;
export const ATMOSPHERE_SIZE = 40;

export const COMMAND_PAYLOAD_SIZES = Object.freeze({
  [KIND_CAMERA]: 36,
  [KIND_MODEL]: 84,
  [KIND_LIGHT]: 56,
  [KIND_UNIFORMS]: 8, // base; + 4 * n
  [KIND_RIBBON]: 28, // base; + 12 * pt_count
  [KIND_BURST]: 88,
  [KIND_DECAL]: 28,
  [KIND_POSTFX]: 24,
  [KIND_MORPH]: 12, // base; + 4 * weight_count (<= 8)
  [KIND_ATMOSPHERE]: 40,
});

// FNV-1a-32 byte hash matching shimu.scene3d.stage.HashName & shimu.web.kdb.HashID.
const _utf8 = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
export function hashName(input) {
  if (typeof input === 'number') return input >>> 0;
  const bytes = input instanceof Uint8Array
    ? input
    : (_utf8 ? _utf8.encode(String(input)) : Uint8Array.from(String(input), (c) => c.charCodeAt(0) & 0xff));
  let h = 2166136261 >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function toIdHash(key) {
  if (typeof key === 'number') return key >>> 0;
  if (typeof key === 'string' && /^\d+$/.test(key)) return Number(key) >>> 0;
  return hashName(key);
}

function toBytesView(src) {
  if (src instanceof Uint8Array) return src;
  if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  if (src instanceof ArrayBuffer) return new Uint8Array(src);
  throw new TypeError('Expected Uint8Array, TypedArray, or ArrayBuffer');
}

const MAX_KTX2_LEVELS = 16;
const MAX_KTX2_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
const MAX_OBJECT_UNIFORMS = 128;
const MAX_FILM_UNIFORMS = 12;
const NO_SHADOW_INDEX = 0xffffffff;

function allFinite(arr) {
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) return false;
  }
  return true;
}

function allFiniteF32(arr, count = arr.length) {
  for (let i = 0; i < count; i++) {
    const v = Math.fround(arr[i]);
    if (!Number.isFinite(v)) return false;
  }
  return true;
}

function toF32Slice(arr, count, staging) {
  if (arr instanceof Float32Array) return arr.subarray(0, count);
  if (staging && count <= staging.length) {
    for (let i = 0; i < count; i++) staging[i] = Math.fround(arr[i]);
    return staging.subarray(0, count);
  }
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) out[i] = Math.fround(arr[i]);
  return out;
}

function clampRowCount(arr, floatsPerRow, requested, capacity) {
  if (!arr || !arr.length) return 0;
  const available = Math.floor(arr.length / floatsPerRow);
  const maxRows = Math.min(available, capacity);
  if (requested === undefined || requested === null) return maxRows;
  if (!Number.isFinite(requested) || requested <= 0) return 0;
  return Math.min(Math.floor(requested), maxRows);
}

// Decodes one KST1 binary frame produced by shimu.scene3d.stage.
// Pure little-endian DataView decode — reuses slot objects when `out` is supplied.
export function decodeStageFrame(input, out = null) {
  const bytes = toBytesView(input);
  const frame = out || {
    tick: 0,
    opCount: 0,
    camera: null,
    models: [],
    lights: [],
    uniforms: [],
    ribbons: [],
    bursts: [],
    decals: [],
    morphs: [],
    postfx: null,
    atmosphere: null,
    error: null,
    _cam: { pos: [0, 0, 0], target: [0, 0, 0], fov: 45, near: 0.1, far: 100 },
    _postfx: { bloomThresh: 0, bloomStrength: 0, exposure: 1, contrast: 1, saturation: 1, vignette: 0 },
    _atmosphere: {
      ambientRgb: [0.14, 0.17, 0.24], envIntensity: 0.78,
      fogRgb: [0.027, 0.047, 0.086], fogDensity: 0.038,
      fogHeightFalloff: 0, fogStart: 0,
    },
    _modelPool: [],
    _lightPool: [],
    _uniformPool: [],
    _ribbonPool: [],
    _burstPool: [],
    _decalPool: [],
    _morphPool: [],
  };
  frame.tick = 0;
  frame.opCount = 0;
  frame.camera = null;
  frame.models.length = 0;
  frame.lights.length = 0;
  frame.uniforms.length = 0;
  frame.ribbons.length = 0;
  frame.bursts.length = 0;
  frame.decals.length = 0;
  frame.morphs.length = 0;
  frame.postfx = null;
  frame.atmosphere = null;
  frame.error = null;

  if (bytes.byteLength < STAGE_HEADER_SIZE) {
    frame.error = 'KST1 frame shorter than 16-byte header';
    return frame;
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint16(4, true);
  const flags = dv.getUint16(6, true);
  const tick = dv.getUint32(8, true);
  const opCount = dv.getUint16(12, true);
  const reserved = dv.getUint16(14, true);

  if (magic !== STAGE_MAGIC) {
    frame.error = `Invalid KST1 magic: 0x${magic.toString(16)}`;
    return frame;
  }
  if (version !== STAGE_VERSION || flags !== 0 || reserved !== 0) {
    frame.error = `Unsupported KST1 header version=${version} flags=${flags} reserved=${reserved}`;
    return frame;
  }
  if (opCount === 0 && bytes.byteLength !== STAGE_HEADER_SIZE) {
    frame.error = 'KST1 trailing bytes after zero-op frame';
    return frame;
  }

  frame.tick = tick;
  frame.opCount = opCount;
  let off = STAGE_HEADER_SIZE;

  for (let i = 0; i < opCount; i++) {
    if (bytes.byteLength - off < COMMAND_HEADER_SIZE) {
      frame.error = `KST1 truncated command header at op ${i}`;
      return frame;
    }
    const kind = dv.getUint8(off);
    const len = dv.getUint16(off + 2, true);
    const p = off + COMMAND_HEADER_SIZE;
    if (bytes.byteLength - p < len) {
      frame.error = `KST1 truncated payload for kind=${kind} at op ${i}`;
      return frame;
    }
    if ((len & 3) !== 0) {
      frame.error = `KST1 unaligned payload length=${len} at op ${i}`;
      return frame;
    }

    switch (kind) {
      case KIND_CAMERA: {
        if (len !== 36) { frame.error = `Invalid CAMERA payload len=${len}`; return frame; }
        const cam = frame._cam || (frame._cam = { pos: [0, 0, 0], target: [0, 0, 0], fov: 45, near: 0.1, far: 100 });
        cam.pos[0] = dv.getFloat32(p, true); cam.pos[1] = dv.getFloat32(p + 4, true); cam.pos[2] = dv.getFloat32(p + 8, true);
        cam.target[0] = dv.getFloat32(p + 12, true); cam.target[1] = dv.getFloat32(p + 16, true); cam.target[2] = dv.getFloat32(p + 20, true);
        cam.fov = dv.getFloat32(p + 24, true);
        cam.near = dv.getFloat32(p + 28, true);
        cam.far = dv.getFloat32(p + 32, true);
        const nf = 1 / (cam.near - cam.far);
        if (
          !allFiniteF32(cam.pos) || !allFiniteF32(cam.target) ||
          !Number.isFinite(cam.fov) || cam.fov < 1 || cam.fov >= 179 ||
          !Number.isFinite(cam.near) || !Number.isFinite(cam.far) ||
          cam.near < 1e-4 || cam.far <= cam.near ||
          !Number.isFinite(Math.fround(1 / Math.tan((cam.fov * Math.PI) / 360))) ||
          !Number.isFinite(Math.fround(nf)) ||
          !Number.isFinite(Math.fround(cam.far * nf)) ||
          !Number.isFinite(Math.fround(cam.far * cam.near * nf)) ||
          Math.hypot(cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]) <= 1e-6
        ) {
          frame.error = 'Invalid CAMERA parameters';
          return frame;
        }
        frame.camera = cam;
        break;
      }
      case KIND_MODEL: {
        if (len !== 84 || dv.getUint32(p + 80, true) !== 0) {
          frame.error = `Invalid MODEL payload len=${len}`;
          return frame;
        }
        const visible = dv.getUint32(p + 4, true);
        const loopA = dv.getUint32(p + 56, true);
        const loopB = dv.getUint32(p + 68, true);
        if (visible > 1 || loopA > 1 || loopB > 1) {
          frame.error = 'Invalid MODEL bool field';
          return frame;
        }
        const mPool = frame._modelPool || (frame._modelPool = []);
        const mIdx = frame.models.length;
        const m = mPool[mIdx] || (mPool[mIdx] = {
          idHash: 0, visible: false, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
          opacity: 1, clipA: 0, timeA: 0, loopA: false, clipB: 0, timeB: 0, loopB: false, blend: 0, hitstopX: 0,
        });
        m.idHash = dv.getUint32(p, true);
        m.visible = visible === 1;
        m.pos[0] = dv.getFloat32(p + 8, true); m.pos[1] = dv.getFloat32(p + 12, true); m.pos[2] = dv.getFloat32(p + 16, true);
        m.rot[0] = dv.getFloat32(p + 20, true); m.rot[1] = dv.getFloat32(p + 24, true); m.rot[2] = dv.getFloat32(p + 28, true);
        m.scale[0] = dv.getFloat32(p + 32, true); m.scale[1] = dv.getFloat32(p + 36, true); m.scale[2] = dv.getFloat32(p + 40, true);
        m.opacity = dv.getFloat32(p + 44, true);
        m.clipA = dv.getUint32(p + 48, true);
        m.timeA = dv.getFloat32(p + 52, true);
        m.loopA = loopA === 1;
        m.clipB = dv.getUint32(p + 60, true);
        m.timeB = dv.getFloat32(p + 64, true);
        m.loopB = loopB === 1;
        m.blend = dv.getFloat32(p + 72, true);
        m.hitstopX = dv.getFloat32(p + 76, true);
        if (
          !allFinite(m.pos) || !allFinite(m.rot) || !allFinite(m.scale) ||
          !Number.isFinite(m.opacity) || !Number.isFinite(m.timeA) ||
          !Number.isFinite(m.timeB) || !Number.isFinite(m.blend) || !Number.isFinite(m.hitstopX)
        ) {
          frame.error = 'Invalid non-finite MODEL float field';
          return frame;
        }
        frame.models.push(m);
        break;
      }
      case KIND_LIGHT: {
        if (len !== 56) { frame.error = `Invalid LIGHT payload len=${len}`; return frame; }
        const lightKind = dv.getUint32(p + 4, true);
        if (lightKind > 2) { frame.error = `Invalid LIGHT kind=${lightKind}`; return frame; }
        const lPool = frame._lightPool || (frame._lightPool = []);
        const lIdx = frame.lights.length;
        const l = lPool[lIdx] || (lPool[lIdx] = {
          idHash: 0, kind: 0, pos: [0, 0, 0], dir: [0, 0, 0], rgb: [0, 0, 0], intensity: 0, range: 0, cone: 0,
        });
        l.idHash = dv.getUint32(p, true);
        l.kind = lightKind;
        l.pos[0] = dv.getFloat32(p + 8, true); l.pos[1] = dv.getFloat32(p + 12, true); l.pos[2] = dv.getFloat32(p + 16, true);
        l.dir[0] = dv.getFloat32(p + 20, true); l.dir[1] = dv.getFloat32(p + 24, true); l.dir[2] = dv.getFloat32(p + 28, true);
        l.rgb[0] = dv.getFloat32(p + 32, true); l.rgb[1] = dv.getFloat32(p + 36, true); l.rgb[2] = dv.getFloat32(p + 40, true);
        l.intensity = dv.getFloat32(p + 44, true);
        l.range = dv.getFloat32(p + 48, true);
        l.cone = dv.getFloat32(p + 52, true);
        if (
          !allFinite(l.pos) || !allFinite(l.dir) || !allFinite(l.rgb) ||
          !Number.isFinite(l.intensity) || !Number.isFinite(l.range) || !Number.isFinite(l.cone)
        ) {
          frame.error = 'Invalid non-finite LIGHT float field';
          return frame;
        }
        frame.lights.push(l);
        break;
      }
      case KIND_UNIFORMS: {
        if (len < 12) { frame.error = `Invalid UNIFORMS payload len=${len}`; return frame; }
        const targetKind = dv.getUint32(p, true);
        if (targetKind > 1) { frame.error = `Invalid UNIFORMS targetKind=${targetKind}`; return frame; }
        const n = (len - 8) >>> 2;
        if (n === 0 || (targetKind === 1 && n > MAX_FILM_UNIFORMS)) {
          frame.error = `Invalid UNIFORMS count=${n} targetKind=${targetKind}`;
          return frame;
        }
        const uPool = frame._uniformPool || (frame._uniformPool = []);
        const uIdx = frame.uniforms.length;
        const uRec = uPool[uIdx] || (uPool[uIdx] = { targetKind: 0, idHash: 0, values: new Float32Array(n) });
        if (uRec.values.length !== n) uRec.values = new Float32Array(n);
        for (let j = 0; j < n; j++) {
          const val = dv.getFloat32(p + 8 + j * 4, true);
          if (!Number.isFinite(val)) {
            frame.error = `Invalid non-finite UNIFORMS value at index=${j}`;
            return frame;
          }
          uRec.values[j] = val;
        }
        uRec.targetKind = targetKind;
        uRec.idHash = dv.getUint32(p + 4, true);
        frame.uniforms.push(uRec);
        break;
      }
      case KIND_RIBBON: {
        if (len < 28) { frame.error = `Invalid RIBBON payload len=${len}`; return frame; }
        const ptCount = dv.getUint32(p + 24, true);
        if (len - 28 !== ptCount * 12) {
          frame.error = `Invalid RIBBON ptCount=${ptCount} len=${len}`;
          return frame;
        }
        const rPool = frame._ribbonPool || (frame._ribbonPool = []);
        const rIdx = frame.ribbons.length;
        const r = rPool[rIdx] || (rPool[rIdx] = { idHash: 0, width: 0, rgba: [0, 0, 0, 0], ptCount: 0, pts: new Float32Array(0) });
        if (r.pts.length !== ptCount * 3) r.pts = new Float32Array(ptCount * 3);
        for (let j = 0; j < r.pts.length; j++) {
          const val = dv.getFloat32(p + 28 + j * 4, true);
          if (!Number.isFinite(val)) { frame.error = 'Invalid non-finite RIBBON point'; return frame; }
          r.pts[j] = val;
        }
        r.idHash = dv.getUint32(p, true);
        r.width = dv.getFloat32(p + 4, true);
        r.rgba[0] = dv.getFloat32(p + 8, true); r.rgba[1] = dv.getFloat32(p + 12, true);
        r.rgba[2] = dv.getFloat32(p + 16, true); r.rgba[3] = dv.getFloat32(p + 20, true);
        r.ptCount = ptCount;
        if (!Number.isFinite(r.width) || !allFinite(r.rgba)) {
          frame.error = 'Invalid non-finite RIBBON field';
          return frame;
        }
        frame.ribbons.push(r);
        break;
      }
      case KIND_BURST: {
        if (len !== 88) { frame.error = `Invalid BURST payload len=${len}`; return frame; }
        const burstKind = dv.getUint32(p, true);
        if (burstKind > 3) { frame.error = `Invalid BURST kind=${burstKind}`; return frame; }
        const bPool = frame._burstPool || (frame._burstPool = []);
        const bIdx = frame.bursts.length;
        const b = bPool[bIdx] || (bPool[bIdx] = {
          kind: 0, count: 0, additive: false, pos: [0, 0, 0], radius: 0, life: 0,
          scatter: 0, wind: [0, 0, 0], gravity: 0, orbit: 0, size0: 0, size1: 0, col0: [0, 0, 0], col1: [0, 0, 0],
        });
        b.kind = burstKind;
        b.count = dv.getUint32(p + 4, true);
        b.additive = dv.getUint32(p + 8, true) !== 0;
        b.pos[0] = dv.getFloat32(p + 12, true); b.pos[1] = dv.getFloat32(p + 16, true); b.pos[2] = dv.getFloat32(p + 20, true);
        b.radius = dv.getFloat32(p + 24, true);
        b.life = dv.getFloat32(p + 28, true);
        b.scatter = dv.getFloat32(p + 32, true);
        b.wind[0] = dv.getFloat32(p + 36, true); b.wind[1] = dv.getFloat32(p + 40, true); b.wind[2] = dv.getFloat32(p + 44, true);
        b.gravity = dv.getFloat32(p + 48, true);
        b.orbit = dv.getFloat32(p + 52, true);
        b.size0 = dv.getFloat32(p + 56, true);
        b.size1 = dv.getFloat32(p + 60, true);
        b.col0[0] = dv.getFloat32(p + 64, true); b.col0[1] = dv.getFloat32(p + 68, true); b.col0[2] = dv.getFloat32(p + 72, true);
        b.col1[0] = dv.getFloat32(p + 76, true); b.col1[1] = dv.getFloat32(p + 80, true); b.col1[2] = dv.getFloat32(p + 84, true);
        if (
          !allFinite(b.pos) || !allFinite(b.wind) || !allFinite(b.col0) || !allFinite(b.col1) ||
          !Number.isFinite(b.radius) || !Number.isFinite(b.life) || !Number.isFinite(b.scatter) ||
          !Number.isFinite(b.gravity) || !Number.isFinite(b.orbit) || !Number.isFinite(b.size0) || !Number.isFinite(b.size1)
        ) {
          frame.error = 'Invalid non-finite BURST field';
          return frame;
        }
        frame.bursts.push(b);
        break;
      }
      case KIND_DECAL: {
        if (len !== 28) { frame.error = `Invalid DECAL payload len=${len}`; return frame; }
        const dPool = frame._decalPool || (frame._decalPool = []);
        const dIdx = frame.decals.length;
        const d = dPool[dIdx] || (dPool[dIdx] = { frame: 0, x: 0, y: 0, z: 0, size: 0, rot: 0, opacity: 0 });
        d.frame = dv.getUint32(p, true);
        d.x = dv.getFloat32(p + 4, true);
        d.y = dv.getFloat32(p + 8, true);
        d.z = dv.getFloat32(p + 12, true);
        d.size = dv.getFloat32(p + 16, true);
        d.rot = dv.getFloat32(p + 20, true);
        d.opacity = dv.getFloat32(p + 24, true);
        if (!Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(d.z) || !Number.isFinite(d.size) || !Number.isFinite(d.rot) || !Number.isFinite(d.opacity)) {
          frame.error = 'Invalid non-finite DECAL field';
          return frame;
        }
        frame.decals.push(d);
        break;
      }
      case KIND_POSTFX: {
        if (len !== 24) { frame.error = `Invalid POSTFX payload len=${len}`; return frame; }
        const fx = frame._postfx || (frame._postfx = { bloomThresh: 0, bloomStrength: 0, exposure: 1, contrast: 1, saturation: 1, vignette: 0 });
        fx.bloomThresh = dv.getFloat32(p, true);
        fx.bloomStrength = dv.getFloat32(p + 4, true);
        fx.exposure = dv.getFloat32(p + 8, true);
        fx.contrast = dv.getFloat32(p + 12, true);
        fx.saturation = dv.getFloat32(p + 16, true);
        fx.vignette = dv.getFloat32(p + 20, true);
        if (
          !Number.isFinite(fx.bloomThresh) || !Number.isFinite(fx.bloomStrength) ||
          !Number.isFinite(fx.exposure) || !Number.isFinite(fx.contrast) ||
          !Number.isFinite(fx.saturation) || !Number.isFinite(fx.vignette)
        ) {
          frame.error = 'Invalid non-finite POSTFX field';
          return frame;
        }
        frame.postfx = fx;
        break;
      }
      case KIND_MORPH: {
        if (len < 12) { frame.error = `Invalid MORPH payload len=${len}`; return frame; }
        const weightCount = dv.getUint32(p + 8, true);
        if (weightCount > MORPH_MAX_WEIGHTS || len - 12 !== weightCount * 4) {
          frame.error = `Invalid MORPH weightCount=${weightCount} len=${len}`;
          return frame;
        }
        const dissolve = dv.getFloat32(p + 4, true);
        if (!Number.isFinite(dissolve)) {
          frame.error = 'Invalid non-finite MORPH dissolve field';
          return frame;
        }
        const mpPool = frame._morphPool || (frame._morphPool = []);
        const mpIdx = frame.morphs.length;
        const mp = mpPool[mpIdx] || (mpPool[mpIdx] = {
          idHash: 0, dissolve: 0, weightCount: 0, weights: new Float32Array(weightCount),
        });
        if (mp.weights.length < weightCount) mp.weights = new Float32Array(weightCount);
        for (let j = 0; j < weightCount; j++) {
          const val = dv.getFloat32(p + 12 + j * 4, true);
          if (!Number.isFinite(val)) {
            frame.error = `Invalid non-finite MORPH weight at index=${j}`;
            return frame;
          }
          mp.weights[j] = val;
        }
        mp.idHash = dv.getUint32(p, true);
        mp.dissolve = dissolve;
        mp.weightCount = weightCount;
        frame.morphs.push(mp);
        break;
      }
      case KIND_ATMOSPHERE: {
        if (len !== ATMOSPHERE_SIZE) { frame.error = `Invalid ATMOSPHERE payload len=${len}`; return frame; }
        const atm = frame._atmosphere || (frame._atmosphere = {
          ambientRgb: [0.14, 0.17, 0.24], envIntensity: 0.78,
          fogRgb: [0.027, 0.047, 0.086], fogDensity: 0.038,
          fogHeightFalloff: 0, fogStart: 0,
        });
        atm.ambientRgb[0] = dv.getFloat32(p, true);
        atm.ambientRgb[1] = dv.getFloat32(p + 4, true);
        atm.ambientRgb[2] = dv.getFloat32(p + 8, true);
        atm.envIntensity = dv.getFloat32(p + 12, true);
        atm.fogRgb[0] = dv.getFloat32(p + 16, true);
        atm.fogRgb[1] = dv.getFloat32(p + 20, true);
        atm.fogRgb[2] = dv.getFloat32(p + 24, true);
        atm.fogDensity = dv.getFloat32(p + 28, true);
        atm.fogHeightFalloff = dv.getFloat32(p + 32, true);
        atm.fogStart = dv.getFloat32(p + 36, true);
        if (
          !allFinite(atm.ambientRgb) || !allFinite(atm.fogRgb) ||
          !Number.isFinite(atm.envIntensity) || atm.envIntensity < 0 ||
          !Number.isFinite(atm.fogDensity) || atm.fogDensity < 0 ||
          !Number.isFinite(atm.fogHeightFalloff) || atm.fogHeightFalloff < 0 ||
          !Number.isFinite(atm.fogStart) || atm.fogStart < 0
        ) {
          frame.error = 'Invalid ATMOSPHERE parameters';
          return frame;
        }
        frame.atmosphere = atm;
        break;
      }
      default: {
        frame.error = `Unknown KST1 command kind=${kind} at op ${i}`;
        return frame;
      }
    }
    off = p + len;
  }

  if (off !== bytes.byteLength) {
    frame.error = `KST1 length mismatch parsed=${off} total=${bytes.byteLength}`;
  }
  return frame;
}

// ---------------------------------------------------------------------------
// KTX2 header parser + ZLIB supercompression (scheme 3) decoder
// ---------------------------------------------------------------------------
const KTX2_MAGIC = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];

function readSafeU64(dv, off, label) {
  const raw = dv.getBigUint64(off, true);
  if (raw > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`KTX2 ${label} exceeds safe integer range`);
  }
  return Number(raw);
}

export function vkFormatToWebGPU(vkFormat) {
  switch (vkFormat) {
    case 37: return { format: 'rgba8unorm', bytesPerPixel: 4 };
    case 43: return { format: 'rgba8unorm-srgb', bytesPerPixel: 4 };
    case 83: return { format: 'rg16float', bytesPerPixel: 4 };
    case 97: return { format: 'rgba16float', bytesPerPixel: 8 };
    case 109: return { format: 'rgba32float', bytesPerPixel: 16 };
    default: throw new Error(`Unsupported KTX2 vkFormat=${vkFormat}`);
  }
}

export function parseKtx2Header(input) {
  const bytes = toBytesView(input);
  if (bytes.byteLength < 80) throw new Error('KTX2 file too small');
  for (let i = 0; i < 12; i++) {
    if (bytes[i] !== KTX2_MAGIC[i]) throw new Error('Invalid KTX2 magic');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vkFormat = dv.getUint32(12, true);
  const typeSize = dv.getUint32(16, true);
  const width = dv.getUint32(20, true);
  const height = Math.max(dv.getUint32(24, true), 1);
  const depth = Math.max(dv.getUint32(28, true), 1);
  const layers = Math.max(dv.getUint32(32, true), 1);
  const faceCount = dv.getUint32(36, true);
  const levelCount = Math.max(dv.getUint32(40, true), 1);
  const supercompression = dv.getUint32(44, true);

  if (width === 0) throw new Error('KTX2 width must be > 0');
  if (depth !== 1 || layers !== 1 || (faceCount !== 1 && faceCount !== 6)) {
    throw new Error(`Unsupported KTX2 dimensions depth=${depth} layers=${layers} faces=${faceCount}`);
  }
  const faces = faceCount;
  if (levelCount > MAX_KTX2_LEVELS) {
    throw new Error(`KTX2 levelCount=${levelCount} exceeds limit ${MAX_KTX2_LEVELS}`);
  }

  const levels = [];
  let off = 80;
  for (let i = 0; i < levelCount; i++) {
    if (off + 24 > bytes.byteLength) throw new Error('Truncated KTX2 level index');
    const byteOffset = readSafeU64(dv, off, 'byteOffset');
    const byteLength = readSafeU64(dv, off + 8, 'byteLength');
    const uncompressedByteLength = readSafeU64(dv, off + 16, 'uncompressedByteLength');
    if (byteLength === 0 || byteOffset > bytes.byteLength || byteLength > bytes.byteLength - byteOffset) {
      throw new Error(`KTX2 level ${i} byte range out of bounds`);
    }
    if (uncompressedByteLength === 0 || uncompressedByteLength > MAX_KTX2_UNCOMPRESSED_BYTES) {
      throw new Error(`KTX2 level ${i} uncompressedByteLength=${uncompressedByteLength} invalid`);
    }
    levels.push({ byteOffset, byteLength, uncompressedByteLength });
    off += 24;
  }

  return { vkFormat, typeSize, width, height, depth, layers, faces, levelCount, supercompression, levels };
}

async function inflateZlib(src, maxBytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('DecompressionStream unavailable for KTX2 ZLIB decompression');
  }
  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(src).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel('KTX2 decompressed size exceeded limit');
        throw new Error(`KTX2 decompressed level exceeds ${maxBytes} bytes`);
      }
      chunks.push(value);
    }
  } finally {
    await writePromise.catch(() => {});
  }
  const out = new Uint8Array(total);
  let cursor = 0;
  for (let i = 0; i < chunks.length; i++) {
    out.set(chunks[i], cursor);
    cursor += chunks[i].byteLength;
  }
  return out;
}

export async function decodeKtx2(input) {
  const bytes = toBytesView(input);
  const header = parseKtx2Header(bytes);
  const { format, bytesPerPixel } = vkFormatToWebGPU(header.vkFormat);
  const mips = [];

  for (let i = 0; i < header.levels.length; i++) {
    const lv = header.levels[i];
    const scale = 2 ** i;
    const mw = Math.max(1, Math.floor(header.width / scale));
    const mh = Math.max(1, Math.floor(header.height / scale));
    const expected = mw * mh * header.depth * header.layers * header.faces * bytesPerPixel;
    if (!Number.isSafeInteger(expected) || expected <= 0 || expected > MAX_KTX2_UNCOMPRESSED_BYTES) {
      throw new Error(`KTX2 level ${i} expected size=${expected} invalid`);
    }
    if (lv.uncompressedByteLength !== expected) {
      throw new Error(`KTX2 level ${i} uncompressedByteLength=${lv.uncompressedByteLength} != expected=${expected}`);
    }
    const slice = bytes.subarray(lv.byteOffset, lv.byteOffset + lv.byteLength);
    let data;
    if (header.supercompression === 0) {
      if (slice.byteLength !== expected) {
        throw new Error(`KTX2 level ${i} raw length=${slice.byteLength} != expected=${expected}`);
      }
      data = slice;
    } else if (header.supercompression === 3) {
      data = await inflateZlib(slice, expected);
      if (data.byteLength !== expected) {
        throw new Error(`KTX2 level ${i} inflated length=${data.byteLength} != expected=${expected}`);
      }
    } else {
      throw new Error(`Unsupported KTX2 supercompression scheme=${header.supercompression}`);
    }
    mips.push(data);
  }
  return {
    ...header,
    format,
    bytesPerPixel,
    mips,
  };
}

// ---------------------------------------------------------------------------
// Minimal flat mat4 packing for camera & model uniforms (NO SLERP / NO rig math)
// ---------------------------------------------------------------------------
function mat4Identity(out) {
  out.fill(0);
  out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
  return out;
}

function mat4Mul(a, b, out) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function packModelTRS(pos, rot, scale, out, offset = 0) {
  const rx = rot[0], ry = rot[1], rz = rot[2];
  const sx = scale[0], sy = scale[1], sz = scale[2];
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // Y * X * Z Euler matching stage camera/model convention.
  out[offset + 0] = (cy * cz + syr * sxr * szr) * sx;
  out[offset + 1] = (cx * szr) * sx;
  out[offset + 2] = (-syr * cz + cy * sxr * szr) * sx;
  out[offset + 3] = 0;

  out[offset + 4] = (syr * sxr * cz - cy * szr) * sy;
  out[offset + 5] = (cx * cz) * sy;
  out[offset + 6] = (cy * sxr * cz + syr * szr) * sy;
  out[offset + 7] = 0;

  out[offset + 8] = (syr * cx) * sz;
  out[offset + 9] = (-sxr) * sz;
  out[offset + 10] = (cy * cx) * sz;
  out[offset + 11] = 0;

  out[offset + 12] = pos[0];
  out[offset + 13] = pos[1];
  out[offset + 14] = pos[2];
  out[offset + 15] = 1;
  return out;
}

export function packLookAt(eye, target, out) {
  let fx = target[0] - eye[0];
  let fy = target[1] - eye[1];
  let fz = target[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz);
  if (!Number.isFinite(fl) || fl < 1e-6) {
    fx = 0; fy = 0; fz = -1;
  } else {
    fx /= fl; fy /= fl; fz /= fl;
  }

  // Guard against collinear world-up (e.g. straight-down shadow light).
  const upX = 0;
  const upY = Math.abs(fy) > 0.98 ? 0 : 1;
  const upZ = Math.abs(fy) > 0.98 ? 1 : 0;

  // right = normalize(cross(f, up))
  let rx = fy * upZ - fz * upY;
  let ry = fz * upX - fx * upZ;
  let rz = fx * upY - fy * upX;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;

  // trueUp = cross(r, f)
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  out[0] = rx; out[1] = ux; out[2] = -fx; out[3] = 0;
  out[4] = ry; out[5] = uy; out[6] = -fy; out[7] = 0;
  out[8] = rz; out[9] = uz; out[10] = -fz; out[11] = 0;
  out[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  out[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  out[14] = fx * eye[0] + fy * eye[1] + fz * eye[2];
  out[15] = 1;
  return { right: [rx, ry, rz], up: [ux, uy, uz] };
}

function packPerspectiveZO(fovDeg, aspect, near, far, out) {
  if (!Number.isFinite(fovDeg) || fovDeg < 1 || fovDeg >= 179 || !Number.isFinite(near) || !Number.isFinite(far) || near < 1e-4 || far <= near) {
    throw new RangeError('Invalid perspective camera parameters');
  }
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const nf = 1 / (near - far);
  const p0 = f / Math.max(aspect, 0.01);
  const p10 = far * nf;
  const p14 = far * near * nf;
  if (!Number.isFinite(Math.fround(p0)) || !Number.isFinite(Math.fround(f)) || !Number.isFinite(Math.fround(p10)) || !Number.isFinite(Math.fround(p14))) {
    throw new RangeError('Perspective camera projection overflow');
  }
  out.fill(0);
  out[0] = p0;
  out[5] = f;
  out[10] = p10;
  out[11] = -1;
  out[14] = p14;
  return out;
}

function packOrthoZO(left, right, bottom, top, near, far, out) {
  out.fill(0);
  out[0] = 2 / (right - left);
  out[5] = 2 / (top - bottom);
  out[10] = 1 / (near - far);
  out[12] = (left + right) / (left - right);
  out[13] = (bottom + top) / (bottom - top);
  out[14] = near / (near - far);
  out[15] = 1;
  return out;
}

// Compact IEEE-754 float32 -> float16 encoder for built-in procedural IBL fallbacks.
const _f32Buf = new ArrayBuffer(4);
const _f32View = new Float32Array(_f32Buf);
const _u32View = new Uint32Array(_f32Buf);
function f32ToF16(val) {
  _f32View[0] = val;
  const x = _u32View[0];
  const sign = (x >>> 16) & 0x8000;
  let exp = ((x >>> 23) & 0xff) - 112;
  let mant = x & 0x7fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    mant = (mant | 0x800000) >>> (1 - exp);
    return sign | ((mant + 0x1000) >>> 13);
  }
  if (exp >= 31) return sign | 0x7bff;
  // Rounding can carry into the exponent, even when its low bit is set.
  const rounded = (mant + 0xfff + ((mant >>> 13) & 1)) >>> 13;
  return sign | Math.min(0x7bff, (exp << 10) + rounded);
}

// Generates a 32x32 rg16float GGX split-sum BRDF LUT (zero external files).
export function generateProceduralBrdfLut(size = 32) {
  const data = new Uint16Array(size * size * 2);
  const sampleCount = 32;
  for (let y = 0; y < size; y++) {
    const rough = Math.max((y + 0.5) / size, 0.04);
    const a = rough * rough;
    const k = a * 0.5;
    for (let x = 0; x < size; x++) {
      const ndv = Math.max((x + 0.5) / size, 0.001);
      const vx = Math.sqrt(Math.max(1 - ndv * ndv, 0));
      const vz = ndv;
      let scale = 0;
      let bias = 0;
      for (let i = 0; i < sampleCount; i++) {
        // Van der Corput radical inverse (base 2)
        let bits = i;
        bits = ((bits << 16) | (bits >>> 16)) >>> 0;
        bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0;
        bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0;
        bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0;
        bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0;
        const xi1 = (i + 0.5) / sampleCount;
        const xi2 = bits * 2.3283064365386963e-10;
        const phi = 2 * Math.PI * xi1;
        const cosT = Math.sqrt((1 - xi2) / (1 + (a * a - 1) * xi2));
        const sinT = Math.sqrt(Math.max(1 - cosT * cosT, 0));
        const hx = Math.cos(phi) * sinT;
        const hy = Math.sin(phi) * sinT;
        const hz = cosT;
        const vdh = Math.max(vx * hx + vz * hz, 0);
        const lz = 2 * vdh * hz - vz;
        if (lz > 0) {
          const g1 = ndv / (ndv * (1 - k) + k);
          const g2 = lz / (lz * (1 - k) + k);
          const gVis = (g1 * g2 * vdh) / Math.max(hz * ndv, 1e-5);
          const fc = Math.pow(1 - vdh, 5);
          scale += (1 - fc) * gVis;
          bias += fc * gVis;
        }
      }
      const idx = (y * size + x) * 2;
      data[idx] = f32ToF16(Math.min(Math.max(scale / sampleCount, 0), 1));
      data[idx + 1] = f32ToF16(Math.min(Math.max(bias / sampleCount, 0), 1));
    }
  }
  return new Uint8Array(data.buffer);
}

// Evaluates procedural warm-key / cool-sky / molten-floor studio-Foundry environment radiance.
function sampleFoundryEnv(dx, dy, dz, blur) {
  const len = Math.hypot(dx, dy, dz) || 1;
  const x = dx / len, y = dy / len, z = dz / len;
  // Cool steel-blue sky zenith vs deep molten furnace floor bounce.
  const skyT = Math.max(0, Math.min(1, y * 0.5 + 0.5));
  const floorGlow = Math.pow(Math.max(0, -y), 1.4);
  let r = 0.08 * (1 - skyT) + 0.14 * skyT + 0.85 * floorGlow;
  let g = 0.06 * (1 - skyT) + 0.22 * skyT + 0.26 * floorGlow;
  let b = 0.10 * (1 - skyT) + 0.42 * skyT + 0.06 * floorGlow;
  // Warm golden-amber furnace key lobe (+Z/+Y/-X)
  const keyDot = Math.max(0, x * 0.36 + y * 0.58 + z * 0.73);
  const keyExp = 18 * (1 - blur * 0.82) + 2;
  const keyLobe = Math.pow(keyDot, keyExp) * (1.85 - blur * 0.85);
  r += keyLobe * 1.0;
  g += keyLobe * 0.74;
  b += keyLobe * 0.46;
  // Cool cyan opposing studio rim lobe (-X/+Y/-Z)
  const rimDot = Math.max(0, -x * 0.74 + y * 0.38 - z * 0.55);
  const rimExp = 12 * (1 - blur * 0.78) + 2;
  const rimLobe = Math.pow(rimDot, rimExp) * (0.95 - blur * 0.4);
  r += rimLobe * 0.26;
  g += rimLobe * 0.58;
  b += rimLobe * 0.96;
  // Back furnace arch ember band near horizon (-Z)
  const arch = Math.pow(Math.max(0, -z), 3) * Math.exp(-y * y * 6);
  r += arch * 1.15;
  g += arch * 0.34;
  b += arch * 0.08;
  return [r, g, b];
}

// Generates a 6-face rgba16float cubemap mip (WebGPU face order: +X, -X, +Y, -Y, +Z, -Z).
export function generateProceduralFoundryCubeMip(size = 16, blur = 0.0) {
  const data = new Uint16Array(size * size * 6 * 4);
  let cursor = 0;
  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < size; y++) {
      const v = (2 * (y + 0.5)) / size - 1;
      for (let x = 0; x < size; x++) {
        const u = (2 * (x + 0.5)) / size - 1;
        let dx = 0, dy = 0, dz = 0;
        if (face === 0) { dx = 1; dy = -v; dz = -u; }
        else if (face === 1) { dx = -1; dy = -v; dz = u; }
        else if (face === 2) { dx = u; dy = 1; dz = v; }
        else if (face === 3) { dx = u; dy = -1; dz = -v; }
        else if (face === 4) { dx = u; dy = -v; dz = 1; }
        else { dx = -u; dy = -v; dz = -1; }
        const [r, g, b] = sampleFoundryEnv(dx, dy, dz, blur);
        data[cursor++] = f32ToF16(r);
        data[cursor++] = f32ToF16(g);
        data[cursor++] = f32ToF16(b);
        data[cursor++] = f32ToF16(1.0);
      }
    }
  }
  return new Uint8Array(data.buffer);
}

// ---------------------------------------------------------------------------
// Bitflag constants matching WebGPU globals (fallback for Node mock tests)
// ---------------------------------------------------------------------------
const BUF_USAGE = {
  VERTEX: globalThis.GPUBufferUsage?.VERTEX ?? 0x20,
  INDEX: globalThis.GPUBufferUsage?.INDEX ?? 0x10,
  UNIFORM: globalThis.GPUBufferUsage?.UNIFORM ?? 0x40,
  STORAGE: globalThis.GPUBufferUsage?.STORAGE ?? 0x80,
  COPY_DST: globalThis.GPUBufferUsage?.COPY_DST ?? 0x08,
};
const TEX_USAGE = {
  COPY_DST: globalThis.GPUTextureUsage?.COPY_DST ?? 0x02,
  TEXTURE_BINDING: globalThis.GPUTextureUsage?.TEXTURE_BINDING ?? 0x04,
  RENDER_ATTACHMENT: globalThis.GPUTextureUsage?.RENDER_ATTACHMENT ?? 0x10,
};
const SHADER_STAGE = {
  VERTEX: globalThis.GPUShaderStage?.VERTEX ?? 0x1,
  FRAGMENT: globalThis.GPUShaderStage?.FRAGMENT ?? 0x2,
  COMPUTE: globalThis.GPUShaderStage?.COMPUTE ?? 0x4,
};

function makeEmptyDiagnostics(width, height) {
  return {
    ready: false,
    frameCount: 0,
    tick: 0,
    drawCalls: 0,
    activeModels: 0,
    activeLights: 0,
    activeParticles: 0,
    activeRibbonVerts: 0,
    activeDecals: 0,
    activeContactInks: 0,
    activeMorphs: 0,
    fxaaEnabled: true,
    computeEmbers: SHADER_STRIDES.EMBER_COUNT,
    width,
    height,
    lastError: null,
  };
}

// ---------------------------------------------------------------------------
// WebGPU Stage Renderer Factory
// ---------------------------------------------------------------------------
export async function createStageRenderer(options = {}) {
  const {
    canvas = null,
    targetWindow = globalThis.window ?? null,
    shadowSize = 1024,
    maxJoints = SHADER_STRIDES.MAX_JOINTS,
    maxParticles = SHADER_STRIDES.MAX_PARTICLES,
    maxRibbonVerts = SHADER_STRIDES.MAX_RIBBON_VERTS,
    maxDecals = SHADER_STRIDES.MAX_DECALS,
  } = options;

  let width = Math.max(1, options.width ?? canvas?.width ?? 1280);
  let height = Math.max(1, options.height ?? canvas?.height ?? 720);
  let fxaaEnabled = options.fxaa ?? true;
  const diag = makeEmptyDiagnostics(width, height);
  diag.fxaaEnabled = Boolean(fxaaEnabled);
  const publishDiag = () => {
    if (targetWindow) targetWindow.__shimuStage = { ...diag };
    if (canvas?.dataset) {
      canvas.dataset.shimuReady = String(Boolean(diag.ready));
      canvas.dataset.shimuFrameCount = String(diag.frameCount);
      canvas.dataset.shimuDrawCalls = String(diag.drawCalls);
      canvas.dataset.shimuActiveModels = String(diag.activeModels);
      canvas.dataset.shimuActiveLights = String(diag.activeLights);
      canvas.dataset.shimuActiveParticles = String(diag.activeParticles);
      canvas.dataset.shimuActiveContactInks = String(diag.activeContactInks);
      canvas.dataset.shimuActiveMorphs = String(diag.activeMorphs);
      canvas.dataset.shimuFxaa = String(Boolean(diag.fxaaEnabled));
      canvas.dataset.shimuComputeEmbers = String(diag.computeEmbers);
      canvas.dataset.shimuLastError = diag.lastError ? String(diag.lastError) : '';
    }
  };
  publishDiag();

  let adapter = options.adapter ?? null;
  let device = options.device ?? null;
  let context = options.context ?? null;
  let format = options.format ?? null;

  if (!device) {
    if (!globalThis.navigator?.gpu) {
      diag.lastError = 'WebGPU is not supported in this browser';
      publishDiag();
      throw new Error(diag.lastError);
    }
    adapter = adapter || await globalThis.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      diag.lastError = 'Failed to acquire WebGPU adapter';
      publishDiag();
      throw new Error(diag.lastError);
    }
    device = await adapter.requestDevice();
  }
  if (!context && canvas) {
    context = canvas.getContext('webgpu');
  }
  if (!format) {
    format = globalThis.navigator?.gpu?.getPreferredCanvasFormat?.() || 'bgra8unorm';
  }
  if (context?.configure) {
    context.configure({ device, format, alphaMode: 'opaque' });
  }

  // Handle uncaptured GPU validation errors without crashing the loop.
  const onUncapturedError = (ev) => {
    diag.lastError = ev?.error?.message || String(ev?.error || 'WebGPU uncaptured error');
    console.error('[shimu-gpu]', diag.lastError);
    publishDiag();
  };
  if (typeof device.addEventListener === 'function') {
    device.addEventListener('uncapturederror', onUncapturedError);
  }

  // Track resources for clean destroy/dispose.
  let disposed = false;
  const meshes = new Map();
  const textures = new Map();
  const dynamicBuffers = new Set();
  const ownedTextures = new Set();
  const fallbackTextures = new Set();

  const createBuf = (size, usage, label) => {
    const aligned = Math.max(16, Math.ceil(size / 4) * 4);
    const buf = device.createBuffer({ label, size: aligned, usage });
    dynamicBuffers.add(buf);
    return buf;
  };

  const destroyBuf = (buf) => {
    if (!buf) return;
    if (dynamicBuffers.delete(buf)) buf.destroy?.();
  };

  const trackTex = (tex, isFallback = false) => {
    if (!tex) return tex;
    ownedTextures.add(tex);
    if (isFallback) fallbackTextures.add(tex);
    return tex;
  };

  const destroyTex = (tex) => {
    if (!tex || fallbackTextures.has(tex)) return;
    if (ownedTextures.delete(tex)) tex.destroy?.();
  };

  const destroyMeshEntry = (entry) => {
    if (!entry) return;
    destroyBuf(entry.posBuf);
    destroyBuf(entry.nrmBuf);
    destroyBuf(entry.uvBuf);
    destroyBuf(entry.jointAttrBuf);
    destroyBuf(entry.weightAttrBuf);
    destroyBuf(entry.idxBuf);
    destroyBuf(entry.uBuf);
  };

  const uploadBuf = (buf, data, offset = 0) => {
    const byteLength = data.byteLength;
    const aligned = (byteLength & 3) === 0 ? byteLength : Math.ceil(byteLength / 4) * 4;
    if (offset < 0 || aligned > buf.size - offset) {
      throw new RangeError(`GPU buffer write overflow label=${buf.label} offset=${offset} size=${aligned} cap=${buf.size}`);
    }
    if ((byteLength & 3) === 0) {
      device.queue.writeBuffer(buf, offset, data.buffer || data, data.byteOffset || 0, byteLength);
      return;
    }
    const padded = new Uint8Array(aligned);
    padded.set(new Uint8Array(data.buffer || data, data.byteOffset || 0, byteLength));
    device.queue.writeBuffer(buf, offset, padded.buffer, 0, aligned);
  };

  // Fallback 1x1 textures + built-in procedural split-sum Foundry IBL (cleanly overridden by uploadKtx2 / setIBL).
  const createSolidTex = (rgba, texFormat = 'rgba8unorm', label = 'fallback') => {
    const tex = trackTex(device.createTexture({
      label,
      size: [1, 1, 1],
      format: texFormat,
      usage: TEX_USAGE.TEXTURE_BINDING | TEX_USAGE.COPY_DST,
    }), true);
    device.queue.writeTexture(
      { texture: tex },
      rgba,
      { bytesPerRow: rgba.byteLength, rowsPerImage: 1 },
      [1, 1, 1],
    );
    return { tex, view: tex.createView() };
  };

  const createProceduralBrdf = () => {
    const sz = 32;
    const bytes = generateProceduralBrdfLut(sz);
    const tex = trackTex(device.createTexture({
      label: 'brdf-procedural',
      size: [sz, sz, 1],
      format: 'rg16float',
      usage: TEX_USAGE.TEXTURE_BINDING | TEX_USAGE.COPY_DST,
    }), true);
    device.queue.writeTexture(
      { texture: tex },
      bytes,
      { bytesPerRow: sz * 4, rowsPerImage: sz },
      [sz, sz, 1],
    );
    return { tex, view: tex.createView() };
  };

  const createProceduralCube = (label, baseSize, mipCount) => {
    const tex = trackTex(device.createTexture({
      label,
      size: [baseSize, baseSize, 6],
      mipLevelCount: mipCount,
      format: 'rgba16float',
      usage: TEX_USAGE.TEXTURE_BINDING | TEX_USAGE.COPY_DST,
    }), true);
    for (let lv = 0; lv < mipCount; lv++) {
      const sz = Math.max(1, baseSize >> lv);
      const blur = mipCount > 1 ? lv / (mipCount - 1) : 1.0;
      const bytes = generateProceduralFoundryCubeMip(sz, blur);
      device.queue.writeTexture(
        { texture: tex, mipLevel: lv },
        bytes,
        { bytesPerRow: sz * 8, rowsPerImage: sz },
        [sz, sz, 6],
      );
    }
    return { tex, view: tex.createView({ dimension: 'cube' }) };
  };

  const fallbackWhite = createSolidTex(new Uint8Array([255, 255, 255, 255]), 'rgba8unorm', 'white');
  const fallbackBlack = createSolidTex(new Uint8Array([0, 0, 0, 255]), 'rgba8unorm', 'black');
  const fallbackNormal = createSolidTex(new Uint8Array([128, 128, 255, 255]), 'rgba8unorm', 'flat-normal');
  const fallbackClear = createSolidTex(new Uint8Array([0, 0, 0, 0]), 'rgba8unorm', 'clear');
  const fallbackBrdf = createProceduralBrdf();
  const fallbackIrr = createProceduralCube('irr-procedural', 16, 1);
  const fallbackRad = createProceduralCube('rad-procedural', 16, 5);

  let iblBrdf = fallbackBrdf;
  let iblIrr = fallbackIrr;
  let iblRad = fallbackRad;
  let decalAlbedo = fallbackClear;
  let decalEmissive = fallbackBlack;

  // Samplers
  const linearSampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    mipmapFilter: 'linear',
    addressModeU: 'repeat',
    addressModeV: 'repeat',
  });
  const clampSampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    mipmapFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  });
  const shadowSampler = device.createSampler({
    compare: 'less-equal',
    magFilter: 'linear',
    minFilter: 'linear',
  });

  // Shadow depth targets (slot 0 directional key, slot 1 spot fill)
  const makeShadowTarget = (label) => {
    const tex = device.createTexture({
      label,
      size: [shadowSize, shadowSize, 1],
      format: 'depth32float',
      usage: TEX_USAGE.RENDER_ATTACHMENT | TEX_USAGE.TEXTURE_BINDING,
    });
    return { tex, view: tex.createView() };
  };
  const shadow0 = makeShadowTarget('shadow-map-0');
  const shadow1 = makeShadowTarget('shadow-map-1');

  // Resizable HDR + depth + bloom + LDR (FXAA input) targets
  let hdrTarget = null;
  let depthTarget = null;
  let bloomA = null;
  let bloomB = null;
  let ldrTarget = null;
  let bloomW = 1;
  let bloomH = 1;

  const createRenderTargets = (w, h) => {
    hdrTarget?.tex?.destroy?.();
    depthTarget?.tex?.destroy?.();
    bloomA?.tex?.destroy?.();
    bloomB?.tex?.destroy?.();
    ldrTarget?.tex?.destroy?.();

    const hdrTex = device.createTexture({
      label: 'hdr-color',
      size: [w, h, 1],
      format: 'rgba16float',
      usage: TEX_USAGE.RENDER_ATTACHMENT | TEX_USAGE.TEXTURE_BINDING,
    });
    hdrTarget = { tex: hdrTex, view: hdrTex.createView() };

    const dTex = device.createTexture({
      label: 'main-depth',
      size: [w, h, 1],
      format: 'depth24plus',
      usage: TEX_USAGE.RENDER_ATTACHMENT,
    });
    depthTarget = { tex: dTex, view: dTex.createView() };

    bloomW = Math.max(1, Math.floor(w / 2));
    bloomH = Math.max(1, Math.floor(h / 2));
    const bATex = device.createTexture({
      label: 'bloom-a',
      size: [bloomW, bloomH, 1],
      format: 'rgba16float',
      usage: TEX_USAGE.RENDER_ATTACHMENT | TEX_USAGE.TEXTURE_BINDING,
    });
    const bBTex = device.createTexture({
      label: 'bloom-b',
      size: [bloomW, bloomH, 1],
      format: 'rgba16float',
      usage: TEX_USAGE.RENDER_ATTACHMENT | TEX_USAGE.TEXTURE_BINDING,
    });
    bloomA = { tex: bATex, view: bATex.createView() };
    bloomB = { tex: bBTex, view: bBTex.createView() };

    const ldrTex = device.createTexture({
      label: 'ldr-color',
      size: [w, h, 1],
      format: 'rgba8unorm',
      usage: TEX_USAGE.RENDER_ATTACHMENT | TEX_USAGE.TEXTURE_BINDING,
    });
    ldrTarget = { tex: ldrTex, view: ldrTex.createView() };
  };
  createRenderTargets(width, height);

  // Compile shader modules and log any WGSL compilation messages loudly.
  const compileMod = (label, code) => {
    const mod = device.createShaderModule({ label, code });
    if (typeof mod.getCompilationInfo === 'function') {
      mod.getCompilationInfo().then((info) => {
        for (const msg of info?.messages || []) {
          if (msg.type === 'error') {
            diag.lastError = `WGSL ${label}:${msg.lineNum}:${msg.linePos}: ${msg.message}`;
            console.error('[shimu-gpu]', diag.lastError);
            publishDiag();
          } else if (msg.type === 'warning') {
            console.warn('[shimu-gpu]', `WGSL ${label}:${msg.lineNum}: ${msg.message}`);
          }
        }
      }).catch(() => {});
    }
    return mod;
  };
  const modShadow = compileMod('shimu-shadow', SHADERS.shadow);
  const modPbr = compileMod('shimu-pbr', SHADERS.pbr);
  const modSteel = compileMod('shimu-steel', SHADERS.foundrySteel);
  const modArenaFloor = compileMod('shimu-arena-floor', SHADERS.arenaFloor);
  const modSurge = compileMod('shimu-surge', SHADERS.surgeVfx);
  const modContactShadow = compileMod('shimu-contact-shadow', SHADERS.contactShadow);
  const modContactInk = compileMod('shimu-contact-ink', SHADERS.contactInk);
  const modEmberCompute = typeof device.createComputePipeline === 'function'
    ? compileMod('shimu-ember-compute', SHADERS.emberCompute)
    : null;
  const modEmberRender = compileMod('shimu-ember-render', SHADERS.emberRender);
  const modRibbon = compileMod('shimu-ribbon', SHADERS.ribbon);
  const modParticle = compileMod('shimu-particle', SHADERS.particle);
  const modDecal = compileMod('shimu-decal', SHADERS.decal);
  const modBloom = compileMod('shimu-bloom', SHADERS.bloom);
  const modPost = compileMod('shimu-post', SHADERS.post);
  const modFxaa = compileMod('shimu-fxaa', SHADERS.fxaaPost);

  // Pipelines
  const addBlend = {
    color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
    alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
  };
  const alphaBlend = {
    color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  };

  const staticAttrs = [
    { shaderLocation: 0, offset: 0, format: 'float32x3' }, // pos
  ];
  const pbrStaticBuffers = [
    { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] },
    { arrayStride: 12, attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x3' }] },
    { arrayStride: 8, attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x2' }] },
  ];
  const pbrSkinnedU16Buffers = [
    ...pbrStaticBuffers,
    { arrayStride: 8, attributes: [{ shaderLocation: 3, offset: 0, format: 'uint16x4' }] },
    { arrayStride: 16, attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }] },
  ];
  const pbrSkinnedU8Buffers = [
    ...pbrStaticBuffers,
    { arrayStride: 4, attributes: [{ shaderLocation: 3, offset: 0, format: 'uint8x4' }] },
    { arrayStride: 16, attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }] },
  ];

  // Explicit shared bind-group & pipeline layouts (eliminates all `layout: 'auto'` mismatches).
  const bglShadowFrame = device.createBindGroupLayout({
    label: 'bgl-shadow-frame',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } }],
  });
  const bglShadowModelStatic = device.createBindGroupLayout({
    label: 'bgl-shadow-model-static',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } }],
  });
  const bglShadowModelSkinned = device.createBindGroupLayout({
    label: 'bgl-shadow-model-skinned',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const bglPbrFrame = device.createBindGroupLayout({
    label: 'bgl-pbr-frame',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'comparison' } },
      { binding: 3, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d' } },
      { binding: 4, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d' } },
      { binding: 5, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 6, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: 'cube' } },
      { binding: 7, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: 'cube' } },
    ],
  });
  const bglPbrModelStatic = device.createBindGroupLayout({
    label: 'bgl-pbr-model-static',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 3, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 4, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 5, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
    ],
  });
  const bglPbrModelSkinned = device.createBindGroupLayout({
    label: 'bgl-pbr-model-skinned',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 3, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 4, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 5, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
    ],
  });
  const bglSteelFrame = device.createBindGroupLayout({
    label: 'bgl-steel-frame',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'comparison' } },
      { binding: 3, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d' } },
      { binding: 4, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d' } },
    ],
  });
  const bglSteelModel = device.createBindGroupLayout({
    label: 'bgl-steel-model',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } }],
  });
  const bglArenaFloorModel = device.createBindGroupLayout({
    label: 'bgl-arena-floor-model',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } }],
  });
  const bglSurge = device.createBindGroupLayout({
    label: 'bgl-surge',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } }],
  });
  const bglContactInk = device.createBindGroupLayout({
    label: 'bgl-contact-ink',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } }],
  });
  const bglEmberCompute = typeof device.createComputePipeline === 'function'
    ? device.createBindGroupLayout({
        label: 'bgl-ember-compute',
        entries: [
          { binding: 0, visibility: SHADER_STAGE.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: SHADER_STAGE.COMPUTE, buffer: { type: 'storage' } },
        ],
      })
    : null;
  const bglEmberRender = device.createBindGroupLayout({
    label: 'bgl-ember-render',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const bglRibbon = device.createBindGroupLayout({
    label: 'bgl-ribbon',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } }],
  });
  const bglParticle = device.createBindGroupLayout({
    label: 'bgl-particle',
    entries: [{ binding: 0, visibility: SHADER_STAGE.VERTEX, buffer: { type: 'uniform' } }],
  });
  const bglDecal = device.createBindGroupLayout({
    label: 'bgl-decal',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.VERTEX | SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 3, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
    ],
  });
  const bglBloom = device.createBindGroupLayout({
    label: 'bgl-bloom',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 1, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
    ],
  });
  const bglPost = device.createBindGroupLayout({
    label: 'bgl-post',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 1, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 3, visibility: SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
    ],
  });
  const bglFxaa = device.createBindGroupLayout({
    label: 'bgl-fxaa',
    entries: [
      { binding: 0, visibility: SHADER_STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
      { binding: 1, visibility: SHADER_STAGE.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: SHADER_STAGE.FRAGMENT, buffer: { type: 'uniform' } },
    ],
  });

  const plShadowStatic = device.createPipelineLayout({ label: 'pl-shadow-static', bindGroupLayouts: [bglShadowFrame, bglShadowModelStatic] });
  const plShadowSkinned = device.createPipelineLayout({ label: 'pl-shadow-skinned', bindGroupLayouts: [bglShadowFrame, bglShadowModelSkinned] });
  const plPbrStatic = device.createPipelineLayout({ label: 'pl-pbr-static', bindGroupLayouts: [bglPbrFrame, bglPbrModelStatic] });
  const plPbrSkinned = device.createPipelineLayout({ label: 'pl-pbr-skinned', bindGroupLayouts: [bglPbrFrame, bglPbrModelSkinned] });
  const plSteel = device.createPipelineLayout({ label: 'pl-steel', bindGroupLayouts: [bglSteelFrame, bglSteelModel] });
  const plArenaFloor = device.createPipelineLayout({ label: 'pl-arena-floor', bindGroupLayouts: [bglSteelFrame, bglArenaFloorModel] });
  const plSurge = device.createPipelineLayout({ label: 'pl-surge', bindGroupLayouts: [bglSurge] });
  const plContactInk = device.createPipelineLayout({ label: 'pl-contact-ink', bindGroupLayouts: [bglContactInk] });
  const plEmberCompute = bglEmberCompute
    ? device.createPipelineLayout({ label: 'pl-ember-compute', bindGroupLayouts: [bglEmberCompute] })
    : null;
  const plEmberRender = device.createPipelineLayout({ label: 'pl-ember-render', bindGroupLayouts: [bglEmberRender] });
  const plRibbon = device.createPipelineLayout({ label: 'pl-ribbon', bindGroupLayouts: [bglRibbon] });
  const plParticle = device.createPipelineLayout({ label: 'pl-particle', bindGroupLayouts: [bglParticle] });
  const plDecal = device.createPipelineLayout({ label: 'pl-decal', bindGroupLayouts: [bglDecal] });
  const plBloom = device.createPipelineLayout({ label: 'pl-bloom', bindGroupLayouts: [bglBloom] });
  const plPost = device.createPipelineLayout({ label: 'pl-post', bindGroupLayouts: [bglPost] });
  const plFxaa = device.createPipelineLayout({ label: 'pl-fxaa', bindGroupLayouts: [bglFxaa] });

  const pipeShadowStatic = device.createRenderPipeline({
    label: 'pipe-shadow-static',
    layout: plShadowStatic,
    vertex: {
      module: modShadow,
      entryPoint: 'vs_static',
      buffers: [{ arrayStride: 12, attributes: staticAttrs }],
    },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipeShadowSkinned = device.createRenderPipeline({
    label: 'pipe-shadow-skinned',
    layout: plShadowSkinned,
    vertex: {
      module: modShadow,
      entryPoint: 'vs_skinned',
      buffers: [
        { arrayStride: 12, attributes: staticAttrs },
        { arrayStride: 8, attributes: [{ shaderLocation: 3, offset: 0, format: 'uint16x4' }] },
        { arrayStride: 16, attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }] },
      ],
    },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipeShadowSkinnedU8 = device.createRenderPipeline({
    label: 'pipe-shadow-skinned-u8',
    layout: plShadowSkinned,
    vertex: {
      module: modShadow,
      entryPoint: 'vs_skinned',
      buffers: [
        { arrayStride: 12, attributes: staticAttrs },
        { arrayStride: 4, attributes: [{ shaderLocation: 3, offset: 0, format: 'uint8x4' }] },
        { arrayStride: 16, attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }] },
      ],
    },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipePbrStatic = device.createRenderPipeline({
    label: 'pipe-pbr-static',
    layout: plPbrStatic,
    vertex: { module: modPbr, entryPoint: 'vs_static', buffers: pbrStaticBuffers },
    fragment: { module: modPbr, entryPoint: 'fs_main', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipePbrSkinned = device.createRenderPipeline({
    label: 'pipe-pbr-skinned',
    layout: plPbrSkinned,
    vertex: { module: modPbr, entryPoint: 'vs_skinned', buffers: pbrSkinnedU16Buffers },
    fragment: { module: modPbr, entryPoint: 'fs_main', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipePbrSkinnedU8 = device.createRenderPipeline({
    label: 'pipe-pbr-skinned-u8',
    layout: plPbrSkinned,
    vertex: { module: modPbr, entryPoint: 'vs_skinned', buffers: pbrSkinnedU8Buffers },
    fragment: { module: modPbr, entryPoint: 'fs_main', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipePbrStaticDouble = device.createRenderPipeline({
    label: 'pipe-pbr-static-double',
    layout: plPbrStatic,
    vertex: { module: modPbr, entryPoint: 'vs_static', buffers: pbrStaticBuffers },
    fragment: { module: modPbr, entryPoint: 'fs_main', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipePbrSkinnedDouble = device.createRenderPipeline({
    label: 'pipe-pbr-skinned-double',
    layout: plPbrSkinned,
    vertex: { module: modPbr, entryPoint: 'vs_skinned', buffers: pbrSkinnedU16Buffers },
    fragment: { module: modPbr, entryPoint: 'fs_main', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipePbrSkinnedU8Double = device.createRenderPipeline({
    label: 'pipe-pbr-skinned-u8-double',
    layout: plPbrSkinned,
    vertex: { module: modPbr, entryPoint: 'vs_skinned', buffers: pbrSkinnedU8Buffers },
    fragment: { module: modPbr, entryPoint: 'fs_main', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipeSteel = device.createRenderPipeline({
    label: 'pipe-steel',
    layout: plSteel,
    vertex: { module: modSteel, entryPoint: 'vs_steel', buffers: pbrStaticBuffers },
    fragment: { module: modSteel, entryPoint: 'fs_steel', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pipeArenaFloor = device.createRenderPipeline({
    label: 'pipe-arena-floor',
    layout: plArenaFloor,
    vertex: { module: modArenaFloor, entryPoint: 'vs_arena_floor', buffers: pbrStaticBuffers },
    fragment: { module: modArenaFloor, entryPoint: 'fs_arena_floor', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const makeSurgePipe = (label, entry) => device.createRenderPipeline({
    label,
    layout: plSurge,
    vertex: { module: modSurge, entryPoint: 'vs_vfx', buffers: pbrStaticBuffers },
    fragment: { module: modSurge, entryPoint: entry, targets: [{ format: 'rgba16float', blend: addBlend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less' },
  });
  const pipeSurgeVortex = makeSurgePipe('pipe-surge-vortex', 'fs_surge_vortex');
  const pipeSurgeRing = makeSurgePipe('pipe-surge-ring', 'fs_surge_ring');
  const pipeFurnaceShaft = makeSurgePipe('pipe-furnace-shaft', 'fs_furnace_shaft');

  const pipeContactShadow = device.createRenderPipeline({
    label: 'pipe-contact-shadow',
    layout: plSurge,
    vertex: { module: modContactShadow, entryPoint: 'vs_contact_shadow', buffers: pbrStaticBuffers },
    fragment: { module: modContactShadow, entryPoint: 'fs_contact_shadow', targets: [{ format: 'rgba16float', blend: alphaBlend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less-equal' },
  });

  const pipeContactInk = device.createRenderPipeline({
    label: 'pipe-contact-ink',
    layout: plContactInk,
    vertex: {
      module: modContactInk,
      entryPoint: 'vs_contact_ink',
      buffers: [{
        arrayStride: SHADER_STRIDES.CONTACT_INK_BYTES,
        stepMode: 'instance',
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x4' },
          { shaderLocation: 1, offset: 16, format: 'float32x4' },
          { shaderLocation: 2, offset: 32, format: 'float32x4' },
        ],
      }],
    },
    fragment: { module: modContactInk, entryPoint: 'fs_contact_ink', targets: [{ format: 'rgba16float', blend: addBlend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' },
  });

  const pipeEmberCompute = (typeof device.createComputePipeline === 'function' && modEmberCompute && plEmberCompute)
    ? device.createComputePipeline({
        label: 'pipe-ember-compute',
        layout: plEmberCompute,
        compute: { module: modEmberCompute, entryPoint: 'simulateEmbers' },
      })
    : null;

  const pipeEmberRender = device.createRenderPipeline({
    label: 'pipe-ember-render',
    layout: plEmberRender,
    vertex: { module: modEmberRender, entryPoint: 'vs_ember' },
    fragment: { module: modEmberRender, entryPoint: 'fs_ember', targets: [{ format: 'rgba16float', blend: addBlend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less' },
  });

  const pipeRibbon = device.createRenderPipeline({
    label: 'pipe-ribbon',
    layout: plRibbon,
    vertex: {
      module: modRibbon,
      entryPoint: 'vs_ribbon',
      buffers: [{
        arrayStride: SHADER_STRIDES.RIBBON_VERT_BYTES,
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x3' },
          { shaderLocation: 1, offset: 12, format: 'float32x2' },
          { shaderLocation: 2, offset: 20, format: 'float32x4' },
        ],
      }],
    },
    fragment: { module: modRibbon, entryPoint: 'fs_ribbon', targets: [{ format: 'rgba16float', blend: addBlend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less' },
  });

  const makeParticlePipe = (label, blend) => device.createRenderPipeline({
    label,
    layout: plParticle,
    vertex: {
      module: modParticle,
      entryPoint: 'vs_particle',
      buffers: [{
        arrayStride: SHADER_STRIDES.PARTICLE_BYTES,
        stepMode: 'instance',
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x4' },
          { shaderLocation: 1, offset: 16, format: 'float32x4' },
          { shaderLocation: 2, offset: 32, format: 'float32x4' },
        ],
      }],
    },
    fragment: { module: modParticle, entryPoint: 'fs_particle', targets: [{ format: 'rgba16float', blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less' },
  });
  const pipeParticleAlpha = makeParticlePipe('pipe-particle-alpha', alphaBlend);
  const pipeParticleAdd = makeParticlePipe('pipe-particle-add', addBlend);

  const pipeDecal = device.createRenderPipeline({
    label: 'pipe-decal',
    layout: plDecal,
    vertex: {
      module: modDecal,
      entryPoint: 'vs_decal',
      buffers: [{
        arrayStride: SHADER_STRIDES.DECAL_BYTES,
        stepMode: 'instance',
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x4' },
          { shaderLocation: 1, offset: 16, format: 'float32x4' },
        ],
      }],
    },
    fragment: { module: modDecal, entryPoint: 'fs_decal', targets: [{ format: 'rgba16float', blend: alphaBlend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less-equal' },
  });

  const pipeBloomThresh = device.createRenderPipeline({
    label: 'pipe-bloom-thresh',
    layout: plBloom,
    vertex: { module: modBloom, entryPoint: 'vs_full' },
    fragment: { module: modBloom, entryPoint: 'fs_threshold', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list' },
  });
  const pipeBloomBlur = device.createRenderPipeline({
    label: 'pipe-bloom-blur',
    layout: plBloom,
    vertex: { module: modBloom, entryPoint: 'vs_full' },
    fragment: { module: modBloom, entryPoint: 'fs_blur', targets: [{ format: 'rgba16float' }] },
    primitive: { topology: 'triangle-list' },
  });
  const pipePost = device.createRenderPipeline({
    label: 'pipe-post',
    layout: plPost,
    vertex: { module: modPost, entryPoint: 'vs_full' },
    fragment: { module: modPost, entryPoint: 'fs_post', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });
  const pipePostLdr = device.createRenderPipeline({
    label: 'pipe-post-ldr',
    layout: plPost,
    vertex: { module: modPost, entryPoint: 'vs_full' },
    fragment: { module: modPost, entryPoint: 'fs_post', targets: [{ format: 'rgba8unorm' }] },
    primitive: { topology: 'triangle-list' },
  });
  const pipeFxaa = device.createRenderPipeline({
    label: 'pipe-fxaa',
    layout: plFxaa,
    vertex: { module: modFxaa, entryPoint: 'vs_fxaa' },
    fragment: { module: modFxaa, entryPoint: 'fs_fxaa', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });

  // Shared GPU buffers
  const shadowFrameBuf0 = createBuf(64, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'shadow-vp-0');
  const shadowFrameBuf1 = createBuf(64, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'shadow-vp-1');
  const frameBuf = createBuf(SHADER_STRIDES.FRAME_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'frame-uniforms');
  const jointBuf = createBuf(maxJoints * 4 * SHADER_STRIDES.JOINT_BYTES, BUF_USAGE.STORAGE | BUF_USAGE.COPY_DST, 'joint-palettes');
  const ribbonBuf = createBuf(maxRibbonVerts * SHADER_STRIDES.RIBBON_VERT_BYTES, BUF_USAGE.VERTEX | BUF_USAGE.COPY_DST, 'ribbons');
  const ribbonFrameBuf = createBuf(64, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'ribbon-frame');
  const particleBuf = createBuf(maxParticles * SHADER_STRIDES.PARTICLE_BYTES, BUF_USAGE.VERTEX | BUF_USAGE.COPY_DST, 'particles');
  const particleFrameAlphaBuf = createBuf(96, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'particle-frame-alpha');
  const particleFrameAddBuf = createBuf(96, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'particle-frame-add');
  const decalBuf = createBuf(maxDecals * SHADER_STRIDES.DECAL_BYTES, BUF_USAGE.VERTEX | BUF_USAGE.COPY_DST, 'decals');
  const decalFrameBuf = createBuf(80, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'decal-frame');
  const contactInkBuf = createBuf(SHADER_STRIDES.MAX_CONTACT_INKS * SHADER_STRIDES.CONTACT_INK_BYTES, BUF_USAGE.VERTEX | BUF_USAGE.COPY_DST, 'contact-inks');
  const contactInkFrameBuf = createBuf(SHADER_STRIDES.CONTACT_INK_FRAME_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'contact-ink-frame');
  const emberUniformBuf = createBuf(SHADER_STRIDES.EMBER_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'ember-uniforms');
  const emberBuf = createBuf(SHADER_STRIDES.EMBER_COUNT * SHADER_STRIDES.EMBER_BYTES, BUF_USAGE.STORAGE | BUF_USAGE.COPY_DST, 'ember-storage');
  const emberRenderFrameBuf = createBuf(96, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'ember-render-frame');
  const bloomThreshBuf = createBuf(SHADER_STRIDES.BLOOM_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'bloom-thresh-u');
  const bloomBlurHBuf = createBuf(SHADER_STRIDES.BLOOM_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'bloom-h-u');
  const bloomBlurVBuf = createBuf(SHADER_STRIDES.BLOOM_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'bloom-v-u');
  const postBuf = createBuf(SHADER_STRIDES.POST_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'post-u');
  const fxaaBuf = createBuf(SHADER_STRIDES.FXAA_UNIFORM_BYTES, BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST, 'fxaa-u');

  // Seed 256 GPU-resident Foundry floating embers once at init (zero per-frame CPU uploads).
  {
    const seed = new Float32Array(SHADER_STRIDES.EMBER_COUNT * 8);
    const phi = 0.61803398875;
    for (let i = 0; i < SHADER_STRIDES.EMBER_COUNT; i++) {
      const f1 = (i * phi) % 1;
      const f2 = (i * 0.38196601125 + 0.173) % 1;
      const f3 = (i * 0.75487766625 + 0.419) % 1;
      const b = i * 8;
      seed[b + 0] = -6.0 + f1 * 12.0;          // x in [-6, 6]
      seed[b + 1] = 0.1 + f2 * 4.7;            // y in [0.1, 4.8]
      seed[b + 2] = -3.5 + f3 * 5.0;           // z in [-3.5, 1.5]
      seed[b + 3] = f3;                        // life in [0, 1)
      seed[b + 4] = (f2 - 0.5) * 0.18;         // vx
      seed[b + 5] = 0.12 + f1 * 0.28;          // vy
      seed[b + 6] = (f1 - 0.5) * 0.10;         // vz
      seed[b + 7] = 0.6 + f2 * 0.8;            // initial heat intensity
    }
    uploadBuf(emberBuf, seed);
  }

  // Seed identity joint palette so skinned meshes never read uninitialized memory.
  const identityJoints = new Float32Array(maxJoints * 4 * 16);
  for (let i = 0; i < maxJoints * 4; i++) mat4Identity(identityJoints.subarray(i * 16, i * 16 + 16));
  uploadBuf(jointBuf, identityJoints);

  // Reusable CPU staging arrays (zero per-frame allocations)
  const viewMat = new Float32Array(16);
  const projMat = new Float32Array(16);
  const viewProj = new Float32Array(16);
  const shadowVP0 = new Float32Array(16);
  const shadowVP1 = new Float32Array(16);
  const lightView = new Float32Array(16);
  const lightProj = new Float32Array(16);
  const frameData = new Float32Array(SHADER_STRIDES.FRAME_UNIFORM_BYTES / 4);
  const frameDataU32 = new Uint32Array(frameData.buffer);
  const modelUniformScratch = new Float32Array(SHADER_STRIDES.MODEL_UNIFORM_BYTES / 4);
  const modelUniformU32 = new Uint32Array(modelUniformScratch.buffer);
  const surgeScratch = new Float32Array(SHADER_STRIDES.SURGE_UNIFORM_BYTES / 4); // 3*mat4 + 4*vec4 = 64 floats = 256B
  const particleFrameData = new Float32Array(24);
  const contactInkFrameData = new Float32Array(24);
  const emberUniformData = new Float32Array(SHADER_STRIDES.EMBER_UNIFORM_BYTES / 4);
  const emberUniformU32 = new Uint32Array(emberUniformData.buffer);
  const emberRenderFrameData = new Float32Array(24);
  const decalFrameData = new Float32Array(20);
  let emberTime = 0;
  const bloomData = new Float32Array(4);
  const postData = new Float32Array(SHADER_STRIDES.POST_UNIFORM_BYTES / 4);
  const fxaaData = new Float32Array(SHADER_STRIDES.FXAA_UNIFORM_BYTES / 4);
  const filmState = new Float32Array([
    0.62,       // 0 strength
    0.5, 0.5,   // 1,2 shockCenter
    0.0,        // 3 shockRadius
    0.0,        // 4 shockStrength
    0.0,        // 5 beastPulse
    1.0, 0.65, 0.20, // 6,7,8 beastTint
    0.0,        // 9 speedLines
    0.0,        // 10 impactFlash
    0.0,        // 11 heatTime
  ]);
  const particleStaging = new Float32Array(maxParticles * SHADER_STRIDES.PARTICLE_FLOATS);
  const ribbonStaging = new Float32Array(maxRibbonVerts * SHADER_STRIDES.RIBBON_VERT_FLOATS);
  const decalStaging = new Float32Array(maxDecals * SHADER_STRIDES.DECAL_FLOATS);
  const contactInkStaging = new Float32Array(SHADER_STRIDES.MAX_CONTACT_INKS * SHADER_STRIDES.CONTACT_INK_FLOATS);
  const objectUniforms = new Map();
  // Hoisted per-frame containers & scratch vectors (zero-allocation render() hot loop).
  const jointOffsets = new Map();
  const morphState = new Map();
  const morphSlotPool = [];
  const visibleModels = [];
  const tmpPos = [0, 0, 0];
  const tmpZeroPos = [0, 0, 0];
  const tmpUnitScale = [1, 1, 1];
  const tmpLightEye = [0, 0, 0];
  const tmpLightTarget = [0, 0.8, 0];
  const defaultCam = { pos: [0, 1.8, 7.2], target: [0, 1.0, 0], fov: 38, near: 0.1, far: 120 };
  const defaultKeyDir = [-0.36, -0.86, -0.35];
  const defaultSpotPos = [-3.5, 5, 2];
  const defaultFx = {
    bloomThresh: 0.92,
    bloomStrength: 0.42,
    exposure: 1.08,
    contrast: 1.04,
    saturation: 1.03,
    vignette: 0.24,
  };
  const decodedFrame = decodeStageFrame(new Uint8Array([
    0x4b, 0x53, 0x54, 0x31, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]));

  // Static bind groups built against explicit shared layouts (100% pipeline-compatible).
  const makeFrameBG = () => device.createBindGroup({
    layout: bglPbrFrame,
    entries: [
      { binding: 0, resource: { buffer: frameBuf } },
      { binding: 1, resource: linearSampler },
      { binding: 2, resource: shadowSampler },
      { binding: 3, resource: shadow0.view },
      { binding: 4, resource: shadow1.view },
      { binding: 5, resource: iblBrdf.view },
      { binding: 6, resource: iblIrr.view },
      { binding: 7, resource: iblRad.view },
    ],
  });
  const makeSteelFrameBG = () => device.createBindGroup({
    layout: bglSteelFrame,
    entries: [
      { binding: 0, resource: { buffer: frameBuf } },
      { binding: 2, resource: shadowSampler },
      { binding: 3, resource: shadow0.view },
      { binding: 4, resource: shadow1.view },
    ],
  });

  let bgPbrFrame = makeFrameBG();
  let bgSteelFrame = makeSteelFrameBG();
  const rebuildIblBindGroups = () => {
    bgPbrFrame = makeFrameBG();
    bgSteelFrame = makeSteelFrameBG();
  };

  const bgShadow0 = device.createBindGroup({
    layout: bglShadowFrame,
    entries: [{ binding: 0, resource: { buffer: shadowFrameBuf0 } }],
  });
  const bgShadow1 = device.createBindGroup({
    layout: bglShadowFrame,
    entries: [{ binding: 0, resource: { buffer: shadowFrameBuf1 } }],
  });
  const bgRibbon = device.createBindGroup({
    layout: bglRibbon,
    entries: [{ binding: 0, resource: { buffer: ribbonFrameBuf } }],
  });
  const bgParticleAlpha = device.createBindGroup({
    layout: bglParticle,
    entries: [{ binding: 0, resource: { buffer: particleFrameAlphaBuf } }],
  });
  const bgParticleAdd = device.createBindGroup({
    layout: bglParticle,
    entries: [{ binding: 0, resource: { buffer: particleFrameAddBuf } }],
  });
  const bgContactInk = device.createBindGroup({
    layout: bglContactInk,
    entries: [{ binding: 0, resource: { buffer: contactInkFrameBuf } }],
  });
  const bgEmberCompute = (bglEmberCompute && pipeEmberCompute)
    ? device.createBindGroup({
        layout: bglEmberCompute,
        entries: [
          { binding: 0, resource: { buffer: emberUniformBuf } },
          { binding: 1, resource: { buffer: emberBuf } },
        ],
      })
    : null;
  const bgEmberRender = device.createBindGroup({
    layout: bglEmberRender,
    entries: [
      { binding: 0, resource: { buffer: emberRenderFrameBuf } },
      { binding: 1, resource: { buffer: emberBuf } },
    ],
  });
  const makeDecalBG = () => device.createBindGroup({
    layout: bglDecal,
    entries: [
      { binding: 0, resource: { buffer: decalFrameBuf } },
      { binding: 1, resource: clampSampler },
      { binding: 2, resource: decalAlbedo.view },
      { binding: 3, resource: decalEmissive.view },
    ],
  });
  let bgDecal = makeDecalBG();

  let bgBloomThresh = null;
  let bgBloomH = null;
  let bgBloomV = null;
  let bgPost = null;
  let bgFxaa = null;
  const rebuildPostBindGroups = () => {
    bgBloomThresh = device.createBindGroup({
      layout: bglBloom,
      entries: [
        { binding: 0, resource: hdrTarget.view },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: { buffer: bloomThreshBuf } },
      ],
    });
    bgBloomH = device.createBindGroup({
      layout: bglBloom,
      entries: [
        { binding: 0, resource: bloomA.view },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: { buffer: bloomBlurHBuf } },
      ],
    });
    bgBloomV = device.createBindGroup({
      layout: bglBloom,
      entries: [
        { binding: 0, resource: bloomB.view },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: { buffer: bloomBlurVBuf } },
      ],
    });
    bgPost = device.createBindGroup({
      layout: bglPost,
      entries: [
        { binding: 0, resource: hdrTarget.view },
        { binding: 1, resource: bloomA.view },
        { binding: 2, resource: clampSampler },
        { binding: 3, resource: { buffer: postBuf } },
      ],
    });
    bgFxaa = device.createBindGroup({
      layout: bglFxaa,
      entries: [
        { binding: 0, resource: ldrTarget.view },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: { buffer: fxaaBuf } },
      ],
    });
  };
  rebuildPostBindGroups();

  const resolveTex = (ref, fallback) => {
    if (!ref) return fallback;
    if (typeof ref === 'string') return textures.get(ref) || fallback;
    if (ref.view) return ref;
    return fallback;
  };

  // Public API: register flat GPU-ready mesh (or multi-primitive submeshes) from WASM BIN slices.
  // Supports both uint8x4 (glTF componentType 5121) and uint16x4 (5123) JOINTS_0.
  function createMeshEntry(idHash, desc, idxSuffix = 0) {
    const skinned = Boolean(desc.skinned);
    const jointsU8 = skinned && (
      desc.jointsFormat === 'uint8x4' ||
      desc.jointsComponentType === 5121 ||
      (!desc.jointsFormat && !desc.jointsComponentType && desc.joints instanceof Uint8Array)
    );
    const mat = desc.material || {};
    const kind = mat.kind || 'pbr';

    const makeAttrBuf = (src, label) => {
      const view = toBytesView(src);
      const buf = createBuf(view.byteLength, BUF_USAGE.VERTEX | BUF_USAGE.COPY_DST, label);
      uploadBuf(buf, view);
      return buf;
    };

    const posBuf = makeAttrBuf(desc.positions, `mesh-${idHash}-${idxSuffix}-pos`);
    const nrmBuf = desc.normals ? makeAttrBuf(desc.normals, `mesh-${idHash}-${idxSuffix}-nrm`) : makeAttrBuf(new Float32Array(desc.vertexCount * 3), `mesh-${idHash}-${idxSuffix}-nrm-zero`);
    const uvBuf = desc.uvs ? makeAttrBuf(desc.uvs, `mesh-${idHash}-${idxSuffix}-uv`) : makeAttrBuf(new Float32Array(desc.vertexCount * 2), `mesh-${idHash}-${idxSuffix}-uv-zero`);
    const jointAttrBuf = skinned && desc.joints ? makeAttrBuf(desc.joints, `mesh-${idHash}-${idxSuffix}-joints`) : null;
    const weightAttrBuf = skinned && desc.weights ? makeAttrBuf(desc.weights, `mesh-${idHash}-${idxSuffix}-weights`) : null;

    let idxBuf = null;
    let idxFormat = desc.indexFormat || 'uint16';
    let idxCount = desc.indexCount || 0;
    if (desc.indices) {
      const idxView = toBytesView(desc.indices);
      if (!desc.indexFormat && desc.indices instanceof Uint32Array) idxFormat = 'uint32';
      if (!idxCount) idxCount = idxView.byteLength / (idxFormat === 'uint32' ? 4 : 2);
      idxBuf = createBuf(idxView.byteLength, BUF_USAGE.INDEX | BUF_USAGE.COPY_DST, `mesh-${idHash}-${idxSuffix}-idx`);
      uploadBuf(idxBuf, idxView);
    }

    const uBuf = createBuf(
      kind === 'surgeVortex' || kind === 'surgeRing' || kind === 'furnaceShaft' || kind === 'contactShadow'
        ? SHADER_STRIDES.SURGE_UNIFORM_BYTES
        : SHADER_STRIDES.MODEL_UNIFORM_BYTES,
      BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST,
      `mesh-${idHash}-${idxSuffix}-u`,
    );

    const baseTex = resolveTex(mat.baseTex, fallbackWhite);
    const mrTex = resolveTex(mat.mrTex, fallbackWhite);
    const nrmTex = resolveTex(mat.normalTex, fallbackNormal);
    const emisTex = resolveTex(mat.emissiveTex, fallbackBlack);
    let texFlags = 0;
    if (mat.baseTex) texFlags |= 1;
    if (mat.mrTex) texFlags |= 2;
    if (mat.normalTex) texFlags |= 4;
    if (mat.emissiveTex) texFlags |= 8;

    const entry = {
      idHash,
      kind,
      skinned,
      jointsU8,
      doubleSided: Boolean(desc.doubleSided || mat.doubleSided),
      castShadow: desc.castShadow ?? (kind === 'pbr'),
      posBuf,
      nrmBuf,
      uvBuf,
      jointAttrBuf,
      weightAttrBuf,
      idxBuf,
      idxFormat,
      idxCount,
      vertexCount: desc.vertexCount || 0,
      uBuf,
      mat: {
        baseColor: mat.baseColor || (kind === 'arenaFloor' ? [] : [1, 1, 1, 1]),
        coreColor: mat.coreColor || [1, 0.95, 0.8],
        emissive: mat.emissive || [0, 0, 0],
        metallic: mat.metallic ?? 0.2,
        roughness: mat.roughness ?? (kind === 'arenaFloor' ? undefined : 0.65),
        rimColor: mat.rimColor || (kind === 'arenaFloor' ? [] : [0.4, 0.85, 1.0]),
        rimGain: mat.rimGain ?? 0.28,
        texFlags,
        extra: mat.extra ?? 0,
      },
      matRefs: {
        baseTex: typeof mat.baseTex === 'string' ? mat.baseTex : null,
        mrTex: typeof mat.mrTex === 'string' ? mat.mrTex : null,
        normalTex: typeof mat.normalTex === 'string' ? mat.normalTex : null,
        emissiveTex: typeof mat.emissiveTex === 'string' ? mat.emissiveTex : null,
        rawBase: mat.baseTex || null,
        rawMr: mat.mrTex || null,
        rawNormal: mat.normalTex || null,
        rawEmis: mat.emissiveTex || null,
      },
      shadowBG: device.createBindGroup({
        layout: skinned ? bglShadowModelSkinned : bglShadowModelStatic,
        entries: skinned
          ? [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: jointBuf } },
            ]
          : [{ binding: 0, resource: { buffer: uBuf } }],
      }),
      mainBG: null,
    };

    const buildMainBG = () => {
      if (kind === 'surgeVortex' || kind === 'surgeRing' || kind === 'furnaceShaft' || kind === 'contactShadow') {
        entry.mainBG = device.createBindGroup({
          layout: bglSurge,
          entries: [{ binding: 0, resource: { buffer: uBuf } }],
        });
      } else if (kind === 'steel') {
        entry.mainBG = device.createBindGroup({
          layout: bglSteelModel,
          entries: [{ binding: 0, resource: { buffer: uBuf } }],
        });
      } else if (kind === 'arenaFloor') {
        entry.mainBG = device.createBindGroup({
          layout: bglArenaFloorModel,
          entries: [{ binding: 0, resource: { buffer: uBuf } }],
        });
      } else {
        const bT = resolveTex(entry.matRefs.rawBase, fallbackWhite);
        const mT = resolveTex(entry.matRefs.rawMr, fallbackWhite);
        const nT = resolveTex(entry.matRefs.rawNormal, fallbackNormal);
        const eT = resolveTex(entry.matRefs.rawEmis, fallbackBlack);
        const pbrEntries = [
          { binding: 0, resource: { buffer: uBuf } },
          { binding: 2, resource: bT.view },
          { binding: 3, resource: mT.view },
          { binding: 4, resource: nT.view },
          { binding: 5, resource: eT.view },
        ];
        if (skinned) pbrEntries.splice(1, 0, { binding: 1, resource: { buffer: jointBuf } });
        entry.mainBG = device.createBindGroup({
          layout: skinned ? bglPbrModelSkinned : bglPbrModelStatic,
          entries: pbrEntries,
        });
      }
    };
    entry.rebuildMainBG = buildMainBG;
    buildMainBG();
    return entry;
  }

  function registerMesh(idOrHash, desc) {
    const idHash = hashName(idOrHash);
    if (Array.isArray(desc.submeshes)) {
      const prev = meshes.get(idHash);
      if (prev) for (const e of prev) destroyMeshEntry(e);
      meshes.set(idHash, desc.submeshes.map((sub, i) => createMeshEntry(idHash, sub, i)));
    } else if (desc.append && meshes.has(idHash)) {
      const list = meshes.get(idHash);
      list.push(createMeshEntry(idHash, desc, list.length));
    } else {
      const prev = meshes.get(idHash);
      if (prev) for (const e of prev) destroyMeshEntry(e);
      meshes.set(idHash, [createMeshEntry(idHash, desc, 0)]);
    }
    return idHash;
  }

  function unregisterMesh(idOrHash) {
    const idHash = hashName(idOrHash);
    const prev = meshes.get(idHash);
    if (prev) {
      for (const e of prev) destroyMeshEntry(e);
      meshes.delete(idHash);
    }
  }

  const rebuildMeshesForTexture = (key, prevRecord, nextRecord) => {
    const matchesPrev = (raw) => prevRecord && raw && (raw === prevRecord || raw.tex === prevRecord.tex);
    for (const list of meshes.values()) {
      for (const entry of list) {
        const r = entry.matRefs;
        if (!r) continue;
        let touched = r.baseTex === key || r.mrTex === key || r.normalTex === key || r.emissiveTex === key;
        if (matchesPrev(r.rawBase)) { r.rawBase = nextRecord; touched = true; }
        if (matchesPrev(r.rawMr)) { r.rawMr = nextRecord; touched = true; }
        if (matchesPrev(r.rawNormal)) { r.rawNormal = nextRecord; touched = true; }
        if (matchesPrev(r.rawEmis)) { r.rawEmis = nextRecord; touched = true; }
        if (touched) entry.rebuildMainBG?.();
      }
    }
  };

  async function uploadTexture(key, source) {
    if (disposed) return null;
    let record;
    if (source && source.data && source.width && source.height) {
      const fmt = source.format || 'rgba8unorm';
      const bytes = toBytesView(source.data);
      const bpp = fmt === 'rgba16float' ? 8 : (fmt === 'rgba32float' ? 16 : 4);
      const tex = trackTex(device.createTexture({
        label: `tex-${key}`,
        size: [source.width, source.height, 1],
        format: fmt,
        usage: TEX_USAGE.TEXTURE_BINDING | TEX_USAGE.COPY_DST,
      }));
      device.queue.writeTexture(
        { texture: tex },
        bytes,
        { bytesPerRow: source.width * bpp, rowsPerImage: source.height },
        [source.width, source.height, 1],
      );
      record = { tex, view: tex.createView() };
    } else {
      let bitmap = source;
      if (source instanceof Uint8Array || source instanceof ArrayBuffer) {
        const blob = new Blob([source], { type: 'image/png' });
        bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      }
      if (disposed) return null;
      const w = bitmap.width || 1;
      const h = bitmap.height || 1;
      const tex = trackTex(device.createTexture({
        label: `tex-${key}`,
        size: [w, h, 1],
        format: 'rgba8unorm',
        usage: TEX_USAGE.TEXTURE_BINDING | TEX_USAGE.COPY_DST | TEX_USAGE.RENDER_ATTACHMENT,
      }));
      device.queue.copyExternalImageToTexture({ source: bitmap }, { texture: tex }, [w, h]);
      record = { tex, view: tex.createView() };
    }
    const prev = textures.get(key);
    textures.set(key, record);
    // Rebuild live bind groups (both string-key and direct-record refs) before destroying the previous texture.
    rebuildMeshesForTexture(key, prev, record);
    if (key === 'decal-albedo') { decalAlbedo = record; bgDecal = makeDecalBG(); }
    if (key === 'decal-emissive') { decalEmissive = record; bgDecal = makeDecalBG(); }
    if (prev && prev !== record) destroyTex(prev.tex);
    return record;
  }

  async function uploadKtx2(slot, bytes) {
    if (disposed) return null;
    if (slot !== 'brdf' && slot !== 'irradiance' && slot !== 'radiance') {
      throw new Error(`Unknown KTX2 IBL slot=${slot}`);
    }
    const decoded = await decodeKtx2(bytes);
    if (disposed) return null;
    const isCube = decoded.faces === 6;
    const depthOrLayers = isCube ? 6 : 1;
    const tex = trackTex(device.createTexture({
      label: `ibl-${slot}`,
      size: [decoded.width, decoded.height, depthOrLayers],
      mipLevelCount: decoded.mips.length,
      format: decoded.format,
      usage: TEX_USAGE.TEXTURE_BINDING | TEX_USAGE.COPY_DST,
    }));
    for (let lv = 0; lv < decoded.mips.length; lv++) {
      const scale = 2 ** lv;
      const mw = Math.max(1, Math.floor(decoded.width / scale));
      const mh = Math.max(1, Math.floor(decoded.height / scale));
      const bpr = mw * decoded.bytesPerPixel;
      device.queue.writeTexture(
        { texture: tex, mipLevel: lv },
        decoded.mips[lv],
        { bytesPerRow: bpr, rowsPerImage: mh },
        [mw, mh, depthOrLayers],
      );
    }
    const record = {
      tex,
      view: tex.createView(isCube ? { dimension: 'cube' } : undefined),
    };
    let prevTex = null;
    if (slot === 'brdf') {
      prevTex = iblBrdf?.tex;
      iblBrdf = record;
    } else if (slot === 'irradiance') {
      prevTex = iblIrr?.tex;
      iblIrr = record;
    } else {
      prevTex = iblRad?.tex;
      iblRad = record;
    }
    // Rebuild IBL bind groups before destroying the previous texture.
    rebuildIblBindGroups();
    destroyTex(prevTex);
    return record;
  }

  async function setIBL(bundle = {}) {
    if (bundle.brdf) await uploadKtx2('brdf', bundle.brdf);
    if (bundle.irradiance) await uploadKtx2('irradiance', bundle.irradiance);
    if (bundle.radiance) await uploadKtx2('radiance', bundle.radiance);
  }

  async function uploadDecalAtlas(albedoSource, emissiveSource) {
    if (disposed) return;
    if (albedoSource) await uploadTexture('decal-albedo', albedoSource);
    if (disposed) return;
    if (emissiveSource) await uploadTexture('decal-emissive', emissiveSource);
  }

  function setFxaa(enabled) {
    fxaaEnabled = Boolean(enabled);
    diag.fxaaEnabled = fxaaEnabled;
    publishDiag();
  }

  function resize(w, h) {
    const nw = Math.max(1, w | 0);
    const nh = Math.max(1, h | 0);
    if (nw === width && nh === height) return;
    width = nw;
    height = nh;
    if (canvas) {
      canvas.width = width;
      canvas.height = height;
    }
    createRenderTargets(width, height);
    rebuildPostBindGroups();
    diag.width = width;
    diag.height = height;
    publishDiag();
  }

  function drawMeshGeom(pass, mesh) {
    pass.setVertexBuffer(0, mesh.posBuf);
    pass.setVertexBuffer(1, mesh.nrmBuf);
    pass.setVertexBuffer(2, mesh.uvBuf);
    if (mesh.skinned && mesh.jointAttrBuf && mesh.weightAttrBuf) {
      pass.setVertexBuffer(3, mesh.jointAttrBuf);
      pass.setVertexBuffer(4, mesh.weightAttrBuf);
    }
    if (mesh.idxBuf) {
      pass.setIndexBuffer(mesh.idxBuf, mesh.idxFormat);
      pass.drawIndexed(mesh.idxCount);
    } else {
      pass.draw(mesh.vertexCount);
    }
  }

  // Main per-frame executor: consumes KST1 frame bytes + flat WASM buffer views.
  function render(input = {}) {
    let drawCalls = 0;
    try {
      const stageBytes = input.stageBytes;
      if (!stageBytes) throw new Error('render() requires stageBytes (KST1 frame)');
      decodeStageFrame(stageBytes, decodedFrame);
      if (decodedFrame.error) throw new Error(decodedFrame.error);

      const validateObjectUniformLength = (key, vals) => {
        const list = meshes.get(key);
        if (!list) return;
        for (let s = 0; s < list.length; s++) {
          const kind = list[s].kind;
          if ((kind === 'surgeVortex' || kind === 'surgeRing' || kind === 'furnaceShaft') && vals.length < 3) {
            throw new Error(`Invalid ${kind} uniform length=${vals.length} (need >= 3)`);
          }
        }
      };

      const setObjectUniform = (key, vals) => {
        if (!vals || vals.length === 0 || !allFiniteF32(vals)) {
          throw new Error(`Invalid object uniform override for key=${key}`);
        }
        validateObjectUniformLength(key, vals);
        let owned = objectUniforms.get(key);
        if (!owned) {
          if (objectUniforms.size >= MAX_OBJECT_UNIFORMS) {
            objectUniforms.delete(objectUniforms.keys().next().value);
          }
          owned = new Float32Array(vals.length);
          objectUniforms.set(key, owned);
        } else if (owned.length !== vals.length) {
          owned = new Float32Array(vals.length);
          objectUniforms.set(key, owned);
        }
        for (let j = 0; j < vals.length; j++) owned[j] = Math.fround(vals[j]);
      };

      // Validate all incoming uniforms before mutating any retained state.
      for (let i = 0; i < decodedFrame.uniforms.length; i++) {
        const u = decodedFrame.uniforms[i];
        if (u.targetKind === 0) validateObjectUniformLength(u.idHash, u.values);
      }
      if (input.uniformOverrides) {
        for (const [k, v] of Object.entries(input.uniformOverrides)) {
          if (!v || v.length === 0 || !allFiniteF32(v)) {
            throw new Error(`Invalid uniform override for key=${k}`);
          }
          validateObjectUniformLength(toIdHash(k), v);
        }
      }

      // Apply KST1 UNIFORMS commands (targetKind 1 = FoundryFilm post, 0 = procedural object).
      for (let i = 0; i < decodedFrame.uniforms.length; i++) {
        const u = decodedFrame.uniforms[i];
        if (u.targetKind === 1) {
          const n = Math.min(u.values.length, filmState.length);
          for (let j = 0; j < n; j++) filmState[j] = u.values[j];
        } else {
          setObjectUniform(u.idHash, u.values);
        }
      }
      if (input.uniformOverrides) {
        for (const [k, v] of Object.entries(input.uniformOverrides)) {
          setObjectUniform(toIdHash(k), v);
        }
      }

      // Gather per-model GPU morph-dissolve / mutation parameters (zero-alloc slot reuse).
      morphState.clear();
      for (let i = 0; i < decodedFrame.morphs.length; i++) {
        const mp = decodedFrame.morphs[i];
        let slot = morphSlotPool[i];
        if (!slot) {
          slot = { dissolve: 0, pulse: 0 };
          morphSlotPool[i] = slot;
        }
        let pulse = 0;
        for (let w = 0; w < mp.weightCount; w++) {
          if (mp.weights[w] > pulse) pulse = mp.weights[w];
        }
        slot.dissolve = mp.dissolve;
        slot.pulse = pulse;
        morphState.set(mp.idHash, slot);
      }

      // Upload flat WASM joint palettes (zero SLERP / zero hierarchy math!).
      jointOffsets.clear();
      if (input.jointPalettes) {
        if (input.jointPalettes.data && input.jointPalettes.offsets) {
          uploadBuf(jointBuf, input.jointPalettes.data);
          for (const [k, off] of Object.entries(input.jointPalettes.offsets)) {
            jointOffsets.set(toIdHash(k), off | 0);
          }
        } else {
          let cursor = 0;
          const entries = input.jointPalettes instanceof Map
            ? input.jointPalettes.entries()
            : Object.entries(input.jointPalettes);
          for (const [k, matPalette] of entries) {
            if (!matPalette || !matPalette.byteLength) continue;
            const matCount = Math.floor(matPalette.byteLength / SHADER_STRIDES.JOINT_BYTES);
            if (cursor + matCount > maxJoints * 4) break;
            uploadBuf(jointBuf, matPalette, cursor * SHADER_STRIDES.JOINT_BYTES);
            jointOffsets.set(toIdHash(k), cursor);
            cursor += matCount;
          }
        }
      }

      // Camera packing
      const cam = decodedFrame.camera || defaultCam;
      const basis = packLookAt(cam.pos, cam.target, viewMat);
      packPerspectiveZO(cam.fov, width / height, cam.near, cam.far, projMat);
      mat4Mul(projMat, viewMat, viewProj);

      // Select first directional light (kind === 0) for primary grounded shadow slot 0
      // (never a point light's [0,-1,0]), and first spot light (kind === 2) for slot 1.
      const lightCount = Math.min(decodedFrame.lights.length, SHADER_STRIDES.MAX_DYNAMIC_LIGHTS);
      let keyLight = null;
      let spotLight = null;
      let shadowIdx0 = NO_SHADOW_INDEX;
      let shadowIdx1 = NO_SHADOW_INDEX;
      for (let i = 0; i < lightCount; i++) {
        const L = decodedFrame.lights[i];
        if (!keyLight && L.kind === 0) {
          keyLight = L;
          shadowIdx0 = i;
        } else if (!spotLight && L.kind === 2) {
          spotLight = L;
          shadowIdx1 = i;
        }
      }
      const l0Dir = keyLight ? keyLight.dir : defaultKeyDir;
      tmpLightEye[0] = -l0Dir[0] * 12;
      tmpLightEye[1] = -l0Dir[1] * 12;
      tmpLightEye[2] = -l0Dir[2] * 12;
      packLookAt(tmpLightEye, tmpLightTarget, lightView);
      packOrthoZO(-5.5, 5.5, -3.5, 5.5, 1, 24, lightProj);
      mat4Mul(lightProj, lightView, shadowVP0);

      const l1Pos = spotLight ? spotLight.pos : defaultSpotPos;
      packLookAt(l1Pos, tmpLightTarget, lightView);
      packPerspectiveZO(55, 1, 0.5, 24, lightProj);
      mat4Mul(lightProj, lightView, shadowVP1);

      uploadBuf(shadowFrameBuf0, shadowVP0);
      uploadBuf(shadowFrameBuf1, shadowVP1);

      // Pack frame uniforms
      frameData.fill(0);
      frameData.set(viewProj, 0);
      frameData.set(shadowVP0, 16);
      frameData.set(shadowVP1, 32);
      frameData[48] = cam.pos[0]; frameData[49] = cam.pos[1]; frameData[50] = cam.pos[2];
      frameData[51] = filmState[11]; // heatTime
      const atm = decodedFrame.atmosphere;
      if (atm) {
        frameData[52] = atm.ambientRgb[0]; frameData[53] = atm.ambientRgb[1]; frameData[54] = atm.ambientRgb[2];
        frameData[55] = atm.envIntensity;
        frameData[56] = atm.fogRgb[0]; frameData[57] = atm.fogRgb[1]; frameData[58] = atm.fogRgb[2];
        frameData[59] = atm.fogDensity;
        frameData[77] = atm.fogHeightFalloff; // uFrame.lights[0].extra.y
        frameData[78] = atm.fogStart; // uFrame.lights[0].extra.z
      } else {
        frameData[52] = 0.14; frameData[53] = 0.17; frameData[54] = 0.24; frameData[55] = 0.78; // ambient + envIntensity
        frameData[56] = 0.027; frameData[57] = 0.047; frameData[58] = 0.086; frameData[59] = 0.038; // fog rgb + density
        frameData[77] = 0; frameData[78] = 0;
      }

      frameDataU32[60] = lightCount;
      frameDataU32[61] = (shadowIdx0 !== NO_SHADOW_INDEX ? 1 : 0) + (shadowIdx1 !== NO_SHADOW_INDEX ? 1 : 0);
      frameDataU32[62] = shadowIdx0;
      frameDataU32[63] = shadowIdx1;

      // Offset 64..191: 8 dynamic lights * 16 floats (FRAME_UNIFORM_BYTES = 768).
      for (let i = 0; i < lightCount; i++) {
        const L = decodedFrame.lights[i];
        const base = 64 + i * 16;
        if (base + 16 > frameData.length) break;
        frameData[base + 0] = L.pos[0]; frameData[base + 1] = L.pos[1]; frameData[base + 2] = L.pos[2]; frameData[base + 3] = L.kind;
        frameData[base + 4] = L.dir[0]; frameData[base + 5] = L.dir[1]; frameData[base + 6] = L.dir[2]; frameData[base + 7] = L.range;
        frameData[base + 8] = L.rgb[0]; frameData[base + 9] = L.rgb[1]; frameData[base + 10] = L.rgb[2]; frameData[base + 11] = L.intensity;
        frameData[base + 12] = Math.cos((L.cone || 0.75) * 0.5);
      }
      uploadBuf(frameBuf, frameData);

      // Upload VFX flat buffers from shimu/scene3d/particles (clamped to complete rows & capacity)
      const particleFloats = input.particles || null;
      const particleCount = clampRowCount(particleFloats, SHADER_STRIDES.PARTICLE_FLOATS, input.particleCount, maxParticles);
      if (particleCount > 0) {
        const pSlice = toF32Slice(particleFloats, particleCount * SHADER_STRIDES.PARTICLE_FLOATS, particleStaging);
        if (!allFiniteF32(pSlice)) throw new Error('Invalid non-finite particle data');
        uploadBuf(particleBuf, pSlice);
      }

      const ribbonFloats = input.ribbons || null;
      const ribbonVertCount = clampRowCount(ribbonFloats, SHADER_STRIDES.RIBBON_VERT_FLOATS, input.ribbonVertexCount, maxRibbonVerts);
      if (ribbonVertCount > 0) {
        const rSlice = toF32Slice(ribbonFloats, ribbonVertCount * SHADER_STRIDES.RIBBON_VERT_FLOATS, ribbonStaging);
        if (!allFiniteF32(rSlice)) throw new Error('Invalid non-finite ribbon data');
        uploadBuf(ribbonBuf, rSlice);
      }

      const decalFloats = input.decals || null;
      const decalCount = clampRowCount(decalFloats, SHADER_STRIDES.DECAL_FLOATS, input.decalCount, maxDecals);
      if (decalCount > 0) {
        const dSlice = toF32Slice(decalFloats, decalCount * SHADER_STRIDES.DECAL_FLOATS, decalStaging);
        if (!allFiniteF32(dSlice)) throw new Error('Invalid non-finite decal data');
        uploadBuf(decalBuf, dSlice);
      }

      const contactInkFloats = input.contactInks || null;
      const contactInkCount = clampRowCount(contactInkFloats, SHADER_STRIDES.CONTACT_INK_FLOATS, input.contactInkCount, SHADER_STRIDES.MAX_CONTACT_INKS);
      if (contactInkCount > 0) {
        const cSlice = toF32Slice(contactInkFloats, contactInkCount * SHADER_STRIDES.CONTACT_INK_FLOATS, contactInkStaging);
        if (!allFiniteF32(cSlice)) throw new Error('Invalid non-finite contactInk data');
        uploadBuf(contactInkBuf, cSlice);
      }

      const rawDt = input.dt ?? (1 / 60);
      const rawHeat = input.emberHeat ?? 0.35;
      if (!Number.isFinite(rawDt) || !Number.isFinite(rawHeat)) {
        throw new Error('Invalid non-finite ember dt or emberHeat');
      }
      const emberDt = Math.min(Math.max(rawDt, 0.001), 0.05);
      emberTime += emberDt;
      const emberHeat = Math.min(Math.max(rawHeat, 0), 1);
      const surgeBoost = Math.min(Math.max(filmState[5], 0), 1);
      emberUniformData[0] = emberDt;
      emberUniformData[1] = emberTime;
      emberUniformData[2] = emberHeat;
      emberUniformData[3] = surgeBoost;
      emberUniformU32[4] = SHADER_STRIDES.EMBER_COUNT;
      emberUniformU32[5] = 0;
      emberUniformU32[6] = 0;
      emberUniformU32[7] = 0;
      uploadBuf(emberUniformBuf, emberUniformData);

      // Prepare active models list (reuses hoisted visibleModels slots, zero per-frame allocations)
      let visibleCount = 0;
      let activeModelCount = 0;
      for (let i = 0; i < decodedFrame.models.length; i++) {
        const m = decodedFrame.models[i];
        if (!m.visible) continue;
        const meshList = meshes.get(m.idHash);
        if (!meshList || meshList.length === 0) continue;
        activeModelCount++;
        tmpPos[0] = m.pos[0] + m.hitstopX;
        tmpPos[1] = m.pos[1];
        tmpPos[2] = m.pos[2];
        for (let sm = 0; sm < meshList.length; sm++) {
          const mesh = meshList[sm];
          let slot = visibleModels[visibleCount];
          if (!slot) {
            slot = { m: null, mesh: null };
            visibleModels[visibleCount] = slot;
          }
          slot.m = m;
          slot.mesh = mesh;
          visibleCount++;

          if (mesh.kind === 'arenaFloor') {
            const ov = objectUniforms.get(m.idHash);
            modelUniformScratch.fill(0);
            packModelTRS(tmpPos, m.rot, m.scale, modelUniformScratch, 0);
            packModelTRS(tmpZeroPos, m.rot, tmpUnitScale, modelUniformScratch, 16);
            // Matches shimu.scene3d.post.PostPackFloorUniforms:
            // [ringRadius, wetness, crackGlow, hazardPulse, time, furnaceR, furnaceG, furnaceB, hazardR, hazardG, hazardB]
            modelUniformScratch[32] = ov && ov.length >= 1 ? ov[0] : (mesh.mat.extra || 9.0);
            modelUniformScratch[33] = ov && ov.length >= 2 ? ov[1] : (mesh.mat.roughness ?? 0.42);
            modelUniformScratch[34] = ov && ov.length >= 3 ? ov[2] : 0.55;
            modelUniformScratch[35] = ov && ov.length >= 4 ? ov[3] : 0.35;
            modelUniformScratch[36] = ov && ov.length >= 8 ? ov[5] : 1.0;
            modelUniformScratch[37] = ov && ov.length >= 8 ? ov[6] : 0.38;
            modelUniformScratch[38] = ov && ov.length >= 8 ? ov[7] : 0.08;
            modelUniformScratch[39] = ov && ov.length >= 5 ? ov[4] : filmState[11];
            modelUniformScratch[40] = ov && ov.length >= 11 ? ov[8] : 1.0;
            modelUniformScratch[41] = ov && ov.length >= 11 ? ov[9] : 0.28;
            modelUniformScratch[42] = ov && ov.length >= 11 ? ov[10] : 0.06;
            modelUniformScratch[43] = 0;
            modelUniformScratch[44] = mesh.mat.baseColor[0] ?? 0.085;
            modelUniformScratch[45] = mesh.mat.baseColor[1] ?? 0.105;
            modelUniformScratch[46] = mesh.mat.baseColor[2] ?? 0.120;
            modelUniformScratch[48] = 0.048;
            modelUniformScratch[49] = 0.056;
            modelUniformScratch[50] = 0.068;
            modelUniformScratch[52] = mesh.mat.rimColor[0] ?? 0.32;
            modelUniformScratch[53] = mesh.mat.rimColor[1] ?? 0.66;
            modelUniformScratch[54] = mesh.mat.rimColor[2] ?? 1.0;
            uploadBuf(mesh.uBuf, modelUniformScratch);
          } else if (mesh.kind === 'surgeVortex' || mesh.kind === 'surgeRing' || mesh.kind === 'furnaceShaft' || mesh.kind === 'contactShadow') {
            const ov = objectUniforms.get(m.idHash) || (mesh.kind === 'furnaceShaft' ? objectUniforms.get(0x249c8dea) : null);
            surgeScratch.fill(0);
            surgeScratch.set(viewProj, 0);
            packModelTRS(tmpPos, m.rot, m.scale, surgeScratch, 16);
            packModelTRS(tmpZeroPos, m.rot, tmpUnitScale, surgeScratch, 32);
            surgeScratch[48] = cam.pos[0]; surgeScratch[49] = cam.pos[1]; surgeScratch[50] = cam.pos[2]; surgeScratch[51] = 0;
            if (mesh.kind === 'contactShadow') {
              surgeScratch[55] = ov && ov.length >= 1 ? ov[0] : m.opacity; // baseColor.w = opacity
              surgeScratch[59] = m.opacity;
              surgeScratch[60] = ov && ov.length >= 2 ? ov[1] : (mesh.mat.extra || 0.62); // extra.x = softness
            } else if (mesh.kind === 'furnaceShaft' && ov && ov.length === 6) {
              // Matches kd/fight/vfx.kd (0x249c8dea): [archIntensity, shaftIntensity, phase, glowR, glowG, glowB]
              surgeScratch[52] = ov[3];
              surgeScratch[53] = ov[4];
              surgeScratch[54] = ov[5];
              surgeScratch[55] = ov[2]; // phase
              surgeScratch[56] = mesh.mat.coreColor[0];
              surgeScratch[57] = mesh.mat.coreColor[1];
              surgeScratch[58] = mesh.mat.coreColor[2];
              surgeScratch[59] = mesh.mat.extra > 0.2 ? ov[1] : ov[0]; // shaft vs arch intensity
              surgeScratch[60] = mesh.mat.extra; // shaftSeed
            } else {
              if (ov && ov.length < 3) {
                throw new Error(`Invalid ${mesh.kind} uniform length=${ov.length} (need >= 3)`);
              }
              surgeScratch[52] = ov ? ov[0] : mesh.mat.baseColor[0];
              surgeScratch[53] = ov ? ov[1] : mesh.mat.baseColor[1];
              surgeScratch[54] = ov ? ov[2] : mesh.mat.baseColor[2];
              surgeScratch[55] = ov && ov.length > 6 ? ov[6] : (ov && ov.length > 3 ? ov[3] : 0); // phase
              surgeScratch[56] = ov && ov.length > 5 ? ov[3] : mesh.mat.coreColor[0];
              surgeScratch[57] = ov && ov.length > 5 ? ov[4] : mesh.mat.coreColor[1];
              surgeScratch[58] = ov && ov.length > 5 ? ov[5] : mesh.mat.coreColor[2];
              surgeScratch[59] = ov && ov.length > 7 ? ov[7] : (ov && ov.length > 4 ? ov[4] : m.opacity); // intensity
              surgeScratch[60] = ov && ov.length > 8 ? ov[8] : mesh.mat.extra; // ringMode / shaftSeed
            }
            uploadBuf(mesh.uBuf, surgeScratch);
          } else {
            modelUniformScratch.fill(0);
            packModelTRS(tmpPos, m.rot, m.scale, modelUniformScratch, 0);
            packModelTRS(tmpZeroPos, m.rot, tmpUnitScale, modelUniformScratch, 16);
            modelUniformScratch[32] = mesh.mat.baseColor[0];
            modelUniformScratch[33] = mesh.mat.baseColor[1];
            modelUniformScratch[34] = mesh.mat.baseColor[2];
            modelUniformScratch[35] = mesh.mat.baseColor[3] ?? 1;
            modelUniformScratch[36] = mesh.mat.emissive[0];
            modelUniformScratch[37] = mesh.mat.emissive[1];
            modelUniformScratch[38] = mesh.mat.emissive[2];
            modelUniformScratch[39] = m.hitstopX;
            modelUniformScratch[40] = mesh.mat.metallic;
            modelUniformScratch[41] = mesh.mat.roughness;
            modelUniformScratch[42] = m.opacity;
            modelUniformScratch[43] = mesh.mat.rimGain;
            modelUniformScratch[44] = mesh.mat.rimColor[0];
            modelUniformScratch[45] = mesh.mat.rimColor[1];
            modelUniformScratch[46] = mesh.mat.rimColor[2];
            modelUniformScratch[47] = mesh.mat.texFlags;
            const mp = morphState.get(m.idHash);
            modelUniformU32[48] = jointOffsets.get(m.idHash) ?? 0;
            modelUniformU32[49] = mesh.skinned ? 1 : 0;
            modelUniformScratch[50] = mp ? mp.dissolve : 0;
            modelUniformScratch[51] = mp ? mp.pulse : 0;
            uploadBuf(mesh.uBuf, modelUniformScratch);
          }
        }
      }

      // VFX & Post uniforms
      uploadBuf(ribbonFrameBuf, viewProj);

      particleFrameData.set(viewProj, 0);
      particleFrameData[16] = basis.right[0]; particleFrameData[17] = basis.right[1]; particleFrameData[18] = basis.right[2];
      particleFrameData[19] = 0; // alpha pass
      particleFrameData[20] = basis.up[0]; particleFrameData[21] = basis.up[1]; particleFrameData[22] = basis.up[2];
      uploadBuf(particleFrameAlphaBuf, particleFrameData);
      particleFrameData[19] = 1; // additive pass
      uploadBuf(particleFrameAddBuf, particleFrameData);

      decalFrameData.set(viewProj, 0);
      decalFrameData[16] = 2; decalFrameData[17] = 2; decalFrameData[18] = 2.8; decalFrameData[19] = 0;
      uploadBuf(decalFrameBuf, decalFrameData);

      contactInkFrameData.set(viewProj, 0);
      contactInkFrameData[16] = basis.right[0]; contactInkFrameData[17] = basis.right[1]; contactInkFrameData[18] = basis.right[2];
      contactInkFrameData[19] = width;
      contactInkFrameData[20] = basis.up[0]; contactInkFrameData[21] = basis.up[1]; contactInkFrameData[22] = basis.up[2];
      contactInkFrameData[23] = height;
      uploadBuf(contactInkFrameBuf, contactInkFrameData);

      emberRenderFrameData.set(viewProj, 0);
      emberRenderFrameData[16] = basis.right[0]; emberRenderFrameData[17] = basis.right[1]; emberRenderFrameData[18] = basis.right[2]; emberRenderFrameData[19] = 0;
      emberRenderFrameData[20] = basis.up[0]; emberRenderFrameData[21] = basis.up[1]; emberRenderFrameData[22] = basis.up[2]; emberRenderFrameData[23] = 0;
      uploadBuf(emberRenderFrameBuf, emberRenderFrameData);

      const fx = decodedFrame.postfx || defaultFx;
      bloomData[0] = 1 / bloomW; bloomData[1] = 1 / bloomH; bloomData[2] = fx.bloomThresh; bloomData[3] = 0.22;
      uploadBuf(bloomThreshBuf, bloomData);
      bloomData[0] = 1 / bloomW; bloomData[1] = 0; bloomData[2] = 0; bloomData[3] = 0;
      uploadBuf(bloomBlurHBuf, bloomData);
      bloomData[0] = 0; bloomData[1] = 1 / bloomH;
      uploadBuf(bloomBlurVBuf, bloomData);

      postData[0] = fx.bloomStrength;
      postData[1] = fx.exposure;
      postData[2] = fx.contrast;
      postData[3] = fx.saturation;
      postData[4] = fx.vignette;
      postData[5] = filmState[0];
      postData[6] = filmState[3];
      postData[7] = filmState[4];
      postData[8] = filmState[1];
      postData[9] = filmState[2];
      postData[10] = filmState[5];
      postData[11] = filmState[9];
      postData[12] = filmState[6];
      postData[13] = filmState[7];
      postData[14] = filmState[8];
      postData[15] = filmState[10];
      postData[16] = filmState[11];
      postData[17] = width;
      postData[18] = height;
      postData[19] = fx.bloomThresh;
      uploadBuf(postBuf, postData);

      fxaaData[0] = 1 / width;
      fxaaData[1] = 1 / height;
      fxaaData[2] = 0.75;   // subpix
      fxaaData[3] = 0.125;  // edgeThresh
      fxaaData[4] = 0.0625; // edgeMin
      fxaaData[5] = 0.008;  // subtle 8-bit dither finish
      fxaaData[6] = 0;
      fxaaData[7] = 0;
      uploadBuf(fxaaBuf, fxaaData);

      const encoder = device.createCommandEncoder({ label: `shimu-frame-${decodedFrame.tick}` });

      // Pass 0: GPU Compute Embers (4 workgroups × 64 = 256 embers, zero CPU uploads)
      if (pipeEmberCompute && bgEmberCompute && typeof encoder.beginComputePass === 'function') {
        const cPass = encoder.beginComputePass({ label: 'ember-compute' });
        cPass.setPipeline(pipeEmberCompute);
        cPass.setBindGroup(0, bgEmberCompute);
        cPass.dispatchWorkgroups(SHADER_STRIDES.EMBER_COUNT / SHADER_STRIDES.EMBER_WORKGROUP_SIZE);
        cPass.end();
      }

      // Pass 1: Shadow passes (slot 0 + slot 1)
      const runShadowPass = (label, view, bgFrame) => {
        const pass = encoder.beginRenderPass({
          label,
          colorAttachments: [],
          depthStencilAttachment: { view, depthClearValue: 1.0, depthLoadOp: 'clear', depthStoreOp: 'store' },
        });
        for (let i = 0; i < visibleCount; i++) {
          const { mesh } = visibleModels[i];
          if (!mesh.castShadow) continue;
          const sp = mesh.skinned ? (mesh.jointsU8 ? pipeShadowSkinnedU8 : pipeShadowSkinned) : pipeShadowStatic;
          pass.setPipeline(sp);
          pass.setBindGroup(0, bgFrame);
          pass.setBindGroup(1, mesh.shadowBG);
          pass.setVertexBuffer(0, mesh.posBuf);
          if (mesh.skinned && mesh.jointAttrBuf && mesh.weightAttrBuf) {
            pass.setVertexBuffer(1, mesh.jointAttrBuf);
            pass.setVertexBuffer(2, mesh.weightAttrBuf);
          }
          if (mesh.idxBuf) {
            pass.setIndexBuffer(mesh.idxBuf, mesh.idxFormat);
            pass.drawIndexed(mesh.idxCount);
          } else {
            pass.draw(mesh.vertexCount);
          }
          drawCalls++;
        }
        pass.end();
      };
      runShadowPass('shadow-0', shadow0.view, bgShadow0);
      runShadowPass('shadow-1', shadow1.view, bgShadow1);

      // Pass 2: Main HDR pass (opaque PBR + steel + decals + additive VFX + ribbons + particles)
      const mainPass = encoder.beginRenderPass({
        label: 'main-hdr',
        colorAttachments: [{
          view: hdrTarget.view,
          clearValue: { r: 0.02, g: 0.03, b: 0.055, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store',
        }],
        depthStencilAttachment: {
          view: depthTarget.view,
          depthClearValue: 1.0,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        },
      });

      // Opaque meshes
      for (let i = 0; i < visibleCount; i++) {
        const { mesh } = visibleModels[i];
        if (mesh.kind === 'surgeVortex' || mesh.kind === 'surgeRing' || mesh.kind === 'furnaceShaft' || mesh.kind === 'contactShadow') continue;
        if (mesh.kind === 'steel') {
          mainPass.setPipeline(pipeSteel);
          mainPass.setBindGroup(0, bgSteelFrame);
        } else if (mesh.kind === 'arenaFloor') {
          mainPass.setPipeline(pipeArenaFloor);
          mainPass.setBindGroup(0, bgSteelFrame);
        } else if (mesh.skinned) {
          if (mesh.doubleSided) {
            mainPass.setPipeline(mesh.jointsU8 ? pipePbrSkinnedU8Double : pipePbrSkinnedDouble);
          } else {
            mainPass.setPipeline(mesh.jointsU8 ? pipePbrSkinnedU8 : pipePbrSkinned);
          }
          mainPass.setBindGroup(0, bgPbrFrame);
        } else {
          mainPass.setPipeline(mesh.doubleSided ? pipePbrStaticDouble : pipePbrStatic);
          mainPass.setBindGroup(0, bgPbrFrame);
        }
        mainPass.setBindGroup(1, mesh.mainBG);
        drawMeshGeom(mainPass, mesh);
        drawCalls++;
      }

      // Floor decals
      if (decalCount > 0) {
        mainPass.setPipeline(pipeDecal);
        mainPass.setBindGroup(0, bgDecal);
        mainPass.setVertexBuffer(0, decalBuf);
        mainPass.draw(6, decalCount);
        drawCalls++;
      }

      // Grounded contact shadows (alpha blend, after opaque/decals, before additive VFX)
      for (let i = 0; i < visibleCount; i++) {
        const { mesh } = visibleModels[i];
        if (mesh.kind !== 'contactShadow') continue;
        mainPass.setPipeline(pipeContactShadow);
        mainPass.setBindGroup(0, mesh.mainBG);
        drawMeshGeom(mainPass, mesh);
        drawCalls++;
      }

      // Procedural additive Surge/Furnace meshes
      for (let i = 0; i < visibleCount; i++) {
        const { mesh } = visibleModels[i];
        if (mesh.kind !== 'surgeVortex' && mesh.kind !== 'surgeRing' && mesh.kind !== 'furnaceShaft') continue;
        const pipe = mesh.kind === 'surgeVortex' ? pipeSurgeVortex : (mesh.kind === 'surgeRing' ? pipeSurgeRing : pipeFurnaceShaft);
        mainPass.setPipeline(pipe);
        mainPass.setBindGroup(0, mesh.mainBG);
        drawMeshGeom(mainPass, mesh);
        drawCalls++;
      }

      // GPU-resident Foundry compute embers (reads compute storage buffer directly)
      mainPass.setPipeline(pipeEmberRender);
      mainPass.setBindGroup(0, bgEmberRender);
      mainPass.draw(6, SHADER_STRIDES.EMBER_COUNT);
      drawCalls++;

      // Ribbons
      if (ribbonVertCount >= 3) {
        mainPass.setPipeline(pipeRibbon);
        mainPass.setBindGroup(0, bgRibbon);
        mainPass.setVertexBuffer(0, ribbonBuf);
        mainPass.draw(ribbonVertCount);
        drawCalls++;
      }

      // Instanced particle billboards (alpha then additive)
      if (particleCount > 0) {
        mainPass.setVertexBuffer(0, particleBuf);
        mainPass.setPipeline(pipeParticleAlpha);
        mainPass.setBindGroup(0, bgParticleAlpha);
        mainPass.draw(6, particleCount);
        drawCalls++;
        mainPass.setPipeline(pipeParticleAdd);
        mainPass.setBindGroup(0, bgParticleAdd);
        mainPass.draw(6, particleCount);
        drawCalls++;
      }

      // Instanced ContactInk motifs (depthCompare: 'always' so hit/guard/surge motifs pop crisply)
      if (contactInkCount > 0) {
        mainPass.setPipeline(pipeContactInk);
        mainPass.setBindGroup(0, bgContactInk);
        mainPass.setVertexBuffer(0, contactInkBuf);
        mainPass.draw(6, contactInkCount);
        drawCalls++;
      }
      mainPass.end();

      // Pass 3: Bloom (threshold -> H blur -> V blur)
      const bloomPassT = encoder.beginRenderPass({
        label: 'bloom-thresh',
        colorAttachments: [{ view: bloomA.view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      bloomPassT.setPipeline(pipeBloomThresh);
      bloomPassT.setBindGroup(0, bgBloomThresh);
      bloomPassT.draw(3);
      bloomPassT.end();
      drawCalls++;

      const bloomPassH = encoder.beginRenderPass({
        label: 'bloom-h',
        colorAttachments: [{ view: bloomB.view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      bloomPassH.setPipeline(pipeBloomBlur);
      bloomPassH.setBindGroup(0, bgBloomH);
      bloomPassH.draw(3);
      bloomPassH.end();
      drawCalls++;

      const bloomPassV = encoder.beginRenderPass({
        label: 'bloom-v',
        colorAttachments: [{ view: bloomA.view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      bloomPassV.setPipeline(pipeBloomBlur);
      bloomPassV.setBindGroup(0, bgBloomV);
      bloomPassV.draw(3);
      bloomPassV.end();
      drawCalls++;

      // Pass 4: Post-FX composite (+ optional FXAA 3.11 edge smoothing pass)
      const swapTex = context ? context.getCurrentTexture() : null;
      if (swapTex) {
        if (fxaaEnabled) {
          const postPass = encoder.beginRenderPass({
            label: 'post-composite',
            colorAttachments: [{ view: ldrTarget.view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
          });
          postPass.setPipeline(pipePostLdr);
          postPass.setBindGroup(0, bgPost);
          postPass.draw(3);
          postPass.end();
          drawCalls++;

          const fxaaPass = encoder.beginRenderPass({
            label: 'fxaa-post',
            colorAttachments: [{ view: swapTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
          });
          fxaaPass.setPipeline(pipeFxaa);
          fxaaPass.setBindGroup(0, bgFxaa);
          fxaaPass.draw(3);
          fxaaPass.end();
          drawCalls++;
        } else {
          const postPass = encoder.beginRenderPass({
            label: 'post-composite',
            colorAttachments: [{ view: swapTex.createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
          });
          postPass.setPipeline(pipePost);
          postPass.setBindGroup(0, bgPost);
          postPass.draw(3);
          postPass.end();
          drawCalls++;
        }
      }

      device.queue.submit([encoder.finish()]);

      diag.ready = true;
      diag.frameCount += 1;
      diag.tick = decodedFrame.tick;
      diag.drawCalls = drawCalls;
      diag.activeModels = activeModelCount;
      diag.activeLights = lightCount;
      diag.activeParticles = particleCount;
      diag.activeRibbonVerts = ribbonVertCount;
      diag.activeDecals = decalCount;
      diag.activeContactInks = contactInkCount;
      diag.activeMorphs = morphState.size;
      diag.computeEmbers = SHADER_STRIDES.EMBER_COUNT;
      diag.lastError = null;
      publishDiag();
      return diag;
    } catch (err) {
      diag.lastError = err?.message || String(err);
      console.error('[shimu-gpu]', diag.lastError);
      publishDiag();
      throw err;
    }
  }

  function destroy() {
    disposed = true;
    if (typeof device.removeEventListener === 'function') {
      device.removeEventListener('uncapturederror', onUncapturedError);
    }
    for (const buf of dynamicBuffers) buf?.destroy?.();
    dynamicBuffers.clear();
    hdrTarget?.tex?.destroy?.();
    depthTarget?.tex?.destroy?.();
    bloomA?.tex?.destroy?.();
    bloomB?.tex?.destroy?.();
    ldrTarget?.tex?.destroy?.();
    shadow0?.tex?.destroy?.();
    shadow1?.tex?.destroy?.();
    for (const tex of ownedTextures) tex?.destroy?.();
    ownedTextures.clear();
    fallbackTextures.clear();
    meshes.clear();
    textures.clear();
    objectUniforms.clear();
    jointOffsets.clear();
    morphState.clear();
    visibleModels.length = 0;
    diag.ready = false;
    publishDiag();
  }

  diag.ready = true;
  publishDiag();

  return {
    device,
    format,
    resize,
    setFxaa,
    registerMesh,
    unregisterMesh,
    uploadTexture,
    uploadKtx2,
    setIBL,
    uploadDecalAtlas,
    render,
    getDiagnostics: () => ({ ...diag }),
    destroy,
    dispose: destroy,
  };
}
