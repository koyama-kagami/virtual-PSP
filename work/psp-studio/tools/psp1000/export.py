"""Re-bake a closed PSP-1000 and its separately loaded UMD mechanism.

From the studio folder, run
    blender -b --factory-startup --python-exit-code 1 -P tools/psp1000/export.py -- path/to/PSP-1000.blend [assets_directory]

The scene uses millimetres with the LCD facing +Z. Keep the controls at rest
and the UMD lid closed. Geometry uses the web_group property and the two-digit
material prefix, with an optional web_material override. The web player draws
the LCD and supplies its own hinge pins. Keep those pins in localHinge.
"""
from pathlib import Path
import sys

import bpy

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
from console_mesh import write_asset


def export(source, folder):
    source = Path(source).resolve(strict=True)
    folder = Path(folder).resolve()
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    console = bpy.data.collections['PSP-1000']
    shell, interior = [], []
    drive_groups = {'driveBay', 'driveLiner'}
    for obj in console.all_objects:
        group = obj.get('web_group', 'body')
        if group == 'localHinge':
            continue
        if group in drive_groups:
            interior.append(obj)
        else:
            shell.append(obj)
    if {obj.get('web_group') for obj in interior if obj.type == 'MESH'} != drive_groups:
        raise ValueError('The drive needs both the fixed deck and the moving door liner')
    write_asset(folder / 'psp-1000.bin', shell)
    write_asset(folder / 'psp-1000-drive.bin', interior)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if len(args) not in (1, 2):
        raise ValueError('Expected -- path/to/PSP-1000.blend [assets_directory]')
    export(args[0], args[1] if len(args) == 2 else TOOLS.parent / 'assets')
