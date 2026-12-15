# Highland environment · Phase 2

Local art review on `environment/highland-streaming`, based on `bb67f16`. Distance Run is the only mode. This pass preserves the original authored field, gameplay, scoring, camera, vehicle artwork, effects, controls, sound, lighting and user interface. The added geometry is decorative. The coast follows the original sea level. It does not create new crossings through the playable course.

## Asset register

| Group | Editable sources and reproduction | Rights and use |
| --- | --- | --- |
| Relief and surface | [Geology manifest](geology-assets.md) and [Blender scene](../assets-src/terrain/highlands/cirques.blend) | Original eroded outer relief, ten CC0 scan sets listed separately with channels and authors |
| Woodland, canopy and ground cover | [Woodland manifest](woodland-assets.md) and [Blender models](../assets-src/vegetation-02.blend) | Original models and generated canopy textures, three CC0 scan sets |
| Farms, houses, walls, roads and props | [Rural manifest](rural-assets.md) and [Blender library](../assets-src/rural/Valley.blend) | Original models, eight CC0 scan sets, author and file records in the manifest |
| Concrete | [Source maps](../assets-src/highlands/concrete) and [builder](../scripts/build-apron.mjs) | Rob Tuytel, [Dirty Concrete](https://polyhaven.com/a/dirty_concrete), [CC0 1.0](https://polyhaven.com/license). The weathering, tyre marks and joint masks are original |
| Flowering verge, wet shingle and reeds | [Procedural geometry](../src/render/environment/verge.ts) | Original instanced mesh generation, vertex colour and deterministic scattering |
| Water | [Water shader](../src/render/materials/material-factory.ts) and [parameters](../src/config/ocean.ts) | Original local material changes using existing depth, wave and weather data |
| Contact and sediment | [Source data](../public/assets/terrain) and [packer](../scripts/build-island.mjs) | Reversible encoding of the repository's existing Island 01, with separately delivered deposition masks |
| Visual target | [Board and prompt](../assets-src/highlands/art-direction.md) | Created with built-in imagegen for reference. No generated photograph appears in the runtime environment |

The pre-existing assets and their licenses remain in place. No new engine, runtime package, model download service or third-party map was introduced.

### Concrete source checksums

The original JPEGs were checked against [Poly Haven's file manifest](https://api.polyhaven.com/files/dirty_concrete). Rebuild from the repository root with `node scripts/build-apron.mjs <offline-tools-folder>`, using the same offline Sharp 0.34.5 setup as the existing startup artwork script. Diffuse, displacement and occlusion contribute to aggregate colour. The OpenGL normal XY and roughness occupy the relief image. The generated third map carries slab cracks, tread wear and edge dirt.

| File | Resolution | Provider MD5 |
| --- | --- | --- |
| Diffuse.jpg | 4096 | 050f153f03f1da892d435f8035813dc2 |
| nor_gl.jpg | 2048 | 7ae7d791c6750752441ec50e8ec38189 |
| arm.jpg | 2048 | 59c1a6bcafa290717f8ddb942a7e9d3e |
| Displacement.jpg | 2048 | 20bb55fa68547519f8acef8d5b9a1908 |

## Loading and coverage

Run `node scripts/build-island.mjs` after changing the source height or mask files. The 844,891-byte contact file stores all native height and flow samples, the original metadata and the nearest 80 cells of deposition around the pad. The first two channels must be complete before course construction so downloads cannot affect grading, collisions or object placement. A byte-for-byte regression compares the decoded floats with the original source. Browsers without gzip stream support retain the original loader.

In the small island view, the first detailed geometry covers tiles touching the 500 m neighbourhood. In the 200 km course, tiles are 2 km wide and the native contact radius is 1,300 m. A single coarse overview fills the horizon. Each arriving tile retires only its own cells from the overview. The distance queue builds up to six uncached meshes per frame after initial contact coverage, even while stationary. Previously loaded geometry can be reattached without waiting for this limit. After the starter pass, the ordinary view-distance, hysteresis and eviction limits apply.

Three optional concentric erosion patches end at 220 cells, 420 cells and the outer boundary. They are 25,787, 57,191 and 65,346 compressed bytes. A failed transfer is retried once after the other rings. The graphics loader keeps the preview trees and texture arrays if their refinements fail. The small combined mountain and terrain atlas is 382,642 bytes, followed by high-resolution map pairs. WebGL2 must finish compilation before the initial material is replaced. Otherwise the parallel shader compiler can keep polling a deleted program. The low preset retains its vertex-colour terrain path.

## Production references

The [Allgäu panorama](https://www.mlenny.com/photography/allgau-bavarian-alps-summer-panorama-green-mountain-ranges-germany/), Jura field photography listed in the rural manifest and the Triglav reference listed in the geology manifest informed the proportions of pasture, forest and limestone. The [photogrammetry forest breakdown](https://80.lv/articles/creating-a-forest-biome-with-photogrammetry), [Blender point distribution](https://docs.blender.org/manual/en/5.1/modeling/geometry_nodes/point/distribute_points_on_faces.html), [erosion outputs](https://help.world-machine.com/topic/device-erosion/), [terrain layer reference](https://docs.unity.com/en-us/engine/6000.6/manual/creating-environments/script-terrain/terrain-textures/class-terrain-layer) and [Afterlight article](https://developers.openai.com/blog/building-afterlight-with-astra) informed the placement, local shading and matched-camera review. No example meshes, scenes, photographs or shader source were copied.

The renderer uses the existing [Three.js](https://github.com/mrdoob/three.js) MIT dependency and its [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) API. [Drei](https://github.com/pmndrs/drei) uses React Three Fiber and adds unnecessary integration work here. GitHub listed no license for [nbonamy/3d](https://github.com/nbonamy/3d) during review. The supplied pmndrs/vanilla and WestLangley/THREE.Terrain repository paths returned 404. No code from these sources was imported. [ambientCG's terms](https://docs.ambientcg.com/license/) were reviewed. All newly sourced scans came from Poly Haven.

## Review process

The [capture harness](../scripts/landscape-review.mjs) inserts a review camera into an isolated local Vite session. This hook never ships in the production bundle. Use Chrome and Playwright Core. Set `ROUND_ROOT` to an exported baseline checkout for the original images, or leave it unset to review the current directory.

```powershell
node scripts/landscape-review.mjs capture <output> high 1280
$env:RATE='24'
$env:RECORD='run'
node scripts/landscape-review.mjs capture <run-frames> high 1152
$env:RECORD='fly'
node scripts/landscape-review.mjs capture <fly-frames> high 1280
Remove-Item Env:RECORD
```

Encode each numbered JPEG sequence with FFmpeg at 24 fps, H.264, CRF 17 and yuv420p. Put `fly.mp4`, `run.mp4`, the concept board as `reference.png` and the `before` and `final` image folders next to a copy of [the gallery](../scripts/landscape-gallery.html) named `index.html`. The films are silent fixed-step captures and do not measure real-time frame rate. The continuous run uses normal input. The aerial tour uses only the review harness.

Use `node scripts/review-stream.mjs http://127.0.0.1:5188/ webgpu <output>` against a production preview and repeat with `webgl`. The test holds back outer transfers through a complete run, releases them, checks all surface bands and texture upgrades, then completes a second run.

## Review findings

1. The foundation pass added layered terrain, distant geometric relief, Blender vegetation, village design and a full PBR scan library. The first images showed a brown palette, flat grass and sparse yards.
2. Composition added planted verges, walls, cables, weathered paving, agricultural colour variation and a separate aerial canopy. The independent review found obvious foliage planes in front of homes, dark circular aerial clusters and near-white water.
3. The realism pass moved saplings away from façades, changed their geometry, broke up canopy silhouettes, softened reflections, rebuilt stone normals and refined the stems and petals. Frustum cells for grass and a staggered hedge transition at 1–1.18 km reduce unnecessary work.

Remaining limitations include repeated distant vegetation shapes, some visible grass thinning, periodic outer relief, planar crowns at oblique angles and abrupt terrain profiles dictated by the original collision grid. Decorative outlying ridges have no collision surfaces. The coast uses the original water level. New rivers and lakes were omitted to preserve the playable surface. The shader arrays and instanced foliage remain demanding at High quality.

## Local verification · 2026-12-15

All 919 tests, TypeScript, ESLint and the production build passed. The build still reports the Three.js renderer chunk size advisory. Both renderers completed a production run while detailed textures, the full woodland model and a sediment band were deliberately delayed. A retry of the run completed after all three bands, the detailed vegetation and all ten terrain layers arrived. The independent camera positions and ground-height probes in the original and final captures matched.

Frame pacing remains the main constraint. At 1152 × 648, the stationary pad in headless Chrome reached about 12 FPS on WebGPU High, 7 FPS on WebGL2 High during parallel checks, and 21 FPS on WebGPU Medium in a separate run. These short samples describe this test machine. They are not production-site timings. The videos were captured before the last foreground leaf and distant culling refinements. Use the final matched stills and local build for the current version.
