// WebGPU bridge for Selena-in-Kuda shader plans, BVH storage buffers, and
// physical fiber / participating-media uniform packing. Always builds explicit
// GPUPipelineLayouts (zero `layout: 'auto'`).

export const BVH_NODE_FLOATS = 8;      // 2 x vec4<f32> = 32 B
export const BVH_NODE_BYTES = 32;
export const BVH_TRI_FLOATS = 12;      // 3 x vec4<f32> = 48 B
export const BVH_TRI_BYTES = 48;
export const FIBER_UNIFORM_FLOATS = 8; // 2 x vec4<f32> = 32 B
export const VOLUME_UNIFORM_FLOATS = 12; // 3 x vec4<f32> = 48 B

const USAGE_STORAGE = globalThis.GPUBufferUsage?.STORAGE ?? 0x80;
const USAGE_COPY_DST = globalThis.GPUBufferUsage?.COPY_DST ?? 0x08;
const USAGE_UNIFORM = globalThis.GPUBufferUsage?.UNIFORM ?? 0x40;
const VIS_VERTEX = globalThis.GPUShaderStage?.VERTEX ?? 0x1;
const VIS_FRAGMENT = globalThis.GPUShaderStage?.FRAGMENT ?? 0x2;
const VIS_COMPUTE = globalThis.GPUShaderStage?.COMPUTE ?? 0x4;

function asF32(input, label) {
  if (input instanceof Float32Array) return input;
  if (ArrayBuffer.isView(input)) {
    if (input.byteLength % 4) throw new RangeError(`${label} must contain whole floats`);
    return new Float32Array(input.buffer, input.byteOffset, input.byteLength / 4);
  }
  if (input instanceof ArrayBuffer) return new Float32Array(input);
  if (Array.isArray(input)) return Float32Array.from(input);
  throw new TypeError(`${label} must be a Float32Array, ArrayBuffer, or numeric array`);
}

function assertFinite(v, label) {
  if (typeof v !== 'number' || !Number.isFinite(Math.fround(v))) {
    throw new RangeError(`${label} must be finite (got ${v})`);
  }
  return v;
}

function clampFinite(v, lo, hi, label) {
  const n = assertFinite(v, label);
  return Math.max(lo, Math.min(hi, n));
}

function parseVisibility(vis, kind) {
  if (typeof vis === 'number') return vis;
  if (typeof vis === 'string') {
    const s = vis.toLowerCase();
    let mask = 0;
    if (s.includes('vert')) mask |= VIS_VERTEX;
    if (s.includes('frag')) mask |= VIS_FRAGMENT;
    if (s.includes('comp')) mask |= VIS_COMPUTE;
    if (mask) return mask;
  }
  return kind === 'compute' ? VIS_COMPUTE : (VIS_VERTEX | VIS_FRAGMENT);
}

function normalizeBindingEntry(b, kind) {
  const binding = b.binding;
  if (!Number.isInteger(binding) || binding < 0) {
    throw new RangeError(`Invalid binding index: ${binding}`);
  }
  const entry = { binding, visibility: parseVisibility(b.visibility, kind) };
  const t = String(b.type || b.kind || b.buffer?.type ||
    (b.texture ? 'texture' : b.sampler ? 'sampler' : b.storageTexture ? 'storage-texture' : 'uniform')).toLowerCase();
  if (t === 'uniform' || b.buffer?.type === 'uniform') {
    entry.buffer = {
      type: 'uniform',
      ...(b.buffer?.minBindingSize !== undefined ? { minBindingSize: b.buffer.minBindingSize } : {}),
    };
  } else if (t === 'storage' || t === 'read-only-storage' || b.buffer?.type) {
    entry.buffer = {
      type: b.readOnly || t === 'read-only-storage' ? 'read-only-storage' : (b.buffer?.type || 'storage'),
      ...(b.buffer?.minBindingSize !== undefined ? { minBindingSize: b.buffer.minBindingSize } : {}),
    };
  } else if (t === 'sampler' || b.sampler) {
    entry.sampler = { type: b.sampler?.type || 'filtering' };
  } else if (t === 'texture-depth' || t === 'texture-depth-array') {
    entry.texture = { sampleType: 'depth', viewDimension: t === 'texture-depth' ? '2d' : '2d-array' };
  } else if (t === 'texture-cube' || t === 'texture-unfilterable') {
    entry.texture = t === 'texture-cube' ? { viewDimension: 'cube' } : { sampleType: 'unfilterable-float' };
  } else if (t === 'texture' || b.texture) {
    entry.texture = {
      sampleType: b.texture?.sampleType || 'float',
      viewDimension: b.texture?.viewDimension || '2d',
    };
  } else if (t === 'storage-texture' || b.storageTexture) {
    entry.storageTexture = {
      access: b.storageTexture?.access || 'write-only',
      format: b.storageTexture?.format || 'rgba8unorm',
      viewDimension: b.storageTexture?.viewDimension || '2d',
    };
  } else {
    throw new RangeError(`Unsupported Selena binding type: ${t}`);
  }
  return entry;
}

