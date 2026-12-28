# Scene3D and WebGPU

Shimu compiles procedural 3D scenes into freestanding WebAssembly modules with **zero WASI or libc imports**. The browser replays packed instance matrices or KGPU v2 binary command buffers through WebGPU with a Canvas2D fallback.

## Scene3D package map

| Module | Role |
| --- | --- |
| `shimu.scene3d.math` | Deterministic freestanding vector and matrix math |
| `shimu.scene3d.scene` | Typed scene graph and `@wire` KSCN snapshot encoding |
| `shimu.scene3d.sync` | Revision-checked server-to-client scene synchronization |
| `shimu.scene3d.kgpu` | KGPU v2 binary render-command encoder |
| `shimu.scene3d.instance` | 16-float transform and 20-float tinted instance packers |
| `shimu.scene3d.galaxy` | Procedural Andromeda (M31) spiral galaxy emitter |

## Pack a 20-float GPU instance

`shimu.scene3d.instance` writes column-major transforms directly into a reusable `[]mut f32` row and returns `false` without modifying a short buffer:

```kuda
import (
    shimu.scene3d.instance
)

func pack(row: []mut f32) -> bool {
    let tint: [4]f64 = [0.96, 0.65, 0.14, 1.0]
    return instance.WriteInstance(
        row, 2.0, 0.0, 3.0,
        1.0, 1.0, 1.0,
        0.0, 1.0, 0.0, 1.0,
        tint,
    )
}
```

Use `WriteTransform` for 16 floats (scale, Z roll, X tilt, Y turn, translation), `WriteInstance` for 20 floats with normalized RGBA, or `WriteUpright` for shared Y-axis quaternion bases with RGB in `[0, 255]`.

## Procedural Andromeda galaxy

`galaxy.DefaultConfig()` produces 640 instances (96 core, 384 spiral disk, 160 halo = 12,800 `f32` values). Export `galaxy_init`, `galaxy_step`, and `galaxy_read` with `--target=wasm32`, and see it running live on the [Scene3D showcase](/scene3d).
