import { Box3, Matrix4, Mesh, Ray, Vector3 } from 'three';

// A material can span both ends of the console. Its bounding box alone would
// send a hover over the middle of the LCD through thousands of screw, port
// and grille triangles. Blender stores nearby faces contiguously, so reject
// small runs by their local bounds before Three tests the exact triangles.
const stride = 96 * 3;
const ray = new Ray(), inverse = new Matrix4(), point = new Vector3();

export function indexPicking(mesh) {
  const { geometry } = mesh;
  const index = geometry.index.array, position = geometry.attributes.position.array;
  if (index.length <= stride * 3) return;
  const boxes = [];
  for (let start = 0; start < index.length; start += stride) {
    const box = new Box3();
    const end = Math.min(start + stride, index.length);
    for (let i = start; i < end; i++) box.expandByPoint(point.fromArray(position, 3 * index[i]));
    boxes.push(box.expandByScalar(.00001));
  }
  mesh.raycast = function (raycaster, hits) {
    ray.copy(raycaster.ray).applyMatrix4(inverse.copy(this.matrixWorld).invert());
    if (!ray.intersectsBox(geometry.boundingBox)) return;
    const { start, count } = geometry.drawRange;
    let first = -1;
    try {
      for (let i = 0; i <= boxes.length; i++) {
        if (i < boxes.length && ray.intersectsBox(boxes[i])) {
          if (first < 0) first = i * stride;
        } else if (first >= 0) {
          const from = Math.max(start, first), to = Math.min(start + count, i * stride);
          if (from < to) {
            geometry.setDrawRange(from, to - from);
            Mesh.prototype.raycast.call(this, raycaster, hits);
          }
          first = -1;
        }
      }
    } finally {
      geometry.setDrawRange(start, count);
    }
  };
}
