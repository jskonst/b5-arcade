"""Re-render the published Zephyr GLB with directional lighting. No mesh changes.

Usage:
    blender -b --disable-autoexec -t 4 -P tools/render_raider_zephyr.py -- [ships-dir]

The input and output assets remain CC BY-NC-SA 4.0; see raider-zephyr.LICENSE.md.
"""
import bpy
import sys
from pathlib import Path

args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
ships = Path(args[0]).resolve() if args else Path(__file__).resolve().parents[1] / 'public/ships'
roll_dir = Path(args[1]).resolve() if len(args) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ships/'raider-zephyr.glb'))

# Ambient occlusion emphasizes grooves/contact shadows even in a small sprite.
# It affects only this render, not the original GLB's material.
for material in bpy.data.materials:
    if material.name.startswith('Preview bronze') and material.use_nodes:
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        surface = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        ao = nodes.new('ShaderNodeAmbientOcclusion')
        ao.inputs['Color'].default_value = surface.inputs['Base Color'].default_value
        ao.inputs['Distance'].default_value = .10
        links.new(ao.outputs['Color'], surface.inputs['Base Color'])

scene = bpy.context.scene
bpy.ops.object.camera_add(location=(0, 0, 6))
cam = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.8
cam.rotation_euler = (0, 0, 0)
scene.camera = cam

# Grazing, warm key brings out the raised center and panel edges.
# Soft blue fill is weak enough to preserve directional self-shadow.
for loc, energy, size, color in [
    ((2.5, -4.5, 1.9), 920, .75, (1.0, .90, .78)),
    ((-3.0, 2.0, 3.0), 110, 4.0, (.58, .77, 1.0)),
    ((1.0, 3.0, 1.5), 45, 2.0, (1.0, .80, .55)),
]:
    bpy.ops.object.light_add(type='AREA', location=loc)
    light = bpy.context.object
    light.data.energy = energy
    light.data.size = size
    light.data.color = color
    light.rotation_euler = (-light.location).to_track_quat('-Z', 'Y').to_euler()
world = bpy.data.worlds.new('Deep space ambience')
world.use_nodes = True
world.node_tree.nodes.get('Background').inputs['Color'].default_value = (.20, .25, .35, 1.0)
world.node_tree.nodes.get('Background').inputs['Strength'].default_value = .18
scene.world = world
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = -.10
scene.render.engine = 'CYCLES'
scene.cycles.samples = 64
scene.cycles.use_denoising = False
scene.render.resolution_x = 720
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(ships/'raider-zephyr-hi.png')
bpy.ops.render.render(write_still=True)
print('Resample raider-zephyr-hi.png to 256x256 with Lanczos to obtain raider-zephyr-top.png.')

if roll_dir is not None:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from render_roll_frames import render_roll_frames
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    render_roll_frames(scene, roll_dir)
