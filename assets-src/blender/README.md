# Blender sources

Original models, built by script in Blender 5.3 (via the Blender MCP) so they can be regenerated and tweaked.

| File | What |
|---|---|
| `build_ridge_4x4.py` | Original Ridge wagon for Highland Drive with independent wheel pivots and vertex colours |
| `lowpoly_kit.py` | Shared helpers: 16-colour palette swatch material, lathe/loft/box/cylinder builders, flat shading |
| `build_mk1_dart.py` | Mk1 Dart missile → `public/assets/models/mk1-dart.glb` |
| `build_launcher_01.py` | Towed rail launcher → `public/assets/models/launcher-01.glb` |
| `build_terrain_island_01.py` | Island 01 terrain (2 km, 5 m grid) — sculpt by hand afterwards if you like |
| `export_heightmap.py` | Terrain → `public/assets/terrain/island-01.{json,u16}` + saves `../island-01.blend` |
| `build_scatter_01.py` | Trees + rock → `public/assets/models/scatter-01.glb` and `../scatter-01.blend` (non-destructive: own temp scene; run it on its own) |
| `export_glb.py` | Rebuilds both models and exports both GLBs + saves the `.blend` files |
| `../mk1-dart.blend`, `../launcher-01.blend` | Saved working files |

Rebuild the base models from Blender's Python console (or the MCP `execute_blender_code` tool):

```python
P = "<repo>/assets-src/blender/"
exec(open(P + "export_glb.py").read())
```

## New Shepard exterior

Use a clean Blender process from the repository root. The script builds and exports both vehicle sections. The [visual reference notes](../../docs/specs/new-shepard-art.md) cover authorship, relative dimensions and limitations.

```powershell
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_new_shepard.py
npm test -- src/render/civil/art.test.ts
```

## Wind Pass

After exporting base models, run the following from the repository root with a fresh Blender process. Tested with Blender 5.3.1 in background mode.

```powershell
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_range_art.py
```

This final art pass writes `tomahawk.glb`, `launcher-01.glb` and `range-apron.glb` to `public/assets/models`. The script builds from project sources and keeps the named nodes used in animation. Run `npm test -- src/render/missile/range-art.test.ts` to check the models after export.

## Highland Drive

Run `blender --background --factory-startup --python assets-src/blender/build_ridge_4x4.py` from the project root. This writes `public/assets/models/ridge-4x4.glb`. Use a fresh background process since the script resets the scene.

After rebuilding vegetation from `build_vegetation_01.py`, use a separate temporary output file for the WebP pass. Run this once on the original Blender export to avoid repeated lossy encodes.

```powershell
$vegetation = 'public/assets/models/vegetation-01.glb'
$tempModel = Join-Path $env:TEMP ("vegetation-" + [guid]::NewGuid() + ".glb")
npx.cmd --yes @gltf-transform/cli@4.5.1 webp $vegetation $tempModel --quality 88
if ($LASTEXITCODE -eq 0) { Copy-Item -LiteralPath $tempModel -Destination $vegetation }
```

Run `npm run build` to generate the gzip companions for production. Keep the ordinary GLBs for development and fallback.

Conventions (see `docs/specs/asset-pipeline.md`): meters, Blender +Z up with the nose toward −Y,
exported as glTF +Y up / forward +Z. Missile origin = centre of mass; launcher origin = ground contact.