/**
 * Validates and allocates Selena BVH GPU storage buffers matching SELENA_BVH.md:
 *   nodes:     2 x vec4<f32> (32 B) per node
 *   triangles: 3 x vec4<f32> (48 B) per triangle
 */
export function createSelenaBVHBuffers(device, nodesInput, trianglesInput, label = 'selena-bvh') {
  if (!device || typeof device.createBuffer !== 'function') {
    throw new TypeError('Valid WebGPU device with createBuffer is required');
  }
  const validate = (nodesRaw, trisRaw) => {
    const nodes = asF32(nodesRaw, 'nodesF32');
    const tris = asF32(trisRaw, 'trianglesF32');
    if (nodes.length === 0 || nodes.length % BVH_NODE_FLOATS !== 0) {
      throw new RangeError(`nodesF32 length (${nodes.length}) must be a positive multiple of ${BVH_NODE_FLOATS}`);
    }
    if (tris.length === 0 || tris.length % BVH_TRI_FLOATS !== 0) {
      throw new RangeError(`trianglesF32 length (${tris.length}) must be a positive multiple of ${BVH_TRI_FLOATS}`);
    }
    for (let i = 0; i < nodes.length; i++) assertFinite(nodes[i], `nodesF32[${i}]`);
    for (let i = 0; i < tris.length; i++) assertFinite(tris[i], `trianglesF32[${i}]`);
    return { nodes, tris };
  };

  let { nodes, tris } = validate(nodesInput, trianglesInput);
  let nodeCapacity = nodes.byteLength;
  let triCapacity = tris.byteLength;

  let nodeBuffer = device.createBuffer({
    label: `${label}-nodes`,
    size: nodeCapacity,
    usage: USAGE_STORAGE | USAGE_COPY_DST,
  });
  let triangleBuffer = device.createBuffer({
    label: `${label}-triangles`,
    size: triCapacity,
    usage: USAGE_STORAGE | USAGE_COPY_DST,
  });
  device.queue.writeBuffer(nodeBuffer, 0, nodes);
  device.queue.writeBuffer(triangleBuffer, 0, tris);

  let nodeCount = nodes.length / BVH_NODE_FLOATS;
  let triangleCount = tris.length / BVH_TRI_FLOATS;
  let destroyed = false;

  return {
    get nodeBuffer() { return nodeBuffer; },
    get triangleBuffer() { return triangleBuffer; },
    get nodeCount() { return nodeCount; },
    get triangleCount() { return triangleCount; },
    refit(nextNodesRaw, nextTrisRaw) {
      if (destroyed) throw new Error('BVH buffers already destroyed');
      const next = validate(nextNodesRaw, nextTrisRaw);
      // Selena traverses arrayLength(&nodes), so spare capacity exposes stale leaves.
      if (next.nodes.byteLength !== nodeCapacity) {
        nodeBuffer.destroy?.();
        nodeCapacity = next.nodes.byteLength;
        nodeBuffer = device.createBuffer({
          label: `${label}-nodes`,
          size: nodeCapacity,
          usage: USAGE_STORAGE | USAGE_COPY_DST,
        });
      }
      if (next.tris.byteLength !== triCapacity) {
        triangleBuffer.destroy?.();
        triCapacity = next.tris.byteLength;
        triangleBuffer = device.createBuffer({
          label: `${label}-triangles`,
          size: triCapacity,
          usage: USAGE_STORAGE | USAGE_COPY_DST,
        });
      }
      device.queue.writeBuffer(nodeBuffer, 0, next.nodes);
      device.queue.writeBuffer(triangleBuffer, 0, next.tris);
      nodeCount = next.nodes.length / BVH_NODE_FLOATS;
      triangleCount = next.tris.length / BVH_TRI_FLOATS;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      nodeBuffer.destroy?.();
      triangleBuffer.destroy?.();
    },
  };
}

