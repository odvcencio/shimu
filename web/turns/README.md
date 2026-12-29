# Pages that take turns

`shimu.web.turns` runs a game or another interactive scene on your server. The browser gets HTML with one PNG picture in it, and needs no script. Each move is an ordinary form.

## Optional live keyboard and controller input

For a server-rendered game, keep a `turns.Companion` beside each live stream. A separate Windows application calls `shimu.input.sender.Run("example.org", "/controller")` with window, network and clock rights. Build it for `windows/amd64` with a Kuda compiler that supports `net.wss_dial` and `window.caption`. The browser continues to display the stream without scripts.

1. Call `turns.Invite(&mut companion, now)` on the server. Show the twelve digits in `companion.code` only to that visitor. The invitation lasts 90 seconds. Pass monotonic milliseconds to all calls.
2. Forward WebSocket upgrades and the authorization header over HTTPS on port 443. Use `turns.Match` to find the invitation and `turns.Pair` to accept it. On success the companion owns the socket. Skip the HTTP response and socket close in the normal request handler.
3. Call `turns.PollCompanion` in your event loop. Call `turns.ReadCompanion` once per simulation tick with a 269-element `i32` buffer. It uses the same keyboard and controller slots as `window.poll`. The receiver queues short taps, combines stick motion and clears held input on focus loss or after 350 ms without a sample.
4. Call `turns.Unpair` when the visit ends or the player disconnects. Reconnecting needs a fresh invitation. Keep codes out of URLs and logs.

The sender reads only its focused window. It sends game keys, printable characters, buttons, triggers and both sticks. Click its window to resume input or press F12 to quit.

## Build one page

This page shows a lamp with a switch. `rooms` and `lamps` are two arrays of the same length: one entry per visitor.

```kuda
import (
    std.http
    std.text
    shimu.web.turns
)

struct Lamp {
    on: bool,
}

// Answers GET and POST at /play. now is in seconds.
func Play(req: &http.Request, mut rooms: []mut turns.Room, mut lamps: []mut Lamp, now: i64) -> bool uses /net:rw, /fs:ro {
    let res = http.NewResponse(req.fd, req)
    let move = turns.Begin(req, rooms, now, 600)
    let i = move.index
    if i == rooms.len {
        if move.stale {
            return res.Redirect(303, b"/play")
        }
        return res.Text(503, b"", b"Every room is taken. Try again soon.")
    }
    if move.fresh {
        lamps[i].on = false
    }
    if move.action == 1 {
        lamps[i].on = !lamps[i].on
    }
    var pixels: [64]u32
    for p in 0..64 {
        pixels[p] = if lamps[i].on {
            0xffcc33
        } else {
            0x222233
        }
    }
    var scratch: [505]u8
    var page: [4096]u8
    var html = text.NewStringBuilder(page[..])
    html.Append("<!doctype html><title>Lamp</title><img alt=\"A lamp\" src=\"")
    guard turns.Frame(&mut html, scratch[..], pixels[..], 8, 8) else {
        return res.InternalError(b"The picture does not fit.")
    }
    html.Append("\">")
    turns.Form(&mut html, &rooms[i])
    turns.Button(&mut html, 1, "Switch", "s")
    html.Append("</form>")
    return turns.Send(req, &rooms[i], move.fresh, page[0..html.count])
}
```

Follow these rules when you build your own:

1. Serve `/play` over HTTPS. The cookie is called `shimu_play`, and browsers send it only over HTTPS, to `/play` and the addresses below it.
2. Handle one request at a time, from `Begin` to `Send`. The arrays have no lock.
3. Use one clock that never goes back. `now` and the timeout, 600 here, have the same unit.
4. Reset the state of the room when `fresh` is true.
5. Check that `action` is a move that the scene allows. It is 0 when there is no move, and also when the form is from an older page, so going back and pressing a button again changes nothing.

An `index` equal to `rooms.len` means that there is no room. If `stale` is true, a visit ended while its page was still open. If not, all rooms are in use.

## Put a button on the picture

`Region` puts a transparent button over a part of the picture. Give it the position and size of that part, and the size of the whole picture. Put the picture and the form in one element that has `position: relative` and the size of the picture. Style hover and keyboard focus, so that people can find the button.

## Reserve enough memory

A picture is packed RGB, one `0xRRGGBB` number per pixel, with up to 4,096 pixels per side. Its uncompressed rows take N = (1 + 3 × width) × height bytes. `Frame` needs N + ceil(9 × N / 8) + 80 bytes of scratch memory, which gives the 505 above. It returns `false` when the scratch memory or the page is too small.

