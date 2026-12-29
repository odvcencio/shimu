// Shared WebAssembly bootstrap and single-grow linear-memory allocator
// for Shimu browser clients.

export const WASM_PAGE_BYTES = 65536;

const _utf8 = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

const TYPED_ARRAY_SPECS = Object.freeze({
  u8: { Ctor: Uint8Array, elemBytes: 1 },
  u16: { Ctor: Uint16Array, elemBytes: 2 },
  u32: { Ctor: Uint32Array, elemBytes: 4 },
  i32: { Ctor: Int32Array, elemBytes: 4 },
  f32: { Ctor: Float32Array, elemBytes: 4 },
  f64: { Ctor: Float64Array, elemBytes: 8 },
});

// Canonical FNV-1a-32 byte hash matching scene3d/stage.HashName and web/kdb.hashId.
export function hashName(input) {
  if (typeof input === 'number') return input >>> 0;
  const bytes = input instanceof Uint8Array
    ? input
    : (_utf8
      ? _utf8.encode(String(input))
      : Uint8Array.from(String(input), (ch) => ch.charCodeAt(0) & 0xff));
  let h = 2166136261 >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function isPow2(n) {
  return Number.isSafeInteger(n) && n > 0 && n <= 1048576 && (n & (n - 1)) === 0;
}

function alignUp(offset, align) {
  return Math.ceil(offset / align) * align;
}

// Loads a single WebAssembly module from a URL/Request, bytes, ArrayBuffer,
// or precompiled WebAssembly.Module. Uses instantiateStreaming with an
// ArrayBuffer fallback when the server omits application/wasm.
export async function loadWasmModule(source, imports = {}, signal) {
  if (source instanceof WebAssembly.Module) {
    const inst = await WebAssembly.instantiate(source, imports);
    return inst.exports;
  }
  if (source instanceof Uint8Array || source instanceof ArrayBuffer) {
    const res = await WebAssembly.instantiate(source, imports);
    return (res.instance || res).exports;
  }
  if (ArrayBuffer.isView(source)) {
    const slice = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    const res = await WebAssembly.instantiate(slice, imports);
    return (res.instance || res).exports;
  }
  const resp = await fetch(source instanceof Request ? source : String(source), { signal });
  if (!resp.ok) throw new Error(`wasm fetch failed: ${resp.status}`);
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      const res = await WebAssembly.instantiateStreaming(resp.clone(), imports);
      return res.instance.exports;
    } catch (err) {
      // Never run a start function twice after it has trapped.
      if (!(err instanceof TypeError) || signal?.aborted) throw err;
      // Fall back to ArrayBuffer when response MIME or runtime forbids streaming compile.
    }
  }
  const buf = await resp.arrayBuffer();
  const res = await WebAssembly.instantiate(buf, imports);
  return res.instance.exports;
}

// Loads multiple WebAssembly modules in parallel from a manifest object:
//   { key: sourceOrDescriptor, ... }
// where each descriptor is either a direct loadWasmModule source or
// { source, imports?, asInstance? }.
export async function loadWasmModules(manifest, signal) {
  if (!manifest || typeof manifest !== 'object') {
    throw new TypeError('loadWasmModules requires a manifest object');
  }
  const entries = Object.entries(manifest);
  const results = await Promise.all(entries.map(async ([name, entry]) => {
    const isDesc = entry !== null
      && typeof entry === 'object'
      && !(entry instanceof Uint8Array)
      && !(entry instanceof ArrayBuffer)
      && !(ArrayBuffer.isView(entry))
      && !(entry instanceof WebAssembly.Module)
      && !(typeof Request !== 'undefined' && entry instanceof Request)
      && !(typeof URL !== 'undefined' && entry instanceof URL)
      && Object.prototype.hasOwnProperty.call(entry, 'source');

    const source = isDesc ? entry.source : entry;
    const imports = isDesc && entry.imports ? entry.imports : {};
    const exports = await loadWasmModule(source, imports, signal);
    return [name, exports];
  }));
  const out = {};
  for (let i = 0; i < results.length; i++) {
    out[results[i][0]] = results[i][1];
  }
  return out;
}

