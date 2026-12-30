# Forms and sign-in

Follow a form from submission to a signed session, then connect a GitHub login. The [action](/docs/api/web/action) and [auth](/docs/api/web/auth) references list the types and functions used here.

## Accept a form

Every form that changes something carries a token in a hidden field. In a template, the token is a field of `Data`:

```html
<form action="/__actions/reserve" method="post">
  <input type="hidden" name="_kd_csrf" value="{{csrf}}">
  <label>Name <input name="name" required></label>
  <label>Seats <input name="seats" type="number" min="1" max="8"></label>
  <button>Reserve</button>
</form>
```

On the server, `BeginWith` checks the method, the size, the encoding and the token, in that order. Your code sees fields only after that. Each reader takes the message to show when the field is wrong.

```kuda
import (
    "std/http"
    shimu.web.action
    shimu.web.auth
)

func Reserve(res: &http.Response, req: &http.Request, keys: &auth.Keys) -> bool uses /net:rw {
    var form: action.Form
    let policy = action.Policy.{ allowed: true, maxBytes: 1024 }
    guard form.BeginWith(req, keys, http.NowSeconds(), policy) else {
        return res.Text(form.status, b"", b"Reload the page and try again.")
    }
    var name: [64]u8
    form.String(req.body, b"name", name[..], b"Tell us your name.")
    form.Integer(req.body, b"seats", 1, 8, b"Choose 1 to 8 seats.")
    if form.count > 0 {
        var problems: [1024]u8
        let size = form.JSON(problems[..])
        guard size <= problems.len else {
            return res.InternalError(b"Try again.")
        }
        return res.JSON(form.status, b"", problems[0..size])
    }
    return res.Redirect(303, b"/thanks")
}
```

A wrong field gives status 422, and `form.JSON` lists each field with its message. `form.Error(b"name")` returns one message for an HTML page. `Boolean` reads `true`, `false`, `1` or `0`, and `Reject` adds a problem that you found yourself.

The same handler accepts JSON. A script sends the token in the `X-CSRF-Token` header instead of the hidden field:

```sh
curl -b cookies.txt -H "X-CSRF-Token: $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Ada","seats":2}' http://127.0.0.1:8080/__actions/reserve
```

`allowed` is your own decision about the visitor. When it is `false`, the answer is 403. `allowed: true` does not skip the token.

## Keep a session

`auth.Keys` holds the signing key, 32 bytes. `auth.FromSecretOrRandom` fills it from a text of 32 bytes or more, or with random bytes if the text is shorter. The templates pass it `SHIMU_SECRET`.

| Call | What it does |
| --- | --- |
| `keys.EnsureCsrf` | Starts a session if there is none, and makes the token for a form |
| `keys.SetSession` | Writes a signed cookie with a 16-byte ID. It lasts one hour. |
| `keys.Session` | Checks the cookie and returns the ID |
| `keys.Guard` | Checks the session and a token together |
| `keys.Flash`, `keys.ReadFlash` | Carry one message to the next page, for up to 60 seconds |
| `auth.ClearSession` | Removes the cookie |

Set `secure` to `true` when the site uses HTTPS. The cookie is then called `__Host-session`, and browsers send it only over HTTPS.

To change the key without signing everyone out:

1. Move the old key to `previous` and put the new one in `current`.
2. Wait one hour, until the last old session has ended.
3. Clear `previous`.

## Sign in with GitHub

`shimu.web.oauth` builds and checks the messages. Your server sends them, because the client key must never reach a browser.

1. Make 16 random bytes, the nonce. Put them in a cookie, sign them with `SignState`, and redirect to `GitHubAuthorizeURL`.
2. When GitHub sends the visitor back, check the answer with the function below.
3. Send the form that `GitHubTokenReq` writes to `https://github.com/login/oauth/access_token` as a `POST`, and read the reply with `ParseAccessToken`.
4. Ask GitHub for the login name, compare it with `LoginAllowed`, and start a session with `IssueSessionCookie`.

`https.Do` from `std/https` can send the `POST`. If your compiler reports `undefined name: https.Do`, as Kuda 0.18.0 does, send it with another program on your server.

**Compare the nonce with the cookie before you use the code.** The signature shows that your server made the state. Only the cookie shows that this browser asked for it.

```kuda
import (
    "std/crypto"
    shimu.web.oauth
)

// Returns true when code is safe to send to GitHub. cookie holds the 16 bytes
// of the nonce that this browser sent back.
func CheckAnswer(key: []u8, query: []u8, cookie: []u8, now: i64, mut code: []mut u8) -> bool {
    var state: [76]u8
    guard oauth.ParseCallback(query, code, state[..]) else {
        return false
    }
    var nonce: [16]u8
    guard oauth.VerifyState(key, state[..], now, nonce[..]) else {
        return false
    }
    return crypto.ConstTimeEq(nonce[..], cookie)
}
```

`ParseCallback` refuses an answer that also contains an error. `ParseAccessToken` refuses a reply that is missing the token or has more than one. `LoginAllowed` compares every name in your comma-separated list, so its running time does not show which entry matched.

## Protect an API

`oauth.IsAuthorized` compares the bearer token of a request with yours, in constant time.

```kuda
import (
    "std/http"
    shimu.web.oauth
)

func Report(res: &http.Response, req: &http.Request, token: []u8) -> bool uses /net:rw {
    guard oauth.IsAuthorized(req, token) else {
        return res.Unauthorized(b"Send a bearer token.\n")
    }
    return res.JSON(200, b"Cache-Control: no-store\r\n", b"{\"ok\":true}")
}
```
