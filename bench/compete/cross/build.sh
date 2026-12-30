#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${ROOT}/../../.." && pwd)"
KUDA_BIN="${KUDA_BIN:-/home/draco/work/kuda-vnext/dist/kuda}"
GO_BIN="${GO_BIN:-/usr/local/go/bin/go}"

mkdir -p "${ROOT}/bin"

echo "[1/4] Building Shimu server (kuda build -O2)..."
(cd "${REPO_ROOT}" && "${KUDA_BIN}" build -O2 -o "${ROOT}/bin/shimu_srv" ./bench/compete/cross/servers/shimu_srv)

echo "[2/4] Building Rust Axum server (cargo build --release)..."
cargo build --release --manifest-path "${ROOT}/servers/rust_axum/Cargo.toml"
cp "${ROOT}/servers/rust_axum/target/release/rust_axum" "${ROOT}/bin/rust_axum"

echo "[3/4] Building Go net/http server..."
(cd "${ROOT}/servers/go_http" && "${GO_BIN}" build -o "${ROOT}/bin/go_http" .)

echo "[4/4] Building Go loopback load driver..."
(cd "${ROOT}" && "${GO_BIN}" build -o "${ROOT}/bin/crossbench" ./cmd)

echo "Built all artifacts in ${ROOT}/bin:"
ls -lh "${ROOT}/bin"
