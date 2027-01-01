# Centauri Sentri — independent illustrative fan artwork

- Original procedural geometry and materials created for b5-arcade in `tools/export_sentri_original.py`. No third-party mesh, screenshot, or texture imported.
- Visual references for the fictional crescent profile and the dark plum hull, angular canopy and restrained bronze ornament: [Babylon5.sk Sentri illustration](https://www.babylon5.sk/lode/centaurska-republika-stihacka-sentri/) and [Babylon 5 Tech-Manual Sentri page](https://www.b5tech.org/centauri/centauriships/centaurifighters/sentri.html).
- This is a clearly identified approximation, not the original show CG asset or the old Nadab Göksu/Wok models. The accessible Wok listing provides a credit-only permission, but its actual archive could not be retrieved. Use the independent geometry until a rights-cleared original mesh becomes available.
- Babylon 5 and the fictional Sentri design remain the property of their respective rights holders. Unofficial noncommercial fan project.
- Length 22.25 m follows the linked reference; span is inferred from this rendered model's proportions. Hull, speed and other behavior are arcade balance choices.
- The 2027 revision retains the crescent but uses a faceted canopy and independent geometric bronze inlays. No reference bitmap is shipped. The illustrative conventional rear engine apertures were removed; the arcade uses a jetless visual treatment for Sentri.
- Art source: `sentri-original.glb`, `sentri-original-top.png`. Regenerate with the Blender script.

The roll atlas is 16 rendered poses of the same original model. Regenerate with `blender -b --disable-autoexec -t 4 -P tools/export_sentri_original.py -- --roll-dir /tmp/frames`, copy the newly rendered top PNG to `/tmp/frames/00.png`, then use `tools/pack_roll_atlas.py`.
