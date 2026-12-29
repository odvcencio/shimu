# Compiler gaps

The [documentation site](site/README.md), `examples/kdm_app` and `examples/markup` build with native Kuda including [package support for Kuda Markup](https://github.com/odvcencio/kuda/pull/398). The compiler embeds Markdown at build time. The site uses streaming components to write into the active response. Run these checks from the project root.

```sh
kuda check site/pages
kuda test examples/kdm_app
kuda run examples/markup
```

The older Facet example still uses [browser runtime files](#browser-runtime-files). The compiler messages below document the behavior of `kuda 0.18.0` on Linux amd64. Use them to diagnose an older toolchain.

## Kuda Markup components in 0.18.0

A `.kdm` file holds HTML components that compile to Kuda functions. The native compiler finds the file and stops.

`hello.kdm`:

```html
package main

component Hello() {
  <p>Hello</p>
}
```

`page.kd`:

```kuda
pkg gap

// Leaves out RenderHello, which hello.kdm defines.
func Page(mut out: []mut u8) -> usize {
    return RenderHello(out, b"", b"")
}
```

```text
$ kuda check .
KD2415 not supported by the native compiler yet: the .kdm component ./hello.kdm
```

New apps do not need this. `shimu new` makes HTML files with `{{name}}` fields, and the `shimu` command turns those into Kuda.

## Markdown at compile time in 0.18.0

`@mdpp` turns a Markdown literal into HTML bytes while the program compiles, and `@mdpp_file` does the same with a file. Save this as `note.kd`.

```kuda
pkg gap

func Note() -> []u8 {
    // The native compiler refuses this line.
    return @mdpp("# Hello")
}
```

```text
$ kuda check .
./note.kd:5:13: KD2415 at byte 89: not supported by the native compiler yet: the intrinsic @mdpp
```

## Language features on WebAssembly

A build with `--target=wasm32` accepts functions over numbers, slices, fixed arrays and plain structs. `kuda check` passes on each program below, and the WebAssembly build then stops with `lowering failed` and no line number. That makes these gaps slow to find in a larger package.

A method with a receiver:

```kuda
struct Counter {
    n: u32,
}

func (c: &mut Counter) Add() -> u32 {
    c.n += 1u32
    return c.n
}

func Press() -> u32 {
    var counter: Counter
    return counter.Add()
}
```

```text
$ kuda build --target=wasm32 press.kd press.wasm
kuda: lowering failed (4 errors)
```

An optional result:

```kuda
func find(x: u32) -> ?u32 {
    if x == 0u32 {
        return none
    }
    return some(x)
}

func Pick(x: u32) -> u32 {
    return find(x) ?? 7u32
}
```

```text
$ kuda build --target=wasm32 pick.kd pick.wasm
kuda: lowering failed (1 errors)
```

A field with a fixed byte order, such as `u32le`:

```kuda
struct Head {
    magic: u32le,
}

func Magic(x: u32) -> u32 {
    let head = Head.{ magic: x as u32le }
    return head.magic as u32
}
```

```text
$ kuda build --target=wasm32 magic.kd magic.wasm
kuda: lowering failed (1 errors)
```

A package that ships with the compiler, such as `std.text`:

```kuda
import std.text

func Put(mut out: []mut u8) -> usize {
    return text.Put(out, 0, b"abc")
}
```

```text
$ kuda build --target=wasm32 put.kd put.wasm
kuda: lowering failed (1 errors)
```

One gap gives no message at all. `@export` should set the name that JavaScript sees, and the build ignores it. `site/scene/` and `examples/shimu-app` depend on such names.

```kuda
@export("add_two")
func AddTwo(x: u32) -> u32 {
    return x + 2u32
}
```

```text
$ kuda build --target=wasm32 add.kd add.wasm
$ node -p 'WebAssembly.Module.exports(new WebAssembly.Module(fs.readFileSync("add.wasm")))'
[ { name: 'AddTwo', kind: 'function' } ]
```

Packages meant for the browser avoid all five: they use free functions over `[]mut State`, plain integers, no `std` imports, and the Kuda names of their functions. [`game/runtime/runtime.kd`](game/runtime/runtime.kd) and [`netplay/wasm_core.kd`](netplay/wasm_core.kd) are good models.

## Browser runtime files

The [Facet example](examples/shimu-app/client.kd) loads two script files that the Go-based compiler generated with `--target=js`. The native compiler has no such target.

```text
$ kuda build --target=js --browser-runtime -o boot.js
kuda: unknown flag "--browser-runtime" for "kuda build"
```

New apps use the modules in [`web/runtime/`](web/runtime) instead, which are ordinary JavaScript files. To run the example, build its three browser files with the Go-based compiler and the server with `kuda`, then open <http://127.0.0.1:8080/>. Set `KUDA_MARKUP_BIN` to the path of the Go-based compiler first.

```sh
mkdir -p dist
"$KUDA_MARKUP_BIN" build --target=js --browser-runtime -o dist/boot.js
"$KUDA_MARKUP_BIN" build --target=js --gpu-runtime -o dist/gpu.js
"$KUDA_MARKUP_BIN" build --target=wasm32 -o dist/client.wasm examples/shimu-app/client.kd
kuda build -o dist/shimu-server cmd/shimu-server
./dist/shimu-server
```

## `as_bytes` on a fixed array

Save this as `size.kd`.

```kuda
pkg gap

func Size() -> usize {
    var buf: [32]u8
    // The native compiler refuses this line. Write buf[..] instead.
    let whole = buf.as_bytes()
    return whole.len
}
```

```text
$ kuda check .
./size.kd:6:21: KD2415 at byte 141: not supported by the native compiler yet: the method as_bytes of [32]u8
```
