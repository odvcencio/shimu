import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:net"
import { setTimeout as delay } from "node:timers/promises"
import { execFileSync, spawn } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const site = fileURLToPath(new URL("../../site/", import.meta.url))

function build(t, pkg) {
  const dir = mkdtempSync(join(tmpdir(), "shimu-scene-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, pkg + ".wasm")
  execFileSync(process.env.KUDA_BIN || "kuda", ["build", "--target=wasm32", "scene/" + pkg, file], { cwd: site })
  const module = new WebAssembly.Module(readFileSync(file))
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  return new WebAssembly.Instance(module, {}).exports
}

test("the native KDB demo emits complete frames with the browser ABI", t => {
  const kdb = build(t, "kdb")
  assert.equal(kdb.kdb_hash() >>> 0, 3125508079) // FNV-1a of "status"
  for (const action of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0]) {
    const [offset, size] = kdb.kdb_packet(action)
    assert.equal(size, kdb.kdb_len())
    assert.ok(size > 8 && size <= 4096)
    const frame = Buffer.from(kdb.memory.buffer, offset, size)
    assert.deepEqual(frame, Buffer.from(Array.from({ length: size }, (_, i) => kdb.kdb_byte(i))))
    assert.equal(frame.toString("ascii", 0, 4), "KDB1")
    assert.equal(frame[4], 1)
    const count = frame.readUInt16LE(6)
    assert.equal(count, kdb.kdb_ops())
    let at = frame[5] & 16 ? 12 : 8
    for (let i = 0; i < count; i++) {
      assert.ok(frame[at + 10] >= 1 && frame[at + 10] <= 10)
      at += 12 + frame.readUInt16LE(at + 8) + frame.readUInt32LE(at + 4)
    }
    assert.equal(at, size)
    assert.equal(kdb.kdb_byte(size), 0)
  }
})

test("the native galaxy exports 640 deterministic instance records", t => {
  const galaxy = build(t, "galaxy")
  assert.equal(galaxy.galaxy_init(), 640)
  const snapshot = () => Array.from({ length: 640 * 20 }, (_, i) => galaxy.galaxy_read(i))
  const a = snapshot()
  assert.ok(a.every(Number.isFinite))
  assert.equal(galaxy.galaxy_step(1), 640)
  assert.equal(galaxy.galaxy_count(), 640)
  assert.notDeepEqual(snapshot(), a)
  assert.equal(galaxy.galaxy_step(0), 640)
  assert.deepEqual(snapshot(), a)
  assert.equal(galaxy.galaxy_read(a.length), 0)

  const base = galaxy.memory.grow(1) * 65536
  const points = new Float32Array(galaxy.memory.buffer, base, 640 * 4)
  const colors = new Float32Array(galaxy.memory.buffer, base + points.byteLength, points.length)
  points.fill(-1)
  colors.fill(-1)
  assert.equal(galaxy.galaxy_colors(colors.byteOffset, colors.length - 1), 0)
  assert.equal(galaxy.galaxy_frame(1, base, points.length - 1), 0)
  assert.ok(points.every(v => v === -1) && colors.every(v => v === -1))
  assert.deepEqual(snapshot(), a)
  assert.equal(galaxy.galaxy_colors(colors.byteOffset, colors.length), 640)
  for (const time of [0, 1, 7.5]) {
    galaxy.galaxy_step(time)
    const expected = snapshot()
    assert.equal(galaxy.galaxy_frame(time, base, points.length), 640)
    for (let i = 0; i < 640; i++) {
      for (let j = 0; j < 4; j++) {
        assert.equal(points[i * 4 + j], expected[i * 20 + [12, 13, 14, 0][j]])
        assert.equal(colors[i * 4 + j], a[i * 20 + 16 + j])
      }
    }
  }
})

const chapters = ["getting-started", "routing-ssr", "kdm-components", "kdb-wire",
  "auth-oauth", "deltadb-cms", "traps-security", "scene3d-webgpu", "cli-templates"]

test("the native site serves all chapters and fresh browser modules from dist", async t => {
  execFileSync(process.env.KUDA_BIN || "kuda", ["run", "scripts/deploy.kd", "--", "--build-only"], { cwd: site })
  const port = createServer().listen(0, "127.0.0.1")
  await once(port, "listening")
  const addr = "127.0.0.1:" + port.address().port
  await new Promise(resolve => port.close(resolve))
  const server = spawn("./shimu-site", [addr], { cwd: join(site, "dist"), stdio: "inherit" })
  const exit = once(server, "exit")
  t.after(async () => {
    if (server.exitCode === null) server.kill()
    await exit
  })
  const get = async path => {
    const res = await fetch("http://" + addr + path)
    assert.equal(res.status, 200, path)
    return res
  }
  for (let i = 0; i < 100; i++) {
    try {
      assert.equal(await (await get("/readyz")).text(), "ok\n")
      break
    } catch (err) {
      if (i === 99 || err.cause?.code !== "ECONNREFUSED") throw err
      await delay(20)
    }
  }
  assert.equal(await (await get("/healthz")).text(), "ok\n")
  for (const path of ["/", "/docs", ...chapters.map(s => "/docs/" + s)]) {
    const html = await (await get(path)).text()
    assert.match(html, /<h1[ >]/, path)
    assert.doesNotMatch(html, /<script\b/i, path)
    assert.match(html, /<\/html>/, path)
  }
  assert.equal((await fetch("http://" + addr + "/missing")).status, 404)
  const inspector = await (await get("/kdb")).text()
  assert.match(inspector, /kdb-inspector\.js/)
  assert.match(inspector, /href="\/kdb\/islands"/)
  assert.doesNotMatch(inspector, /boot\.js|client\.wasm/)
  const studio = await (await get("/kdb/islands")).text()
  assert.doesNotMatch(studio, /kdb-inspector\.js/)
  assert.equal(studio.match(/data-shimu-island="\/client.wasm"/g)?.length, 2)
  assert.equal(studio.match(/data-shimu-initial="3"/g)?.length, 2)
  assert.equal(studio.match(/data-shimu-load="visible"/g)?.length, 2)
  assert.equal(studio.match(/<output [^>]*>3<\/output>/g)?.length, 2)
  assert.match(studio, /First counter/)
  assert.match(studio, /Second counter/)
  assert.match(studio, /\/_shimu\/runtime\/boot.js/)
  assert.match(await (await get("/kdb-inspector.js")).text(), /_shimu\/kdb\/kdb.js/)
  const source = path => readFileSync(join(site, "../web", path))
  assert.deepEqual(Buffer.from(await (await get("/engine.js")).arrayBuffer()), source("runtime/engine.js"))
  assert.match(await (await get("/scene3d")).text(), /galaxy-host.js/)
  for (const path of ["runtime/boot.js", "runtime/island.js", "runtime/islands.js", "kdb/kdb.js"]) {
    const res = await get("/_shimu/" + path)
    assert.match(res.headers.get("content-type"), /javascript/)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), source(path))
  }
  for (const file of ["client", "kdb_demo", "galaxy"]) {
    const res = await get("/" + file + ".wasm")
    assert.match(res.headers.get("content-type"), /application\/wasm/)
    const data = await res.arrayBuffer()
    const budget = { client: 4096, kdb_demo: 6144, galaxy: 32768 }
    assert.ok(data.byteLength <= budget[file], file)
    const mod = await WebAssembly.compile(data)
    assert.deepEqual(WebAssembly.Module.imports(mod), [])
  }
})
