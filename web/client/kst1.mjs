// Zero-allocation KST1 binary frame writer and in-place patch helpers
// matching scene3d/stage/stage.kd byte-for-byte (little-endian).

import { hashName } from './wasm_arena.mjs';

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
export const KIND_ATMOSPHERE = 10;

export const CAMERA_SIZE = 36;
export const MODEL_SIZE = 84;
export const LIGHT_SIZE = 56;
export const UNIFORMS_BASE = 8;
export const RIBBON_BASE = 28;
export const BURST_SIZE = 88;
export const DECAL_SIZE = 28;
export const POSTFX_SIZE = 24;
export const MORPH_BASE = 12;
export const MORPH_MAX_WEIGHTS = 8;
export const ATMOSPHERE_SIZE = 40;

const MAX_PAYLOAD_BYTES = 65535;
const MAX_OP_COUNT = 0xffff;

function toBytesView(src) {
  if (src instanceof Uint8Array) return src;
  if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  if (src instanceof ArrayBuffer) return new Uint8Array(src);
  throw new TypeError('Expected Uint8Array, TypedArray, or ArrayBuffer');
}

function toIdHash(key) {
  if (key === undefined || key === null) return 0;
  if (typeof key === 'number') return key >>> 0;
  if (typeof key === 'string' && /^\d+$/.test(key)) return Number(key) >>> 0;
  return hashName(key);
}

function toBoolU32(val) {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val === 0 || val === 1) return val;
  return -1;
}

function isFiniteF32(v) {
  return Number.isFinite(v) && Number.isFinite(Math.fround(v));
}

function validVec(v, n) {
  if (!v || v.length < n) return false;
  for (let i = 0; i < n; i++) {
    if (!isFiniteF32(v[i])) return false;
  }
  return true;
}

function writeVecF32(dv, off, v, n) {
  for (let i = 0; i < n; i++) dv.setFloat32(off + i * 4, v[i], true);
}

const FIXED_SIZES = [null, CAMERA_SIZE, MODEL_SIZE, LIGHT_SIZE, null, null, BURST_SIZE,
  DECAL_SIZE, POSTFX_SIZE, null, ATMOSPHERE_SIZE];

function validateHeader(dv, frameLen, capacity) {
  if (!Number.isSafeInteger(frameLen) || capacity < STAGE_HEADER_SIZE || frameLen < STAGE_HEADER_SIZE || frameLen > capacity) {
    return -1;
  }
  if (dv.getUint32(0, true) !== STAGE_MAGIC) return -1;
  if (dv.getUint16(4, true) !== STAGE_VERSION) return -1;
  if (dv.getUint16(6, true) !== 0 || dv.getUint16(14, true) !== 0) return -1;
  const opCount = dv.getUint16(12, true);
  // Validate the whole command stream before a caller writes any byte.
  let off = STAGE_HEADER_SIZE;
  for (let i = 0; i < opCount; i++) {
    if (off + COMMAND_HEADER_SIZE > frameLen || dv.getUint8(off + 1) !== 0) return -1;
    const kind = dv.getUint8(off);
    const len = dv.getUint16(off + 2, true);
    off += COMMAND_HEADER_SIZE;
    if (off + len > frameLen || (len & 3)) return -1;
    if (kind === KIND_UNIFORMS) {
      if (len <= UNIFORMS_BASE) return -1;
    } else if (kind === KIND_RIBBON) {
      if (len < RIBBON_BASE || len !== RIBBON_BASE + 12 * dv.getUint32(off + 24, true)) return -1;
    } else if (kind === KIND_MORPH) {
      if (len < MORPH_BASE || len > MORPH_BASE + MORPH_MAX_WEIGHTS * 4 ||
          len !== MORPH_BASE + 4 * dv.getUint32(off + 8, true)) return -1;
    } else if (FIXED_SIZES[kind] !== len) {
      return -1;
    }
    off += len;
  }
  return off === frameLen ? opCount : -1;
}

