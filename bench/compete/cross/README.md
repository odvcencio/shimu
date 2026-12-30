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

## Live Measured Results

```text
Host: linux/amd64, 20 CPUs (Intel(R) Core(TM) Ultra 9 285)
Toolchains: go version go1.25.1 linux/amd64 | kuda 0.23.0 (pure-Kuda native compiler, linux/amd64) [-O2 --io=uring] | rustc 1.90.0 (1159e78c4 2025-09-14) | Node v26.12.1 (from bin/build-manifest.json)
Mode: equal-body verification with framework-default headers
Workload: 5 cold starts (READY handshake + 1 /health, median) | keep-alive 8w x 2000 reqs (16000/endpoint, per-conn warmed 20 reqs) | cold burst 128 conns (barrier release)
```

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold 128 req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.server` + `std.http`) | 75.2 KiB | 960 µs | 69971 (102/219/381, 210B) | 74480 (100/208/313, 202B) | 4898 (26090, 3927) | 32128 / 0 / 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.37 MiB | 3551 µs | 55101 (124/292/626, 117B) | 68682 (110/191/299, 109B) | 4317 (29536, 2464) | 32128 / 0 / 0 | yes |
| Go `net/http` | 7.74 MiB | 5448 µs | 67304 (108/208/403, 117B) | 73830 (104/178/302, 109B) | 3128 (40895, 1102) | 32128 / 0 / 0 | yes |
| Node v26.12.1 `node:http` | 2.6 KiB (+143.36 MiB runtime) | 53785 µs | 58991 (97/346/583, 164B) | 75708 (81/248/406, 156B) | 23713 (5335, 1418) | 32128 / 0 / 0 | yes |
| Phoenix LiveView | — | — | unmeasured (no harness implementation in repo; elixir/mix not on PATH) | — | — | — | — |

Exact artifact byte counts from this build:

- `bin/shimu_srv`: `76,978 B` (`75.2 KiB`, built with `-O2 --io=uring`; `51.8 KiB` with `--io=poll`)
- `bin/rust_axum`: `1,432,088 B` (`1.37 MiB`)
- `bin/go_http`: `8,117,535 B` (`7.74 MiB`)
- `servers/node_ssr/server.mjs`: `2,636 B` (`2.6 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)

### Cold-Burst Before/After (`128` Concurrent Connections)

Two separate considerations apply when interpreting the earlier `1,467 req/s` (`p99 87,229 µs`) single-shot cold-burst result:

1. **Server scaling & I/O mode (verified improvement in `net/server/` + `build.sh`)**:
   - The previous `shimu_srv` built with `--io=poll` (128-slot listen backlog, 128 total task cap) and `8` fixed workers over a `128`-slot channel.
   - `shimu.net.server` now exports `PoolConfig`, mode-aware worker bounds (`ClampPoolWorkers` / `ValidPoolConfig` capped at `MAX_POLL_POOL_WORKERS = 64`; `ClampUringPoolWorkers` / `ValidUringPoolConfig` capped at `MAX_URING_POOL_WORKERS = 4000`), `DefaultPoolConfig()` (`64` workers, `256`-slot queue), `UringPoolConfig()` (`128` workers, `256`-slot queue), and `AcceptWithTimeout`. `SendKeepAliveBytes` already coalesces response headers + body into a single `2048 B` stack buffer write, and `Connection: close` already exits immediately without looping back to `Receive`.
   - `shimu_srv` derives `WORKER_COUNT` from `WORKER_GROUPS * WORKERS_PER_GROUP` (`8 × 8 = 64`, `74` total tasks including `main` and `Accept`, fitting inside both `--io=poll` and `--io=uring`) over a validated `256`-slot accept channel, and `build.sh` invalidates any stale `build-manifest.json` before compiling with `-O2 --io=uring` (with `SHIMU_IO_MODE=poll` fallback and runtime `ppoll` fallback when the kernel refuses `io_uring`).
   - Verify live `io_uring` rings on Linux with:
     ```bash
     ./bench/compete/cross/bin/shimu_srv --port 0 &
     pid=$!; sleep 0.1
     ls -l "/proc/${pid}/fd" | grep io_uring
     kill "${pid}"
     ```
