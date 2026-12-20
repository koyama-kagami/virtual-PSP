import * as THREE from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';

// console_mesh.py groups equal materials only within the same moving part.
// Each component is delta encoded, low byte plane first. Keep normals packed
// on the GPU, but restore centimetres for the existing picking and paint code.
function unpack(bytes, count, width, Type) {
  const array = new Type(count * width);
  const size = Type.BYTES_PER_ELEMENT;
  for (let axis = 0; axis < width; axis++) {
    const start = axis * size * count;
    let sum = 0;
    for (let i = start, end = start + count, j = axis; i < end; i++, j += width) {
      let delta = bytes[i] | (bytes[i + count] << 8);
      if (size === 4) delta |= bytes[i + 2 * count] << 16 | bytes[i + 3 * count] << 24;
      sum = (sum + delta) | 0;
      array[j] = sum;
    }
  }
  return array;
}

export function decodeConsole(data) {
  const bytes = unzlibSync(data);
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  const start = (length + 7) & ~3;
  if (header.version !== 2 || header.encoding !== 'delta-planes' || !Array.isArray(header.meshes)) {
    throw new Error('Unknown PSP mesh format');
  }
  return header.meshes.map(({ group, material, min, max, count, indices, offset }) => {
    const Index = count > 65535 ? Uint32Array : Uint16Array;
    const base = start + offset;
    if (!count || !indices || indices % 3 || offset < 0 || base + count * 12 + indices * Index.BYTES_PER_ELEMENT > bytes.length) {
      throw new Error('Invalid mesh bounds for ' + group);
    }
    const packed = unpack(bytes.subarray(base), count, 3, Uint16Array);
    const normal = unpack(bytes.subarray(base + count * 6), count, 3, Int16Array);
    const index = unpack(bytes.subarray(base + count * 12), indices, 1, Index);
    const position = new Float32Array(count * 3);
    for (let axis = 0; axis < 3; axis++) {
      const origin = min[axis], step = (max[axis] - origin) / 65535;
      for (let i = axis; i < position.length; i += 3) position[i] = origin + step * packed[i];
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)).expandByScalar(.00001);
    geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    return { group, material, geometry };
  });
}
