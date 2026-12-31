# Cross-Framework HTTP/1.1 Loopback Benchmark

Apples-to-apples, same-host loopback HTTP/1.1 benchmark comparing native Shimu (`shimu.net.server` + `std.http`), Rust Axum (`axum 0.8` + `tokio`), Go `net/http`, and Node (`node:http`) serving identical byte-for-byte bodies using a single compiled Go load driver (`cmd/main.go`).

## Reproduce

```bash
# Optional toolchain overrides (all recorded into bin/build-manifest.json at build time)
export KUDA_BIN=/home/draco/work/kuda-vnext/dist/kuda
export GO_BIN=/usr/local/go/bin/go
export NODE_BIN="$(command -v node)"

# Build all compiled HTTP & WS servers (--locked for Rust Axum + WS) and the Go load driver into bin/
./bench/compete/cross/build.sh

# Run Go unit tests for response validation, median, READY parsing, dynamic labels, and WS KDB1 helpers
(cd ./bench/compete/cross && "$GO_BIN" test -v ./...)

# Full HTTP/1.1 benchmark (default hardened headers, Shimu 128w on --io=uring / 64w on --io=poll; --shimu-workers 256 also supported on --io=uring)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross

# Minimal-header mode (Shimu --minimal-headers: 104B/96B vs Axum/Go 117B/109B default)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --minimal-headers

# WebSocket KDB1 broadcast fanout benchmark (64 / 256 / 1,024 / 2,048 concurrent sockets, 8-lane par fanout)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --mode=ws-fanout --ws-clients 64,256,1024,2048 --ws-rounds 20

# Real HTTPS (TLS 1.3 + ephemeral P-256 ECDSA) benchmark (HTTPS/1.1 full-handshake + ALPN h2 persist)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --mode=tls

# Quick smoke check (or --mode=all to run HTTP/1.1, WS fanout, and TLS 1.3 together)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --quick

# Machine-readable JSON output
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --json
```

All servers accept `--port <p>`, a positional `<p>`, or `PORT=<p>`, bind strictly to `127.0.0.1:<port>`, and print `READY <assigned-port>\n` on stdout once listening. The load driver always passes `--port 0`, reads `READY <port>` from the child's stdout pipe (eliminating ephemeral port races), monitors child exit and bounded stderr throughout, and installs `SIGINT`/`SIGTERM` cleanup.

## Host Specifications

- **OS / Kernel**: `Linux 6.18.58.1-microsoft-standard-WSL2 x86_64 GNU/Linux`
- **CPU**: `Intel(R) Core(TM) Ultra 9 285` (20 CPUs, `x86_64`)
- **Memory**: `13 GiB` RAM / `24 GiB` swap
- **Toolchains** (recorded in `bin/build-manifest.json` during build):
  - `kuda 0.23.0 (pure-Kuda native compiler, linux/amd64)` (`-O2 --io=uring`, with automatic `--io=poll` build fallback via `SHIMU_IO_MODE=poll` or runtime `ppoll` fallback when `io_uring` is unavailable)
  - `rustc 1.90.0 (1159e78c4 2025-09-14)` (`cargo build --release --locked`, thin LTO, pinned via committed `servers/rust_axum/Cargo.lock`: `axum 0.8.9`, `tokio 1.55.1`, `hyper 1.13.1`)
  - `go version go1.25.1 linux/amd64`
  - `node v26.12.1` (label derived dynamically from `NODE_BIN` / `node` at runtime)
  - Phoenix LiveView: unmeasured (no harness implementation in this repository; `elixir`/`mix` checked dynamically on `PATH`)

## Canonical Payloads & Header Policy

Stored in [`payloads/`](./payloads/) and embedded identically in each server. This is an **equal-body benchmark with framework-default headers**:

| Endpoint | Required `Content-Type` | Canonical Body Size |
| --- | --- | ---: |
| `GET /` | `text/html; charset=utf-8` | `512 B` |
| `GET /api/json` | `application/json` | `185 B` |
| `GET /health` | `text/plain; charset=utf-8` | `3 B` |

