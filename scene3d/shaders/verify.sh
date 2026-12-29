#!/usr/bin/env bash
set -euo pipefail

# Compiles all Shimu scene3d Selena .sel sources to WGSL, validates every emitted
# shader with naga, and checks entry-point parity with web/scene3d/shaders.mjs.

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$HERE/../.." && pwd)"
SELENA_DIR="${SELENA_DIR:-$REPO_ROOT/../selena}"
SELENA_BIN="${SELENA_BIN:-$SELENA_DIR/bin/selena}"
NAGA_BIN="${NAGA_BIN:-$(command -v naga || echo "$HOME/.cargo/bin/naga")}"
SHADERS_MJS="$REPO_ROOT/web/scene3d/shaders.mjs"

if [[ ! -x "$SELENA_BIN" ]]; then
  echo "error: selena binary not found (set SELENA_BIN)" >&2
  exit 1
fi
if [[ ! -x "$NAGA_BIN" ]]; then
  echo "error: naga binary not found (set NAGA_BIN)" >&2
  exit 1
fi

TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

compile_mat() {
  local src="$1"
  local mat="$2"
  local out="$TMPDIR/mat_$mat"
  "$SELENA_BIN" --material "$mat" "$src" "$out" >/dev/null
  "$NAGA_BIN" "$out/render.wgsl"
  echo "[selena+naga OK] $mat ($(wc -c < "$out/render.wgsl") B)"
}

compile_mat "$HERE/foundry_film.sel" "FoundryFilm"
compile_mat "$HERE/contact.sel" "ContactInk"
compile_mat "$HERE/vfx_selena.sel" "SurgeVortex"
compile_mat "$HERE/vfx_selena.sel" "SurgeRing"
compile_mat "$HERE/vfx_selena.sel" "FurnaceShaft"
compile_mat "$HERE/vfx_selena.sel" "ContactShadow"

if [[ -d "$SELENA_DIR/cmd/selena" ]]; then
  (cd "$SELENA_DIR" && go run ./cmd/selena compute emit wgsl -o "$TMPDIR/embers.wgsl" "$HERE/embers.sel")
  "$NAGA_BIN" "$TMPDIR/embers.wgsl"
  echo "[selena-compute+naga OK] embers.sel ($(wc -c < "$TMPDIR/embers.wgsl") B)"
fi

if [[ -f "$SHADERS_MJS" ]]; then
  node -e "
    import('$SHADERS_MJS').then(({ SHADERS }) => {
      const checks = [
        ['post', ['fs_post', 'agxTonemap', 'shockCenter', 'beastPulse', 'speedLines', 'impactFlash', 'heatTime']],
        ['pbr', ['fs_main', 'morphDissolve', 'morphPulse']],
        ['surgeVfx', ['fs_surge_vortex', 'fs_surge_ring', 'fs_furnace_shaft']],
        ['contactShadow', ['vs_contact_shadow', 'fs_contact_shadow']],
        ['contactInk', ['vs_contact_ink', 'fs_contact_ink']],
        ['emberCompute', ['simulateEmbers', '@workgroup_size(64)']],
        ['emberRender', ['vs_ember', 'fs_ember']],
      ];
      for (const [key, tokens] of checks) {
        if (!SHADERS[key]) throw new Error('missing SHADERS.' + key);
        for (const t of tokens) {
          if (!SHADERS[key].includes(t)) throw new Error('SHADERS.' + key + ' missing ' + t);
        }
      }
      console.log('[parity OK] web/scene3d/shaders.mjs matches all Selena shaders & morph uniforms');
    }).catch((err) => { console.error(err); process.exit(1); });
  "
fi
