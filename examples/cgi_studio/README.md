# `examples/cgi_studio`

Flagship interactive CGI Studio web server built on `shimu.web.cgi` and Kuda's `std.render` CGI engine.

## Routes

- `GET /` — Studio viewport HTML chrome with AOV switcher, tone-map/EV controls, split-compare wiper, provenance pick HUD, and `SHRP` scrub hook
- `GET /cgi_viewport.js` — Compact compiled ES module from `web/cgi/browser/cgi_viewport.kd`
- `GET /api/status` — `CgiSession` FSM state, dimensions, tile counts, active AOV, tone-map
- `GET /api/render/frame?aov=<name>&tonemap=<mode>&ev=<val>` — Raw RGBA8 frame bytes (`X-CGI-Width`, `X-CGI-Height`, `X-CGI-AOV`, `X-CGI-ToneMap`)
- `GET /api/render/exr` — 6-part OpenEXR 2.0+ binary download (`beauty`, `albedo`, `normal`, `depth`, `direct`, `indirect`)
- `GET /api/gpu/descriptor` — Packed `std430` GPU buffer sizes, strides, and counts
- `GET /api/gpu/wgsl` — Authoritative WebGPU/Vulkan WGSL path-tracer kernel from `render.GpuSceneKernelWgsl()`
- `GET /api/pick?x=<px>&y=<py>&attr=<name>` — Live `std.stage` provenance JSON (`primPath`, `materialSlug`, `winningLayer`, `winningArc`, radiance)

## Run & Verify

```sh
KUDA_BIN=/home/draco/work/kuda-vnext/dist/kuda
"$KUDA_BIN" check --no-cache examples/cgi_studio
"$KUDA_BIN" test examples/cgi_studio
"$KUDA_BIN" run examples/cgi_studio -- --selftest
"$KUDA_BIN" run examples/cgi_studio -- --serve 8080
```
