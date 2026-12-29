import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../", import.meta.url))
const bulk = text => "$" + Buffer.byteLength(text) + "\r\n" + text + "\r\n"
const frame = (...args) => "*" + args.length + "\r\n" + args.map(bulk).join("")

test("signed JSON actions persist before invalidating the affected dashboard note", async t => {
  const tmp = mkdtempSync(join(tmpdir(), "shimu-actions-"))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const cli = join(tmp, "shimu")
  const dir = join(tmp, "nebula")
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: tmp, SHIMU_PATH: root }
  if (process.env.KUDA_BIN) env.KUDA_BIN = process.env.KUDA_BIN
  const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, env, timeout: 30000 })
  run(env.KUDA_BIN || "kuda", ["build", "-o", cli, "cmd/shimu"], root)
  run(cli, ["new", dir, "--template", "dashboard", "--name", "nebula"], root)
  run(cli, ["build"], dir)

  // One RESP command per connection. Match complete frames, including the
  // byte lengths of escaped, multiline UTF-8 observations.
  const key = "nebula:note:orion"
  const next = "Blue\nétoile"
  const exchanges = [
    [frame("GET", key), bulk("Original")],
    [frame("SET", key, "Unsaved"), "-ERR unavailable\r\n"],
    [frame("SET", key, next), "+OK\r\n"],
    [frame("GET", key), bulk(next)],
  ]
  const seen = []
  const db = createServer(socket => {
    let input = ""
    socket.setEncoding("utf8")
    socket.on("data", chunk => {
      input += chunk
      const [expected, reply] = exchanges[seen.length] ?? []
      if (input !== expected && expected?.startsWith(input)) return
      seen.push(input)
      socket.end(input === expected ? reply : "-ERR unexpected request\r\n")
    })
  })
  db.listen(0, "127.0.0.1")
  await once(db, "listening")
  t.after(() => db.close())
  env.DELTADB_RESP_ADDR = "127.0.0.1:" + db.address().port
  const server = spawn("./bin/app", ["--addr", "127.0.0.1:0"], { cwd: dir, env })
  t.after(async () => {
    if (server.exitCode == null && server.signalCode == null) {
      const exit = once(server, "exit")
      server.kill()
      await exit
    }
  })
  const port = await Promise.race([
    once(server.stdout, "data").then(([line]) => /port (\d+)/.exec(line.toString())[1]),
    once(server, "exit").then(([code]) => { throw new Error("Server exited " + code) }),
  ])
  const base = "http://127.0.0.1:" + port
  const read = () => fetch(base + "/objects/orion")
  const detail = await read()
  assert.equal(detail.status, 200)
  const html = await detail.text()
  assert.match(html, /Original/)
  const cookie = detail.headers.get("set-cookie").split(";")[0]
  const token = /name="_kd_csrf" value="([^"]+)"/.exec(html)[1]
  const post = (note, csrf = token) => fetch(base + "/__actions/log", {
    method: "POST", redirect: "manual",
    headers: { cookie, "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ slug: "orion", note }),
  })
  assert.equal((await post(next, "bad")).status, 403)
  const invalid = await post(42)
  assert.equal(invalid.status, 422)
  assert.equal((await invalid.json()).errors[0].field, "note")
  assert.equal(seen.length, 1)
  const failed = await post("Unsaved")
  assert.equal(failed.status, 503)
  assert.equal((await failed.json()).ok, false)
  assert.match(await (await read()).text(), /Original/)
  assert.equal(seen.length, 2)
  const saved = await post(next)
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), { ok: true, errors: [] })
  assert.equal(seen.length, 3)
  assert.ok((await (await read()).text()).includes(next))
  assert.ok((await (await read()).text()).includes(next))
  assert.deepEqual(seen, exchanges.map(([request]) => request))
})
