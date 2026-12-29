# Two-player relay

Run `kuda test netplay` to exercise the relay and `kuda run examples/netplay` for the native replay and rollback example.

## Build the browser module

With Kuda 0.18, compile the two freestanding sources together. The other files in this package use native APIs.

```sh
mkdir -p dist/relay
cp netplay/wasm_core.kd netplay/relay.kd dist/relay/
kuda build --target=wasm32 dist/relay dist/relay.wasm
```

## Forward inputs

1. Create one `RelayState` per match. Call `RelayInit` with `RelayDefaultConfig(tag, input_size)`. Each frame holds 1 to 16 bytes per player.
2. Retain a byte buffer of at least `2 * 128 * input_size` bytes for the match. Reserve a separate 1,200-byte output buffer and a one-element `usize` array for the forwarded length.
3. Call `RelayHandleInputPacket` with player index 0 or 1. Send the first `fwd_len[0]` bytes of the output to the other player only when the function returns true.
4. Resend from the last acknowledged frame. A full ring retains the oldest unacknowledged inputs. Once acknowledgements resume, the relay admits the pending frames in order, up to the prediction limit.
