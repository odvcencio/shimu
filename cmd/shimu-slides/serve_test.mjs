import test, { after } from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../", import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), "shimu-slides-serve-"))
after(() => rmSync(tmp, { recursive: true, force: true }))

const bin = join(tmp, "shimu-slides")
const env = { PATH: process.env.PATH, HOME: process.env.HOME, SHIMU_PATH: root, TMPDIR: tmp }
if (process.env.KUDA_BIN) env.KUDA_BIN = process.env.KUDA_BIN
execFileSync(env.KUDA_BIN || "kuda", ["build", "-o", bin, "cmd/shimu-slides"], { cwd: root, env })

async function startServer(args, check) {
  const child = spawn(bin, args, { cwd: root, env })
  try {
    const port = await Promise.race([
      new Promise((resolve, reject) => {
        let out = ""
        child.stdout.on("data", chunk => {
          out += chunk.toString()
          const m = /Listening on port (\d+)/.exec(out)
          if (m) resolve(Number(m[1]))
        })
        child.once("error", reject)
      }),
      once(child, "exit").then(([code]) => { throw new Error("shimu-slides exited early with code " + code) }),
    ])
    const base = "http://127.0.0.1:" + port
    await check(base)
  } finally {
    if (child.exitCode == null) {
      const exit = once(child, "exit")
      child.kill()
      await exit
    }
  }
}

test("serve --edit serves deck (notes stripped on audience /), remote, audio WAV, webmcp (16 tools), MCP, and SSE/state sync", async () => {
  await startServer(["serve", "--port", "0", "--edit", "examples/slides/deck.md"], async base => {
    const home = await fetch(base + "/")
    assert.equal(home.status, 200)
    assert.match(home.headers.get("content-type") || "", /text\/html/)
    const html = await home.text()
    assert.match(html, /\/_slides\/browser\/deck\.mjs/)
    assert.doesNotMatch(html, /slides-notes/)
    assert.doesNotMatch(html, /Welcome! Point out that transitions animate/)

    // ?present reveals speaker notes and presenter console
    const present = await fetch(base + "/?present")
    assert.equal(present.status, 200)
    const presentHtml = await present.text()
    assert.match(presentHtml, /shimu-presenter-console/)
    assert.match(presentHtml, /Welcome! Point out that transitions animate/)

    // /remote phone controller
    const remote = await fetch(base + "/remote")
    assert.equal(remote.status, 200)
    assert.match(await remote.text(), /data-shimu-remote="1"/)

    // Audio cue synthesis (RIFF/WAVE header)
    const wavRes = await fetch(base + "/_slides/audio/chime.wav")
    assert.equal(wavRes.status, 200)
    assert.match(wavRes.headers.get("content-type") || "", /audio\/wav/)
    const wav = Buffer.from(await wavRes.arrayBuffer())
    assert.ok(wav.length > 44)
    assert.equal(wav.subarray(0, 4).toString("ascii"), "RIFF")
    assert.equal(wav.subarray(8, 12).toString("ascii"), "WAVE")

    // Unknown audio cue returns 404
    assert.equal((await fetch(base + "/_slides/audio/nope.wav")).status, 404)

    // Strict allowlist blocks path traversal on /_slides/browser/
    assert.equal((await fetch(base + "/_slides/browser/../../kuda.toml")).status, 404)
    assert.equal((await fetch(base + "/_slides/browser/evil.mjs")).status, 404)

    // WebMCP manifest lists all 16 tools
    const manifestRes = await fetch(base + "/.well-known/webmcp")
    assert.equal(manifestRes.status, 200)
    const manifest = await manifestRes.json()
    assert.equal(manifest.mcpEndpoint, "/_slides/mcp")
    assert.equal(manifest.tools.length, 16)

    // HTTP MCP tools/list returns all 16 tools
    const mcpRes = await fetch(base + "/_slides/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
    assert.equal(mcpRes.status, 200)
    const mcpBody = await mcpRes.json()
    assert.equal(mcpBody.result.tools.length, 16)

    // SSE stream + POST /presenter/state live sync
    const ac = new AbortController()
    const sseRes = await fetch(base + "/presenter/events", { signal: ac.signal })
    assert.equal(sseRes.status, 200)
    assert.match(sseRes.headers.get("content-type") || "", /text\/event-stream/)
    const reader = sseRes.body.pipeThrough(new TextDecoderStream()).getReader()
    const initial = await reader.read()
    assert.match(initial.value, /event: slide/)
    assert.match(initial.value, /"slide":0/)

    const stateRes = await fetch(base + "/presenter/state", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cmd: "next" }),
    })
    assert.equal(stateRes.status, 200)
    const st = await stateRes.json()
    assert.equal(st.ok, true)
    assert.equal(st.slide, 1)

    const nextEvt = await reader.read()
    assert.match(nextEvt.value, /"slide":1/)
    ac.abort()

    // Audience role cannot control presenter state
    const forbid = await fetch(base + "/presenter/state", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cmd: "next", role: "audience" }),
    })
    assert.equal(forbid.status, 403)
  })
})

