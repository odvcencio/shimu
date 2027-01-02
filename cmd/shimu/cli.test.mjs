import test, { after } from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { runInNewContext } from "node:vm"
import { gzipSync, brotliCompressSync } from "node:zlib"
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../", import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), "shimu-cli-"))
after(() => rmSync(tmp, { recursive: true, force: true }))
const cli = join(tmp, "shimu")
const env = { PATH: process.env.PATH, HOME: process.env.HOME, SHIMU_PATH: root, TMPDIR: tmp }
if (process.env.KUDA_BIN) env.KUDA_BIN = process.env.KUDA_BIN
const run = (cwd, ...args) => execFileSync(cli, args, { cwd, env, stdio: "pipe", encoding: "utf8", timeout: 30000 })
execFileSync(env.KUDA_BIN || "kuda", ["build", "-o", cli, "cmd/shimu"], { cwd: root, env })

function scaffold(template, ...args) {
  const dir = join(tmp, template + " app")
  run(root, "new", dir, "--template", template, ...args)
  assert.throws(() => run(root, "new", dir))
  run(dir, "check")
  assert.match(run(dir, "test"), /PASS the items API/)
  run(dir, "deploy", "check")
  return dir
}

async function serve(dir, check) {
  const child = spawn("./bin/app", ["--addr", "127.0.0.1:0"], { cwd: dir, env })
  try {
    const port = await Promise.race([
      once(child.stdout, "data").then(([data]) => /port (\d+)/.exec(data.toString())[1]),
      once(child, "exit").then(([code]) => { throw new Error("Server exited " + code) }),
    ])
    await check((path, init) => fetch("http://127.0.0.1:" + port + path, { redirect: "manual", ...init }))
  } finally {
    if (child.exitCode == null) {
      const exit = once(child, "exit")
      child.kill()
      await exit
    }
  }
}

test("API and journal build from the checkout, with distinct web assets", async () => {
  assert.match(run(root, "doctor"), /Shimu checkout/)
  const api = scaffold("api")
  assert.ok(!existsSync(join(api, "client/main.kd")))
  assert.ok(!existsSync(join(api, "public/client.wasm")))
  await serve(api, async get => {
    assert.equal((await get("/readyz")).status, 200)
    assert.equal((await get("/")).status, 404)
    const result = await get("/api/v1/items", { method: "POST", body: '{"name":"sky"}' })
    assert.deepEqual(await result.json(), [{ name: "sky" }])
  })
  const site = scaffold("fullstack", "--name", "journal", "--with-cms", "--with-3d")
  const galaxy = new WebAssembly.Module(readFileSync(join(site, "public/galaxy.wasm")))
  assert.deepEqual(WebAssembly.Module.imports(galaxy), [])
  assert.equal(typeof new WebAssembly.Instance(galaxy).exports.galaxy_frame, "function")
  await serve(site, async get => {
    for (const path of ["/", "/blog", "/blog/first-light", "/about", "/feed.xml", "/sitemap.xml"]) {
      const response = await get(path)
      assert.equal(response.status, 200, path)
      assert.doesNotMatch(await response.text(), /<script/i)
    }
    assert.match(await (await get("/galaxy")).text(), /galaxy-canvas/)
    for (const path of ["/galaxy-host.js", "/engine.js", "/galaxy.wasm"]) assert.equal((await get(path)).status, 200)
  })
})