/**
 * Packs Chiang hair/fur fiber parameters matching SELENA_FIBERS.md into 8 floats (32 B):
 *   [sigmaA.r, sigmaA.g, sigmaA.b, h, ior, betaM, betaN, alpha]
 */
export function packSelenaFiberUniforms(preset = {}, out = new Float32Array(FIBER_UNIFORM_FLOATS)) {
  if (!(out instanceof Float32Array) || out.length < FIBER_UNIFORM_FLOATS) {
    throw new RangeError(`out must be Float32Array of at least ${FIBER_UNIFORM_FLOATS} floats`);
  }
  const sigma = preset.sigmaA ?? [0.24, 0.64, 1.3];
  const optics = preset.optics ?? [
    preset.ior ?? 1.55,
    preset.betaM ?? 0.27,
    preset.betaN ?? 0.34,
    preset.alpha ?? 0.035,
  ];
  out[0] = Math.max(0, assertFinite(sigma[0], 'sigmaA[0]'));
  out[1] = Math.max(0, assertFinite(sigma[1], 'sigmaA[1]'));
  out[2] = Math.max(0, assertFinite(sigma[2], 'sigmaA[2]'));
  out[3] = clampFinite(preset.h ?? 0, -1, 1, 'h');
  out[4] = clampFinite(optics[0], 1.0001, 3.0, 'optics.ior');
  out[5] = clampFinite(optics[1], 0.02, 1.0, 'optics.betaM');
  out[6] = clampFinite(optics[2], 0.02, 1.0, 'optics.betaN');
  out[7] = clampFinite(optics[3], -0.5, 0.5, 'optics.alpha');
  return out;
}

/**
 * Packs homogeneous participating-media parameters matching SELENA_VOLUME.md into 12 floats (48 B):
 *   [abs.r, abs.g, abs.b, density, scat.r, scat.g, scat.b, g, emit.r, emit.g, emit.b, mediumDepth]
 */
export function packSelenaVolumeUniforms(field = {}, out = new Float32Array(VOLUME_UNIFORM_FLOATS)) {
  if (!(out instanceof Float32Array) || out.length < VOLUME_UNIFORM_FLOATS) {
    throw new RangeError(`out must be Float32Array of at least ${VOLUME_UNIFORM_FLOATS} floats`);
  }
  const abs = field.absorption ?? [0.03, 0.03, 0.03];
  const scat = field.scattering ?? [0.25, 0.35, 0.47];
  const emit = field.emission ?? [0, 0, 0];
  out[0] = Math.max(0, assertFinite(abs[0], 'absorption[0]'));
  out[1] = Math.max(0, assertFinite(abs[1], 'absorption[1]'));
  out[2] = Math.max(0, assertFinite(abs[2], 'absorption[2]'));
  out[3] = Math.max(0, assertFinite(field.density ?? 1.0, 'density'));
  out[4] = Math.max(0, assertFinite(scat[0], 'scattering[0]'));
  out[5] = Math.max(0, assertFinite(scat[1], 'scattering[1]'));
  out[6] = Math.max(0, assertFinite(scat[2], 'scattering[2]'));
  out[7] = clampFinite(field.g ?? 0, -0.999, 0.999, 'g');
  out[8] = Math.max(0, assertFinite(emit[0], 'emission[0]'));
  out[9] = Math.max(0, assertFinite(emit[1], 'emission[1]'));
  out[10] = Math.max(0, assertFinite(emit[2], 'emission[2]'));
  out[11] = Math.max(0, assertFinite(field.mediumDepth ?? 5.0, 'mediumDepth'));
  return out;
}

