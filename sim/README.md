# `shimu.sim` — Deterministic Simulation Toolkit

`sim/` is part of **Layer 3 (Game & Simulation Toolkit)** in Shimu's [3-layer subsystem architecture](../docs/SUBSYSTEMS.md).

## Role & Boundaries

- First-class inside Shimu, **strictly capability-bounded** and **genre-agnostic**.
- Provides deterministic fixed-timestep simulation primitives, snapshot serialization, and fluid simulation (`sim/fluid`).
- **Import rule**: Layer 1 packages (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) must never import `shimu.sim`. This boundary is enforced automatically by `subsystemBoundaryCheck()` in `scripts/ci.kd`.
- Layer 3 packages may build freely on Layer 2 (`scene3d/`, `assetpipe/`, `det/`, `field/`) and Layer 1 neutral utilities (`bytes/`).

## Packages

- `sim/` (`shimu.sim`): core deterministic simulation step & snapshot helpers (`sim.kd`, `snapshot.kd`, `sim_test.kd`).
- `sim/fluid/` (`shimu.sim.fluid`): deterministic grid fluid solver (`fluid.kd`, `fluid_test.kd`).
