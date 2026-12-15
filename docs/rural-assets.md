# Rural architecture and road materials

## Scope

The 24 existing civilian districts retain their coordinates, building anchors, road centre lines, turbine hub positions, activation distance and deterministic motion. Access lanes now bend into farmyards, and paths meet the street from individual properties. Only decorative meshes use the new layouts. Road triangles continue to intersect the same heightfield cells and diagonals as before. None of these objects are collision surfaces.

The architecture references the shallow hills of the Jura. The [CAUE survey of rural architecture](https://www.champagnolenozeroyjura.fr/fileadmin/user_upload/URBANISME/CNJ_CAUE_-_Approche_Architecturale_2025-1.pdf#page=69) informed the choice of pale mineral plaster, warm clay tiles and timber gables. The [regional dry-stone wall inventory](https://www.habiternosterritoires-bfc.fr/dossiers-thematiques-pierres-seches-du-jura%2C160.htm?fiche_num_1=3) informed the pasture divisions. These are photographic references only.

## Original work

- [Editable Blender library](../assets-src/rural/Valley.blend) contains the meshes arranged for inspection with the three material atlases packed in the file. The turbine and rotor share a hub in this view. Use material preview and inspect above Z = 0 to exclude the buried foundation skirts.
- [Blender authoring script](../assets-src/blender/build_civilian_01.py) builds ClayHouse, SlateHouse, Cottage, Farmhouse, Manor, Shop, GrainStore, Barn, Shed, Byre, ClockTower, GardenWall, SplitRail, Lamp, Utility and Bridge. Turbine and Rotor retain the original project geometries. The local course mesh primitives supply cross-sections, winding correction and corner colors.
- Each architectural face receives world-scaled planar UVs split at tile seams. The 3072 × 3072 color, tangent-space normal and packed occlusion, roughness and metallic atlases have a 48 pixel wrapped gutter per swatch. Glass, metal and painted trim use original material swatches. The 18 single-primitive nodes in [civilian-01.glb](../public/assets/models/civilian-01.glb) contain geometry and vertex tints. The game loads the maps separately.
- [Material preparation](../assets-src/rural/materials.py) generates worn paint, patched gravel margins, hairline cracks, wheel wear and encroaching grass over the road sources. The access lane and track maps repeat over 27 metres. Village materials use all three maps. The shared course approaches use the asphalt color only. Vegetation instances borrow the active island library. The woodland and crop boundary queries come from [terrain-countryside.ts](../src/render/environment/terrain-countryside.ts).
- The renderer uses [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) and [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) for the architectural kit. No shader patches, new libraries or external network calls are needed during play.

## Third-party material manifest

All eight source sets are [Poly Haven CC0 assets](https://polyhaven.com/en/license). The [download ledger](../assets-src/rural/sources.json) identifies each original artist, map URL and MD5 supplied by the asset provider. Each set contributes diffuse color, OpenGL normal and ARM maps at 2K, with a 4K master for the asphalt diffuse.

| Source | Creator | Use |
|---|---|---|
| [Roof 09](https://polyhaven.com/a/roof_09) | Rob Tuytel | Clay covering |
| [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) | Rob Tuytel | Slate covering |
| [Rustic Stone Wall](https://polyhaven.com/a/rustic_stone_wall) | Dimitrios Savva | Limestone courses, foundations, garden walls |
| [White Plaster Rough 02](https://polyhaven.com/a/white_plaster_rough_02) | Rob Tuytel | Render and whitewash |
| [Brown Planks 05](https://polyhaven.com/a/brown_planks_05) | Rob Tuytel | Timber gables, barns, posts |
| [Brick Wall 001](https://polyhaven.com/a/brick_wall_001) | Dimitrios Savva and Rob Tuytel | Chimney stacks |
| [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) | Amal Kumar | Main lane |
| [Gravel Road](https://polyhaven.com/a/gravel_road) | Amal Kumar | Wheel tracks, driveways and shoulders |

## Reproduction

Run these commands from the repository root in PowerShell 7 with Blender 5.3 and Python 3, Pillow and NumPy available. The first script retrieves the masters into the temporary highland-rural folder, verifies them against the Poly Haven API checksums and refreshes the ledger. The committed runtime maps and Blender file work offline. Regeneration replaces the generated blend and GLB, so preserve manual edits separately.

```powershell
& ./assets-src/rural/sources.ps1
python assets-src/rural/materials.py
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup -t 2 --python-exit-code 1 --python assets-src/blender/build_civilian_01.py
npx vitest run src/render/environment/civilian-scenery.test.ts src/render/environment/course-view.test.ts
```

## Limitations

These are exterior models. Windows use shaded, glossy opaque panes. Small masonry crossings carry the existing access lanes over the verge and do not add water or alter the terrain profile. Settlement spacing still follows the existing course. Roof variants, drives, hedges and yards soften the regularity of the underlying plots. At very low altitude, hillside driveways can meet stair landings imperfectly.
