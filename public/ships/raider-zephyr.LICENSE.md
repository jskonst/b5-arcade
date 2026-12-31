# Raider Zephyr asset credit

Asset: Belt Alliance Z-109 Zephyr (Raider_Fighter_270.stl), from
[Badhaircut55's Thingiverse listing 4134929](https://www.thingiverse.com/thing:4134929).
Original model credited by the uploader to Nadab Göksu (Celestia Motherlode / Eon Graphics).
The listing identifies the upload as [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

Changes: transformed axes, normalized dimensions, assigned a bronze preview material,
converted to glTF binary, rendered and downsampled a top-view PNG for the fan game.
The resulting GLB and PNG are made available under CC BY-NC-SA 4.0, not under
any software license of the game. Do not use the assets commercially. The
upstream creator's separate grant could not be independently located.
Babylon 5 and its fictional designs belong to their respective rights holders.
This is a noncommercial, unofficial fan project.

Additional changes: directional key lighting, subtle ambient contact shadows, and
16 rendered poses for longitudinal roll animation. The geometry is unchanged.
The top view retains its previous alpha silhouette. The new
`raider-zephyr-roll.webp` is subject to the same asset licence.

To regenerate:
`blender -b --disable-autoexec -t 4 -P tools/render_raider_zephyr.py -- public/ships /tmp/zephyr-frames`
then
`python tools/pack_zephyr_roll.py public/ships /tmp/zephyr-frames`.
The original GLB is the input; the intermediate `raider-zephyr-hi.png` is not shipped.
