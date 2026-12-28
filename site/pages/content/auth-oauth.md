# Auth and GitHub OAuth

Shimu handles sessions, CSRF protection, bearer tokens, and GitHub OAuth callbacks with HMAC-SHA256 and constant-time comparisons.

## Sessions and CSRF (`shimu.web.auth`)

Configure `auth.Keys` with a 32-byte `current` signing key, an optional `previous` key for zero-downtime rotation, and `secure: true` in TLS deployments (which issues `__Host-session`). Call either receiver methods (`keys.SetSession`, `keys.Session`, `keys.Guard`, `keys.ReadFlash`) or the free-function forms (`auth.SetSession`, `auth.Session`, `auth.Guard`):

- `keys.SetSession` / `auth.SetSession` writes a signed one-hour session cookie.
- `keys.Session` / `auth.Session` verifies the signature and expiration and copies out the 16-byte session ID.
- `keys.Guard` / `auth.Guard` validates both the session cookie and the CSRF token (`_kd_csrf` form field or `X-CSRF-Token` header).

Rotate keys by moving `current` into `previous`, loading a new 32-byte key into `current`, and retiring `previous` after the session TTL expires.

## Actions (`shimu.web.action`)

`shimu.web.action` parses URL-encoded forms and flat JSON records into caller-owned buffers via `action.Field`, validates return paths to root-relative destinations, and supports both native `303` redirects and JSON fetch actions (`Accept: application/json`).

## GitHub OAuth (`shimu.web.oauth`)

| Function | Purpose |
| --- | --- |
| `SignState(key, nonce, exp, out)` | Signs a stateless HMAC-SHA256 state token for a 16-byte nonce |
| `VerifyState(key, token, now, nonceOut)` | Verifies signature and expiry and extracts the nonce |
| `BearerMatch(req, headers, expected)` | Constant-time `Authorization: Bearer` header check |
| `GitHubAuthorizeURL(out, pos, clientID, redirectURI, state, scope)` | Encodes the GitHub OAuth authorize URL |
| `ParseCallback(query, codeOut, stateOut)` | Extracts `code` and `state`; rejects mixed `error` params |
| `GitHubTokenReq(out, pos, clientID, clientKey, code, redirectURI)` | Builds the server-side form body for `access_token` exchange |
| `ParseAccessToken(body, tokOut)` | Parses JSON or form token bodies and rejects ambiguous/control bytes |
| `LoginAllowed(login, allowListCSV)` | Branchless, constant-time CSV login allowlist check |
| `IssueSessionCookie(out, pos, keys, userID, now)` | Issues the signed session cookie for a 16-byte user ID |

Always verify the returned `state` token and compare its nonce against the initiating browser cookie before exchanging `code` over HTTPS.
