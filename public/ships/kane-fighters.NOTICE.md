# Nial and Frazi — credited renders only

- Babylon 5 and the fictional ship designs: © Warner Bros. and Foundation Imaging.
- Original fan-made 3D meshes: Mark Kane, 1997. Nial: `Minbfght.txt` / `minbfght.dxf`; Frazi: `Narnfght.txt` / `Narnfght.dxf`.
- Original archives (download from the author's credited mirror, retain unaltered):
  - [Nial DXF v1](https://www.ultradrive.com/files/GKane_filesMfghtDXF.zip), SHA256 `c1fdc229ec9cbf3be756f13b164473173311897d89f415a9f3f7b8e34d1df418`
  - [Frazi DXF v1](https://www.ultradrive.com/files/GKane_filesNfghtDXF.zip), SHA256 `e57b930b8406799cb9a0bac4ff0f40e8c80c8a2bf097310776bc281f439b3f21`
  - [Index and creator attribution](https://www.ultradrive.com/b5_3d_index.htm)
- The included original readme permits use of the models for non-profit pictures/animations with credits to WB, Foundation Imaging, and Mark Kane. It prohibits distributing modified versions of the model, and requires the original archive to stay unaltered. These are **not Creative Commons assets**.
- This noncommercial fan project ships **only top-down PNG pictures and 16-frame roll animation WebP atlases generated with the original geometry**, independently assigned materials, a new camera and lighting. No original archive, altered 3D mesh, textures, GLB or other original model data are included. Do not redistribute modified geometry or use these for a commercial game without further permission.
- Regenerate locally with `tools/render_kane_fighters.py` and independently obtained intact original archives. The DXF files do not contain the original texture maps; the colors in these pictures are approximations.
- Scale uses the [Nial 22 m](https://www.b5tech.org/minbari/minbariships/nial/nial.html) and [Frazi 15.8 m](https://www.b5tech.org/narn/narnships/narnfighters/frazi.html) published fan reference lengths, with spans inferred from the mesh's visible proportions, not asserted as independently canonical. Game hull and movement are balance parameters.

Roll atlases: run the same Blender scripts with `--roll-dir /tmp/frames` then `python tools/pack_roll_atlas.py /tmp/frames public/ships/<name>-kane-roll.webp` (Pillow). Frame 0 is the existing top PNG. The animation rotates the original geometry around its longitudinal axis, without distributing meshes.