function validateCamera(c) {
  if (!c) return false;
  const pos = c.pos;
  const target = c.target;
  const fov = c.fov;
  const near = c.near;
  const far = c.far;
  if (!validVec(pos, 3) || !validVec(target, 3)) return false;
  if (!isFiniteF32(fov) || !isFiniteF32(near) || !isFiniteF32(far)) return false;
  if (fov < 1 || fov >= 179 || near < 1e-4 || far <= near) return false;
  const dx = target[0] - pos[0];
  const dy = target[1] - pos[1];
  const dz = target[2] - pos[2];
  return Math.hypot(dx, dy, dz) > 1e-6;
}

function writeCameraPayload(dv, p, c) {
  writeVecF32(dv, p, c.pos, 3);
  writeVecF32(dv, p + 12, c.target, 3);
  dv.setFloat32(p + 24, c.fov, true);
  dv.setFloat32(p + 28, c.near, true);
  dv.setFloat32(p + 32, c.far, true);
}

function writeModelChecked(dv, off, m) {
  if (!m) return false;
  const visible = toBoolU32(m.visible === undefined ? 1 : m.visible);
  const loopA = toBoolU32(m.loopA ?? m.loop_a ?? 0);
  const loopB = toBoolU32(m.loopB ?? m.loop_b ?? 0);
  if (visible < 0 || loopA < 0 || loopB < 0) return false;

  const px = m.pos ? m.pos[0] : 0;
  const py = m.pos ? m.pos[1] : 0;
  const pz = m.pos ? m.pos[2] : 0;
  const rx = m.rot ? m.rot[0] : 0;
  const ry = m.rot ? m.rot[1] : 0;
  const rz = m.rot ? m.rot[2] : 0;
  const sx = m.scale ? m.scale[0] : 1;
  const sy = m.scale ? m.scale[1] : 1;
  const sz = m.scale ? m.scale[2] : 1;
  const opacity = m.opacity === undefined ? 1 : m.opacity;
  const clipA = (m.clipA ?? m.clip_a ?? 0) >>> 0;
  const timeA = m.timeA ?? m.time_a ?? 0;
  const clipB = (m.clipB ?? m.clip_b ?? 0) >>> 0;
  const timeB = m.timeB ?? m.time_b ?? 0;
  const blend = m.blend ?? 0;
  const hitstopX = m.hitstopX ?? m.hitstop_x ?? 0;

  if (
    !isFiniteF32(px) || !isFiniteF32(py) || !isFiniteF32(pz) ||
    !isFiniteF32(rx) || !isFiniteF32(ry) || !isFiniteF32(rz) ||
    !isFiniteF32(sx) || !isFiniteF32(sy) || !isFiniteF32(sz) ||
    !isFiniteF32(opacity) || !isFiniteF32(timeA) ||
    !isFiniteF32(timeB) || !isFiniteF32(blend) || !isFiniteF32(hitstopX)
  ) {
    return false;
  }

  const idHash = toIdHash(m.idHash ?? m.id_hash ?? m.id ?? 0);
  dv.setUint8(off, KIND_MODEL);
  dv.setUint8(off + 1, 0);
  dv.setUint16(off + 2, MODEL_SIZE, true);

  const p = off + COMMAND_HEADER_SIZE;
  dv.setUint32(p, idHash, true);
  dv.setUint32(p + 4, visible, true);
  dv.setFloat32(p + 8, px, true);
  dv.setFloat32(p + 12, py, true);
  dv.setFloat32(p + 16, pz, true);
  dv.setFloat32(p + 20, rx, true);
  dv.setFloat32(p + 24, ry, true);
  dv.setFloat32(p + 28, rz, true);
  dv.setFloat32(p + 32, sx, true);
  dv.setFloat32(p + 36, sy, true);
  dv.setFloat32(p + 40, sz, true);
  dv.setFloat32(p + 44, opacity, true);
  dv.setUint32(p + 48, clipA, true);
  dv.setFloat32(p + 52, timeA, true);
  dv.setUint32(p + 56, loopA, true);
  dv.setUint32(p + 60, clipB, true);
  dv.setFloat32(p + 64, timeB, true);
  dv.setUint32(p + 68, loopB, true);
  dv.setFloat32(p + 72, blend, true);
  dv.setFloat32(p + 76, hitstopX, true);
  dv.setUint32(p + 80, 0, true);
  return true;
}

