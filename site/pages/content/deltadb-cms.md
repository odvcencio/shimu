# DeltaDB and CMS

`github.com/odvcencio/deltadb/client` talks to DeltaDB over bounded, caller-owned TCP connections using **RESP** for counters/KV and **PGWire** for SQL. `shimu.web.cms` builds a structured post store on top of DeltaDB PGWire.

## Configuration

Use separate `host:port` addresses for each protocol. Set `DELTADB_PASSWORD` when authentication is enabled. Both protocols send credentials in plaintext, so connect over loopback or a trusted private network.

```kuda
import (
    github.com/odvcencio/deltadb/client
)

let kv = deltadb.Config.{
    addr: b"127.0.0.1:16379",
    user: b"",
    database: b"",
    password: b"",
}
let port = deltadb.PortOpt(kv.addr) ?? 6379
```

`deltadb.Config` exposes both receiver methods (`kv.Auth()`, `kv.Ping()`, `kv.Get(key, out)`, `kv.Set(key, val)`, `kv.SetEx(key, val, ttl)`, `kv.Del(key)`, `kv.Incr(key)`, `kv.Expire(key, ttl)`, `kv.TTL(key)`, `kv.Query(sql, out)`, `kv.Exec(sql)`) and backward-compatible free functions (`RespPing`, `RespGet`, `PgQuery`, etc.).

## RESP operations

- `RespPing(cfg)` verifies connectivity (`PONG`).
- `RespAuth(cfg)` authenticates explicitly.
- `RespGet(cfg, key, out)` writes value bytes or fails with error `2` on nil bulk.
- `RespSet(cfg, key, value)` and `RespSetEx(cfg, key, value, ttl)` store values (max key 64 B, max value 256 B).
- `RespDel`, `RespIncr`, `RespExpire`, and `RespTTL` return `i64`.

## PGWire operations

- `PgQuery(cfg, sql, rows)` appends complete `DataRow` frames into `rows` and returns bytes written.
- `PgIterRows(rows, pos, &mut row)` parses one row; advance `pos` by `row.next`. Column offsets index the same buffer, and `row.isNull[i]` distinguishes SQL `NULL` from an empty string.
- `PgExec(cfg, sql)` runs DDL/DML and returns the affected row count parsed by `PgAffected`.
- `WriteSQLEsc(out, pos, s)` strips NUL bytes and escapes single quotes.

## Error codes

| Code | Meaning |
| --- | --- |
| `2` | Nil bulk / missing RESP key |
| `11` | Short frame (retry read) |
| `13` | Bad password (`WRONGPASS` / `28P01`) |
| `28` | Caller output buffer too small |
| `71` | Wire protocol error |
| `107` | Empty address (feature disabled) |
| `401` | `NOAUTH` required |
| `23505` / `42601` | Duplicate primary key / SQL error |

## CMS (`shimu.web.cms`)

DeltaDB v0.3 stores eight 64-byte cells per row. `shimu.web.cms` maps `slug` (64 B), `title` (64 B), and six body cells `b0..b5` (384 B total), exposing receiver methods on both `cms.Config` and `cms.Post` (`p.Slug()`, `p.Title()`, `p.Body()`):

- `cfg.EnsureSchema()` / `EnsureSchema(cfg)` probes columns and creates `<prefix>posts` when absent.
- `cfg.UpsertPost(slug, title, body)` / `UpsertPost(cfg, slug, title, body)` updates or inserts with duplicate-key retry.
- `cfg.GetPostBySlug(slug, &mut out)` / `GetPostBySlug(cfg, slug, &mut out)` returns `false` cleanly when missing.
- `cfg.ListPosts(out)` / `ListPosts(cfg, out)` returns up to 32 posts ordered by `slug`.
- `cfg.DeletePost(slug)` / `DeletePost(cfg, slug)` deletes by primary key.
