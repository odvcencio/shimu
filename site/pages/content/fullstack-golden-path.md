# Full-stack golden path

`shimu new <dir> --template app` scaffolds the unified, pure-Kuda full-stack starter (also checked in at `examples/fullstack_app/`). It combines every core web primitive in one runnable binary with zero external database process.

## Create and run

```sh
shimu new my-app --template app --name myapp
cd my-app
shimu check
shimu test
shimu build
shimu dev
```

The server listens on `127.0.0.1:8080` by default (`PORT` or `SHIMU_ADDR` overrides the bind address; `--data-dir` or `SHIMU_DATA_DIR` selects the embedded DeltaDB directory).

## What is included

| Piece | Location | Purpose |
| --- | --- | --- |
| File-based routes | `app/layout.kdm`, `app/page.kdm`, `app/notes/page.kdm`, `app/notes/[slug]/page.kdm`, `app/search/page.kdm`, `app/guide/page.kdm` | Next.js-style nested layout and route discovery compiled by `shimu check` / `shimu build`. |
| Reactive `.kdm` graph | `pages/app.kdm` | Declares `@store embedded`, `@search bm25`, `@query`, `@derive`, `@action ... role(editor)`, `@live`, and `@optimistic`. Validated by `shimu.web.split` on every check, test, and build. |
| Design system UI | `server/app.kd` | Renders SSR HTML using `shimu.ui.primitives`, `shimu.ui.forms`, `shimu.ui.layout`, and `shimu.ui.themes.BundleCSS`. |
| Session, CSRF & RBAC | `server/app.kd` | Uses `shimu.web.auth` and `shimu.web.session` (`editor` / `viewer`) with signed `HttpOnly` cookies, CSRF verification, and strict server-side input validation. |
| Embedded DB & search | `server/app.kd` | Persists notes in-process with `shimu.web.store.embedded` (DeltaDB) and serves ranked BM25 results with `<mark>` highlighted snippets. |
| Live updates | `server/app.kd` | Encodes binary KDB1 delta frames (`shimu.web.kdb`) and SSE replay (`/api/live` with `Last-Event-ID`). |
| Colocated tests | `server/app_test.kd` | Verifies SSR HTML, XSS escaping, auth/CSRF denial and grant, input validation, KDB1 decoding, SSE replay, BM25 search, and `.kdm` split safety. |

## HTTP routes

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/` | SSR workspace with `shimu.ui.*` cards, live `data-kdb` bindings, BM25 search form, and CSRF-protected note form |
| `GET` | `/notes`, `/notes/[slug]` | Notes index and dynamic detail page with escaped HTML output |
| `GET` | `/search?q=<query>` | SSR BM25 search results with `<mark>` highlight snippets |
| `GET` | `/guide` | Architecture overview route |
| `GET` | `/assets/app.css` | Compiled `shimu.ui.*` CSS bundle |
| `GET` | `/healthz` | Health check (`{"ok":true}`) |
| `GET` | `/api/state` | JSON reactive snapshot (`revision`, `nodes`) |
| `GET` | `/api/search?q=<query>` | BM25 search JSON (`400` on empty/invalid query) |
| `GET` | `/api/live` | SSE replay (`Last-Event-ID` / `?since=`) or binary KDB1 frame (`?format=kdb` or `Accept: application/octet-stream`) |
| `POST` | `/api/session` | Exchanges `Authorization: Bearer <token>` (`SHIMU_EDITOR_TOKEN` or `SHIMU_VIEWER_TOKEN`) for a signed session cookie and CSRF token |
| `POST` | `/api/notes` | Editor-only, CSRF-protected note upsert with validation, DeltaDB persistence, BM25 indexing, and KDB1 patch response |
| `POST` | `/api/action/save_note`, `/api/action/bump_notes` | Editor-only, CSRF-protected reactive mutations returning updated snapshot and base64 KDB1 delta frame |

## Environment variables

| Variable | Description |
| --- | --- |
| `PORT` / `SHIMU_ADDR` | Bind port or `host:port` (defaults to `127.0.0.1:8080`) |
| `SHIMU_DATA_DIR` | Embedded DeltaDB directory (use `:memory:` for ephemeral runs) |
| `SHIMU_SECRET` | Session signing key (at least 32 bytes; random per boot on loopback when unset) |
| `SHIMU_EDITOR_TOKEN` | Bearer token granted the `editor` role |
| `SHIMU_VIEWER_TOKEN` | Bearer token granted the read-only `viewer` role |
