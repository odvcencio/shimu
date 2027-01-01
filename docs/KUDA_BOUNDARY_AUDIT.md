# Kuda v0.25.0 Boundary Audit (`scene3d/` & Layer 3)

**Branch:** `refactor/adr0017-scene3d-slim`  
**Base:** `origin/main` (`4545dd4`, ADR-0017 charter)  
**Compiler / stdlib inspected:** `kuda 0.25.0` (`/home/draco/work/kuda-vnext/stdlib/`)

This document audits every package under **Layer 2 `scene3d/`** and **Layer 3** (`game/`, `sim/`, `physics/`, `animation/`, `audio/`, `netplay/`, `input/`) against Kuda `v0.25.0` `std.*` modules, records exact line counts, documents real semantic mismatches that prevent blind delegation, and assigns a clear ownership recommendation per package.

---

## Executive Summary

| Layer / Root | Prod `.kd` LOC | Test `.kd` LOC | `.sel`/`.wgsl` LOC | Total LOC | Primary Disposition |
|---|---:|---:|---:|---:|---|
| `scene3d/` | 16,902 | 5,063 | 1,044 | 23,009 | Split: keep web/KST1/WebGPU chrome in Shimu, delegate math/scene sync to `std.*`, evaluate VFX/gameplay-3D for sibling engine module |
| `game/` | 5,986 | 1,428 | 0 | 7,414 | Candidate sibling game-engine module |
| `sim/` | 1,543 | 288 | 0 | 1,831 | Candidate sibling game-engine module |
| `physics/` | 3,623 | 616 | 0 | 4,239 | Candidate sibling game-engine module |
| `animation/` | 3,840 | 535 | 0 | 4,375 | Candidate sibling game-engine module |
| `audio/` | 3,587 | 948 | 0 | 4,535 | Candidate sibling game-engine module (keep `shimu.web.audio` in Layer 1) |
| `netplay/` | 2,470 | 325 | 0 | 2,795 | Candidate sibling game-engine module |
| `input/` | 1,931 | 371 | 0 | 2,302 | Candidate sibling game-engine module (keep pure wire `link`/`controller` accessible to `web/turns`) |
| **Grand Total** | **39,882** | **9,574** | **1,044** | **50,500** | |

*(Note: LOC figures reflect `origin/main` `4545dd4` prior to the `scene3d/transform` thinning described below, which trims `scene3d/transform/transform.kd` from 257 to 221 LOC by delegating quaternion/matrix math to `std.math3d`.)*

---

## Kuda `v0.25.0` `std.*` Inventory & Compatibility Findings