// Zero-allocation encoder writing KST1 v1 frames into a caller-owned buffer.
export class KST1Writer {
  constructor(buffer, capacity) {
    this._u8 = null;
    this._dv = null;
    this._cap = 0;
    this._pos = 0;
    this._tick = 0;
    this._opCount = 0;
    this._failed = true;
    if (buffer !== undefined && buffer !== null) {
      this.reset(buffer, capacity);
    }
  }

  reset(buffer, capacity) {
    const u8 = toBytesView(buffer);
    if (capacity !== undefined && (!Number.isSafeInteger(capacity) || capacity < 0)) throw new RangeError('invalid KST1 capacity');
    const cap = capacity === undefined ? u8.byteLength : Math.min(u8.byteLength, capacity);
    this._u8 = u8;
    this._dv = new DataView(u8.buffer, u8.byteOffset, cap);
    this._cap = cap;
    this._pos = 0;
    this._tick = 0;
    this._opCount = 0;
    this._failed = true;
    return this;
  }

  get failed() { return this._failed; }
  get opCount() { return this._opCount; }
  get byteLength() { return this._pos; }
  get capacity() { return this._cap; }
  get tick() { return this._tick; }

  subarray() {
    return this._u8.subarray(0, this._pos);
  }

  begin(tick = 0) {
    this._tick = tick >>> 0;
    this._opCount = 0;
    if (!this._dv || this._cap < STAGE_HEADER_SIZE) {
      this._pos = 0;
      this._failed = true;
      return false;
    }
    this._dv.setUint32(0, STAGE_MAGIC, true);
    this._dv.setUint16(4, STAGE_VERSION, true);
    this._dv.setUint16(6, 0, true);
    this._dv.setUint32(8, this._tick, true);
    this._dv.setUint16(12, 0, true);
    this._dv.setUint16(14, 0, true);
    this._pos = STAGE_HEADER_SIZE;
    this._failed = false;
    return true;
  }

  _reserve(kind, payloadSize) {
    if (
      this._failed ||
      this._opCount >= MAX_OP_COUNT ||
      payloadSize < 0 ||
      payloadSize > MAX_PAYLOAD_BYTES ||
      (payloadSize & 3) !== 0
    ) {
      this._failed = true;
      return -1;
    }
    const total = COMMAND_HEADER_SIZE + payloadSize;
    if (this._pos < STAGE_HEADER_SIZE || this._cap - this._pos < total) {
      this._failed = true;
      return -1;
    }
    const off = this._pos;
    this._dv.setUint8(off, kind);
    this._dv.setUint8(off + 1, 0);
    this._dv.setUint16(off + 2, payloadSize, true);
    this._pos = off + total;
    this._opCount += 1;
    return off + COMMAND_HEADER_SIZE;
  }

