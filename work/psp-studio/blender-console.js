import * as THREE from 'three';
import { decodeConsole } from './blender-geometry.js';
import { indexPicking } from './blender-picking.js';
import { createUmdMechanism } from './psp-umd.js';
import { createGoSlide } from './psp-slide.js';

const faceKeys = ['triangle', 'circle', 'cross', 'square'];
const utilityKeys = ['ps', 'volumeDown', 'volumeUp', 'display', 'note', 'select', 'start'];
const coveredKeys = new Set(['up', 'down', 'left', 'right', ...faceKeys, 'select', 'start', 'analog']);

// The opaque carrier, buried print and polished lens are separate Blender
// meshes. Light the lens in the normal transparent pass, avoiding a second
// render of the entire scene for screen-space transmission.
function materialsForConsole(materials, model) {
  const plastic = (color, roughness, metalness = .03) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const gloss = (color, roughness, opacity) => new THREE.MeshPhysicalMaterial({
    color, metalness: .05, roughness, clearcoat: .65, clearcoatRoughness: .08,
    transparent: true, opacity, depthWrite: false,
  });
  const ink = () => new THREE.MeshBasicMaterial({ toneMapped: false, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const foil = ink(), legend = ink(), utilityInk = ink(), keyInk = ink(), backInk = ink();
  const etch = ink(), powerPrint = ink();
  const cap = plastic(0x111315, .24), insert = plastic(0x0a0c10, .31);
  const utility = plastic(0x111315, .18), bowl = plastic(0x101115, .24, .11);
  const nub = plastic(0x23262b, .47), grip = plastic(0x414141, .44, .10);
  const lens = gloss(0x101215, .095, .17);
  const indicatorLens = gloss(0x252d30, .12, .12);
  const shoulder = gloss(0x9aabb8, .12, .35), diffuser = plastic(0xc3c9ce, .31, .13);
  const power = plastic(0x102017, .24), hold = plastic(0x211e15, .26);
  const deck = plastic(0x191b20, .37), feet = plastic(0x111315, .49, 0);
  const opticalHead = plastic(0x4683af, .12, .40), ribbon = plastic(0xb26a1d, .39, .32);
  power.toneMapped = false;
  const fixed = {
    1: materials.shell, 2: materials.rear, 3: cap, 4: bowl, 5: materials.rim,
    6: plastic(0x171920, .40), 7: materials.hole, 8: materials.sideFrame,
    9: materials.trim, 10: plastic(0xd0d4da, .255, .79), 11: plastic(0x515661, .27, .74),
    12: plastic(0x737e8a, .33, .24), 14: legend, 19: plastic(0x343839, .18, .42),
    20: power, 21: plastic(0xffbe03, .26, .12), 22: plastic(0xe5b960, .23, .77),
    23: plastic(0x05070b, .17), 24: plastic(0xe6e6dc, .39, 0), 25: plastic(0x222222, .47, 0),
    27: foil, 28: lens, 29: insert, 30: keyInk, 31: grip, 32: shoulder, 33: diffuser,
    34: powerPrint, 35: etch, 36: plastic(0x1d151c, .16, .13),
    37: deck, 38: feet, 39: plastic(0xb5b6b9, .19, .83),
  };
  if (model.id === 'go') {
    fixed[10] = new THREE.MeshPhysicalMaterial({ color: 0xccced0, roughness: .29, metalness: .76 });
    // The PSP transfer is silver over black glass on both Go finishes.
    fixed[40] = ink();
    fixed[40].color.set(0xc6cbce);
  }
  function materialFor(group, id, drive) {
    if (group === 'driveBay' || group === 'driveLiner') {
      if (id === 37) return opticalHead;
      if (id === 38) return ribbon;
      if (id === 1 || id === 2) return fixed[6];
    }
    if (model.id === 'go' && group === 'body' && id === 27) return backInk;
    if (group === 'umd') {
      if (id === 2) return drive.doorMaterial;
      if (id === 10) return drive.inlayMaterial;
      if (id === 14 || id === 27) return backInk;
    }
    if ((group === 'body' || group === 'slide') && id === 28) return indicatorLens;
    if (group === 'lampHold') return hold;
    if (group === 'analog' && id === 6) return nub;
    if (utilityKeys.includes(group)) {
      if (id === 3 || id === 29) return utility;
      if (id === 14 || id === 27 || id === 30) return utilityInk;
    }
    if (!fixed[id]) throw new Error('Missing Blender material ' + id);
    return fixed[id];
  }
  function updateFinish(finish) {
    if (model.id === 'go') {
      fixed[10].color.set(finish.id === 'white' ? 0xc1c3c3 : 0xe2e3e4);
      materials.sideFrame.color.set(0xc1c4c5);
    }
    deck.color.set(finish.id === 'white' ? 0xdddeda : 0x191b20);
    feet.color.set(finish.id === 'white' ? 0xbcbebc : 0x111315);
    foil.color.set(finish.ink);
    legend.color.set(finish.ink);
    keyInk.color.set(finish.buttonInk);
    utilityInk.color.set(finish.utilityInk);
    backInk.color.set(finish.rearInk);
    etch.color.set(finish.rearInk).lerp(materials.rear.color, model.id === '1000' ? .3 : .08);
    powerPrint.color.set(finish.id === 'black' ? 0x61cbbb : 0x178981);
    cap.color.set(finish.button);
    insert.color.set(finish.button).lerp(keyInk.color, .007);
    lens.color.set(finish.button);
    bowl.color.set(finish.shell).lerp(materials.recess.color, .08);
    utility.color.set(finish.utility);
    nub.color.set(finish.analog);
    grip.color.set(finish.analog).lerp(new THREE.Color(finish.analogHighlight), .09);
    shoulder.color.set(finish.shoulderTransmission ? '#768695' : finish.shoulder);
    shoulder.opacity = finish.shoulderTransmission ? .34 : .96;
    diffuser.color.set(finish.shoulderTransmission ? '#a9b1b9' : finish.shoulder);
  }
  const powerIndicators = {
    setHold(on) { hold.color.set(on ? 0xd6a024 : 0x211e15); },
    setOn(on) {
      power.color.set(on ? 0x205b18 : 0x102017);
      power.emissive.set(on ? 0x32ed1f : 0);
      power.emissiveIntensity = on ? 1.15 : 0;
    },
  };
  return { materialFor, updateFinish, powerIndicators };
}

// Positions and travels in studio centimetres. The first coordinate is the
// as-modelled centre of the thumb. The second is its neutral position.
function railAt(model, y) {
  if (model.id === 'go') {
    const x = Math.sqrt(4.96 ** 2 - y * y);
    return { x: 1.44 + x, angle: Math.atan(-y / x) };
  }
  const root = Math.sqrt(29.8 ** 2 - 4 * 1.21 * Math.abs(y) * 10);
  const t = (29.8 - root) / (2 * 1.21);
  return { x: model.width / 2 - .945 * t * t, angle: Math.atan(-18.9 * Math.sign(y) * t / root) };
}

function group(name, parent, position = [0, 0, 0]) {
  const object = new THREE.Group();
  object.name = name;
  object.position.set(...position);
  parent.add(object);
  return object;
}

function mountSwitches({ model, chassis, groups, state, addControl }) {
  const go = model.id === 'go', fat = model.id === '1000';
  const zoneMaterial = new THREE.MeshBasicMaterial({ visible: false });
  function zone(name, parent, w, h, x, y, z) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), zoneMaterial);
    plane.position.set(x, y, z);
    plane.userData.control = name;
    parent.add(plane);
  }
  function rail(name, position, rx, ry, rz, initial, travel) {
    const mount = group(name + '-rail', chassis, position);
    mount.rotation.set(rx, ry, rz);
    const knob = group(name + '-thumb', mount);
    knob.attach(groups.get(name));
    const axis = name === 'power' ? 'y' : 'x';
    knob.position[axis] = initial;
    // The input layer uses the same logical drag range for every generation.
    addControl(name, knob, axis, 0, travel / (axis === 'x' ? .23 : .265));
    return { mount, knob };
  }

  const [sourceY, neutralY, z, travel] = go ? [-1.345, -1.345, -.164, .17]
    : fat ? [-1.785, -1.785, .115, .21] : [-1.7117, -1.515, .042, .212];
  const original = railAt(model, sourceY);
  const power = rail('power', [original.x, sourceY, z], 0, Math.PI / 2, 0,
    state.hold ? -travel : 0, travel);
  power.mount.position.y = neutralY;
  zone('power', power.mount, go ? .40 : .52, go ? 1.07 : 1.46, 0, 0, .067);
  if (!go) zone('power', chassis, .98, 1.24, 7.63, -1.32, .94);
  function alignPower() {
    const point = railAt(model, neutralY + power.knob.position.y);
    power.knob.position.z = point.x - original.x;
    power.knob.rotation.x = point.angle - original.angle;
  }

  let wlan, alignWireless;
  if (go || fat) {
    // On the original PSP and the Go the wireless switch runs vertically
    // along the left edge. Local +X follows the groove upwards.
    const [source, neutral, depth, stroke] = go ? [-1.51, -1.345, -.164, .165] : [-2.015, -1.905, .125, .11];
    const edge = railAt(model, source);
    wlan = rail('wlan', [-edge.x, source, depth], 0, -Math.PI / 2, Math.PI / 2,
      state.wlan ? stroke : -stroke, stroke);
    wlan.mount.position.y = neutral;
    zone('wlan', wlan.mount, 1.08, .42, 0, 0, .05);
    alignWireless = () => {
      const point = railAt(model, neutral + wlan.knob.position.x);
      wlan.knob.position.z = point.x - edge.x;
      wlan.knob.rotation.y = edge.angle - point.angle;
    };
  } else {
    wlan = rail('wlan', [-3.9221, 3.57, 0], -Math.PI / 2, 0, 0, state.wlan ? .1781 : -.1781, .1781);
    wlan.mount.position.x = -3.744;
    zone('wlan', wlan.mount, 1.36, .52, 0, 0, .055);
  }
  let powerY, wirelessX;
  function alignSwitches() {
    if (powerY !== power.knob.position.y) {
      powerY = power.knob.position.y;
      alignPower();
    }
    if (wirelessX !== wlan.knob.position.x) {
      wirelessX = wlan.knob.position.x;
      alignWireless?.();
    }
  }
  alignSwitches();
  return { powerGroup: power.mount, wlanGroup: wlan.mount, alignSwitches };
}

