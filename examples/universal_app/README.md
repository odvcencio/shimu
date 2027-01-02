# Universal App (`.kdm` -> Web + Pure-GPU Vulkan Desktop + Shared DeltaDB)

A single [`pages/app.kdm`](./pages/app.kdm) compiles via `shimu split --gpu-ui` into:

- **Web stack** (`static_gen.kd`, `graph_gen.kd`, `server_gen.kd`, `browser/island_gen.kd` -> `island.js`)
- **Offline pure-GPU Vulkan native desktop app** (`gpu/gpu_app_gen.kd`) with zero WebView, zero `/net:rw`, and zero `/proc:exec` on `main()`
- **Shared persistent DeltaDB v0.10.0 store** (`shimu.web.store.owned`) using the exact same query key layout (`count`, `note`, `active`)

## Split & Run

```sh
shimu split examples/universal_app/pages/app.kdm --gpu-ui --out .universal_out
cat > .universal_out/gpu/kuda.toml <<'EOF'
[package]
name = "universal_gpu_app"
version = "0.1.0"
edition = "2026"

[dependencies]
shimu = "github.com/odvcencio/shimu@v0.14.0"
deltadb = "github.com/odvcencio/deltadb@v0.10.0"

[replace]
"github.com/odvcencio/shimu" = "<path-to-shimu>"

[targets]
enabled = ["bin"]

[capabilities]
# main() uses zero /net:rw and zero /proc:exec; /net:rw is kept solely for
# transitively imported deltadb@v0.10.0/client/client.kd (Kuda 0.26.0 KD4202).
allow = ["/gpu:rw", "/window:rw", "/clock:ro", "/io/stdout:wo", "/io/stderr:wo", "/fs:rw", "/net:rw"]
EOF
kuda build --wayland-display -o .universal_out/universal_gpu .universal_out/gpu
.universal_out/universal_gpu --wayland --data-dir data/universal_app
```

Headless snapshot & mutation:

```sh
.universal_out/universal_gpu --headless --data-dir data/universal_app --smoke-frames 1 \
  --simulate-click 0 --simulate-type "gpu-saved" --simulate-toggle 0 --simulate-orbit 120,-40 \
  --shot /tmp/shimu-v014-universal-after.png
```

## Strict Release Seal Note

On Kuda `0.26.0`, `--seal` on dynamic Vulkan/Wayland ELFs currently returns
`--seal: unexpected ELF header layout` (see [`docs/RELEASE.md`](../../docs/RELEASE.md));
static non-Vulkan binaries support strict sealing.

## E2E Verification

```sh
kuda test ./examples/universal_app
```
