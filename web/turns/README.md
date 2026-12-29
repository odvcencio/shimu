# Turn-based pages

Use `shimu.web.turns` to run a game or another interactive scene on a Linux server. The browser receives ordinary HTML and one lossless PNG. It needs no script runtime.

1. Serve GET and POST at `/play` over HTTPS. Keep a fixed array of `turns.Room` entries and a matching array of application states. Serialize the whole turn, including rendering.
2. Call `turns.Begin` with the request, the room slice, a monotonic clock and an idle timeout in the same units. It uses `/dev/urandom` for the secure, HTTP-only session cookie. If the index equals the slice length, redirect expired submissions to GET or report a full server for a new visitor.
3. Reset the indexed application state when `fresh` is true. Only apply a nonzero `action` that is valid in the current scene. A stale form produces no action.
4. Call `Form`, then `Button` or `Region` for each choice. Close the form in your page. `Region` positions a transparent button over an image in a relatively positioned container. Supply the original image dimensions. Style hover and keyboard focus so players can find the targets.
5. Pass `Frame` a string builder positioned inside an image source attribute and a slice of packed RGB pixels (0xRRGGBB). For N = (1 + 3 × width) × height bytes of scanlines, reserve N + ceil(9 × N / 8) + 80 scratch bytes and room for base64 in the builder. Handle a false return before sending.
6. Finish with `Send` to set the cookie on the first visit, disable caching and send the rendered page.

The room table and the application state live in one process. Restarting that process clears the visits. Run `kuda test web/turns` from the Shimu root.

## Continuous scenes and recordings

Build the native compiler with [Kuda PR 322](https://github.com/odvcencio/kuda/pull/322). The module uses its nonblocking TCP reads and seekable file responses.

- Use `Accept` and `Read` with a bounded table of clients. Pass monotonic milliseconds to both. A positive result means the buffer holds a complete HTTP request. Zero means wait. A negative result means close the descriptor.
- Give each `Stream` a dedicated output buffer. Call `Connect` to start a multipart image response, `Flush` to send the pending bytes, and `Publish` only when `Due` returns true. Keep a separate clock for simulation. While the network is slow, skip intermediate images. Reuse the PNG scratch buffer across streams. Call `Disconnect` to release the socket.
- An image element can display this stream. Use `StreamForm` for controls that post to `/play/input` without navigating away from the image. Bind both endpoints to the room cookie and the current revision.
- Serve a recording with `BeginMedia` on a path chosen by your application. Call `PumpMedia` while active. It takes responsibility for closing the socket and file on completion, failure or stalled playback.
- `Embedded` allows same-origin framing so the parent page can keep an audio player running while the scene changes. `Send` keeps the default framing denial.

## Controller input

Use one `LivePad` for each active stream. `StartPad(&mut pad, now, 20, 120)` sets a 20 ms simulation step and a 120 ms directional pulse. Render `PadControls` in the page. Validate each POST with `Current` and call `Press` only for the matching visit and revision. Advance the simulation once per successful `NextInput` call. Catch-up is limited to six ticks. Reset the pad when switching players or reconnecting.

The controller module uses Shimu's gamepad normalization. A native host can supply a standard snapshot to `controller.Sample` and call `controller.WriteWindow` for Kuda's seven controller fields. A browser without scripts can send the rendered controls through keyboard shortcuts. It has no direct access to analog sticks. Windows Chrome uses Alt with the number row. Use 8, 4, 2 and 6 for up, left, down and right. Use 1 and 3 for the two face buttons.

## Live walking

Use a separate `Walk` for each active viewer. Call `StartWalk` when the stream connects. Render `WalkControls` outside other forms. Use `Current` to validate the room and turn before passing the input request and monotonic time in milliseconds to `WalkInput`. Call `NextWalk` until it returns false and advance the game by 20 ms for each successful call. Movement, looking and jumping can overlap. Stop clears the entire pad. Continuous travel expires after eight seconds.

To stream a scene with a stable palette, call `Prepare` once with representative 24-bit RGB samples and any colours that must appear exactly. Pass the palette to `PublishIndexed`. It uses the same frame and backpressure rules as `Publish`. For a width W and height H, allow N = (W + 1) × H scanline bytes. Scratch space needs N + ceil(9N / 8) + 860 bytes. The outgoing packet needs ceil(9N / 8) + 956 bytes.

Run `kuda test input/controller`, `kuda test web/turns` and `kuda test scene3d/softview` with the same bundled compiler.
