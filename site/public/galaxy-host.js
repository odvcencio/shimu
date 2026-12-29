// Thin host bridge for freestanding /galaxy.wasm (pure Kuda via shimu.scene3d.galaxy).
// Uses WebGPU when available and falls back cleanly to Canvas2D.
import { engine } from "./engine.js";

(async () => {
  let canvas = document.getElementById("galaxy-canvas");
  if (!canvas) return;
  const hudRenderer = document.getElementById("galaxy-renderer");
  const hudCount = document.getElementById("galaxy-count");
  const hudImports = document.getElementById("galaxy-imports");
  const hudFps = document.getElementById("galaxy-fps");
  const pauseBtn = document.getElementById("galaxy-pause");

  let clock;
  const animate = (frame, dispose) => {
    clock?.destroy();
    clock = engine({ frame, dispose });
    if (pauseBtn) {
      let paused = false;
      pauseBtn.textContent = "Pause";
      pauseBtn.addEventListener("click", () => {
        paused = !paused;
        clock.pause(paused);
        pauseBtn.textContent = paused ? "Resume" : "Pause";
      }, { signal: clock.signal });
    }
  };

  let wasm;
  let importCount = 0;
  try {
    const res = await fetch("/galaxy.wasm");
    if (!res.ok) throw new Error("wasm fetch failed: " + res.status);
    const bytes = await res.arrayBuffer();
    const mod = await WebAssembly.compile(bytes);
    importCount = WebAssembly.Module.imports(mod).length;
    const inst = await WebAssembly.instantiate(mod, {});
    wasm = inst.exports;
  } catch (err) {
    if (hudRenderer) hudRenderer.textContent = "Unavailable";
    console.warn("galaxy.wasm unavailable:", err);
    return;
  }

  const count = wasm.galaxy_init();
  if (hudCount) hudCount.textContent = String(count);
  if (hudImports) hudImports.textContent = String(importCount);

  const readAll = () => {
    const out = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const base = i * 20;
      out[i * 4 + 0] = wasm.galaxy_read(base + 12);
      out[i * 4 + 1] = wasm.galaxy_read(base + 13);
      out[i * 4 + 2] = wasm.galaxy_read(base + 14);
      out[i * 4 + 3] = wasm.galaxy_read(base + 0);
    }
    return out;
  };
  const colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const base = i * 20;
    colors[i * 4 + 0] = wasm.galaxy_read(base + 16);
    colors[i * 4 + 1] = wasm.galaxy_read(base + 17);
    colors[i * 4 + 2] = wasm.galaxy_read(base + 18);
    colors[i * 4 + 3] = wasm.galaxy_read(base + 19);
  }

  const resize = (el) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor((el.clientWidth || 960) * dpr));
    const h = Math.max(240, Math.floor((el.clientHeight || 560) * dpr));
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    return { w, h };
  };

  let fpsFrames = 0;
  let fpsAccum = 0;
  const tickHud = (dt) => {
    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 0.4 && hudFps) {
      hudFps.textContent = String(Math.round(fpsFrames / fpsAccum));
      fpsFrames = 0;
      fpsAccum = 0;
    }
  };

  function run2DFallback(el) {
    const ctx = el.getContext("2d");
    if (!ctx) return;
    if (hudRenderer) hudRenderer.textContent = "Canvas2D fallback";
    const frame = (now, dt, simT) => {
      tickHud(dt);
      const { w, h } = resize(el);
      wasm.galaxy_step(simT);
      const pts = readAll();

      const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, 0, w * 0.5, h * 0.48, Math.max(w, h) * 0.65);
      bg.addColorStop(0, "#121a3a");
      bg.addColorStop(0.45, "#070b18");
      bg.addColorStop(1, "#03050c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const core = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, Math.min(w, h) * 0.28);
      core.addColorStop(0, "rgba(255, 224, 166, 0.48)");
      core.addColorStop(0.38, "rgba(103, 184, 247, 0.16)");
      core.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      const scale = Math.min(w, h) * 0.044;
      for (let i = 0; i < count; i++) {
        const x = pts[i * 4 + 0];
        const y = pts[i * 4 + 1];
        const z = pts[i * 4 + 2];
        const sz = pts[i * 4 + 3];
        const persp = 26 / (26 + z + 8);
        const sx = w * 0.5 + x * scale * persp;
        const sy = h * 0.48 - y * scale * persp;
        const r = Math.max(1.1, sz * scale * persp * 0.78);
        const cr = Math.round(colors[i * 4 + 0] * 255);
        const cg = Math.round(colors[i * 4 + 1] * 255);
        const cb = Math.round(colors[i * 4 + 2] * 255);
        const ca = colors[i * 4 + 3] * (0.45 + 0.55 * persp);
        ctx.fillStyle = `rgba(${cr},${cg},${cb},${ca.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    animate(frame);
  }

  function fallback() {
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
    run2DFallback(fresh);
  }

  let device;
  let useFallback = true;
  if (navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        device = await adapter.requestDevice();
        const gpuCtx = canvas.getContext("webgpu");
        if (gpuCtx) {
          const pref = navigator.gpu.getPreferredCanvasFormat();
          const format = pref === "rgba8unorm" || pref === "bgra8unorm" ? pref : "bgra8unorm";
          gpuCtx.configure({ device, format, alphaMode: "opaque" });
          const shader = device.createShaderModule({
            code: `
              struct VSOut { @builtin(position) pos: vec4<f32>, @location(0) col: vec4<f32>, @location(1) uv: vec2<f32> };
              struct Uniforms { aspect: f32, pad0: f32, pad1: f32, pad2: f32 };
              @group(0) @binding(0) var<uniform> u: Uniforms;
              @group(0) @binding(1) var<storage, read> posBuf: array<vec4<f32>>;
              @group(0) @binding(2) var<storage, read> colBuf: array<vec4<f32>>;
              @vertex fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
                var corners = array<vec2<f32>, 6>(
                  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
                  vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0)
                );
                let p = posBuf[iid];
                let c = colBuf[iid];
                let persp = 26.0 / (26.0 + p.z + 8.0);
                let s = p.w * 0.044 * persp;
                let off = corners[vid] * s;
                var out: VSOut;
                out.pos = vec4((p.x * 0.068 * persp + off.x) / u.aspect, p.y * 0.068 * persp + off.y + 0.04, 0.0, 1.0);
                out.col = vec4(c.rgb, c.a * clamp(persp, 0.35, 1.0));
                out.uv = corners[vid];
                return out;
              }
              @fragment fn fs(in: VSOut) -> @location(0) vec4<f32> {
                let d = length(in.uv);
                let glow = exp(-d * d * 3.8);
                return vec4(in.col.rgb * glow, in.col.a * glow);
              }
            `,
          });
          const pipeline = device.createRenderPipeline({
            layout: "auto",
            vertex: { module: shader, entryPoint: "vs" },
            fragment: {
              module: shader,
              entryPoint: "fs",
              targets: [{
                format,
                blend: {
                  color: { srcFactor: "src-alpha", dstFactor: "one", operation: "add" },
                  alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
                },
              }],
            },
            primitive: { topology: "triangle-list" },
          });
          const uBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
          const pBuf = device.createBuffer({ size: count * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
          const cBuf = device.createBuffer({ size: count * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
          device.queue.writeBuffer(cBuf, 0, colors);
          const bg = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uBuf } },
              { binding: 1, resource: { buffer: pBuf } },
              { binding: 2, resource: { buffer: cBuf } },
            ],
          });
          if (hudRenderer) hudRenderer.textContent = "WebGPU";
          const frame = (now, dt, simT) => {
            tickHud(dt);
            const { w, h } = resize(canvas);
            wasm.galaxy_step(simT);
            device.queue.writeBuffer(uBuf, 0, new Float32Array([w / h, 0, 0, 0]));
            device.queue.writeBuffer(pBuf, 0, readAll());
            const enc = device.createCommandEncoder();
            const pass = enc.beginRenderPass({
              colorAttachments: [{
                view: gpuCtx.getCurrentTexture().createView(),
                clearValue: { r: 0.016, g: 0.024, b: 0.062, a: 1.0 },
                loadOp: "clear",
                storeOp: "store",
              }],
            });
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, bg);
            pass.draw(6, count);
            pass.end();
            device.queue.submit([enc.finish()]);
          };
          animate(frame, () => {
            for (const buffer of [uBuf, pBuf, cBuf]) buffer.destroy();
            gpuCtx.unconfigure();
            device.destroy();
          });
          const gpuClock = clock;
          device.lost.then(() => {
            if (!gpuClock.signal.aborted) fallback();
          });
          useFallback = false;
        }
      }
    } catch (e) {
      console.warn("WebGPU unavailable, falling back to 2D canvas:", e);
      useFallback = true;
    }
  }

  if (useFallback) {
    device?.destroy();
    fallback();
  }
})();
