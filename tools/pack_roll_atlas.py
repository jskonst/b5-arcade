"""Pack 16 transparent square renders into a 4x4 lossless WebP atlas.
Usage: python tools/pack_roll_atlas.py /path/to/frames public/ships/name-roll.webp
"""
import sys
from pathlib import Path
from PIL import Image

source, target = map(Path, sys.argv[1:])
with Image.open(source / '00.png') as first:
    w, h = first.size
atlas = Image.new('RGBA', (4*w, 4*h))
for i in range(16):
    with Image.open(source / f'{i:02}.png') as frame:
        assert frame.size == (w, h)
        atlas.paste(frame.convert('RGBA'), (i%4*w, i//4*h))
atlas.save(target, lossless=True, method=6)
