# Live patches with KDB

KDB, short for Kuda DOM Binary, changes parts of a page that is already open. The server or a WebAssembly module writes a small binary frame, and a short script applies it. The [KDB studio](/kdb) lets you press every operation and see its bytes.

To start from a working client, try [browser code and islands](/docs/browser-islands). For exact reader and writer signatures, use the [KDB API](/docs/api/web/kdb).

## Write a frame

Mark the elements that may change with `data-kdb`:

```html
<p data-kdb="status">Waiting</p>
<progress data-kdb="bar" max="10"></progress>
```

Then name them in Kuda. `HashID` turns a name into the number that travels in the frame.

```kuda
import shimu.web.kdb

func Progress(mut out: []mut u8, revision: u32) -> usize {
    var frame: kdb.Writer
    guard frame.Init(out) && frame.SetRevision(revision) else {
        return 0
    }
    frame.Text(kdb.HashID(b"status"), b"Halfway")
    frame.Attr(kdb.HashID(b"bar"), b"value", b"5")
    return frame.Finish()
}
```

The result is the length of the frame: 49 bytes here. It is 0 if the buffer was too small.

## Apply it in the browser

`web/kdb/kdb.js` is one module without dependencies. Copy it to `public/`. In Nightwatch, also add its path to the list of files in `server/dashboard.kd`.

```js
import { applyKdb } from "/kdb.js"

const reply = await fetch("/progress")
applyKdb(await reply.arrayBuffer())
```

Text, attributes, classes, styles and list rows never pass through `innerHTML`. The one operation that carries HTML calls the function you pass as `opts.sanitize`. If you pass none, the HTML is shown as text.

## Read a frame in Kuda

`Reader` checks the frame before you see an operation. `NextOp` returns `none` at the end.

```kuda
import shimu.web.kdb

func CountTexts(frame: []u8) -> usize {
    var reader: kdb.Reader
    guard reader.ParseHeader(frame) else {
        return 0
    }
    var texts: usize = 0
    while true {
        let next = reader.NextOp()
        guard next.is_some() else {
            break
        }
        if next.val.op == kdb.KDB_TEXT {
            texts += 1
        }
    }
    return texts
}
```

`next.val.Key(frame)` and `next.val.Val(frame)` return the name and the value of an operation.

## Look up an operation

| Code | Method | Key | Value | What the browser does |
| --- | --- | --- | --- | --- |
| `1` | `Text` | empty | text | Replaces the text |
| `2` | `Attr` | attribute | text | Sets the attribute. With flag `1` and an empty value, removes it. |
| `3` | `Prop` | property | text | Sets the property. `true` and `false` become booleans. |
| `4` | `Class` | class | text | Adds the class. `0` or `-` removes it, and `toggle` switches it. |
| `5` | `Style` | CSS property | text | Sets the property, or removes it if the value is empty |
| `6` | `Html` | empty | HTML | Calls `opts.sanitize`, or shows the value as text |
| `7` | `Remove` | empty | empty | Removes the element |
| `8` | `AppendText` | empty | text | Adds text at the end |
| `9` | `Signal` | name | text | Calls `opts.onSignal` and sends a `kdb:signal` event |
| `10` | `MorphList` | tag, `li` if empty | rows, one per line | Replaces the children with one element per row |

`Prop` ignores `__proto__`, `constructor` and `prototype`.

## Read the bytes

You need this only to write your own encoder. All numbers are little-endian, and nothing is padded.

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 4 bytes | `4b 44 42 31`, the letters `KDB1` |
| 4 | 1 byte | Version, `1` |
| 5 | 1 byte | Flags. `0x10` means that a revision follows. |
| 6 | 2 bytes | Number of operations |
| 8 | 4 bytes | Revision, only with flag `0x10` |

Each operation has a header of 12 bytes, followed by the key and the value.

```kuda
@wire(size = 12, align = 4)
struct OpHeader {
    target_id: u32le,
    val_len: u32le,
    key_len: u16le,
    op: u8,
    flags: u8,
}
```

`target_id` is the 32-bit FNV-1a hash of the name:

```kuda
func HashID(name: []u8) -> u32 {
    var hash: u32 = 2166136261u32
    for b in name {
        hash = (hash ^ (b as u32)) * 16777619u32
    }
    return hash
}
```

## Know the limit on WebAssembly

The `Writer` works on the server. The native Kuda compiler cannot build it for WebAssembly yet, because it uses methods and fixed byte orders. The studio on this site has a small writer of its own.
