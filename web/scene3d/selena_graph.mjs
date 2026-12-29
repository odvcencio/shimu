// WebGPU executor for Kuda 0.19.0 Selena v1 pass graphs (`kuda selena --plan`).
//
// Features:
// - Strict v1 schema validation (`validateSelenaGraphPlan`)
// - Physical texture slot aliasing (logical targets sharing `physical` share 1 GPUTexture)
// - Declared `upload`/`storage` buffers (with `VERTEX`/`INDIRECT`/`COPY_DST` bits)
// - Explicit GPUBindGroupLayout + GPUPipelineLayout everywhere (ZERO `layout: 'auto'`)
// - Pipeline sharing across passes with the same `pass.pipeline` owner index
// - `once` pass caching + `resetOnce()`, `conditional` gating + alternate buffer fallback
// - `tiles(n)` compute dispatch math, `indirect` indexed draws, `load` vs `clear` attachments
// - Clean `resize(width, height)` and `destroy()`

const BUF_USAGE = {
  COPY_DST: globalThis.GPUBufferUsage?.COPY_DST ?? 0x08,
  VERTEX: globalThis.GPUBufferUsage?.VERTEX ?? 0x20,
  UNIFORM: globalThis.GPUBufferUsage?.UNIFORM ?? 0x40,
  STORAGE: globalThis.GPUBufferUsage?.STORAGE ?? 0x80,
  INDIRECT: globalThis.GPUBufferUsage?.INDIRECT ?? 0x100,
};
const TEX_USAGE = {
  COPY_DST: globalThis.GPUTextureUsage?.COPY_DST ?? 0x02,
  TEXTURE_BINDING: globalThis.GPUTextureUsage?.TEXTURE_BINDING ?? 0x04,
  RENDER_ATTACHMENT: globalThis.GPUTextureUsage?.RENDER_ATTACHMENT ?? 0x10,
};
const STAGE = {
  VERTEX: globalThis.GPUShaderStage?.VERTEX ?? 0x1,
  FRAGMENT: globalThis.GPUShaderStage?.FRAGMENT ?? 0x2,
  COMPUTE: globalThis.GPUShaderStage?.COMPUTE ?? 0x4,
};

const VALID_PASS_KINDS = new Set(['compute', 'render', 'post']);
const VALID_BUFFER_MODES = new Set(['upload', 'storage']);
const MAX_BUFFER_BYTES = 16 * 1024 * 1024;

function isFinitePosInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

function isFiniteNonNegInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function resolveSurfaceFormat(fmt, swapFormat) {
  if (fmt === 'surface' || fmt === 'swapchain') return swapFormat;
  return fmt;
}

/**
 * Validates a Kuda 0.19.0 Selena v1 root graph plan JSON object.
 * Throws descriptive TypeError/RangeError on malformed schemas; returns plan.
 */
