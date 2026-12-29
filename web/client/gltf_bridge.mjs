// Standardized browser bridge for Shimu's scene3d/gltf 128-byte LE PrimDesc ABI.
// Grows WebAssembly linear memory once upfront so typed views stay attached.

export const PRIM_DESC_BYTES = 128;
export const MAX_JOINTS = 128;
export const JOINT_PALETTE_BYTES = MAX_JOINTS * 16 * 4; // 8192 B (128 mat4 f32)

export const PRIM_FLAG_SKINNED = 1;
export const PRIM_FLAG_U32_INDICES = 2;
export const PRIM_FLAG_U8_JOINTS = 4;
export const PRIM_FLAG_DOUBLE_SIDED = 8;
export const PRIM_FLAG_EMBEDDED_BASE_TEX = 16;
export const PRIM_FLAG_EMBEDDED_MR_TEX = 32;
export const PRIM_FLAG_EMBEDDED_NORMAL_TEX = 64;
export const PRIM_FLAG_EMBEDDED_EMISSIVE_TEX = 128;
export const PRIM_FLAG_U8_INDICES = 256;

function alignUp(n, align = 16) {
  const rem = n % align;
  return rem === 0 ? n : n + (align - rem);
}

/**
 * Decode a single 128-byte little-endian PrimDesc record from a byte buffer.
 * @param {Uint8Array} bytes
 * @param {number} [offset=0]
 */
