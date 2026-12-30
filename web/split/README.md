# 5-tier `.kdm` auto-splitter (`shimu.web.split`)

Parses a single-file `.kdm` component and emits deterministic, capability-gated artifacts across five execution tiers. Used by `shimu split <file.kdm> [--out <dir>] [--json]` ([`cmd/shimu/split_cmd.kd`](../../cmd/shimu/split_cmd.kd)).

## Artifacts

`SplitArtifactRelPath(0..6)` emits six files (default output directory `.split_out`):

| Index | Output path | Purpose |
| --- | --- | --- |
| 0 | `static_gen.kd` | Static markup (zero JS/Wasm budget enforced by `StaticTierZeroBudget`) |
| 1 | `server_gen.kd` | `@query` / `@action` / server-only logic |
| 2 | `browser/island_gen.kd` | `@island` client handlers |
| 3 | `wasm_gen.kd` | `@wasm` numeric/compute kernels |
| 4 | `stage_manifest_gen.kd` | `<Stage>` manifest declarations |
| 5 | `split_manifest.json` | JSON placement and byte-budget manifest |

## Key APIs

- `InitSplitPlan(plan, source_path)` and `SplitSource(source_path, src, plan) -> bool` parse up to `SPLIT_MAX_BLOCKS` (32) blocks across `SplitBlockKind` (`Static`, `Query`, `Action`, `Derive`, `Island`, `Live`, `Wasm`, `Stage`).
- `EmitSplitArtifact(plan, src, idx, out) -> !usize` enforces `SplitPlanSafe` and per-tier capability gates before invoking `EmitStaticGen`, `EmitServerGen`, `EmitIslandGen`, `EmitWasmGen`, `EmitStageManifestGen`, or `FormatSplitManifestJSON`.
- Fail-closed guards: `CanEmitClientArtifact`, `SplitPlanSafe`, `MayWriteClientFiles`, `HasServerOnlyCapFlag`, and `StaticTierZeroBudget`.

## Formal proofs and tests

Three SMT `verify` blocks in `split.kd` prove that server-only capabilities, leaked server symbols, truncation, syntax errors, or placement failures block client artifact emission, and that `Static` enforces 0 B JS / 0 B Wasm.

```sh
kuda verify web/split
kuda test web/split
kuda test cmd/shimu
```
