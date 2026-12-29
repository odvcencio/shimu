// Shimu's net/sse emits a presence snapshot and a base64 scene with
// consecutive IDs. Advance only after the consumer accepts a complete event.
export function connect(url, {
  onEvent, onState = () => {}, lastId = 0, signal, request = fetch,
  minDelay = 500, maxDelay = 15000
}) {
  let cursor = lastId
  let delay = minDelay
  let timer
  const life = new AbortController()
  function close() {
    if (life.signal.aborted) return
    signal?.removeEventListener("abort", close)
    clearTimeout(timer)
    life.abort()
    onState("closed")
  }
  async function read() {
    if (life.signal.aborted) return
    onState("connecting")
    let reader
    try {
      const headers = { Accept: "text/event-stream" }
      if (cursor) headers["Last-Event-ID"] = String(cursor)
      const response = await request(url, { headers, signal: life.signal })
      if (response.status === 204) return close()
      if (!response.ok || !/^text\/event-stream(?:;|$)/i.test(response.headers.get("content-type"))) {
        await response.body?.cancel()
        throw new Error("Expected an event stream")
      }
      reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ""
      onState("open")
      while (!life.signal.aborted) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += value
        let end
        while ((end = /\r?\n\r?\n/.exec(buffer)) && !life.signal.aborted) {
          if (end.index > 65536) throw new Error("Event too large")
          const lines = buffer.slice(0, end.index).split(/\r?\n/)
          buffer = buffer.slice(end.index + end[0].length)
          const fields = name => lines.filter(line => line.startsWith(name + ":"))
            .map(line => line.slice(name.length + 1).replace(/^ /, ""))
          const id = Number(fields("id").at(-1))
          if (!Number.isSafeInteger(id) || id <= cursor) continue
          const type = fields("event").at(-1) || "message"
          const data = fields("data").join("\n")
          await onEvent({ id, type, data })
          cursor = id
          delay = minDelay
        }
        if (buffer.length > 65536) throw new Error("Event too large")
      }
    } catch (error) {
      if (!life.signal.aborted) onState("error", error)
    } finally {
      await reader?.cancel().catch(() => {})
    }
    if (!life.signal.aborted) {
      onState("retrying")
      timer = setTimeout(read, delay)
      delay = Math.min(maxDelay, delay * 2)
    }
  }
  if (signal?.aborted) close()
  else {
    signal?.addEventListener("abort", close, { once: true })
    read()
  }
  return { close, get lastId() { return cursor } }
}
