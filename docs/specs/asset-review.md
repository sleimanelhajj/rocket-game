# Basic archive rights review

| Field | Value |
|---|---|
| Owner files | `docs/specs/asset-review.md`, `assets/CREDITS.md` |
| Scope | Inspect the 76 entries in the Basic candidate, compare runtime notices with installed components and review commercial rights separately from content suitability. |
| Status | Local file audit complete. Contributor and likeness rights depend on the publisher’s source records. |
| Method | Hash the archive, read entries without extracting them, compare source assets and license text, identify external terms and evidence gaps. |

## Result

**Keep the current media for testing.** The [local Airfield package](release-review.md) contains 76 files, 44,460,741 bytes before ZIP compression. SHA-256 `959fec8900299bf390d8a76c4e01c6cf73bb294d4003064089a15cbfccf39d75`. Compared with the previous Polish package, the runtime course model and main hangar clip changed, and Maintenance was added. The remaining 60 hashed assets and runtime notice match the earlier audit. Contributor and likeness rights still need the publisher’s records.

## File reconciliation

For all 63 entries under `assets/<16 hex digits>/`, the first 16 digits of SHA-256 matched the directory name. After reversing gzip on ten packs, the prior 60 unchanged and three updated payload hashes matched local inputs selected in [runtime delivery](../../scripts/runtime-delivery.ts). The remaining 13 entries are two JPEGs and eleven application or notice files. The rows below omit hash prefixes and Vite suffixes.

