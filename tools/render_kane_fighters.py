"""Generate top-down PNGs ONLY from separately obtained, unmodified Mark Kane DXF archives.
The original licenses permit non-profit pictures and animations with credit,
but prohibit redistribution of modified geometry. Do not export GLB/STL/DXF.
Usage:
  blender -b --disable-autoexec -t 4 -P tools/render_kane_fighters.py -- nial /path/GKane_filesMfghtDXF.zip
  blender -b --disable-autoexec -t 4 -P tools/render_kane_fighters.py -- frazi /path/GKane_filesNfghtDXF.zip
See public/ships/kane-fighters.NOTICE.md for original archive URLs and credits.
"""
import bpy
import sys
import hashlib
import zipfile
from pathlib import Path
from collections import defaultdict
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
name, archive = args[:2]
archive = Path(archive)
specs = {
    'nial': ('c1fdc229ec9cbf3be756f13b164473173311897d89f415a9f3f7b8e34d1df418', 'minbfght.dxf'),
    'frazi': ('e57b930b8406799cb9a0bac4ff0f40e8c80c8a2bf097310776bc281f439b3f21', 'Narnfght.dxf'),
}
sha, member = specs[name]
if hashlib.sha256(archive.read_bytes()).hexdigest() != sha:
    raise ValueError('Unexpected original archive SHA256; inspect the original license before rendering.')
with zipfile.ZipFile(archive) as az:
    raw = az.read(member).decode('ascii', errors='strict').splitlines()

# Read 3DFACE entities without relying on third-party add-ons or running source scripts.
layers = defaultdict(list)

def add_face(face):
    if face is None:
        return
    pts = [tuple(float(face[str(base+i)]) for base in (10, 20, 30)) for i in range(4)]
    if pts[2] == pts[3]:
        pts.pop()
    if len(set(pts)) >= 3:
        layers[face['8']].append(pts)

face = None
for key, value in zip(raw[::2], raw[1::2]):
    key, value = key.strip(), value.strip()
    if key == '0':
        add_face(face)
        face = {} if value == '3DFACE' else None
    elif face is not None:
        face[key] = value
add_face(face)

pts = [p for faces in layers.values() for f in faces for p in f]
lo = [min(p[i] for p in pts) for i in range(3)]
hi = [max(p[i] for p in pts) for i in range(3)]
mid = [(l+h)/2 for l, h in zip(lo, hi)]
length = hi[1]-lo[1]
# Original model nose is +Y. Rotate it to +X and centre on its bounding box.
# The same orthographic framing leaves ~10% margin at each nose/tail end.
def orient(p):
    x,y,z = [p[i] - mid[i] for i in range(3)]
    return (y*2.2/length, -x*2.2/length, z*2.2/length)

bpy.ops.wm.read_factory_settings(use_empty=True)
def material(key):
    k = key.lower()
    if name == 'nial':
        if 'black' in k:
            color = (.018,.025,.055)
        elif 'window' in k or 'windeko' in k:
            color = (.06,.19,.42) if 'dark' not in k else (.025,.07,.15)
        elif 'wingtip' in k or 'gun' in k or 'wingframe' in k:
            color = (.19,.21,.38)
        elif 'wing' in k:
            color = (.22,.23,.49)
        elif 'deko' in k:
            color = (.11,.18,.38)
        else:
            color = (.14,.16,.35)
    else:
        if 'black' in k:
            color = (.018,.024,.021)
        elif 'windows' in k:
            color = (.09,.30,.12)
        elif 'backfins' in k:
            color = (.48,.045,.02)
        elif 'green' in k:
            color = (.075,.25,.06)
        elif 'gun' in k:
            color = (.23,.25,.24)
        else:
            color = (.36,.38,.35)
    m = bpy.data.materials.new(key)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = .25
    b.inputs['Roughness'].default_value = .46
    return m

for key, faces in layers.items():
    vertices, lookup, indices = [], {}, []
    for f in faces:
        idx = []
        for p in f:
            p = tuple(round(v, 7) for v in orient(p))
            if p not in lookup:
                lookup[p] = len(vertices)
                vertices.append(p)
            idx.append(lookup[p])
        if len(set(idx)) >= 3:
            indices.append(list(dict.fromkeys(idx)))
    mesh = bpy.data.meshes.new(key)
    mesh.from_pydata(vertices,[],indices)
    mesh.validate()
    mesh.update()
    ob = bpy.data.objects.new(key,mesh)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(material(key))
    for poly in mesh.polygons:
        poly.use_smooth = not key.lower().startswith(('wing0','backfins'))

scene=bpy.context.scene
bpy.ops.object.camera_add(location=(0,0,6))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.8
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
scene.view_settings.exposure=-.65
scene.render.engine='CYCLES' 
scene.cycles.samples=48
scene.cycles.use_denoising=False
scene.render.resolution_x=256
scene.render.resolution_y=256
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
out=Path(__file__).resolve().parents[1]/'public'/'ships'
scene.render.filepath=str(out/f'{name}-kane-top.png')
if len(args) == 4 and args[2] == '--roll-dir':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from render_roll_frames import render_roll_frames
    render_roll_frames(scene, args[3])
else:
    bpy.ops.render.render(write_still=True)
print('Original bounds', lo, hi)
print('Rendered PNG only:',scene.render.filepath)
