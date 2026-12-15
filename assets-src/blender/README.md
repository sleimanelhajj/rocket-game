# Blender sources

Original models, built by script in Blender 5.3 (via the Blender MCP) so they can be regenerated and tweaked.

| File | What |
|---|---|
| `lowpoly_kit.py` | Shared helpers: 16-colour palette swatch material, lathe/loft/box/cylinder builders, flat shading |
| `build_launcher_01.py` | Towed rail launcher → `public/assets/models/launcher-01.glb` |
| `build_terrain_island_01.py` | Island 01 terrain (2 km, 5 m grid) — sculpt by hand afterwards if you like |
| `export_heightmap.py` | Terrain → `public/assets/terrain/island-01.{json,u16}` + saves `../island-01.blend` |
| `build_scatter_01.py` | Trees + rock → `public/assets/models/scatter-01.glb` and `../scatter-01.blend` (non-destructive: own temp scene; run it on its own) |
| `export_glb.py` | Legacy base launcher export for authoring only |

## Distance Run

Use Blender 5.3.1 from a clean process at the repository root. The editable scene `assets-src/distance-hero.blend` uses relative links to `textures/distance-hero/`. Keep them together. Repainting requires Python with NumPy and Pillow. Skip the first line to keep hand edits to the source images.

```powershell
python assets-src/blender/paint_hero.py
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_distance_hero.py
```

The build regenerates the editable scene and replaces the existing player GLB at the original path. Save manual geometry revisions separately before running it again. See [geometry](../../docs/specs/distance-hero.md) and [materials](../../docs/specs/hero-materials.md).

The separate yard script writes only the launcher and apron. Test both after export.

```powershell
blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_range_art.py
npm test -- src/render/missile
```

## Vegetation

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
