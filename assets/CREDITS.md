# Asset credits

## Campaign release register

See the [76-file Basic audit](../docs/specs/asset-review.md) for archive-specific checks, embedded content, voice provenance, authorizations still to document and release decisions.

The Vite production inventory includes eight packed GLBs. Project-authored scenery uses scanned materials from [Poly Haven under CC0 1.0](https://polyhaven.com/license). The linked ledgers identify artists and source pages. The earlier inventory below includes retired assets retained locally.

| Delivered media | Provenance and modifications | Source record |
|---|---|---|
| campaign-fleet.glb.pack | Five original Blender exteriors. The builder imports no manufacturer models or photos. | [Builder](../assets-src/blender/build_campaign.py), [scene](../assets-src/campaign-fleet.blend) |
| launcher-01.glb.pack, range-apron.glb.pack, course-01.glb.pack | Original launcher, range, targets, vehicles and structures | [Launcher](../assets-src/blender/build_launcher_01.py), [range](../assets-src/blender/build_range_art.py), [course](../assets-src/blender/build_course_01.py), [maintenance bay](../assets-src/blender/course_maintenance.py) |
| city.glb.pack | Original metric district buildings, props and pedestrians, with seven distance variants | [Blender script](../assets-src/blender/build_city.py), [art notes](../docs/specs/city-art.md) |
| civilian-01.glb.pack and nine rural maps | Project village meshes, procedural wear and eight Poly Haven sets | [Materials](../docs/rural-assets.md), [source checksums](../assets-src/rural/sources.json) |
| vegetation-01.glb.pack and two woodland PNGs | Compact woodland with nine embedded images from the earlier vegetation pipeline. The separate canopy PNGs use later woodland bakes. | [Compact builder](../assets-src/blender/build_vegetation_01.py), [canopy ledger](../docs/woodland-assets.md) |
| Island metadata, contact data, three outer bands and two fallback packs | Original height and mask data, reversibly encoded | [Blender scene](../assets-src/island-01.blend), [packer](../scripts/build-island.mjs) |
| Ten strata, two starters and cirques WebP | Authored relief and ten Poly Haven scan sets | [Layers and artists](../docs/geology-assets.md), [digests](../assets-src/textures/highlands/sources.sha256) |
| Three apron maps | Project weathering and markings, Dirty Concrete by Rob Tuytel, Poly Haven CC0 | [Source](https://polyhaven.com/a/dirty_concrete), [builder](../scripts/build-apron.mjs) |
| plumes.webp, particle effects and procedural materials | Original baked impact frames and shaders | [Baker](../assets-src/textures/impact/bake.mjs), [effects](../src/render/effects) |
| Flight and weather cues | Original synthesized Web Audio | [Sound synthesis](../src/game/run-audio-buffers.ts) |
| scout.glb.pack | Project Blender character and animation | [Scout builder](../assets-src/blender/build_scout.py) |
| audio/column-order.mp3 and audio/base-fallen.mp3 | Original fictional Voss speech rendered with the existing Kokoro bm_george voice and score | [Generator](../assets-src/audio/boss_radio.py), [radio calls](../docs/specs/boss-radio.md) |
| intel/end.webm | Project fortress, Voss gallery and scored finale | [Scene](../assets-src/broadcast/finale.js), [encoder](../scripts/finale.py) |
| intel/*.webm | Original fictional characters shown as generated surveillance stills on a 3D screen and original game models. | [Film source](../assets-src/broadcast/intel.js), [airfield](../assets-src/broadcast/airfield.js), [scores](../scripts/mission-sound.py) |
| intro.webm | Original generated portrait of fictional Marshal Voss on a Blender display, campaign models, original music and Kokoro bm_george synthetic speech. Arial and Segoe UI rendered into frames. See [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). No voice model is distributed. | [Scene](../assets-src/broadcast/sequence.js), [audio](../docs/specs/broadcast-audio.md), [encoder](../scripts/intro.py), [Microsoft font FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) |
| loading.jpg and highland-horizon.jpg | Two distinct project stills from the submission artwork and preview | [Loading still](../src/game/loading.jpg), [horizon](../src/game/highland-horizon.jpg) |

### Commercial distribution review

**Partial confirmation.** The following evidence covers the 23-mission Basic build and its [submission media](../docs/specs/release-review.md). Recheck the final upload against this inventory. [CrazyGames asks for original names, assets and content](https://docs.crazygames.com/requirements/gameplay/). The publisher still needs to confirm its authority to license the game and promotional materials under the actual developer agreement.

| Material | Evidence and remaining action |
|---|---|
| Scanned surfaces | [Poly Haven](https://polyhaven.com/license) permits commercial use of its CC0 assets without attribution. This covers the listed textures, including the bark and stone in baked woodland views. All 40 local highland originals matched the recorded SHA-256 values. Rural source URLs and MD5s are recorded separately. The rural raw downloads were absent from the checked source folder. |
| Original work | The linked builders and audio scripts document project creation. Retain contributor ownership or assignment records for code, models, art, dialogue, scores, films and the five marketing files. Review the title and Grad, Tomahawk, Khorramshahr, Sejjil and Sarmat names and markings for branding or endorsement concerns. No trademark search is recorded here. |
| Generated portraits | The PNG C2PA metadata names ChatGPT, gpt-image and OpenAI. This was a metadata inspection without signature validation. [OpenAI’s individual terms](https://openai.com/policies/terms-of-use/) assign output rights to the user to the extent permitted by law. Confirm the generating account, applicable regional or business terms, rights to inputs and permission for the publisher to use the outputs. Retain the generation records and check for unintended real-person likenesses. |
| Synthetic speech | The [ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) lists Apache 2.0. The [upstream model card](https://huggingface.co/hexgrad/Kokoro-82M) discusses commercial deployment and the [voice table](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) identifies bm_george. The [offline renderer](../docs/specs/broadcast-audio.md) uses pinned inputs. Only rendered sound ships. The model license alone does not establish performer or likeness consent. Document any applicable voice restrictions or replace the voice if unresolved. |
| Text in films | The opening and finale render text into video frames. [Microsoft’s font FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) permits rasterized captions with Windows-supplied fonts subject to application terms. Verify licensed Windows and authoring tools. Keep font files out of the upload. |
| Revised radio encoder | Both December 19 calls were encoded with the independently installed FFmpeg 9.0.2 essentials build from [imageio-ffmpeg](https://pypi.org/project/imageio-ffmpeg/), matching the executable in the verified wheel. Executable SHA-256 `3256173F3F8BFFD7DF12227C68ADF68025EDB1832273A9530688A7BB1ED8EDEC`. No encoder is shipped. |
| Historical encoding tools | [Ansys Student](https://www.ansys.com/academic/students/ansys-student) limits its student product to educational use. The third-party FFmpeg 8.0.0 tool in its installation includes a separate LGPLv3 license and reports LGPLv3 or later. The media streams match its library versions, without establishing the executable path. No encoder, solver or solver output was found in the game. See [evidence and limits](../docs/specs/asset-review.md). |
| Updated portal previews | Original gameplay captured from the 22-mission Basic build. Source footage and finals encoded locally with imageio-ffmpeg’s standalone FFmpeg 9.0.2, AVC video only. See the [release review](../docs/specs/release-review.md). These replace the listing videos only. |

The [opening](../assets-src/broadcast/sequence.js) loads [Voss.png](../assets-src/broadcast/Voss.png), SHA-256 `e44c87c154c94ef198db980f8283a70b748a0a1331ca9719d0daade85a375d63`. The [briefings](../assets-src/broadcast/intel.js) load [commanders.png](../assets-src/broadcast/commanders.png), SHA-256 `b3dabc5f67778a6d9bd49c2f048aa0672fdeb0ea87b009cb481145e1372cd91f`.

### Loading frame provenance

Both JPEGs ship. The loading image matches `cover-landscape.jpg` byte for byte, SHA-256 `af6d60eb0e0ff6ba948846bbcd227f5e6d9ca8b3d7a40a6e9c100f034c330ad7`.

The highland-horizon.jpg source is the project's earlier silent landscape submission preview, `preview-landscape.mp4`, SHA-256 `7caedc3324e99f4346e563105596c43e954602435c06074093a302eb81dcae32`. Frame 204, counting from zero, occurs at 6.80 seconds. FFmpeg extracted that frame with Lanczos scaling and JPEG quality 3. The resulting 78,225-byte file has SHA-256 `ba785b6796bed4f7050469e181f3f92346d1ae81e2e437c2d599429d7633816d`.

### Distribution checks

- The inspected 23-mission Basic build contains 76 files including the 14-second opening, 17 mission videos, both Voss calls, two JPEGs and NOTICE.txt. No standalone font files or voice models appear in that inventory.
- NOTICE.txt includes software notices for Three.js, meshoptimizer, Rapier, fflate, Preact, Signals, Signals Core and idb-keyval. The optional [CrazyGames SDK](../docs/specs/portal.md) loads remotely only for opted-in builds.
- Production excludes Blender sources, uncompressed model copies, WX-17 upgrades, art-direction boards and external reference material.
- This register documents reviewed sources. Trademark clearance and authoring environment terms remain outside the inventory. The [FFmpeg mirror](https://github.com/FFmpeg/FFmpeg) was checked for tool provenance. [Cinetic](https://github.com/Leonxlnx/cinetic) was reviewed as a reference only. No Cinetic code or recordings were imported. An older local FFmpeg executable resides under an ANSYS Student installation. See the encoder records above. No ANSYS software ships in the build.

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
