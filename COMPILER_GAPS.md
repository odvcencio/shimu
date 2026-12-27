# Kuda compiler and library gaps

The first reports used Kuda 0.10.2 (fac6f45) and ftlc 0.4.23 on x86-64 Linux.
The commands below use `K=kuda`. Diagnostics quote the relevant lines.

## SHIMU-GAP-001 · FIXED in feat/shimu-web-net-primitives

The original file build omitted local package linkage. With the root manifest and
`bytes/bytes.kd` in this tree, the original probe in `examples/studio/selftest.kd` was

```kuda
pkg studio
import shimu.bytes
func main() -> i32 {
    var buf: [32]u8
    let n = bytes.Put(buf[..], 0, b"abc")
    return n as i32
}
```

`$K build -o .kuda/proof/q examples/studio/selftest.kd` reported

```text
FTLC[generic] error: 5:17 use of undeclared identifier 'bytes__Put' (examples/studio/selftest.kd)
```

The wasm32 file build also returned success with only main in the receipt.
The new build resolves the enclosing package. The following commands produce
byte-identical file and directory outputs on each target.

```sh
mkdir -p dist
for t in c23 wasm32
do
    "$K" build --no-cache --target="$t" -o "dist/file.$t" examples/shimu-app/client.kd
    "$K" build --no-cache --target="$t" -o "dist/dir.$t" examples/shimu-app
    cmp "dist/file.$t" "dist/dir.$t"
done
```

## Fixed while building the protocol and client probes

- **WASM32 fixed-array slicing · FIXED in feat/shimu-web-net-primitives.**
  `var buf: [64]u8` followed by `buf[..]` used to emit an invalid
  `i64.shr_u` on the array address. The compiler now lowers the known
  element count. The client and HMAC vectors exercise this path.
- **Imported nominal types · FIXED in feat/shimu-web-net-primitives.**
  The incremental checker now resolves imported parameters such as
  `&mut crypto.Sha1State` and fields of imported results such as
  `web.Parse(...).state` in the declaring package.
- **Freestanding OS calls · FIXED in feat/shimu-web-net-primitives.**
  WASM32 previously synthesized host imports for native sockets and
  `rand.fill`. Freestanding C23 and WASM32 now return errno 95.

## SHIMU-GAP-002 · FIXED in feat/shimu-gosx-round2

The old file checker reported `KD2002` on `island.Dispatch` and `island.Label`
when the client imported `shimu.web.dom as island`. It now finds the enclosing
manifest and checks the same package graph as a directory build. The current
client links both `island.Update` and `kgpu.Frame`.

```sh
"$K" check --no-cache examples/shimu-app/client.kd
# pkgs=11 funcs=250 diags=0
```

## SHIMU-GAP-003 · FIXED in feat/shimu-gosx-round2

The file runner used to emit undeclared `island__Dispatch` and
`island__Label` calls. It now resolves local imports and runs the client's
native event checks.

```sh
"$K" run --no-cache examples/shimu-app/client.kd
# exit 0
```

## Two more fixes in feat/shimu-gosx-round2

- An inferred imported struct literal such as
  `var signal = web.SharedSignal.{subscribers: 3}` lost its package in
  the checker. The checker now resolves `signal.subscribers`.
- Given `var buf: [32]u8`, lowering `buf.as_bytes()` now passes the
  complete fixed array as a slice. The web tests exercise both targets.

## SHIMU-GAP-004 · FIXED in odvcencio/kuda PR #114 (cacd351)

`verify` previously read one source file, omitting definitions from imported
packages and failing with `is a directory` on a package directory. It now
resolves the enclosing package via `enclosingPackage` / `isKudaProject` and
compiles the package graph with `Target: 0` (skipping DCE so `verify`/`test`
blocks and private contract functions are preserved), while keeping standalone
single-file `kuda verify` and `.kdm` routing unchanged.

On `examples/shimu-app/client.kd` and `examples/shimu-app`, both commands now
resolve the exact same project graph and report identical `KD4202` capability
enforcement findings (because `Target: 0` includes imported `x.web` and
`x.scene3d` host-tree helpers beyond `kuda.toml [capabilities]`):

```text
$ kuda verify --json examples/shimu-app/client.kd
kuda verify: KD4202: function x_web__DomTree_open_island requires /dom/island:rw, which exceeds kuda.toml [capabilities]
kuda verify: KD4202: function x_web__DomTree_open_nav requires /dom/nav:rw, which exceeds kuda.toml [capabilities]
kuda verify: KD4202: function x_scene3d__GpuTree_open_ctl requires /gpu/ctl:ctl, which exceeds kuda.toml [capabilities]
kuda verify: KD4202: function x_scene3d__GpuTree_open_buf requires /gpu/buf:rw, which exceeds kuda.toml [capabilities]
kuda verify: KD4202: function x_scene3d__GpuTree_open_submit requires /gpu/submit:wo, which exceeds kuda.toml [capabilities]
# exit 1

$ kuda verify --json examples/shimu-app
# identical 5 KD4202 lines, exit 1
```

Note: when verifying `examples/scene3d_wasm/main.kd` in `odvcencio/kuda`,
project-wide `verify` also surfaces 9 pre-existing `slice_bounds` contract
counterexamples inside imported `x.scene3d` (`x_scene3d__word`,
`x_scene3d__put`, and `x_scene3d__crc32c`). `kudac/cli_parity_test.go`
compares standalone single-file copies for `kudac` parity (matching `kuda check`).

Check the linked functions and their effects in
`dist/client.wasm.kdreceipt.json` after each build.
