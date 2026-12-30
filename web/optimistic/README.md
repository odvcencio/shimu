# Local-first optimistic KDB1 + CRDT (`shimu.web.optimistic`)

Reconciles immediate local optimistic KDB1 DOM mutations against authoritative server revisions using [`shimu.web.crdt`](../crdt) Lamport/LWW ordering and zero-alloc [`shimu.web.kdb`](../kdb) patch encoding.

## Native engine (`optimistic.kd`)

- **`OptimisticState` (`@fsm`):** `Synced`, `PendingOptimistic`, `Reconciling`, `RolledBack`, `OfflineQueued` (validated via `CanOptimisticTransition` / `AdvanceOptimisticState`).
- **Core types and APIs:** `OptimisticStore` (`Init`, `ViewValue`, `ConfirmedValue`, `FlushOffline`), `PendingOp` (`NewPendingOp`), `ConfirmedEntry`, `CommitOptimistic(store, op, accept, server_rev, server_stamp, server_val, out_kdb) -> usize ! OptErr`.
- **Bounds:** `MAX_PENDING = 32`, `MAX_OFFLINE = 32`, `MAX_CONFIRMED = 32`, `MAX_KEY_LEN = 48`, `MAX_VAL_LEN = 128`.
- **Guards:** `ServerOverridesOptimistic`, `ShouldRollbackMutation`, `CanEnqueuePending`, `CanEnqueueOffline`, `CanAdvanceRev`, `CanTickLamport`, `NextRev`, `NextLamport`.

## Browser runtime (`browser/optimistic.kd` → `optimistic.js`)

Exports `createOptimistic(opts)` compiled via `kuda build --target=browser --compact` (**2,501 / 2,560 B**, Astra 6.3 `VERDICT: APPROVE`, 732/732 JS/DOM matrix).

In strict optimistic mode (`strict = true`):
- Allows opcodes `1–5` only; rejects structural opcodes, `KDB_CLASS` `toggle`, whitespace/empty class tokens, and BOM-prefixed keys.
- Restricts `KDB_PROP` (`op == 3`) to leaf-only `textContent` (11 canonical UTF-8 bytes) and blocks identity/form/group-mutating attributes (`id`, `data-kdb`, `checked`, `type`, `name`, `value`, `selected`, `multiple`, `form`, `open`, case-insensitive).
- Snapshots raw `textContent` or raw `getAttribute(...)` (`class`, `style`, or attribute name) for lossless LIFO rollback (preserving CSS shorthands, `!important`, casing, and absent vs empty attributes).
- Wraps `kdb.applyKdb` and each undo thunk in Kuda's CSP-free `browser.Try` intrinsic; failed applies roll back prior ops before updating `seq`, `ts`, `pend`, `offq`, or state.
- Server `ack` (`strict = false`) supports all KDB opcodes `1–10`.

## Formal proofs and tests

`optimistic.protocol` verifies `CommitOptimistic` (`applyLocal` → `beginReconcile` → `confirmServer` | `rollbackLocal`). Four SMT `verify` blocks prove server override precedence, rollback determinism, queue bounds, and revision/Lamport monotonicity.

```sh
kuda verify --protocol web/optimistic/optimistic.protocol web/optimistic
kuda test web/optimistic
kuda run cmd/browser -- --check
```