## Stream a scene that moves

An `<img>` element can show a stream of pictures. `Stream` sends them, and leaves out pictures when the connection is slow.

1. Pass each connection to `Accept`, then call `Read` until its result is not 0. A positive number means that `buf` has a whole request. A negative number means that you must close the connection.
2. Give each `Stream` an output buffer of its own. `Connect` starts the answer, and `Flush` sends what is waiting.
3. Call `Publish` with a new picture when `Due` returns true. All streams can share one scratch buffer.
4. Call `Disconnect` when you are done. A stream that cannot send for 5 seconds closes by itself.
5. Use `StreamForm` for the buttons. It posts to `/play/input` in a hidden frame, so the picture stays on the page.

These functions take milliseconds. Keep the clock of your simulation apart from the clock of the pictures.

To play a recording, call `BeginMedia` with the path of a file, and `PumpMedia` while `active` is true. It closes the file and the connection at the end, after an error, and after 15 seconds without progress.

`Send` forbids other pages to show yours in a frame. `Embedded` allows it for pages of your own site. That way, music in the outer page keeps playing while the scene changes.

## Read a controller

`LivePad` turns presses into steady steps for a simulation. Use one per stream.

1. `StartPad(&mut pad, now, 20, 120)` sets steps of 20 ms, and makes each press of a direction last 120 ms. Call it again when the player changes.
2. Put the buttons on the page with `PadControls`.
3. When a `POST` arrives, call `Current`. It checks the cookie and the page. Call `Press` only if the index it returns is less than `rooms.len`.
4. Run one step of your simulation each time `NextInput` returns true. It fills an array of 269 `i32` values, the input window of a Kuda game. After a pause it catches up by at most six steps.

The buttons also work with the keyboard, through access keys. In Chrome on Windows, hold Alt and press 8 for up, 4 for left, 6 for right, 2 for down, and 1 or 3 for the two actions.

A page without scripts cannot read the analog sticks of a gamepad. A native program can: pass a snapshot to `controller.Sample`, then call `controller.WriteWindow`.

## Add walking controls

1. Keep one `Walk` per viewer. Call `StartWalk(&mut walk, now)` when the stream connects. Use the same monotonic clock in milliseconds for each step.
2. Put `WalkControls` outside other forms. Check each request with `Current` before passing it to `WalkInput`.
3. While `NextWalk` returns true, advance the simulation by 20 ms per call. The player can move, look and jump together. Stop clears all input. Keep walking expires after eight seconds, even when the browser loses focus.

## Send frames with a fixed palette

Call `Prepare` once with representative RGB pixels and up to 256 colours to keep exact. Pass that palette to `PublishIndexed` when `Due` returns true. As with `Publish`, a frame stays in the output buffer until `Flush` finishes sending it.

Each row uses one byte per pixel and one filter byte. For N = (width + 1) × height, allow N + ceil(9 × N / 8) + 860 bytes for scratch space and ceil(9 × N / 8) + 956 bytes for the output buffer.

## Change the controls over a live picture

Call `Surface` in a page served by `Embedded`. Give `.screen` relative positioning and size its image to fit. The picture comes from `/play/frames`. A transparent frame loads its own buttons from `/play/tools`. Both requests carry the same turn number.

1. Check the visitor and turn with `Current` on both routes. Serve the controls with `Embedded`, or use `SoundLayer` when the controls need same-origin audio.
2. Use `ToolForm` with a positive layout number inside the frame. Increment the number when button meanings change. Use layout zero for fixed controls outside the frame.
3. Check `Command` against the current layout for picture buttons. For fixed controls accept only known actions. Send HTTP 204 for stale clicks to keep the current buttons in place.
4. Call `Wake` after input. Once the picture settles, `Repeat` can resend a complete frame at a longer interval. Keep calling `Flush` and advancing the simulation.

## Know the limits

- The rooms are in the memory of one process. A restart ends every visit.
- The package is for Linux servers.
- Build Kuda from `main` at [#346](https://github.com/odvcencio/kuda/pull/346) or later. It includes `http.FileTransfer` and the nonblocking socket calls. If the compiler reports `unknown type: http.FileTransfer`, rebuild it with its bundled standard library.

Run its tests from the Shimu folder:

```sh
kuda test web/turns
kuda test input/controller
kuda test scene3d/softview
```
