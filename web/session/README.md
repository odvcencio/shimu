# Server sessions

Configure `shimu.web.oauth.Provider` with fixed HTTPS endpoints and a callback URL. Use `AuthorizeURL` to begin the authorization code flow. Verify the callback state against the provider and the initiating browser before using `TokenForm` on the server. Verify the returned identity with that provider. These helpers build requests. They leave transport and provider-specific identity checks to the application.

Pass the verified subject and application-assigned grants to `session.Issue`. Give each app a separate DeltaDB namespace. Issue writes a one-hour DeltaDB record under a new random ID before returning a signed cookie header. Send the header only on success. Keep the signing keys stable across workers.

```kuda
let policy = session.Policy.{ provider: b"github", required: 5u32 }
var scratch: [256]u8
let user = session.Action(&store, &keys, &policy, cookies, csrf, now, scratch[..])
guard user.is_some() else {
    return false
}
```

Use `Read` for reads and `Action` for writes. Both require a valid cookie, a live record, the named provider and every required grant. An empty provider accepts any configured identity. An unavailable store denies the request. The returned subject and provider borrow the scratch buffer.

Call `Revoke` with the submitted CSRF token to log out. On success, send `auth.ClearSession` to the browser. Revocation removes access on all workers that read the shared store.
