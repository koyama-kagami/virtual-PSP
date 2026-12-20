import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { decodeConsole } from './blender-geometry.js';
import { indexPicking } from './blender-picking.js';
import { footprint } from './button-contact.js';

const read = name => decodeConsole(readFileSync(new URL('./assets/psp-' + name + '.bin', import.meta.url)));
const primary = ['body', 'up', 'down', 'left', 'right', 'circle', 'square', 'cross', 'triangle',
  'select', 'start', 'l', 'r', 'analog', 'ps', 'wlan', 'power', 'display', 'note',
  'volumeDown', 'volumeUp', 'lampPower'];

test('3000 trigger and WLAN engravings belong to their moving meshes', () => {
  const batches = read('3000-v2');
  const bounds = (group, material) => batches.find(b =>
    b.group === group && b.material === material).geometry.boundingBox;
  for (const key of ['l', 'r']) {
    const glyph = bounds(key, 11);
    const lens = bounds(key, 32);
    assert.ok(glyph.min.y > lens.max.y && glyph.max.y - lens.max.y < .004);
    assert.ok(glyph.min.x > lens.min.x && glyph.max.x < lens.max.x);
    assert.ok(glyph.min.z < 0 && glyph.max.z > 0);
  }
  const mark = bounds('wlan', 12);
  const thumb = bounds('wlan', 8);
  const grips = bounds('wlan', 9);
  assert.ok(mark.min.x > thumb.min.x && mark.max.x < thumb.max.x);
  assert.ok(grips.max.z < mark.min.z && mark.max.z < thumb.max.z);
  assert.ok(mark.max.y > thumb.max.y);
});

for (const name of ['1000', '2000', '3000-v2', 'go', '1000-drive', 'slim-drive']) {
  test(name + ' has valid packed meshes and independently addressable parts', () => {
    const meshes = read(name);
    const groups = new Set(meshes.map(m => m.group));
    const parts = new Set();
    if (name.endsWith('drive')) {
      assert.deepEqual(groups, new Set(['driveBay', 'driveLiner']));
    } else {
      for (const part of primary) assert.ok(groups.has(part), part);
      assert.equal(groups.has('slide'), name === 'go');
      assert.equal(groups.has('umd'), name !== 'go');
      assert.equal(groups.has('batteryRelease'), name !== 'go');
      assert.equal(groups.has('umdOpen'), name === '1000');
    }
    for (const { group, material, geometry } of meshes) {
      const key = group + ':' + material;
      assert.notEqual(material, 26, 'no baked LCD image');
      assert.ok(!parts.has(key), 'duplicate batch: ' + key);
      parts.add(key);
      const { position: p, normal: n } = geometry.attributes;
      const index = geometry.index.array;
      assert.equal(n.count, p.count);
      assert.equal(n.normalized, true);
      assert.ok(n.array instanceof Int16Array);
      assert.equal(index.length % 3, 0);
      const v = new Vector3(), normal = new Vector3();
      for (let i = 0; i < p.count; i++) {
        if (!geometry.boundingBox.containsPoint(v.fromBufferAttribute(p, i))) assert.fail('position ' + key);
        if (!(Math.abs(normal.fromBufferAttribute(n, i).length() - 1) < .0001)) assert.fail('normal ' + key);
      }
      const u = new Vector3(), w = new Vector3();
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i], b = index[i + 1], c = index[i + 2];
        if (Math.max(a, b, c) >= p.count) assert.fail('index ' + key);
        v.fromBufferAttribute(p, a);
        u.fromBufferAttribute(p, b).sub(v);
        w.fromBufferAttribute(p, c).sub(v);
        if (u.cross(w).lengthSq() === 0) assert.fail('collapsed triangle ' + key);
      }
    }
  });
}

test('picking acceleration preserves the nearest hit, coordinates and draw range', () => {
  const surface = read('3000-v2').find(m => m.group === 'body' && m.material === 1);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const reference = new Mesh(surface.geometry, material);
  reference.rotation.set(.21, .33, -.13);
  reference.position.set(1, 2, -1);
  reference.updateMatrixWorld();
  const accelerated = reference.clone();
  accelerated.updateMatrixWorld();
  indexPicking(accelerated);
  const ray = new Raycaster();
  const geometry = surface.geometry;
  const hits = mesh => ray.intersectObject(mesh, false).map(h => [h.faceIndex, h.distance]);
  for (const [start, count] of [[0, Infinity], [96, 12000]]) {
    geometry.setDrawRange(start, count);
    for (let i = -8; i <= 10; i++) {
      ray.set(new Vector3(i, 2.3, 12), new Vector3(0, -.016, -1).normalize());
      assert.deepEqual(hits(accelerated), hits(reference));
      assert.deepEqual(geometry.drawRange, { start, count });
    }
  }
});

test('button projection drops duplicate corners and concave interior points', () => {
  const box = new BoxGeometry(4, 2, 1, 10, 10, 2);
  assert.deepEqual(footprint(box), [[-2,-1], [2,-1], [2,1], [-2,1]]);
});