  camera(c) {
    if (this._failed || !validateCamera(c)) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_CAMERA, CAMERA_SIZE);
    if (p < 0) return false;
    writeCameraPayload(this._dv, p, c);
    return true;
  }

  model(m) {
    if (this._failed || this._opCount >= MAX_OP_COUNT || this._cap - this._pos < COMMAND_HEADER_SIZE + MODEL_SIZE) {
      this._failed = true;
      return false;
    }
    if (!writeModelChecked(this._dv, this._pos, m)) {
      this._failed = true;
      return false;
    }
    this._pos += COMMAND_HEADER_SIZE + MODEL_SIZE;
    this._opCount += 1;
    return true;
  }

  light(l) {
    if (this._failed || !l) {
      this._failed = true;
      return false;
    }
    const kind = l.kind ?? 0;
    const pos = l.pos;
    const dir = l.dir;
    const rgb = l.rgb;
    const intensity = l.intensity ?? 0;
    const range = l.range ?? 0;
    const cone = l.cone ?? 0;
    if (
      !Number.isInteger(kind) || kind < 0 || kind > 2 ||
      !validVec(pos, 3) || !validVec(dir, 3) || !validVec(rgb, 3) ||
      !isFiniteF32(intensity) || !isFiniteF32(range) || !isFiniteF32(cone)
    ) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_LIGHT, LIGHT_SIZE);
    if (p < 0) return false;
    const dv = this._dv;
    dv.setUint32(p, toIdHash(l.idHash ?? l.id_hash ?? l.id ?? 0), true);
    dv.setUint32(p + 4, kind, true);
    writeVecF32(dv, p + 8, pos, 3);
    writeVecF32(dv, p + 20, dir, 3);
    writeVecF32(dv, p + 32, rgb, 3);
    dv.setFloat32(p + 44, intensity, true);
    dv.setFloat32(p + 48, range, true);
    dv.setFloat32(p + 52, cone, true);
    return true;
  }

  uniforms(targetKindOrObj, idHash, values) {
    if (this._failed) return false;
    let targetKind;
    let hash;
    let vals;
    if (targetKindOrObj !== null && typeof targetKindOrObj === 'object') {
      targetKind = targetKindOrObj.targetKind ?? targetKindOrObj.target_kind ?? 0;
      hash = toIdHash(targetKindOrObj.idHash ?? targetKindOrObj.id_hash ?? targetKindOrObj.id ?? 0);
      vals = targetKindOrObj.values;
    } else {
      targetKind = targetKindOrObj;
      hash = toIdHash(idHash);
      vals = values;
    }
    if (
      !Number.isInteger(targetKind) || targetKind < 0 || targetKind > 1 ||
      !vals || vals.length === 0
    ) {
      this._failed = true;
      return false;
    }
    const payloadSize = UNIFORMS_BASE + vals.length * 4;
    if (payloadSize > MAX_PAYLOAD_BYTES || !validVec(vals, vals.length)) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_UNIFORMS, payloadSize);
    if (p < 0) return false;
    this._dv.setUint32(p, targetKind, true);
    this._dv.setUint32(p + 4, hash, true);
    writeVecF32(this._dv, p + 8, vals, vals.length);
    return true;
  }

  ribbon(idHashOrObj, width, rgba, pts) {
    if (this._failed) return false;
    let hash;
    let w;
    let col;
    let points;
    if (idHashOrObj !== null && typeof idHashOrObj === 'object') {
      hash = toIdHash(idHashOrObj.idHash ?? idHashOrObj.id_hash ?? idHashOrObj.id ?? 0);
      w = idHashOrObj.width;
      col = idHashOrObj.rgba;
      points = idHashOrObj.pts;
    } else {
      hash = toIdHash(idHashOrObj);
      w = width;
      col = rgba;
      points = pts;
    }
    if (!points || points.length % 3 !== 0 || !isFiniteF32(w) || !validVec(col, 4)) {
      this._failed = true;
      return false;
    }
    const payloadSize = RIBBON_BASE + points.length * 4;
    if (payloadSize > MAX_PAYLOAD_BYTES || !validVec(points, points.length)) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_RIBBON, payloadSize);
    if (p < 0) return false;
    this._dv.setUint32(p, hash, true);
    this._dv.setFloat32(p + 4, w, true);
    writeVecF32(this._dv, p + 8, col, 4);
    this._dv.setUint32(p + 24, (points.length / 3) >>> 0, true);
    writeVecF32(this._dv, p + 28, points, points.length);
    return true;
  }

  burst(b) {
    if (this._failed || !b) {
      this._failed = true;
      return false;
    }
    const kind = b.kind ?? 0;
    const count = (b.count ?? 0) >>> 0;
    const additive = toBoolU32(b.additive ?? 0);
    const pos = b.pos;
    const wind = b.wind;
    const col0 = b.col0;
    const col1 = b.col1;
    const radius = b.radius ?? 0;
    const life = b.life ?? 0;
    const scatter = b.scatter ?? 0;
    const gravity = b.gravity ?? 0;
    const orbit = b.orbit ?? 0;
    const size0 = b.size0 ?? 0;
    const size1 = b.size1 ?? 0;
    if (
      !Number.isInteger(kind) || kind < 0 || kind > 3 || additive < 0 ||
      !validVec(pos, 3) || !validVec(wind, 3) || !validVec(col0, 3) || !validVec(col1, 3) ||
      !isFiniteF32(radius) || !isFiniteF32(life) || !isFiniteF32(scatter) ||
      !isFiniteF32(gravity) || !isFiniteF32(orbit) || !isFiniteF32(size0) || !isFiniteF32(size1)
    ) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_BURST, BURST_SIZE);
    if (p < 0) return false;
    const dv = this._dv;
    dv.setUint32(p, kind, true);
    dv.setUint32(p + 4, count, true);
    dv.setUint32(p + 8, additive, true);
    writeVecF32(dv, p + 12, pos, 3);
    dv.setFloat32(p + 24, radius, true);
    dv.setFloat32(p + 28, life, true);
    dv.setFloat32(p + 32, scatter, true);
    writeVecF32(dv, p + 36, wind, 3);
    dv.setFloat32(p + 48, gravity, true);
    dv.setFloat32(p + 52, orbit, true);
    dv.setFloat32(p + 56, size0, true);
    dv.setFloat32(p + 60, size1, true);
    writeVecF32(dv, p + 64, col0, 3);
    writeVecF32(dv, p + 76, col1, 3);
    return true;
  }

  decal(d) {
    if (this._failed || !d) {
      this._failed = true;
      return false;
    }
    const frame = (d.frame ?? 0) >>> 0;
    const x = d.x ?? 0;
    const y = d.y ?? 0;
    const z = d.z ?? 0;
    const size = d.size ?? 0;
    const rot = d.rot ?? 0;
    const opacity = d.opacity ?? 0;
    if (
      !isFiniteF32(x) || !isFiniteF32(y) || !isFiniteF32(z) ||
      !isFiniteF32(size) || !isFiniteF32(rot) || !isFiniteF32(opacity)
    ) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_DECAL, DECAL_SIZE);
    if (p < 0) return false;
    const dv = this._dv;
    dv.setUint32(p, frame, true);
    dv.setFloat32(p + 4, x, true);
    dv.setFloat32(p + 8, y, true);
    dv.setFloat32(p + 12, z, true);
    dv.setFloat32(p + 16, size, true);
    dv.setFloat32(p + 20, rot, true);
    dv.setFloat32(p + 24, opacity, true);
    return true;
  }

  postfx(fx) {
    if (this._failed || !fx) {
      this._failed = true;
      return false;
    }
    const bloomThresh = fx.bloomThresh ?? fx.bloom_thresh ?? 0;
    const bloomStrength = fx.bloomStrength ?? fx.bloom_strength ?? 0;
    const exposure = fx.exposure ?? 1;
    const contrast = fx.contrast ?? 1;
    const saturation = fx.saturation ?? 1;
    const vignette = fx.vignette ?? 0;
    if (
      !isFiniteF32(bloomThresh) || !isFiniteF32(bloomStrength) ||
      !isFiniteF32(exposure) || !isFiniteF32(contrast) ||
      !isFiniteF32(saturation) || !isFiniteF32(vignette)
    ) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_POSTFX, POSTFX_SIZE);
    if (p < 0) return false;
    const dv = this._dv;
    dv.setFloat32(p, bloomThresh, true);
    dv.setFloat32(p + 4, bloomStrength, true);
    dv.setFloat32(p + 8, exposure, true);
    dv.setFloat32(p + 12, contrast, true);
    dv.setFloat32(p + 16, saturation, true);
    dv.setFloat32(p + 20, vignette, true);
    return true;
  }

  morph(idHashOrObj, dissolve, weights) {
    if (this._failed) return false;
    let hash;
    let dis;
    let w;
    if (idHashOrObj !== null && typeof idHashOrObj === 'object') {
      hash = toIdHash(idHashOrObj.idHash ?? idHashOrObj.id_hash ?? idHashOrObj.id ?? 0);
      dis = idHashOrObj.dissolve ?? 0;
      w = idHashOrObj.weights;
    } else {
      hash = toIdHash(idHashOrObj);
      dis = dissolve ?? 0;
      w = weights;
    }
    if (!w || w.length > MORPH_MAX_WEIGHTS || !isFiniteF32(dis) || !validVec(w, w.length)) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_MORPH, MORPH_BASE + w.length * 4);
    if (p < 0) return false;
    this._dv.setUint32(p, hash, true);
    this._dv.setFloat32(p + 4, dis, true);
    this._dv.setUint32(p + 8, w.length >>> 0, true);
    writeVecF32(this._dv, p + 12, w, w.length);
    return true;
  }

  atmosphere(atm) {
    if (this._failed || !atm) {
      this._failed = true;
      return false;
    }
    const ambientRgb = atm.ambientRgb ?? atm.ambient_rgb;
    const envIntensity = atm.envIntensity ?? atm.env_intensity ?? 0;
    const fogRgb = atm.fogRgb ?? atm.fog_rgb;
    const fogDensity = atm.fogDensity ?? atm.fog_density ?? 0;
    const fogHeightFalloff = atm.fogHeightFalloff ?? atm.fog_height_falloff ?? 0;
    const fogStart = atm.fogStart ?? atm.fog_start ?? 0;
    if (
      !validVec(ambientRgb, 3) || !validVec(fogRgb, 3) ||
      !isFiniteF32(envIntensity) || envIntensity < 0 ||
      !isFiniteF32(fogDensity) || fogDensity < 0 ||
      !isFiniteF32(fogHeightFalloff) || fogHeightFalloff < 0 ||
      !isFiniteF32(fogStart) || fogStart < 0
    ) {
      this._failed = true;
      return false;
    }
    const p = this._reserve(KIND_ATMOSPHERE, ATMOSPHERE_SIZE);
    if (p < 0) return false;
    const dv = this._dv;
    writeVecF32(dv, p, ambientRgb, 3);
    dv.setFloat32(p + 12, envIntensity, true);
    writeVecF32(dv, p + 16, fogRgb, 3);
    dv.setFloat32(p + 28, fogDensity, true);
    dv.setFloat32(p + 32, fogHeightFalloff, true);
    dv.setFloat32(p + 36, fogStart, true);
    return true;
  }

  finish() {
    if (this._failed || !this._dv || this._pos < STAGE_HEADER_SIZE || this._pos > this._cap) {
      return 0;
    }
    this._dv.setUint32(8, this._tick, true);
    this._dv.setUint16(12, this._opCount, true);
    return this._pos;
  }
}

