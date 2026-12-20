import * as THREE from 'three';

// All face keys move perpendicular to the shell. Project their actual
// footprints once so hollow collars and shallow wells receive contact shade
// without a shadow camera or any extra draw calls. The sliding stick is
// deliberately excluded, as are the Go's moving upper panel and side keys.
const padKeys = ['up', 'down', 'left', 'right', 'triangle', 'circle', 'cross', 'square'];

export function footprint(geometry) {
  const p = geometry.attributes.position;
  // Monotone chain over the projected edge of a convex key.
  const points = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i)]);
  points.sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  function half(path) {
    const row = [];
    for (const [x, y] of path) {
      while (row.length > 1) {
        const [ax, ay] = row[row.length - 2], [bx, by] = row[row.length - 1];
        if ((bx - ax) * (y - ay) > (by - ay) * (x - ax)) break;
        row.pop();
      }
      row.push([x, y]);
    }
    row.pop();
    return row;
  }
  return half(points).concat(half(points.reverse()));
}

export function addButtonContact(device, model) {
  const go = model.id === 'go';
  const keys = [...padKeys, 'select', 'start'];
  if (!go) keys.push('ps', 'volumeDown', 'volumeUp', 'note', 'display');
  const w = 1024, h = 512, scale = w / (model.width + .5);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = '#121212';
  ctx.shadowColor = '#000';
  for (const name of keys) {
    const key = device.getObjectByName(name);
    const cap = key.children.find(m => m.name.endsWith(':29')) || key.children.find(m => m.name.endsWith(':3'));
    if (!cap) continue;
    const outline = footprint(cap.geometry);
    const rise = Math.max(.05, cap.geometry.boundingBox.max.z - (go ? 0 : .90));
    ctx.shadowBlur = scale * rise * .83;
    ctx.shadowOffsetY = scale * rise * .18;
    ctx.beginPath();
    for (const [x, y] of outline) ctx.lineTo(x * scale, -y * scale);
    ctx.closePath();
    ctx.fill();
  }
  // Only the red channel is read by the AO shader. Retain one byte per
  // texel and let the temporary canvas go after the first upload.
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const shade = new Uint8Array(w * h);
  for (let i = 0; i < shade.length; i++) shade[i] = pixels[4 * i];
  const contact = new THREE.DataTexture(shade, w, h, THREE.RedFormat);
  contact.minFilter = THREE.LinearMipmapLinearFilter;
  contact.magFilter = THREE.LinearFilter;
  contact.generateMipmaps = true;
  contact.needsUpdate = true;
  contact.name = 'Key wells';
  contact.channel = 1;
  // Limit the projection to the face of the shell. Keep the existing grain
  // projection and packed normals untouched, including at UV seams.
  for (const id of go ? [4, 37] : [1, 4]) {
    const mesh = device.getObjectByName('body:' + id);
    if (!mesh) continue;
    const { geometry, material } = mesh;
    const p = geometry.attributes.position;
    const uv = new THREE.Uint16BufferAttribute(p.count * 2, 2, true);
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) > (go ? -.08 : .74)) {
        uv.setXY(i, .5 + p.getX(i) * scale / w, .5 - p.getY(i) * scale / h);
      }
    }
    geometry.setAttribute('uv1', uv);
    material.aoMap = contact;
    material.aoMapIntensity = 1;
  }
}
