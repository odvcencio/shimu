import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGltfBridge } from './gltf_bridge.mjs';

function makeGLB() {
  const json = Buffer.from(JSON.stringify({
    asset: { version: "2.0" },
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }, { attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, type: "VEC3", count: 3 },
      { bufferView: 1, componentType: 5121, type: "SCALAR", count: 3 }],
    bufferViews: [{ buffer: 0, byteLength: 48, byteStride: 16 }, { buffer: 0, byteOffset: 48, byteLength: 3 }],
    buffers: [{ byteLength: 52 }]
  }));
  const aligned = (json.length + 3) & ~3;
  const bin = 28 + aligned;
  const bytes = Buffer.alloc(bin + 52);
  [0x46546c67, 2, bytes.length, aligned, 0x4e4f534a].forEach((v, i) => bytes.writeUInt32LE(v, i * 4));
  bytes.fill(32, 20, 20 + aligned);
  json.copy(bytes, 20);
  bytes.writeUInt32LE(52, bin - 8);
  bytes.writeUInt32LE(0x004e4942, bin - 4);
  for (let i = 0; i < 3; i++) {
    bytes.writeFloatLE(1, bin + 16 * i + i * 4);
    bytes[bin + 48 + i] = i;
  }
  return bytes;
}

test('native PrimDesc records reach one renderer entry per GLB, including interleaved positions and byte indices', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'shimu-gltf-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'gltf.wasm');
  execFileSync(process.env.KUDA_BIN || 'kuda', ['build', '--target=wasm32', 'scene3d/gltf', path],
    { cwd: new URL('../../', import.meta.url) });
  const { instance } = await WebAssembly.instantiate(readFileSync(path), {});
  const meshes = [];
  const bridge = createGltfBridge(instance.exports, {
    registerMesh(id, desc) { meshes.push({ id, desc }); },
  }, {
    slotCount: 2,
    maxGlbBytes: 65536,
    fetchFn: async () => ({ ok: true, arrayBuffer: async () => makeGLB().buffer }),
  });
  t.after(() => bridge.dispose());
  await Promise.all([bridge.load(0, 42, 'one.glb'), bridge.load(1, 43, 'two.glb')]);
  assert.deepEqual(meshes.map(m => m.id), [42, 43]);
  for (const { desc } of meshes) {
    assert.equal(desc.submeshes.length, 2);
    const [first, second] = desc.submeshes;
    assert.equal(first.vertexCount, 3);
    assert.equal(first.indexCount, 3);
    assert.equal(first.material.roughness, Math.fround(0.8));
    assert.deepEqual(first.positions, Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1));
    assert.deepEqual(first.indices, Uint16Array.of(0, 1, 2));
    assert.equal(second.indices, null);
  }
});
