// Optional local development tools. No Node process ships with the app.
import { spawn } from "node:child_process"
import { once } from "node:events"
import { copyFileSync, rmSync, watch } from "node:fs"
import { createServer, request } from "node:http"
import { randomBytes } from "node:crypto"

const [, , cli, command, ...args] = process.argv
const processes = new Set()
let closing = false
let server, watcher, timer
const parent = process.ppid

function close(code = 0) {
  if (closing) return
  closing = true
  clearTimeout(timer)
  watcher?.close()
  server?.close()
  server?.closeAllConnections()
  for (const worker of processes) worker.kill()
  setTimeout(() => {
    for (const worker of processes) worker.kill("SIGKILL")
    process.exit(code)
  }, 1500).unref()
  process.exitCode = code
}

process.on("SIGINT", () => close())
process.on("SIGTERM", () => close())
setInterval(() => { if (process.ppid !== parent) close() }, 1000).unref()

function start(exe, argv) {
  const child = spawn(exe, argv, { stdio: ["ignore", "pipe", "pipe"] })
  processes.add(child)
  let output = ""
  const capture = bytes => { output = (output + bytes).slice(-16384) }
  child.stdout.on("data", capture)
  child.stderr.on("data", capture)
  child.on("close", () => processes.delete(child))
  child.diagnostics = () => output
  return child
}

let revision = 0
async function build() {
  const compiler = start(cli, ["build"])
  const [status] = await once(compiler, "close")
  if (status !== 0) throw new Error(compiler.diagnostics() || "Build failed")
  if (closing) throw new Error("Stopped")
  const path = "./bin/.shimu-dev-" + process.pid + "-" + ++revision
  copyFileSync("./bin/app", path)
  const child = start(path, ["--addr", "127.0.0.1:0"])
  child.on("close", () => rmSync(path, { force: true }))
  try {
    const port = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Expected the app to print Listening on port <number>")), 10000)
      const stop = () => clearTimeout(timeout)
      child.once("error", error => { stop(); reject(error) })
      child.once("close", () => { stop(); reject(new Error(child.diagnostics() || "Server exited")) })
      child.stdout.on("data", () => {
        const result = /Listening on port (\d+)\b/.exec(child.diagnostics())
        if (result) { stop(); resolve(Number(result[1])) }
      })
    })
    return { child, port, pending: 0, retired: false }
  } catch (error) {
    child.kill()
    throw error
  }
}

function retire(app) {
  if (!app) return
  app.retired = true
  if (!app.pending) app.child.kill()
  else setTimeout(() => { if (app.child.exitCode === null && !app.child.signalCode) app.child.kill() }, 5000).unref()
}

const client = `
const events = new EventSource("/_shimu/dev/events")
events.onmessage = event => {
  const { mode, message } = JSON.parse(event.data)
  if (mode === "css") {
    for (const link of document.querySelectorAll("link[rel=stylesheet]")) {
      const url = new URL(link.href)
      if (url.origin === location.origin) {
        url.searchParams.set("_shimu", Date.now())
        link.href = url.href
      }
    }
  }
  if (mode === "reload") location.reload()
  if (mode === "error") {
    const box = document.getElementById("shimu-dev-error") || document.createElement("pre")
    box.id = "shimu-dev-error"
    box.setAttribute("role", "alert")
    box.style.cssText = "position:fixed;inset:2rem;z-index:2147483647;padding:2rem;white-space:pre-wrap;background:#291d26;color:#fff;overflow:auto"
    box.textContent = message
    document.body.appendChild(box)
  }
}
`
const script = '<script defer src="/_shimu/dev/client.js"></script>'
const streams = new Set()
let failure = "", current, running = false, dirty = false

function publish(mode, message = "") {
  if (mode !== "css") failure = message
  if (message) console.error(message)
  for (const stream of streams) stream.write("data: " + JSON.stringify({ mode, message }) + "\n\n")
}

async function rebuild() {
  if (running) { dirty = true; return }
  running = true
  try {
    const next = await build()
    if (closing) return retire(next)
    const last = current
    current = next
    next.child.on("close", () => {
      if (!closing && next === current) {
        current = undefined
        publish("error", next.child.diagnostics() || "Server exited")
      }
    })
    retire(last)
    publish("reload")
  } catch (error) {
    if (!closing) publish("error", error.message)
  } finally {
    running = false
    if (dirty && !closing) {
      dirty = false
      rebuild()
    }
  }
}

