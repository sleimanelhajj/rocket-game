# Blender sources

Original models, built by script in Blender 5.3 (via the Blender MCP) so they can be regenerated and tweaked.

| File | What |
|---|---|
| `lowpoly_kit.py` | Shared helpers: 16-colour palette swatch material, lathe/loft/box/cylinder builders, flat shading |
| `build_mk1_dart.py` | Mk1 Dart missile → `public/assets/models/mk1-dart.glb` |
| `build_launcher_01.py` | Towed rail launcher → `public/assets/models/launcher-01.glb` |
| `build_terrain_island_01.py` | Island 01 terrain (2 km, 5 m grid) — sculpt by hand afterwards if you like |
| `export_heightmap.py` | Terrain → `public/assets/terrain/island-01.{json,u16}` + saves `../island-01.blend` |
| `build_scatter_01.py` | Trees + rock → `public/assets/models/scatter-01.glb` and `../scatter-01.blend` (non-destructive: own temp scene; run it on its own) |
| `export_glb.py` | Rebuilds both models and exports both GLBs + saves the `.blend` files |
| `../mk1-dart.blend`, `../launcher-01.blend` | Saved working files |

Rebuild everything from Blender's Python console (or the MCP `execute_blender_code` tool):

```python
P = "<repo>/assets-src/blender/"
exec(open(P + "export_glb.py").read())
```

Conventions (see `docs/specs/asset-pipeline.md`): meters, Blender +Z up with the nose toward −Y,
exported as glTF +Y up / forward +Z. Missile origin = centre of mass; launcher origin = ground contact.