| Kuda `std.*` Module | Stdlib LOC | Actual Scope in `v0.25.0` | Drop-in Fit & Key Caveats |
|---|---:|---|---|
| `std.math3d` | 752 | Zero-import, freestanding `wasm32`-clean `Vec3f`, `Quat`, `Mat4f`, `AABB3f`, `Plane4f`, `Frustum6`, `Q16.16` fixed-point math, springs, sRGB helpers | **Drop-in fit** for `scene3d/transform` (applied in this PR). **Caveat:** `FrustumFromViewProj` extracts **OpenGL NDC `[-1, 1]`** (`near = row3 + row2`), whereas `scene3d/cull` uses **WebGPU NDC `[0, 1]`** (`near = row2`). Do not blindly replace `ExtractFrustum`. |
| `std.scene3d` | 1,255 | `SceneSyncHeader` (v2 wire), camera/transform/material/instance/mesh packers, CRC32C, `SceneEncodeMeshFrameV2` | Already delegated to by `scene3d/kgpu`, `scene3d/sync`, and `scene3d/streamdraw`. |
| `std.scene` | 493 | Layered scene edit composition (`Edit`, `Layer`, `Resolve`, `ResolveWeight`, `Validate`, `Changes`) | Complements `scene3d/` asset/composition tooling; distinct from Shimu's KST1 streaming frame encoder (`scene3d/stage`). |
| `std.stage` | 2,027 | Full layered USD-style stage composition (`StageLayer`, `FlatStage`, `CompNode`, `VariantSelect`, `ReferenceArc`) | Distinct from `shimu.scene3d.stage` (which is the compact KST1 browser frame wire codec). |
| `std.stage_time` | 756 | Rational `TimeCode`, `TimeSample<T>`, float/vec3/quat tracks | Candidate for future glTF/animation track unification; Shimu `animation/` currently uses flat `f32`/`f64` arrays. |
| `std.render.*` | 11 files (`envmap` 1,028, `pipeline` 1,824, `volume_transport` 1,852, plus `farm`, `gpu_scene`, `gpu_trace`, `guiding`, `inverse`, `pathtrace`, `restir`, `svgf`) | Full offline/GPU CGI path-tracing, ReSTIR, SVGF, envmap, and participating-media transport (`VolumeMedium`, `PhaseDraine`, `BlackbodyRgbACEScg`) | Too heavy/different API surface for Shimu's 0-import freestanding `wasm32` real-time uniform packers (`scene3d/volumetrics`, `scene3d/lightbake`). Keep Shimu's lightweight real-time helpers or evaluate future `std.render` split. |
| `std.textlayout.*` | 4 files (`layout` 3,532, `present` 1,548, `font_author`, `i18n`) | Full font parsing, shaping, bidi/i18n, glyph metrics, line layout, caret/hit-test | `scene3d/text` mirrors `std.textlayout` struct concepts for zero-alloc GPU MSDF billboard quad emission (582 LOC). Future option: consume `std.textlayout` metrics directly when freestanding budget allows. |
| `std.mtlx` | present | MaterialX 1.39.4 XML ↔ OpenPBR 1.1.1 (`std.selena.OpenPBRParams`) | Pairs with browser OpenPBR loader (`web/scene3d/browser/openpbr*`, out of scope for this lane). |
| `std.usda` | present | USDA layer parser/writer & track evaluation | Complements `std.stage`; no direct overlap with `scene3d/gltf`. |
| `std.water` | **absent** | **Does not exist** in Kuda `v0.25.0` `/stdlib/` | `scene3d/ocean` (Gerstner waves / Phillips spectrum / buoy query) must stay in Shimu or move to a sibling game-engine module. |
| `std.mesh` | 613 | **Post-quantum zero-trust UDP mesh networking** (X25519 + ML-KEM-768 + ML-DSA-65 + ChaCha20-Poly1305) | **Not a 3D triangle mesh library.** No overlap with `scene3d/mesh` or `scene3d/primitives`. |
| `std.space` | present | Zero-cost phantom-typed spaces (`Pos<World>`, `Pos<View>`, etc.) over `std.math3d` | Optional future ergonomics improvement; no code duplication today. |
| `std.keyframes` | 479 | Piecewise-linear unsigned integer controls (`Frame`, `Value <= 10000`) | Narrower than float/quat glTF/animation curves; not a drop-in replacement. |
| `std.color` | 723 | Spectral / ACES 2.0 / ACEScg / Rec.709 / sRGB transforms | Candidate reference for future color-grading unification (`scene3d/lookdev`, `scene3d/post`), though `f64` APIs differ from Shimu's `f32` uniform packers. |

---

## Changes Applied in This PR

1. **Delegated `scene3d/transform/transform.kd` to `std.math3d`:**
   - Replaced hand-rolled quaternion normalization, quaternion-to-matrix TRS composition, 4x4 matrix multiplication, point transform, and direction transform with `std.math3d` (`QuatIdentity`, `QuatNorm`, `Mat4FromTRS`, `Mat4Mul`, `Mat4TransformPoint`, `Mat4TransformDir`).
   - Preserved exact public API, `len2 <= 1e-12` identity fallback, negative error codes (`-1..-5`), zero-allocation behavior, and freestanding `--target=wasm32` compilation (verified: 18 KB `.wasm`, 3/3 tests, `lint --strict` clean).
   - Removed now-dead `tfSqrt` and `tfWriteIdentity` helpers.