export function validateSelenaGraphPlan(plan) {
  if (!plan || typeof plan !== 'object') {
    throw new TypeError('Selena graph plan must be an object');
  }
  if (plan.kind !== 'graph') {
    throw new TypeError(`Expected plan.kind === 'graph', got '${plan.kind}'`);
  }
  if (plan.version !== 1) {
    throw new RangeError(`Unsupported Selena graph plan version=${plan.version} (expected 1)`);
  }
  if (!isFinitePosInt(plan.maxSide)) {
    throw new RangeError(`Invalid plan.maxSide=${plan.maxSide}`);
  }
  if (typeof plan.budgetBytes !== 'number' || !Number.isFinite(plan.budgetBytes) || plan.budgetBytes < 0) {
    throw new RangeError(`Invalid plan.budgetBytes=${plan.budgetBytes}`);
  }
  if (!Array.isArray(plan.shaders) || !Array.isArray(plan.textures) || !Array.isArray(plan.buffers) || !Array.isArray(plan.passes)) {
    throw new TypeError('Selena graph plan must define shaders, textures, buffers, and passes arrays');
  }

  const shaderAliases = new Set();
  for (let i = 0; i < plan.shaders.length; i++) {
    const sh = plan.shaders[i];
    if (!sh || typeof sh.alias !== 'string' || !sh.alias) {
      throw new TypeError(`Invalid shader entry at index ${i}`);
    }
    if (shaderAliases.has(sh.alias)) {
      throw new RangeError(`Duplicate shader alias '${sh.alias}'`);
    }
    shaderAliases.add(sh.alias);
  }

  const textureNames = new Set();
  for (let i = 0; i < plan.textures.length; i++) {
    const tex = plan.textures[i];
    if (!tex || typeof tex.name !== 'string' || !tex.name || typeof tex.format !== 'string') {
      throw new TypeError(`Invalid texture entry at index ${i}`);
    }
    if (textureNames.has(tex.name)) {
      throw new RangeError(`Duplicate texture name '${tex.name}'`);
    }
    textureNames.add(tex.name);
    if (tex.physical !== undefined && tex.physical !== null && !isFiniteNonNegInt(tex.physical)) {
      throw new RangeError(`Invalid physical slot=${tex.physical} for texture '${tex.name}'`);
    }
    if (tex.width !== undefined && !isFinitePosInt(tex.width)) {
      throw new RangeError(`Invalid fixed width=${tex.width} for texture '${tex.name}'`);
    }
    if (tex.height !== undefined && !isFinitePosInt(tex.height)) {
      throw new RangeError(`Invalid fixed height=${tex.height} for texture '${tex.name}'`);
    }
  }

  const bufferNames = new Set();
  for (let i = 0; i < plan.buffers.length; i++) {
    const buf = plan.buffers[i];
    if (!buf || typeof buf.name !== 'string' || !buf.name) {
      throw new TypeError(`Invalid buffer entry at index ${i}`);
    }
    if (!VALID_BUFFER_MODES.has(buf.mode)) {
      throw new RangeError(`Invalid buffer mode='${buf.mode}' for '${buf.name}'`);
    }
    if (!isFinitePosInt(buf.bytes) || buf.bytes > MAX_BUFFER_BYTES) {
      throw new RangeError(`Invalid buffer bytes=${buf.bytes} for '${buf.name}' (limit ${MAX_BUFFER_BYTES})`);
    }
    if (bufferNames.has(buf.name)) {
      throw new RangeError(`Duplicate buffer name '${buf.name}'`);
    }
    bufferNames.add(buf.name);
  }

  const uniformNames = new Set((plan.uniforms || []).map((u) => u?.name).filter(Boolean));
  const seenPassIdx = new Set();
  for (let i = 0; i < plan.passes.length; i++) {
    const p = plan.passes[i];
    if (!p || typeof p.name !== 'string' || !p.name) {
      throw new TypeError(`Invalid pass entry at index ${i}`);
    }
    if (!VALID_PASS_KINDS.has(p.kind)) {
      throw new RangeError(`Invalid pass kind='${p.kind}' for '${p.name}'`);
    }
    if (!shaderAliases.has(p.shader)) {
      throw new RangeError(`Pass '${p.name}' references unknown shader '${p.shader}'`);
    }
    if (!isFiniteNonNegInt(p.index) || seenPassIdx.has(p.index)) {
      throw new RangeError(`Invalid or duplicate pass index=${p.index} for '${p.name}'`);
    }
    seenPassIdx.add(p.index);
    if (!isFiniteNonNegInt(p.pipeline)) {
      throw new RangeError(`Invalid pipeline owner=${p.pipeline} for pass '${p.name}'`);
    }
    for (const c of p.colors || []) {
      if (!textureNames.has(c)) {
        throw new RangeError(`Pass '${p.name}' color target '${c}' not declared`);
      }
    }
    if (p.depth && !textureNames.has(p.depth)) {
      throw new RangeError(`Pass '${p.name}' depth target '${p.depth}' not declared`);
    }
    for (const inp of p.inputs || []) {
      if (inp.texture && !textureNames.has(inp.texture)) {
        throw new RangeError(`Pass '${p.name}' input texture '${inp.texture}' not declared`);
      }
      if (inp.buffer && !bufferNames.has(inp.buffer)) {
        throw new RangeError(`Pass '${p.name}' input buffer '${inp.buffer}' not declared`);
      }
      const alt = inp.alternate || inp.fallback;
      if (alt && !bufferNames.has(alt)) {
        throw new RangeError(`Pass '${p.name}' alternate buffer '${alt}' not declared`);
      }
    }
    if (p.arguments && !bufferNames.has(p.arguments)) {
      throw new RangeError(`Pass '${p.name}' indirect arguments buffer '${p.arguments}' not declared`);
    }
    if (p.instances && !bufferNames.has(p.instances)) {
      throw new RangeError(`Pass '${p.name}' instance buffer '${p.instances}' not declared`);
    }
    for (const matName of p.materials || []) {
      if (uniformNames.size > 0 && !uniformNames.has(matName)) {
        throw new RangeError(`Pass '${p.name}' references unknown uniform '${matName}'`);
      }
    }
  }

  return plan;
}

