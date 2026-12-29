// Preserve the synchronous ES class and its two calling conventions.
// The generated Kuda module owns the entire KST1 wire format.
import * as stage from './stage.mjs';

export const {
  STAGE_MAGIC, STAGE_VERSION, STAGE_HEADER_SIZE, COMMAND_HEADER_SIZE,
  KIND_CAMERA, KIND_MODEL, KIND_LIGHT, KIND_UNIFORMS, KIND_RIBBON, KIND_BURST,
  KIND_DECAL, KIND_POSTFX, KIND_MORPH, KIND_ATMOSPHERE, CAMERA_SIZE, MODEL_SIZE,
  LIGHT_SIZE, UNIFORMS_BASE, RIBBON_BASE, BURST_SIZE, DECAL_SIZE, POSTFX_SIZE,
  MORPH_BASE, MORPH_MAX_WEIGHTS, ATMOSPHERE_SIZE
} = stage.layout();

function toBytesView(src) {
  if (src instanceof Uint8Array) return src;
  if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  if (src instanceof ArrayBuffer) return new Uint8Array(src);
  throw new TypeError('Expected Uint8Array, TypedArray, or ArrayBuffer');
}

function dataView(buf, capacity) {
  const bytes = toBytesView(buf);
  return new DataView(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, capacity ?? bytes.byteLength));
}

function key(item) {
  return item.idHash ?? item.id_hash ?? item.id;
}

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

  begin(tick = 0) { return stage.begin(this, tick >>> 0); }
  camera(item) { return stage.camera(this, item); }
  model(item) { return stage.model(this, item); }
  light(item) { return stage.light(this, item); }
  burst(item) { return stage.burst(this, item); }
  decal(item) { return stage.decal(this, item); }
  postfx(item) { return stage.postfx(this, item); }
  atmosphere(item) { return stage.atmosphere(this, item); }

  uniforms(target, id, values) {
    if (this._failed) return false;
    if (target !== null && typeof target === 'object') {
      return stage.uniforms(this, target.targetKind ?? target.target_kind ?? 0, key(target), target.values);
    }
    return stage.uniforms(this, target, id, values);
  }

  ribbon(id, width, rgba, pts) {
    if (this._failed) return false;
    if (id !== null && typeof id === 'object') {
      return stage.ribbon(this, key(id), id.width, id.rgba, id.pts);
    }
    return stage.ribbon(this, id, width, rgba, pts);
  }

  morph(id, dissolve, weights) {
    if (this._failed) return false;
    if (id !== null && typeof id === 'object') {
      return stage.morph(this, key(id), id.dissolve ?? 0, id.weights);
    }
    return stage.morph(this, id, dissolve ?? 0, weights);
  }

  finish() { return stage.finish(this); }
}

export function appendModelKST1(buf, frameLen, modelDesc, capacity) {
  if (capacity !== undefined && (!Number.isSafeInteger(capacity) || capacity < 0)) return 0;
  return stage.appendModel(dataView(buf, capacity), frameLen, modelDesc);
}

export function patchPostFxKST1(buf, frameLen, overrides) {
  if (!overrides || typeof overrides !== 'object') return false;
  return stage.patchPostFx(dataView(buf), frameLen, overrides);
}

export function patchAtmosphereKST1(buf, frameLen, overrides) {
  if (!overrides || typeof overrides !== 'object') return false;
  return stage.patchAtmosphere(dataView(buf), frameLen, overrides);
}
