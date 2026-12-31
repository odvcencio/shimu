# Full-Stack Reactive Benchmark (`WAL-parity mode`)

Apples-to-apples, same-host loopback full-stack reactive benchmark comparing **Shimu** (`shimu.web.graph` + `KDB1` binary delta frames + `shimu.net.ws.ShardedHub`), **Go** (`net/http` + RFC 6455 WS JSON), **Rust** (`tokio` + RFC 6455 WS JSON), and **Node** (`node:http` + RFC 6455 WS JSON) on an identical durable mutation -> derived state -> N-subscriber fanout pipeline.

> **Durability Mode Label:** **`WAL-parity mode`** — every server appends a fixed 24-byte `WAL1` record (`rev: u64le, total: i64le, delta: i32le, magic: 0x314C4157`) and calls **`fsync(2)` per commit** before computing derived state and broadcasting to subscribers. This is **not** DeltaDB PGWire/SQL mode.

## Reproduce

```bash
export KUDA_BIN=/home/draco/work/kuda-vnext/dist/kuda
export PATH="/home/draco/work/kuda-vnext/dist:$PATH"

# Build all 4 servers (Rust built with --locked) and the Go driver into bin/
./bench/compete/reactive/build.sh

# Run Go unit tests (READY parsing, KDB1 binary decoding, JSON validation, WS framing, latency stats)
(cd ./bench/compete/reactive && go test -v ./...)

# Full benchmark (64 and 256 live subscribers, 5 warmup + 100 timed mutations per tier)
./bench/compete/reactive/bin/reactivebench --root ./bench/compete/reactive

# Fast smoke check / machine-readable JSON
./bench/compete/reactive/bin/reactivebench --root ./bench/compete/reactive --quick --json
```

All servers bind strictly to `127.0.0.1:<port>`, accept `--port 0` and `--wal <path>`, emit `READY <assigned-port>\n` once listening with the WAL initialized, and support graceful `/quit` shutdown. The driver installs `SIGINT`/`SIGTERM` handlers, enforces per-step deadlines, verifies WAL byte length on disk, samples `VmHWM` from `/proc/<pid>/status` while all `N` subscribers are connected, and removes all temp WAL directories and child processes on exit.

## Canonical Workflow

Initial state: `total = 0`, derived `parity = "even"`, `rev = 0`.

1. Connect `N` live WebSocket subscribers (`64` and `256`) to `GET /ws` with strict RFC 6455 handshake validation (`101`, `Upgrade: websocket`, `Connection: Upgrade`, `Sec-WebSocket-Accept`).
2. Verify registered subscriber count via `GET /count == N`.
3. Sequentially send `POST /api/mutate?delta=1` over a persistent control socket:
   - Append 24-byte `WAL1` record + **`fsync(2)`** (fail HTTP `500` without broadcasting on error).
   - Compute derived `parity` (`"even"` or `"odd"`). In Shimu, `Graph` evaluates `DERIVE_MOD2` and emits a fused 2-op `KDB1` frame via `PropagateBatchCommitted` + `ScopedHub`.
   - Encode the frame **once per mutation** and push to all `N` subscribers.
   - Return HTTP `200` JSON `{"rev":<r>,"total":<t>,"parity":"<p>","sent":<N>}`.
4. All `N` client goroutines concurrently read and strictly validate **every single revision** (`total`, `parity`, `rev`):
   - **Shimu (`kdb1`)**: Decodes RFC 6455 binary frame (`0x82`, `RSV1-3 == 0`), verifies exact `KDB1` magic (`0x3142444b`), version `1`, flags `0x10` (`KDB_FLAG_REVISION` only), `op_count = 2`, `rev32`, `opFlags = 0`, empty key, and non-duplicate `KDB_TEXT` ops for `FNV-1a-32("total")` and `FNV-1a-32("parity")`. Note: `shimu_reactive` registers 1 logical wildcard subscriber (`fd = -1`) inside `ScopedHub` to verify scope matching and build the fused `KDB1` frame inside `shimu.web.graph`, while actual TCP fanout runs across `shimu.net.ws.ShardedHub`.
   - **Go / Rust / Node (`json`)**: Decodes RFC 6455 text frame (`0x81`, `RSV1-3 == 0`), strictly parses `{"rev":..,"total":..,"parity":..}` (rejecting duplicate/unknown/case-mismatched keys, non-integers, and trailing garbage), and verifies exact equality.
5. Verify every 24-byte `WAL1` record on disk (`magic`, sequential `rev`, `delta`, cumulative `total`, exact total byte length `2,520 B` for 5 warmup + 100 timed mutations).

## Measured Scoreboard (`WAL-parity mode`)

