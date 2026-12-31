"""Render a full longitudinal rotation to 16 PNG frames, using the existing scene.
Run inside Blender from one of the source render scripts. Frame 0 is the
unchanged top image. Pack the images with tools/pack_roll_atlas.py.
"""
import math
from pathlib import Path
from mathutils import Matrix
import bpy

ROLL_FRAMES = 16

def render_roll_frames(scene, directory):
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    objects = [o for o in scene.objects if o.type == 'MESH']
    original = {o: o.matrix_world.copy() for o in objects}
    # Orthographic camera and lighting stay fixed. Only the ship rotates.
    scene.cycles.samples = 24
    for i in range(ROLL_FRAMES):
        rotation = Matrix.Rotation(i * 2 * math.pi / ROLL_FRAMES, 4, 'X')
        for ob in objects:
            ob.matrix_world = rotation @ original[ob]
        bpy.context.view_layer.update()
        scene.render.filepath = str(directory / f'{i:02}.png')
        bpy.ops.render.render(write_still=True)
    for ob in objects:
        ob.matrix_world = original[ob]
