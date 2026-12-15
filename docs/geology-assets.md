# Highland terrain and geology

## Source manifest

The 10 material sets below come from [Poly Haven](https://polyhaven.com/license) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The credits identify the source artists. Each set includes diffuse colour, a tangent-space OpenGL normal, an ARM map supplying ambient occlusion and roughness, and displacement. The source resolutions below list those four files in that order.

| Layer | Material and source | Artists | Resolution | Use |
| --- | --- | --- | --- | --- |
| 0 | [Grass Ground](https://polyhaven.com/a/grass_ground) | Charlotte Baglioni | 4K, 1K, 1K, 1K | Living pasture |
| 1 | [Sparse Grass](https://polyhaven.com/a/sparse_grass) | Amal Kumar | 2K, 2K, 1K, 1K | Straw and sparse turf |
| 2 | [Forest Leaves 03](https://polyhaven.com/a/forest_leaves_03) | Rob Tuytel and Dimitrios Savva | 2K, 2K, 1K, 1K | Fallen leaves |
| 3 | [Farm Soil](https://polyhaven.com/a/farm_soil) | Amal Kumar | 1K throughout | Damp earth and cultivated soil |
| 4 | [River Small Rocks](https://polyhaven.com/a/river_small_rocks) | Rob Tuytel and Rico Cilliers | 1K throughout | Shingle, pebbles and scree |
| 5 | [Rock Face](https://polyhaven.com/a/rock_face) | Greg Zaal and Dario Barresi | 2K, 1K, 1K, 1K | Triplanar stone |
| 6 | [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | 1K throughout | Moist understory and banks |
| 7 | [Snow 02](https://polyhaven.com/a/snow_02) | Rob Tuytel | 1K throughout | Summit frost |
| 8 | [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | Rob Tuytel | 1K throughout | Larger meadow patches |
| 9 | [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02) | Rob Tuytel | 1K throughout | Exposed ridges and rubble |

The [SHA-256 manifest](../assets-src/textures/highlands/sources.sha256) pins all 40 source URLs and files. The original six diffuse and normal files from layers 7–9 remain in assets-src/textures. The other 34 are in assets-src/textures/highlands. The WEBP files in public/assets/textures/terrain/highlands are processed derivatives. The cirques, land-use functions, fields, shading and Blender assembly are original work for this project. No external heightfields, landscape meshes or photographic backgrounds were inserted.

## Editing and rebuilding

Run from the project root. The build used Python 3.13, NumPy 2.3.3, Pillow 11.3.0, requests 2.32.5 and Blender 5.3.1. No new runtime dependency is necessary.

~~~powershell
python scripts/build-highland-materials.py
python scripts/build-highland-relief.py
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' -b --factory-startup --python-exit-code 1 -P assets-src/blender/build_highland_terrain.py
~~~

The first script verifies local scans and downloads missing files from the pinned locations. It calibrates linear reflectance using the editable PALETTE table, normalises displacement and packs six independently filtered panels per layer. Each 1024-pixel panel has one purpose. They hold albedo, roughness, X normal, Y normal, occlusion and height. Greyscale data panes prevent colour subsampling from mixing scalar channels. The atlas loader reconstructs two GPU arrays and updates them in place. A 128-pixel starter set and a 192-pixel relief preview together transfer 382,642 bytes. Full textures including previews total 25,006,664 bytes. Both high-resolution GPU arrays allocate their final dimensions immediately. The two arrays alone use about 107 MiB including mipmaps, plus the source buffers and relief.

The second script constructs a periodic 24.576 km relief from folded ridges, D8 flow routing, channel incision and iterative talus redistribution. It saves the original [16-bit elevation guide](../assets-src/terrain/highlands/cirques-height.png) in units of 1/16 metre. The two runtime cirque maps store height, two slope components and a multiscale cavity value.

The final command rebuilds [cirques.blend](../assets-src/terrain/highlands/cirques.blend). Save any hand edits under a separate name before rebuilding. The first Blender scene is a 1:100 displaced preview of the mountain field. The second has ten individually editable material assets with linked source images. Keep the relative directory layout intact. The game reads the generated maps. Changes made only in Blender stay in the authoring file.

## Art direction and boundaries

[Triglav National Park photography](https://www.tnp.si/media/5070/casopis_tnp_poletje_2024_3.pdf) informed the broken limestone and wooded lower slopes. [Inria’s terrain synthesis paper](https://www-sop.inria.fr/reves/Basilic/2024/TGSC24/Analytical_Terrains_EG.pdf) provided context on slope transport and channel erosion. [Epic’s material guidance](https://dev.epicgames.com/documentation/unreal-engine/landscape-material-expressions-in-unreal-engine) informed the use of convex height blends to preserve coverage in cavities. These references supplied no code or game assets.

The original terrain and collision mesh remain authoritative. The terrain shader uses the existing flow, deposition and splat data and adds analytical field boundaries, crop rows, woodland cover and material variation at multiple scales. The low graphics path retains the vertex palette. In the physical sky path the outer range samples fixed world coordinates on 128 radial strips. It draws behind the playable terrain without writing depth. The two most distant profiles remain on the sky dome. The outer geometry is decorative and periodic, so very long flights may reveal similar formations. Surface shading cannot remove the flat silhouettes of the original playable grid.
