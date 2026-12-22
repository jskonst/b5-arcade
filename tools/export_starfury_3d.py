import bpy, math, sys
from mathutils import Vector
from pathlib import Path
out=Path(sys.argv[sys.argv.index('--')+1])
names={'Fury_Main_Body':0.028,'Fury_Weapons_Assy':0.035,'Blocked_Cockpit':0.10,'Fury_Grate':0.04,'Rear_Equip_Cap':0.12}
deps=bpy.context.evaluated_depsgraph_get()
meshes=[]
for name, ratio in names.items():
    orig=bpy.data.objects[name]
    evaluated=orig.evaluated_get(deps)
    mesh=bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=deps)
    mesh.transform(orig.matrix_world)
    obj=bpy.data.objects.new('Ship_'+name,mesh);bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    mod=obj.modifiers.new('Web decimation','DECIMATE');mod.ratio=ratio
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)
    meshes.append(obj)
# Preserve original material assignments but replace legacy procedural shaders with simple web PBR.
colors={
 'Grey_Paint':(.37,.40,.45,1),'Grey_Paint.001':(.33,.36,.41,1),
 'Fury_Dark_Trim':(.14,.16,.19,1),'Aluminium':(.55,.57,.60,1),
 'Cockpit_Amber':(.70,.29,.035,1),'Cockpit_Orange':(.45,.16,.035,1),
 'Cockpit_Dark_Green':(.035,.075,.09,1),'Cockpit_Light_Green':(.08,.30,.32,1),
 'Rubber_Light':(.035,.04,.05,1)
}
mats={}
for obj in meshes:
    for slot in obj.material_slots:
        old=slot.material
        if not old: continue
        name=old.name
        if name not in mats:
            m=bpy.data.materials.new('web_'+name)
            m.use_nodes=True
            bsdf=m.node_tree.nodes.get('Principled BSDF')
            bsdf.inputs['Base Color'].default_value=colors.get(name,(.19,.21,.23,1))
            bsdf.inputs['Roughness'].default_value=.60
            bsdf.inputs['Metallic'].default_value=.25 if not name.startswith('Cockpit') else .0
            if name.startswith('Cockpit_Amber'):
                bsdf.inputs['Emission Color'].default_value=(.45,.16,.03,1)
                bsdf.inputs['Emission Strength'].default_value=.45
            mats[name]=m
        slot.material=mats[name]
# Actual source points nose toward -Y; reorient to +X and center its union.
lo=Vector((min(v.co[k] for o in meshes for v in o.data.vertices) for k in range(3)))
hi=Vector((max(v.co[k] for o in meshes for v in o.data.vertices) for k in range(3)))
center=(lo+hi)/2
print('Bounds',tuple(lo),tuple(hi),'center',tuple(center),'size',tuple(hi-lo))
for o in meshes:
    for v in o.data.vertices:
        x,y,z=v.co-center
        v.co=(-y,x,z)
    o.data.update()
    o.data.calc_loop_triangles()
    print(o.name,len(o.data.vertices),len(o.data.loop_triangles))
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:o.select_set(True)
# Export the isolated spacecraft only. Retain Z-up coordinates for an overhead WebGL camera.
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True, export_yup=False,
    export_normals=True, export_texcoords=False, export_materials='EXPORT', export_cameras=False, export_lights=False)
print('OUTPUT',out.stat().st_size)
