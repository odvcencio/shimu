import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, rmSync } from "node:fs"
import { createConnection, createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../", import.meta.url))

test("API workers share one collection and make progress during a blocked read", { timeout: 30000 }, async t => {
  const tmp = mkdtempSync(join(tmpdir(), "shimu-pool-"))
  const env = { HOME: process.env.HOME, PATH: process.env.PATH, SHIMU_PATH: root, TMPDIR: tmp }
  if (process.env.KUDA_BIN) env.KUDA_BIN = process.env.KUDA_BIN
  const cli = join(tmp, "shimu")
  const dir = join(tmp, "pool")
  const children = []
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode !== null || child.signalCode) continue
      const exit = once(child, "exit")
      child.kill()
      await exit
    }
    rmSync(tmp, { recursive: true, force: true })
  })
  execFileSync(env.KUDA_BIN || "kuda", ["build", "-o", cli, "cmd/shimu"], { cwd: root, env })
  execFileSync(cli, ["new", dir, "--template", "api"], { cwd: root, env })
  execFileSync(cli, ["build"], { cwd: dir, env })
  const start = async extra => {
    const child = spawn("./bin/app", ["--addr", "127.0.0.1:0"], { cwd: dir, env: { ...env, ...extra } })
    children.push(child)
    const [line] = await Promise.race([once(child.stdout, "data"), once(child, "exit").then(([code]) => {
      throw new Error("Server exited " + code)
    })])
    const port = Number(/port (\d+)/.exec(line.toString())[1])
    const get = (path, init) => fetch("http://127.0.0.1:" + port + path, { ...init, signal: AbortSignal.timeout(6000) })
    return { port, get }
  }
  const { port, get } = await start({})
  const ids = Array.from({ length: 20 }, (_, i) => i)
  const post = body => get("/api/v1/items", { method: "POST", body })
  const writes = await Promise.all(ids.map(i => post(JSON.stringify({ i }))))
  assert.ok(writes.every(r => r.status === 200))
  // More than a queue of words, followed by another request on the same owner.
  assert.equal((await post("x".repeat(12000))).status, 400)
  const saved = await (await get("/api/v1/items")).json()
  assert.deepEqual(saved.map(item => item.i).sort((a, b) => a - b), ids)
  for (const [raw, status] of [["HELLO\r\n", 400], ["GET / HTTP/1.1\r\nX: " + "a".repeat(16400), 413],
                              ["GET / HTTP/1.1\r\n", 408]]) {
    const client = createConnection(port, "127.0.0.1")
    try {
      client.write(raw)
      const [chunk] = await once(client, "data", { signal: AbortSignal.timeout(6000) })
      assert.equal(Number(chunk.toString().split(" ")[1]), status)
    } finally { client.destroy() }
  }
  // Hold PONG until the other worker replies. No absolute latency threshold.
  const db = createServer(socket => socket.once("data", () => db.emit("ping", socket)))
  t.after(() => db.close())
  db.listen(0, "127.0.0.1")
  await once(db, "listening")
  const health = await start({ DELTADB_RESP_ADDR: "127.0.0.1:" + db.address().port })
  const ping = once(db, "ping", { signal: AbortSignal.timeout(4000) })
  const ready = health.get("/readyz")
  const [peer] = await ping
  try {
    const response = await health.get("/healthz")
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
  } finally { peer.end("+PONG\r\n") }
  assert.equal((await ready).status, 200)
})
