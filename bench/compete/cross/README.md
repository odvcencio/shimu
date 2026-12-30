# Cross-Framework HTTP/1.1 Loopback Benchmark

Apples-to-apples, same-host loopback HTTP/1.1 benchmark comparing native Shimu (`shimu.net.server` + `std.http`), Rust Axum (`axum 0.8` + `tokio`), Go `net/http`, and Node (`node:http`) serving identical byte-for-byte bodies using a single compiled Go load driver (`cmd/main.go`).

## Reproduce

```bash
# Optional toolchain overrides (all recorded into bin/build-manifest.json at build time)
export KUDA_BIN=/home/draco/work/kuda-vnext/dist/kuda
export GO_BIN=/usr/local/go/bin/go
export NODE_BIN="$(command -v node)"

# Build all compiled servers (--locked for Rust Axum) and the Go load driver into bin/
./bench/compete/cross/build.sh

# Run Go unit tests for response validation, median, READY parsing, and dynamic labels
(cd ./bench/compete/cross && "$GO_BIN" test -v ./...)

# Full benchmark (Markdown scoreboard)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross

# Quick smoke check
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
  - `kuda 0.22.0 (pure-Kuda native compiler, linux/amd64)` (`-O2`)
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

## Live Measured Results

```text
Host: linux/amd64, 20 CPUs (Intel(R) Core(TM) Ultra 9 285)
Toolchains: go version go1.25.1 linux/amd64 | kuda 0.22.0 | rustc 1.90.0 | Node v26.12.1 (from bin/build-manifest.json)
Mode: equal-body verification with framework-default headers
Workload: 5 cold starts (READY handshake + 1 /health, median) | keep-alive 8w x 2000 reqs (16000/endpoint, per-conn warmed 20 reqs) | cold burst 128 conns (barrier release)
```

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold 128 req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.server` + `std.http`) | 50.4 KiB | 384 µs | 147021 (51/95/152, 210B) | 148358 (49/92/166, 202B) | 1467 (87229, 59112) | 32128 / 0 / 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.37 MiB | 1816 µs | 107189 (72/117/169, 117B) | 115088 (67/105/139, 109B) | 68142 (1861, 1738) | 32128 / 0 / 0 | yes |
| Go `net/http` | 7.74 MiB | 3642 µs | 88230 (84/147/260, 117B) | 86723 (85/165/258, 109B) | 4488 (28493, 1015) | 32128 / 0 / 0 | yes |
| Node v26.12.1 `node:http` | 2.6 KiB (+143.36 MiB runtime) | 47024 µs | 59326 (100/328/553, 164B) | 74003 (85/257/400, 156B) | 19976 (6381, 1553) | 32128 / 0 / 0 | yes |
| Phoenix LiveView | — | — | unmeasured (no harness implementation in repo; elixir/mix not on PATH) | — | — | — | — |

Exact artifact byte counts from this build:

- `bin/shimu_srv`: `51,570 B` (`50.4 KiB`)
- `bin/rust_axum`: `1,432,088 B` (`1.37 MiB`)
- `bin/go_http`: `8,117,503 B` (`7.74 MiB`)
- `servers/node_ssr/server.mjs`: `2,636 B` (`2.6 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)

## Concurrency & Methodology Notes

- **Concurrency models differ across runtimes**:
  - `shimu_srv` runs a single `server.Accept` loop feeding a 128-slot channel consumed by 8 fixed worker tasks.
  - `rust_axum` runs Tokio's multi-threaded async work-stealing runtime (`axum::serve`).
  - `go_http` spawns a goroutine per accepted connection on Go's `net/http` server.
  - `node_ssr` runs Node's single-threaded libuv event loop (`node:http`).
- **Single-run dispersion**: The table above reflects one fixed-order run on a shared WSL2 host. Cold-connection burst latency in particular showed run-to-run variance on this host (for example, Rust Axum measured `50.3k` req/s in an earlier non-barrier run vs `3.9k` req/s in this barrier-synchronized run). Repeat trials in varied server order before drawing causal conclusions about accept-burst tails.
- **Reproducible Rust builds**: `servers/rust_axum/Cargo.lock` is committed and built with `--locked` into an explicit `--target-dir` inside `bench/compete/cross/`. No binaries or `target/` directories are committed.
