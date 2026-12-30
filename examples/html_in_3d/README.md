# HTML-in-3D WebGL2 Example

Interactive demo mounting live HTML inside a depth-tested WebGL2 scene using [`shimu.web.canvas_html`](../../web/canvas_html/README.md) (`canvas_html.js`, **8,126 / 8,192 B**). Uses zero floating `position:absolute` HTML overlays, zero CSS3D `matrix3d` divs, and zero SVG `foreignObject` hacks.

## How it works

1. **W3C HTML-in-Canvas path:** Renders `<canvas id="stage" content="drawable" layoutsubtree="true">` containing `<section id="surface" drawable data-shimu-3d-surface="1">` via `mountHtmlIn3D` (`gl.texElementSubImage2D` / `gl.texElementImage2D`) with hardware `gl.DEPTH_TEST` occlusion and exact MVP-derived element geometry.
2. **Pure-Kuda fallback path:** Serves a 192×168 RGBA8 texture (`SURFACE_RGBA_LEN = 129024`) from `ParseUiHtml` → `ComputeBoxLayout` → `RasterizeSurfaceRGBA` at `/api/surface.rgba` and performs occluder-aware 3D raycast picking (`HitTestSurface3D`) at `/api/hit`.

## Test

The test suite verifies bundle size (`<= 8,192 B`), anti-fake rules, live Chrome 156 W3C mode (exact MVP corner alignment, occluder blocking, and physical click), and fallback RGBA/raycast mode:

```sh
kuda test examples/html_in_3d
kuda test web/browsertest
```

Chrome CDP tests skip cleanly when no executable Chrome binary is present.
