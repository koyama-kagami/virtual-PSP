"""Bake the PSP-3000 PB V2 study for the studio's offline build.

blender -b --factory-startup --python-exit-code 1 -P tools/export-3000.py -- source.blend [output.bin]

Run from Blender 5.3, which includes NumPy. Only the console collection is
exported. Exports both the original solid V2 and the hinged master. Source files stay intact.
"""

from math import cos, pi, sin
from pathlib import Path
import re
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from console_mesh import write_asset


DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "psp-3000-v2.bin"
SYSTEM_KEYS = {
    "PS": "ps", "−": "volumeDown", "+": "volumeUp", "Display": "display",
    "Sound": "note", "SELECT": "select", "START": "start",
}


def label(name):
    return re.sub(r"\.\d{3}$", "", " ".join(name.split()))


def part_group(obj, material):
    """Use movable carriers, not the surrounding seats, as input targets."""
    name, parent = label(obj.name), label(obj.parent.name)
    if name.startswith(("Gasket /", "Guide /", "D-pad • seat")):
        return "body"
    if parent.startswith(("D-PAD /", "KEY /", "Shoulder /")):
        return parent.split(" / ")[1].lower()
    if parent.startswith("SYSTEM /"):
        return SYSTEM_KEYS[parent.split(" / ")[1]]
    if name in {"Analog • stem", "Analog • concave cap", "Analog • diamond waffle relief",
                "Analog • outer bead"}:
        return "analog"
    if name in {"WLAN • slider", "WLAN • grip", "WLAN", "WLAN • direction"}:
        return "wlan"
    if name in {"Power • slider", "Power • dot", "Power • arrow"}:
        return "power"
    if parent == "Rear | finger relief" and obj.parent.location.x > 0:
        return "batteryRelease"
    if name in {"UMD • cartridge cover", "UMD • pressed reveal", "UMD • machined ring",
                "UMD • diamond cut", "PSP | UMD • outline", "UMD"}:
        return "umd"
    if material in {19, 20} and obj.matrix_world.translation.x > 0:
        return "lampPower" if material == 20 else "lampHold"
    return "body"


def prism(mesh, profile, low, high):
    """Closed extrusion of a counterclockwise cross section."""
    points = [(x, y, z) for z in (low, high) for x, y in profile]
    n = len(profile)
    faces = [(i, (i+1) % n, (i+1) % n + n, i+n) for i in range(n)]
    faces += [tuple(reversed(range(n))), tuple(range(n, n*2))]
    mesh.clear_geometry()
    mesh.from_pydata(points, [], faces)
    mesh.update()


def open_drive(objects):
    # The exterior study has a solid core. Cut through the midframe and its
    # rear seal at the studio drive's actual dimensions (70.2 × 61, R1.6 mm).
    profile = []
    for corner, (x, y) in enumerate([(33.5, 28.9), (-33.5, 28.9),
                                      (-33.5, -28.9), (33.5, -28.9)]):
        for i in range(13):
            angle = (corner + i / 12) * pi / 2
            profile.append((x + 1.6 * cos(angle), y + 1.6 * sin(angle)))
    cutter = bpy.data.objects.new("Drive aperture", bpy.data.meshes.new("Drive opening"))
    prism(cutter.data, profile, -5, 5)
    bpy.context.scene.collection.objects.link(cutter)
    for name in ("Silver perimeter • continuous waist", "Rear gasket"):
        part = objects[name]
        cut = part.modifiers.new("Drive aperture", "BOOLEAN")
        cut.operation = "DIFFERENCE"
        cut.solver = "EXACT"
        cut.object = cutter

    # Retain the original outer profile and bevel modifiers. The solid
    # extrusion needs a 1 mm skin above the moving door's moulded inner tray.
    # Its local XY cross section maps to world YZ. Trim the lower return to
    # clear the fixed hinge on the bottom rail as the door swings open.
    cover = objects["UMD • cartridge cover"]
    mesh = cover.data
    outer = sorted({(v.co.x, v.co.y) for v in mesh.vertices
                    if v.co.x > 0 and v.co.y < -3.1}, key=lambda p: p[1])
    # Leave clearance for the stationary side seals and the rear gasket.
    width = max(v.co.z for v in mesh.vertices) - 0.04
    inner = [(30.72, -8.30), (31.58, -8.08), (32.43, -7.57), (33.10, -6.94),
             (33.60, -6.18), (34.10, -5.17), (34.34, -4.30), (34.55, -3.26)]
    section = outer + [(35.16, -3.26)] + inner[::-1]
    section += [(-y, z) for y, z in inner if y <= 33.6]
    section += [(-34.02, -5.35), (-34.50, -5.24), (-34.50, -6.25)]
    section += [(-y, z) for y, z in outer[::-1] if y < 34.5]
    prism(mesh, section, -width, width)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=38 * pi / 180)
    return cutter


