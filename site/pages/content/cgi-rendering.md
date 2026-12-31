# CGI rendering, HTML-in-3D & SHRP replay

Shimu pairs Kuda's native **`std.render`** path-tracing engine (`kuda 0.23.0`) with thin, zero-duplication web-chrome packages for interactive viewports, glTF 2.0 PBR scene loading (`web/cgi/gltf_bridge.kd`), interactive 3D transform gizmos (`/api/cgi/transform`), capability-isolated Vulkan compute workers (`web/cgi/gpuworker`), depth-tested HTML-in-3D surfaces, and deterministic **`SHRP`** time-travel debugging.

Try the live frontier pages right on this site: [`/cgi`](/cgi), [`/html-in-3d`](/html-in-3d), and [`/kdb`](/kdb).

> **Honest texture-sampling note:** `shimu.web.cgi` preserves glTF 2.0 vertex UVs inside `std.selena.BlasMesh` (reported accurately in `PickResult.uv`) and decodes embedded PNG `baseColorTexture` buffers via `shimu.web.imagepipe` to modulate `baseColorFactor` by the linear-space average (`"textureSampling":"factor-modulated-average"`). Per-texel UV sampling inside `std.render.StudioMaterial` is tracked for Kuda `v0.24.0`.

Every documentation route stays strictly script-free. Interactive demos load only their own compact browser modules.

## Architecture boundary

Shimu is strictly the **web chrome and delivery layer**. All physically based light transport, BVH construction, OpenPBR evaluation, volume tracking, guiding, and denoising live inside Kuda's standard library — Shimu consumes them directly without reimplementing renderer math.

| Layer | Package / Module | Responsibility |
| --- | --- | --- |
| Kuda (`std.render`) | `envmap` | Equirectangular environment map sampling, half-texel orientation parity, Nishita sky |
| Kuda (`std.render`) | `volume_transport` | `KVG1` delta/ratio tracking, Draine phase sampling, two-level 3D DDA edge-strip quadrature, random-walk SSS |
| Kuda (`std.render`) | `guiding` | Adaptive SD-Tree path guiding with cell-interior clamping and ACEScg/Rec.709 optical post contract |
| Kuda (`std.render`) | `gpu_scene` | `std430` scene packing (64 B area lights), DAG-safe BVH validation, cancellation-free GGX, validated WGSL compute kernel |
| Kuda (`std.render`) | `pipeline` | Progressive tile/frame driver, AOV planar staging, A-Trous denoising, 6-part OpenEXR 2.0+ export, `std.stage` provenance pick |
| Shimu (web chrome) | `web/cgi` | `@fsm` session state machine, tile streaming wrapper, AOV/tone-map/EV controls, EXR & WGSL delivery, provenance pick JSON |
| Shimu (web chrome) | `examples/cgi_studio` | Interactive CGI Studio web server demonstrating `web/cgi` end to end |
| Shimu (web chrome) | `web/canvas_html` | W3C HTML-in-Canvas (`<canvas content="drawable" layoutsubtree="true">`) + pure-Kuda RGBA8 fallback and 3D raycast picking (`canvas_html.js`, 8,126 / 8,192 B) |
| Shimu (web chrome) | `web/replay` | SHA-256 hash-chained, CRC-checked `SHRP` binary execution traces (magic `0x50524853`, v1) and `shimu replay` scrubber |

## Verified Kuda `#511` metrics

All numbers below come directly from the Kuda `#511` verification suite (`test_kudac_cgi_frontier.kd`, standalone numerical harnesses, and Naga `29.0.3`):

| Subsystem | Metric | Verified result |
| --- | --- | --- |
| GGX minimum roughness (`r = 0.02`) | White-metal furnace (4,096 spp) | CPU **`0.9994`** (`0.999401`) / pure-`f32` WGSL **`0.9997`** (`0.999650`), peak **`1,989,436.875`** (analytic `~1,989,436.79`) |
| GPU compute kernel | Naga `29.0.3` WGSL validation | **`27,791 B`** (`752` lines), `Validation successful` |
| SD-Tree path guiding | Guided vs unguided parity | **`relDiff = 0.000073`** (`0.700000` vs `0.699949`); variance `737.46 < 4,422.74` |
| Adaptive + A-Trous denoiser | MSE & SSIM improvement | MSE **`0.229 -> 0.0078`** (`0.228944 -> 0.007798`), SSIM **`0.217657 -> 0.715474`**, `flatStop = 4/32` vs `noisyStop = 32` |
| `KVG1` delta & ratio tracking | Homogeneous + edge-strip DDA | `ratioTr = 0.361766` (exact `0.367879`), `deltaEscape = 0.376953`, `draineInt = 0.996875`, Newton-bisection PDF `relErr = 0.000000` |
| Multi-part OpenEXR 2.0+ | Planar AOV export | **`6` parts**, `16,096 B` sample output, overflow-guarded staging |
| `std.stage` provenance pick | `PickPixelWithAttr` | `/Set/Hero[session:override]` |
| EnvMap & Nishita sky | PDF & normalization parity | `integral = 1.000000`, `maxPdfParityErr = 0.000000`, `256/256` valid samples |
| Random-walk SSS | Shutter-interpolated exits | `exits = 128/128`, opaque bleed `opqR = 0.000000` |
| BVH & area-light occlusion | One-sided backface handling | Blocks shadow & continuation rays with `(0, 0, 0)` backface emission (zero light leak); rejects DAGs, unreachable nodes, and depth `>= 32` |

