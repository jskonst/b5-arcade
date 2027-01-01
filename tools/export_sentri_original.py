"""Independent illustrative Centauri Sentri geometry, based on the visible
crescent silhouette and violet/gold color language of the fictional craft.
No downloaded geometry or bitmap textures. Blender 4.x:
  blender -b --disable-autoexec -t 4 -P tools/export_sentri_original.py
See public/ships/sentri-original.NOTICE.md.
"""
import bpy
import math
import sys
from pathlib import Path
from mathutils import Vector

OUT=Path(__file__).resolve().parents[1]/'public'/'ships'
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name,c,rough=.44,metal=.35):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*c,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*c,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    return m

violet=mat('Royal plum hull',(.115,.046,.09),.55,.22)
wine=mat('Deep plum panels',(.072,.022,.047),.57,.22)
gold=mat('Centauri bronze trim',(.43,.235,.055),.46,.32)
gold_dark=mat('Bronze shadow',(.25,.13,.027))
dark=mat('Dark glass and vents',(.025,.034,.045),.23)
glass=mat('Cockpit tinted glass',(.018,.035,.043),.25,.25)
alloy=mat('Nozzle alloy',(.22,.19,.23))
glow=mat('Drive glow',(.61,.24,.055))
p=glow.node_tree.nodes.get('Principled BSDF')
p.inputs['Emission Color'].default_value=(.85,.30,.05,1)
p.inputs['Emission Strength'].default_value=1.6

def mesh(name,verts,faces,materials,indices=None,smooth=False):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces);data.update()
    o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o)
    for m in materials:data.materials.append(m)
    for i,p in enumerate(data.polygons):
        p.use_smooth=smooth
        if indices:p.material_index=indices[i]
    return o

# +X denotes the forward direction. Wings are swept forward at the tips.
def station(t, frac, side, surface=1):
    tail=-1.05+2.13*t**2.25
    front=.23+.85*t**2.15
    chord=front-tail
    x=tail+chord*frac
    y=side*1.38*t
    z=-.43*t**1.65+.08*math.sin(math.pi*frac)*(1-t)
    z+=surface*(.015+.10*(1-t)**.7)*(.3+.7*math.sin(math.pi*frac))
    return (x,y,z)

N=28
M=12
for side in [-1,1]:
    # Solid gently curved airfoil with darker bronze underside and gold forward trim.
    verts=[station(i/N,j/M,side,sign) for sign in [1,-1] for i in range(N+1) for j in range(M+1)]
    layer=(N+1)*(M+1)
    f=[];mi=[]
    def face(v,k):
        f.append(v if side==1 else tuple(reversed(v)));mi.append(k)
    for layerId in [0,1]:
        off=layerId*layer
        for i in range(N):
            for j in range(M):
                a=off+i*(M+1)+j
                q=(a,a+1,a+M+2,a+M+1)
                if layerId:q=tuple(reversed(q))
                face(q, (1 if j>=11 and i<16 else 0) if layerId==0 else (1 if j>=11 and i<20 else 2))
    for i in range(N):
        for j in [0,M]:
            a=i*(M+1)+j;b=(i+1)*(M+1)+j
            face((a,b,b+layer,a+layer) if j==0 else (b,a,a+layer,b+layer),1 if j==M and i<20 else 2)
    for j in range(M):
        a=j;b=j+1;face((b,a,a+layer,b+layer),0)
        a=N*(M+1)+j;b=a+1;face((a,b,b+layer,a+layer),2)
    mesh('Swept crescent wing',verts,f,[violet,gold,wine],mi,True)
    # Curved transverse bands and subtle panel lines made from independent geometry.
    for t in [.24,.49,.73]:
        pts=[]
        for j in range(9):
            pt=list(station(t,j/10,side,1));pt[2]+=.004;pts.append(pt)
        curve=bpy.data.curves.new('Wing panel line','CURVE');curve.dimensions='3D';curve.resolution_u=1;curve.bevel_depth=.003
        spl=curve.splines.new('POLY');spl.points.add(len(pts)-1)
        for p,co in zip(spl.points,pts):p.co=(*co,1)
        o=bpy.data.objects.new('Panel seam',curve);bpy.context.collection.objects.link(o);o.data.materials.append(wine)

