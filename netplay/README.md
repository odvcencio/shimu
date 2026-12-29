# Two-player relay

`shimu.netplay` keeps two games in step over a network. This page is about the relay: a server between the players that checks each packet and passes it on. For the rollback session, read the [netplay section](../README.md#play-over-the-network-netplay) of the main README.

The relay writes every packet that it forwards from its own list of inputs. So a player cannot change a move that the other one already has.

## Pass on one packet

Your server receives bytes from a player, calls `Forward`, and sends the result to the other player.

```kuda
import shimu.netplay

struct Match {
    state: [1]netplay.RelayState,
    inputs: [1024]u8,
}

func Start(game: &mut Match, tag: u64) -> bool {
    return netplay.RelayInit(game.state[..], netplay.RelayDefaultConfig(tag, 4))
}

// player is 0 or 1. Returns how many bytes of out to send, or 0 for none.
func Forward(game: &mut Match, player: usize, packet: []u8, mut out: []mut u8) -> usize {
    var size: [1]usize
    guard netplay.RelayHandleInputPacket(game.state[..], game.inputs[..], player, packet, packet.len, out, size[..]) else {
        return 0
    }
    return size[0]
}
```

1. Make one `Match` per game. `tag` is any number that both players and the relay know. A packet with another tag is refused.
2. Choose how many bytes one player's input takes per frame, from 1 to 16. The sample uses 4. `inputs` needs 2 × 128 × that number, so 1,024 here.
3. Give `out` 1,200 bytes, the size of the largest packet.
4. Let each player send every input again, starting from the last frame that the other one has confirmed. The relay keeps 128 frames per player. When they are full, it waits for a confirmation and then takes the next frames in order.

`RelayDefaultConfig` allows 8 predicted frames, an input delay of up to 3 frames, and a checksum every 30 frames. Spectators follow 180 frames behind.

## Build the relay for a browser

The relay also runs in WebAssembly. Copy its two files to a folder of their own, because the other files of the package do not build for a browser.

```sh
mkdir -p dist/relay
cp netplay/wasm_core.kd netplay/relay.kd dist/relay/
kuda build --target=wasm32 dist/relay dist/relay.wasm
```

## Run the tests

```sh
kuda test netplay
kuda run examples/netplay
```

The second command runs two peers that disagree and recover, and prints `NETPLAY_OK`.