test("nested layouts, typed fields, static export, and a signed form round trip", async () => {
  const dir = scaffold("dashboard", "--name", "atlas")
  const chartSource = join(dir, "browser/chart.kd")
  const chartScript = join(dir, "public/chart.js")
  const chart = readFileSync(chartSource, "utf8")
  const emitted = readFileSync(chartScript, "utf8")
  assert.match(emitted, /from "\.\/island\.js"/)
  writeFileSync(chartSource, chart + "\ninvalid kuda\n")
  assert.throws(() => run(dir, "build"), err => err.stdout.includes("browser/chart.kd"))
  assert.equal(readFileSync(chartScript, "utf8"), emitted)
  writeFileSync(chartSource, chart)
  writeFileSync(chartScript, "/* hand edited */")
  assert.throws(() => run(dir, "build"), err => err.stdout.includes("Move public/chart.js"))
  assert.equal(readFileSync(chartScript, "utf8"), "/* hand edited */")
  rmSync(chartScript)
  run(dir, "build")
  assert.equal(readFileSync(chartScript, "utf8"), emitted)
  const entry = join(dir, "client/main.kd")
  const source = readFileSync(entry, "utf8")
  assert.equal(source, readFileSync(join(root, "game/focus/focus.kd"), "utf8"))
  writeFileSync(entry, "invalid module")
  assert.throws(() => run(dir, "check"), /client\/main\.kd/)
  writeFileSync(entry, source)
  const routes = run(dir, "routes")
  assert.match(routes, /\/guide static/)
  assert.match(routes, /\/objects\/\[slug\] server/)
  const generated = join(dir, "pages/routes_gen.kd")
  const first = readFileSync(generated, "utf8")
  run(dir, "build")
  assert.equal(readFileSync(generated, "utf8"), first)
  run(dir, "export")
  const guide = readFileSync(join(dir, "dist/guide/index.html"), "utf8")
  assert.doesNotMatch(guide, /<script/i)
  assert.ok(existsSync(join(dir, "dist", /href="(\/_shimu\/[^"]+)"/.exec(guide)[1])))
  assert.ok(!existsSync(join(dir, "dist/log/index.html")))
  await serve(dir, async get => {
    assert.equal((await get("/focus.js")).status, 200)
    const response = await get("/client.wasm")
    assert.equal(response.headers.get("content-type"), "application/wasm")
    assert.ok(readFileSync(join(dir, "public/client.wasm")).length <= 2048)
    const { module, instance } = await WebAssembly.instantiateStreaming(response)
    assert.deepEqual(WebAssembly.Module.imports(module), [])
    const rules = instance.exports
    assert.equal(rules.PadPress(0, 1 << 15), 6)
    assert.equal(rules.PadPress(1, 1), 0)
    assert.equal(rules.InRow(2, 0, 6), 1)
    assert.equal(rules.InRow(2, 1, 6), 1)
    assert.equal(rules.Walk(4, 3, 4, false), 0)
    assert.equal(rules.StepRange(0, 10, 3, 9, 1, true), 10)
    const ptr = rules.memory.grow(1) * 65536
    new Uint8Array(rules.memory.buffer, ptr, 4).set([1, 0, 1, 1])
    assert.equal(rules.StepChoice(ptr, 4, 0, 1), 2)
    assert.equal(rules.StepChoice(ptr, 4, 0, -1), 3)
    assert.equal(await (await get("/guide")).text(), guide)
    const css = await get(/href="(\/_shimu\/style\.[a-f0-9]{12}\.css)"/.exec(guide)[1])
    assert.match(css.headers.get("cache-control"), /immutable/)
    assert.doesNotMatch(await css.text(), /\.toggles/)
    for (const path of ["/objects/x", "/objects/orion/extra", "/objects/%2F", "/other"]) {
      assert.equal((await get(path)).status, 404, path)
    }
    const detail = await get("/objects/orion?source=chart")
    const html = await detail.text()
    assert.match(html, /class="back"/)
    assert.match(html, /<h1>Orion<\/h1>/)
    assert.doesNotMatch(html, /<script/i)
    const cookie = detail.headers.get("set-cookie").split(";")[0]
    const token = /name="_kd_csrf" value="([^"]+)"/.exec(html)[1]
    const post = (note, csrf = token) => get("/__actions/log", {
      method: "POST", headers: { cookie }, body: new URLSearchParams({ slug: "orion", note, _kd_csrf: csrf })
    })
    assert.equal((await post("one", "bad")).status, 403)
    const invalid = await post("   ")
    assert.equal(invalid.status, 422)
    assert.match(await invalid.text(), /role="alert">Write an observation/)
    assert.equal((await post("x".repeat(257))).status, 422)
    const saved = await post("<b>blue</b> & gold")
    assert.equal(saved.status, 303)
    assert.equal(saved.headers.get("location"), "/log")
    const flash = saved.headers.get("set-cookie").split(";")[0]
    const log = await get("/log", { headers: { cookie: cookie + "; " + flash } })
    assert.match(log.headers.get("set-cookie"), /Max-Age=0/)
    const rendered = await log.text()
    assert.match(rendered, /Observation saved/)
    assert.match(rendered, /&lt;b&gt;blue&lt;\/b&gt; &amp; gold/)
    assert.doesNotMatch(await (await get("/log", { headers: { cookie } })).text(), /Observation saved/)
  })
  mkdirSync(join(dir, "app/objects/new"))
  writeFileSync(join(dir, "app/objects/new/page.html"), "<h1>Literal sibling</h1>")
  run(dir, "build")
  await serve(dir, async get => {
    assert.match(await (await get("/objects/new")).text(), /Literal sibling/)
  })
  run(dir, "ui", "add", "notice")
  run(dir, "ui", "diff", "notice")
  const local = join(dir, "app/ui/notice.html")
  writeFileSync(local, "Local changes")
  assert.throws(() => run(dir, "ui", "diff", "notice"))
  assert.throws(() => run(dir, "ui", "add", "notice"))
  assert.equal(readFileSync(local, "utf8"), "Local changes")
  writeFileSync(join(dir, "app/guide/page.html"), "{{typo}}")
  assert.throws(() => run(dir, "check"))
  mkdirSync(join(dir, "app/objects/[second]"))
  writeFileSync(join(dir, "app/objects/[second]/page.html"), "Conflict")
  assert.throws(() => run(dir, "routes"), error => error.stdout.includes("Conflicting routes"))
})

test("build installs isolated Kuda islands and releases stale instances", async () => {
  const dir = join(tmp, "islands app")
  run(root, "new", dir, "--template", "api", "--name", "islandtest")
  mkdirSync(join(dir, "client"))
  writeFileSync(join(dir, "client/islands.kd"), readFileSync(join(root, "site/client/islands.kd")))
  run(dir, "build")
  const dirJS = join(dir, "public/_shimu/runtime")
  const { hydrate } = await import(join(dirJS, "islands.js"))
  const module = new WebAssembly.Module(readFileSync(join(dir, "public/client.wasm")))
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  assert.ok(existsSync(join(dirJS, "boot.js")))
  const api = new WebAssembly.Instance(module, {}).exports
  const size = api.shimu_dispatch(0, 42)
  const [offset, length] = api.shimu_frame()
  assert.equal(length, size)
  const packet = new Uint8Array(api.memory.buffer, offset, length)
  assert.deepEqual(packet, Uint8Array.from({ length }, (_, i) => api.shimu_byte(i)))
  const load = async () => module
  class Root extends EventTarget {
    dataset = { shimuInitial: "7" }
    output = { dataset: { kdb: "count" }, closest: () => this, classList: { add() {}, remove() {} } }
    nested = { dataset: { kdb: "count" }, closest: () => ({}), textContent: "child" }
    control = { dataset: {}, getAttribute: () => "1", closest: () => this }
    contains(el) { return el === this.control }
    querySelectorAll() { return [this.output, this.nested] }
    closest() { return this.control }
    setAttribute(key) { this.ready = key === "data-shimu-ready" }
    removeAttribute() { this.ready = false }
  }
  const a = new Root(), b = new Root()
  const remove = hydrate(a, load)
  const removeB = hydrate(b, load)
  await Promise.resolve()
  assert.equal(a.ready, true)
  assert.equal(a.output.textContent, "7")
  a.dispatchEvent(new Event("click"))
  assert.equal(a.output.textContent, "8")
  assert.equal(a.nested.textContent, "child")
  assert.equal(b.output.textContent, "7")
  remove()
  removeB()
  a.dispatchEvent(new Event("click"))
  assert.equal(a.output.textContent, "8")
  assert.equal(a.ready, false)
  const pending = hydrate(a, load)
  pending()
  await Promise.resolve()
  assert.equal(a.ready, false)
  const failure = once(a, "shimu:error")
  const stop = hydrate(a, async () => { throw new Error("offline") })
  assert.equal((await failure)[0].detail.message, "offline")
  assert.equal(a.output.textContent, "8")
  stop()
  const previous = globalThis.IntersectionObserver
  let observe, disconnected = 0
  try {
    globalThis.IntersectionObserver = class {
      constructor(fn) { observe = fn }
      observe() {}
      disconnect() { disconnected++ }
    }
    a.dataset.shimuLoad = "visible"
    let loads = 0
    const lazy = hydrate(a, async () => { loads++; return module })
    observe([{ isIntersecting: false }])
    assert.equal(loads, 0)
    observe([{ isIntersecting: true }])
    observe([{ isIntersecting: true }])
    await Promise.resolve()
    assert.equal(loads, 1)
    assert.equal(a.ready, true)
    lazy()
    assert.ok(disconnected > 0)
  } finally {
    if (previous) globalThis.IntersectionObserver = previous
    else delete globalThis.IntersectionObserver
  }

  delete a.dataset.shimuLoad
  // An invalid slice must fail before applying a patch, even if the legacy API exists.
  writeFileSync(join(dir, "client/islands.kd"), `pkg client
var packet: [9]u8
func shimu_dispatch(action: u32, value: u32) -> u32 { return 8u32 }
func shimu_frame() -> []u8 { return packet[..] }
func shimu_byte(i: u32) -> u32 { return 0u32 }
`)
  run(dir, "check")
  const mismatch = new WebAssembly.Module(readFileSync(join(dir, "public/client.wasm")))
  const badSlice = once(a, "shimu:error")
  const disposeMismatch = hydrate(a, async () => mismatch)
  assert.match((await badSlice)[0].detail.message, /Invalid island slice/)
  assert.equal(a.output.textContent, "7")
  disposeMismatch()
  writeFileSync(join(dir, "client/islands.kd"), `pkg client
func shimu_dispatch(action: u32, value: u32) -> u32 { return 8u32 }
func shimu_byte(i: u32) -> u32 { return 0u32 }
`)
  run(dir, "check")
  const broken = new WebAssembly.Module(readFileSync(join(dir, "public/client.wasm")))
  const rejected = once(a, "shimu:error")
  const release = hydrate(a, async () => broken)
  assert.match((await rejected)[0].detail.message, /KDB1/)
  assert.equal(a.ready, false)
  assert.equal(a.output.textContent, "7")
  release()
})

