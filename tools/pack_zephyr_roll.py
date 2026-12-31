"""Pack shaded Zephyr rendering, maintaining the exact legacy base silhouette.

Usage: python tools/pack_zephyr_roll.py <ships-dir> <roll-frames-dir>
Depends on Pillow. Render the inputs with tools/render_raider_zephyr.py first.
"""
import sys
import subprocess
from pathlib import Path
from PIL import Image, ImageChops

ships, frames = map(Path, sys.argv[1:])
top = ships / 'raider-zephyr-top.png'
with Image.open(top) as previous, Image.open(ships / 'raider-zephyr-hi.png') as source:
    previous = previous.convert('RGBA')
    rendered = source.convert('RGBA').resize(previous.size, Image.Resampling.LANCZOS)
    legacy_mask = previous.getchannel('A')
    rendered_mask = rendered.getchannel('A')
    # Preserve the established game silhouette and only replace its shading.
    # Where the downsampled render is transparent, keep the old edge RGB.
    new = Image.composite(rendered, previous, rendered_mask.point(lambda a: 255 if a else 0))
    new.putalpha(legacy_mask)
    assert ImageChops.difference(new.getchannel('A'), legacy_mask).getbbox() is None
new.save(top, optimize=True)
new.save(frames / '00.png', optimize=True)
subprocess.run([sys.executable, str(Path(__file__).with_name('pack_roll_atlas.py')), str(frames), str(ships / 'raider-zephyr-roll.webp')], check=True)
