# Kuda compiler and library gaps

Reproduced with Kuda 0.10.2 (fac6f45) and ftlc 0.4.23 on x86-64 Linux.
The commands below use `K=/tmp/kuda-kor-bin`. Diagnostics quote the relevant lines.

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

## KOR-GAP-002 · open · single-file check

The file checker still indexes only the selected file. The client imports
`kor.web.dom as island`. The directory check resolves both functions.

```sh
"$K" check --no-cache examples/kor-app/client.kd
# KD2002 at island.Dispatch and island.Label
"$K" check --no-cache examples/kor-app
# diags=0
```

## KOR-GAP-003 · open · single-file run

The script runner still emits calls without the local package definitions.
The directory run and the compiled executable both exit 0.

```sh
"$K" run --no-cache examples/kor-app/client.kd
# FTLC error at island__Dispatch and island__Label, undeclared identifiers
"$K" run --no-cache examples/kor-app
# exit 0
```
