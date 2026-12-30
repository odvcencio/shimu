# HTML-in-3D-Canvas (`shimu.web.canvas_html`)

Zero-alloc HTML UI parser, box layout engine, 3D ray-to-UV hit-tester (via `shimu.scene3d.picking`), and pure-Kuda RGBA8 rasterizer paired with a compact WebGL2 browser runtime supporting W3C HTML-in-Canvas (`<canvas content="drawable" layoutsubtree="true">`) and automatic fallback rendering.

## Native engine (`canvas_html.kd`)

- **Types:** `UiNode`, `CanvasUiTree`, `SurfaceQuad3D`, `SurfaceHit`.
- **Widgets:** `WIDGET_SECTION`, `WIDGET_DIV`, `WIDGET_H1`, `WIDGET_P`, `WIDGET_BUTTON`, `WIDGET_INPUT`, `WIDGET_OUTPUT`.
- **Pipeline:** `ResetTree(root_w, root_h, tree)` → `ParseUiHtml(html, root_w, root_h, tree)` → `ComputeBoxLayout(tree)` → `RasterizeSurfaceRGBA(tree, width, height, rgba)`.
- **3D hit-testing:** `UnitSurfaceQuad(z, half_w, half_h)` and `HitTestSurface3D(ndc_x, ndc_y, inv_view_proj, quad, has_occluder, occluder, tree) -> SurfaceHit` (respects closer 3D occluders).
- **Bounds:** `MAX_UI_NODES = 32`, `MAX_SURFACE_W = 512`, `MAX_SURFACE_H = 512`, `MAX_TEXT_LEN = 48`, `MAX_ID_LEN = 24`.

## Browser runtime (`browser/canvas_html.kd` → `canvas_html.js`)

Exports `mountHtmlIn3D(canvas, opts)` (**8,126 / 8,192 B**, compiled via `kuda build --target=browser --compact`). Uses `gl.texElementSubImage2D` / `gl.texElementImage2D` when W3C drawable canvas support is available, and falls back to the pure-Kuda RGBA8 texture + `/api/hit` raycaster otherwise.

See [`examples/html_in_3d`](../../examples/html_in_3d/README.md) for a runnable server demo.

## Formal proofs and tests

Four SMT `verify` blocks prove zero out-of-bounds RGBA8 writes (`PixelCoordInBounds`, `PixelSlotInBounds`), bounded UV-to-pixel mapping (`UvInUnitRange`, `ValidPixelIndex`), valid hit node indices (`HitNodeInBounds`), and overflow-free layout clamping (`AxisFit`).

```sh
kuda verify web/canvas_html
kuda test web/canvas_html
kuda run cmd/browser -- --check
```
