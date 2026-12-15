# Highland woodland library

The Blender scene at `assets-src/vegetation-02.blend` contains the editable source models in metres, with packed textures. The trees run along the X axis, their paired distant models sit behind them and the meadow and ground plants sit in front. Each object's local origin marks the ground. The runtime removes these display offsets.

## Artwork and licensing

All geometry was modelled for this project. The scripts draw the needle sprays, oak, birch and small deciduous branches, grasses, flowers and fern fronds in `assets-src/textures/woodland/{crown,meadow}.png`. Blender Cycles bakes the side and overhead views in the same folder from the corresponding meshes. These images include the bark listed below. No external trees, foliage cutouts or concept art are embedded.

| External source | Artist | Source stored in assets-src/textures/woodland | Use |
| --- | --- | --- | --- |
| [Pine Bark](https://polyhaven.com/a/pine_bark) | Dimitrios Savva | pine_bark_*_2k.jpg | Pine and spruce trunks |
| [Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01) | Charlotte Baglioni | jolcham_oak_bark_01_*_1k.jpg | Broadleaf trunks, undergrowth and fallen wood. Birch adds a pale grain variation and lenticels |
| [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | mossy_rock_*_1k.jpg | Mossy stone groups |

All three texture sets are [Poly Haven CC0 assets](https://polyhaven.com/license). Each original trio includes diffuse colour, OpenGL normal and packed ambient occlusion, roughness and metallic channels. The 1024 px runtime copies use the colour, normal and roughness channels. The distant trees use baked occlusion. The preview uses smaller diffuse textures and omits the normal and roughness maps. The source cache is verified against the asset provider's recorded MD5 digests when downloaded.

## Reproduction

Use a separate, empty Blender process. The builder removes the default objects in that process. Python needs Pillow and NumPy. Both were already available on the development machine. The repository includes the source textures for offline rebuilds. To restore missing originals, run `python assets-src/blender/woodland_sources.py` once. Rebuild from the project root in PowerShell.

```powershell
python assets-src/blender/woodland_atlas.py
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --threads 3 --python-exit-code 1 --python assets-src/blender/build_vegetation_02.py
python assets-src/blender/woodland_preview.py
python assets-src/blender/woodland_canopy.py
```

The geometry generator imports the original project's Blender mesh and bake helpers from `build_vegetation_01.py`. It writes the packed source scene and `public/assets/models/vegetation-02.glb`. The preview script extracts and remaps the small first-load GLB at `public/assets/models/vegetation-preview.glb`. Fixed seeds determine model geometry, texture strokes and world distribution. Cycles results can differ slightly on other Blender builds.

## Art direction and runtime

The [Woodland Trust pinewood photographs and species account](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/habitats/caledonian-forest-and-native-conifer-woods) and [Scots pine reference](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/scots-pine) informed the mixed stand composition and crown shapes. Professional references included [branch and leaf atlases](https://80.lv/articles/how-to-sculpt-render-desert-themed-plants-in-ue-with-lumen-nanite) and [wind and foliage normals](https://80.lv/articles/tutorial-stylized-foliage-wind-in-ue4). These are visual and technical references only.

| Node group | Base and B | C and D | E | F |
| --- | --- | --- | --- | --- |
| Tree_Pine | Lower-skirt spruce | High-crowned pine | Young spruce | Snag |
| Tree_Broadleaf | Spreading oak | Silver birch | Small deciduous tree | Snag |

The 12 branching meshes each have a matching 14-triangle model with three split upright planes and an overhead view. These remain approximations, especially when looking through a crown at a shallow angle. Ground cover includes two each of shrubs, ferns, stumps, fallen limbs and rock groups, four mixed swards, daisies and buttercups. Some flower heads, leaves and grass blades share curved cutout surfaces. The foliage colour attribute stores bend, flutter and canopy exposure in its RGB channels.

The shared land-use map governs woodland density and field boundaries. A finer soil pattern and elevation change the species mix. Young trees are more frequent around woodland margins. Ground placement samples the existing surface and preserves the course, civilian site, road and tree clearance checks. Plants are scenery only. No collision shapes, interaction rules or world heights are authored here.

The preview draws baked trees at all distances. After the main file loads, existing scatter tiles are reused and the renderer replaces their meshes. The same Three.js node materials support both renderer backends. The vegetation group exposes `userData.woodlandReady` when the detailed library is active.

## High-flight groves

The canopy script composites the Blender overhead bakes into two mixed woodland crowns at `public/assets/textures/woodland/{upland,lowland}.png`. These original composites use the sources credited above. Above 180 m local clearance, the highland renderer gradually brings in instanced clusters aligned to the local slope and the same forest mask. The clusters represent aggregate crowns as individual trees thin with distance. Their footprint is approximate and may soften road margins from high altitude.

The village aliases Garden_B, Garden_C and Garden_E resolve to full broadleaf geometry after loading and to the matching baked crown in the preview. In the meadow, vegetation height and thinning distance follow fixed patches. Coverage fades unevenly as the camera moves. Shrub banks follow tighter local habitat thresholds.
