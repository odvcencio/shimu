# Kuda compiler and library gaps

The first reports used Kuda 0.10.2 (fac6f45) and ftlc 0.4.23 on x86-64 Linux.
The commands below use `K=kuda`. Diagnostics quote the relevant lines.

## KOR-GAP-001 · FIXED in feat/kor-web-net-primitives

The original file build omitted local package linkage. With the root manifest and
`bytes/bytes.kd` in this tree, the original probe in `examples/studio/selftest.kd` was

```kuda
pkg studio
import kor.bytes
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
    "$K" build --no-cache --target="$t" -o "dist/file.$t" examples/kor-app/client.kd
    "$K" build --no-cache --target="$t" -o "dist/dir.$t" examples/kor-app
    cmp "dist/file.$t" "dist/dir.$t"
done
```

## Fixed while building the protocol and client probes

- **WASM32 fixed-array slicing · FIXED in feat/kor-web-net-primitives.**
  `var buf: [64]u8` followed by `buf[..]` used to emit an invalid
  `i64.shr_u` on the array address. The compiler now lowers the known
  element count. The client and HMAC vectors exercise this path.
- **Imported nominal types · FIXED in feat/kor-web-net-primitives.**
  The incremental checker now resolves imported parameters such as
  `&mut crypto.Sha1State` and fields of imported results such as
  `web.Parse(...).state` in the declaring package.
- **Freestanding OS calls · FIXED in feat/kor-web-net-primitives.**
  WASM32 previously synthesized host imports for native sockets and
  `rand.fill`. Freestanding C23 and WASM32 now return errno 95.

## KOR-GAP-002 · FIXED in feat/kor-gosx-round2

The old file checker reported `KD2002` on `island.Dispatch` and `island.Label`
when the client imported `kor.web.dom as island`. It now finds the enclosing
manifest and checks the same package graph as a directory build. The current
client links both `island.Update` and `kgpu.Frame`.

```sh
"$K" check --no-cache examples/kor-app/client.kd
# pkgs=11 funcs=250 diags=0
```

## KOR-GAP-003 · FIXED in feat/kor-gosx-round2

The file runner used to emit undeclared `island__Dispatch` and
`island__Label` calls. It now resolves local imports and runs the client's
native event checks.

```sh
"$K" run --no-cache examples/kor-app/client.kd
# exit 0
```

## Two more fixes in feat/kor-gosx-round2

- An inferred imported struct literal such as
  `var signal = web.SharedSignal.{subscribers: 3}` lost its package in
  the checker. The checker now resolves `signal.subscribers`.
- Given `var buf: [32]u8`, lowering `buf.as_bytes()` now passes the
  complete fixed array as a slice. The web tests exercise both targets.

## KOR-GAP-004 · open · project verification

`verify` reads one source file. Its ledger for the client covers the entry
file and omits definitions from imported packages. Passing the directory
fails. A successful file verification therefore gives no project-wide
assurance about the island and scene code.

```sh
"$K" verify --json examples/kor-app/client.kd
# package "client", no kor_web_dom__Update definition
"$K" verify --json examples/kor-app
# kuda verify: read examples/kor-app: read examples/kor-app: is a directory
```

For now, check the linked functions and their effects in
`dist/client.wasm.kdreceipt.json` after the build.