test("game ships the tested Kuda package as a freestanding browser client", async () => {
  const dir = scaffold("game", "--name", "airmail")
  assert.ok(existsSync(join(dir, "browser/flight.kd")))
  assert.match(readFileSync(join(dir, "public/flight.js"), "utf8"), /from "\.\/game\.js"/)
  assert.match(run(dir, "test"), /PASS a pilot/)
  const testPath = join(dir, "client/flight_test.kd")
  const tests = readFileSync(testPath, "utf8")
  writeFileSync(testPath, tests + '\ntest "broken" { assert(false) }\n')
  assert.throws(() => run(dir, "test"), error => error.stdout.includes("Tests failed in client"))
  writeFileSync(testPath, tests)
  await serve(dir, async get => {
    const home = await get("/")
    assert.equal(home.status, 200)
    assert.match(await home.text(), /Air Mail/)
    for (const asset of ["coast.svg", "plane.svg", "flight.js", "game.js", "engine.js", "flight.css"]) {
      assert.equal((await get("/" + asset)).status, 200, asset)
    }
    assert.equal((await get("/client/route.kd")).status, 404)
    const response = await get("/client.wasm")
    assert.match(response.headers.get("content-type"), /application\/wasm/)
    const { module, instance } = await WebAssembly.instantiateStreaming(response)
    assert.deepEqual(WebAssembly.Module.imports(module), [])
    const api = instance.exports
    const world = api.memory.grow(1) * 65536
    assert.equal(api.Init(world, 1), 1)
    assert.equal(api.Seconds(world, 1), 30)
    api.Pause(world, 1, 1)
    api.Frame(world, 1, 1_000_000_000n)
    assert.equal(api.Ticks(world, 1), 0)
    api.Pause(world, 1, 0)
    for (let i = 0; i < 1800; i++) {
      const next = api.Score(world, 1)
      api.Sample(world, 1, +(next < api.Count() && api.Height(world, 1) > api.LetterY(next)))
      assert.equal(api.Frame(world, 1, 16_666_667n), +(i === 1799))
    }
    assert.equal(api.Score(world, 1), 18)
    assert.equal(api.Seconds(world, 1), 0)
    api.Init(world, 1)
    assert.equal(api.Score(world, 1), 0)
    assert.equal(api.Height(world, 1), 0.45)
  })
  rmSync(join(dir, "public/plane.svg"))
  assert.throws(() => run(dir, "deploy", "check"), error => error.stdout.includes("plane.svg"))
  writeFileSync(join(dir, "client/route.kd"), "invalid sibling")
  assert.throws(() => run(dir, "check"), error => error.stdout.includes("Could not build the client package"))
  rmSync(join(dir, "client/main.kd"))
  assert.throws(() => run(dir, "check"), error => error.stdout.includes("Missing client/main.kd"))
})

test("loopback benchmark checks response status and the p95 budget", () => {
  const dir = join(tmp, "bench app")
  run(root, "new", dir, "--template", "api", "--name", "checkbench")
  const tools = { ...env, PATH: env.KUDA_BIN ? tmp : tmp + ":" + env.PATH }
  const data = JSON.parse(execFileSync("shimu", ["bench", "/healthz", "8", "2", "10000"], { cwd: dir, env: tools, timeout: 10000 }))
  assert.equal(data.count, 8)
  assert.equal(data.passed, true)
  assert.ok(data.p99_ms >= data.p95_ms && data.p95_ms >= data.p50_ms)
  assert.throws(() => run(dir, "bench", "/healthz", "3", "1", "0.000001"), err => !JSON.parse(err.stdout).passed)
  assert.throws(() => run(dir, "bench", "/missing", "2"), err => JSON.parse(err.stdout).errors === 2)
  for (const target of ["https://example.org", "//example.org", "/bad\\path", "/bad\r\nheader"]) {
    assert.throws(() => run(dir, "bench", target), error => error.status === 2)
  }
  assert.throws(() => run(dir, "bench", "/", "1", "17"), error => error.status === 2)
})

