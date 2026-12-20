# Basic archive rights review

| Field | Value |
|---|---|
| Owner files | `docs/specs/asset-review.md`, `assets/CREDITS.md` |
| Scope | Inspect the Basic inventory for both campaigns, compare runtime notices with installed components and review commercial rights separately from content suitability. |
| Status | Drone Campaign source assets checked. Verified the local 79-file Basic archive. Earlier Basic checks covered BGM-109 and five listing files. Submission is on hold while the owner checks commercial permissions. Platform eligibility is assessed separately. |
| Method | Hash the archive, read entries without extracting them, compare source assets and license text, identify external terms and evidence gaps. |

## Result

The [Basic review](release-review.md) covers the island and Drone Campaign. See that record for the ZIP digest and byte counts. The documented licenses cover the identified software and source scans under their conditions. Contributor and input rights still require evidence.

## Publisher confirmation

Record the answers against the final ZIP and five listing files. The [public CrazyGames developer terms dated 18 August 2025](https://files.crazygames.com/documents/developer_terms_20250818.pdf) cover worldwide game access, promotion and covers in §§3.1, 3.4 and 3.10. Section 4.4(a)(iv) addresses written permission for protected third-party material. Sections 7.1(f)–(h) address ownership, necessary rights, commissioned work and infringement. Check the version offered to the account. A sole creator can confirm their own work. Retain written licenses and the necessary assignments for commissioned contributions. Keep private records outside the game.

- [ ] **Project and promotion.** I made or control the models, code, story, music, screenshots, videos and edits, subject to the listed third-party licenses. I can authorize distribution and promotion under the applicable developer agreement.
- [ ] **Portraits and voice.** I used an authorized account and inputs for Voss and the commanders, or received permission from their creator. The portraits and directed speech do not deliberately imitate an identifiable person without permission. I have no separate conflicting agreement covering these outputs.
- [ ] **Production tools.** The Windows fonts and authoring tools used to create the final media were available for this commercial use. I have identified any additional source material or restricted tools outside the recorded workflow.

One answer covering all three points is enough for this internal checklist if all are true. Identify exceptions by file or contribution, including any work carried over from an employer, client or collaborator. Retain any required written permissions or assignments. This checklist does not substitute for those records or for CrazyGames agreement where §3.8 applies.

### Evidence for work carried forward

| Earlier material | What the project records establish |
|---|---|
| Wind Pass launcher and apron | The [range builder](../../assets-src/blender/build_range_art.py) starts with an empty scene and executes the local [mesh kit](../../assets-src/blender/lowpoly_kit.py) and [trailer builder](../../assets-src/blender/build_launcher_01.py). It applies the updated finishes and exports the launcher and yard separately. |
| Village and woodland | The [village builder](../../assets-src/blender/build_civilian_01.py) defines the turbine and rotor using [course helpers](../../assets-src/blender/build_course_01.py). The [later tree builder](../../assets-src/blender/build_vegetation_02.py) imports the [earlier vegetation script](../../assets-src/blender/build_vegetation_01.py). The [woodland ledger](../woodland-assets.md) records the separately sourced scans. |
| Earlier gameplay still and portrait inputs | The [frame record](../../assets/CREDITS.md#loading-frame-provenance) traces the horizon to frame 204 of the earlier project preview. SHA-256 checks of both local portrait PNGs match the [source register](../../assets/CREDITS.md#commercial-distribution-review). |

These paths explain the references to earlier project artwork. No separate downloaded model was identified in these builders. File matches and build scripts cannot identify who held the rights to the earlier work or who supplied the portrait inputs. The known [Poly Haven scans](https://polyhaven.com/license) already have commercial permission under CC0. The missing rural originals limit verification of file identity. They do not change the license of the listed scans.

## Names and branding

The Basic [workshop catalog](../../src/config/career.ts) offers 122mm, BGM-109, Khorramshahr, Sejjil and Sarmat. Grad is the first model’s internal name. The fleet uses project geometry and vertex paint. The [heavy builder](../../assets-src/blender/campaign_heavy.py) draws its own chevrons and alignment marks. No manufacturer logo file was identified.

**CrazyGames display decision.** The shipped Basic application’s workshop condition resolves to [BGM-109](https://www.history.navy.mil/content/history/nhhc/browse-by-topic/wars-conflicts-and-operations/middle-east/shield-storm.html), a real model designation. The [distribution check](../../src/config/distribution.ts) also selects it for Full, independently of SDK availability. The [portal label test](../../src/ui/screens/vehicle-label.test.tsx) covers the split. Tomahawk remains in internal model keys and the standalone branch, where the owner retained the original label.

[NAVAIR](https://www.navair.navy.mil/node/14821) identifies Tomahawk as a registered Navy trademark. [Raytheon’s product page](https://www.rtx.com/raytheon/what-we-do/sea/tomahawk-cruise-missile) states its own permission. That permission does not extend to this publisher. [Navy guidance](https://www.navy.mil/TRADEMARKS/Trademark-License/) calls for prior approval for merchandise or services displaying Navy marks and cautions against implying sponsorship. Review the retained standalone label before any separate public release. Targeted public searches leave worldwide clearance of the title, designation and other names unverified. The [USPTO](https://www.uspto.gov/trademarks/search/likelihood-confusion) explains why related goods and services matter.

The [Drone Campaign workshop](../../src/config/career.ts) lists FPV quad, Shahed-136, MQ-9 Reaper, Kızılelma, X-47B and S-70 Okhotnik. The [aircraft builders](../../assets/CREDITS.md#campaign-release-register) document the project geometry. Equipment names and exterior references require their own review. The fictional roles imply no endorsement.

## From shared links to project files

The owner reports finding GitHub links on X. No matching post URLs or list of copied files accompanied that statement. [GitHub explains the limits of public access](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). A link documents discovery. Permission depends on the license for each item used. The [lockfile](../../package-lock.json) resolves the reviewed runtime libraries through npm. Installed package metadata identifies the upstream projects.

| Source | What reached the game |
|---|---|
| [Preact](https://github.com/preactjs/preact/blob/main/LICENSE), [Signals and Signals Core](https://github.com/preactjs/signals/blob/main/LICENSE), [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) | MIT application and renderer code. Three.js also supplies the two helpers detailed below. |
| [Rapier JS](https://github.com/dimforge/rapier.js/blob/master/LICENSE), [idb-keyval](https://github.com/jakearchibald/idb-keyval/blob/main/LICENCE) | Apache 2.0 physics and storage code. The production notice includes the license terms. |
| [Kokoro](https://github.com/hexgrad/kokoro), [ONNX model repository](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), [ONNX Runtime](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) | The offline project renderer runs the Apache 2.0 ONNX weights with MIT-licensed ONNX Runtime. Only three mixed audio tracks contain Voss speech. No repository sound sample was identified as an input. |
| [Cinetic](https://github.com/Leonxlnx/cinetic#license), [Physika](https://github.com/voyager-so/physika/blob/main/LICENSE) | [Motion and fracture references](../research/campaign-exteriors.md). Cinetic’s MIT code license does not cover every linked recording. Physika separates engine, Blender add-on and example licenses. No import of either package, media catalog or add-on was found. The game uses [project sound](run-audio.md) and [Rapier](civilian-scenery.md). |
| [Cinematic City](https://github.com/Prithvi-Web/cinematic-city-blender), [Building Tools](https://github.com/ranjian0/building_tools), [CrowdMaster](https://github.com/johnroper100/CrowdMaster) | The [city specification](city-view.md) describes design references. The [builder](../../assets-src/blender/build_city.py) constructs project geometry. No copied project scene, crowd library or supplied model was identified. |
| Rendering and effects references | [Heliostat and 3D FPS](distance-art-review.md), [Drei and terrain examples](../highland-environment.md), [particle libraries](rocket-effects.md) and [Tone.js](run-audio.md) appear in design notes. No direct runtime imports were found. Do not assume permission for unlicensed examples. |

This check covers documented links, source import paths, asset generators and packaged files. It cannot rule out manual copying from an unrecorded source. If a contributor copied a model, snippet, recording, portrait or other material outside this list, record its project path, upstream URL, revision and item-specific terms. Obtain a grant or replace it if no matching license permits the use.

## File reconciliation

The [production manifest](../../scripts/runtime-delivery.ts) selects ten model packs for Basic. Local checks of the three new exports used the same level-9 gzip and SHA-256 steps as the packer. Verified hash directories are `ba2f2359c3844bc4` for the fleet, `e84c391ef8b327bc` for the stealth models and `bf34b7365d86a6cf` for the runway. The [credit register](../../assets/CREDITS.md#campaign-release-register) records the full uncompressed digests. The table combines source checks with earlier island evidence. The archive includes 65 packed or hashed runtime resources, two stills, three shell and style files, eight scripts and the notice.

| Count | Members | Evidence |
|---:|---|---|
| 6 | `models/{campaign-fleet,launcher-01,range-apron,course-01,civilian-01,city}.glb.pack` | Project scenery and vehicles. Blender glTF I/O 5.3.43 with no embedded images. |
| 2 | `models/{desert-fleet,desert-stealth}.glb.pack` | Both source files report Blender glTF I/O 5.3.43 and contain no image table. Uncompressed sizes are 2,185,044 and 1,950,584 bytes respectively. |
| 1 | `models/drone-runway.glb.pack` | [Blender airstrip](../../assets-src/blender/build_drone_runway.py) reusing the apron surface textures, 955,664 bytes uncompressed. |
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
| 2 | `assets/{loading,highland-horizon}.jpg` | Separate 1280 × 720 loading render and earlier gameplay frame. Both match the local source JPEGs. See [stills and listing files](../../assets/CREDITS.md#loading-frame-provenance). |
| 3 | `index.html` and generated CSS | Shell plus main and app styles. No standalone font files. |
| 8 | Generated application, chapter, worker and library JavaScript | Includes synthesized audio and two workers. The runtime notice matches the earlier reviewed archive. The CrazyGames SDK loads remotely. |
| 1 | `NOTICE.txt` | Runtime software comparison below. |

## Software and voice evidence

The previously checked Basic ZIP notice contains the installed license texts for Preact 11.3.0, Signals 2.11.4, Signals Core 1.14.5, Three.js 0.187.0, Rapier compat 0.12.0 and idb-keyval 6.3.0. The first four use [MIT](https://opensource.org/license/mit). The latter two use [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). The short Jake Archibald notice and full Apache text are present. Retain this file in the upload.

Section 3.8 of the public developer terms requires separate written agreement when distributed software imposes contractual obligations on CrazyGames. It names GPL and LGPL as examples. Neither license appeared among the reviewed runtime imports. Blender and FFmpeg stay outside the package. Confirm the platform can retain the MIT and Apache notices when distributing the ZIP. The account’s acceptance of these arrangements was not checked.

Two bundled Three.js helpers merit separate checks. The [meshoptimizer decoder](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md) has the Arseny Kapoulkine 2016–2026 attribution and MIT terms in the ZIP. Three.js embeds fflate **0.8.3**. The generator reads the installed **0.8.4** license. Both identify Arjun Barrett, 2026, under [MIT for 0.8.3](https://raw.githubusercontent.com/101arrowz/fflate/v0.8.3/LICENSE). Recheck this pairing on upgrades. No missing notice identified for the reviewed direct imports and helpers. This comparison does not independently trace every transitive contribution inside compiled libraries.

The [narrator](../../assets-src/audio/narrator.py) checks the quantized [Kokoro model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx) and [bm_george voice](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/main/voices/bm_george.bin). Both expected SHA-256 values match the published file pages. The cached `kokoro-official.onnx` also matches. A local copy of the voice binary was unavailable for independent comparison. The voice link tracks the current upstream branch. The [radio generator](../../assets-src/audio/boss_radio.py) calls the same loader. The [model publisher](https://huggingface.co/hexgrad/Kokoro-82M) describes Apache licensing, commercial deployment and mixed training sources. No model, voice file, tokenizer or speech engine ships. The available evidence cannot prove which weights made a finished recording.

The [voice table](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) lists bm_george. No additional restriction on this preset was identified in the reviewed material. No performer endorsement should be claimed. There is no evidence here requiring replacement of these three mixes solely because they are synthetic.

## Artwork and production tools

| Item | Findings and limits |
|---|---|
| Scenery | [Blender’s FAQ](https://www.blender.org/support/faq/) permits commercial work with the artist’s own output. [Poly Haven](https://polyhaven.com/license) permits selling games incorporating its CC0 scans. Its [API terms §2.5](https://github.com/Poly-Haven/Public-API/blob/master/ToS.md) distinguish live API displays from downloaded assets. Only the texture preparation scripts call the API. The game uses local derivatives. |
| Portraits | The [two original PNGs](../../assets/CREDITS.md#commercial-distribution-review) identify ChatGPT and gpt-image in C2PA metadata. They feed the opening and commander screen textures. No GitHub source was established for either portrait. Metadata does not reveal the account’s authority or establish rights to reference images. No signature verification was performed. [OpenAI’s individual terms](https://openai.com/policies/terms-of-use/) assign output rights to the user where permitted by law. Check the generating account’s terms. The [U.S. Copyright Office](https://www.copyright.gov/newsnet/2025/1060.html) explains limits on exclusive copyright. |
| Fonts | [Microsoft’s FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) permits captions rendered into video pixels with Windows-supplied fonts, subject to authoring application terms. No font files are included. |
| Video and audio | Fifteen campaign WebMs carry Lavf 62.4.101 and Lavc 62.13.101 audio tags. CityHQ, Command and Research have newer video streams. The revised opening, Hangar, Maintenance and both current listing videos use 63.1.102 throughout. These tags identify library versions, without proving the executable path. |
| Historical encoder | The matching third-party FFmpeg executable under Ansys Student reports LGPLv3 or later and has its own license file. [Ansys Student](https://www.ansys.com/academic/students/ansys-student) limits student product use to education. No solver output or encoder ships. [FFmpeg licensing](https://ffmpeg.org/legal.html) and [GPLv3 §2](https://gcc.gnu.org/onlinedocs/libstdc%2B%2B/manual/appendix_gpl.html) support keeping independently authored output. Its installation folder alone gives no reason to re-encode the films. |

## Content suitability

[CrazyGames requires PEGI 12 compatibility](https://docs.crazygames.com/requirements/gameplay/). [PEGI distinguishes non-realistic from realistic violence against human-like characters](https://pegi.info/what-do-the-labels-mean). The city GLB contains a Pedestrian node. [Portal rendering](../../src/render/environment/city-view.ts) skips the pedestrian batch. The portal archives omit the soldier model and use a truck for objective one. Commander objectives and the finale still warrant review. See the [content review](content-review.md). No external acceptance or rating has been issued.

## Changelog

- 2026-12-20 — Inspected both Drone Campaign aircraft exports and cross-checked the revised Basic archive. Commercial permissions and hosted review remain outstanding.

- 2026-12-19 — Verified the Release ZIP, all 63 hashed payloads, both game JPEGs, runtime notices and compiled Basic label. Reviewed the separate cover renders and decoded both current listing videos.

- 2026-12-19 — Traced the reported GitHub discovery route against the lockfile, build scripts, portrait metadata and cached Kokoro model. Recorded the portal-only BGM-109 decision.

- 2026-12-19 — Rechecked Airfield source payloads and license texts. Distinguished Navy trademark evidence from general brand review and listed publisher confirmations. Compared encoder metadata across all 18 films and both listing videos.

- 2026-12-19 — Compared all 63 hashed Airfield assets with the previous audit. Matched both films and the decompressed course model to the project files.

- 2026-12-19 — Compared the Basic Polish candidate against the prior audit. Checked the older third-party encoder’s separate license and recorded the new preview provenance.

- 2026-12-19 — Defined the Basic Replay archive audit and evidence checks.
- 2026-12-19 — Reconciled 75 members, inspected GLB image tables, checked production notices and voice metadata, and corrected the compact woodland attribution.
