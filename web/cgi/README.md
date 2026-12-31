# `shimu.web.cgi`

Thin web chrome and delivery layer over Kuda's `std.render` CGI engine. Shimu does **not** duplicate path tracing, BVH traversal, OpenPBR evaluation, volume tracking, or denoising; every render, tone-map, EXR export, GPU packing, and provenance pick delegates directly to `std.render`, `std.selena`, `std.color`, and `std.stage`.

## Contents

- `cgi.kd` (`pkg shimu.web.cgi`)
  - `CgiSession` `@fsm` lifecycle (`Idle -> Loading -> Rendering -> Complete | Exported | Failed`)
  - `AovChannel` selector (`Beauty`, `Albedo`, `Normal`, `Depth`, `DirectDiffuse`, `IndirectDiffuse`, `DirectGlossy`, `IndirectGlossy`, `Transmission`, `Cryptomatte`)
  - Progressive tile stepping (`StepTile` -> `render.RenderCGITile`) and protocol-verified full-frame render (`ExecuteRenderPipeline` -> `render.RenderCGI`)
  - `InstanceTransform` + SMT-verified bounds (`TransformIndexValid`, `TransformPoseBoundsValid`), `ApplyInstanceTransform`, `ResetInstanceTransforms`
  - RGBA8 encoder (`EncodeAovRgba8` -> `render.ApplyOpticalPost` with explicit `inputIsACEScg`, plus linear visualizations for `Normal`, `Depth`, and `Cryptomatte`)
  - Multi-part OpenEXR 2.0+ exporter (`ExportOpenExr` -> `render.ExportCgiOpenExr`)
  - GPU `std430` packer & descriptor JSON (`PackGpuScene` -> `render.PackStudioSceneForGpu`, `GpuKernelWgsl` -> `render.GpuSceneKernelWgsl`)
  - `std.stage` provenance pick JSON (`PickProvenanceJson` -> `render.PickPixelWithAttr` + `render.FormatPickJson`)
- `gltf_bridge.kd` (`pkg shimu.web.cgi`)
  - Bounded glTF 2.0 / GLB loader over `shimu.scene3d.gltf.ParseGLB` and `shimu.web.imagepipe.DecodePNG`
  - Preserves node transforms, positions, normals, and **per-vertex UVs inside `std.selena.BlasMesh`** (reported accurately in `PickResult.uv`)
  - Maps metallic-roughness PBR factors (`baseColorFactor`, `metallicFactor`, `roughnessFactor`, `emissiveFactor`, alpha transmission) into `std.render.StudioMaterial`
  - When embedded PNG `baseColorTexture` buffers are present, decodes them to real RGBA8 via `shimu.web.imagepipe` and modulates `baseColorFactor` by the linear-space average color (`"textureSampling":"factor-modulated-average"`). **Follow-up (Kuda v0.24.0):** per-texel UV texture sampling requires adding texture table/sampler fields to `std.render.StudioMaterial` and `stdlib/render/pathtrace.kd` / `gpu_scene.kd`.
  - Pure-Kuda `BuildShowcaseGltfGlb` generates a valid multi-material GLB 2.0 asset with an embedded 8×8 PNG base-color texture
- `gpuworker/` (`pkg shimu.web.cgi.gpuworker`, sole isolated GPU subpackage — `kuda.toml` omits `[capabilities]` temporarily due to Kuda v0.23.0 `kudac/pkg.kd:400` mapping `"/gpu:ctl"` instead of `"/gpu:rw"`; root `kuda.toml`, `site/kuda.toml`, and every other manifest remain strictly `/gpu:`-free)
  - Canonical `trace.sel` + validated `trace_main.spv` (`spirv-val --target-env vulkan1.3`)
  - Live `std.render.GpuTraceDispatchScene` Vulkan execution (`X-CGI-Worker-Scene: trace4sphere`) with `shimu.bytes.imgdiff.ComputeImageDiff` parity against `std.render.CpuReferenceTraceChecked` (requires `SSIM >= 0.99`, reports `ssim=null`/`n/a` when falling back to `X-CGI-Device: cpu-ref`)
- `cgi.protocol` — protocol verification spec matching `ExecuteRenderPipeline`
- `browser/cgi_viewport.kd` -> `cgi_viewport.js` — compact WebGPU/Canvas2D viewport chrome with AOV switcher, tone-map/EV controls, split-compare wiper, provenance pick HUD, and `SHRP` time-travel scrub hook
- `cgi_test.kd` — pure-Kuda unit & integration tests

## Verification

```sh
KUDA_BIN=/home/draco/work/kuda-vnext/dist/kuda
"$KUDA_BIN" check --no-cache web/cgi
"$KUDA_BIN" verify --no-cache --protocol web/cgi/cgi.protocol web/cgi
"$KUDA_BIN" test web/cgi
"$KUDA_BIN" run cmd/browser -- --check
```
