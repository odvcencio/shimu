# Build and verify a strict Linux release

Use `shimu release --seal=strict` to check a native application, bundle
its verification report and require a matching Kuda receipt. The profile
currently supports Linux amd64 (`linux/arm64` sealing is not yet enabled
in `desktopBuildLayout`). Use `--seal` for the existing general release flow.

## Try a stdout-only app

Put these files in a new application directory. The example uses Shimu's
HTML escaping routine, embeds two small public assets and writes to stdout.
It needs Kuda 0.26.0 (or 0.24.2+ for legacy stdout-only apps) and a locally available
Shimu dependency.

`kuda.toml`

```toml
[package]
name = "trial"
version = "0.1.0"
edition = "2026"

[dependencies]
shimu = "github.com/odvcencio/shimu@v0.14.0"

[targets]
enabled = ["bin"]

[capabilities]
allow = ["/io/stdout:wo"]
```

`main.kd`

```kuda
pkg main
import shimu.web.stream

@constant_time
func Mask(value: u64) -> u64 { return value & 255u64 }

@realtime(max_stack = 4KiB, alloc = 0)
@no_panic
func Bound(value: u64) -> u64 { return Mask(value) }

func Allowed(count: u64) -> bool { return count < 8u64 }

verify "limited live slots"(count: u64) {
    verify.invariant(!Allowed(count) || count <= 7u64, "within bound")
}

@assert_fact(allocates == none)
func main() uses /io/stdout:wo {
    let proof = @embed_str("shimu.proofs")
    let js = @embed_str("public/player.js")
    let payload = @embed_bytes("public/demo.wasm")
    var out: [64]u8
    let n = stream.EscapeSlotText(out[..], 0, b"Seal & render")
    println("{} {} {} {} {}", out[0..n].as_str(), js.len, payload.len, Bound(512), proof.len)
}
```

Create the sample assets, build and verify the release from that directory.
Use a fresh output directory on every run.

```sh
mkdir public
printf 'export const ready = true;\n' > public/player.js
printf '\000asm\001\000\000\000' > public/demo.wasm
shimu release --seal=strict --embed-assets --out dist
shimu release --verify dist/release-receipt.json --seal=strict
./dist/app.AppDir/usr/bin/app
```

The program prints `Seal &amp; render` and the resource sizes. The verification
report size varies by compiler. You can inspect the native policy independently.

```sh
kuda verify-receipt --require-facts --require-ct --require-rt --json dist/app.AppDir/usr/bin/app
```

## What the strict checks cover

- A successful `kuda verify --json` must report at least one checked
  `@no_panic` function and one proved block with at least one invariant.
  Every reported block must pass. When the compiler supplies a block count
  it must match the number of records. Shimu rejects overflow and requires
  the verifier to return the same report after substituting the final proof
  resource.
- Reference `@embed_str("shimu.proofs")` in reachable code. Kuda only
  emits resources the program uses. Shimu checks the exact report bytes
  in the executable. For ordinary development builds, pass
  `--embed shimu.proofs=<placeholder-file>` to Kuda along with the asset
  bindings.
- If `public/` exists, specify `--embed-assets`. Every nonempty regular
  file must appear in the executable. Reference each file by its public path with `@embed_str` or `@embed_bytes`.
  Kuda 0.26.0 does not emit an embedded-resource manifest in
  `verify-receipt`, so Shimu checks that each file's exact bytes appear in the
  executable (tiny files whose bytes already appear in code, literals or proof
  JSON can match by substring). Keep credentials outside `public/`. Hidden
  entries, symbolic links and unsupported file types fail the build. The
  limits are 29 public files, four nested directory levels, and 16 MiB of
  combined Kuda inputs including the proof report. Do not place `--sbom`
  inside `public/`.
- The build uses `--seal=strict --facts`. Shimu checks the strict
  receipt, target platform, denied or scoped file writes, verified
  constant-time and realtime functions, the facts digest, matching `.seal.json`
  sidecar fields and an explicit allocation-free fact for the entry point. Use
  `@assert_fact(allocates == none)` to enforce that condition at compile
  time too. Reports are limited to 64 KiB for proofs and 1 MiB for facts.
- Keep the original directory layout for offline Shimu verification.
  The receipt covers the executable, the public inputs and the adjacent
  `.facts.json`, `.seal.json` and `.proofs.json` files. Verification
  needs Kuda, the receipt and these files. It does not rebuild the source
  or re-run the prover. The proof inventory records compiler checks.
  Only the declared predicates and covered functions were checked.

## Display flag for pure-GPU desktop releases

Pass `--display=wayland` or `--display=direct` with `--seal=strict` to forward
`--wayland-display` or `--direct-display` to `kuda build --seal=strict`:

```sh
shimu release --seal=strict --display=wayland --out dist
shimu release --seal=strict --display=direct --out dist
```

The flag is rejected without `--seal=strict`, on `--verify`, when duplicated,
or with any value other than `wayland` or `direct`. When omitted, web and CLI
builds keep their existing default without any display flag.

> **Kuda 0.26.0 limitation:** Dynamic-linked Linux Vulkan/Wayland window
> binaries (7 ELF program headers including `PT_INTERP` and `PT_DYNAMIC`, built
> with `std.window` and `--wayland-display` or `--direct-display`) and Vulkan
> compute binaries currently fail inside `kuda build --seal` / `--seal=strict`
> with `--seal: unexpected ELF header layout`. `shimu release --seal=strict`
> fails closed and surfaces the compiler error without suppressing it. Static
> shader-generation binaries that import `shimu.desktop.gpu_ui` without Vulkan
> execution or `std.window` seal cleanly and verify
> `"valid":true,"mode":"strict","facts_verified":true`.

## Pin the native signing key

The unsigned profile checks consistency. To establish the signer, keep the
key file outside the source tree and pin its public key independently.
Use a key file from `kuda mod keygen --out <new-key-file>` and save only
the public key as 3,904 hex digits or 1,952 raw bytes in a separate file.
Do not transfer the signing key with the release.

```sh
shimu release --seal=strict --embed-assets --out signed \
  --seal-key ../release.key --seal-pub ../trusted.pub
shimu release --verify signed/release-receipt.json --seal=strict \
  --seal-pub ../trusted.pub
```

Kuda signs the embedded receipt with ML-DSA-65. Verification of a signed
binary requires the trusted public key. The CLI reports this separately
from the optional Shimu receipt sidecars. `--sign-key` authenticates the
Shimu JSON with HMAC and `--mldsa-key` signs that JSON. Those sidecars
cover the external receipt metadata. The native signature covers the
Kuda binary receipt.

A failed build can leave intermediate files in the new output directory.
Ship only a build whose strict check and receipt verification both passed.