test("watch keeps the current app through a failed build and recovers", { timeout: 30000 }, async () => {
  const dir = join(tmp, "watch app")
  run(root, "new", dir, "--template", "fullstack", "--name", "checkwatch")
  const watch = spawn("shimu", ["dev", "--watch"], { cwd: dir, env: { ...env, PATH: env.KUDA_BIN ? tmp : tmp + ":" + env.PATH, PORT: "0" }, detached: true })
  const signal = AbortSignal.timeout(20000)
  const abort = new AbortController()
  try {
    const [log] = await once(watch.stdout, "data", { signal })
    const origin = /http:\/\/127\.0\.0\.1:\d+/.exec(log.toString())[0]
    const html = await (await fetch(origin, { signal })).text()
    assert.match(html, /\/_shimu\/dev\/client\.js/)
    const overlay = await (await fetch(origin + "/_shimu/dev/client.js", { signal })).text()
    let messages, box, reloads = 0
    const links = [{ href: origin + "/app.css?v=1" }, { href: "https://example.org/style.css" }]
    runInNewContext(overlay, {
      URL,
      EventSource: class { constructor(path) { assert.equal(path, "/_shimu/dev/events"); messages = this } },
      location: { origin, reload() { reloads++ } },
      document: {
        querySelectorAll: () => links,
        getElementById: () => box,
        createElement: () => ({ style: {}, setAttribute(key, value) { this[key] = value } }),
        body: { appendChild(node) { box = node } }
      }
    })
    const send = (mode, message) => messages.onmessage({ data: JSON.stringify({ mode, message }) })
    send("css")
    assert.match(links[0].href, /app\.css\?v=1&_shimu=\d+/)
    assert.equal(links[1].href, "https://example.org/style.css")
    send("error", "<em>broken</em>")
    assert.equal(box.role, "alert")
    assert.equal(box.textContent, "<em>broken</em>")
    send("reload")
    assert.equal(reloads, 1)
    const stream = await fetch(origin + "/_shimu/dev/events", { signal: AbortSignal.any([signal, abort.signal]) })
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader()
    let rest = ""
    async function waitFor(mode) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) throw new Error("event stream closed")
        rest += value
        while (rest.includes("\n\n")) {
          const end = rest.indexOf("\n\n")
          const line = rest.slice(0, end)
          rest = rest.slice(end + 2)
          if (line.startsWith("data: ")) {
            const event = JSON.parse(line.slice(6))
            if (event.mode === mode) return event
          }
        }
      }
    }
    const main = join(dir, "main.kd")
    const source = readFileSync(main, "utf8")
    writeFileSync(main, "invalid kuda")
    const error = await waitFor("error")
    assert.ok(error.message.length > 0)
    assert.equal((await fetch(origin + "/healthz", { signal })).status, 200)
    writeFileSync(main, source)
    await waitFor("reload")
    writeFileSync(join(dir, "public/style.css"), "p { color: red }")
    await waitFor("css")
    assert.equal((await fetch(origin + "/healthz", { signal })).status, 200)
  } finally {
    abort.abort()
    if (watch.exitCode === null && !watch.signalCode) {
      const exit = once(watch, "exit")
      process.kill(-watch.pid, "SIGTERM")
      await exit
    }
  }
})

