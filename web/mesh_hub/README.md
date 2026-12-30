# PQ-encrypted cross-node mesh hub (`shimu.web.mesh_hub`)

Replicates scoped KDB1 reactive frames across peer nodes over a post-quantum authenticated transport with strict tenant/role matching and bounded per-subscriber retry queues.

## Key APIs

- **`MeshEnvelope`:** `EncodeMeshEnvelope(tenant, role, src_key, revision, kdb_frame, out)` and `DecodeMeshEnvelope(raw, env_out)` with accessor methods `Tenant()`, `Role()`, `SrcKey()`, and `KdbFrame()`.
- **`MeshClusterHub`:**
  - Lifecycle & peer identity: `Init(bind_addr)`, `Close()`, `SetExpectedPeer(peer_pk)`, `LocalAddr(out)`, `InitiateHandshake(...)`, `RespondHandshake(...)`.
  - Replication: `SealEnvelope(...)`, `ReplicateFrame(...)`, `CommitAndReplicate(g, m, tenant, role, peer_addr, now_ms)`.
  - Delivery & recovery: `OpenAndDeliver(wire_pkt)`, `RecvAndDeliver(timeout_ms)`, `RetryQueueLen(sub_slot)`, `NeedsResync(sub_slot)`, `RetryPendingDeliveries()`, `ResyncSubscriber(...)`.
- **Guards:** `IsAuthenticatedPeer`, `ScopeMatches`, `CanDeliverCrossNode`, `IsValidEnvelopeLen`.

## Formal proofs and tests

Four SMT `verify` blocks prove that cross-node delivery requires an authenticated peer (established session + matching fingerprint), a valid frame, and exact tenant + role match, and that envelope lengths stay bounded.

```sh
kuda verify web/mesh_hub
kuda test web/mesh_hub
```