/**
 * Builds an explicit-layout WebGPU render or compute pipeline from Selena
 * reflection `plan.json` + emitted WGSL + optional `defaults.bin`.
 * Never uses `layout: 'auto'`.
 */
export function createSelenaPassPipeline(device, options = {}) {
  if (!device) throw new TypeError('WebGPU device is required');
  const {
    plan,
    wgsl: source,
    defaults = null,
    format = 'rgba16float',
    vertexBuffers,
    primitive = undefined,
    blend = undefined,
    depthStencil = undefined,
    label = plan?.name || 'selena-pass',
  } = options;
  if (!plan || typeof plan !== 'object') throw new TypeError('Selena plan object is required');
  // Selena emits complete stage descriptors under render/compute. Also
  // accept the original flat descriptor and explicit overrides.
  const kind = String(plan.kind).toLowerCase() === 'compute' || (!plan.kind && !plan.render && plan.compute) ? 'compute' : 'render';
  const stage = plan[kind] || plan;
  const wgsl = source ?? stage.source;
  if (typeof wgsl !== 'string' || !wgsl.trim()) throw new TypeError('WGSL source string is required');

  const groupDefs = Array.isArray(stage.groups)
    ? stage.groups.map((group, i) => Array.isArray(group) ? { group: i, entries: group } : group)
    : (Array.isArray(stage.bindings) ? [{ group: 0, entries: stage.bindings }] : []);

  const maxGroup = groupDefs.reduce((m, g) => Math.max(m, g.group ?? 0), groupDefs.length ? 0 : -1);
  const bindGroupLayouts = [];
  for (let gi = 0; gi <= maxGroup; gi++) {
    const def = groupDefs.find((g) => (g.group ?? 0) === gi);
    const entries = (def?.entries || def?.bindings || []).map((b) => normalizeBindingEntry(b, kind));
    bindGroupLayouts.push(device.createBindGroupLayout({ label: `${label}-bgl-${gi}`, entries }));
  }
  const pipelineLayout = device.createPipelineLayout({ label: `${label}-layout`, bindGroupLayouts });
  const module = device.createShaderModule({ label: `${label}-wgsl`, code: wgsl });

  let uniformBuffer = null;
  if (defaults) {
    const bytes = defaults instanceof Uint8Array
      ? defaults
      : new Uint8Array(defaults.buffer || defaults, defaults.byteOffset || 0, defaults.byteLength);
    if (bytes.byteLength > 0) {
      const aligned = (bytes.byteLength + 15) & ~15;
      uniformBuffer = device.createBuffer({
        label: `${label}-defaults`,
        size: aligned,
        usage: USAGE_UNIFORM | USAGE_COPY_DST,
      });
      device.queue.writeBuffer(uniformBuffer, 0, bytes);
    }
  }

  let pipeline;
  if (kind === 'compute') {
    pipeline = device.createComputePipeline({
      label: `${label}-compute`,
      layout: pipelineLayout,
      compute: { module, entryPoint: plan.entryPoints?.compute || plan.entryPoint || stage.kernels?.[0]?.name || 'cs_main' },
    });
  } else {
    pipeline = device.createRenderPipeline({
      label: `${label}-render`,
      layout: pipelineLayout,
      vertex: {
        module,
        entryPoint: plan.entryPoints?.vertex || stage.vertex || 'vs_main',
        buffers: vertexBuffers ?? stage.buffers ?? [],
      },
      fragment: {
        module,
        entryPoint: plan.entryPoints?.fragment || stage.fragment || 'fs_main',
        targets: [{ format, ...(blend ? { blend } : {}) }],
      },
      ...(primitive ? { primitive } : {}),
      ...(depthStencil ? { depthStencil } : {}),
    });
  }

  return {
    kind,
    pipeline,
    pipelineLayout,
    bindGroupLayouts,
    module,
    uniformBuffer,
    createBindGroup(groupIndex, entries) {
      const layout = bindGroupLayouts[groupIndex];
      if (!layout) throw new RangeError(`Bind group ${groupIndex} out of range`);
      return device.createBindGroup({ label: `${label}-bg-${groupIndex}`, layout, entries });
    },
    destroy() {
      uniformBuffer?.destroy?.();
      uniformBuffer = null;
    },
  };
}