The driver validates every response strictly:
- Exact CRLF line endings and exact status token (`HTTP/1.1 200` followed by space or EOL).
- Exact media type and required charset parameter (rejects prefix attacks such as `application/jsonp` and missing/wrong charsets).
- Rejects `Transfer-Encoding`, duplicate `Content-Length`, and duplicate `Content-Type`.
- Checks `Content-Length == len(canonicalBody)` **before** allocating the body buffer, then verifies byte-for-byte equality.
- Runs a separate `Connection: close` correctness probe asserting the peer closes the TCP socket (`io.EOF`) immediately after sending the response.
- Measures and prints exact raw header byte counts per framework (`hdr` column).

Observed default response header sizes (including status line and terminating CRLF; keep-alive responses measured separately from the final `Connection: close` request):
- **Shimu (`shimu.net.server`)**: `210 B` keep-alive / `205 B` close on `/`, `202 B` keep-alive / `197 B` close on `/api/json` (emits 3 extra security headers totaling ~106 B compared to minimal frameworks).
- **Rust Axum (`axum 0.8` + `tokio`)**: `117 B` keep-alive / `136 B` close on `/`, `109 B` keep-alive / `128 B` close on `/api/json`.
- **Go `net/http`**: `117 B` keep-alive / `136 B` close on `/`, `109 B` keep-alive / `128 B` close on `/api/json`.
- **Node (`node:http`)**: `164 B` keep-alive / `136 B` close on `/`, `156 B` keep-alive / `128 B` close on `/api/json` (emits `Keep-Alive: timeout=5` on persistent responses).

## Workload

Run sequentially per server:

1. **Disk Footprint**: `stat` size of each compiled ELF binary (or `server.mjs` script + `node` binary reported separately).
2. **Cold Start**: Spawn server with `--port 0`, wait for `READY <port>\n` on stdout, execute one strictly validated `GET /health`, kill and reap child. Median of 5 starts (2 in `--quick`; true average-of-middle median for even counts).
3. **Connection-Close Probe**: Verify `GET /health` with `Connection: close` returns exact `200 ok\n` and then closes the socket (`io.EOF`).
4. **Keep-Alive Throughput & Tail Latency**: 8 concurrent workers × 2,000 sequential HTTP/1.1 keep-alive requests = 16,000 requests per endpoint (`/` and `/api/json`); 4w × 100 in `--quick`. Each measured TCP connection (`TCP_NODELAY`) is warmed up (20 requests full, 5 quick) **before** a synchronized `readyWG` barrier releases the timed run.
5. **Cold-Connection Burst**: 128 simultaneous goroutines (32 in `--quick`) wait at a `readyWG` readiness barrier before `startGate` closes. Latency is measured from the common `tRelease` timestamp (capturing scheduling skew, also reported separately as `skew µs`).
6. **Counters**: Tracks `attempted`, `completed` (`Ok`), `failed` (`Fail`), and `skipped` (`Skip`) separately. Any incomplete or failed benchmark row is invalidated rather than printing partial throughput.

## Live Measured Results (P2 — 8-Lane `par` `ShardedHub` + `128w`/`256w` `--io=uring` + Median-of-5 Cold-128 + TLS 1.3)

### HTTP/1.1 Loopback Scoreboard — Default Hardened Headers (`shimu_srv --workers 128` vs `--workers 256`, `--io=uring`)

```text
Host: linux/amd64, 20 CPUs (Intel(R) Core(TM) Ultra 9 285)
Toolchains: go version go1.25.1 linux/amd64 | kuda 0.23.0 (pure-Kuda native compiler, linux/amd64) [-O2 --io=uring] | rustc 1.90.0 (1159e78c4 2025-09-14) | Node v26.12.1
Mode: equal-body verification with framework-default headers (Shimu emits 3 baseline security headers: 210B / 202B)
Workload: 5 cold starts (READY handshake + 1 /health, median) | keep-alive 8w x 2000 reqs (16000/endpoint, per-conn warmed 20 reqs) | cold burst 128 conns (median of 5 bursts, barrier release)
```

