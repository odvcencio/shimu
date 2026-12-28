# Traps and security

Shimu pairs defensive HTTP headers and safe static path handling with `shimu.web.traps`, a scanner-path trap that responds `404` and records per-IP hit counts in DeltaDB RESP.

## Scanner trap (`shimu.web.traps`)

Call `HandleTrap` before normal route dispatch:

```kuda
import shimu.web.traps

if traps.HandleTrap(fd, &respCfg, clientIP, target, http.IsHead(method)) {
    return
}
```

`IsTrapPath` URL-decodes the leading path segment (up to 256 B), strips duplicate leading slashes, and matches case-insensitively on component boundaries so legitimate paths like `/admin.php-guide` or `/.github` are never caught.

Probed paths include `/.env`, `/.env.*`, `/.git`, `/.svn`, `/.aws`, `/.ssh`, `/wp-admin`, `/wp-login.php`, `/wp-config.php`, `/phpmyadmin`, `/xmlrpc.php`, `/admin.php`, `/cgi-bin`, `/actuator`, `/vendor/phpunit`, `/config.php`, `/backup.sql`, `/phpinfo.php`, `/server-status`, `/etc/passwd`, and `/.docker/config.json`.

## Bounded counter keys

`RecordHit(cfg, clientIP, path, ttlSec)` keys counters by peer address (`shimu:trap:<ip>`) rather than attacker-controlled URLs, validates IPv4/IPv6 characters strictly, caps `ttlSec` to `86400`, and returns `-1` on storage failure. `HandleTrap` always fails closed with `404 Not found`, `Cache-Control: no-store`, and `X-Robots-Tag: noindex`.

## HTTP and filesystem safety

- `http.HeadWith` attaches baseline security headers without forcing a wildcard CORS origin.
- `static.SafeJoin` rejects `..`, backslashes, NUL/control bytes, double slashes, and hidden dotfiles.
- `web.SafeValue` rejects CR/LF header injection on cookies, ETags, `Location`, and `Cache-Control`.
- `KDB_HTML` (opcode `6`) is restricted to server-authored sanitized fragments; text, attributes, classes, styles, and list items never pass through `innerHTML`.