test("serve fails closed on edit endpoints when --edit is omitted", async () => {
  await startServer(["serve", "--port", "0", "--deck", "examples/slides/deck.md"], async base => {
    assert.equal((await fetch(base + "/")).status, 200)
    assert.equal((await fetch(base + "/_slides/source")).status, 403)
    assert.equal((await fetch(base + "/_slides/mcp", { method: "POST", body: "{}" })).status, 403)
    assert.equal((await fetch(base + "/.well-known/webmcp")).status, 403)
  })
})

test("serve --edit --watch supports SHA-256 guarded PUT /_slides/source and live disk reload", async () => {
  const deckFile = join(tmp, "live.md")
  const initial = [
    "---",
    "title: Live Deck",
    "theme: aurora",
    "---",
    "# Slide One",
    "",
    "<notes>Private note</notes>",
    "",
  ].join("\n")
  writeFileSync(deckFile, initial)

  await startServer(["serve", "--port", "0", "--edit", "--watch", "--deck", deckFile], async base => {
    const srcRes = await fetch(base + "/_slides/source")
    assert.equal(srcRes.status, 200)
    const src = await srcRes.json()
    assert.equal(src.file, "live.md")
    assert.equal(src.revision.length, 64)
    assert.equal(src.contextRevision.length, 64)
    assert.equal(src.source, initial)

    // Wrong SHA-256 revision returns 409 Conflict
    const conflict = await fetch(base + "/_slides/source", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: "# Clobbered",
        revision: "0".repeat(64),
        contextRevision: src.contextRevision,
      }),
    })
    assert.equal(conflict.status, 409)

    // Matching SHA-256 succeeds and updates rendered HTML
    const updated = initial.replace("# Slide One", "# Updated Via PUT")
    const okPut = await fetch(base + "/_slides/source", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: updated,
        revision: src.revision,
        contextRevision: src.contextRevision,
      }),
    })
    assert.equal(okPut.status, 200)
    const html1 = await (await fetch(base + "/")).text()
    assert.match(html1, /Updated Via PUT/)
    assert.doesNotMatch(html1, /Private note/)

    // Disk edit picked up by --watch
    writeFileSync(deckFile, updated.replace("Updated Via PUT", "Updated On Disk"))
    const html2 = await (await fetch(base + "/")).text()
    assert.match(html2, /Updated On Disk/)
    assert.equal(readFileSync(deckFile, "utf8").includes("Updated On Disk"), true)
  })
})

test("check, lint, and preview accept both positional and --deck paths", () => {
  const deckPath = "examples/slides/deck.md"
  const c1 = execFileSync(bin, ["check", deckPath], { cwd: root, env, encoding: "utf8" })
  const c2 = execFileSync(bin, ["check", "--deck", deckPath], { cwd: root, env, encoding: "utf8" })
  assert.equal(c1, c2)
  assert.match(c1, /SLIDES_CHECK slides=6/)

  const p1 = execFileSync(bin, ["preview", deckPath], { cwd: root, env, encoding: "utf8" })
  const p2 = execFileSync(bin, ["preview", "--deck", deckPath], { cwd: root, env, encoding: "utf8" })
  assert.equal(p1, p2)
  assert.match(p1, /SLIDES_PREVIEW /)
})
