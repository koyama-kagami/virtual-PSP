"""Build the editable PSP go study and the studio's closed-pose geometry.

blender -b --factory-startup --python-exit-code 1 --python tools/pspgo/build.py -- \
  --marks /path/to/vector-sources --blend /path/to/PSP-Go.blend
blender -b --factory-startup --python-exit-code 1 --python tools/pspgo/build.py -- \
  --from-blend /path/to/PSP-Go.blend
"""
import argparse
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Vector, Euler

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from console_mesh import write_asset
from geometry import Model,load_marks
from palette import make_palette
from casing import silver_frame,rear_panel,bottom
from controls import make_controls
from display import fascia,plate,SLIDE
from edges import shoulders,sides


def pose_and_studio(model):
    root=model.root
    root['Model']='PSP go  |  PSP-N1000  •  Piano Black'
    root['Housing']='128 × 69 × 16.5 mm excluding external projections'
    root['Reference']='Exterior study. Small dimensions inferred from Sony documentation and reference photographs.'
    root['Display']='84 × 47.6 mm active, LCD centre y=2.8 mm. Slide +35 mm.'
    root['Opening']=0.
    root.id_properties_ui('Opening').update(min=0.,max=1.,soft_min=0.,soft_max=1.,
        description='Display position. 0 = closed, 1 = open')
    fcurve=model.slide.driver_add('location',1)
    driver=fcurve.driver
    var=driver.variables.new()
    var.name='opening'
    var.type='SINGLE_PROP'
    var.targets[0].id=root
    var.targets[0].data_path='["Opening"]'
    driver.expression=f'{SLIDE} * opening'
    scene=bpy.context.scene
    scene.name='PSP go  |  N1000'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.scale_length=.001
    scene.unit_settings.length_unit='MILLIMETERS'
    scene.render.engine='CYCLES'
    scene.cycles.samples=20
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=5
    scene.cycles.transparent_max_bounces=7
    scene.render.resolution_x=1560
    scene.render.resolution_y=1312
    scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    world=bpy.data.worlds.new("Neutral studio")
    if world.node_tree is None:
        world.use_nodes=True
    world.node_tree.nodes['Background'].inputs['Color'].default_value=(.55,.589,.656,1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value=.31
    scene.world=world
    studio=bpy.data.collections.new('Studio  |  independent lighting')
    scene.collection.children.link(studio)
    def aim(obj,at):
        obj.rotation_euler=(Vector(at)-obj.location).to_track_quat('-Z','Y').to_euler()
    def area(title,pos,w,h,power,color,at=(0,17,0)):
        data=bpy.data.lights.new(title,'AREA')
        data.shape='RECTANGLE'
        data.size,data.size_y=w,h
        data.energy=power
        data.color=color
        ob=bpy.data.objects.new(title,data)
        studio.objects.link(ob)
        ob.location=pos
        aim(ob,at)
    area('Softbox  |  overhead',(-107,132,173),134,73,450000,(.987,.99,1))
    area('Softbox  |  long rim',(157,56,92),15,147,221000,(.84,.913,1))
    area('Softbox  |  left strip',(-152,13,14),24,114,133000,(.948,.968,1))
    area('Softbox  |  lower edge',(67,-121,78),104,12,127000,(1,.955,.888))
    area('Softbox  |  rear',(32,112,-133),122,31,314000,(.885,.928,1))
    area('Softbox  |  reverse',(-91,-77,-166),39,157,280000,(1,.965,.936))
    cam_data=bpy.data.cameras.new('Study  |  88 mm')
    cam_data.lens=88
    cam_data.clip_end=1500
    camera=bpy.data.objects.new('PSP go  |  camera',cam_data)
    # Frame the deck and the raised screen throughout the full stroke.
    # Keep the optical axis and distance fixed so lettering does not tilt
    # or change apparent size as the rig follows the centre of the case.
    camera.rotation_euler=Euler((radians(14),radians(13),radians(10)),'XYZ')
    camera.location=Vector((0,-1.5,0))+camera.rotation_euler.to_matrix()@Vector((0,0,407))
    follow=camera.driver_add('location',1).driver
    opening=follow.variables.new()
    opening.name='opening'
    opening.targets[0].id=root
    opening.targets[0].data_path='["Opening"]'
    follow.expression=f'{camera.location.y} + {SLIDE/2} * opening'
    studio.objects.link(camera)
    scene.camera=camera
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    root.select_set(True)
    bpy.context.view_layer.objects.active=root
    for workspace in bpy.data.screens:
        for area in workspace.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.region_3d.view_perspective='ORTHO'
                space.region_3d.view_distance=165
                space.region_3d.view_location=(0,17.5,0)
                space.region_3d.view_rotation=Euler((radians(10),radians(13),radians(1.2)),'XYZ').to_quaternion()
                space.overlay.show_overlays=False
                space.shading.type='MATERIAL'
                space.shading.studio_light='studio.exr'
                space.shading.studiolight_rotate_z=.64
                space.shading.background_type='WORLD'
                space.clip_start=.03
                space.clip_end=3000.
    notes=bpy.data.texts.new('PSP go  |  operation')
    notes.write('PSP go    •    PSP-N1000    •    1 Blender unit = 1 mm\n\n')
    notes.write('The root empty “PSP go  •  1 unit = 1 mm” controls display travel.\n')
    notes.write('In Object Properties / Custom Properties, set Opening from 0 (closed) to 1 (open).\n')
    notes.write('The sliding fascia, glass, speakers, PS key, fasteners, plate and runners share the carriage.\n')
    notes.write('The web_group and web_material attributes retain studio interaction and paint assignment.\n')
    notes.write('Screen pixels come from the existing player. The editable study shows the LCD powered off.\n')
    notes.write('Reconstruction from public dimensions and photographs. This is not mechanical CAD.\n')


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--marks',type=Path,help='Folder with Sony_logo.svg, PSP_Logo.svg and PlayStation_logo.svg')
    parser.add_argument('--blend',type=Path)
    parser.add_argument('--from-blend',type=Path)
    parser.add_argument('--asset',type=Path,default=HERE.parents[1]/'assets/psp-go.bin')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if args.from_blend:
        bpy.ops.wm.open_mainfile(filepath=str(args.from_blend.resolve()),load_ui=False)
        console=bpy.data.collections['PSP go  |  N1000']
        root=bpy.data.objects['PSP go  •  1 unit = 1 mm']
    else:
        if not args.marks or not args.blend:
            parser.error('Specify --marks and --blend, or --from-blend')
        bpy.ops.wm.read_factory_settings(use_empty=True)
        model=Model(make_palette(),load_marks(args.marks))
        console,root=model.collection,model.root
        frame=silver_frame(model)
        rear=rear_panel(model)
        shoulders(model,frame,rear)
        sides(model,frame,rear)
        bottom(model,frame,rear)
        print('PSP go: fixed housing, sides and ports complete',flush=True)
        make_controls(model)
        print('PSP go: controls complete',flush=True)
        fascia(model)
        plate(model)
        # All lettering has been converted to editable curves or meshes.
        # Blender can retain fonts loaded by temporary text objects on save.
        # Remove those working copies so this file travels without local fonts.
        assert not any(obj.type=='FONT' for obj in console.all_objects)
        for font in set(model.fonts.values()):
            if font and font.filepath and font.filepath!='<builtin>':
                bpy.data.fonts.remove(font,do_unlink=True)
        print('PSP go: sliding chassis complete',flush=True)
        pose_and_studio(model)
    root['Opening']=0.
    root.update_tag()
    bpy.context.view_layer.update()
    slide=bpy.data.objects['Slide  |  Y +35 mm']
    assert abs(slide.location.y)<1e-5
    for obj in console.all_objects:
        if obj.type!='EMPTY':
            assert 'web_group' in obj and 'web_material' in obj, obj.name
    write_asset(args.asset, console.all_objects)
    if args.from_blend:
        return
    # Keep the preview open so the hidden control deck is visible on first use.
    root['Opening']=1.
    root.update_tag()
    bpy.context.view_layer.update()
    assert abs(slide.location.y-SLIDE)<1e-5
    target=args.blend.resolve()
    if target.suffix.lower()!='.blend':
        raise ValueError('Expected a .blend output')
    target.parent.mkdir(exist_ok=True,parents=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
    print('Editable model:',target,len(console.all_objects),'objects',flush=True)


if __name__=='__main__':
    main()
