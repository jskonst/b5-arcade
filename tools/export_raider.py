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

hull=mat("Dark charcoal edge",(.045,.050,.052),.28,.6)
wing=mat("Weathered ochre skin",(.45,.34,.075),.24,.52)
wing2=mat("Muted gold panel",(.56,.45,.12),.25,.58)
wing3=mat("Sand olive panel",(.37,.28,.08),.20,.63)
rail=mat("Grey vent lips",(.24,.24,.21),.5)
dark=mat("Deep dark vents",(.025,.027,.025))
glass=mat("Small dark amber canopy",(.025,.037,.035),.3,.24)
glow=mat("Drive glow",(.83,.19,.035),.1,.35,1.8)
seam=mat("Panel seams",(.19,.17,.10),.1,.65)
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

# Delta-V / Zephyr: broad, flat flying wedge, a nearly straight trailing
# edge, narrow center blister and paired rectangular intake grilles.
# Independent illustrative geometry; no imported model or texture.
# +X is the nose; only the narrow rear outlets project behind the wing.
prism("Continuous delta wedge",[(1.12,0),(-.78,1.23),(-.91,1.20),(-.91,-1.20),(-.78,-1.23)],.055,-.095,hull,.025)
for sgn in (-1,1):
    def pp(name, pts, top, bottom, mat, bevel=.006):
        return prism(name,[(x,y*sgn) for x,y in pts],top,bottom,mat,bevel)
    pp("Ochre continuous wing skin",[(1.02,0),(-.80,1.15),(-.86,1.12),(-.86,0)],.080,.047,wing)
    pp("Outer wing panels", [(-.39,.83),(-.80,1.10),(-.84,.77),(-.35,.49)],.088,.078,wing2)
    pp("Inner mid panel",[(.30,.42),(-.43,.85),(-.34,.49),(-.30,.23)],.087,.078,wing3)
    pp("Trailing rectangular panel",[(-.36,.27),(-.39,.52),(-.81,.68),(-.81,.31)],.087,.078,wing2)
    # Visible parallel seam runs, intentionally chunky for the small arcade sprite.
    for p1,p2 in [((.24,.50),(-.78,.50)),((-.05,.65),(-.67,.65)),((-.49,.92),(-.49,.20)),((-.70,1.04),(-.70,.29)),((.57,.28),(-.80,.28))]:
        dx=p2[0]-p1[0];dy=p2[1]-p1[1];l=math.hypot(dx,dy);w=.008
        nx=-dy*w/l;ny=dx*w/l
        pp("Fine panel joint",[(p1[0]+nx,p1[1]+ny),(p2[0]+nx,p2[1]+ny),(p2[0]-nx,p2[1]-ny),(p1[0]-nx,p1[1]-ny)],.098,.088,seam,.001)
    # Rear drive pods under the base, not protruding forward like jet nacelles.
    pp("Rear exhaust housing",[(-.69,.34),(-1.07,.34),(-1.09,.49),(-.69,.49)],.075,-.145,rail,.014)
    pp("Rear exhaust opening",[(-1.03,.355),(-1.12,.355),(-1.12,.475),(-1.03,.475)],.045,-.106,dark,.008)
    pp("Recessed glowing nozzle",[(-1.10,.372),(-1.145,.372),(-1.145,.458),(-1.10,.458)],.025,-.090,glow,.006)

# Central raised lifting body, short and wide, merges into wing roots.
prism("Blended center fairing",[(.73,0),(.38,.245),(-.25,.38),(-.72,.23),(-.79,0),(-.72,-.23),(-.25,-.38),(.38,-.245)],.18,.06,wing,.06)
prism("Center canopy surround",[(.29,0),(.08,.105),(-.13,.09),(-.20,0),(-.13,-.09),(.08,-.105)],.240,.17,wing2,.02)
prism("Small canopy",[(.19,0),(.07,.063),(-.065,.052),(-.11,0),(-.065,-.052),(.07,-.063)],.252,.225,glass,.012)
for sgn in (-1,1):
    # Twin louver banks follow the diagonal center shoulders.
    def patch(name,x,y,dx,dy,w,material,z):
        l=math.hypot(dx,dy);nx=-dy*w/l;ny=dx*w/l
        return prism(name,[(x+nx,(y+ny)*sgn),(x+dx+nx,(y+dy+ny)*sgn),(x+dx-nx,(y+dy-ny)*sgn),(x-nx,(y-ny)*sgn)],z,.15,material,.003)
    patch("Dark rectangular grille",-.48,.26,.56,-.075,.064,dark,.201)
    for i in range(7):
        x=-.445+i*.075;y=.255-i*.01
        patch("Raised cooling louver",x,y-.055,.015,.11,.013,rail,.220)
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
scene.render.engine="CYCLES";scene.cycles.samples=64;scene.cycles.use_denoising=False
scene.render.resolution_x=192;scene.render.resolution_y=192;scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format="PNG";scene.render.image_settings.color_mode="RGBA"
scene.render.filepath=str(OUT/"raider-delta-top.png")
bpy.ops.render.render(write_still=True)
