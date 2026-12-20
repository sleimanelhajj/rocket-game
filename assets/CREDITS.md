# Asset credits

## Campaign release register

The [Basic audit](../docs/specs/asset-review.md) records archive checks, voice provenance, the [publisher confirmations](../docs/specs/asset-review.md#publisher-confirmation) and [brand review](../docs/specs/asset-review.md#names-and-branding). Owner files are `assets/CREDITS.md` and `docs/specs/asset-review.md`.

The [production manifest](../scripts/runtime-delivery.ts) selects nine packed GLBs in Basic and Full and ten in standalone. Project-authored scenery uses scanned materials from [Poly Haven under CC0 1.0](https://polyhaven.com/license). The linked ledgers identify artists and source pages. The earlier inventory below includes retired assets retained locally.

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
| scout.glb.pack | Standalone only. Project Blender character and animation | [Scout builder](../assets-src/blender/build_scout.py) |
| desert-fleet.glb.pack | Project Blender exteriors for the FPV quad, Shahed-136 and MQ-9 Reaper. Uncompressed SHA-256 `5c11c0ec8b57bf57f1275013f124d2c2fe2f9a29efb13ab1d1158e161a2e7876`. | [Builder](../assets-src/blender/build_desert_fleet.py), [fleet](../docs/specs/desert-fleet.md) |
| desert-stealth.glb.pack | Project Blender exteriors for Kızılelma, X-47B and S-70 Okhotnik. Uncompressed SHA-256 `60dbb36fc42e42b9e0c0098922cde5b1728950d41e30902c67046a5226aa074d`. | [Builder](../assets-src/blender/build_desert_stealth.py), [aircraft artwork](../docs/specs/desert-stealth.md) |
| drone-runway.glb.pack | Original Blender runway and markings, shared apron textures. Uncompressed SHA-256 `ea809c801f6ca0cde9e1e2f5d46090c4435a46dbe2212226179ae91be5b2e0e8`. | [Builder](../assets-src/blender/build_drone_runway.py), [departures](../docs/specs/drone-departures.md) |
| Drone Campaign | Uses the island chapter’s existing terrain, buildings and synthesized audio. | [Chapter](../docs/specs/desert-front.md), [audio](../docs/specs/drone-sound.md) |
| audio/column-order.mp3 and audio/base-fallen.mp3 | Original fictional Voss speech rendered with the existing Kokoro bm_george voice and score | [Generator](../assets-src/audio/boss_radio.py), [radio calls](../docs/specs/boss-radio.md) |
| intel/end.webm | Project fortress, Voss gallery and scored finale | [Scene](../assets-src/broadcast/finale.js), [encoder](../scripts/finale.py) |
| intel/*.webm | Original fictional characters shown as generated surveillance stills on a 3D screen and original game models. | [Film source](../assets-src/broadcast/intel.js), [airfield](../assets-src/broadcast/airfield.js), [scores](../scripts/mission-sound.py) |
| intro.webm | Original generated portrait of fictional Marshal Voss on a Blender display, campaign models, original music and Kokoro bm_george synthetic speech. Arial and Segoe UI rendered into frames. See [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). No voice model is distributed. Revised dialogue export SHA-256 `5e1b09c0d4bae9bf9948d5da9939d43447a331212a69b8a317ab39bde414c37e`. | [Scene](../assets-src/broadcast/sequence.js), [audio](../docs/specs/broadcast-audio.md), [encoder](../scripts/intro.py), [Microsoft font FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) |
| loading.jpg and highland-horizon.jpg | Two distinct project stills from the new Sejjil scene and an earlier gameplay preview | [Loading still](../src/game/loading.jpg), [horizon](../src/game/highland-horizon.jpg) |

### Commercial distribution review

**Drone Campaign package verified locally, publisher confirmation pending.** The [listing media](../docs/specs/release-review.md) shows the island chapter. The new drone roles are fictional. Review rights to the aircraft names, depictions and promotional uses separately. [CrazyGames asks for original names, assets and content](https://docs.crazygames.com/requirements/gameplay/) and [rights to the promotional visuals](https://docs.crazygames.com/requirements/game-covers/).

| Material | Evidence and remaining action |
|---|---|
| Scanned surfaces | [Poly Haven](https://polyhaven.com/license) permits commercial use of its CC0 assets without attribution. This covers the listed textures, including the bark and stone in baked woodland views. All 40 local highland originals matched the recorded SHA-256 values. Rural source URLs and MD5s are recorded separately. The rural raw downloads were absent from the checked source folder. |
| Original work and marks | The linked builders and audio scripts document how the work was made. Keep evidence of authorship or permission for any contributor material. [NAVAIR identifies Tomahawk as a Navy mark](https://www.navair.navy.mil/node/14821). The [approved label](../docs/specs/asset-review.md#names-and-branding) is BGM-109 for CrazyGames Basic and Full. Standalone retains Tomahawk and needs separate review before public distribution. |
| Generated portraits | The PNG C2PA metadata names ChatGPT, gpt-image and OpenAI. This was a metadata inspection without signature validation. [OpenAI’s individual terms](https://openai.com/policies/terms-of-use/) assign output rights to the user to the extent permitted by law. Confirm the generating account, applicable regional or business terms, rights to inputs and permission for the publisher to use the outputs. Retain the generation records and check for unintended real-person likenesses. |
| Synthetic speech | The [ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) lists Apache 2.0. The [upstream model card](https://huggingface.co/hexgrad/Kokoro-82M) discusses commercial deployment and the [voice table](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) identifies bm_george. The [offline renderer](../docs/specs/broadcast-audio.md) uses pinned inputs. Only rendered sound ships. No preset-specific restriction was identified. Avoid claims of performer consent or endorsement. |
| Text in films | The opening and finale render text into video frames. [Microsoft’s font FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) permits rasterized captions with Windows-supplied fonts subject to application terms. Verify licensed Windows and authoring tools. Keep font files out of the upload. |
| Revised radio encoder | Both December 19 calls were encoded with the independently installed FFmpeg 9.0.2 essentials build from [imageio-ffmpeg](https://pypi.org/project/imageio-ffmpeg/), matching the executable in the verified wheel. Executable SHA-256 `3256173F3F8BFFD7DF12227C68ADF68025EDB1832273A9530688A7BB1ED8EDEC`. No encoder is shipped. |
| Historical encoding tools | [Ansys Student](https://www.ansys.com/academic/students/ansys-student) limits its student product to educational use. The third-party FFmpeg 8.0.0 tool in its installation includes a separate LGPLv3 license and reports LGPLv3 or later. The media streams match its library versions, without establishing the executable path. No encoder, solver or solver output was found in the game. See [evidence and limits](../docs/specs/asset-review.md). |
| Updated portal previews | Original gameplay captured from the 23-mission Basic branch. Final video-only AVC exports used imageio-ffmpeg’s standalone FFmpeg 9.0.2. See the [release review](../docs/specs/release-review.md). These replace the listing videos only. |

The [opening](../assets-src/broadcast/sequence.js) loads [Voss.png](../assets-src/broadcast/Voss.png), SHA-256 `e44c87c154c94ef198db980f8283a70b748a0a1331ca9719d0daade85a375d63`. The [briefings](../assets-src/broadcast/intel.js) load [commanders.png](../assets-src/broadcast/commanders.png), SHA-256 `b3dabc5f67778a6d9bd49c2f048aa0672fdeb0ea87b009cb481145e1372cd91f`.

### Loading frame provenance

Both JPEGs ship. The 1280 × 720 `loading.jpg` was rendered separately from the same scene as the landscape cover. Its 120,673 bytes match the renderer output, repository still and Basic ZIP member, SHA-256 `fc48cb4fc0f08e31c25e685099439ca79864ee477c442ddb70b2e7f40c8891bc`.

The highland-horizon.jpg source is the project's earlier silent landscape submission preview, `preview-landscape.mp4`, SHA-256 `7caedc3324e99f4346e563105596c43e954602435c06074093a302eb81dcae32`. Frame 204, counting from zero, occurs at 6.80 seconds. FFmpeg extracted that frame with Lanczos scaling and JPEG quality 3. The resulting 78,225-byte file has SHA-256 `ba785b6796bed4f7050469e181f3f92346d1ae81e2e437c2d599429d7633816d`.

### Separate listing files

The five files below belong to `release-media/submission/` outside the game ZIP. The offline renderer (`still.cjs` and `still.js`) isolates Sejjil from the project’s Blender-authored `campaign-fleet.glb`, reads `island-01.u16` and adds custom lighting and shaders. No third-party artwork was identified in the scene inputs. The three PNG masters (`master-landscape.png`, `master-portrait.png`, `master-square.png`) remain outside the upload. The JPEG exports measure 1920 × 1080, 800 × 1200 and 800 × 800 respectively.

Both silent AVC previews open with six frames of their respective cover. The edit script (`cut.cjs`) selects normal-speed gameplay at 30 fps from the 23-mission capture, showing ring bonuses, radar, headquarters, interceptor avoidance and the maintenance hangar. Landscape decoded to 559 frames at 1920 × 1080 and portrait to 557 frames at 1080 × 1620. These correspond to 553 and 551 gameplay frames plus the cover. The earlier landscape preview used to make the horizon still has a different hash.

| File | SHA-256 |
|---|---|
| cover-landscape.jpg | `8e42cad87775c34e0cfe8acb7911c1d0982a09a5d6c28d759c52e040729316c6` |
| cover-portrait.jpg | `fe768f00806a2ece64ab73d90a14820a8b9ef8fabd5aa5c6ff5ff5f008b73fc9` |
| cover-square.jpg | `1c0bf82181d7044b04d6d899158d9cf68eb8f26c0c40bbbc733e8056f35df629` |
| preview-landscape.mp4 | `5ca6fa946eeb4d23f7d8a678d62e914af3ced06d122d7b61204347608b66e40e` |
| preview-portrait.mp4 | `5ed49283bcb205b33609c345f27f22112213ab29de9f1a972215f37254ff80a1` |

### Distribution checks

- The earlier island-only Basic build contained 76 files including the 14-second opening, 17 mission videos, both Voss calls, two JPEGs and NOTICE.txt. No standalone font files or voice models appear in that inventory.
- NOTICE.txt includes software notices for Three.js, meshoptimizer, Rapier, fflate, Preact, Signals, Signals Core and idb-keyval. The optional [CrazyGames SDK](../docs/specs/portal.md) loads remotely only for opted-in builds.
- Production excludes Blender sources, uncompressed model copies, WX-17 upgrades, art-direction boards and external reference material.
- This register documents reviewed sources. Trademark clearance and authoring environment terms remain outside the inventory. The [FFmpeg mirror](https://github.com/FFmpeg/FFmpeg) was checked for tool provenance. [Cinetic](https://github.com/Leonxlnx/cinetic) was reviewed as a reference only. No Cinetic code or recordings were imported. An older local FFmpeg executable resides under an ANSYS Student installation. See the encoder records above. No ANSYS software ships in the build.

### Review history

- 2026-12-20 — Verified all three Drone Campaign Blender export hashes against the local production input paths.

- 2026-12-19 — Verified the Basic Release archive, standalone loading render, three cover exports and two silent previews. Recorded new hashes and the separate earlier horizon source.

- 2026-12-19 — Distinguished [shared GitHub references and imported software](../docs/specs/asset-review.md#from-shared-links-to-project-files). Confirmed the local production model checksum against the upstream ONNX file and the portal-only display decision.
- 2026-12-19 — Cross-checked the Airfield package, production artwork, Voss mixes, Navy mark and promotion files against the [rights record](../docs/specs/asset-review.md).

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