2. **Kept `scene3d/cull/cull.kd` WebGPU `[0, 1]` frustum extraction intact:**
   - Verified `std.math3d.FrustumFromViewProj` uses OpenGL `[-1, 1]` near plane rather than WebGPU `[0, 1]` (`near = row2`), so delegating would silently break clip-space culling.
3. **Purged remaining Foundry/fighter-era names** in `scene3d/shaders/`, `scene3d/{post,lookdev,volumetrics}/`, `web/scene3d/`, and `web/devtools/` without changing any numeric wire contract.

---

## Per-Package Audit — Layer 2 (`scene3d/`)

**Legend:** `Shimu` = keep in Shimu (Layer 2 neutral web/3D/wire core) · `Delegate` = thin over Kuda `std.*` · `Engine` = candidate sibling game-engine module.

| Package | Prod `.kd` | Test `.kd` | Other | Total | Std Imports | Recommendation | Notes |
|---|---:|---:|---:|---:|---|---|---|
| `scene3d/bvh` | 505 | 141 | 0 | 646 | — | **Shimu** | Exact `SELENA_BVH` escape-index builder/refitter matching Kuda GPU layout (`docs/SELENA_BVH.md`). |
| `scene3d/camera` | 1,854 | 260 | 0 | 2,114 | — | **Engine** (split) | Orbit/cut/shake/director rigs are game-oriented; keep minimal view math in Shimu/WebGPU or delegate to `std.math3d.Mat4LookAt`. |
| `scene3d/capability` | 235 | 48 | 0 | 283 | — | **Shimu** | Runtime GPU capability negotiation for web chrome. |
| `scene3d/clientabi` | 246 | 73 | 0 | 319 | — | **Shimu** | Stable browser/WASM client ABI contract. |
| `scene3d/cull` | 251 | 89 | 0 | 340 | — | **Shimu / Partial Delegate** | WebGPU `[0, 1]` Gribb-Hartmann frustum (`std.math3d` is OpenGL `[-1, 1]`). If Kuda adds `FrustumFromViewProjWGPU`, delegate fully. |
| `scene3d/debugdraw` | 267 | 37 | 0 | 304 | — | **Engine** | Debug line/gizmo stream; useful for dev/games, not core web apps. |
| `scene3d/decals` | 273 | 124 | 0 | 397 | — | **Engine** | Decal projector pool for real-time 3D scenes/games. |
| `scene3d/destruct` | 616 | 136 | 0 | 752 | — | **Engine** | Destructible props & debris simulation. |
| `scene3d/fur` | 333 | 81 | 0 | 414 | — | **Engine** | Strand/shell fur generator for character rigs. |
| `scene3d/galaxy` | 152 | 0 | 0 | 152 | `std.math` | **Shimu** (demo/docs) | Procedural showcase data used by `site/`. |
| `scene3d/gltf` | 3,133 | 1,082 | 0 | 4,215 | — | **Shimu** | Zero-alloc freestanding glTF/GLB parser, skinning, morphs, sparse accessors. Core web 3D asset path; not covered by `std.usda`/`std.mtlx`. |
| `scene3d/gpucull` | 376 | 66 | 0 | 442 | — | **Shimu** | WebGPU indirect/frustum GPU culling descriptors. |
| `scene3d/graphhost` | 389 | 106 | 0 | 495 | — | **Shimu** | Selena pass-graph host runtime feeding `web/scene3d/selena_graph.mjs`. |
| `scene3d/harness` | 146 | 65 | 0 | 211 | — | **Shimu** | Test/verification harness for `scene3d`. |
| `scene3d/instance` | 82 | 0 | 0 | 82 | — | **Shimu** | Tiny upright/TRS instance row packer; keep zero-alloc signed-zero contract intact. |
| `scene3d/kgpu` | 23 | 0 | 0 | 23 | `std.scene3d` | **Delegate (done)** | Already a 23-line thin wrapper around `std.scene3d.SceneEncodeMeshFrameV2`. |
| `scene3d/lightbake` | 390 | 91 | 0 | 481 | — | **Engine / Future `std.render`** | Real-time AO baker built on `scene3d/bvh`; candidate for sibling engine or `std.render` bridge. |
| `scene3d/lighting` | 259 | 57 | 0 | 316 | — | **Shimu** | Light rig & uniform packing for WebGPU frame buffer. |
| `scene3d/lookdev` | 128 | 43 | 0 | 171 | — | **Shimu** | Neutral lighting mood presets (`MOOD_AMBER_STAGE`, etc.) matching `web/devtools`. |
| `scene3d/math` | 36 | 0 | 0 | 36 | — | **Shimu** | Minimal 36-LOC column-major byte packers for KSCN/WebGPU. |
| `scene3d/mesh` | 284 | 116 | 0 | 400 | — | **Shimu** | 3D mesh utilities (distinct from P2P crypto `std.mesh`). |
| `scene3d/meshstream` | 97 | 135 | 0 | 232 | — | **Shimu** | Progressive mesh streaming protocol. |
| `scene3d/ocean` | 245 | 58 | 0 | 303 | — | **Engine** | Gerstner/Phillips ocean surface; `std.water` does not exist in Kuda `v0.25.0`. |
| `scene3d/particles` | 484 | 308 | 0 | 792 | — | **Engine** (wire stays) | Particle/ribbon/decal pool math; keep ABI strides aligned with `web/scene3d/shaders.kd`. |
| `scene3d/picking` | 339 | 93 | 0 | 432 | — | **Shimu** | Ray picking for interactive web 3D viewports. |
| `scene3d/post` | 314 | 96 | 0 | 410 | — | **Shimu** | FXAA / `StageFilm` / `StageFloor` uniform packers matching `web/scene3d/shaders.kd`. |
| `scene3d/preview` | 373 | 78 | 0 | 451 | `std.wire` | **Shimu** | Wire-framed live 3D preview host. |
| `scene3d/primitives` | 403 | 115 | 0 | 518 | — | **Shimu** | Built-in procedural mesh primitives (distinct from P2P crypto `std.mesh`). |
| `scene3d/scene` | 59 | 0 | 0 | 59 | — | **Shimu** | Tiny procedural crystal geometry helper for `scene3d/sync`. |
| `scene3d/shaders` | 0 | 0 | 1,044 | 1,044 | — | **Shimu** | Selena `.sel` sources (`stage_film`, `stage_volume`, `sparks`, `stage_floor`, `stage_rays`, `surface_veins`, `fxaa_post`, `text_msdf`, `contact`, `vfx_selena`, `sample_*`). |
| `scene3d/softview` | 503 | 200 | 0 | 703 | — | **Shimu** | Software raster fallback when WebGPU is unavailable. |
| `scene3d/spatial` | 349 | 95 | 0 | 444 | — | **Shimu / Engine** | Spatial hash grid; neutral, useful in both picking/culling and physics/AI. |
| `scene3d/splat` | 263 | 74 | 0 | 337 | — | **Shimu** | Gaussian splat streaming/sorting for web viewports. |
| `scene3d/spline` | 238 | 57 | 0 | 295 | — | **Shimu / Engine** | Spline evaluation for cameras, paths, and animation curves. |
| `scene3d/stage` | 858 | 476 | 0 | 1,334 | `std.core` | **Shimu** | KST1 compact frame wire encoder (distinct from USD-style `std.stage`). |
| `scene3d/streamdraw` | 206 | 141 | 0 | 347 | `std.scene3d` | **Delegate (done)** | Streams draw commands over `std.scene3d`. |
| `scene3d/sync` | 79 | 0 | 0 | 79 | `std.scene3d` | **Delegate (done)** | Thin wrapper over `std.scene3d.SceneBeginMeshWire`/`SceneSealWire`. |
| `scene3d/terrain` | 219 | 73 | 0 | 292 | — | **Engine** | Heightmap terrain generator/sampler. |
| `scene3d/text` | 582 | 140 | 0 | 722 | — | **Shimu / Future Delegate** | Zero-alloc GPU MSDF quad emitter mirroring `std.textlayout` metrics. |
| `scene3d/transform` | 257→221 | 91 | 0 | 348→312 | `std.math3d` | **Delegate (done)** | Thinned in this PR onto `std.math3d`; remains freestanding `wasm32`-clean. |
| `scene3d/vfx` | 728 | 142 | 0 | 870 | — | **Engine** | Trails, impact bursts, and combat/action VFX state machines. |
| `scene3d/volumetrics` | 328 | 76 | 0 | 404 | — | **Shimu / Future `std.render`** | Lightweight 8-zone real-time uniform packer (`PhaseHG` + `VolumeComposite`), much smaller than `std.render.volume_transport` (1,852 LOC). |

