# 5-tier `.kdm` auto-splitter (`shimu.web.split`)

Parses a single-file `.kdm` component and emits deterministic, capability-gated artifacts across five execution tiers. Used by `shimu split <file.kdm> [--out <dir>] [--json]` ([`cmd/shimu/split_cmd.kd`](../../cmd/shimu/split_cmd.kd)).

## Artifacts

`SplitArtifactRelPath(0..7)` emits seven files (default output directory `.split_out`):

| Index | Output path | Purpose |
| --- | --- | --- |
| 0 | `static_gen.kd` | Static markup (zero JS/Wasm budget enforced by `StaticTierZeroBudget`) |
| 1 | `server_gen.kd` | `@query` / `@action` / `@derive` RPC or zero-glue HTTP server (CSRF + RBAC) |
| 2 | `browser/island_gen.kd` | `@island` / `@live` / `@optimistic` compact client + `KDB1` reconciler |
| 3 | `wasm_gen.kd` | `@wasm` numeric/compute kernels |
| 4 | `stage_manifest_gen.kd` | `<Stage>` manifest declarations |
| 5 | `split_manifest.json` | JSON placement, edge graph, and byte-budget manifest |
| 6 | `graph_gen.kd` | Compiled `shimu.web.graph.Graph` + `ScopedHub` + `KDB1`/SSE engine |

## Key APIs

- `InitSplitPlan(plan, source_path)` and `SplitSource(source_path, src, plan) -> bool` parse up to `SPLIT_MAX_BLOCKS` (32) blocks across `SplitBlockKind` (`Static`, `Query`, `Action`, `Derive`, `Island`, `Live`, `Wasm`, `Stage`, `Optimistic`) and declarative reactive edges (`reads(...)`, `invalidates(...)`, `subscribes(...)`, `role(...)`, `for(...)`/`action(...)`).
- `EmitSplitArtifact(plan, src, idx, out) -> !usize` enforces `SplitPlanSafe`, `ReactiveSplitSafe`, and per-tier capability gates before invoking `EmitStaticGen`, `EmitServerGen`, `EmitIslandGen`, `EmitWasmGen`, `EmitStageManifestGen`, `FormatSplitManifestJSON`, or `EmitGraphGen`.
- Fail-closed guards: `CanEmitClientArtifact`, `SplitPlanSafe`, `ReactiveSplitSafe`, `OptimisticBindingSafe`, `InvalidationTargetValid`, `MayWriteClientFiles`, `HasServerOnlyCapFlag`, and `StaticTierZeroBudget`.

## Formal proofs and tests

Five SMT `verify` blocks in `split.kd` prove gate-predicate soundness over the boolean error flags (`CanEmitClientArtifact`, `SplitPlanSafe`, `MayWriteClientFiles`, `StaticTierZeroBudget`, `ReactiveSplitSafe`, `InvalidationTargetValid`, `OptimisticBindingSafe`). Parsing, lexical symbol scanning, transitive dependency resolution, cycle/capacity checks, legacy compatibility, and emitted server/client behavior are covered by unit and end-to-end tests in `web/split/split_test.kd` and `examples/reactive_kdm/`.

```sh
kuda verify web/split
kuda test web/split
kuda test cmd/shimu
```
