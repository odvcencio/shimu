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
  if (!(bytes instanceof Uint8Array) || offset < 0 || bytes.byteLength - offset < PRIM_DESC_BYTES) {
    throw new RangeError(`PrimDesc requires ${PRIM_DESC_BYTES} bytes at offset ${offset}`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset + offset, PRIM_DESC_BYTES);
  const flags = dv.getUint32(8, true);
  return {
    vertCount: dv.getUint32(0, true),
    indexCount: dv.getUint32(4, true),
    flags,
    slotHash: dv.getUint32(12, true),
    posPtr: dv.getUint32(16, true),
    normPtr: dv.getUint32(20, true),
    uvPtr: dv.getUint32(24, true),
    idxPtr: dv.getUint32(28, true),
    jointsPtr: dv.getUint32(32, true),
    weightsPtr: dv.getUint32(36, true),
    tangentPtr: dv.getUint32(40, true),
    matKind: dv.getUint32(44, true),
    baseColor: [
      dv.getFloat32(48, true),
      dv.getFloat32(52, true),
      dv.getFloat32(56, true),
      dv.getFloat32(60, true),
    ],
    metallic: dv.getFloat32(64, true),
    roughness: dv.getFloat32(68, true),
    emissive: [
      dv.getFloat32(72, true),
      dv.getFloat32(76, true),
      dv.getFloat32(80, true),
    ],
    normalScale: dv.getFloat32(84, true),
    baseTexPtr: dv.getUint32(88, true),
    baseTexLen: dv.getUint32(92, true),
    mrTexPtr: dv.getUint32(96, true),
    mrTexLen: dv.getUint32(100, true),
    normTexPtr: dv.getUint32(104, true),
    normTexLen: dv.getUint32(108, true),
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
  const slotCount = Math.max(1, options.slotCount ?? 8);
  const maxPrims = Math.max(1, options.maxPrims ?? 32);
  const maxGlbBytes = Math.max(65536, options.maxGlbBytes ?? 4 * 1024 * 1024);
  const assetBytes = alignUp(
    Math.max(16, options.assetBytes ?? (typeof wasmExports.gltf_asset_size === 'function' ? Number(wasmExports.gltf_asset_size()) : 827896)),
    16,
  );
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
  const totalEnd = alignUp(scratchPtr + maxGlbBytes, 16);
  const extraBytes = totalEnd - memory.buffer.byteLength;
  const grownPages = extraBytes > 0 ? Math.ceil(extraBytes / 65536) : 0;
  if (grownPages > 0) {
    memory.grow(grownPages);
  }

  const slots = new Map();
  const textureCache = new Map();
  let disposed = false;

  async function decodeEmbeddedTexture(ptr, len, mime = 'image/png') {
    if (!ptr || !len || typeof createBitmapFn !== 'function' || typeof BlobCtor !== 'function') {
      return null;
    }
    const key = `emb:${ptr}:${len}:${mime}`;
    if (textureCache.has(key)) {
      return textureCache.get(key);
    }
    const slice = new Uint8Array(memory.buffer, ptr, len).slice();
    const blob = new BlobCtor([slice], { type: mime });
    const bmp = await createBitmapFn(blob);
    textureCache.set(key, bmp);
    return bmp;
  }

  function extractPrimGeometry(desc) {
    const buf = memory.buffer;
    const positions = desc.posPtr && desc.vertCount > 0
      ? new Float32Array(buf, desc.posPtr, desc.vertCount * 3).slice()
      : new Float32Array(0);
    const normals = desc.normPtr && desc.vertCount > 0
      ? new Float32Array(buf, desc.normPtr, desc.vertCount * 3).slice()
      : null;
    const uvs = desc.uvPtr && desc.vertCount > 0
      ? new Float32Array(buf, desc.uvPtr, desc.vertCount * 2).slice()
      : null;
    const tangents = desc.tangentPtr && desc.vertCount > 0
      ? new Float32Array(buf, desc.tangentPtr, desc.vertCount * 4).slice()
      : null;
    const indices = desc.idxPtr && desc.indexCount > 0
      ? (desc.u32Indices
          ? new Uint32Array(buf, desc.idxPtr, desc.indexCount).slice()
          : new Uint16Array(buf, desc.idxPtr, desc.indexCount).slice())
      : new Uint32Array(0);
    const joints = desc.skinned && desc.jointsPtr && desc.vertCount > 0
      ? (desc.u8Joints
          ? new Uint8Array(buf, desc.jointsPtr, desc.vertCount * 4).slice()
          : new Uint16Array(buf, desc.jointsPtr, desc.vertCount * 4).slice())
      : null;
    const weights = desc.skinned && desc.weightsPtr && desc.vertCount > 0
      ? new Float32Array(buf, desc.weightsPtr, desc.vertCount * 4).slice()
      : null;
    return { positions, normals, uvs, tangents, indices, joints, weights };
  }

  async function load(slot, id, url, loadOpts = {}) {
    if (disposed) throw new Error('gltf bridge has been disposed');
    if (slot < 0 || slot >= slotCount) throw new RangeError(`slot ${slot} out of range [0, ${slotCount})`);
    if (typeof fetchFn !== 'function') throw new Error('fetch is unavailable');

    const res = await fetchFn(url, loadOpts.signal ? { signal: loadOpts.signal } : undefined);
    if (!res.ok) throw new Error(`failed to load GLB ${url}: HTTP ${res.status}`);
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxGlbBytes) {
      throw new RangeError(`GLB ${url} (${ab.byteLength} B) exceeds scratch capacity (${maxGlbBytes} B)`);
    }
    const glbBytes = new Uint8Array(ab);
    new Uint8Array(memory.buffer, scratchPtr, glbBytes.byteLength).set(glbBytes);

    const assetPtr = assetsPtr + slot * assetBytes;
    const primCount = typeof wasmExports.gltf_load_and_pack === 'function'
      ? Number(wasmExports.gltf_load_and_pack(
          scratchPtr,
          glbBytes.byteLength,
          assetPtr,
          id >>> 0,
          descPtr,
          descBytes,
        ))
      : 0;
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

      const meshRecord = {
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
          baseTexture,
          mrTexture,
          normalTexture,
        },
        castShadow,
        skinned: desc.skinned,
      };
      if (renderer && typeof renderer.registerMesh === 'function') {
        renderer.registerMesh(meshRecord.id, meshRecord);
      }
      prims.push(meshRecord);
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
