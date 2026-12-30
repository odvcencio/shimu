# Engine & Asset Pipeline

Shimu includes zero-allocation pure-Kuda packages for both runtime 3D simulation (`scene3d/*`, `sim/*`, `field`) and offline asset conditioning (`assetpipe/*`), driven from the CLI via `shimu assets build`.

## `shimu assets build`

Build deterministic, content-addressed game and web assets with zero heap allocation:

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

## Wave 4 Engine Packages

| Package | Purpose |
| --- | --- |
| `scene3d/ocean` | Phillips spectrum generator, multi-band Gerstner wave height/normal/Jacobian foam, iterative buoy query |
| `scene3d/terrain` | CDLOD quadtree heightfield patch selection, morph factor, bilinear height and central-difference normals |
| `scene3d/splat` | 3D Gaussian splats (DC + L1 SH), EWA 2D covariance projection, 4-pass LSD radix depth sort |
| `scene3d/gpucull` | Conservative Hi-Z depth pyramid, frustum/occlusion culling, 20-byte `DrawIndexedIndirect` encoder |
| `sim` + `sim/fluid` | Fixed-timestep accumulator, sorted command log, 2D/3D MAC grid advection and pressure projection |
| `field` | Trilinear sampling, divergence/curl, `i16` quantization, delta+RLE `KFLD` wire codec with CRC32 |

## `examples/ocean_world`

Run the end-to-end showcase combining all six Wave 4 subsystems and software-rasterizing a preview PNG via `web/imagepipe`:

```sh
kuda run examples/ocean_world
kuda test examples/ocean_world
```

The live pure-Kuda SSR route `/engine` (`site/pages/engine_demo.kd`) renders deterministic ocean, terrain, fluid, GPU culling, and DAG telemetry as inline SVGs with zero client-side script tags.