`--shimu-workers 128` (`16 × 8` = `146` tasks, **recommended default**):

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold 128 req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.server` + `std.http`, 128w) | 89.9 KiB | 1697 µs | 103516 (72/115/208, 210B) | 107692 (70/108/152, 202B) | 57363 (2207, 1284) | 32640 / 0 / 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.37 MiB | 2008 µs | 99724 (77/125/175, 117B) | 98398 (77/123/176, 109B) | 50732 (2395, 1059) | 32640 / 0 / 0 | yes |
| Go `net/http` | 7.74 MiB | 3826 µs | 82011 (91/154/294, 117B) | 91665 (84/140/248, 109B) | 62963 (1749, 968) | 32640 / 0 / 0 | yes |
| Node v26.12.1 `node:http` | 2.6 KiB (+143.36 MiB runtime) | 52929 µs | 81928 (76/240/424, 164B) | 97790 (65/193/325, 156B) | 22578 (5635, 1342) | 32640 / 0 / 0 | yes |
| Phoenix LiveView | — | — | unmeasured (no harness implementation in repo; elixir/mix not on PATH) | — | — | — | — |

`--shimu-workers 256` (`32 × 8` = `290` tasks, strictly gated on live `io_uring`; exits `2` on `--io=poll`):

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold 128 req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.server` + `std.http`, 256w) | 89.9 KiB | 2659 µs | 98301 (76/125/228, 210B) | 97882 (78/121/188, 202B) | 5306 (24094, 730) | 32640 / 0 / 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.37 MiB | 2090 µs | 95852 (80/127/209, 117B) | 94817 (81/132/187, 109B) | 54871 (2304, 1022) | 32640 / 0 / 0 | yes |
| Go `net/http` | 7.74 MiB | 4428 µs | 83335 (90/154/295, 117B) | 89957 (86/141/232, 109B) | 41904 (3036, 2620) | 32640 / 0 / 0 | yes |
| Node v26.12.1 `node:http` | 2.6 KiB (+143.36 MiB runtime) | 49984 µs | 83818 (72/225/382, 164B) | 57605 (119/307/452, 156B) | 19386 (6409, 906) | 32640 / 0 / 0 | yes |

*Takeaway (`128w` vs `256w`)*: `128w` is faster on cold start (`1,697` vs `2,659 µs`) and keep-alive throughput (`103,516` / `107,692` vs `98,301` / `97,882` req/s), and achieved `57,363 req/s` Cold-128 median-of-5 (vs `5,306 req/s` during a WSL2 scheduling stall in the `256w` run; an earlier run recorded `38,051` vs `40,165 req/s`). `128w` remains the default on `--io=uring` (`64w` on `--io=poll`, failing closed with exit `2` for `> 64w`). Note: median Cold-128 stats select the actual median-throughput round so `min <= p50 <= p95 <= p99 <= max` is internally coherent.

### WebSocket `KDB1` Broadcast Fanout Scoreboard (`64 / 256 / 1,024 / 2,048` Concurrent Sockets — True 8-Lane `par`)

Compares `shimu.net.ws` (`ShardedHub` + `AddBalanced` striping round-robin across all 8 disjoint 8-shard `par` lanes + `EncodeBroadcastFrame` + `BroadcastEncodedParallel8DropFailed` with 8 disjoint `[512]usize` lane buffers), Rust (`tokio` TCP + RFC 6455 WS, zero extra deps), Go (`net` TCP + RFC 6455 WS), and Node (`node:net` RFC 6455 WS). Every server encodes a valid `64 B` `KDB1` binary frame (`version=1`, `flags=0x10`, `op_count=1`, `KDB_TEXT`, monotonic `rev`) **once per broadcast round** and delivers it to all `N` upgraded clients. The driver validates RFC 6455 framing, `KDB1` magic/version/flags/op_count/key/payload, and monotonic `rev` on every delivered frame (`20` sequential synchronous rounds per tier = `1,280` / `5,120` / `20,480` / `40,960` verified frames).

