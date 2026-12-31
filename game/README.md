# `shimu.game` — Game & Interactive Runtime Toolkit

`game/` is part of **Layer 3 (Game & Simulation Toolkit)** in Shimu's [3-layer subsystem architecture](../docs/SUBSYSTEMS.md).

## Role & Boundaries

- First-class inside Shimu, **strictly capability-bounded** and **genre-agnostic**.
- Provides reusable fixed-timestep loops, entity management, input focus, flow/state machines, AI/navigation, replay tapes, net sync, settings, storage, feel/juice helpers, and deterministic parity/budget verification.
- **Import rule**: Layer 1 packages (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) must never import `shimu.game`. This boundary is enforced automatically by `subsystemBoundaryCheck()` in `scripts/ci.kd`.
- Pure RGBA8 image-diff math (`ImageDiffMetrics`, `ComputeImageDiff`) lives in the neutral zero-capability Layer 1 package [`bytes/imgdiff`](../bytes/imgdiff/imgdiff.kd) so `web/visual` can consume it without importing `game/prove`. `game/prove/diff.kd` remains as a thin delegating wrapper for backward compatibility with existing callers (including `scene3d/harness`).

## Packages

- `game/ai` — steering/decision helpers
- `game/clock` — deterministic frame/fixed-tick clocks
- `game/entity` — fixed-capacity entity pools
- `game/feel` — hitstop, shake, and easing helpers
- `game/flow` — scene/mode flow transitions
- `game/focus` — keyboard/gamepad focus navigation (wasm32-clean)
- `game/navmesh` — navmesh pathing and RVO avoidance
- `game/netsync` — snapshot/delta sync helpers
- `game/prove` — deterministic parity tapes, frame-time budget tracker, and `ComputeImageDiff` wrapper over `shimu.bytes.imgdiff`
- `game/replay` — deterministic input replay tapes
- `game/runtime` — fixed-timestep game loop runtime (wasm32-clean)
- `game/settings` — validated settings codecs
- `game/state` — game state helpers
- `game/storage` — bounded persistence helpers
- `game/teamai` — squad/team coordination helpers
