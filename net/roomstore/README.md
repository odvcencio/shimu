# Shared room snapshots

Use one publisher per room. Call `roomstore.Publish` with a complete binary snapshot of up to 248 bytes or `PublishPresence` with a roster that fits. The publisher writes a sequence number and the snapshot together as a single DeltaDB value. Give each application an isolated DeltaDB namespace.

Keep a `roomstore.Cursor` per room in each worker. Call `cursor.Poll(&store, &hub)` from a bounded loop. It forwards the latest unseen snapshot to the local room as a binary WebSocket frame. Close and remove every failed hub slot before polling again. A missing snapshot reports `ClientErr.Nil`. Revisions can skip and a slow worker can miss intermediate states.

When a new client joins, `Load` fetches the current snapshot even when that worker has already broadcast it. The first eight bytes hold the little-endian revision. Send the remaining bytes to the client.

Assign a fresh connection ID on each join. Call `Heartbeat` with a time to live in seconds and renew it before expiry. `Present` checks an individual lease and `Leave` removes it. This lets a dropped connection expire even if its worker exits. Enforce room membership before accepting publications or sending snapshots.
