# Routing and SSR

Shimu serves HTTP/1.1 directly on Kuda sockets using fixed caller-owned buffers and zero garbage collection.

## Exact and prefix routing

`shimu.net.router` matches static routes and longest prefixes with query strings stripped automatically:

```kuda
import shimu.net.router

func route(method: usize, target: []u8) -> usize {
    var exact: [3]router.Route
    exact[0] = router.Route.{method: 1, path: b"/", endpoint: 1}
    exact[1] = router.Route.{method: 1, path: b"/docs", endpoint: 2}
    exact[2] = router.Route.{method: 1, path: b"/healthz", endpoint: 3}
    let m = router.Match(exact[..], method, target)
    if m != 0 { return m }

    var prefixes: [1]router.Route
    prefixes[0] = router.Route.{method: 1, path: b"/docs/", endpoint: 4}
    return router.MatchPrefix(prefixes[..], method, target)
}
```

Method IDs follow `x.web`: `1` is `GET`, `2` is `POST`, `5` is `HEAD`, and `6` is `OPTIONS`. Helpers include `Suffix`, `StripQuery`, `MatchParam1`, `Param2First`, `Param2Second`, and `IsWwwHost`.

## Chunked SSR with ChunkWriter

`shimu.net.http.ChunkWriter` coalesces small writes into a 2 KiB stack buffer, latches the first socket error, and finishes cleanly on `Finish`:

```kuda
import shimu.net.http

func sendPage(fd: i32) -> bool uses /net:rw {
    if !http.StartChunkedHead(fd, 200, b"text/html; charset=utf-8", b"") {
        return false
    }
    var w = http.NewWriter(fd)
    http.Write(&mut w, b"<!doctype html><title>Shimu</title><h1>Hello</h1>")
    return http.Finish(&mut w)
}
```

Use `http.WriteEsc` for untrusted text. `SendJSON`, `SendXML`, `SendPlain`, `SendRedirect`, and `SendNotModified` cover non-chunked replies.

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
