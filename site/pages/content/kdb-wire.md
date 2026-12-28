# KDB v1 wire protocol

**KDB v1** (*Kuda DOM Binary*) is a compact, little-endian binary protocol for streaming DOM patches from freestanding zero-import WebAssembly or server events without JSON serialization or a virtual DOM.

## Frame header (8 bytes)

Every frame begins with an 8-byte header:

| Offset | Type | Field | Description |
| --- | --- | --- | --- |
| `0` | `u32le` | `magic` | `0x3142444b` (`"KDB1"`, bytes `4b 44 42 31`) |
| `4` | `u16le` | `flags_ver` | Low byte = version (`1`); high byte = flags (`0x10` = revision follows) |
| `6` | `u16le` | `op_count` | Number of packed operations in this frame |

When `flags & 0x10 != 0` (`flags_ver = 0x1001`), a 4-byte `revision: u32le` immediately follows at byte offset `8`, and operations start at offset `12`. Otherwise operations start at offset `8`.

## Operation header (12 bytes)

Each operation starts with a `@wire(size = 12, align = 4)` header followed contiguously by `key[0..key_len]` and `val[0..val_len]` with no padding:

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

Target IDs are hashed with FNV-1a-32:

```kuda
func HashID(s: []u8) -> u32 {
    var h: u32 = 2166136261u32
    for i in 0..s.len {
        h = h ^ (s[i] as u32)
        h = h * 16777619u32
    }
    return h
}
```

## Opcodes (1..10)

| Code | Name | Key | Value | Browser action |
| --- | --- | --- | --- | --- |
| `1` | `KDB_TEXT` | empty | UTF-8 text | `el.textContent = val` |
| `2` | `KDB_ATTR` | attr name | attr value | `el.setAttribute(key, val)` |
| `3` | `KDB_PROP` | prop name | `"1"` / `"0"` | `el[key] = (val === "1")` |
| `4` | `KDB_CLASS` | class name | `"1"` / `"0"` | `el.classList.toggle(key, on)` |
| `5` | `KDB_STYLE` | CSS prop | CSS value | `el.style[key] = val` |
| `6` | `KDB_HTML` | empty | sanitized HTML | Trusted template slot only |
| `7` | `KDB_REMOVE` | empty | empty | Hide or remove target node |
| `8` | `KDB_APPEND_TEXT` | empty | UTF-8 suffix | `el.textContent += val` |
| `9` | `KDB_SIGNAL` | signal name | scalar value | Update bound signal readout |
| `10` | `KDB_MORPH_LIST` | tag (`li`) | newline rows | Replace children safely |

## Live studio

Try every opcode interactively and inspect live `4b 44 42 31` hex frames in the [KDB v1 Studio](/kdb).