/**
 * Computes exact WebGPU dispatch workgroup counts honoring `tiles(n)` ceiling division.
 */
export function computeGraphDispatch(pass, width, height) {
  const d = pass.dispatch || [1, 1, 1];
  const t = pass.tiled || [false, false, false];
  const x = t[0] ? Math.ceil(Math.max(1, width) / Math.max(1, d[0])) : Math.max(1, d[0] | 0);
  const y = t[1] ? Math.ceil(Math.max(1, height) / Math.max(1, d[1])) : Math.max(1, d[1] | 0);
  const z = Math.max(1, d[2] | 0);
  return [x, y, z];
}

/**
 * Creates a WebGPU executor for a validated Selena v1 graph plan.
 *
 * `shaderBundles` maps `alias` -> `{ wgsl, computeWgsl?, vertexEntry?, fragmentEntry?, computeEntry?, vertexBuffers? }`.
 * All bind-group & pipeline layouts are constructed explicitly (`0` `layout: 'auto'`).
 */
export function createSelenaGraphExecutor(device, rawPlan, shaderBundles = {}, options = {}) {
  const plan = validateSelenaGraphPlan(rawPlan);
  const swapFormat = options.swapFormat || 'bgra8unorm';
  const maxSide = plan.maxSide;
  let width = Math.min(maxSide, Math.max(1, (options.width ?? maxSide) | 0));
  let height = Math.min(maxSide, Math.max(1, (options.height ?? maxSide) | 0));

  const texMetaByName = new Map();
  const physicalSpecs = new Map(); // slot -> { format, fixedW, fixedH, sampled, isDepth, tex, view }
  const ownedTextures = [];
  const externalTextures = new Map(Object.entries(options.externalTextures || {}));

  for (const meta of plan.textures) {
    texMetaByName.set(meta.name, meta);
    if (meta.name === 'swapchain' || meta.external || meta.physical === undefined || meta.physical === null) {
      continue;
    }
    const slot = meta.physical;
    const isDepth = String(meta.format).startsWith('depth');
    const existing = physicalSpecs.get(slot);
    if (existing) {
      // Logical textures sharing a physical slot share one backing GPUTexture.
      existing.sampled = existing.sampled || Boolean(meta.sampled);
      existing.isDepth = existing.isDepth || isDepth;
      if (!existing.fixedW && meta.width) existing.fixedW = Math.min(maxSide, meta.width);
      if (!existing.fixedH && meta.height) existing.fixedH = Math.min(maxSide, meta.height);
    } else {
      physicalSpecs.set(slot, {
        slot,
        format: resolveSurfaceFormat(meta.format, swapFormat),
        fixedW: meta.width ? Math.min(maxSide, meta.width) : 0,
        fixedH: meta.height ? Math.min(maxSide, meta.height) : 0,
        sampled: Boolean(meta.sampled),
        isDepth,
        tex: null,
        view: null,
      });
    }
  }

  const createPhysicalTexture = (spec, w, h, force = false) => {
    const tw = spec.fixedW || Math.min(maxSide, Math.max(1, w));
    const th = spec.fixedH || Math.min(maxSide, Math.max(1, h));
    if (!force && spec.tex && spec.fixedW && spec.fixedH) return;
    spec.tex?.destroy?.();
    const tex = device.createTexture({
      label: `selena-phys-${spec.slot}`,
      size: [tw, th, 1],
      format: spec.format,
      usage: TEX_USAGE.RENDER_ATTACHMENT | (spec.sampled ? TEX_USAGE.TEXTURE_BINDING : 0),
    });
    spec.tex = tex;
    spec.view = tex.createView();
    spec.w = tw;
    spec.h = th;
    ownedTextures.push(tex);
  };

  for (const spec of physicalSpecs.values()) {
    createPhysicalTexture(spec, width, height, true);
  }

  // Declared upload / storage buffers
  const buffers = new Map();
  const ownedBuffers = [];
  for (const bMeta of plan.buffers) {
    let usage = BUF_USAGE.COPY_DST;
    if (bMeta.mode === 'storage') usage |= BUF_USAGE.STORAGE;
    if (bMeta.mode === 'upload') usage |= BUF_USAGE.STORAGE | BUF_USAGE.UNIFORM;
    if (bMeta.instance) usage |= BUF_USAGE.VERTEX;
    if (bMeta.indirect) usage |= BUF_USAGE.INDIRECT;
    const aligned = Math.max(16, Math.ceil(bMeta.bytes / 4) * 4);
    const buf = device.createBuffer({
      label: `selena-buf-${bMeta.name}`,
      size: aligned,
      usage,
    });
    buffers.set(bMeta.name, { meta: bMeta, buffer: buf });
    ownedBuffers.push(buf);
  }

  // Declared uniform blocks (shared across passes referencing the same uniform name)
  const uniformBuffers = new Map();
  for (const uMeta of plan.uniforms || []) {
    const size = Math.max(16, Math.ceil((uMeta.bytes ?? 256) / 16) * 16);
    const buf = device.createBuffer({
      label: `selena-u-${uMeta.name}`,
      size,
      usage: BUF_USAGE.UNIFORM | BUF_USAGE.COPY_DST,
    });
    uniformBuffers.set(uMeta.name, buf);
    ownedBuffers.push(buf);
  }

  const linearSampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  });
  const repeatSampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'repeat',
    addressModeV: 'repeat',
  });

  // Compile shader modules once per alias + stage.
  const shaderModules = new Map();
  const getShaderModule = (alias, isCompute) => {
    const key = `${alias}:${isCompute ? 'c' : 'r'}`;
    if (shaderModules.has(key)) return shaderModules.get(key);
    const bundle = shaderBundles[alias];
    if (!bundle) {
      throw new Error(`Missing shaderBundle for alias '${alias}'`);
    }
    const code = isCompute ? (bundle.computeWgsl || bundle.wgsl) : (bundle.renderWgsl || bundle.wgsl);
    if (!code || typeof code !== 'string') {
      throw new Error(`Missing WGSL source for alias '${alias}' (${isCompute ? 'compute' : 'render'})`);
    }
    const mod = device.createShaderModule({ label: `selena-${alias}-${isCompute ? 'c' : 'r'}`, code });
    shaderModules.set(key, mod);
    return mod;
  };

  // Explicit BGL + pipeline sharing keyed by `pass.pipeline` owner declaration index.
  const pipelines = new Map(); // ownerIdx -> { kind, bgl, layout, pipeline }
  const buildPassPipeline = (pass) => {
    if (pipelines.has(pass.pipeline)) {
      return pipelines.get(pass.pipeline);
    }
    const bundle = shaderBundles[pass.shader] || {};
    const entries = [];
    const seenBindings = new Set();
    const pushEntry = (e) => {
      if (seenBindings.has(e.binding)) return;
      seenBindings.add(e.binding);
      entries.push(e);
    };

    const vis = pass.kind === 'compute' ? STAGE.COMPUTE : (STAGE.VERTEX | STAGE.FRAGMENT);
    if (pass.uniformField || (pass.materials && pass.materials.length > 0)) {
      pushEntry({ binding: 0, visibility: vis, buffer: { type: 'uniform' } });
    }
    for (const inp of pass.inputs || []) {
      if (inp.buffer) {
        pushEntry({
          binding: inp.binding,
          visibility: vis,
          buffer: { type: inp.writable ? 'storage' : 'read-only-storage' },
        });
      } else if (inp.texture) {
        const tm = texMetaByName.get(inp.texture);
        const isDepth = tm && String(tm.format).startsWith('depth');
        pushEntry({
          binding: inp.binding,
          visibility: pass.kind === 'compute' ? STAGE.COMPUTE : STAGE.FRAGMENT,
          texture: { sampleType: isDepth ? 'depth' : 'float', viewDimension: '2d' },
        });
        if (inp.samplerBinding !== undefined && inp.samplerBinding !== null) {
          pushEntry({
            binding: inp.samplerBinding,
            visibility: pass.kind === 'compute' ? STAGE.COMPUTE : STAGE.FRAGMENT,
            sampler: { type: 'filtering' },
          });
        }
      }
    }
    entries.sort((a, b) => a.binding - b.binding);
    const bgl = device.createBindGroupLayout({ label: `selena-bgl-${pass.pipeline}`, entries });
    const layout = device.createPipelineLayout({ label: `selena-pl-${pass.pipeline}`, bindGroupLayouts: [bgl] });

    let pipeline;
    if (pass.kind === 'compute') {
      const mod = getShaderModule(pass.shader, true);
      pipeline = device.createComputePipeline({
        label: `selena-pipe-${pass.name}`,
        layout,
        compute: { module: mod, entryPoint: pass.kernel || bundle.computeEntry || 'main' },
      });
    } else {
      const mod = getShaderModule(pass.shader, false);
      const targets = (pass.colors || []).map((cName) => {
        const meta = texMetaByName.get(cName);
        return { format: resolveSurfaceFormat(meta?.format || swapFormat, swapFormat) };
      });
      const desc = {
        label: `selena-pipe-${pass.name}`,
        layout,
        vertex: {
          module: mod,
          entryPoint: bundle.vertexEntry || (pass.kind === 'post' ? 'vs_full' : 'vs_main'),
          ...(bundle.vertexBuffers ? { buffers: bundle.vertexBuffers } : {}),
        },
        fragment: {
          module: mod,
          entryPoint: bundle.fragmentEntry || (pass.kind === 'post' ? 'fs_main' : 'fs_main'),
          targets,
        },
        primitive: { topology: 'triangle-list' },
      };
      if (pass.depth) {
        const dm = texMetaByName.get(pass.depth);
        desc.depthStencil = {
          format: dm?.format || 'depth32float',
          depthWriteEnabled: true,
          depthCompare: 'less',
        };
      }
      pipeline = device.createRenderPipeline(desc);
    }

    const record = { kind: pass.kind, bgl, layout, pipeline };
    pipelines.set(pass.pipeline, record);
    return record;
  };

  for (const pass of plan.passes) {
    buildPassPipeline(pass);
  }

  const completedOnce = new Set();
  const resolveTextureView = (name, frameCtx) => {
    if (name === 'swapchain') {
      if (frameCtx?.swapchainView) return frameCtx.swapchainView;
      throw new Error("Pass references 'swapchain' without frameCtx.swapchainView");
    }
    const override = frameCtx?.externalTextures?.[name] || externalTextures.get(name);
    if (override) return override.view || override;
    const meta = texMetaByName.get(name);
    const spec = meta ? physicalSpecs.get(meta.physical) : null;
    if (!spec?.view) throw new Error(`Missing texture view for '${name}'`);
    return spec.view;
  };

  const isGateEnabled = (pass, frameCtx) => {
    if (!pass.conditional) return true;
    if (frameCtx?.gates && typeof frameCtx.gates === 'object') {
      if (pass.name in frameCtx.gates) return Boolean(frameCtx.gates[pass.name]);
      if (pass.index in frameCtx.gates) return Boolean(frameCtx.gates[pass.index]);
    }
    if (frameCtx?.gateEnabled !== undefined) return Boolean(frameCtx.gateEnabled);
    return true;
  };

  const buildBindGroup = (pass, pipeRec, frameCtx, gatesDisabled) => {
    const bgEntries = [];
    const seen = new Set();
    const push = (e) => {
      if (seen.has(e.binding)) return;
      seen.add(e.binding);
      bgEntries.push(e);
    };
    if (pass.uniformField || (pass.materials && pass.materials.length > 0)) {
      const uName = pass.materials?.[0];
      const uBuf = (uName && uniformBuffers.get(uName)) || uniformBuffers.values().next().value;
      if (uBuf) push({ binding: 0, resource: { buffer: uBuf } });
    }
    for (const inp of pass.inputs || []) {
      if (inp.buffer) {
        const altName = inp.alternate || inp.fallback;
        const useAlt = Boolean(altName && (gatesDisabled || frameCtx?.useAlternate?.[pass.name]));
        const bRec = buffers.get(useAlt ? altName : inp.buffer);
        if (!bRec) throw new Error(`Missing buffer '${useAlt ? altName : inp.buffer}' for pass '${pass.name}'`);
        push({ binding: inp.binding, resource: { buffer: bRec.buffer } });
      } else if (inp.texture) {
        push({ binding: inp.binding, resource: resolveTextureView(inp.texture, frameCtx) });
        if (inp.samplerBinding !== undefined && inp.samplerBinding !== null) {
          const tm = texMetaByName.get(inp.texture);
          push({ binding: inp.samplerBinding, resource: tm?.repeat ? repeatSampler : linearSampler });
        }
      }
    }
    bgEntries.sort((a, b) => a.binding - b.binding);
    return device.createBindGroup({ layout: pipeRec.bgl, entries: bgEntries });
  };

  function execute(encoder, frameCtx = {}) {
    let executedPasses = 0;
    let skippedOnce = 0;
    let skippedGated = 0;
    let conditionalDisabled = false;
    for (const pass of plan.passes) {
      if (pass.conditional && !isGateEnabled(pass, frameCtx)) {
        conditionalDisabled = true;
        skippedGated++;
      }
    }
    for (const pass of plan.passes) {
      if (pass.once && completedOnce.has(pass.index)) {
        skippedOnce++;
        continue;
      }
      if (pass.conditional && !isGateEnabled(pass, frameCtx)) {
        continue;
      }
      const pipeRec = pipelines.get(pass.pipeline);
      const useFallback = Boolean(conditionalDisabled && !pass.conditional);
      const bg = buildBindGroup(pass, pipeRec, frameCtx, useFallback);

      if (pass.kind === 'compute') {
        const cPass = encoder.beginComputePass({ label: pass.name });
        cPass.setPipeline(pipeRec.pipeline);
        cPass.setBindGroup(0, bg);
        const [dx, dy, dz] = computeGraphDispatch(pass, width, height);
        cPass.dispatchWorkgroups(dx, dy, dz);
        cPass.end();
      } else {
        const clear = pass.clear || [0, 0, 0, 1];
        const colorAttachments = (pass.colors || []).map((cName) => ({
          view: resolveTextureView(cName, frameCtx),
          clearValue: { r: clear[0] ?? 0, g: clear[1] ?? 0, b: clear[2] ?? 0, a: clear[3] ?? 1 },
          loadOp: pass.load ? 'load' : 'clear',
          storeOp: 'store',
        }));
        const rpDesc = { label: pass.name, colorAttachments };
        if (pass.depth) {
          rpDesc.depthStencilAttachment = {
            view: resolveTextureView(pass.depth, frameCtx),
            depthClearValue: 1.0,
            depthLoadOp: pass.load ? 'load' : 'clear',
            depthStoreOp: 'store',
          };
        }
        const rPass = encoder.beginRenderPass(rpDesc);
        rPass.setPipeline(pipeRec.pipeline);
        rPass.setBindGroup(0, bg);
        if (pass.arguments && buffers.has(pass.arguments)) {
          const argBuf = buffers.get(pass.arguments).buffer;
          const mesh = frameCtx?.meshes?.[pass.name] || frameCtx?.mesh;
          if (mesh?.vertexBuffers) {
            for (let vb = 0; vb < mesh.vertexBuffers.length; vb++) {
              rPass.setVertexBuffer(vb, mesh.vertexBuffers[vb]);
            }
          }
          if (pass.instances && buffers.has(pass.instances)) {
            rPass.setVertexBuffer(mesh?.vertexBuffers?.length ?? 0, buffers.get(pass.instances).buffer);
          }
          if (pass.indexed && mesh?.indexBuffer) {
            rPass.setIndexBuffer(mesh.indexBuffer, mesh.indexFormat || 'uint16');
          }
          const count = Math.max(1, pass.indirectCount ?? 1);
          for (let k = 0; k < count; k++) {
            const byteOff = k * 20;
            if (pass.indexed && typeof rPass.drawIndexedIndirect === 'function') {
              rPass.drawIndexedIndirect(argBuf, byteOff);
            } else if (typeof rPass.drawIndirect === 'function') {
              rPass.drawIndirect(argBuf, byteOff);
            } else if (pass.indexed) {
              rPass.drawIndexed(mesh?.indexCount ?? 3);
            } else {
              rPass.draw(3);
            }
          }
        } else if (pass.kind === 'post') {
          rPass.draw(3);
        } else {
          const mesh = frameCtx?.meshes?.[pass.name] || frameCtx?.mesh;
          if (mesh?.indexBuffer) {
            rPass.setIndexBuffer(mesh.indexBuffer, mesh.indexFormat || 'uint16');
            rPass.drawIndexed(mesh.indexCount ?? 3);
          } else {
            rPass.draw(mesh?.vertexCount ?? 3);
          }
        }
        rPass.end();
      }
      if (pass.once) completedOnce.add(pass.index);
      executedPasses++;
    }
    return { executedPasses, skippedOnce, skippedGated };
  }

  function resetOnce() {
    completedOnce.clear();
  }

  function resize(newW, newH) {
    const nw = Math.min(maxSide, Math.max(1, newW | 0));
    const nh = Math.min(maxSide, Math.max(1, newH | 0));
    if (nw === width && nh === height) return;
    width = nw;
    height = nh;
    for (const spec of physicalSpecs.values()) {
      createPhysicalTexture(spec, width, height, false);
    }
  }

  function destroy() {
    for (const buf of ownedBuffers) buf?.destroy?.();
    ownedBuffers.length = 0;
    buffers.clear();
    uniformBuffers.clear();
    for (const tex of ownedTextures) tex?.destroy?.();
    ownedTextures.length = 0;
    for (const spec of physicalSpecs.values()) {
      spec.tex = null;
      spec.view = null;
    }
    completedOnce.clear();
  }

  return {
    plan,
    buffers,
    uniformBuffers,
    pipelines,
    execute,
    resetOnce,
    resize,
    destroy,
    getStats: () => ({
      physicalTextureCount: physicalSpecs.size,
      logicalTextureCount: plan.textures.filter((t) => t.name !== 'swapchain' && !t.external).length,
      bufferCount: buffers.size,
      pipelineCount: pipelines.size,
      completedOnceCount: completedOnce.size,
      width,
      height,
    }),
  };
}