## Interactive HTML-in-3D integration

Mount live HTML inside a hardware depth-tested WebGL2 canvas using `shimu.web.canvas_html` (`examples/html_in_3d`). When W3C drawable canvas support (`texElementSubImage2D` / `texElementImage2D`) is unavailable, `mountHtmlIn3D` automatically falls back to the pure-Kuda RGBA8 rasterizer (`/api/surface.rgba`) and occluder-aware 3D raycast picking (`/api/hit`):

```html
<figure class="slides-html-in-3d" data-shimu-component="html-in-3d">
  <canvas class="slides-html-in-3d-canvas" width="512" height="320"
          content="drawable" layoutsubtree="true"
          data-fallback-url="/api/surface.rgba"
          data-hit-url="/api/hit"
          data-rot-y="0.22"
          aria-label="HTML-in-3D canvas surface">
    <section id="surface" drawable="true" data-shimu-3d-surface="1"
             class="slides-html-in-3d-surface">
      Depth-tested HUD inside WebGL2
    </section>
  </canvas>
  <noscript>Interactive 3D HTML surface requires WebGL2.</noscript>
</figure>
```

Four SMT `verify` blocks in `web/canvas_html` prove bounded RGBA8 writes (`PixelCoordInBounds`, `PixelSlotInBounds`), safe UV-to-pixel indexing (`UvInUnitRange`, `ValidPixelIndex`), valid hit node indices (`HitNodeInBounds`), and overflow-free box layout (`AxisFit`).

## `SHRP` time-travel debugging

`shimu.web.replay` records bounded execution traces (`MAX_RECORDS = 32`, `MAX_PAYLOAD_LEN = 1024`, `SHRP_MAX_ENCODED_LEN = 34352`) covering HTTP requests, DeltaDB mutations, KDB1/KSTG frames, stage inputs, and Kuda `--tape` markers. Every record is CRC-checked and SHA-256 hash-chained; any mismatch transitions the `@fsm` fail-closed to `Diverged`.

Verify and scrub traces directly from the CLI:

```sh
shimu replay verify trace.shrp
shimu replay scrub trace.shrp --seq 12
```

Verify the protocol and SMT proofs:

```sh
kuda verify --protocol web/replay/replay.protocol web/replay
kuda test web/replay
```

## Slide deck directives

`shimu.slides.render` ships three CSP-safe, zero-inline-script expressive directives wired to `web/cgi`, `web/replay`, and `web/canvas_html`. All titles, labels, and URLs are validated and escaped; numeric bounds (`exposure`, `spp`, `seq`, `width`, `height`, `rot-y`) are clamped to match the native engines:

````markdown
:::cgi-showcase{title="Hero frame" endpoint="/api/cgi" exr-url="/api/cgi/frame.exr" pick-url="/api/cgi/pick" wgsl-url="/api/cgi/kernel.wgsl" aov="beauty" tonemap="aces2" exposure="0.0" spp="32"}
ACEScg path-traced studio frame with 6-part OpenEXR export.
:::

:::shrp-debugger{title="Frame replay" trace="/api/replay/trace.shrp" seq="8" max-seq="16" state="verified"}
SHA-256 hash-chained execution trace (`SHRP` v1).
:::

:::html-in-3d{title="Viewport HUD" surface-id="cgi_hud" fallback-url="/api/surface.rgba" hit-url="/api/hit" width="512" height="320" rot-y="0.22"}
Depth-tested HTML surface paired with pure-Kuda RGBA8 fallback.
:::
````

Unsafe URL schemes (`javascript:`, `data:`, protocol-relative `//...`, or `..` traversals) are rejected fail-closed before emitting any attribute.

## Running verification

```sh
kuda verify web/canvas_html
kuda test web/canvas_html
kuda verify --protocol web/replay/replay.protocol web/replay
kuda test web/replay
kuda test slides/render
kuda test site/pages
```