| Count | Members | Evidence |
|---:|---|---|
| 7 | `models/{campaign-fleet,launcher-01,range-apron,course-01,civilian-01,city,scout}.glb.pack` | Each reports Blender glTF I/O 5.3.43. No embedded images. Project builders cover scenery, vehicles, characters and animation. |
| 1 | `models/vegetation-01.glb.pack` | glTF-Transform 4.5.1. Nine embedded images match the [compact builder](../../assets-src/blender/build_vegetation_01.py) naming scheme. Oak and pine bark, leaves, needles, grass, two broadleaf cards and two pine cards. No external image URIs in any GLB. |
| 7 | `terrain/island-01` with `.json`, `-contact.gzbin`, `-surface-{1,2,3}.gzbin`, `.u16.pack`, `.masks.u8.pack` | Project terrain and masks. See [packer](../../scripts/build-island.mjs). |
| 13 | `textures/terrain/highlands/{stratum-0…9,starter,cirques-starter,cirques}.webp` | Project relief and [ten source sets](../geology-assets.md). All 40 recorded input SHA-256 values matched local copies. |
| 9 | `textures/rural/{lane,track,village}-{arm,color,normal}.webp` | [Village material ledger](../rural-assets.md) and [eight source sets](../../assets-src/rural/sources.json). Raw rural downloads absent from source folder, so no independent raw-file match. |
| 3 | `textures/apron/{aggregate,relief,weathering}.webp` | Project markings and [Dirty Concrete](https://polyhaven.com/a/dirty_concrete). |
| 2 | `textures/woodland/{lowland,upland}.png` | [Overhead composites](../woodland-assets.md) use the later woodland pipeline. Its full model stays outside this build. |
| 1 | `textures/impact/plumes.webp` | [Project impact baker](../../assets-src/textures/impact/bake.mjs). |
| 3 | `intro.webm`, `audio/{column-order,base-fallen}.mp3` | The three documented Voss speech mixes. Opening uses Voss.png. See voice review below. |
| 5 | `intel/host36.webm` through `host40.webm` | [Fictional commanders](../../assets-src/broadcast/intel.js) from commanders.png and project score. |
| 11 | `intel/{Barracks,CityHQ,Command,DefenceSystem,Hangar,Headquarters,Maintenance,Radar,Research,Tank,Truck}.webm` | Project models and [briefing scores](../../scripts/mission-sound.py), including [airfield shots](../../assets-src/broadcast/airfield.js) and [interiors](../../assets-src/broadcast/interiors.js). |
| 1 | `intel/end.webm` | [Fortress film](../../assets-src/broadcast/finale.js) and [synthesized finale](../../scripts/finale.py). |
| 2 | `assets/{loading,highland-horizon}.jpg` | Landscape cover and preview frame. Hashes and extraction details in the register. The three covers and two MP4 previews are separate uploads. |
| 3 | `index.html`, `assets/{index,app}.css` | Project shell, inline geometric SVG icon and styles. No bundled font files or CSS font-face declaration found. |
| 7 | `assets/{app,index,distance-relief.worker,run-audio.worker,rapier.es,three-core,three-renderer}.js` | Application, synthesized sounds, workers, libraries and embedded runtime code. The CrazyGames SDK loads remotely. The ShaderToy URL in three-renderer is a comment in Three.js WGSLNodeBuilder. |
| 1 | `NOTICE.txt` | Runtime software comparison below. |

## Software and voice evidence

The actual ZIP notice contains the installed license texts for Preact 11.3.0, Signals 2.11.4, Signals Core 1.14.5, Three.js 0.187.0, Rapier compat 0.12.0 and idb-keyval 6.3.0. The first four use [MIT](https://opensource.org/license/mit). The latter two use [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). The short Jake Archibald notice and full Apache text are present. Retain this file in the upload.

Two bundled Three.js helpers merit separate checks. The [meshoptimizer decoder](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md) has the Arseny Kapoulkine 2016–2026 attribution and MIT terms in the ZIP. Three.js embeds fflate **0.8.3**. The generator reads the installed **0.8.4** license. Both identify Arjun Barrett, 2026, under [MIT for 0.8.3](https://raw.githubusercontent.com/101arrowz/fflate/v0.8.3/LICENSE). Recheck this pairing on upgrades. No missing notice identified for the reviewed direct imports and helpers. This comparison does not independently trace every transitive contribution inside compiled libraries.

The [narrator](../../assets-src/audio/narrator.py) validates a quantized [Kokoro model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx) and [bm_george voice](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/main/voices/bm_george.bin). Both expected SHA-256 values match the published file pages. The [radio generator](../../assets-src/audio/boss_radio.py) calls the same loader. The [model publisher](https://huggingface.co/hexgrad/Kokoro-82M) describes Apache licensing, commercial deployment and mixed training sources. No model, voice file, tokenizer or speech engine ships. The scripts and published hashes support this attribution but cannot prove which weights made a finished recording. Earlier audition voices in the [audio history](broadcast-audio.md) are absent from the current production path.

## Publisher decisions

1. Retain the publisher’s ownership or assignment records for the project and promotional work, and verify authority to grant the distribution rights in the applicable developer agreement. Source code and file hashes alone cannot establish that authority.
2. Both portraits identify ChatGPT in metadata. [OpenAI’s terms](https://openai.com/policies/terms-of-use/) assign the generating user OpenAI’s rights in the output where permitted by law. Keep existing originals and generation records. If the publisher generated these fictional characters from authorized inputs and the work does not imitate a real person, the absence of an actor release alone gives no reason to replace the images. A collaborator’s original work may need a separate grant. The [Kokoro publisher](https://huggingface.co/hexgrad/Kokoro-82M) supports commercial deployment. The [voice table](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) lists bm_george. No additional restriction on this preset was identified in the reviewed materials. No evidence establishes a specific performer’s consent, and no performer endorsement should be claimed.
3. The previous 17 WebMs and earlier previews contain Lavf 62.4.101 and Lavc 62.13.101 identifiers consistent with the standalone FFmpeg executable found in the Ansys Student third-party folder. No build log proves the exact executable. The accompanying file and executable identify LGPLv3 or later. [FFmpeg licensing](https://ffmpeg.org/legal.html) and [GPLv3 section 2](https://gcc.gnu.org/onlinedocs/libstdc%2B%2B/manual/appendix_gpl.html) distinguish the tool from independently authored output. There is no evidence of a proprietary solver in the production path, and no encoder ships. The installation path by itself does not warrant replacing the films. The revised radio and new preview exports use separately sourced FFmpeg 9.0.2. Verify rights to source material and fonts independently.
4. Review title, vehicle names and markings for brand conflicts. The [Poly Haven CC0 terms](https://polyhaven.com/license) support commercial use of the credited scans. The lack of cached rural inputs limits independent reproduction.

## Content suitability

The city GLB contains a Pedestrian node. [Portal rendering](../../src/render/environment/city-view.ts) skips the pedestrian batch. See [content review](content-review.md) for the separate scout character, sampled films and remaining presentation risks.

## Changelog

- 2026-12-19 — Compared all 63 hashed Airfield assets with the previous audit. Matched both films and the decompressed course model to the project files.

- 2026-12-19 — Compared the Basic Polish candidate against the prior audit. Checked the older third-party encoder’s separate license and recorded the new preview provenance.

- 2026-12-19 — Defined the Basic Replay archive audit and evidence checks.
- 2026-12-19 — Reconciled 75 members, inspected GLB image tables, checked production notices and voice metadata, and corrected the compact woodland attribution.