// Appends one KIND_MODEL command to an existing valid KST1 frame in-place.
// Returns the new frame byteLength on success, or 0 on error without mutating buf.
export function appendModelKST1(buf, frameLen, modelDesc, capacity) {
  const u8 = toBytesView(buf);
  if (capacity !== undefined && (!Number.isSafeInteger(capacity) || capacity < 0)) return 0;
  const cap = capacity === undefined ? u8.byteLength : Math.min(u8.byteLength, capacity);
  const dv = new DataView(u8.buffer, u8.byteOffset, cap);
  const opCount = validateHeader(dv, frameLen, cap);
  if (opCount < 0 || opCount >= MAX_OP_COUNT) return 0;
  const cmdBytes = COMMAND_HEADER_SIZE + MODEL_SIZE;
  if (cap - frameLen < cmdBytes) return 0;
  if (!writeModelChecked(dv, frameLen, modelDesc)) return 0;
  dv.setUint16(12, opCount + 1, true);
  return frameLen + cmdBytes;
}

// Patches existing KIND_POSTFX command(s) inside a KST1 frame in-place.
// Returns true if at least one command was patched, false on invalid frame/overrides.
export function patchPostFxKST1(buf, frameLen, overrides) {
  if (!overrides || typeof overrides !== 'object') return false;
  const bloomThresh = overrides.bloomThresh ?? overrides.bloom_thresh;
  const bloomStrength = overrides.bloomStrength ?? overrides.bloom_strength;
  const exposure = overrides.exposure;
  const contrast = overrides.contrast;
  const saturation = overrides.saturation;
  const vignette = overrides.vignette;
  if (
    (bloomThresh !== undefined && !isFiniteF32(bloomThresh)) ||
    (bloomStrength !== undefined && !isFiniteF32(bloomStrength)) ||
    (exposure !== undefined && !isFiniteF32(exposure)) ||
    (contrast !== undefined && !isFiniteF32(contrast)) ||
    (saturation !== undefined && !isFiniteF32(saturation)) ||
    (vignette !== undefined && !isFiniteF32(vignette))
  ) {
    return false;
  }

  const u8 = toBytesView(buf);
  if (!Number.isSafeInteger(frameLen) || frameLen < STAGE_HEADER_SIZE || frameLen > u8.byteLength) return false;
  const dv = new DataView(u8.buffer, u8.byteOffset, frameLen);
  const opCount = validateHeader(dv, frameLen, frameLen);
  if (opCount < 0) return false;

  let off = STAGE_HEADER_SIZE;
  let patched = false;
  for (let i = 0; i < opCount; i++) {
    if (frameLen - off < COMMAND_HEADER_SIZE) return false;
    const kind = dv.getUint8(off);
    const len = dv.getUint16(off + 2, true);
    const p = off + COMMAND_HEADER_SIZE;
    if (frameLen - p < len || (len & 3) !== 0) return false;
    if (kind === KIND_POSTFX) {
      if (len !== POSTFX_SIZE) return false;
      if (bloomThresh !== undefined) dv.setFloat32(p, bloomThresh, true);
      if (bloomStrength !== undefined) dv.setFloat32(p + 4, bloomStrength, true);
      if (exposure !== undefined) dv.setFloat32(p + 8, exposure, true);
      if (contrast !== undefined) dv.setFloat32(p + 12, contrast, true);
      if (saturation !== undefined) dv.setFloat32(p + 16, saturation, true);
      if (vignette !== undefined) dv.setFloat32(p + 20, vignette, true);
      patched = true;
    }
    off = p + len;
  }
  return patched && off === frameLen;
}

