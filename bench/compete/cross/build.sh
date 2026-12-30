#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${ROOT}/../../.." && pwd)"
KUDA_BIN="${KUDA_BIN:-/home/draco/work/kuda-vnext/dist/kuda}"
GO_BIN="${GO_BIN:-/usr/local/go/bin/go}"
NODE_BIN="${NODE_BIN:-$(command -v node || true)}"

mkdir -p "${ROOT}/bin"

echo "[1/4] Building Shimu server (${KUDA_BIN} build -O2)..."
(cd "${REPO_ROOT}" && "${KUDA_BIN}" build -O2 -o "${ROOT}/bin/shimu_srv" ./bench/compete/cross/servers/shimu_srv)

echo "[2/4] Building Rust Axum server (cargo build --release --locked)..."
cargo build --release --locked \
  --manifest-path "${ROOT}/servers/rust_axum/Cargo.toml" \
  --target-dir "${ROOT}/servers/rust_axum/target"
cp "${ROOT}/servers/rust_axum/target/release/rust_axum" "${ROOT}/bin/rust_axum"

echo "[3/4] Building Go net/http server..."
(cd "${ROOT}/servers/go_http" && "${GO_BIN}" build -o "${ROOT}/bin/go_http" .)

echo "[4/4] Building Go loopback load driver..."
(cd "${ROOT}" && "${GO_BIN}" build -o "${ROOT}/bin/crossbench" ./cmd)

KUDA_VER="$("${KUDA_BIN}" version 2>/dev/null | head -n 1 || true)"
GO_VER="$("${GO_BIN}" version 2>/dev/null | head -n 1 || true)"
RUST_VER="$(rustc --version 2>/dev/null | head -n 1 || true)"
NODE_VER=""
if [ -n "${NODE_BIN}" ]; then
  NODE_VER="$("${NODE_BIN}" --version 2>/dev/null | head -n 1 || true)"
fi

python3 - "${ROOT}/bin/build-manifest.json" "${KUDA_BIN}" "${KUDA_VER}" "${GO_BIN}" "${GO_VER}" "${RUST_VER}" "${NODE_BIN}" "${NODE_VER}" <<'PY'
import json, sys, datetime
out, kuda_bin, kuda_ver, go_bin, go_ver, rust_ver, node_bin, node_ver = sys.argv[1:9]
data = {
    "built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "kuda_bin": kuda_bin,
    "kuda_version": kuda_ver,
    "go_bin": go_bin,
    "go_version": go_ver,
    "rustc_version": rust_ver,
    "node_bin": node_bin,
    "node_version": node_ver,
}
with open(out, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2)
    f.write("\n")
PY

echo "Built all artifacts in ${ROOT}/bin:"
ls -lh "${ROOT}/bin"