```text
Host: linux/amd64, 20 CPUs (Intel(R) Core(TM) Ultra 9 285)
Toolchains: go1.25.1 | kuda 0.23.0 (pure-Kuda native compiler, linux/amd64) [-O2 --io=uring] | rustc 1.90.0 (1159e78c4 2025-09-14) | Node v26.12.1
Durability: 24B WAL1 record + fsync(2) per commit before derived recompute & N-client WS fanout
Workload: clients=[64 256] | warmup=5 | mutations=100 per tier (sequential mut -> fsync -> derive -> N-client fanout)
```

### 64 Subscribers (`6,400` verified frames per runtime)

| Runtime | Wire | Disk Size | mut/s | p50/p95/p99 (µs) | Bytes/upd (WS) | VmHWM | Exact |
| --- | :---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`Graph`+`KDB1`+`ShardedHub`) | KDB1 | 125.1 KiB | 267.1 | 3699/4829/6450 | 43.5 (42-45) | 0.9 MiB | yes |
| Go `net/http` + WS JSON | JSON | 7.77 MiB | 246.3 | 3977/5389/9004 | 38.5 (36-41) | 8.2 MiB | yes |
| Rust `tokio` + WS JSON | JSON | 798.8 KiB | 254.0 | 3919/5039/6347 | 38.5 (36-41) | 3.1 MiB | yes |
| Node `v26.12.1` `node:http` | JSON | 5.4 KiB (+143.36 MiB runtime) | 230.2 | 4255/5897/6798 | 38.5 (36-41) | 66.3 MiB | yes |

### 256 Subscribers (`25,600` verified frames per runtime)

| Runtime | Wire | Disk Size | mut/s | p50/p95/p99 (µs) | Bytes/upd (WS) | VmHWM | Exact |
| --- | :---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`Graph`+`KDB1`+`ShardedHub`) | KDB1 | 125.1 KiB | 216.5 | 4491/5995/8500 | 43.5 (42-45) | 0.9 MiB | yes |
| Go `net/http` + WS JSON | JSON | 7.77 MiB | 200.1 | 4865/6608/7685 | 38.5 (36-41) | 11.2 MiB | yes |
| Rust `tokio` + WS JSON | JSON | 798.8 KiB | 200.4 | 4741/6602/9334 | 38.5 (36-41) | 3.1 MiB | yes |
| Node `v26.12.1` `node:http` | JSON | 5.4 KiB (+143.36 MiB runtime) | 186.6 | 5225/6887/7422 | 38.5 (36-41) | 72.1 MiB | yes |

Exact artifact sizes from this build:
- `bin/shimu_reactive`: `128,054 B` (`125.1 KiB`, `-O2 --io=uring`, standalone manifest in `servers/shimu_reactive/kuda.toml`)
- `bin/rust_reactive`: `817,992 B` (`798.8 KiB`, zero extra crates beyond locked `tokio 1.55.1`)
- `bin/go_reactive`: `8,150,717 B` (`7.77 MiB`, Go stdlib only)
- `servers/node_reactive/server.mjs`: `5,518 B` (`5.4 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)

## Methodology & Honesty Notes

- **End-to-end throughput appears `fsync`-dominated:** `cmd/main.go` times full end-to-end mutation + WAL append/`fsync(2)` + derived recompute + N-client WS fanout + client validation without a separate `fsync`-only timer, so the ~3.5–4.5 ms per-mutation floor across all 4 runtimes is inferred to be dominated by storage `fsync(2)` latency.
- **Wire bytes (`KDB1` vs JSON):** On this minimal 2-field scalar update, `KDB1` averages `43.5 B` on the WS wire (`41.5 B` payload + `2 B` WS header) while compact JSON averages `38.5 B` (`36.5 B` payload + `2 B` WS header). Each `KDB1` op carries a fixed 12-byte self-describing binary header (`FNV-1a-32` target ID + lengths + opcode) enabling zero-parse DOM patching on the client.
- **Memory & binary footprint:** Shimu uses zero heap allocation inside its DAG, `ScopedHub`, `KDB1` encoder, and `ShardedHub`, holding peak RSS (`VmHWM`) flat at `0.9 MiB` across both 64 and 256 live subscribers (`3.4×` smaller than Rust, `12.4×` smaller than Go, and `80×` smaller than Node at 256 subscribers).
- **Single-run dispersion:** Values above come from one sequential run on a shared WSL2 host; repeat across multiple trials and randomized orders before drawing fine-grained latency conclusions.
- **Reproducible Rust build:** `servers/rust_reactive/Cargo.lock` is committed and built with `--locked` into `servers/rust_reactive/target/`. No binaries or `target/` directories are committed.
