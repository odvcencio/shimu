# Routing and SSR

Shimu serves HTTP/1.1 directly on Kuda's standard library **`"std/http"`** using fixed caller-owned buffers and zero garbage collection.

## Go-style request dispatch (`std/http`)

Use `http.Request` and `http.Response` receiver methods directly (`req.Is(.Get, ...)`, `req.Prefix(.Get, b"/docs/")`, `req.Param(b"/blog/")`, `res.OK(...)`, `res.JSON(...)`), or `shimu/net/router` for table-driven exact/prefix matching:

```kuda
import (
    shimu.net.router
)

func route(method: usize, target: []u8) -> usize {
    var exact: [3]router.Route
    exact[0] = router.Route.{method: 1, path: b"/", endpoint: 1}
    exact[1] = router.Route.{method: 1, path: b"/docs", endpoint: 2}
    exact[2] = router.Route.{method: 1, path: b"/healthz", endpoint: 3}
    let hit = router.MatchOpt(exact[..], method, target) ?? 0
    if hit != 0 { return hit }

    var prefixes: [1]router.Route
    prefixes[0] = router.Route.{method: 1, path: b"/docs/", endpoint: 4}
    return router.MatchPrefix(prefixes[..], method, target)
}
```

Method IDs follow `x.web`: `1` is `GET`, `2` is `POST`, `5` is `HEAD`, and `6` is `OPTIONS`. Helpers include `Match`, `MatchOpt` (`-> ?usize`), `Param1` (`-> ?[]u8`), `Suffix`, `StripQuery`, `MatchParam1`, `Param2First`, `Param2Second`, and `IsWwwHost`.

## Chunked SSR with ChunkWriter

`std/http`'s `ChunkWriter` coalesces small writes into a 2 KiB stack buffer, latches the first socket error, and finishes cleanly on `Finish`:

```kuda
import (
    "std/http"
    "std/text"
)

func sendPage(res: &http.Response) -> bool uses /net:rw {
    guard res.StartHTML(200, b"") else { return true }
    var w = res.Writer()
    let html = str.as_bytes("""
        <!doctype html>
        <title>Shimu</title>
        <h1>Hello</h1>
        """)
    w.Write(html)
    return w.Finish()
}
```

Use `w.WriteEsc` for untrusted text. `res.JSON`, `res.XML`, `res.Text`, `res.Redirect`, and `res.NotModified` cover non-chunked replies and automatically suppress bodies on `HEAD`.

## Static assets, ETags, and HEAD

`shimu.net.static.ServeDir` joins paths safely with `SafeJoin` (blocking `..`, backslashes, control bytes, double slashes, and dotfiles), negotiates optional `.br` / `.gz` precompressed files, computes weak ETags (`W/"<size>"`), replies `304 Not Modified` on `If-None-Match`, and omits bodies on `HEAD`.

## Realtime and SEO modules

| Package | Role |
| --- | --- |
| `shimu.net.ws` | RFC 6455 WebSocket upgrade and unfragmented frames |
| `shimu.net.sse` | Server-Sent Events with `Last-Event-ID` resume |
| `shimu.web.seo` | Open Graph, canonical, Twitter card, and feed `<head>` tags |
| `shimu.web.feed` | RSS and JSON Feed emitters |
| `shimu.net.server` | Reference multi-route HTTP/WS/SSE room server |
