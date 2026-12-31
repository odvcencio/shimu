# Shimu Subsystem Boundaries

Shimu organizes its pure-Kuda packages into **three explicit architectural layers**.
Dependencies flow strictly downward from Layer 3 -> Layer 2 -> Layer 1 (and Layer 1 -> Layer 2 where neutral 3D/asset/deterministic primitives are needed).

## Layer 1 — Core Web, App, UI, Net, Slides, Desktop

Directories: `web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`, `cmd/shimu/`

- Pure-Kuda HTTP/2/TLS/networking, SSR/KDM splitting, reactive graphs, UI component registry, slide decks, native desktop host descriptors & lifecycle, neutral byte/image utilities (`bytes/imgdiff`), and the `shimu` CLI.
- **Hard rule**: Layer 1 packages (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) **must never import** any Layer 3 package:
  - `shimu.game`
  - `shimu.sim`
  - `shimu.physics`
  - `shimu.netplay`
  - `shimu.animation`
  - `shimu.audio` *(exception: `shimu.web.audio` is a Layer 1 Web Audio package)*
- Pure shared math needed by Layer 1 (such as RGBA8 image diffing) lives in Layer 1 (`shimu.bytes.imgdiff`) and is delegated to by Layer 3 wrappers (`shimu.game.prove.ComputeImageDiff`).

## Layer 2 — Unified 3D, Asset, and Deterministic Core

Directories: `scene3d/`, `assetpipe/`, `det/`, `field/`

- Shared, neutral primitives usable by both Layer 1 (e.g., WebGPU/CGI/3D web chrome, static asset builds) and Layer 3 (e.g., games, physics, replays).
- Covers 3D math, glTF/scene sync, mesh streaming, software rendering, deterministic fixed-point/PRNG helpers, spatial fields, and asset conditioning pipelines.

## Layer 3 — Game & Simulation Toolkit

Directories: `sim/`, `game/`, `physics/`, `netplay/`, `animation/`, `audio/`, `input/`

- First-class inside Shimu, strictly **capability-bounded** and **genre-agnostic**.
- Core simulation, entity, physics, animation, netplay, and audio packages declare zero ambient host capabilities (`allow = []`) and stay freestanding `--target=wasm32`-clean where applicable.
- Privileged OS integration is isolated to dedicated leaf subpackages with explicit `kuda.toml` capability manifests — for example, `input/sender/kuda.toml` isolates `/window:rw` (alongside `/net:rw`, `/clock:ro`). Root `kuda.toml` and Layer 1/2 packages must never grant `/window:*`.

## Automated CI Enforcement

`scripts/ci.kd` runs `subsystemBoundaryCheck()` during both `--source` and full CI runs:

1. **Import boundary check**: scans every `.kd` file under `web/`, `net/`, `ui/`, `slides/`, `desktop/`, and `bytes/` (ignoring line comments, block comments, and string literals) and fails if any `import` references `shimu.game`, `shimu.sim`, `shimu.physics`, `shimu.netplay`, `shimu.animation`, or `shimu.audio` (excluding `shimu.web.audio`).
2. **Capability isolation check**: verifies root `kuda.toml` does not grant `/window:` or `/gpu:`, verifies Layer 1/2 subpackage manifests do not grant `/window:`, and verifies `input/sender/kuda.toml` remains explicitly isolated with its `[capabilities]` declaration.