// Allocates named, aligned slices inside a WebAssembly.Memory, growing the
// memory at most ONCE upfront so returned typed array views never detach.
//
// Each spec entry is either:
//   { bytes: number, align?: number }
//   { type: 'u8'|'u16'|'u32'|'i32'|'f32'|'f64', count: number, align?: number }
export function createWasmArena(memory, spec) {
  if (!(memory instanceof WebAssembly.Memory)) {
    throw new TypeError('createWasmArena requires a WebAssembly.Memory');
  }
  if (!spec || typeof spec !== 'object') {
    throw new TypeError('createWasmArena requires a spec object');
  }

  const entries = Object.entries(spec);
  const layout = [];

  for (let i = 0; i < entries.length; i++) {
    const [name, desc] = entries[i];
    if (!desc || typeof desc !== 'object') {
      throw new TypeError(`Invalid memory slot descriptor for "${name}"`);
    }
    let Ctor;
    let byteLength;
    let count;
    let align;

    if (Object.prototype.hasOwnProperty.call(desc, 'type')) {
      const info = Object.hasOwn(TYPED_ARRAY_SPECS, desc.type) && TYPED_ARRAY_SPECS[desc.type];
      if (!info) {
        throw new RangeError(`Unsupported typed slot "${desc.type}" for "${name}"`);
      }
      if (!Number.isInteger(desc.count) || desc.count < 0) {
        throw new RangeError(`Invalid element count for "${name}"`);
      }
      align = desc.align === undefined ? info.elemBytes : desc.align;
      if (!isPow2(align) || align < info.elemBytes) {
        throw new RangeError(`Invalid alignment ${align} for "${name}" (type ${desc.type})`);
      }
      Ctor = info.Ctor;
      count = desc.count;
      byteLength = count * info.elemBytes;
    } else if (Object.prototype.hasOwnProperty.call(desc, 'bytes')) {
      if (!Number.isInteger(desc.bytes) || desc.bytes < 0) {
        throw new RangeError(`Invalid byte length for "${name}"`);
      }
      align = desc.align === undefined ? 16 : desc.align;
      if (!isPow2(align)) {
        throw new RangeError(`Invalid alignment ${align} for "${name}"`);
      }
      Ctor = Uint8Array;
      count = desc.bytes;
      byteLength = desc.bytes;
    } else {
      throw new TypeError(`Slot "${name}" must specify either "bytes" or "type"+"count"`);
    }

    // Match scene3d/clientabi.ComputeArenaLayout, including tail padding.
    if (!Number.isSafeInteger(byteLength)) throw new RangeError('invalid region size');
    align = Math.max(16, align);
    layout.push({ name, Ctor, count, byteLength, align, ptr: 0 });
  }

  const currentBytes = memory.buffer.byteLength;
  const base = alignUp(currentBytes, 16);
  let cursor = base;

  for (let i = 0; i < layout.length; i++) {
    const slot = layout[i];
    cursor = alignUp(cursor, slot.align);
    slot.ptr = cursor;
    cursor += alignUp(slot.byteLength, slot.align);
    if (cursor > 0xffffffff) throw new RangeError('arena exceeds wasm32 memory');
  }

  const totalBytes = cursor - base;
  let pages = 0;
  if (cursor > currentBytes) {
    pages = Math.ceil((cursor - currentBytes) / WASM_PAGE_BYTES);
    memory.grow(pages);
  }

  const buf = memory.buffer;
  const ptrs = Object.create(null);
  const sizes = Object.create(null);
  const views = Object.create(null);
  for (let i = 0; i < layout.length; i++) {
    const slot = layout[i];
    ptrs[slot.name] = slot.ptr;
    sizes[slot.name] = slot.byteLength;
    views[slot.name] = new slot.Ctor(buf, slot.ptr, slot.count);
  }

  const dataView = (name) => {
    if (!Object.prototype.hasOwnProperty.call(ptrs, name)) {
      throw new RangeError(`Unknown memory slot "${name}"`);
    }
    return new DataView(memory.buffer, ptrs[name], sizes[name]);
  };

  return {
    base,
    totalBytes,
    pages,
    ptrs,
    sizes,
    views,
    dataView,
  };
}