export function decodePrimDesc(bytes, offset = 0) {
  if (!(bytes instanceof Uint8Array) || !Number.isSafeInteger(offset) || offset < 0 || bytes.byteLength - offset < PRIM_DESC_BYTES) {
    throw new RangeError(`PrimDesc requires ${PRIM_DESC_BYTES} bytes at offset ${offset}`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset + offset, PRIM_DESC_BYTES);
  const flags = dv.getUint32(8, true);
  return {
    vertCount: dv.getUint32(0, true),
    indexCount: dv.getUint32(4, true),
    flags,
    // Offsets follow scene3d/gltf/pack.kd. The last eight bytes carry
    // optional strides and normalized integer component widths.
    posPtr: dv.getUint32(12, true),
    normPtr: dv.getUint32(16, true),
    uvPtr: dv.getUint32(20, true),
    jointsPtr: dv.getUint32(24, true),
    weightsPtr: dv.getUint32(28, true),
    idxPtr: dv.getUint32(32, true),
    baseColor: [36, 40, 44, 48].map(off => dv.getFloat32(off, true)),
    metallic: dv.getFloat32(52, true),
    roughness: dv.getFloat32(56, true),
    emissive: [60, 64, 68].map(off => dv.getFloat32(off, true)),
    baseTexPtr: dv.getUint32(72, true),
    baseTexLen: dv.getUint32(76, true),
    mrTexPtr: dv.getUint32(80, true),
    mrTexLen: dv.getUint32(84, true),
    normTexPtr: dv.getUint32(88, true),
    normTexLen: dv.getUint32(92, true),
    emissiveTexPtr: dv.getUint32(96, true),
    emissiveTexLen: dv.getUint32(100, true),
    slotHash: dv.getUint32(104, true),
    matKind: dv.getUint32(108, true),
    tangentPtr: dv.getUint32(112, true),
    normalScale: dv.getFloat32(116, true) || 1,
    strides: Array.from(bytes.subarray(offset + 120, offset + 126)),
    uvWidth: dv.getUint8(126),
    weightWidth: dv.getUint8(127),
    u8Indices: (flags & PRIM_FLAG_U8_INDICES) !== 0,
    skinned: (flags & PRIM_FLAG_SKINNED) !== 0,
    u32Indices: (flags & PRIM_FLAG_U32_INDICES) !== 0,
    u8Joints: (flags & PRIM_FLAG_U8_JOINTS) !== 0,
    doubleSided: (flags & PRIM_FLAG_DOUBLE_SIDED) !== 0,
  };
}

/**
 * Create a standardized GLB bridge over Shimu's scene3d/gltf WASM exports.
 * Allocates all slot, descriptor, palette, and GLB scratch slabs with at most
 * one upfront memory.grow call.
 */
export function createGltfBridge(wasmExports, renderer, options = {}) {
  if (!wasmExports || !wasmExports.memory) {
    throw new TypeError('createGltfBridge requires wasmExports with linear memory');
  }
  const native = typeof wasmExports.LoadAndPackPrimDescs === 'function';
  if (!native && typeof wasmExports.gltf_load_and_pack !== 'function') {
    throw new TypeError('missing glTF packer export');
  }
  const slotCount = Math.max(1, options.slotCount ?? 8);
  const maxPrims = Math.max(1, options.maxPrims ?? 32);
  const maxGlbBytes = Math.max(65536, options.maxGlbBytes ?? 4 * 1024 * 1024);
  const required = typeof wasmExports.gltf_asset_size === 'function'
    ? Number(wasmExports.gltf_asset_size()) : 1048576;
  const assetBytes = alignUp(options.assetBytes ?? required, 16);
  if (![slotCount, maxPrims, maxGlbBytes, required, assetBytes].every(n => Number.isSafeInteger(n) && n > 0)
      || assetBytes < required) throw new RangeError('invalid glTF arena dimensions');
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const createBitmapFn = options.createImageBitmapFn ?? globalThis.createImageBitmap;
  const BlobCtor = options.BlobCtor ?? globalThis.Blob;

  const memory = wasmExports.memory;
  const base = alignUp(memory.buffer.byteLength, 16);
  const assetsPtr = base;
  const descPtr = alignUp(assetsPtr + slotCount * assetBytes, 16);
  const descBytes = maxPrims * PRIM_DESC_BYTES;
  const palettesPtr = alignUp(descPtr + descBytes, 16);
  const palettesBytes = slotCount * JOINT_PALETTE_BYTES;
  const scratchPtr = alignUp(palettesPtr + palettesBytes, 16);
  // Animated meshes retain offsets into their original GLB.
  const slotBytes = alignUp(maxGlbBytes, 16);
  const totalEnd = scratchPtr + slotCount * slotBytes;
  if (totalEnd > 0xffffffff) throw new RangeError('glTF arena exceeds wasm32 memory');
  const extraBytes = totalEnd - memory.buffer.byteLength;
  const grownPages = extraBytes > 0 ? Math.ceil(extraBytes / 65536) : 0;
  if (grownPages > 0) {
    memory.grow(grownPages);
  }

  const slots = new Map();
  let loadQueue = Promise.resolve();
  let loadId = 0;
  const textureCache = new Map();
  let disposed = false;

  async function decodeEmbeddedTexture(ptr, len, mime = 'image/png') {
    if (!ptr || !len || typeof createBitmapFn !== 'function' || typeof BlobCtor !== 'function') {
      return null;
    }
    const key = `emb:${loadId}:${ptr}:${len}:${mime}`;
    if (textureCache.has(key)) {
      return textureCache.get(key);
    }
    const slice = new Uint8Array(memory.buffer, ptr, len).slice();
    const blob = new BlobCtor([slice], { type: mime });
    const bmp = await createBitmapFn(blob);
    if (disposed) {
      bmp.close?.();
      throw new Error('gltf bridge has been disposed');
    }
    if (typeof renderer?.uploadTexture === 'function') {
      try {
        const texture = await renderer.uploadTexture(key, bmp);
        textureCache.set(key, texture);
        return texture;
      } finally {
        bmp.close?.();
      }
    }
    textureCache.set(key, bmp);
    return bmp;
  }

  function extractPrimGeometry(desc) {
    const buf = memory.buffer;
    function attribute(ptr, width, lanes, stride, integer = false) {
      if (!ptr || !desc.vertCount) return null;
      const Type = width === 1 ? Uint8Array : width === 2 ? Uint16Array : Float32Array;
      const size = Type.BYTES_PER_ELEMENT;
      const step = stride || size * lanes;
      if (step < size * lanes || step % size || ptr + (desc.vertCount - 1) * step + lanes * size > buf.byteLength) {
        throw new RangeError('invalid glTF vertex range');
      }
      const src = new Type(buf, ptr, ((desc.vertCount - 1) * step) / size + lanes);
      if (step === size * lanes && (integer || !width)) return src.slice();
      const out = integer ? new Type(desc.vertCount * lanes) : new Float32Array(desc.vertCount * lanes);
      const scale = integer || !width ? 1 : (width === 1 ? 255 : 65535);
      for (let v = 0; v < desc.vertCount; v++) {
        for (let c = 0; c < lanes; c++) out[v * lanes + c] = src[v * step / size + c] / scale;
      }
      return out;
    }
    const stride = desc.strides;
    const positions = attribute(desc.posPtr, 0, 3, stride[0]);
    const normals = attribute(desc.normPtr, 0, 3, stride[1]);
    const uvs = attribute(desc.uvPtr, desc.uvWidth, 2, stride[2]);
    const tangents = attribute(desc.tangentPtr, 0, 4, stride[5]);
    const joints = attribute(desc.jointsPtr, desc.u8Joints ? 1 : 2, 4, stride[3], true);
    const weights = attribute(desc.weightsPtr, desc.weightWidth, 4, stride[4]);
    const Index = desc.u32Indices ? Uint32Array : desc.u8Indices ? Uint8Array : Uint16Array;
    const src = desc.idxPtr && desc.indexCount ? new Index(buf, desc.idxPtr, desc.indexCount) : null;
    const indices = desc.u8Indices && src ? Uint16Array.from(src) : src?.slice() ?? null;
    return { positions, normals, uvs, tangents, indices, joints, weights };
  }

  // Descriptors and GLB bytes share one scratch region. Finish copying a
  // load, including asynchronous image decoding, before reusing that region.
  function load(...args) {
    const result = loadQueue.then(() => loadOne(...args));
    loadQueue = result.catch(() => {});
    return result;
  }

  async function loadOne(slot, id, url, loadOpts = {}) {
    loadId++;
    if (disposed) throw new Error('gltf bridge has been disposed');
    if (!Number.isInteger(slot) || slot < 0 || slot >= slotCount) throw new RangeError(`slot ${slot} out of range [0, ${slotCount})`);
    if (typeof fetchFn !== 'function') throw new Error('fetch is unavailable');

    const res = await fetchFn(url, loadOpts.signal ? { signal: loadOpts.signal } : undefined);
    if (!res.ok) throw new Error(`failed to load GLB ${url}: HTTP ${res.status}`);
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxGlbBytes) {
      throw new RangeError(`GLB ${url} (${ab.byteLength} B) exceeds scratch capacity (${maxGlbBytes} B)`);
    }
    if (disposed) throw new Error('gltf bridge has been disposed');
    const glbPtr = scratchPtr + slot * slotBytes;
    const glbBytes = new Uint8Array(ab);
    new Uint8Array(memory.buffer, glbPtr, glbBytes.byteLength).set(glbBytes);

    const assetPtr = assetsPtr + slot * assetBytes;
    const primCount = Number(native
      ? wasmExports.LoadAndPackPrimDescs(
          glbPtr, glbBytes.byteLength, glbPtr, id >>> 0, assetPtr, descPtr, descBytes)
      : wasmExports.gltf_load_and_pack(
          glbPtr, glbBytes.byteLength, assetPtr, id >>> 0, descPtr, descBytes));
    if (!Number.isInteger(primCount) || primCount > maxPrims) {
      throw new RangeError('invalid glTF descriptor count');
    }
    if (primCount < 0) {
      throw new Error(`gltf_load_and_pack failed for ${url} (err=${primCount})`);
    }

    const prims = [];
    const castShadow = loadOpts.castShadow ?? true;
    const rimColor = loadOpts.rimColor ?? null;
    const rimGain = loadOpts.rimGain ?? 0;

    for (let i = 0; i < primCount; i++) {
      const desc = decodePrimDesc(new Uint8Array(memory.buffer), descPtr + i * PRIM_DESC_BYTES);
      const geom = extractPrimGeometry(desc);
      const baseTexture = (desc.flags & PRIM_FLAG_EMBEDDED_BASE_TEX) !== 0
        ? await decodeEmbeddedTexture(desc.baseTexPtr, desc.baseTexLen)
        : null;
      const mrTexture = (desc.flags & PRIM_FLAG_EMBEDDED_MR_TEX) !== 0
        ? await decodeEmbeddedTexture(desc.mrTexPtr, desc.mrTexLen)
        : null;
      const normalTexture = (desc.flags & PRIM_FLAG_EMBEDDED_NORMAL_TEX) !== 0
        ? await decodeEmbeddedTexture(desc.normTexPtr, desc.normTexLen)
        : null;

      const emissiveTexture = (desc.flags & PRIM_FLAG_EMBEDDED_EMISSIVE_TEX) !== 0
        ? await decodeEmbeddedTexture(desc.emissiveTexPtr, desc.emissiveTexLen)
        : null;
      const meshRecord = {
        vertexCount: desc.vertCount,
        indexCount: desc.indexCount,
        id: desc.slotHash || (id >>> 0),
        primIndex: i,
        ...geom,
        material: {
          kind: desc.matKind,
          baseColor: desc.baseColor,
          metallic: desc.metallic,
          roughness: desc.roughness,
          emissive: desc.emissive,
          normalScale: desc.normalScale,
          doubleSided: desc.doubleSided,
          rimColor,
          rimGain,
          baseTex: baseTexture,
          mrTex: mrTexture,
          normalTex: normalTexture,
          emissiveTex: emissiveTexture,
        },
        castShadow,
        skinned: desc.skinned,
      };
      prims.push(meshRecord);
    }
    if (disposed) throw new Error('gltf bridge has been disposed');
    if (prims.length && typeof renderer?.registerMesh === 'function') {
      renderer.registerMesh(prims[0].id, prims.length === 1 ? prims[0] : { submeshes: prims });
    }

    const entry = { slot, id: id >>> 0, url, assetPtr, primCount, prims };
    slots.set(slot, entry);
    return entry;
  }

  function evalSkin(slot, clipA, timeA, loopA, clipB = 0, timeB = 0, loopB = 0, blend = 0) {
    if (disposed) return 0;
    const entry = slots.get(slot);
    if (!entry || typeof wasmExports.gltf_eval_skin !== 'function') return 0;
    const palPtr = palettesPtr + slot * JOINT_PALETTE_BYTES;
    return Number(wasmExports.gltf_eval_skin(
      entry.assetPtr,
      clipA >>> 0,
      timeA,
      loopA ? 1 : 0,
      clipB >>> 0,
      timeB,
      loopB ? 1 : 0,
      blend,
      palPtr,
      JOINT_PALETTE_BYTES,
    ));
  }

  function getPalette(idx) {
    if (idx < 0 || idx >= slotCount) {
      throw new RangeError(`palette index ${idx} out of range [0, ${slotCount})`);
    }
    const palPtr = palettesPtr + idx * JOINT_PALETTE_BYTES;
    return new Float32Array(memory.buffer, palPtr, MAX_JOINTS * 16);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const bmp of textureCache.values()) {
      bmp?.close?.();
    }
    textureCache.clear();
    slots.clear();
  }

  return {
    layout: {
      base,
      assetsPtr,
      descPtr,
      palettesPtr,
      scratchPtr,
      totalBytes: totalEnd - base,
      grownPages,
      slotCount,
      assetBytes,
    },
    load,
    evalSkin,
    getPalette,
    dispose,
  };
}
