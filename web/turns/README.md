# Turn-based pages

Use `shimu.web.turns` to run a game or another interactive scene on a Linux server. The browser receives ordinary HTML and one lossless PNG. It needs no script runtime.

1. Serve GET and POST at `/play` over HTTPS. Keep a fixed array of `turns.Room` entries and a matching array of application states. Serialize the whole turn, including rendering.
2. Call `turns.Begin` with the request, the room slice, a monotonic clock and an idle timeout in the same units. It uses `/dev/urandom` for the secure, HTTP-only session cookie. If the index equals the slice length, redirect expired submissions to GET or report a full server for a new visitor.
3. Reset the indexed application state when `fresh` is true. Only apply a nonzero `action` that is valid in the current scene. A stale form produces no action.
4. Call `Form`, then `Button` or `Region` for each choice. Close the form in your page. `Region` positions a transparent button over an image in a relatively positioned container. Supply the original image dimensions. Style hover and keyboard focus so players can find the targets.
5. Pass `Frame` a string builder positioned inside an image source attribute and a slice of packed RGB pixels (0xRRGGBB). For N = (1 + 3 × width) × height bytes of scanlines, reserve N + ceil(9 × N / 8) + 80 scratch bytes and room for base64 in the builder. Handle a false return before sending.
6. Finish with `Send` to set the cookie on the first visit, disable caching and send the rendered page.

The room table and the application state live in one process. Restarting that process clears the visits. Run `kuda test web/turns` from the Shimu root.
