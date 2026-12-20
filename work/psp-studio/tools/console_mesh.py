"""Offline Blender mesh packer shared by the four handheld exteriors.

Coordinates are millimetres (+Z front), exported in studio centimetres.
Display pixels, studio lights and cameras are not part of the shell.
"""
from collections import defaultdict
import json
from pathlib import Path
import struct
import zlib

import bpy
import numpy as np


def values(elements, field, dtype):
    result = np.empty(len(elements) * 3, dtype=dtype)
    elements.foreach_get(field, result)
    return result.reshape(-1, 3)


def corners(obj, graph):
    """Evaluate curves, text, booleans and weighted normals in model space."""
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    try:
        mesh.calc_loop_triangles()
        vertex = values(mesh.loop_triangles, "vertices", np.int32)
        loop = values(mesh.loop_triangles, "loops", np.int32)
        matrix = np.array(evaluated.matrix_world, dtype=np.float64)
        linear = matrix[:3, :3]
        if np.linalg.det(linear) < 0:
            vertex, loop = vertex[:, ::-1], loop[:, ::-1]
        xyz = values(mesh.vertices, "co", np.float32) @ linear.T + matrix[:3, 3]
        # Blender uses millimetres, studio uses centimetres. Both are +Z front.
        xyz = xyz[vertex] * 0.1
        normal = values(mesh.corner_normals, "vector", np.float32) @ np.linalg.inv(linear)
        return xyz, normal[loop]
    finally:
        evaluated.to_mesh_clear()


def delta_planes(samples):
    """Unsigned per-channel deltas, then one contiguous plane per byte."""
    # Store normals by their int16 bit pattern so subtraction wraps just like
    # the decoder's addition. Deltas restart at zero for each attribute.
    rows = np.ascontiguousarray(samples).view(f"<u{samples.itemsize}")
    delta = np.empty_like(rows)
    delta[0] = rows[0]
    delta[1:] = rows[1:] - rows[:-1]
    return delta.view("u1").reshape(len(rows), -1).T.copy().tobytes()


def pack(group, material, parts, data):
    xyz, normal = (np.concatenate(arrays) for arrays in zip(*parts))
    low, high = xyz.min(axis=(0, 1)), xyz.max(axis=(0, 1))
    scale = np.where(high == low, 1, high - low) / 65535.0
    quantized = np.rint((xyz - low) / scale).astype("<u2")

    # Discard zero-area triangles both before and after quantization, including
    # collapsed edges left by the booleans or by tiny font outline segments.
    def area(points):
        a, b, c = points.transpose(1, 0, 2)
        return np.cross(b - a, c - a)

    face = area(xyz)
    encoded = area((quantized * scale + low).astype(np.float32).astype(np.float64))
    valid = ((np.linalg.norm(face, axis=1) > 1e-14)
             & (area(quantized.astype(np.int64)) != 0).any(axis=1)
             & (encoded != 0).any(axis=1))
    normal = normal[valid]
    lengths = np.linalg.norm(normal, axis=2, keepdims=True)
    fallback = face[valid] / np.linalg.norm(face[valid], axis=1, keepdims=True)
    normal = np.where(lengths > 0, normal / np.where(lengths > 0, lengths, 1), fallback[:, None])

    # Preserve split normals at sharp edges while sharing identical corners.
    # Restore first-use order for better cache locality and compression.
    pairs = np.empty((len(normal) * 3, 6), dtype="<i2")
    pairs[:, :3] = quantized[valid].reshape(-1, 3).view("<i2")
    pairs[:, 3:] = np.rint(normal.reshape(-1, 3) * 32767)
    _, first, inverse = np.unique(pairs.view("V12"), return_index=True, return_inverse=True)
    order = np.argsort(first)
    vertices = pairs[first[order]]
    indices = np.argsort(order)[inverse.ravel()].astype("<u4" if len(vertices) > 65535 else "<u2")
    # On very thin chamfers, rounding a nearly collinear corner can reverse
    # the triangle. Keep its winding consistent with the baked split normals.
    winding = (encoded[valid] * pairs[:, 3:].reshape(-1, 3, 3).sum(axis=1)).sum(axis=1)
    faces = indices.reshape(-1, 3)
    faces[winding < 0] = faces[winding < 0, ::-1]

    data.extend(bytes(-len(data) % 4))
    entry = dict(group=group, material=material, min=low.tolist(), max=high.tolist(),
                 count=len(vertices), indices=len(indices), offset=len(data))
    data.extend(delta_planes(vertices[:, :3]))
    data.extend(delta_planes(vertices[:, 3:]))
    data.extend(delta_planes(indices.reshape(-1, 1)))
    return entry


def write_asset(target, objects, classify=None):
    """classify(obj) returns (group_name, material_id) or None to skip.

    By default read web_group, web_material custom properties. If the material
    property is absent, use the two-digit prefix of the first material name.
    """
    target = Path(target).resolve()
    if target.suffix.lower() != ".bin":
        raise ValueError("Expected a .bin asset path")
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    batches = defaultdict(list)
    for obj in objects:
        if obj.type not in {"MESH", "CURVE", "FONT", "SURFACE"}:
            continue
        if classify is None:
            material = obj.get("web_material")
            if material is None:
                material = int(obj.data.materials[0].name[:2])
            key = obj.get("web_group", "body"), material
        else:
            key = classify(obj)
        if key is None or key[1] == 26:
            continue
        group, material = key
        if not isinstance(group, str) or not group or not isinstance(material, int):
            raise ValueError(f"Invalid export group for {obj.name}: {key}")
        part = corners(obj, graph)
        if len(part[0]):
            batches[group, material].append(part)
    if not batches:
        raise ValueError("No console geometry selected")
    data = bytearray()
    entries = [pack(group, material, parts, data)
               for (group, material), parts in sorted(batches.items())]
    header = json.dumps({"version": 2, "encoding": "delta-planes", "meshes": entries},
                        separators=(",", ":"), allow_nan=False).encode()
    payload = struct.pack("<I", len(header)) + header + bytes(-len(header) % 4) + data
    target.parent.mkdir(parents=True, exist_ok=True)
    size = target.write_bytes(zlib.compress(payload, level=9))
    print(f"Exported {len(entries)} batches, {sum(m['indices'] for m in entries)//3} triangles,"
          f" {size:,} bytes to {target}")
