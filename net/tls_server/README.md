# Native TLS 1.3/mTLS, ALPN & HTTP/2 (`shimu.net.tls_server`)

Zero-alloc TLS 1.3 / mutual TLS server wrapper over Kuda's `std.tls` (`tls_server.kd`) with RFC 7301 ALPN negotiation and a bounded RFC 9113 HTTP/2 + RFC 7541 HPACK server (`h2.kd`).

## TLS 1.3, mTLS & ALPN (`tls_server.kd`)

- **Configuration:** `NewTlsServerConfig`, `NewMtlsServerConfig`, `NewTlsServerConfigWithAlpn` (defaults to `h2,http/1.1`).
- **Handshake & inspection:** `AcceptTls(conn, fd, cfg)` calls `tls.OfferAlpn` (fatal alert `120` on no overlap in Kuda `v0.21.0` `#502`) followed by `tls.Accept` or `tls.AcceptMtls`. Inspect the result with `NegotiatedProtocol(conn)` and `IsH2Negotiated(conn)`.
- **Dispatch:** `ServeTls(conn, fd, max_h2_frames, io_buf, resp_buf, status, content_type, body, req_out) -> ServeTlsResult` selects HTTP/2 (`TLS_PROTO_H2`) or HTTP/1.1 (`TLS_PROTO_HTTP1`), with `ServeTlsHttp1`, `ReadHttp1Request`, `ParseHttp1Request`, and `FormatHttp1Response` available directly.

## HTTP/2 & HPACK (`h2.kd`)

- **`H2StreamState` (`@fsm`):** `Idle`, `Open`, `HalfClosedRemote`, `HalfClosedLocal`, `Closed` (terminal).
- **HPACK dynamic table (`HpackDynTable`):** 128-entry FIFO ring (`HPACK_DYN_MAX_ENTRIES = 128`) backed by a 4,096 B arena (`HPACK_DEFAULT_TABLE_SIZE = 4096`) with 32-byte-per-entry overhead accounting, alongside the 61-entry static table (`HPACK_STATIC_COUNT = 61`).
- **Frame codecs & server:** `EncodeH2FrameHeader` / `DecodeH2FrameHeader`, `EncodeH2Frame`, `EncodeH2Settings`, `EncodeH2SettingsAck`, `EncodeH2Ping`, `EncodeH2Goaway`, `EncodeH2WindowUpdate`, `EncodeH2RstStream`, `HpackEncodeRequestHeaders`, `HpackEncodeResponseHeaders`, `HpackDecodeHeadersWithTable`, `HandleH2Frame`, and `ServeTlsH2`.

## Formal proofs and tests

`tls_h2.protocol` checks `HandleH2Frame` (`validateFrame` → `advanceStream` → `sendReply`). Four SMT `verify` blocks prove frame length bounds, strictly monotonic odd client stream IDs, `DATA` state gating, and wire frame size limits.

```sh
kuda verify --protocol net/tls_server/tls_h2.protocol net/tls_server
kuda test net/tls_server
```
