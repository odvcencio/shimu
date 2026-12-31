#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${ROOT}/../../.." && pwd)"
KUDA_BIN="${KUDA_BIN:-/home/draco/work/kuda-vnext/dist/kuda}"
GO_BIN="${GO_BIN:-/usr/local/go/bin/go}"
NODE_BIN="${NODE_BIN:-$(command -v node || true)}"

SHIMU_IO_MODE="${SHIMU_IO_MODE:-uring}"
SHIMU_BUILD_FLAGS="-O2 --io=${SHIMU_IO_MODE}"

mkdir -p "${ROOT}/bin"
rm -f "${ROOT}/bin/build-manifest.json" "${ROOT}/bin/build-manifest.json.tmp"

echo "[1/4] Building Shimu reactive server (${KUDA_BIN} build ${SHIMU_BUILD_FLAGS})..."
if ! (cd "${ROOT}/servers/shimu_reactive" && "${KUDA_BIN}" build -O2 "--io=${SHIMU_IO_MODE}" -o "${ROOT}/bin/shimu_reactive" .); then
  if [ "${SHIMU_IO_MODE}" = "uring" ]; then
    echo "warning: --io=uring build failed; falling back to --io=poll" >&2
    SHIMU_IO_MODE="poll"
    SHIMU_BUILD_FLAGS="-O2 --io=poll"
    (cd "${ROOT}/servers/shimu_reactive" && "${KUDA_BIN}" build -O2 --io=poll -o "${ROOT}/bin/shimu_reactive" .)
  else
    exit 1
  fi
fi

echo "[2/4] Building Rust reactive server (cargo build --release --locked)..."
cargo build --release --locked \
  --manifest-path "${ROOT}/servers/rust_reactive/Cargo.toml" \
  --target-dir "${ROOT}/servers/rust_reactive/target"
cp "${ROOT}/servers/rust_reactive/target/release/rust_reactive" "${ROOT}/bin/rust_reactive"

echo "[3/4] Building Go net/http reactive server..."
(cd "${ROOT}/servers/go_reactive" && "${GO_BIN}" build -o "${ROOT}/bin/go_reactive" .)

echo "[4/4] Building Go reactive benchmark driver..."
(cd "${ROOT}" && "${GO_BIN}" build -o "${ROOT}/bin/reactivebench" ./cmd)

KUDA_VER="$("${KUDA_BIN}" version 2>/dev/null | head -n 1 || true)"
GO_VER="$("${GO_BIN}" version 2>/dev/null | head -n 1 || true)"
RUST_VER="$(rustc --version 2>/dev/null | head -n 1 || true)"
NODE_VER=""
if [ -n "${NODE_BIN}" ]; then
  NODE_VER="$("${NODE_BIN}" --version 2>/dev/null | head -n 1 || true)"
fi

python3 - "${ROOT}/bin/build-manifest.json.tmp" "${KUDA_BIN}" "${KUDA_VER}" "${SHIMU_IO_MODE}" "${SHIMU_BUILD_FLAGS}" "${GO_BIN}" "${GO_VER}" "${RUST_VER}" "${NODE_BIN}" "${NODE_VER}" <<'PY'
import json, sys, datetime
out, kuda_bin, kuda_ver, shimu_io_mode, shimu_build_flags, go_bin, go_ver, rust_ver, node_bin, node_ver = sys.argv[1:11]
data = {
    "built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "kuda_bin": kuda_bin,
    "kuda_version": kuda_ver,
    "shimu_io_mode": shimu_io_mode,
    "shimu_build_flags": shimu_build_flags,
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
mv "${ROOT}/bin/build-manifest.json.tmp" "${ROOT}/bin/build-manifest.json"

echo "Built all reactive benchmark artifacts in ${ROOT}/bin:"
ls -lh "${ROOT}/bin"