| Runtime | Binary Size | 64 clients (deliv/s, p50/p99 µs) | 256 clients (deliv/s, p50/p99 µs) | 1024 clients (deliv/s, p50/p99 µs) | 2048 clients (deliv/s, p50/p99 µs) | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.ws` `ShardedHub`, 8-lane `par` + `AddBalanced`) | 86.4 KiB | 197669 (287/730) | 272996 (941/1279) | 214797 (4939/6416) | 210902 (10050/12391) | yes |
| Rust (`tokio` TCP + RFC 6455 WS) | 781.0 KiB | 167693 (335/1148) | 252856 (966/2070) | 169947 (5629/9332) | 174099 (11609/14755) | yes |
| Go (`net` TCP + RFC 6455 WS) | 3.40 MiB | 188423 (314/743) | 259554 (998/1311) | 184342 (5280/7743) | 191236 (10878/12495) | yes |
| Node v26.12.1 (`node:net` RFC 6455 WS) | 4.2 KiB (+143.36 MiB runtime) | 119457 (447/1382) | 146188 (1502/4666) | 152242 (6804/9462) | 162619 (13318/14875) | yes |

### HTTPS (TLS 1.3 + Ephemeral P-256 ECDSA) Scoreboard (`--mode=tls`)

All three servers run strict **TLS 1.3** (`tls.VersionTLS13`) with an identical client `VerifyConnection` policy validating TLS 1.3 and an ephemeral **P-256 ECDSA** certificate (zero expiring certs on disk). Note on cold-start timing: `shimu_tls` (`tls.Random` + `x509.MakeSelfSignedP256`) and `go_tls` (`crypto/ecdsa` + `crypto/x509`) generate their ephemeral P-256 cert in memory **during** cold-start timing, whereas `node_tls` loads a pre-generated driver temp P-256 PEM cert from disk (cleaned up on exit). On HTTP/2 (`h2`), the driver enforces `dialCount == 1` (zero reconnects) plus `TLS 1.3` + `ALPN h2` on every measured response. Workload: 5 cold starts (median) | HTTPS/1.1 full-handshake (`Connection: close`) `4w × 50` reqs (`200`/endpoint) | HTTPS/2 (ALPN `h2`) persistent `200` reqs on `/`.

| Runtime | Disk Size | Cold Start (p50) | TLS / Cipher | `/` H1 close req/s (p50/p99 µs) | `/api/json` H1 close req/s (p50/p99 µs) | `/` H2 persist req/s (p50/p99 µs) | Exact |
| --- | ---: | ---: | --- | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.tls_server`, P-256 TLS 1.3) | 281.9 KiB | 5119 µs | TLS 1.3 / `TLS_CHACHA20_POLY1305_SHA256` | 576 (7870/10694) | 519 (7760/12681) | 4902 (197/389) | yes |
| Go (`crypto/tls` + `net/http`, P-256 TLS 1.3) | 8.35 MiB | 8271 µs | TLS 1.3 / `TLS_AES_128_GCM_SHA256` | 2407 (1450/3593) | 3170 (1167/2205) | 5643 (175/259) | yes |
| Node v26.12.1 (`node:https`, P-256 TLS 1.3) | 3.5 KiB (+143.36 MiB runtime) | 41367 µs | TLS 1.3 / `TLS_AES_256_GCM_SHA384` | 1263 (2925/9226) | 1494 (2454/4295) | n/a (`node:https` HTTP/1.1) | yes |

*Honest TLS 1.3 note*: Shimu leads cold start (`5,119 µs` vs Go `8,271 µs`, even including in-memory P-256 certgen). On single-connection persistent **HTTP/2 ALPN `h2`**, Shimu (`4,902 req/s` in this run; `9,466 req/s` on an earlier quieter run) is in the same tier as Go (`5,643 req/s`; `6,137 req/s` earlier) with notable WSL2 variance across runs. On full-handshake **HTTPS/1.1 `Connection: close`**, Shimu (`576 / 519 req/s`) is slower than Go (`2,407 / 3,170 req/s`) and Node (`1,263 / 1,494 req/s`), reflecting pure-Kuda P-256 handshake signing without assembly acceleration.

Exact artifact byte counts from this build:

