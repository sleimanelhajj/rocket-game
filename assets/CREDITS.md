# Asset credits

## Campaign release register

The Vite production inventory includes eight packed GLBs. Project-authored scenery uses scanned materials from [Poly Haven under CC0 1.0](https://polyhaven.com/license). The linked ledgers identify artists and source pages. The earlier inventory below includes retired assets retained locally.

| Delivered media | Provenance and modifications | Source record |
|---|---|---|
| campaign-fleet.glb.pack | Five original Blender exteriors. The builder imports no manufacturer models or photos. | [Builder](../assets-src/blender/build_campaign.py), [scene](../assets-src/campaign-fleet.blend) |
| launcher-01.glb.pack, range-apron.glb.pack, course-01.glb.pack | Original launcher, range, targets, vehicles and structures | [Launcher](../assets-src/blender/build_launcher_01.py), [range](../assets-src/blender/build_range_art.py), [course](../assets-src/blender/build_course_01.py) |
| city.glb.pack | Original metric district buildings, props and pedestrians, with seven distance variants | [Blender script](../assets-src/blender/build_city.py), [art notes](../docs/specs/city-art.md) |
| civilian-01.glb.pack and nine rural maps | Project village meshes, procedural wear and eight Poly Haven sets | [Materials](../docs/rural-assets.md), [source checksums](../assets-src/rural/sources.json) |
| vegetation-01.glb.pack and two woodland PNGs | Compact project woodland and original canopy art | [Woodland ledger](../docs/woodland-assets.md) |
| Island metadata, contact data, three outer bands and two fallback packs | Original height and mask data, reversibly encoded | [Blender scene](../assets-src/island-01.blend), [packer](../scripts/build-island.mjs) |
| Ten strata, two starters and cirques WebP | Authored relief and ten Poly Haven scan sets | [Layers and artists](../docs/geology-assets.md), [digests](../assets-src/textures/highlands/sources.sha256) |
| Three apron maps | Project weathering and markings, Dirty Concrete by Rob Tuytel, Poly Haven CC0 | [Source](https://polyhaven.com/a/dirty_concrete), [builder](../scripts/build-apron.mjs) |
| plumes.webp, particle effects and procedural materials | Original baked impact frames and shaders | [Baker](../assets-src/textures/impact/bake.mjs), [effects](../src/render/effects) |
| Flight and weather cues | Original synthesized Web Audio | [Sound synthesis](../src/game/run-audio-buffers.ts) |
| scout.glb.pack | Project Blender character and animation | [Scout builder](../assets-src/blender/build_scout.py) |
| audio/column-order.mp3 and audio/base-fallen.mp3 | Original fictional Voss speech rendered with the existing Kokoro bm_george voice and score | [Generator](../assets-src/audio/boss_radio.py), [radio calls](../docs/specs/boss-radio.md) |
| intel/end.webm | Project fortress, Voss gallery and scored finale | [Scene](../assets-src/broadcast/finale.js), [encoder](../scripts/finale.py) |
| intel/*.webm | Original fictional characters shown as generated surveillance stills on a 3D screen and original game models. | [Film source](../assets-src/broadcast/intel.js) |
| intro.webm | Original generated portrait of fictional Marshal Voss on a Blender display, campaign models, original music and Kokoro bm_george synthetic speech. Arial and Segoe UI rendered into frames. See [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). No voice model is distributed. | [Scene](../assets-src/broadcast/sequence.js), [audio](../docs/specs/broadcast-audio.md), [encoder](../scripts/intro.py), [Microsoft font FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) |
| loading.jpg | Project launch frame, matching the landscape cover | [Loading still](../src/game/loading.jpg) |

### Loading frame provenance

The earlier highland-horizon.jpg source is the project's silent landscape submission preview, `preview-landscape.mp4`, SHA-256 `7caedc3324e99f4346e563105596c43e954602435c06074093a302eb81dcae32`. Frame 204, counting from zero, occurs at 6.80 seconds. FFmpeg extracted that frame with Lanczos scaling and JPEG quality 3. The resulting 78,225-byte file has SHA-256 `ba785b6796bed4f7050469e181f3f92346d1ae81e2e437c2d599429d7633816d`.

### Distribution checks

- The 22-mission Basic candidate contains 75 files totalling 44,134,041 bytes including the 14-second opening, 16 mission videos, both Voss calls and NOTICE.txt.
- NOTICE.txt includes software notices for Three.js, meshoptimizer, Rapier, fflate, Preact, Signals, Signals Core and idb-keyval. The optional [CrazyGames SDK](../docs/specs/portal.md) loads remotely only for opted-in builds.
- Production excludes Blender sources, uncompressed model copies, WX-17 upgrades, art-direction boards and external reference material.
- This register documents reviewed sources. Trademark clearance and authoring environment terms remain outside the inventory. The [FFmpeg mirror](https://github.com/FFmpeg/FFmpeg) was checked for tool provenance. [Cinetic](https://github.com/Leonxlnx/cinetic) was reviewed as a reference only. No Cinetic code or recordings were imported. The local FFmpeg executable resides under an ANSYS Student installation. No ANSYS software ships in the build.

## Earlier project inventory

## 3D models

| Asset | File | Source | Author | License |
|---|---|---|---|---|
| Mk1 Dart missile | `public/assets/models/mk1-dart.glb` | Original — designed in Blender 5.3 for this project (`assets-src/blender/build_mk1_dart.py`, `assets-src/mk1-dart.blend`) | Missile Launcher project | Ours (original work) |
| Launcher 01 (towed rail launcher) | `public/assets/models/launcher-01.glb` | Original — designed in Blender 5.3 for this project (`assets-src/blender/build_launcher_01.py` with `build_range_art.py` for the current finish and detailing) | Missile Launcher project | Ours (original work) |
| Scatter props: Tree_Pine, Tree_Broadleaf, Rock_A | `public/assets/models/scatter-01.glb` | Original — designed in Blender 5.3 for this project (`assets-src/blender/build_scatter_01.py`, `assets-src/scatter-01.blend`) | Missile Launcher project | Ours (original work) |
| WX-17 and PBR texture set | `public/assets/models/tomahawk.glb` | `assets-src/distance-hero.blend`, `assets-src/blender/build_distance_hero.py` and `assets-src/textures/distance-hero/` | Missile Launcher project | Original |
| Service yard, cables and lamps | `public/assets/models/range-apron.glb` | `assets-src/blender/build_range_art.py` | Missile Launcher project | Original |
| Course and civilian scenery | `public/assets/models/course-01.glb`, `civilian-01.glb` | `assets-src/blender/build_course_01.py`, `build_civilian_01.py`, `course_*.py` | Missile Launcher project | Original |
| Near trees, far cards and grass | `public/assets/models/vegetation-01.glb` | `assets-src/blender/build_vegetation_01.py` including texture generation and Cycles views | Missile Launcher project | Original |
| Palette swatch texture (legacy exports) | — | Original, generated by `assets-src/blender/lowpoly_kit.py` | Missile Launcher project | Ours (original work) |

## Procedural scenery, effects and audio

- The Distance Run impact atlas at `public/assets/textures/impact/plumes.png` is original. Rebuild the packed volume frames with `assets-src/textures/impact/bake.mjs`.

- The original island height and material layers in `public/assets/terrain` come from the Blender terrain scripts and `scripts/erode-terrain.ts`.
- The Wind Pass concrete maps, contact masks, sky layers, probe and smoke noise are original. See `src/render/environment/{apron,highland-sky,sky-probe}.ts`, `src/render/missile/apron.ts` and `src/render/effects/cloud-tile.ts`. The terrain still uses the CC0 materials below.
- All flight cues and weather are synthesized by the project's `src/game/run-audio*.ts`. No external recordings, music or sample packs are included.
- The [visual references](../docs/specs/range-presentation.md) informed composition and colour only. The new models, generated maps and sounds use no third-party media.

## Terrain textures — Poly Haven (CC0)
Licence: CC0 1.0 (public domain, no attribution required; credited anyway). https://polyhaven.com/license

| Shipped file | Source asset | Original |
|---|---|---|
| `public/assets/textures/terrain/grass.webp` | aerial_grass_rock | https://polyhaven.com/a/aerial_grass_rock |
| `public/assets/textures/terrain/rock.webp` | aerial_rocks_02 | https://polyhaven.com/a/aerial_rocks_02 |
| `public/assets/textures/terrain/sand.webp` | coast_sand_01 | https://polyhaven.com/a/coast_sand_01 |
| `public/assets/textures/terrain/snow.webp` | snow_02 | https://polyhaven.com/a/snow_02 |
| `public/assets/textures/terrain/grass_nor.webp` | aerial_grass_rock (normal, OpenGL) | https://polyhaven.com/a/aerial_grass_rock |
| `public/assets/textures/terrain/rock_nor.webp` | aerial_rocks_02 (normal, OpenGL) | https://polyhaven.com/a/aerial_rocks_02 |
| `public/assets/textures/terrain/sand_nor.webp` | coast_sand_01 (normal, OpenGL) | https://polyhaven.com/a/coast_sand_01 |
| `public/assets/textures/terrain/snow_nor.webp` | snow_02 (normal, OpenGL) | https://polyhaven.com/a/snow_02 |

1K diffuse and `nor_gl` JPGs kept in `assets-src/textures/`; converted to WebP in Blender (diffuse q82, normals q85 as non-colour data).
