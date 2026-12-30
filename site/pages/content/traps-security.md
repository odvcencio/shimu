# Security defaults

Some protection is on without any work from you. This chapter lists it, and shows the one thing to add yourself: an early answer for scanners.

## Answer scanners early

Programs on the internet try the same paths on every server, such as `/.env` and `/wp-login.php`. `traps.Check` answers those with a plain 404 and counts the visit. Call it before your own routes. The templates do this already.

```kuda
import (
    "std/http"
    "github.com/odvcencio/deltadb/client" as deltadb
    shimu.web.traps
)

func Handle(res: &http.Response, req: &http.Request, store: &deltadb.Config) -> bool uses /net:rw, /clock:ro {
    if traps.Check(res, req, store) {
        return true
    }
    return res.OK(b"Hello\n")
}
```

The answer is always 404, with headers that forbid caching and indexing. It stays 404 when the database is down or not set up. Only the count is lost. In code that has no `http.Response`, call `traps.HandleTrap` with the socket, the address of the visitor and the path.

These paths and everything below them are traps:

- `/.env`, `/.env.*`, `/.git`, `/.svn`, `/.aws`, `/.ssh`, `/.docker/config.json`
- `/wp-admin`, `/wp-login.php`, `/wp-config.php`, `/xmlrpc.php`, `/vendor/phpunit`
- `/admin.php`, `/config.php`, `/phpinfo.php`, `/phpmyadmin`, `/backup.sql`
- `/cgi-bin`, `/actuator`, `/server-status`, `/etc/passwd`

The check decodes the first 256 bytes of the path, skips repeated slashes at the start, ignores case and compares whole names. So `/%2Egit` is caught, and `/.github` and `/admin.php-guide` are not.

## Count visits safely

`traps.RecordHit` counts by the address of the visitor, in the key `shimu:trap:<ip>`. The path that a scanner chose never becomes part of a key, so it cannot fill your database.

It accepts only the characters of an IP address, and an expiry from 1 to 86,400 seconds. It returns -1 when it refuses or when the database fails, and 0 when no database is set up. `Check` uses one hour.

## Know the defaults

| Where | What it does |
| --- | --- |
| Every response | Sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and a `Referrer-Policy`. No other site gets access through CORS unless you add it. |
| Files | Refuses paths with `..`, a backslash, a control byte, a double slash or a name that starts with a dot |
| Headers | Refuses a cookie, `ETag`, `Location` or `Cache-Control` value that contains a line break |
| Templates | Escape every `{{name}}` for HTML |
| Live patches | Never use `innerHTML`, except for the HTML operation with the sanitizer that you pass |
| Forms | Need a signed session and a token, and stop at your size limit |
| WebMCP & Slides studio | `shimu.web.webmcp` validates `Origin` headers, enforces SHA-256 revision preconditions on `write_file`, and excludes symlinks and private state |
| Sealed builds | Compile with `--seal` and verify capabilities with `kuda audit`; record deterministic replays with `--tape` and opt into Linux `--io=uring` when deploying |

## Finish the setup

1. Serve the app over HTTPS. The templates switch to secure cookies when the address is not `127.0.0.1`.
2. Set `SHIMU_SECRET` to 32 random bytes, so that sessions survive a restart. A shorter value stops the app at the start, and only the first 32 bytes of a longer one count.
3. Set `SHIMU_TOKEN` if strangers must not write to `/api/v1/items`.
4. Keep the database on a private network. Its protocols are not encrypted.
