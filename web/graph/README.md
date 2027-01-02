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

## Subscribe to embedded commits

Use `watch` for an app that needs two independent stores or a feed of
committed changes. Existing `@store embedded` apps can keep using DeltaDB
v0.9.0. The opt-in packages `web/store/owned` and `web/graph/watch` need
the newer DeltaDB APIs `TryOpenMemory`, `SubscribeCommitted`,
`ReadCommitted`, `ReadChanges`, and `CheckpointAt`.
Until those APIs ship, configure the local checkout for both the splitter
and the generated server. Run this from the Shimu checkout.

```sh
export KUDA_REPLACE="deltadb=$(cd ../deltadb && pwd),shimu=$PWD"
kuda test web/store/owned
kuda test web/graph/watch
kuda verify --protocol web/graph/watch/watch.protocol web/graph/watch
```

In a reactive page, add `watch` before the optional directory.

```kdm
package pages

stream component Notes() {
    @store embedded watch dir("data/notes")
    @search bm25
    <main><h1>Notes</h1></main>
    @query title { initial: "hello" }
    @action save invalidates(title) role(editor) { update: "title" }
    @live notes subscribes(title) {}
}
```

The generated server subscribes after the initial checkpoint, reuses
that cursor for each action and cancels it on close. An action checks
its expected keys and values against the pending batch and stages the
KDB1 frames. It publishes only after a successful checkpoint of that
exact sequence. A concurrent write forces a resync. If a checkpoint fails, the action attempts
to restore the old values and resubscribe. A failed rollback or an
unexpected batch stops further writes until the store is reopened.

### Run two workspaces

Set `SHIMU_DATA_DIR` for the first store, or use the directory from the
page. Set `SHIMU_TENANT_B_DIR` to mount a second, distinct directory.
Each store has its own graph, search index, subscription and frame
history. Keep both directories private to this process.

1. Set a distinct credential for each role you want to enable. The first
   store accepts `SHIMU_EDITOR_TOKEN` and `SHIMU_VIEWER_TOKEN`. The
   second accepts `SHIMU_TENANT_B_EDITOR_TOKEN` and
   `SHIMU_TENANT_B_VIEWER_TOKEN`. Empty or ambiguous credentials fail.
2. Send `POST /api/session` with `Authorization: Bearer <token>` from
   a trusted sign-in flow. Keep each workspace in a separate browser
   session. Do not put credentials in the page or client bundle.
3. Use the signed cookie for the page, state, search and live endpoints.
   In watch mode these all require a registered session. The server
   selects the workspace from its session record. The session response
   includes the CSRF token for the `X-CSRF-Token` header on actions.
   Specify `role(editor)` on actions that must reject viewer writes.

The island uses EventSource at `/api/live`. The server sends a finite
SSE response and the browser reconnects using the last event ID.
A retained revision replays KDB1 changes. A gap outside the history
window produces a snapshot. This is a loopback server. Protect session
and credential traffic with TLS before deploying across a network.

### Integrate a custom writer

For one writer call `watch.Subscribe(&store)` once and then
`watch.CommitAndPropagate` after each write batch. An empty expected
slice accepts the whole batch. For multiple readers, checkpoint once
and call `watch.DeliverCommitted` for each independent subscription.
The generated `DeliverEmbeddedChanges(st)` callback also records the
frame in the server's replay history. Call it after a separate writer
checkpoints the same owner and before the next action. Serialize access
to the reactive state. Direct writes must maintain their own search
documents.

The reader uses the embedded change ring without SQL polling, disk or
network access. It retains 64 changes, with up to 96 key bytes and 128
value bytes per event. On `ERR_RESYNC`, pause writes, checkpoint, take
a new subscription and rebuild the graph snapshot. Row and index
changes invalidate table queries. Supply fresh query results before
publishing values. Remote replicas continue to use the commit log.

### Subscribe to committed values

For a custom embedded graph, create exact source keys with
`g.AddSourceKey` and connect the queries to scoped view sinks. A
`QuerySet` maps each key to one native DeltaDB projection. In this
example `orders.status` already has an index and `status` is its
column ID. Register after a successful checkpoint.

```kuda
var set: watch.QuerySet
defer set.Cancel(&store)
set.Key(&store, b"note")?
set.Rows(&store, b"total", b"orders")?
set.Index(&store, b"active", b"orders", status, b"open")?
let initial = watch.DeliverQueries(&store, &mut set, &mut g, &mut hub, now)?
```

Call `DeliverQueries` again after writes checkpoint. The first delivery
supplies all three values. Later calls publish only changed projections.
A change from open to closed can update `active` without reevaluating
`total`. Each read copies the same committed snapshot even if newer
writes are pending. Oversized values on watched keys return
`ERR_RESYNC` without advancing any binding. Unrelated writes cannot
evict the snapshot. These projections coalesce across checkpoints. Use the ordered change feed
when individual write events matter (within a single `PropagateBatchCommitted`
call, repeated writes to the same source coalesce in the graph).
Keep the set, graph and hub together for one store and serialize access.
The generated page still uses the ordered feed.

For an emitted server in `.split_out`, run
`kuda verify --protocol web/graph/watch/handler.protocol.spec .split_out`.
This checks session lookup, workspace selection, snapshot and replay
calls, and the CSRF and role checks before an action. The separate
`watch.protocol` checks validation, staging, checkpoint, publication and
cursor advancement for writes, plus snapshot, staging, publication and
acknowledgement for projected reads. The verifier checks control flow, arguments and
bounded predicates. It does not prove isolation for arbitrary application
code.

## Formal proofs and tests

`graph.protocol` checks `CommitAndPropagate` (`persist` → `invalidate` → `recompute` → optional `broadcastKdb`) across **15 reachable states**. Ten SMT `verify` blocks (6 in `graph.kd`, 4 in `batch.kd`) prove capacity bounds, revision monotonicity, batch rollback, zero-broadcast guarantees, RESP buffer bounds, and tenant/role scope guards.

```sh
kuda verify --protocol web/graph/graph.protocol web/graph
kuda test web/graph
```
