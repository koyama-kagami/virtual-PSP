import * as THREE from 'three';

// Construction is photo-calibrated, not factory CAD. The bottom hinge and the
// separate stamped-metal UMD brace are visible in iFixit's 300xc guide, steps
// 18–20: https://www.ifixit.com/Guide/PSP+300xc+UMD+Door+Replacement/4279
const APERTURE = { width: 7.02, height: 6.10, radius: .16 };
// In the local rear frame +Z points out of the case. The V2 lid curves around
// the lower edge, so its axle sits beneath that return, within the silver rim.
const hinge = { y: -3.495, z: -.374, radius: .040, pin: .022 };
const OPEN_ANGLE = THREE.MathUtils.degToRad(58);

function outline(width, height, radius) {
  const s = new THREE.Shape(), x = -width / 2, y = -height / 2;
  s.moveTo(x + radius, y); s.lineTo(x + width - radius, y);
  s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius);
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - radius);
  s.lineTo(x, y + radius); s.quadraticCurveTo(x, y, x + radius, y);
  s.closePath();
  return s;
}

/** Keep all structural shell layers genuinely open behind the UMD door. */
export function withUmdOpening(shape, scaleX = 1, scaleY = 1) {
  if (!(scaleX > 0 && scaleY > 0)) throw new RangeError('UMD shell scale must be positive');
  const result = shape.clone();
  const points = outline(APERTURE.width, APERTURE.height, APERTURE.radius)
    .getPoints(24).map(p => new THREE.Vector2(p.x / scaleX, p.y / scaleY));
  result.holes.push(new THREE.Path(points));
  return result;
}

export function createUmdMechanism({ rear, materials, buildCover, buildInterior }) {
  const doorMaterial = materials.rear.clone();
  const inlayMaterial = new THREE.MeshPhysicalMaterial({
    metalness: .78, roughness: .245, clearcoat: .5, envMapIntensity: .8,
  });
  const bay = new THREE.Group(); bay.name = 'umd-drive-bay'; rear.add(bay);
  const pivot = new THREE.Group();
  pivot.name = 'umd-door-hinge';
  pivot.position.set(0, hinge.y, hinge.z);
  rear.add(pivot);
  const door = new THREE.Group(); door.name = 'umd-door';
  door.position.copy(pivot.position).negate(); pivot.add(door);
  const lining = new THREE.Group(); lining.name = 'umd-door-lining'; door.add(lining);
  buildCover({ door, doorMaterial, inlayMaterial });

  // The curved lower lip pivots about two short barrels. A fixed pair of
  // supports straddles each barrel. Reuse geometry and materials on both sides.
  function copies(parent, geometry, material, positions, angle = 0) {
    const parts = new THREE.InstancedMesh(geometry, material, positions.length);
    const matrix = new THREE.Matrix4().makeRotationZ(angle);
    positions.forEach((p, i) => parts.setMatrixAt(i, matrix.setPosition(...p)));
    parent.add(parts);
  }
  const sides = [-2.96, 2.96];
  const axes = sides.map(x => [x, 0, 0]);
  copies(pivot, new THREE.CylinderGeometry(hinge.radius, hinge.radius, .41, 24), materials.hole, axes, Math.PI / 2);
  copies(pivot, new THREE.CylinderGeometry(hinge.pin, hinge.pin, .47, 16), materials.trim, axes, Math.PI / 2);
  copies(pivot, new THREE.BoxGeometry(.365, .060, .064), materials.rim, sides.map(x => [x, .051, 0]));
  copies(rear, new THREE.BoxGeometry(.09, .064, .084), materials.rim,
    sides.flatMap(x => [-.255, .255].map(offset => [x + offset, hinge.y, hinge.z - .016])));
  const markDoor = object => { if (object.isMesh) object.userData.control = 'umd'; };
  pivot.traverse(markDoor);

  let loaded = false, opened = false;
  // Leave the drive compressed until it can be seen. Only the steel guide
  // and inner lining travel with the lid. Keep the pickup and spindle fixed.
  function syncVisibility() {
    const visible = opened || pivot.rotation.x !== 0;
    if (visible && !loaded) {
      buildInterior({ bay, lining });
      lining.traverse(markDoor);
      loaded = true;
    }
    bay.visible = lining.visible = visible;
  }
  syncVisibility();
  return {
    doorMaterial, inlayMaterial, pivot, bay,
    get isOpen() { return opened; },
    get isAnimating() { return Math.abs((opened ? OPEN_ANGLE : 0) - pivot.rotation.x) >= .0001; },
    setOpen(open, immediate = false) {
      opened = Boolean(open);
      if (immediate) pivot.rotation.x = opened ? OPEN_ANGLE : 0;
      syncVisibility();
    },
    update(dt, reducedMotion = false) {
      const target = opened ? OPEN_ANGLE : 0;
      pivot.rotation.x = reducedMotion ? target : THREE.MathUtils.damp(pivot.rotation.x, target, 13, Math.min(Math.max(dt, 0), .1));
      if (Math.abs(target - pivot.rotation.x) < .0001) pivot.rotation.x = target;
      syncVisibility();
    },
  };
}
