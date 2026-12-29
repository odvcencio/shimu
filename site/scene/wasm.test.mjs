import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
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
    const size = kdb.kdb_emit(action)
    assert.equal(size, kdb.kdb_len())
    assert.ok(size > 8 && size <= 4096)
    const frame = Buffer.from(Array.from({ length: size }, (_, i) => kdb.kdb_byte(i)))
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
})