---

## Per-Package Audit — Layer 3 (Staged for Sibling Game-Engine Module)

Per ADR-0017, Layer 1 (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) already enforces zero imports from Layer 3 (except `shimu.web.audio` and pure zero-cap wire/pad helpers `shimu.input.{link,controller}`). None of these packages overlap Kuda `v0.25.0` `std.*` beyond scalar/math primitives (`std.math3d` `Q16.16` fixed-point math could replace duplicate fixed-point helpers in a future sibling extraction pass).

| Root / Package | Prod `.kd` | Test `.kd` | Total | Std Imports | Recommendation | Notes |
|---|---:|---:|---:|---|---|---|
| `game/ai` | 861 | 129 | 990 | — | **Engine** | Opponent/agent AI decision graphs. |
| `game/clock` | 336 | 130 | 466 | — | **Engine** | Fixed-timestep simulation clock & frame pacing. |
| `game/entity` | 740 | 145 | 885 | — | **Engine** | Entity registry & component pools. |
| `game/feel` | 172 | 43 | 215 | — | **Engine** | Game-feel helpers (hitstop/shake/timers). |
| `game/flow` | 335 | 68 | 403 | — | **Engine** | Match/mode state machine flow. |
| `game/focus` | 155 | 68 | 223 | — | **Engine** | Target focus / lock-on logic. |
| `game/navmesh` | 845 | 136 | 981 | — | **Engine** | Navmesh pathfinding & RVO avoidance. |
| `game/netsync` | 594 | 72 | 666 | — | **Engine** | Game-level rollback/snapshot glue. |
| `game/prove` | 311 | 125 | 436 | — | **Engine** | Deterministic replay proof harness (already delegates RGBA8 diff to `shimu.bytes.imgdiff`). |
| `game/replay` | 172 | 76 | 248 | — | **Engine** | Input/state replay tape storage & playback. |
| `game/runtime` | 82 | 69 | 151 | — | **Engine** | Game loop runtime glue. |
| `game/settings` | 293 | 69 | 362 | — | **Engine** | Game settings schema & serialization. |
| `game/state` | 481 | 137 | 618 | — | **Engine** | Snapshot/restore game state containers. |
| `game/storage` | 310 | 90 | 400 | — | **Engine** | Save-slot persistence adapter. |
| `game/teamai` | 299 | 71 | 370 | — | **Engine** | Team coordination AI. |
| `sim` | 467 | 97 | 564 | `std.wire` | **Engine** | Deterministic simulation wire/core. |
| `sim/fluid` | 1,076 | 191 | 1,267 | — | **Engine** | Real-time fluid solver. |
| `physics/cloth` | 249 | 184 | 433 | — | **Engine** | Verlet/constraint cloth solver. |
| `physics/contact` | 260 | 0 | 260 | `std.sci` | **Engine** | Contact manifold generation/resolution. |
| `physics/impact` | 449 | 0 | 449 | — | **Engine** | Impulse/impact response helpers. |
| `physics/mount` | 103 | 106 | 209 | — | **Engine** | Rigid/socket mounting constraints. |
| `physics/query` | 569 | 91 | 660 | — | **Engine** | Raycast/sweep/trigger queries. |
| `physics/world` | 1,993 | 235 | 2,228 | — | **Engine** | Rigid-body physics world & character controller. |
| `animation/blend` | 208 | 0 | 208 | `std.sci` | **Engine** | Pose blending (future candidate: `std.stage_time` tracks). |
| `animation/graph` | 2,196 | 366 | 2,562 | — | **Engine** | AnimGraph FK/IK/aim composer. |
| `animation/reach` | 403 | 0 | 403 | — | **Engine** | Reach/IK constraints. |
| `animation/rotation` | 101 | 0 | 101 | — | **Engine** | Rotation utilities (candidate to thin onto `std.math3d` `Quat*` during extraction). |
| `animation/secondary` | 848 | 169 | 1,017 | — | **Engine** | Secondary motion / spring chains / recoil (candidate: `std.math3d.SpringStepF32`). |
| `animation/support` | 84 | 0 | 84 | — | **Engine** | Foot-lock / support contacts. |
| `audio/flac` | 660 | 205 | 865 | — | **Engine / Future `std.media`** | Pure-Kuda FLAC decoder. |
| `audio/levels` | 130 | 77 | 207 | — | **Engine** | Loudness/metering utilities. |
| `audio/mixer` | 492 | 127 | 619 | — | **Engine** | Multi-bus real-time audio mixer. |
| `audio/playback` | 77 | 139 | 216 | — | **Engine** | Playback voice scheduler. |
| `audio/score` | 447 | 108 | 555 | — | **Engine** | Score/sequencer driver. |
| `audio/spatial` | 287 | 49 | 336 | — | **Engine** | 3D spatial attenuation/panning. |
| `audio/synth` | 1,051 | 173 | 1,224 | — | **Engine** | Procedural synthesizer DSP. |
| `audio/wav` | 443 | 70 | 513 | `std.math` | **Engine / Future `std.media`** | Pure-Kuda WAV reader/writer. |
| `netplay` | 2,470 | 325 | 2,795 | — | **Engine** | Rollback netcode, relay, WebRTC signaling. |
| `input/actions` | 669 | 204 | 873 | — | **Engine** | Action binding map & replay tape. |
| `input/controller` | 106 | 45 | 151 | — | **Shimu (shared wire)** | Pure zero-cap controller struct permitted in Layer 1 `web/turns`. |
| `input/device` | 135 | 0 | 135 | — | **Engine** | Input device abstraction. |
| `input/gamepad` | 348 | 77 | 425 | — | **Engine** | Gamepad mapping/deadzones. |
| `input/gesture` | 54 | 0 | 54 | — | **Engine** | Input gesture recognizer. |
| `input/link` | 151 | 45 | 196 | — | **Shimu (shared wire)** | Pure zero-cap wire codec permitted in Layer 1 `web/turns`. |
| `input/prompt` | 268 | 0 | 268 | — | **Engine** | Glyph/button prompt lookup. |
| `input/release` | 43 | 0 | 43 | — | **Engine** | Release-trigger helper. |
| `input/sender` | 157 | 0 | 157 | — | **Engine (cap-isolated)** | Isolates `/window:rw`, `/net:rw`, `/clock:ro` via `input/sender/kuda.toml`. |

---

## Follow-Up Recommendations

1. **Kuda upstream enhancement:** Add `FrustumFromViewProjWGPU` (WebGPU `[0, 1]` near plane `row2`) to `std.math3d` so `scene3d/cull` can drop its duplicate extraction math.
2. **Sibling game-engine extraction:** Extracting `game/`, `sim/`, `physics/`, `animation/`, `audio/` (excluding `web/audio`), `netplay/`, `input/` (keeping `link`/`controller` wire types), plus `scene3d/{camera,debugdraw,decals,destruct,fur,ocean,particles,terrain,vfx}` removes ~27–28k LOC of non-web code from Shimu while keeping `web/`, `net/`, `ui/`, `slides/`, `desktop/`, and core `scene3d/` lean.
3. **Math unification during extraction:** Delegate `animation/rotation` and `animation/secondary` scalar spring/quaternion helpers to `std.math3d` once those packages move.