# Gold inlays sit on the upper wing; they are independent geometric motifs,
# not copied textures or the show's insignia.
def wing_inlay(name, side, coords):
    # Tessellate parameter space, following the curved airfoil instead of
    # a flat polygon which clips through the wing between its vertices.
    vertices=[];faces=[]
    subdivisions=8
    for k in range(1,len(coords)-1):
        a,b,c=coords[0],coords[k],coords[k+1]
        local={}
        for i in range(subdivisions+1):
            for j in range(subdivisions-i+1):
                u=i/subdivisions; v=j/subdivisions
                t=a[0]*(1-u-v)+b[0]*u+c[0]*v
                frac=a[1]*(1-u-v)+b[1]*u+c[1]*v
                p=list(station(t,frac,side,1));p[2]+=.009
                local[i,j]=len(vertices);vertices.append(tuple(p))
        def triangle(points):
            ids=tuple(local[p] for p in points)
            faces.append(ids if side==-1 else tuple(reversed(ids)))
        for i in range(subdivisions):
            for j in range(subdivisions-i):
                triangle([(i,j),(i+1,j),(i,j+1)])
                if i+j<subdivisions-1: triangle([(i+1,j),(i+1,j+1),(i,j+1)])
    mesh(name,vertices,faces,[gold],smooth=True)

for side in [-1,1]:
    wing_inlay('Inner bronze wedge',side,[(.19,.88),(.30,.34),(.44,.69),(.38,.93)])
    wing_inlay('Flying pennant inlay',side,[(.61,.62),(.83,.79),(.73,.88),(.63,.78),(.55,.89)])
    wing_inlay('Pennant accent',side,[(.65,.53),(.76,.67),(.70,.71)])

def ellipsoid(name,loc,scale,material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=14,location=loc)
    ob=bpy.context.object;ob.name=name;ob.scale=scale;ob.data.materials.append(material)
    for p in ob.data.polygons:p.use_smooth=True
    return ob

def cyl_x(name,loc,r,depth,material):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r,depth=depth,location=loc,rotation=(0,math.pi/2,0))
    ob=bpy.context.object;ob.name=name;ob.data.materials.append(material)
    return ob

ellipsoid('Tapered central fuselage',(-.27,0,.07),(.77,.15,.19),violet)
ellipsoid('Dorsal spine',(-.52,0,.21),(.49,.057,.12),wine)
# Low rectangular, faceted canopy with a broad angular windshield and
# sculpted central nose; the earlier spherical cockpit looked like a jewel.
def cockpit_section(name, cross_sections, material):
    verts=[]
    for x,w,bottom,top in cross_sections:
        verts.extend([(x,-w,bottom),(x,w,bottom),(x,w*.78,top),(x,-w*.78,top)])
    faces=[(3,2,1,0)]
    for i in range(len(cross_sections)-1):
        for j in range(4):
            a=4*i+j; b=4*i+(j+1)%4
            faces.append((a,b,b+4,a+4))
    end=4*(len(cross_sections)-1); faces.append((end,end+1,end+2,end+3))
    return mesh(name,verts,faces,[material])
cockpit_section('Faceted cockpit nacelle', [(-.30,.16,.03,.18),(.12,.22,.02,.22),(.54,.18,.01,.17),(.73,.11,.00,.075)], violet)
cockpit_section('Canopy glass', [(-.06,.152,.19,.22),(.18,.165,.20,.29),(.43,.140,.16,.24),(.52,.105,.12,.17)], glass)
cockpit_section('Nose bronze band', [( .52,.14,.085,.17),(.56,.132,.075,.15)], gold_dark)
for s in [-1,1]:
    t=.39
    y=s*1.38*t
    front=station(t,1,s)[0]
    ellipsoid('Forward cannon fairing',(front-.12,y,-.13),(.16,.047,.045),gold)
    cyl_x('Forward barrel',(front+.03,y,-.13),.026,.22,gold_dark)
    cyl_x('Muzzle opening',(front+.15,y,-.13),.020,.016,dark)
    cyl_x('Rear drive housing',(-.91,s*.19,-.015),.058,.14,alloy)
    cyl_x('Rear drive aperture',(-.99,s*.19,-.015),.042,.018,glow)

# Convert the parametric panel curves before export.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if not args:
    bpy.ops.export_scene.gltf(filepath=str(OUT/'sentri-original.glb'),export_format='GLB',use_selection=True,export_yup=False,export_normals=True,export_cameras=False,export_lights=False)
scene=bpy.context.scene
bpy.ops.object.camera_add(location=(0,0,6));cam=bpy.context.object
cam.data.type='ORTHO';cam.data.ortho_scale=3.10;cam.rotation_euler=(0,0,0);scene.camera=cam
for loc,energy,col in [((2,-3,5),550,(1,.91,.85)),((-3,2,4),330,(.65,.83,1)),((0,0,4),90,(1,1,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.data.energy=energy;l.data.size=4;l.data.color=col
    l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.25
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False
scene.render.resolution_x=256;scene.render.resolution_y=256;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(OUT/'sentri-original-top.png')
if len(args) == 2 and args[0] == '--roll-dir':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from render_roll_frames import render_roll_frames
    render_roll_frames(scene, args[1])
else:
    bpy.ops.render.render(write_still=True)