2. **Single-shot dispersion vs 10-round medians (and scheduling-stall hypothesis)**:
   - On this WSL2 host, individual single-shot bursts exhibited occasional 25–40 ms pauses where 50–128 concurrent connections completed within 1–6 µs of each other upon resume (seen across Go, Axum, and Shimu). Host/VM scheduling jitter is a **hypothesis** for this dispersion; the data collected here does not independently prove equal impact across all runtimes.
   - **Important**: comparing single-shot vs 10-round medians **reverses** the relative ordering against Rust Axum and Go. The single-shot run favored Shimu (`4,898` vs `4,317` Axum / `3,128` Go), whereas the 10-round medians favor Rust Axum and Go:

| Server | Single-shot `crossbench` req/s (`p99 µs`) | 10-round median req/s (max, `p50` / `p99 µs`) |
| --- | ---: | ---: |
| `shimu_srv` (`64w`, `c256`, `--io=uring`) | 4,898 (26,090) | 33,434 (47,857, 2,696 / 3,924) |
| `shimu_srv` (`64w`, `c256`, `--io=poll`) | — | 13,853 (16,566, 5,933 / 9,182) |
| `rust_axum` (`axum 0.8` + `tokio`) | 4,317 (29,536) | 53,638 (71,402, 1,996 / 2,518) |
| `go_http` (`net/http`) | 3,128 (40,895) | 44,336 (69,899, 2,256 / 2,806) |

   - The 10-round comparison isolates **`--io=uring` vs `--io=poll`** at `64w/c256` (`2.4×` median throughput improvement); no repeated `8w` baseline was captured in that same 10-round sweep to separate worker-count gain from `--io=uring` alone.
   - **10-round aggregation & reproduction**: Each round runs a barrier-released 128-goroutine `GET /health` (`Connection: close`, `TCP_NODELAY`) burst measuring latency from the shared release timestamp. Per-round `p50` and `p99` use nearest-rank `sorted[(p*n+99)/100-1]`, and the reported numbers are the median of those 10 per-round values (`req/s`, `p50`, `p99`). To repeat against any compiled server binary in `bin/`, loop `./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --json` 10 times and aggregate `.results[].cold_burst` medians (or run an equivalent standalone barrier-burst loop against `--port 0` + `READY <port>`).

## Concurrency & Methodology Notes

- **Concurrency models differ across runtimes**:
  - `shimu_srv` runs a single `server.AcceptWithTimeout` loop feeding a 256-slot channel consumed by 64 fixed worker tasks (8×8 flat group, 74 total tasks) on Kuda's `--io=uring` runtime (4 OS worker threads, 4 `io_uring` rings, `listen` backlog 4096 capped by `net.core.somaxconn`).
  - `rust_axum` runs Tokio's multi-threaded async work-stealing runtime (`axum::serve`).
  - `go_http` spawns a goroutine per accepted connection on Go's `net/http` server.
  - `node_ssr` runs Node's single-threaded libuv event loop (`node:http`).
- **Single-run dispersion**: The table above reflects one fixed-order run on a shared WSL2 host. Cold-connection burst latency showed substantial run-to-run variance on this host (possibly due to 25–40 ms VM scheduling stalls; treated as a hypothesis, not independently isolated across all runtimes). Repeat trials in varied server order before drawing causal conclusions about accept-burst tails.
- **Reproducible Rust builds**: `servers/rust_axum/Cargo.lock` is committed and built with `--locked` into an explicit `--target-dir` inside `bench/compete/cross/`. No binaries or `target/` directories are committed.