// Patches existing KIND_ATMOSPHERE command(s) inside a KST1 frame in-place.
// Returns true if at least one command was patched, false on invalid frame/overrides.
export function patchAtmosphereKST1(buf, frameLen, overrides) {
  if (!overrides || typeof overrides !== 'object') return false;
  const ambientRgb = overrides.ambientRgb ?? overrides.ambient_rgb;
  const envIntensity = overrides.envIntensity ?? overrides.env_intensity;
  const fogRgb = overrides.fogRgb ?? overrides.fog_rgb;
  const fogDensity = overrides.fogDensity ?? overrides.fog_density;
  const fogHeightFalloff = overrides.fogHeightFalloff ?? overrides.fog_height_falloff;
  const fogStart = overrides.fogStart ?? overrides.fog_start;
  if (
    (ambientRgb !== undefined && !validVec(ambientRgb, 3)) ||
    (fogRgb !== undefined && !validVec(fogRgb, 3)) ||
    (envIntensity !== undefined && (!isFiniteF32(envIntensity) || envIntensity < 0)) ||
    (fogDensity !== undefined && (!isFiniteF32(fogDensity) || fogDensity < 0)) ||
    (fogHeightFalloff !== undefined && (!isFiniteF32(fogHeightFalloff) || fogHeightFalloff < 0)) ||
    (fogStart !== undefined && (!isFiniteF32(fogStart) || fogStart < 0))
  ) {
    return false;
  }

  const u8 = toBytesView(buf);
  if (!Number.isSafeInteger(frameLen) || frameLen < STAGE_HEADER_SIZE || frameLen > u8.byteLength) return false;
  const dv = new DataView(u8.buffer, u8.byteOffset, frameLen);
  const opCount = validateHeader(dv, frameLen, frameLen);
  if (opCount < 0) return false;

  let off = STAGE_HEADER_SIZE;
  let patched = false;
  for (let i = 0; i < opCount; i++) {
    if (frameLen - off < COMMAND_HEADER_SIZE) return false;
    const kind = dv.getUint8(off);
    const len = dv.getUint16(off + 2, true);
    const p = off + COMMAND_HEADER_SIZE;
    if (frameLen - p < len || (len & 3) !== 0) return false;
    if (kind === KIND_ATMOSPHERE) {
      if (len !== ATMOSPHERE_SIZE) return false;
      if (ambientRgb !== undefined) writeVecF32(dv, p, ambientRgb, 3);
      if (envIntensity !== undefined) dv.setFloat32(p + 12, envIntensity, true);
      if (fogRgb !== undefined) writeVecF32(dv, p + 16, fogRgb, 3);
      if (fogDensity !== undefined) dv.setFloat32(p + 28, fogDensity, true);
      if (fogHeightFalloff !== undefined) dv.setFloat32(p + 32, fogHeightFalloff, true);
      if (fogStart !== undefined) dv.setFloat32(p + 36, fogStart, true);
      patched = true;
    }
    off = p + len;
  }
  return patched && off === frameLen;
}