// Brushed ring: the machining direction follows the circumference, not a
// single fixed screen-space direction. Only the small annulus needs tangents.
function brushInlay(geometry, material, pairOffset = 0) {
  const position = geometry.attributes.position;
  const tangent = new Float32Array(4 * position.count);
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) - center.x - Math.sign(position.getX(i)) * pairOffset;
    const y = position.getY(i) - center.y;
    const r = Math.hypot(x, y) || 1;
    tangent[4 * i] = -y / r;
    tangent[4 * i + 1] = x / r;
    tangent[4 * i + 3] = 1;
  }
  geometry.setAttribute('tangent', new THREE.BufferAttribute(tangent, 4));
  material.anisotropy = .64;
}

export function createConsole({ model, data, device, materials, addControl, loadDrive, state }) {
  const go = model.id === 'go';
  const { materialFor, updateFinish, powerIndicators } = materialsForConsole(materials, model);
  const batches = decodeConsole(data);
  const groups = new Map();
  const chassis = go ? group('deck', device) : device;
  const screen = go ? group('display-panel', device) : device;
  const keybed = go ? group('covered-keys', chassis) : device;
  function mount(batch, parent, drive) {
    const { group: name, material, geometry } = batch;
    if (!groups.has(name)) groups.set(name, group(name, parent));
    const mesh = new THREE.Mesh(geometry, materialFor(name, material, drive));
    mesh.name = name + ':' + material;
    if (name === 'umd' && material === 10) brushInlay(geometry, mesh.material);
    if (go && name === 'body' && material === 10) brushInlay(geometry, mesh.material, 3.508);
    indexPicking(mesh);
    groups.get(name).add(mesh);
  }
  for (const batch of batches) {
    if (batch.group === 'umd') continue;
    const parent = ['slide', 'ps'].includes(batch.group) ? screen : coveredKeys.has(batch.group) ? keybed : chassis;
    mount(batch, parent);
  }
  for (const key of ['up', 'down', 'left', 'right', ...faceKeys]) {
    addControl(key, groups.get(key), 'z', go ? .032 : .07);
  }
  for (const key of utilityKeys) {
    const onTop = go && ['display', 'note', 'volumeUp', 'volumeDown'].includes(key);
    addControl(key, groups.get(key), onTop ? 'y' : 'z', onTop ? .028 : .025);
  }
  for (const key of ['l', 'r']) {
    addControl(key, groups.get(key), 'y', go ? .05 : .055);
  }
  if (model.id === '1000') {
    addControl('umdOpen', groups.get('umdOpen'), 'x', -.215);
    addControl('batteryRelease', groups.get('batteryRelease'), 'z', -.034);
  } else if (!go) addControl('batteryRelease', groups.get('batteryRelease'), 'x', .015);

  const analogHome = new THREE.Vector3(...model.analog);
  const analogGroup = group('nub', keybed, model.analog);
  analogGroup.attach(groups.get('analog'));
  analogGroup.traverse(o => { if (o.isMesh) o.userData.control = 'analog'; });
  const switches = mountSwitches({ model, chassis, groups, state, addControl });
  let umd, slide;
  if (go) {
    slide = createGoSlide(chassis, screen, model.slideTravel, keybed);
  } else {
    const rear = group('rear', chassis, [0, 0, model.rearZ]);
    rear.rotation.y = Math.PI;
    // Each closed mesh is authored in device coordinates. Undo the rear
    // transform exactly once for both the moving lid and the fixed drive.
    function placeAtRear(name) {
      const object = groups.get(name);
      object.rotation.y = Math.PI;
      object.position.z = model.rearZ;
      object.traverse(child => { child.updateMatrix(); child.matrixAutoUpdate = false; });
    }
    umd = createUmdMechanism({
      rear, materials,
      buildCover(drive) {
        for (const batch of batches) if (batch.group === 'umd') mount(batch, drive.door, drive);
        placeAtRear('umd');
      },
      buildInterior({ bay, lining }) {
        for (const batch of decodeConsole(loadDrive())) {
          mount(batch, batch.group === 'driveBay' ? bay : lining);
        }
        placeAtRear('driveBay');
        placeAtRear('driveLiner');
      },
    });
  }
  return { analogGroup, analogHome, powerIndicators, umd, slide, chassis, screen, ...switches, updateFinish };
}
