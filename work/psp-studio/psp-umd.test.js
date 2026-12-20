import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createConsole } from './blender-console.js';
import { createControlPicker } from './control-picking.js';
import { getModel } from './models.js';
import { getFinish } from './finishes.js';
import { disposeSceneResources } from './scene-resources.js';

const asset = id => readFileSync(new URL('./assets/psp-' + id + '.bin', import.meta.url));

function fixture(t, id) {
  const device = new THREE.Group(), model = getModel(id);
  const materials = Object.fromEntries(['rear', 'shell', 'hole', 'trim', 'rim', 'sideFrame', 'recess']
    .map(key => [key, new THREE.MeshPhysicalMaterial()]));
  const controls = new Map();
  let loads = 0;
  const body = createConsole({
    model, device, materials, state: {}, data: asset(id === '3000' ? '3000-v2' : id),
    loadDrive() { loads++; return asset(id === '1000' ? '1000-drive' : 'slim-drive'); },
    addControl(name, part) {
      controls.set(name, part);
      part.traverse(o => { if (o.isMesh) o.userData.control = name; });
    },
  });
  t.after(() => disposeSceneResources(device, Object.values(materials)));
  body.updateFinish(getFinish('black', id));
  device.updateMatrixWorld(true);
  return { body, device, controls, loads: () => loads };
}

function importedDrive(t, id) {
  const { body, device, loads } = fixture(t, id);
  const rear = device.getObjectByName('rear');
  const skin = rear.getObjectByName('umd:2');
  const foil = rear.getObjectByName('umd:10');
  return { rear, drive: body.umd, skin, foil, loads };
}

test('the V2 lid clears the fixed hinge lugs and gasket throughout its 58° arc', t => {
  const { rear, drive, skin } = importedDrive(t, '3000');
  const vertices = skin.geometry.getAttribute('position'), point = new THREE.Vector3();
  for (let angle = 0; angle <= 58; angle += .5) {
    drive.pivot.rotation.x = THREE.MathUtils.degToRad(angle);
    rear.updateMatrixWorld(true);
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i).applyMatrix4(skin.matrixWorld);
      // Device-space limits of the fixed lower hinge and the rear gasket.
      if (point.y <= -3.3883) assert.ok(point.z < -.51265, `hinge overlap at ${angle}°`);
      if (point.y >= 0) assert.ok(point.z < -.322, `gasket overlap at ${angle}°`);
    }
  }
});

for (const id of ['1000', '2000', '3000']) {
  test(id + ' lid, liner and fixed optical pickup are aligned and picked independently', t => {
    const { rear, drive, skin, foil, loads } = importedDrive(t, id);
    assert.equal(skin.material, drive.doorMaterial);
    assert.equal(foil.material, drive.inlayMaterial);
    assert.equal(foil.userData.control, 'umd');
    const lining = rear.getObjectByName('umd-door-lining');
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1, -12), new THREE.Vector3(0, 0, 1));
    const pick = createControlPicker(rear, ray);
    const closed = skin.matrixWorld.clone(), fixed = drive.bay.matrixWorld.clone();
    assert.ok(Math.abs(closed.elements[14]) < 1e-6);
    assert.equal(pick(), 'umd');
    assert.equal(drive.bay.visible, false);
    assert.equal(lining.visible, false);
    assert.equal(loads(), 0);

    drive.setOpen(true);
    assert.equal(loads(), 1);
    assert.equal(drive.bay.visible, true);
    assert.equal(lining.visible, true);
    const pickup = drive.bay.getObjectByName('driveBay:37');
    const liner = lining.getObjectByName('driveLiner:6');
    assert.ok(pickup && liner);
    assert.equal(liner.userData.control, 'umd');
    drive.update(.02);
    assert.equal(drive.isAnimating, true);
    drive.update(.02, true);
    rear.updateMatrixWorld(true);
    assert.equal(drive.isAnimating, false);
    assert.ok(drive.bay.matrixWorld.equals(fixed));
    assert.ok(pickup.matrixWorld.equals(closed));
    assert.ok(foil.matrixWorld.equals(skin.matrixWorld));
    assert.ok(liner.matrixWorld.equals(skin.matrixWorld));
    assert.ok(skin.matrixWorld.elements[14] < -3);
    assert.equal(pick(), null, 'clicks on the drive must not close the cover');
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(skin.matrixWorld);
    ray.set(skin.localToWorld(new THREE.Vector3(0, 0, -3)), normal);
    assert.equal(pick(), 'umd');

    drive.setOpen(false);
    drive.update(.02);
    assert.equal(drive.bay.visible, true);
    for (let i = 0; i < 90; i++) drive.update(1 / 60);
    rear.updateMatrixWorld(true);
    assert.equal(drive.bay.visible, false);
    assert.ok(skin.matrixWorld.equals(closed));
    drive.setOpen(true, true);
    assert.ok(drive.bay.visible && lining.visible);
    drive.setOpen(false, true);
    assert.ok(!drive.bay.visible && !lining.visible);
    assert.equal(loads(), 1, 'second opening reuses existing buffers');
  });
}

test('Go closes over the face keys while leaving PS and the edge switches live', t => {
  const { body, device, controls, loads } = fixture(t, 'go');
  const { slide } = body;
  assert.equal(body.umd, undefined);
  const ray = new THREE.Raycaster();
  const pick = createControlPicker(device, ray);
  function press(x, y) {
    device.updateMatrixWorld(true);
    ray.set(new THREE.Vector3(x, y, 12), new THREE.Vector3(0, 0, -1));
    return pick();
  }
  assert.equal(press(3.508, -2.352 - 1.75), 'cross');
  assert.equal(press(-5.398, -1.433 + 1.75), 'ps');
  slide.setOpen(false, true);
  assert.equal(press(3.508, -2.352), null);
  assert.equal(press(-5.398, -1.433), 'ps');
  const visible = new Set();
  device.traverseVisible(o => { if (o.userData.control) visible.add(o.userData.control); });
  for (const name of ['up','left','down','right','analog','start','select','triangle','square','cross','circle']) {
    assert.ok(!visible.has(name), name);
  }
  for (const name of ['ps','display','note','volumeUp','volumeDown','wlan','power','l','r']) {
    assert.ok(controls.has(name) && visible.has(name), name);
  }
  slide.setOpen(true, true);
  assert.equal(press(3.508, -2.352 - 1.75), 'cross');
  assert.equal(loads(), 0);
  const sony = device.getObjectByName('slide:27'), psp = device.getObjectByName('slide:40');
  const silver = psp.material.color.getHex(), dark = sony.material.color.getHex();
  body.updateFinish(getFinish('white', 'go'));
  assert.equal(psp.material.color.getHex(), silver);
  assert.notEqual(sony.material.color.getHex(), dark);
});