test("static files revalidate equal-size edits and compressed representations", async () => {
  const dir = join(tmp, "static")
  run(root, "new", dir, "--template", "game")
  run(dir, "build")
  const path = join(dir, "public/skin.css")
  writeFileSync(path, "a{color:red}")
  await serve(dir, async get => {
    const request = (tag, encoding = "identity") => get("/skin.css", { headers: {
      "Accept-Encoding": encoding, ...(tag && { "If-None-Match": tag })
    } })
    const initial = await request()
    const old = initial.headers.get("etag")
    assert.ok(old)
    assert.equal(await initial.text(), "a{color:red}")
    writeFileSync(path, "a{color:tan}")
    const edited = await request(old)
    assert.equal(edited.status, 200)
    assert.equal(await edited.text(), "a{color:tan}")
    const tag = edited.headers.get("etag")
    assert.ok(tag && tag !== old)
    assert.equal(edited.headers.get("vary"), "Accept-Encoding")
    const head = await get("/skin.css", { method: "HEAD", headers: { "Accept-Encoding": "identity" } })
    assert.equal(head.headers.get("etag"), tag)
    assert.equal(head.headers.get("content-length"), "12")
    assert.equal(await head.text(), "")
    const fresh = await request(old + ", " + tag.replace(/^W\//, ""))
    assert.equal(fresh.status, 304)
    assert.equal(fresh.headers.get("etag"), tag)
    assert.equal(fresh.headers.get("vary"), "Accept-Encoding")
    assert.equal(await fresh.text(), "")
    writeFileSync(path + ".gz", gzipSync("a{color:tan}"))
    writeFileSync(path + ".br", brotliCompressSync("a{color:tan}"))
    for (const encoding of ["gzip", "br"]) {
      const encoded = await request(tag, encoding)
      assert.equal(encoded.status, 200)
      assert.equal(encoded.headers.get("content-encoding"), encoding)
      assert.equal(await encoded.text(), "a{color:tan}")
      const compressedTag = encoded.headers.get("etag")
      assert.ok(compressedTag && compressedTag !== tag)
      assert.equal((await request(compressedTag, encoding)).status, 304)
    }
    writeFileSync(path, "")
    const empty = await request(tag)
    assert.equal(empty.status, 200)
    assert.equal(await empty.text(), "")
    writeFileSync(path, Buffer.alloc(65536, 32))
    const limit = await request(tag)
    assert.ok(limit.headers.get("etag"))
    assert.equal((await limit.arrayBuffer()).byteLength, 65536)
    writeFileSync(path, Buffer.alloc(65537, 32))
    const large = await request(tag)
    assert.equal(large.status, 200)
    assert.equal((await large.arrayBuffer()).byteLength, 65537)
    assert.equal(large.headers.get("etag"), null)
    assert.equal((await request("*")).status, 304)
  })
})

test("compiler diagnostics retain the page, layout and UI fragment source locations", () => {
  const dir = join(tmp, "diagnostics")
  run(root, "new", dir, "--template", "dashboard")
  writeFileSync(join(dir, "app/guide/layout.html"), "<header>{{missingHeader}}</header>\n<Slot />\n{{missingFooter}}")
  writeFileSync(join(dir, "app/guide/page.html"), "<h1>Guide</h1>\n<p>{{typo}}</p>\n{{>note}}")
  writeFileSync(join(dir, "app/ui/note.html"), "<span>\n{{missingNote}}\n</span>")
  for (const action of ["check", "build"]) {
    assert.throws(() => run(dir, action), error => {
      const output = error.stdout + error.stderr
      assert.match(output, /app\/guide\/page.html:2 {{typo}}/)
      assert.match(output, /app\/guide\/layout.html:1 {{missingHeader}}/)
      assert.match(output, /app\/guide\/layout.html:3 {{missingFooter}}/)
      assert.match(output, /app\/ui\/note.html:2 {{missingNote}}/)
      assert.doesNotMatch(output, /routes_gen.kd/)
      return true
    })
  }
})

test("static verification rejects stale, missing and retired files without rewriting the export", () => {
  const dir = join(tmp, "publish")
  run(root, "new", dir, "--template", "dashboard")
  const verify = () => run(dir, "export", "--check")
  const guide = join(dir, "dist/guide/index.html")
  const page = join(dir, "app/guide/page.html")
  assert.throws(verify, error => error.stdout.includes("Missing dist/_shimu"))
  assert.equal(existsSync(join(dir, "dist")), false)
  run(dir, "export")
  assert.match(verify(), /matches current routes/)
  const html = readFileSync(guide, "utf8")
  const css = join(dir, "dist", /href="(\/_shimu\/[^"]+)"/.exec(html)[1])
  rmSync(css)
  assert.throws(verify, error => error.stdout.includes("dist/_shimu/style."))
  assert.equal(existsSync(css), false)
  run(dir, "export")
  writeFileSync(page, "<h1>Changed</h1>")
  assert.throws(() => run(dir, "deploy", "check"), error => error.stdout.includes("stale dist/guide/index.html"))
  assert.equal(readFileSync(guide, "utf8"), html)
  run(dir, "export")
  assert.match(run(dir, "deploy", "check"), /matches current routes/)
  writeFileSync(page, "<h1>{{name}}</h1>")
  assert.throws(verify, error => error.stdout.includes("Stale export dist/guide/index.html"))
  rmSync(guide)
  assert.match(verify(), /matches current routes/)
})

test("deploy checks local ES module imports and optional raw JS and Wasm budgets", () => {
  const dir = join(tmp, "imports")
  run(root, "new", dir, "--template", "api")
  const deploy = (...args) => run(dir, "deploy", "check", ...args)
  mkdirSync(join(dir, "public/lib"), { recursive: true })
  const entry = [
    '// import "./comment.js"',
    '/* export * from "./example.js" */',
    "const example = 'import(\"./inert.js\")'",
    'import "https://example.invalid/external.js"; import("./computed-" + name)',
    'import { feature } from "./lib/feature.mjs?v=2"',
  ].join("\n")
  writeFileSync(join(dir, "public/main.js"), entry)
  assert.throws(deploy, error => error.stdout.includes("public/main.js:5 Missing import ./lib/feature.mjs"))
  // Split the keyword across a read boundary in a bundle larger than 256 KiB.
  const padding = " ".repeat(17 * 16384 - 3)
  writeFileSync(join(dir, "public/lib/feature.mjs"), padding + 'import "./missing.js"')
  assert.throws(deploy, error => error.stdout.includes("public/lib/feature.mjs:1 Missing import ./missing.js"))
  const mod = padding + 'export * from "../main.js"\nimport("/more.js#feature")'
  writeFileSync(join(dir, "public/lib/feature.mjs"), mod)
  assert.throws(deploy, error => error.stdout.includes("public/lib/feature.mjs:2 Missing import /more.js"))
  writeFileSync(join(dir, "public/more.js"), "")
  writeFileSync(join(dir, "public/demo.wasm"), Buffer.from("0061736d01000000", "hex"))
  const bytes = Buffer.byteLength(entry + mod)
  assert.ok(deploy("--max-js-bytes", String(bytes), "--max-wasm-bytes", "8").includes(bytes + " B JS, 8 B Wasm"))
  assert.throws(() => deploy("--max-js-bytes", String(bytes - 1)), error => error.stdout.includes("JS exceeds"))
  assert.throws(() => deploy("--max-wasm-bytes", "0"), error => error.stdout.includes("Wasm exceeds"))
  assert.throws(() => deploy("--max-js-bytes", "5KB"), error => error.status === 2)
})

test("reactive template scaffolds, tests, builds, splits, and serves live reactive HTTP routes", async () => {
  const help = run(root, "new", "--help")
  assert.match(help, /--template api\|fullstack\|dashboard\|game\|slides\|reactive\|embedded\|cgi\|app/)
  assert.match(run(root, "new", "-h"), /--template api\|fullstack\|dashboard\|game\|slides\|reactive\|embedded\|cgi\|app/)
  assert.match(run(root, "doctor"), /Found kuda at /)
  assert.throws(() => run(root, "new", join(tmp, "dup"), "--template", "reactive", "--template", "cgi"), error => error.status === 2)
  assert.throws(() => run(root, "new", join(tmp, "flagval"), "--template", "cgi", "--replace", "--with-3d"), error => error.status === 2)

  // Bare "help" is a valid directory name, not the help flag.
  run(tmp, "new", "help", "--template", "cgi", "--name", "helpapp")
  assert.ok(existsSync(join(tmp, "help/main.kd")))

  // Mid-install collision leaves existing file untouched and writes no partial files.
  const coll = join(tmp, "coll reactive")
  mkdirSync(join(coll, "pages"), { recursive: true })
  writeFileSync(join(coll, "pages/app.kdm"), "KEEP_ME")
  assert.throws(() => run(root, "new", coll, "--template", "reactive"))
  assert.equal(readFileSync(join(coll, "pages/app.kdm"), "utf8"), "KEEP_ME")
  assert.ok(!existsSync(join(coll, "main.kd")))
  assert.ok(!existsSync(join(coll, "kuda.toml")))

  const kuda = env.KUDA_BIN || "kuda"
  const dir = join(tmp, "reactive app")
  run(root, "new", dir, "--template", "reactive", "--name", "taskboard")
  assert.throws(() => run(root, "new", dir))
  assert.ok(existsSync(join(dir, "pages/app.kdm")))
  assert.ok(existsSync(join(dir, "main.kd")))
  assert.ok(existsSync(join(dir, "reactive_test.kd")))
  assert.ok(existsSync(join(dir, "kuda.toml")))
  assert.ok(existsSync(join(dir, "README.md")))
  // No unrelated server/dashboard/client/DeltaDB scaffolding leaked.
  for (const unwanted of ["server", "client", "app"]) {
    assert.ok(!existsSync(join(dir, unwanted)), "unexpected dir " + unwanted)
  }
  assert.doesNotMatch(readFileSync(join(dir, "kuda.toml"), "utf8"), /deltadb/)

  run(dir, "check")
  const testOut = run(dir, "test")
  assert.match(testOut, /PASS pages\/app\.kdm splits safely/)
  assert.match(testOut, /Validating reactive \.kdm in pages/)
  assert.doesNotMatch(testOut, /tests=0 passed=0/)

  const checkOut = execFileSync(kuda, ["run", ".", "--", "--check"], { cwd: dir, env, stdio: "pipe", encoding: "utf8", timeout: 30000 })
  assert.match(checkOut, /taskboard: reactive=true static=1 server=4 island=1 optimistic=1 edges=7/)

  // Build emits real bin/reactive_server, bin/island.js, and all 7 .split_out artifacts.
  // Run twice to verify repeat builds replace existing artifacts cleanly.
  run(dir, "build")
  run(dir, "deploy", "check")
  assert.throws(() => execFileSync(kuda, ["run", ".", "--", "--build", "."], { cwd: dir, env, stdio: "pipe", encoding: "utf8", timeout: 30000 }))
  assert.ok(existsSync(join(dir, "bin/reactive_server")))
  assert.ok(existsSync(join(dir, "bin/island.js")))
  const splitOut = join(dir, ".split_out")
  for (const rel of [
    "static_gen.kd",
    "server_gen.kd",
    "browser/island_gen.kd",
    "wasm_gen.kd",
    "stage_manifest_gen.kd",
    "split_manifest.json",
    "graph_gen.kd",
  ]) {
    assert.ok(existsSync(join(splitOut, rel)), "missing split artifact " + rel)
  }
  const manifest = JSON.parse(readFileSync(join(splitOut, "split_manifest.json"), "utf8"))
  assert.equal(manifest.safe, true)
  assert.equal(manifest.is_reactive, true)
  assert.equal(manifest.counts.static, 1)
  assert.equal(manifest.counts.server, 4)
  assert.equal(manifest.counts.island, 1)
  assert.equal(manifest.counts.optimistic, 1)
  assert.match(readFileSync(join(dir, "Dockerfile"), "utf8"), /COPY --chown=65532:65532 bin\/reactive_server/)

  // Verify the launcher (./bin/app --serve 0) binds an ephemeral port cleanly (no duplicate argv[0]).
  const editorToken = "test-editor-token-0123456789"
  const srv = spawn("./bin/app", ["--serve", "0"], {
    cwd: dir,
    env: { ...env, SHIMU_EDITOR_TOKEN: editorToken },
    detached: true,
  })
  try {
    const port = await Promise.race([
      once(srv.stdout, "data").then(([data]) => /Listening on port (\d+)/.exec(data.toString())[1]),
      once(srv, "exit").then(([code]) => { throw new Error("Reactive launcher exited " + code) }),
    ])
    const base = "http://127.0.0.1:" + port
    const home = await fetch(base + "/")
    assert.equal(home.status, 200)
    const homeHtml = await home.text()
    assert.match(homeHtml, /Reactive Task Board/)
    assert.match(homeHtml, /<span data-kdb="tasks_total">2<\/span>/)

    const island = await fetch(base + "/island.js")
    assert.equal(island.status, 200)
    assert.deepEqual(Buffer.from(await island.arrayBuffer()), readFileSync(join(dir, "bin/island.js")))

    // Unauthorized action fails closed with 403.
    const unauth = await fetch(base + "/api/action/create_task", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: "5" }),
    })
    assert.equal(unauth.status, 403)

    // Authenticated editor session mutates state and returns KDB1 patch.
    const sessRes = await fetch(base + "/api/session", {
      method: "POST",
      headers: { Authorization: "Bearer " + editorToken },
    })
    assert.equal(sessRes.status, 200)
    const cookie = sessRes.headers.get("set-cookie").split(";")[0]
    const sess = await sessRes.json()
    assert.equal(sess.role, "editor")
    const mutRes = await fetch(base + "/api/action/create_task", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie, "X-CSRF-Token": sess.csrf },
      body: JSON.stringify({ value: "5", txId: "tx1" }),
    })
    assert.equal(mutRes.status, 200)
    const mut = await mutRes.json()
    assert.equal(mut.ok, true)
    assert.equal(mut.txId, "tx1")
    assert.equal(mut.state.nodes.tasks_total, "5")
    assert.equal(mut.state.nodes.parity, "odd")
    assert.ok(mut.kdb_b64.length > 0)
  } finally {
    if (srv.exitCode == null && !srv.signalCode) {
      const exit = once(srv, "exit")
      process.kill(-srv.pid, "SIGTERM")
      await exit
    }
  }

  // Valid pages/app.kdm + sibling *_test.kd runs the sibling test instead of skipping it.
  writeFileSync(join(dir, "pages/helper_test.kd"), "pkg pages\ntest \"sibling pages test runs\" { assert(true) }\n")
  const mixedOut = run(dir, "test")
  assert.match(mixedOut, /PASS sibling pages test runs/)

  // Dangling reactive dep in a mixed .kd/.kdm pages/ dir MUST fail shimu check & shimu test.
  writeFileSync(join(dir, "pages/app.kdm"), "package pages\nstream component Bad() {\n  <main><h1>Bad</h1></main>\n  @query tasks_total { initial: \"2\" }\n  @action bump invalidates(missing_node) role(editor) { update: \"missing_node\" }\n}\n")
  assert.throws(() => run(dir, "check"))
  assert.throws(() => run(dir, "test"))
})

