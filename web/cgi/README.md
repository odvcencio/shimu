# `shimu.web.cgi`

Thin web chrome and delivery layer over Kuda's `std.render` CGI engine. Shimu does **not** duplicate path tracing, BVH traversal, OpenPBR evaluation, volume tracking, or denoising; every render, tone-map, EXR export, GPU packing, and provenance pick delegates directly to `std.render`, `std.selena`, `std.color`, and `std.stage`.

## Contents

- `cgi.kd` (`pkg shimu.web.cgi`)
  - `CgiSession` `@fsm` lifecycle (`Idle -> Loading -> Rendering -> Complete | Exported | Failed`)
  - `AovChannel` selector (`Beauty`, `Albedo`, `Normal`, `Depth`, `DirectDiffuse`, `IndirectDiffuse`, `DirectGlossy`, `IndirectGlossy`, `Transmission`, `Cryptomatte`)
  - Progressive tile stepping (`StepTile` -> `render.RenderCGITile`) and protocol-verified full-frame render (`ExecuteRenderPipeline` -> `render.RenderCGI`)
  - RGBA8 encoder (`EncodeAovRgba8` -> `render.ApplyOpticalPost` with explicit `inputIsACEScg`, plus linear visualizations for `Normal`, `Depth`, and `Cryptomatte`)
  - Multi-part OpenEXR 2.0+ exporter (`ExportOpenExr` -> `render.ExportCgiOpenExr`)
  - GPU `std430` packer & descriptor JSON (`PackGpuScene` -> `render.PackStudioSceneForGpu`, `GpuKernelWgsl` -> `render.GpuSceneKernelWgsl`)
  - `std.stage` provenance pick JSON (`PickProvenanceJson` -> `render.PickPixelWithAttr` + `render.FormatPickJson`)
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
