# Pages and routing

Shimu turns the folders under `app/` into URLs, and it gives you the request itself when a page is not enough. This chapter covers both, then streaming, files and live connections.

Browse the [router](/docs/api/net/router) and [static file](/docs/api/net/static) APIs as you work.

## Map folders to URLs

| File | Answers |
| --- | --- |
| `app/page.html` | `/` |
| `app/guide/page.html` | `/guide` |
| `app/objects/[slug]/page.html` | `/objects/orion` and any other single segment |
| `app/not-found.html` | Every other path, with status 404 |

- A fixed name wins over a capture, so `app/objects/new` is safe next to `app/objects/[slug]`.
- A captured segment may contain ASCII letters, digits, hyphens and underscores.
- Two patterns that could match the same path stop the build.

`shimu routes` lists the result. `static` means that the page needs no server and can be exported. `server` means that it reads data or runs a loader.

An app can have 64 routes, 12 folder levels, 32 KiB of markup per page and 8 KiB per fragment.

## Load data for a page

A file named `page.server.kd` next to the page holds one function with a name of its own. It gets the pattern and the path, fills `Data` and returns whether the page exists. `router` and `text` are already imported.

```kuda
pkg pages

func LoadObject(data: &mut Data, pattern: []u8, path: []u8) -> bool {
    data.id = data.Load(router.Param(pattern, path, b"slug"))
    return data.id != 0
}
```

## Answer a request yourself

Kuda's `std/http` has the request, the response and the HTTP rules. Your handler checks what was asked and returns whether it answered.

```kuda
import (
    "std/http"
    shimu.net.static
)

func Handle(res: &http.Response, req: &http.Request) -> bool uses /net:rw, /fs:ro {
    if req.Is(.Get, b"/healthz") {
        return res.OK(b"ok\n")
    }
    let post = req.Param(b"/blog/")
    if post.is_some() {
        return res.JSON(200, b"Cache-Control: no-store\r\n", b"{\"found\":true}")
    }
    if static.Serve(res, req, b"public", b"public, max-age=300", true) {
        return true
    }
    return res.NotFound(b"Not found\n")
}
```

`res` also has `HTML`, `Text`, `XML`, `Redirect` and `NotModified`. All of them leave out the body of a `HEAD` request.

For a table of routes, use `router.MatchOpt` for whole paths and `router.MatchPrefix` for the longest matching prefix. `endpoint` is any number that means something to you, and 0 means no match.

```kuda
import (
    "std/http"
    shimu.net.router
)

func Find(method: usize, target: []u8) -> usize {
    var pages: [2]router.Route
    pages[0] = router.Route.{ method: http.METHOD_GET, path: b"/", endpoint: 1 }
    pages[1] = router.Route.{ method: http.METHOD_GET, path: b"/docs", endpoint: 2 }
    let page = router.MatchOpt(pages[..], method, target) ?? 0
    if page != 0 {
        return page
    }
    var folders: [1]router.Route
    folders[0] = router.Route.{ method: http.METHOD_GET, path: b"/docs/", endpoint: 3 }
    return router.MatchPrefix(folders[..], method, target)
}
```

## Stream a page

A `ChunkWriter` sends a page while you are still writing it. It collects small writes in a buffer of 2 KiB and remembers the first error, so you only check `Finish`. Use `WriteEsc` for every value that you did not write yourself.

```kuda
import "std/http"

func SendPage(res: &http.Response, name: []u8) -> bool uses /net:rw {
    guard res.StartHTML(200, b"") else {
        return false
    }
    var page = res.Writer()
    page.WriteStr("""
        <!doctype html>
        <title>Hello</title>
        <h1>
        """)
    page.WriteEsc(name)
    page.WriteStr("</h1>")
    return page.Finish()
}
```

When one part of the page is slow, `server.Boundary` shows a message first and the content later, without a script:

1. Call `Begin` with the message, before you load the data.
2. Call `Ready`, write the content, and call `End`.
3. If loading failed, call `Reject` with a text message instead of step 2.

Add this rule to your CSS so that the message goes away when the content arrives: `[data-shimu-pending]:not(:only-child){display:none}`.

## Serve files

`static.Serve` answers from a folder. It sends the `.br` or `.gz` copy when the browser accepts one, and it refuses paths with `..`, a backslash, a control byte, a double slash or a hidden file.

Files up to 64 KiB get an `ETag` made from their bytes, so a changed file is always sent again and an unchanged one costs a short 304 answer. Larger files are streamed without an `ETag`. Give those a new name when they change if you let browsers keep them for long.

For audio and video, `http.ByteRange` reads the `Range` header. Its `end` is exclusive, and an `end` of 0 means that the range is not valid. Look for the header first, so that a request without one still gets the whole file.

## Know what runs at the same time

A generated app has two tasks that read requests and one task that owns the data. Health checks and the list of posts answer directly. Changes wait in line for the owner, so two saves cannot mix. The line holds four connections, a request may have 16 KiB, and each read waits at most 2.5 seconds.

A broken request gets status 400, a slow one 408 and a large one 413. This order protects data inside one process. When you run several copies of the app, use database transactions.

## Keep a connection open

| Package | Use it for |
| --- | --- |
| `shimu.net.ws` | WebSocket: the handshake, rooms, 64 connections with player roles, and matchmaking |
| `shimu.net.sse` | Event streams that resume after the last event a browser saw |
| `shimu.net.room` | Who is in a room, who owns what, and who is near |
| `shimu.net.server` | Request queues, streamed regions and pages with a session |
| `shimu.web.seo` | Titles, descriptions, canonical links and social cards |
| `shimu.web.feed` | RSS, JSON Feed, sitemaps and `robots.txt` |

WebSocket messages must arrive in one frame. A message that is split over several frames is refused.