test("cgi template scaffolds, passes selftest, and serves all viewport/GPU/pick routes", async () => {
  const kuda = env.KUDA_BIN || "kuda"
  const dir = join(tmp, "cgi app")
  run(root, "new", dir, "--template", "cgi", "--name", "studio")
  assert.throws(() => run(root, "new", dir))
  assert.ok(existsSync(join(dir, "main.kd")))
  assert.ok(existsSync(join(dir, "cgi_test.kd")))
  assert.ok(existsSync(join(dir, "kuda.toml")))
  assert.ok(existsSync(join(dir, "README.md")))
  assert.ok(existsSync(join(dir, "public/cgi_viewport.js")))
  // No unrelated server/dashboard/client/pages/DeltaDB scaffolding leaked.
  for (const unwanted of ["server", "client", "pages", "app"]) {
    assert.ok(!existsSync(join(dir, unwanted)), "unexpected dir " + unwanted)
  }
  assert.doesNotMatch(readFileSync(join(dir, "kuda.toml"), "utf8"), /deltadb/)

  run(dir, "check")
  const testOut = run(dir, "test")
  assert.match(testOut, /PASS cgi routes enforce HTTP methods/)
  assert.doesNotMatch(testOut, /tests=0 passed=0/)
  const selftest = execFileSync(kuda, ["run", ".", "--", "--selftest"], { cwd: dir, env, stdio: "pipe", encoding: "utf8", timeout: 60000 })
  assert.match(selftest, /CGI_OK/)

  run(dir, "deploy", "check")
  await serve(dir, async get => {
    const html = await get("/")
    assert.equal(html.status, 200)
    assert.match(await html.text(), /data-cgi-canvas/)

    const js = await get("/cgi_viewport.js")
    assert.equal(js.status, 200)
    assert.match(js.headers.get("content-type"), /application\/javascript/)
    assert.deepEqual(Buffer.from(await js.arrayBuffer()), readFileSync(join(root, "web/cgi/cgi_viewport.js")))

    // HTTP method checks: HEAD omits body, non-GET/HEAD returns 405 with Allow.
    const head = await get("/api/render/frame", { method: "HEAD" })
    assert.equal(head.status, 200)
    assert.equal(head.headers.get("content-length"), String(32 * 32 * 4))
    assert.equal((await head.arrayBuffer()).byteLength, 0)
    for (const [m, p] of [["POST", "/api/render/frame"], ["DELETE", "/api/pick"]]) {
      const r = await get(p, { method: m })
      assert.equal(r.status, 405, m + " " + p)
      assert.equal(r.headers.get("allow"), "GET, HEAD")
    }

    const frame = await get("/api/render/frame?aov=beauty&tonemap=agx&ev=0.5")
    assert.equal(frame.status, 200)
    assert.equal(frame.headers.get("x-cgi-tonemap"), "agx")
    assert.equal((await frame.arrayBuffer()).byteLength, 32 * 32 * 4)

    const exr = await get("/api/render/exr")
    assert.equal(exr.status, 200)
    const exrBuf = Buffer.from(await exr.arrayBuffer())
    assert.ok(exrBuf.length > 256)
    assert.equal(exrBuf.readUInt32LE(0), 20000630)
    assert.notEqual(exrBuf.readUInt32LE(4) & 0x1000, 0)

    const desc = await (await get("/api/gpu/descriptor")).json()
    assert.equal(desc.layout, "std430")
    assert.equal(desc.counts.triangles, 8)

    const wgsl = await get("/api/gpu/wgsl")
    assert.equal(wgsl.status, 200)
    assert.ok((await wgsl.text()).length > 1000)

    const expectedBufSizes = {
      meta: desc.strides.meta,
      bvh: desc.counts.bvhNodes * desc.strides.bvhNode,
      tri: desc.counts.triangles * desc.strides.triangle,
      mat: desc.counts.materials * desc.strides.material,
      light: desc.counts.lights * desc.strides.light,
      env: 4,
    }
    for (const [bufName, expBytes] of Object.entries(expectedBufSizes)) {
      const bResp = await get("/api/gpu/buf/" + bufName)
      assert.equal(bResp.status, 200, bufName)
      assert.equal(bResp.headers.get("x-cgi-layout"), "std430", bufName)
      assert.equal((await bResp.arrayBuffer()).byteLength, expBytes, bufName)
    }

    // Positive alternate-pose pick hits left_wall; bad poses return 400; default still hits back_wall.
    const pickLeft = await (await get("/api/pick?x=16&y=16&attr=material&cx=1.5&cy=0.0&cz=0.0&tx=-2.0&ty=0.0&tz=0.0")).json()
    assert.equal(pickLeft.primPath, "/studio/left_wall")
    assert.equal((await get("/api/pick?x=16&y=16&cx=0")).status, 400)
    assert.equal((await get("/api/pick?x=16&y=16&cx=NaN&cy=0&cz=0&tx=0&ty=0&tz=-1")).status, 400)
    assert.equal((await get("/api/pick?x=16&y=16&cx=0&cy=0&cz=0&tx=0&ty=0&tz=0")).status, 400)

    const pick = await (await get("/api/pick?x=16&y=16&attr=material")).json()
    assert.equal(pick.primPath, "/studio/back_wall")
    assert.equal(pick.winningLayer, "look_override")

    assert.equal((await get("/api/render/frame?aov=invalid")).status, 400)
  })
})

