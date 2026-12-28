"""Original stylized Delta-V-inspired arcade geometry; no imported third-party mesh.
Run from the repo: blender -b -t 2 -P tools/export_raider.py
"""
import bpy
import math
from pathlib import Path
from mathutils import Vector

OUT = Path.cwd() / "public" / "ships"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def mat(name, rgb, metal=.35, rough=.42, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if glow:
        p.inputs["Emission Color"].default_value = (*rgb, 1)
        p.inputs["Emission Strength"].default_value = glow
    return m

hull=mat("Warm graphite alloy",(.25,.22,.20))
wing=mat("Muted copper panels",(.45,.27,.15))
rail=mat("Silver seams",(.55,.53,.49),.5)
dark=mat("Recessed panels",(.032,.039,.045))
glass=mat("Blue-green canopy",(.035,.18,.23),.25,.25)
glow=mat("Amber drive",(.95,.21,.045),.1,.35,1.8)
stripe=mat("Raider rust marking",(.62,.085,.045),.15)

def prism(name, pts, top, bottom, material, bevel=.025):
    n=len(pts)
    verts=[(x,y,z) for z in (bottom,top) for x,y in pts]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces);mesh.update()
    ob=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(ob)
    ob.data.materials.append(material)
    if bevel:
        mod=ob.modifiers.new("Edge highlights","BEVEL");mod.width=bevel;mod.segments=2
        ob.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
    return ob

# Nose points +X, same convention as the existing Phaser ship.
for s in (-1,1):
    prism("Swept wing", [(1.15,0),(-.58,s*1.03),(-1.04,s*.86),(-.72,s*.26),(-1.05,0)],.10,-.10,hull)
    prism("Raised wing plating",[(.55,s*.13),(-.57,s*.88),(-.84,s*.76),(-.56,s*.26)],.145,.09,wing,.015)
    prism("Diagonal contrast marking",[(-.17,s*.45),(-.33,s*.58),(-.58,s*.81),(-.48,s*.82)],.158,.145,stripe,.006)
    prism("Wing root",[(-.14,s*.14),(-.65,s*.29),(-.88,s*.20),(-.64,s*.09)],.23,.09,rail)
    prism("Drive recess",[(-.65,s*.50),(-1.0,s*.60),(-1.12,s*.54),(-1.12,s*.42),(-.85,s*.39)],.14,-.12,dark)
    prism("Drive light",[(-1.11,s*.445),(-1.21,s*.44),(-1.21,s*.54),(-1.11,s*.55)],.075,-.065,glow,.008)
prism("Central faceted hull",[(1.2,0),(.72,.15),(-.68,.22),(-1.08,.12),(-1.08,-.12),(-.68,-.22),(.72,-.15)],.26,-.16,hull)
prism("Cockpit surround",[(.80,0),(.48,.16),(-.15,.12),(-.28,0),(-.15,-.12),(.48,-.16)],.345,.24,dark,.018)
prism("Canopy",[(.71,0),(.43,.11),(-.10,.08),(-.18,0),(-.10,-.08),(.43,-.11)],.375,.32,glass,.018)
prism("Dorsal inspection panel",[(-.30,-.10),(-.30,.10),(-.76,.10),(-.76,-.10)],.285,.25,rail,.01)
# Export the reusable original mesh before adding lights/camera.
bpy.ops.export_scene.gltf(filepath=str(OUT/"raider-delta-original.glb"),export_format="GLB")
def aim(ob, at):
    ob.rotation_euler=(Vector(at)-ob.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(.25,-.12,6));camera=bpy.context.object
aim(camera,(0,0,0));camera.rotation_euler=(0,0,0) # +X remains image right
camera.location=(0,0,6);camera.data.type="ORTHO";camera.data.ortho_scale=2.8
scene=bpy.context.scene;scene.camera=camera
for loc,energy,size,color in [((2,-3,5),550,4,(1,.88,.72)),((-3,2,4),330,3,(.62,.8,1)),((0,0,4),80,5,(1,1,1))]:
    bpy.ops.object.light_add(type="AREA",location=loc)
    ob=bpy.context.object;ob.data.energy=energy;ob.data.shape="DISK";ob.data.size=size;ob.data.color=color;aim(ob,(0,0,0))
scene.render.engine="CYCLES";scene.cycles.samples=32;scene.cycles.use_denoising=False
scene.render.resolution_x=192;scene.render.resolution_y=192;scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format="PNG";scene.render.image_settings.color_mode="RGBA"
scene.render.filepath=str(OUT/"raider-delta-top.png")
bpy.ops.render.render(write_still=True)