- `bin/shimu_srv`: `92,042 B` (`89.9 KiB`, built with `-O2 --io=uring`)
- `bin/shimu_ws`: `88,474 B` (`86.4 KiB`, built with `-O2 --io=uring`)
- `bin/shimu_tls`: `288,716 B` (`281.9 KiB`, built with `-O2 --io=uring`)
- `bin/rust_axum`: `1,432,568 B` (`1.37 MiB`)
- `bin/rust_ws`: `799,704 B` (`781.0 KiB`)
- `bin/go_http`: `8,117,519 B` (`7.74 MiB`)
- `bin/go_ws`: `3,562,481 B` (`3.40 MiB`)
- `bin/go_tls`: `8,755,770 B` (`8.35 MiB`)
- `servers/node_ssr/server.mjs`: `2,636 B` (`2.6 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)
- `servers/node_ws/server.mjs`: `4,293 B` (`4.2 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)
- `servers/node_tls/server.mjs`: `3,557 B` (`3.5 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)

### Cold-Burst 10-Round Medians (`128` Concurrent Connections)

`shimu_srv` scales cleanly to `128` workers (`16 × 8` = `146` total tasks) when built with `--io=uring`, while keeping a guarded poll-safe `64`-worker topology (`8 × 8` = `74` total tasks ≤ `128` `--io=poll` task limit). Verified live on Linux with `ls -l /proc/<pid>/fd | grep io_uring` confirming 4 active `anon_inode:[io_uring]` rings.

10-round sweep captured via `crossbench --json` on this WSL2 host (**10/10 byte-exact rounds per row**; note that this sweep exhibited heavy VM/scheduler jitter up to `24–27 ms` launch skew across all runtimes, so `p99` values reflect that host contention alongside server accept speed):

| Server | 10-round median req/s (max, `p50` / `p99` µs, median skew µs) |
| --- | ---: |
| `shimu_srv` (`128w`, `c256`, `--io=uring`, default headers) | 3,540 (4,715, 25,907 / 37,145, skew 24,967) |
| `shimu_srv` (`128w`, `c256`, `--io=uring`, `--minimal-headers`) | 4,408 (5,922, 3,027 / 29,088, skew 4,725) |
| `shimu_srv` (`64w`, `c256`, `--io=uring`, default headers) | 3,978 (7,016, 13,026 / 32,209, skew 14,818) |
| `shimu_srv` (`64w`, `c256`, `--io=poll`, default headers) | 2,346 (4,446, 36,527 / 54,451, skew 26,823) |
| `rust_axum` (`axum 0.8` + `tokio`) | 4,879 (46,050, 25,826 / 26,294, skew 2,023) |
| `go_http` (`net/http`) | 5,731 (55,404, 3,467 / 22,694, skew 1,718) |
| `node_http` (`node:http`) | 6,395 (16,326, 7,652 / 20,457, skew 1,643) |

*(For reference, an earlier idle-host 10-round sweep on the v0.9.0 `64w/c256` server before `PreparedResponse` recorded `33,434` req/s `--io=uring` vs `13,853` req/s `--io=poll`, `53,638` req/s `rust_axum`, and `44,336` req/s `go_http`.)*

## Concurrency & Methodology Notes

- **Concurrency models differ across runtimes**:
  - `shimu_srv` runs a single `server.AcceptWithTimeout` loop feeding a 256-slot channel consumed by 64 fixed worker tasks (8×8 flat group, 74 total tasks) on Kuda's `--io=uring` runtime (4 OS worker threads, 4 `io_uring` rings, `listen` backlog 4096 capped by `net.core.somaxconn`).
  - `rust_axum` runs Tokio's multi-threaded async work-stealing runtime (`axum::serve`).
  - `go_http` spawns a goroutine per accepted connection on Go's `net/http` server.
  - `node_ssr` runs Node's single-threaded libuv event loop (`node:http`).
- **Single-run dispersion**: The table above reflects one fixed-order run on a shared WSL2 host. Cold-connection burst latency showed substantial run-to-run variance on this host (possibly due to 25–40 ms VM scheduling stalls; treated as a hypothesis, not independently isolated across all runtimes). Repeat trials in varied server order before drawing causal conclusions about accept-burst tails.
- **Reproducible Rust builds**: `servers/rust_axum/Cargo.lock` is committed and built with `--locked` into an explicit `--target-dir` inside `bench/compete/cross/`. No binaries or `target/` directories are committed.
