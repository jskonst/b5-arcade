"""Generate the Thunderbolt web mesh and overhead fallback picture from the
separately obtained CC BY 4.0 Thingiverse STL, michellej2018 #4966190.
See public/ships/thunderbolt.LICENSE.md. Blender 4.x:
  blender -b --disable-autoexec -t 4 -P tools/export_thunderbolt.py -- original.stl
"""
import bpy
import sys
import hashlib
from pathlib import Path
from mathutils import Vector

source=Path(sys.argv[sys.argv.index('--')+1])
if hashlib.sha256(source.read_bytes()).hexdigest() != 'c3c8c3ad0f292077fbe88f4f7fd23b11906c7231cdbbb92c4a3783728b538a58':
    raise ValueError('Unexpected source; check the model and license first.')
out=Path(__file__).resolve().parents[1]/'public'/'ships'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.stl_import(filepath=str(source))
ob=bpy.context.object
lo=Vector(tuple(min(v.co[i] for v in ob.data.vertices) for i in range(3)))
hi=Vector(tuple(max(v.co[i] for v in ob.data.vertices) for i in range(3)))
center=(lo+hi)/2
# The STL already points nose +X. Scale uniformly by length rather than distort the shape.
length=2.141
factor=length/(hi.x-lo.x)
def mat(name, rgb, rough=.42, metal=.3):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    return m

for m in [mat('Earthforce alloy',(.34,.38,.43)),mat('Engine housing',(.24,.27,.31)),mat('Dark structural trim',(.08,.095,.115)),mat('Cockpit tint',(.07,.17,.22),.19,.15),mat('Ochre identification panel',(.47,.32,.045))]:
    ob.data.materials.append(m)
for poly in ob.data.polygons:
    x,y,z=poly.center
    # STL has no materials; these are independent illustrative assignments.
    if 105 < x < 272 and abs(y)<27 and z>30: poly.material_index=3
    elif x < -278 and abs(y)>245: poly.material_index=2
    elif abs(y)>260 and abs(z)>100: poly.material_index=1
    elif -125 < x < -70 and 288<abs(y)<355 and abs(z)>104: poly.material_index=4
    else:poly.material_index=0
for v in ob.data.vertices:v.co=(v.co-center)*factor
ob.data.update()
bpy.ops.export_scene.gltf(filepath=str(out/'thunderbolt-web.glb'),export_format='GLB',use_selection=True,export_yup=False,export_normals=True,export_cameras=False,export_lights=False)
scene=bpy.context.scene
bpy.ops.object.camera_add(location=(0,0,6))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.52
cam.rotation_euler=(0,0,0)
scene.camera=cam
for loc,energy,col in [((2,-3,5),550,(1,.91,.85)),((-3,2,4),330,(.65,.83,1)),((0,0,4),90,(1,1,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    ob=bpy.context.object
    ob.data.energy=energy
    ob.data.size=4
    ob.data.color=col
    ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-.40
scene.render.engine='CYCLES'
scene.cycles.samples=48
scene.cycles.use_denoising=False
scene.render.resolution_x=256
scene.render.resolution_y=256
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(out/'thunderbolt-top.png')
bpy.ops.render.render(write_still=True)
print('Original bounds',tuple(lo),tuple(hi),'factor',factor)
