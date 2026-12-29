import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

const site = new URL("./", import.meta.url)
const chapters = ["getting-started", "routing-ssr", "kdm-components", "kdb-wire",
  "auth-oauth", "deltadb-cms", "traps-security", "scene3d-webgpu", "cli-templates"]

test("the native site serves all chapters and fresh browser modules from dist", async t => {
  execFileSync(process.env.KUDA_BIN || "kuda", ["run", "scripts/deploy.kd", "--", "--build-only"], { cwd: site })
  const port = createServer().listen(0, "127.0.0.1")
  await once(port, "listening")
  const addr = "127.0.0.1:" + port.address().port
  await new Promise(resolve => port.close(resolve))
  const server = spawn("./shimu-site", [addr], { cwd: new URL("dist/", site), stdio: "inherit" })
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
  const studio = await (await get("/kdb")).text()
  assert.equal(studio.match(/data-shimu-island="\/client.wasm"/g)?.length, 2)
  assert.match(studio, /@scope/)
  assert.match(studio, /\/_shimu\/runtime\/boot.js/)
  assert.match(await (await get("/scene3d")).text(), /galaxy-host.js/)
  for (const path of ["runtime/boot.js", "runtime/island.js", "runtime/islands.js", "kdb/kdb.js"]) {
    const res = await get("/_shimu/" + path)
    assert.match(res.headers.get("content-type"), /javascript/)
    await res.arrayBuffer()
  }
  for (const file of ["client", "kdb_demo", "galaxy"]) {
    const res = await get("/" + file + ".wasm")
    assert.match(res.headers.get("content-type"), /application\/wasm/)
    const mod = await WebAssembly.compile(await res.arrayBuffer())
    assert.deepEqual(WebAssembly.Module.imports(mod), [])
  }
})