test("embedded template scaffolds, tests, builds, serves BM25 search, and passes desktop headless run", async () => {
  const dir = join(tmp, "embedded app")
  run(root, "new", dir, "--template", "embedded", "--name", "embnotes")
  assert.ok(existsSync(join(dir, "main.kd")))
  assert.ok(existsSync(join(dir, "embedded_test.kd")))
  assert.ok(existsSync(join(dir, "pages/app.kdm")))
  assert.match(readFileSync(join(dir, "kuda.toml"), "utf8"), /deltadb = "github\.com\/odvcencio\/deltadb@v0\.10\.0"/)
  assert.match(readFileSync(join(dir, "kuda.toml"), "utf8"), /"\/fs:rw"/)

  run(dir, "check")
  const testOut = run(dir, "test")
  assert.match(testOut, /PASS embnotes embedded \.kdm splits with embedded DeltaDB and BM25 search enabled/)
  assert.doesNotMatch(testOut, /tests=0 passed=0/)

  run(dir, "build")
  assert.ok(existsSync(join(dir, "bin/reactive_server")))
  assert.ok(existsSync(join(dir, "bin/island.js")))
  assert.ok(existsSync(join(dir, ".split_out/graph_gen.kd")))
  assert.ok(existsSync(join(dir, ".split_out/server_gen.kd")))
  const manifest = JSON.parse(readFileSync(join(dir, ".split_out/split_manifest.json"), "utf8"))
  assert.equal(manifest.embedded_enabled, true)
  assert.equal(manifest.search_enabled, true)
  assert.equal(manifest.db_enabled, false)

  // Verify shimu desktop run --headless works cleanly with the self-contained embedded binary.
  const desktopState = join(tmp, "embedded-desktop-state")
  const desktopOut = run(dir, "desktop", "run", "--headless", "--app", "bin/reactive_server", "--app-id", "embedded-smoke", "--state-dir", desktopState, "--health", "/api/state")
  assert.match(desktopOut, /DESKTOP_READY http:\/\/127\.0\.0\.1:\d+\/ headless=true/)

  // Verify live BM25 search endpoint with highlighted snippet and zero external DB process.
  const srv = spawn("./bin/app", ["--serve", "0"], {
    cwd: dir,
    env,
    detached: true,
  })
  try {
    const port = await Promise.race([
      once(srv.stdout, "data").then(([data]) => /Listening on port (\d+)/.exec(data.toString())[1]),
      once(srv, "exit").then(([code]) => { throw new Error("Embedded launcher exited " + code) }),
    ])
    const base = "http://127.0.0.1:" + port
    const html = await fetch(base + "/")
    assert.equal(html.status, 200)
    assert.match(await html.text(), /Embedded Reactive Board/)

    const search = await fetch(base + "/api/search?q=DeltaDB")
    assert.equal(search.status, 200)
    const body = await search.json()
    assert.equal(body.ok, true)
    assert.equal(body.count, 1)
    assert.match(body.hits[0].snippet, /<mark>DeltaDB<\/mark>/)

    const bad = await fetch(base + "/api/search?q=")
    assert.equal(bad.status, 400)
  } finally {
    if (srv.exitCode == null && !srv.signalCode) {
      const exit = once(srv, "exit")
      process.kill(-srv.pid, "SIGTERM")
      await exit
    }
  }
})

