"""Run Blender with a separately obtained Raider_Fighter_270.stl.
See public/ships/raider-zephyr.LICENSE.md. Output should not be used commercially.
"""
import bpy
import sys
from pathlib import Path
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
source=Path(args[0]).resolve()
out=Path(args[1]).resolve() if len(args)>1 else Path(__file__).resolve().parents[1]/'public/ships'
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.wm.stl_import(filepath=str(source))
ob=bpy.context.object
for v in ob.data.vertices:
    x,y,z=v.co
    v.co=(-y*2.46/128.56145,x*2.46/128.56145,(z-6.12813)*2.46/128.56145)
ob.data.update()
m=bpy.data.materials.new('Preview bronze');m.diffuse_color=(.46,.34,.11,1);m.use_nodes=True
p=m.node_tree.nodes.get('Principled BSDF')
p.inputs['Base Color'].default_value=(.46,.34,.11,1);p.inputs['Metallic'].default_value=.35;p.inputs['Roughness'].default_value=.5
ob.data.materials.append(m)
bpy.ops.export_scene.gltf(filepath=str(out/'raider-zephyr.glb'),export_format='GLB')
scene=bpy.context.scene
bpy.ops.object.camera_add(location=(0,0,6));cam=bpy.context.object
cam.data.type='ORTHO';cam.data.ortho_scale=2.8;cam.rotation_euler=(0,0,0);scene.camera=cam
for loc,energy,col in [((2,-3,5),550,(1,.88,.72)),((-3,2,4),330,(.62,.8,1)),((0,0,4),80,(1,1,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object
    l.data.energy=energy;l.data.size=4;l.data.color=col;l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False
scene.render.resolution_x=720;scene.render.resolution_y=720;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(out/'raider-zephyr-hi.png')
bpy.ops.render.render(write_still=True)
print('Resample raider-zephyr-hi.png to 256x256 with Lanczos to obtain raider-zephyr-top.png.')
