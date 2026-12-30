# Reactive DAG & PGWire group-commit (`shimu.web.graph`)

Zero-alloc reactive dependency graph (`graph.kd`) and atomic DeltaDB PGWire v3 group-commit batch pipeline (`batch.kd`). Compiles source keys/tables, cached queries, derived nodes, and scoped KDB1 view sinks with static cycle rejection.

## Core APIs

### Reactive DAG (`graph.kd`)
- **`Graph`:** `Init`, `FindNode`, `AddSourceKey`, `AddSourceTable`, `AddQueryNode`, `AddDerivedNode`, `AddViewSink`, `AddEdge`, `Compile`, `SeedValue`, `NodeValue`, `IsQueryValid`.
- **`ScopedHub`:** `Init`, `Subscribe`, `Unsubscribe`, `RecordDroppedRev`, `AllowsSink`, `MatchesSink`, `MatchesSinkKeys`, `LastFrame`.
- **Mutations & propagation:** `NewKvSet`, `NewKvDel`, `NewSqlExec`, `PropagateCommitted`, `CommitAndPropagate`.
- **`PropState` (`@fsm`):** Guards transition ordering and prevents broadcast on persist failure or zero dirty sinks.
- **Bounds:** `MAX_NODES = 32`, `MAX_EDGES = 64`, `MAX_PARENTS = 8`, `MAX_SCOPED_SUBS = 16`, `MAX_BATCH_OPS = 32`.

### Atomic group-commit (`batch.kd`)
- **`GroupCommitBatch(cfg, ops)` / `GroupCommitBatchDetailed(cfg, ops)`:** Executes batched mutations inside a single PGWire v3 `BEGIN`…`COMMIT` transaction with automatic rollback on failure.
- **`RespPipelineBatch(cfg, ops)`:** Pipelined RESP encoding/decoding (`EncodeRespPipeline`, `RespParseNext`).
- **`PropagateBatchValues` / `PropagateBatchCommitted` / `CommitBatchAndPropagate`:** Atomically propagates committed batch deltas through the DAG and `ScopedHub`.
- **Measured throughput (`bench/fullstack`):** **6,133 mut/s** (group-commit) vs **312 mut/s** (single-op) = **19.7×** improvement.

## Formal proofs and tests

`graph.protocol` checks `CommitAndPropagate` (`persist` → `invalidate` → `recompute` → optional `broadcastKdb`) across **15 reachable states**. Ten SMT `verify` blocks (6 in `graph.kd`, 4 in `batch.kd`) prove capacity bounds, revision monotonicity, batch rollback, zero-broadcast guarantees, RESP buffer bounds, and tenant/role scope guards.

```sh
kuda verify --protocol web/graph/graph.protocol web/graph
kuda test web/graph
```
