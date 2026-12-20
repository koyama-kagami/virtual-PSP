"""Rebuild the PSP-2000 shell and shared Slim UMD transport from the master.

blender -b --factory-startup --python-exit-code 1 -P tools/psp2000/export.py -- PSP-2000.blend [assets-directory]

The two collections contain individually tagged parts. "web_group" names the
actuator and "web_material" is the studio's palette key. The static LCD art,
studio, lights and cameras stay in Blender. Coordinates are mm, +Z toward the
front glass. Export the lid closed and the controls in their rest positions.
"""
from pathlib import Path
import sys

import bpy

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
from console_mesh import write_asset


def export(source, destination):
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    shell = bpy.data.collections["PSP-2000 PB"]
    drive = bpy.data.collections["Slim UMD • drive & pressure springs"]
    # A saved open-lid preview should export the same closed assembly. This
    # only affects the transient Blender session, never the original file.
    pivot = next(o for o in shell.all_objects if o.name.startswith("UMD  |  Rotate X"))
    pivot.rotation_euler.x = 0
    bpy.context.view_layer.update()
    groups = {o.get("web_group") for o in drive.all_objects if o.type != "EMPTY"}
    if groups != {"driveBay", "driveLiner"}:
        raise ValueError(f"Unexpected UMD part assignment: {groups}")
    write_asset(destination / "psp-2000.bin", shell.all_objects)
    write_asset(destination / "psp-slim-drive.bin", drive.all_objects)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(args) not in (1, 2):
        raise SystemExit(__doc__)
    export(Path(args[0]).resolve(), Path(args[1]).resolve() if len(args) == 2 else TOOLS.parent / "assets")
