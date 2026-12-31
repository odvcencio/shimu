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

# Full HTTP/1.1 benchmark (default hardened headers, Shimu 128w on --io=uring / 64w on --io=poll)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross

# Minimal-header mode (Shimu --minimal-headers: 104B/96B vs Axum/Go 117B/109B default)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --minimal-headers

# WebSocket KDB1 broadcast fanout benchmark (64 / 256 / 1,024 concurrent sockets)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --mode=ws-fanout --ws-clients 64,256,1024 --ws-rounds 20

# Quick smoke check (or --mode=all to run both HTTP/1.1 and WS fanout)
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

## Live Measured Results (v0.10.0 — `PreparedResponse` + 128w `--io=uring` + `ShardedHub` WS Fanout)

### HTTP/1.1 Loopback Scoreboard — Default Hardened Headers (`shimu_srv --workers 128`, `--io=uring`)

```text
Host: linux/amd64, 20 CPUs (Intel(R) Core(TM) Ultra 9 285)
Toolchains: go version go1.25.1 linux/amd64 | kuda 0.23.0 (pure-Kuda native compiler, linux/amd64) [-O2 --io=uring] | rustc 1.90.0 (1159e78c4 2025-09-14) | Node v26.12.1
Mode: equal-body verification with framework-default headers (Shimu emits 3 baseline security headers: 210B / 202B)
Workload: 5 cold starts (READY handshake + 1 /health, median) | keep-alive 8w x 2000 reqs (16000/endpoint, per-conn warmed 20 reqs) | cold burst 128 conns (barrier release)
```

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold 128 req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.server` `PreparedResponse`, 128w) | 80.2 KiB | 2081 µs | 85859 (86/139/268, 210B) | 93445 (82/128/198, 202B) | 3638 (35161, 33668) | 32128 / 0 / 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.37 MiB | 2361 µs | 82097 (94/151/238, 117B) | 76655 (100/164/278, 109B) | 4710 (27157, 2836) | 32128 / 0 / 0 | yes |
| Go `net/http` | 7.74 MiB | 5612 µs | 68693 (110/185/362, 117B) | 65725 (109/203/416, 109B) | 4339 (29457, 27466) | 32128 / 0 / 0 | yes |
| Node v26.12.1 `node:http` | 2.6 KiB (+143.36 MiB runtime) | 66358 µs | 56755 (105/331/559, 164B) | 64855 (96/289/433, 156B) | 10646 (11929, 1496) | 32128 / 0 / 0 | yes |
| Phoenix LiveView | — | — | unmeasured (no harness implementation in repo; elixir/mix not on PATH) | — | — | — | — |

### HTTP/1.1 Loopback Scoreboard — Minimal-Header Mode (`shimu_srv --workers 128 --minimal-headers`)

Omits Shimu's 3 default security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`) while retaining strict prepare-time CRLF/MIME/status validation and `Content-Type` / `Content-Length` / `Connection` headers. Note: this is **minimal-header mode** (`104B` `/` and `96B` `/api/json`), **not** strict equal-header parity, because Go/Axum emit `Date:` (`117B` / `109B` default):

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold 128 req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`PreparedResponse`, `--minimal-headers`, 128w) | 80.2 KiB | 2927 µs | 85849 (87/142/255, 104B) | 82785 (91/146/238, 96B) | 2759 (46321, 43633) | 32128 / 0 / 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.37 MiB | 2971 µs | 71041 (98/202/469, 117B) | 76646 (99/170/270, 109B) | 4444 (28777, 2542) | 32128 / 0 / 0 | yes |
| Go `net/http` | 7.74 MiB | 4537 µs | 72041 (105/177/344, 117B) | 74463 (102/171/311, 109B) | 28793 (4308, 4052) | 32128 / 0 / 0 | yes |
| Node v26.12.1 `node:http` | 2.6 KiB (+143.36 MiB runtime) | 54345 µs | 44276 (130/443/733, 164B) | 49723 (124/405/636, 156B) | 14992 (8479, 1489) | 32128 / 0 / 0 | yes |

### WebSocket `KDB1` Broadcast Fanout Scoreboard (`64 / 256 / 1,024` Concurrent Sockets)

Compares `shimu.net.ws` (`ShardedHub` + `EncodeBroadcastFrame` + `BroadcastEncodedWithTimeout`), Rust (`tokio` TCP + RFC 6455 WS, zero extra deps), Go (`net` TCP + RFC 6455 WS), and Node (`node:net` RFC 6455 WS). Every server encodes a valid `64 B` `KDB1` binary frame (`version=1`, `flags=0x10`, `op_count=1`, `KDB_TEXT`, monotonic `rev`) **once per broadcast round** and delivers it to all `N` upgraded clients. The driver validates RFC 6455 framing, `KDB1` magic/version/flags/op_count/key/payload, and monotonic `rev` on every delivered frame (`20` sequential synchronous rounds per tier = `1,280` / `5,120` / `20,480` verified frames).

| Runtime | Binary Size | 64 clients (deliv/s, p50/p99 µs) | 256 clients (deliv/s, p50/p99 µs) | 1024 clients (deliv/s, p50/p99 µs) | Exact |
| --- | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.ws` `ShardedHub`) | 78.9 KiB | 133127 (447/758) | 101046 (2250/5425) | 151660 (6379/10083) | yes |
| Rust (`tokio` TCP + RFC 6455 WS) | 781.0 KiB | 117623 (397/1184) | 170651 (1283/2614) | 167211 (5821/8151) | yes |
| Go (`net` TCP + RFC 6455 WS) | 3.40 MiB | 147277 (371/927) | 212498 (1138/2388) | 165226 (6294/8514) | yes |
| Node v26.12.1 (`node:net` RFC 6455 WS) | 4.2 KiB (+143.36 MiB runtime) | 117793 (488/1226) | 87931 (2993/6287) | 103154 (10071/15923) | yes |

Exact artifact byte counts from this build:

- `bin/shimu_srv`: `82,082 B` (`80.2 KiB`, built with `-O2 --io=uring`; `57 KiB` with `--io=poll`)
- `bin/shimu_ws`: `80,778 B` (`78.9 KiB`, built with `-O2 --io=uring`)
- `bin/rust_axum`: `1,432,568 B` (`1.37 MiB`)
- `bin/rust_ws`: `799,704 B` (`781.0 KiB`)
- `bin/go_http`: `8,117,519 B` (`7.74 MiB`)
- `bin/go_ws`: `3,562,473 B` (`3.40 MiB`)
- `servers/node_ssr/server.mjs`: `2,636 B` (`2.6 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)
- `servers/node_ws/server.mjs`: `4,293 B` (`4.2 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)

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
