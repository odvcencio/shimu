# Stages, simulation & assets

Shimu renders interactive 3D and simulation surfaces through declarative `.kdm` **`@stage` / `<Stage>`** elements backed by composable, zero-allocation pure-Kuda packages (`scene3d/*`, `sim/*`, `field`, and `assetpipe/*`) and the offline `shimu assets build` pipeline.

For a standalone WebGPU page with embedded shaders, build the [Selena rosette](/docs/selena-graph). Use the [stage API](/docs/api/web/stage) when embedding a surface into a page.

## Declarative `<Stage>` in `.kdm`

Embed a progressive WebGPU stage directly inside a `.kdm` component:

```kdm
<Stage name="ocean" shader="shaders/ocean.sel" sim="sim/fluid" assets="dist/assets/manifest.json" width="960" height="540" label="Ocean wave simulation" />
```

During compilation, `shimu` validates the stage identifier and safe relative paths, registers the stage in generated `pages/stage_gen.kd` (`StageCount()`, `StageName(i)`, `StageShader(i)`, `StageSim(i)`, `StageAssets(i)`, `StageHostModule()` pointing to `/_shimu/client/scene_host.mjs`), and rewrites the element into progressive HTML5 with full escaping:

```html
<figure class="shimu-stage" data-shimu-stage="ocean" data-shimu-shader="shaders/ocean.sel" data-shimu-sim="sim/fluid" data-shimu-assets="dist/assets/manifest.json">
  <canvas width="960" height="540" aria-label="Ocean wave simulation"></canvas>
  <noscript>Interactive stage requires WebGPU.</noscript>
</figure>
```

Pages that do not declare a `<Stage>` or `@stage` emit zero stage runtime code.

The unified stage contract and browser runtime live in `web/stage/` (`stage.kd`, `stage.protocol`, and `web/stage/browser/stage_runtime.kd` compiled to `web/stage/stage_runtime.js` via `kuda run cmd/browser`).

## `shimu assets build`

Build deterministic, content-addressed assets with zero heap allocation:

```sh
shimu assets build [--in <dir>] [--out <dir>] [--format bc1|bc7|etc2] [--simplify <ratio>] [--check]
```

| Stage | Package | Output / Artifact |
| --- | --- | --- |
| Incremental DAG | `shimu.assetpipe.dag` | `dag.cache` (SHA-256 stage + upstream keys; skips clean rebuilds; `--check` fails non-zero when stale) |
| Block Texture Codec | `shimu.assetpipe.bcn` | `albedo.bc1`, `albedo.bc7`, or `albedo.etc2` |
| Mesh Simplification | `shimu.assetpipe.meshsimplify` | `terrain.mesh` (`KMSH` binary, QEM edge collapse preserving 2-manifold valence `<= 2`) |
| Navmesh Bake | `shimu.assetpipe.navbake` | Walkability raster, convex quad navmesh, A\* route check |
| Octahedral Impostors | `shimu.assetpipe.impostor` | Hemisphere atlas metadata and bilinear frame blending |
| World Streaming | `shimu.assetpipe.worldstream` | `world.kwld` (`KWLD` chunk manifest with IEEE CRC32) |

Every run emits a deterministic `manifest.json` summarizing digests, artifact sizes, triangle counts, navmesh polygons, impostor grid dimensions, and `world.kwld` validation status.

## Composable simulation & scene packages

| Package | Purpose |
| --- | --- |
| `scene3d/ocean` | Phillips spectrum generator, multi-band Gerstner wave height/normal/Jacobian foam, iterative buoy query |
| `scene3d/terrain` | CDLOD quadtree heightfield patch selection, morph factor, bilinear height and central-difference normals |
| `scene3d/splat` | 3D Gaussian splats (DC + L1 SH), EWA 2D covariance projection, 4-pass LSD radix depth sort |
| `scene3d/gpucull` | Conservative Hi-Z depth pyramid, frustum/occlusion culling, 20-byte `DrawIndexedIndirect` encoder |
| `sim` + `sim/fluid` | Fixed-timestep accumulator, sorted command log, 2D/3D MAC grid advection and pressure projection |
| `field` | Trilinear sampling, divergence/curl, `i16` quantization, delta+RLE `KFLD` wire codec with CRC32 |

## `examples/ocean_world`

Run the end-to-end showcase combining all six simulation and scene packages with a software-rasterized preview via `web/imagepipe`:

```sh
kuda run examples/ocean_world
kuda test examples/ocean_world
```