test("app template scaffolds unified Next.js-style full-stack app, tests, builds, and serves live routes", async () => {
  const dir = join(tmp, "fullstack-golden")
  run(root, "new", dir, "--template", "app", "--name", "workspace")
  assert.throws(() => run(root, "new", dir))
  for (const rel of [
    "main.kd",
    "server/app.kd",
    "server/app_test.kd",
    "pages/data.kd",
    "pages/app.kdm",
    "app/layout.kdm",
    "app/page.kdm",
    "app/notes/page.kdm",
    "app/notes/[slug]/page.kdm",
    "app/search/page.kdm",
    "app/guide/page.kdm",
  ]) {
    assert.ok(existsSync(join(dir, rel)), "missing " + rel)
  }
  run(dir, "check")
  const testOut = run(dir, "test")
  assert.match(testOut, /PASS SSR HTML, auth\/CSRF RBAC, validation, reactive KDB1\/SSE, BM25 search, and \.kdm split/)
  assert.match(testOut, /Validating reactive \.kdm in pages/)
  run(dir, "build")
  const routesOut = run(dir, "routes")
  assert.match(routesOut, /\/ kdm-stream/)
  assert.match(routesOut, /\/notes\/\[slug\] kdm-stream/)

  const editorToken = "cli-test-editor-token"
  const viewerToken = "cli-test-viewer-token"
  const srv = spawn("./bin/app", ["--addr", "127.0.0.1:0", "--data-dir", "cli_app_data"], {
    cwd: dir,
    env: { ...env, SHIMU_SECRET: "0123456789abcdef0123456789abcdef", SHIMU_EDITOR_TOKEN: editorToken, SHIMU_VIEWER_TOKEN: viewerToken },
    detached: true,
  })
  try {
    const port = await Promise.race([
      once(srv.stdout, "data").then(([data]) => /http:\/\/127\.0\.0\.1:(\d+)/.exec(data.toString())[1]),
      once(srv, "exit").then(([code]) => { throw new Error("App server exited " + code) }),
    ])
    const base = "http://127.0.0.1:" + port
    const home = await fetch(base + "/")
    assert.equal(home.status, 200)
    const html = await home.text()
    assert.match(html, /shimu-container/)
    assert.match(html, /data-kdb="note_body"/)

    const css = await fetch(base + "/assets/app.css")
    assert.equal(css.status, 200)
    assert.match(await css.text(), /\.shimu-btn/)

    assert.equal((await fetch(base + "/api/action/bump_notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "inc" }),
    })).status, 403)

    const viewerSess = await fetch(base + "/api/session", { method: "POST", headers: { Authorization: "Bearer " + viewerToken } })
    assert.equal(viewerSess.status, 200)
    const vCookie = viewerSess.headers.get("set-cookie").split(";")[0]
    const vBody = await viewerSess.json()
    assert.equal((await fetch(base + "/api/action/bump_notes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: vCookie, "X-CSRF-Token": vBody.csrf },
      body: JSON.stringify({ op: "inc" }),
    })).status, 403)

    const edSess = await fetch(base + "/api/session", { method: "POST", headers: { Authorization: "Bearer " + editorToken } })
    assert.equal(edSess.status, 200)
    const eCookie = edSess.headers.get("set-cookie").split(";")[0]
    const eBody = await edSess.json()
    const mut = await fetch(base + "/api/action/bump_notes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: eCookie, "X-CSRF-Token": eBody.csrf },
      body: JSON.stringify({ op: "inc" }),
    })
    assert.equal(mut.status, 200)
    const mJson = await mut.json()
    assert.equal(mJson.ok, true)
    assert.equal(mJson.state.nodes.notes_count, "3")
    assert.ok(mJson.kdb_b64.length > 0)

    const search = await fetch(base + "/api/search?q=DeltaDB")
    assert.equal(search.status, 200)
    const sJson = await search.json()
    assert.equal(sJson.ok, true)
    assert.match(sJson.hits[0].snippet, /<mark>DeltaDB<\/mark>/)
  } finally {
    if (srv.exitCode == null && !srv.signalCode) {
      const exit = once(srv, "exit")
      process.kill(-srv.pid, "SIGTERM")
      await exit
    }
  }
})

test("gpu-desktop template scaffolds, tests, and compiles for direct and wayland displays", () => {
  const dir = join(tmp, "gpu-desktop-app")
  run(root, "new", dir, "--template", "gpu-desktop", "--name", "cockpit")
  assert.throws(() => run(root, "new", dir))
  assert.ok(existsSync(join(dir, "main.kd")))
  assert.ok(existsSync(join(dir, "gpu_desktop_test.kd")))
  assert.ok(existsSync(join(dir, "kuda.toml")))
  const manifest = readFileSync(join(dir, "kuda.toml"), "utf8")
  assert.match(manifest, /"\/gpu:rw"/)
  assert.match(manifest, /"\/window:rw"/)
  assert.doesNotMatch(manifest, /deltadb/)

  run(dir, "check")
  const testOut = run(dir, "test")
  assert.match(testOut, /PASS cockpit gpu_desktop parses flags and validates headless mode/)
  assert.match(testOut, /PASS cockpit gpu_desktop initializes shader, cockpit DAG, and PNG encoder/)

  const kuda = env.KUDA_BIN || "kuda"
  const binDirect = join(tmp, "gpu-desktop-direct")
  const binWayland = join(tmp, "gpu-desktop-wayland")
  execFileSync(kuda, ["build", "--direct-display", "-o", binDirect, "."], { cwd: dir, env, stdio: "pipe", timeout: 60000 })
  execFileSync(kuda, ["build", "--wayland-display", "-o", binWayland, "."], { cwd: dir, env, stdio: "pipe", timeout: 60000 })
  assert.ok(existsSync(binDirect))
  assert.ok(existsSync(binWayland))
})