def detail_top(objects):
    """Correct the shoulder engraving and moving thumb in the solid V2.

    The WLAN lettering shares the switch, visible on the top edge:
    https://consolevariations.com/collectibles/sony-psp-3000-piano-black-console
    https://pc.watch.impress.co.jp/docs/2008/1016/psp15.jpg
    """
    parts = {label(obj.name): obj for obj in objects}
    top = parts["Mini-B | accessory interface"]
    collection = top.users_collection[0]

    def relief(name, profile, material, z0, z1, parent=top):
        mesh = bpy.data.meshes.new(name)
        area = sum(x*y2 - x2*y for (x, y), (x2, y2) in zip(profile, profile[1:]+profile[:1]))
        prism(mesh, profile if area > 0 else profile[::-1], z0, z1)
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)
        obj.parent = parent
        objects.append(obj)
        return obj

    # Keep all engraving in the physical key's local frame. Looking from
    # above with the screen towards the viewer, local +Y goes to the rear.
    steel = parts["WLAN • slot"].active_material
    left = [(-.54,-1),(.54,-1),(.54,-.84),(-.38,-.84),(-.38,1),(-.54,1)]
    stem = [(-.69,-1),(-.53,-1),(-.53,1),(-.69,1)]
    bowl = [(-.53,-.08)] + [
        (.02+.56*cos(t*pi/20), .46+.54*sin(t*pi/20)) for t in range(-10,11)
    ] + [(-.53,1),(-.53,.84)] + [
        (.02+.40*cos(t*pi/20), .46+.38*sin(t*pi/20)) for t in range(10,-11,-1)
    ] + [(-.53,.08)]
    leg = [(-.015,-.08),(.515,-1),(.71,-1),(.175,-.08)]
    for side, key, outlines in [(-1, "L", [left]), (1, "R", [stem, bowl, leg])]:
        for outline in outlines:
            mark = relief("Shoulder " + key + " • engraving", outline, steel, .012, .026,
                          parts["Shoulder / " + key])
            mark.location = (-side*1.812, 3.106, 0)
            mark.rotation_euler.x = -pi/2

    # One row of round nubs above the original vector word, plus a direction
    # arrow. The switch runs along X in the local USB frame.
    knob = parts["WLAN • slider"]
    cx = knob.location.x
    grips = [o for o in objects if label(o.name) == "WLAN • grip"]
    for i, grip in enumerate(grips):
        if i >= 6:
            objects.remove(grip)
            bpy.data.objects.remove(grip, do_unlink=True)
            continue
        grip.location.xy = (cx + (i-2.5)*1.236, .948)
        grip.scale.xy = (.9, .9)
    word = parts["WLAN"]
    word.scale.x *= .815
    center = [(min(v[i] for v in word.bound_box) + max(v[i] for v in word.bound_box))/2
              for i in range(2)]
    word.location = (cx-.932-center[0]*word.scale.x, -.684-center[1]*word.scale.y, .418)
    ink = word.active_material
    arrow = [(1.86,-.80),(2.83,-.80),(2.83,-.99),(3.94,-.60),
             (2.83,-.22),(2.83,-.42),(1.86,-.42)]
    relief("WLAN • direction", arrow, ink, .392, .443).location.x = cx

    # A stamped cross in each small retaining screw, instead of round pits.
    a, b = .135, .704
    cross = [(-a,-b),(a,-b),(a,-a),(b,-a),(b,a),(a,a),
             (a,b),(-a,b),(-a,a),(-b,a),(-b,-a),(-a,-a)]
    for obj in objects:
        name = label(obj.name)
        if name == "Accessory • thread":
            obj.data.materials[0] = parts["Accessory • brass boss"].active_material
            obj.scale.xy = (1.42, 1.42)
        if name == "Accessory • seat":
            prism(obj.data, cross, -.011, .019)
            obj.rotation_euler.z = .16 if obj.location.x > 0 else -.28

    # The USB embossing points away from the LCD, beside the connector.
    def emboss(profile):
        relief("USB • emboss", profile, ink, -.010, .044).location.xy = (-9.37, .39)

    emboss([(-.074,-1.37),(.074,-1.37),(.074,1.03),(.318,1.03),(0,1.61),
            (-.318,1.03),(-.074,1.03)])
    emboss([(-.074,-.79),(-.712,-.13),(-.712,.51),(-.584,.51),(-.584,-.09),(-.074,-.60)])
    emboss([(.074,-.39),(.70,.15),(.70,.64),(.574,.64),(.574,.20),(.074,-.21)])
    emboss([(.459,.63),(.806,.63),(.806,.971),(.459,.971)])
    for x, y, radius in [(0,-1.166,.227), (-.648,.477,.174)]:
        emboss([(x+radius*cos(t*pi/12), y+radius*sin(t*pi/12)) for t in range(24)])

    # Centre-panel parting lines either side of the mini USB receptacle.
    for side in (-1, 1):
        seam = [(-.06,-2.75),(.06,-2.75),(.06,2.75),(-.06,2.75)]
        relief("Accessory • panel seam", seam, steel, -.03, .013).location.x = side*21.79


def prepare_solid(objects):
    detail_top(objects)
    cutter = open_drive({label(obj.name): obj for obj in objects})
    for obj in objects:
        # The V2 clear LED caps have the correct height but share the origin.
        # Each cap has a corresponding numbered bezel at the real light pipe.
        if label(obj.name) == "LED • clear cover":
            bezel = bpy.data.objects[obj.name.replace("clear cover", "microbezel")]
            obj.location.xy = bezel.location.xy
    return cutter


def export(source, target):
    if target.suffix.lower() != ".bin" or target == source:
        raise ValueError("Expected a .bin output distinct from the source file")
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    shell = bpy.data.collections["PSP-3000 PB"]
    objects = list(shell.all_objects)
    # The hinged edition already has the cutout and aligned lenses. Reset
    # an open door before export, keeping the shared Slim drive separate.
    hinge = shell.get("umd_hinge")
    if hinge is None:
        prepare_solid(objects)
        # Match the saved master's per-collection traversal order.
        objects = list(shell.all_objects)
    else:
        hinge.rotation_euler.x = 0
        bpy.context.view_layer.update()

    def classify(obj):
        material = int(obj.data.materials[0].name[:2])
        return part_group(obj, material), material

    write_asset(target, objects, classify)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(args) not in (1, 2):
        raise SystemExit(__doc__)
    export(Path(args[0]).resolve(), Path(args[1]).resolve() if len(args) == 2 else DEFAULT_OUTPUT)