function proxy(req, res) {
  const app = current
  res.setHeader("cache-control", "no-store")
  if (!/^127\.0\.0\.1(:\d+)?$/.test(req.headers.host ?? "")) { res.writeHead(403).end(); return }
  if (req.url === "/_shimu/dev/client.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(client)
  if (req.url === "/_shimu/dev/events") {
    res.writeHead(200, { "content-type": "text/event-stream" })
    streams.add(res)
    res.on("close", () => streams.delete(res))
    res.write(failure ? "data: " + JSON.stringify({ mode: "error", message: failure }) + "\n\n" : ": connected\n\n")
    return
  }
  if (!app) return res.writeHead(503, { "content-type": "text/html" }).end("<!doctype html><body>" + script)
  app.pending++
  res.on("close", () => { if (--app.pending === 0 && app.retired) app.child.kill() })
  const headers = { ...req.headers, "accept-encoding": "identity", connection: "close" }
  delete headers["if-none-match"]
  delete headers["if-modified-since"]
  const upstream = request({ host: "127.0.0.1", port: app.port, method: req.method, path: req.url, headers }, reply => {
    const html = req.method === "GET" && /^text\/html\b/.test(reply.headers["content-type"]) && !reply.headers["content-encoding"]
    const out = { ...reply.headers, "cache-control": "no-store" }
    if (html) {
      delete out["content-length"]
      delete out.etag
    }
    res.writeHead(reply.statusCode, out)
    reply.on("error", () => res.destroy())
    if (html) {
      reply.pipe(res, { end: false })
      reply.on("end", () => res.end(script))
    } else reply.pipe(res)
  })
  res.on("close", () => upstream.destroy())
  upstream.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end() })
  req.pipe(upstream)
}

async function develop() {
  const port = Number(process.env.PORT || 8080)
  if (args.length || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Expected a local PORT")
  await rebuild()
  if (closing) return
  watcher = watch(".", { recursive: true }, (_, file) => {
    if (!file || /^(?:bin|dist|\.git|\.kuda|node_modules|public\/_shimu)\//.test(file) || file === "pages/routes_gen.kd" || file === "public/client.wasm") return
    if (file.startsWith("public/")) return publish(file.endsWith(".css") ? "css" : "reload")
    if (!/\.(kd|kdm|toml|html|md|css|js|svg)$/.test(file)) return
    clearTimeout(timer)
    timer = setTimeout(rebuild, 100)
  })
  server = createServer(proxy)
  server.listen(port, "127.0.0.1")
  await once(server, "listening")
  console.log("Shimu dev http://127.0.0.1:" + server.address().port)
}

async function bench() {
  const [path = "/healthz", samples = "100", concurrency = "4", limit = "250"] = args
  const count = Number(samples), workers = Number(concurrency), budget = Number(limit)
  if (args.length > 4 || !/^\/(?!\/)/.test(path) || path.includes("\\") || !Number.isInteger(count) || count < 1 || count > 10000 ||
      !Number.isInteger(workers) || workers < 1 || workers > 16 || !Number.isFinite(budget) || budget <= 0) {
    throw new Error("Use shimu bench [path [1..10000 requests [1..16 workers [p95-ms]]]]")
  }
  const app = await build()
  const url = "http://127.0.0.1:" + app.port + path
  let i = 0, errors = 0
  const times = []
  const start = performance.now()
  async function worker() {
    while (!closing && i++ < count) {
      const sent = performance.now()
      try {
        const traceparent = "00-" + randomBytes(16).toString("hex") + "-" + randomBytes(8).toString("hex") + "-01"
        const response = await fetch(url, { headers: { traceparent }, redirect: "manual", signal: AbortSignal.timeout(10000) })
        for await (const _ of response.body || []) {}
        if (!response.ok) errors++
      } catch { errors++ }
      times.push(performance.now() - sent)
    }
  }
  await Promise.all(Array.from({ length: workers }, worker))
  const elapsed = performance.now() - start
  times.sort((a, b) => a - b)
  const p = n => times[Math.ceil(n * times.length) - 1]
  const passed = !errors && times.length === count && p(.95) <= budget
  console.log(JSON.stringify({ count: times.length, errors, rps: times.length * 1000 / elapsed, p50_ms: p(.5), p95_ms: p(.95), p99_ms: p(.99), budget_ms: budget, passed }))
  close(passed ? 0 : 1)
}

try {
  if (command === "bench") await bench()
  else await develop()
} catch (error) {
  console.error(error.message)
  close(1)
}
