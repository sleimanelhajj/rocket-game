# Wind Pass playtest • 15 December 2026

## Implementation and choices

See the [seven findings and visual board](../specs/range-presentation.md), [model build](../../assets-src/blender/README.md), [asset and sound manifest](../../assets/CREDITS.md), [effects](../specs/rocket-effects.md) and [mix](../specs/run-audio.md).

The existing Vite 8.4.2, TypeScript, Preact 11.3, Signals and Three 0.187.0 game remains a static site. The simulation advances in fixed 60 Hz steps. The renderer interpolates visible poses. Both modes send the existing events to the effects, audio and brief camera responses. No changes to flight simulation, target collision, scores, unlocks, input mapping or save progression. The new audio and reduced-motion preferences have backward-compatible defaults. The prop yard and fragments have no hit or scoring path.

| System | Work in this pass |
|---|---|
| Blender and GLB | Blender 5.3.1 background scripts rebuild three models. Bevels, segmented paint, reflective trim, rubber, cable reels, barriers, task lamps and service cases cue scale. Normal animation nodes are tested. Contact patches are fixed only under stationary art. |
| Landscape and lighting | Mipmapped slab colour and surface response, continuous slope shading, ground cover transitions, wind, two distant ridges, sun-coloured haze, cached sky illumination and dynamic shadows. Colour maps use sRGB, data and OpenGL normal maps use linear data. |
| Renderer | Three WebGPURenderer with WebGL2 fallback. Linear intermediate lighting, selective emissive bloom and local heat in the native node pipeline. One ACES and sRGB display transform, SDR output. Ultra enables GTAO by default. High keeps 2048 shadows and full trees to 148 m. Medium uses 1024 shadows and a shorter ground cover range. Low drops vegetation, bloom and dynamic shadows. Adaptive resolution remains available. |
| Effects | Prewarm dormant effects before play, reuse one bounded event light on supported presets, emit along each travelled segment, advect old smoke with wind, shape the contact response to terrain or water, fade fragments and surface marks and clear them for retry. |
| Camera and feedback | Brief distance-weighted motion on launch and contact. Reduced motion follows the saved or OS preference. Wide replay under reduced motion. Labelled earnings, legible ring feedback and an offset desktop result card leave space for residual smoke. |
| Sound | Camera listener and spatial game emitters. Generated stereo weather bed, ignition, moving propulsion, reward and material-specific impacts. Source generation runs in a worker where supported. Master, effects and ambience can be adjusted independently. |

## Research and dependency decisions

- Used [OpenAI's game iteration examples](https://developers.openai.com/blog/how-to-build-games-with-astra) and [Afterlight write-up](https://developers.openai.com/blog/building-afterlight-with-astra) as guidance for checking a full playable sequence. Compared [nbonamy's engine notes](https://github.com/nbonamy/3d/blob/main/ENGINE.md) and [3d-fps performance notes](https://github.com/cktang88/3d-fps/blob/main/docs/PERF.md). No code or assets were imported from either project. No declared licence was found for the former in the repository metadata. The latter lists MIT.
- Followed the [Three colour manual](https://threejs.org/manual/pages/color-management.html) and [renderer guide](https://threejs.org/manual/pages/webgpurenderer). The game already uses [Three 0.187.0, MIT](https://www.npmjs.com/package/three/v/0.187.0). The lockfile holds that version. No engine migration, new runtime dependency or second composer.
- Registry versions and licences checked during review. [three.quarks 0.18.0, MIT](https://www.npmjs.com/package/three.quarks/v/0.18.0) overlaps the pooled effects. [postprocessing 6.39.6, Zlib](https://www.npmjs.com/package/postprocessing/v/6.39.6) and [realism-effects 1.1.2, MIT](https://www.npmjs.com/package/realism-effects/v/1.1.2) would require a separate compatibility effort alongside TSL. [three-gpu-pathtracer 0.0.31, MIT](https://www.npmjs.com/package/three-gpu-pathtracer/v/0.0.31) targets progressive rendering. None were installed. Existing gameplay contacts remain authoritative, so no additional physics package. The only new npm dependency is pinned Playwright Core 1.62.0 for development.
- Existing terrain images are [Poly Haven CC0](https://polyhaven.com/license). The reference board links to source images for study only. All new art and sound are project originals.

## Reproduction

Use a clean checkout with Node 22.18.0, npm and Google Chrome. Run these commands individually from the project root. Preview needs a completed build. For movie capture install the Playwright video encoder once.

```powershell
npm ci
npm run dev
npm run typecheck
npm run lint
npm test -- --maxWorkers=4
npm run build
npm run preview

node scripts/play-release.mjs dist/check-touch
node scripts/check-mix.cjs dist/check-audio
node scripts/round-check.mjs capture dist/views high 1280 1
node scripts/round-check.mjs timing dist/high high 1920 3
node scripts/round-check.mjs timing dist/medium medium 1280 5
node scripts/round-check.mjs timing dist/low low 1280 2
npx playwright-core install ffmpeg
node scripts/round-check.mjs movie dist/movie medium 1280 1
```

`play-release.mjs` accepts an optional second argument for a custom Vite output directory. It serves the actual production build on loopback. The two optional folders may be outside the repository. For a clean comparison, point `$env:ROUND_ROOT` at a separate extraction of commit `1f06c46` with dependencies installed. Run the current capture script from this checkout, then remove that environment variable. The comparison uses the same scripted inputs, fresh storage, game camera, day, clear weather and random seed 241215. Two inspection views set fixed camera coordinates just for the close view and reverse view. All captures include the entire viewport. The game has interpolated speeds and animated HUD transitions so individual labels can differ by a frame. Fixed capture timing uses 30 steps/s by default. Set `RATE` to 60 or 120, `HEIGHT` for a different aspect, `WEATHER` to rain, `WEBGL` to 1 to force fallback, or `GRAPHICS` to a JSON object for individual overrides. Leave these unset for the table below.

The local Vite test transform installs a clock and counters in the test page only. It uses unmodified controls, round state and real rendering. The capture script checks readiness, first two rings, 73 m, $7 distance, $8 rings, any separately displayed daily payout, and retry at zero rings. Timings use the normal animation driver with no screenshots or video. Never interpret fixed-time captures or recorded video frame rates as throughput.

## Measurements

Windows, Ryzen 7 5700U with AMD Radeon Graphics, driver 31.0.12044.3. Chrome 158.0.8127.108 headless with GPU enabled. WebGPU reported AMD rdna-2, fallback false. Forced WebGL2 used ANGLE AMD D3D11. Device pixel ratio 1. Viewport equals the internal buffer. Adaptive rendering disabled for reproducibility. Each run is a fresh local Vite browser session with repeated stock Distance Run rounds. Measurements include launch, flight, contact, residual effects up to the report, and first-use stalls. Excludes the idle pad, pause and menus.

Intervals measure wall time between game frames, including browser scheduling and waiting. No GPU timestamps or claims of GPU execution time. Draws and triangles are per-frame medians from Three renderer counters. FX is a peak count of visible effects instances including batched meshes, a proxy for active work. Light counts include only active effects lights. Memory is the peak reported by Three in MiB. It excludes JavaScript heap, driver allocations and some GPU resources.

| Build and buffer | Rounds | Frames | Median / p95 ms | Worst ms | Draws | Triangles | FX / lights | MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Original High 1920 × 1080 | 3 | 276 | 90.0 / 179.0 | 3129 | 168 | 831820 | 258 / 1 | 172.1 |
| Revised High 1920 × 1080 | 3 | 327 | 56.0 / 84.7 | 131 | 141 | 416618 | 244 / 1 | 162.4 |
| Original Medium 1280 × 720 | 2 | 510 | 20.1 / 35.6 | 3194 | 86 | 144071 | 243 / 1 | 86.8 |
| Revised Medium 1280 × 720 | 5 | 1334 | 20.5 / 31.6 | 85 | 113 | 162330 | 233 / 1 | 94.2 |
| Revised Low 1920 × 1080 | 3 | 1001 | 16.7 / 17.3 | 52 | 48 | 66816 | 223 / 0 | 33.0 |
| Revised Low 1280 × 720 | 2 | 665 | 16.7 / 17.4 | 68 | 48 | 66816 | 220 / 0 | 19.8 |

| Revised phase | High 1080p frames | Median / p95 ms | Draws | Triangles | Peak FX | Medium 720p frames | Median / p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Ignition, first 0.6 s | 29 | 59.1 / 95.6 | 243 | 622594 | 120 | 124 | 22.2 / 38.1 |
| Flight | 141 | 52.0 / 81.6 | 190 | 539252 | 134 | 628 | 18.5 / 30.9 |
| Impact, first 0.32 s | 23 | 56.2 / 87.8 | 111 | 404684 | 244 | 80 | 20.6 / 30.7 |
| Aftermath | 134 | 58.3 / 88.4 | 111 | 404434 | 243 | 502 | 21.2 / 28.9 |

The three-round High test improved median interval by 38% and p95 by 53%. It missed 16.7 ms. High now defaults to no GTAO, so the before and after columns compare the shipped presets. Medium adds near-field geometry and memory. It had similar median pacing to the original Medium with a shorter tail. Low reached approximately 60 FPS even at native 1080p on this device. It trades away ground detail, trees and dynamic shadows. Ultra is for faster devices. A 960 × 540 Ultra functional check drew around 2.61 million triangles at impact.

The high-preset time to a usable menu on the local development server changed from 3.671 to 4.582 s, including the shader warm-up and dev transforms. Resource Timing had recorded 16.26 and 16.27 MB respectively at that point. Medium was 4.005 and 4.169 s. These are one start per configuration and exclude subsequent asynchronous loads. Actual public network cost and time to first frame will vary by browser cache and connection.

## Verification and limits

- **Passed** — 961 tests across 121 Vitest files, type checking, lint and production build. Tested production with a separate output folder. On loopback, Chrome's 390 × 844 emulated touch profile transferred 3.33 MB in Resource Timing by menu readiness, reached in 2.403 s on the final run. Switched Medium to Low, changed three mix controls and reduced motion, used touch to start Sandbox, paused and resumed, entered and exited Highland Drive, rotated to 844 × 390 and back, used Space, watched the Wide replay, retried and checked persisted settings after reload. No HTTP errors, page exceptions or shader errors were observed in the final tests.
- **Gameplay** — the first three rounds paid $15, $19 and $17 in both builds, including daily bonuses. The initial QA assertion assumed $15 every time and was corrected to account for the displayed daily bonus. The fresh profile at 30, 60 and 120 controlled steps/s returned the same first result and reset cleanly. Ran WebGPU High, Ultra, Medium and Low, plus the WebGL2 Medium rain fallback. The 120 Hz check tests simulation consistency only. The hit, miss, fast swept ridge, flyover and once-only award checks use the automated suite. Later course targets were not all reached manually.
- **Motion review** — compared matched views from the menu to retry. Inspected consecutive samples from the 20.44 s Medium video including smoke remaining behind the moving subject, continuous warm trail, flash, rising residual and clear reset. The video was recorded before the final behind-camera shadow optimization. Standard Playwright video is silent. No obvious long trails from the camera or horizon flip appeared in these samples. Frame-perfect shadow stability, clipping at every terrain edge and all camera combinations remain unverified.
- **Sound** — Chrome OfflineAudioContext at 48 kHz stereo, scripted motion with actual game mixer. Peak amplitude 0.752, 12.84 dB drop in the separate 14 m and 84 m ground checks, directional energy reversed with motion, and zero after stop. Buffer cache 5,971,200 bytes. In this sample the worker took 128.5 ms and warm-up 6.7 ms. Physical speakers, phones, headphones and suspended contexts across browser vendors remain unverified.
- **Lifetime** — over five 720p Medium retries the first post-round sample had 44 textures, 158 geometries, 83 programs. Rounds two to five were stable at 44, 159, 87 after the first ghost. Tracked bytes increased from 98,750,971 to 98,755,579 over those last three transitions, about 1.5 KiB per round. No long-duration leak conclusion. Tested duplicate launch and contact events, stopping new emission while older particles drain, cancellation, restart, cleanup and bounded event lights. Fragment positions never enter simulation.
- **Limitations** — the sky probe excludes moving objects. The far skyline has no horizontal parallax. In rain the Medium grass transition can be visible. Low has noticeably simpler ground and sky. Full-screen smoke can be costly. The run includes overlapping trail, dust and explosion, with no separate benchmark of every possible effect overlap, extended driving, every weather preset, low-memory devices or slow networks. GPU memory and execution timings, a physical phone, Safari, Firefox and a second desktop GPU were not tested. No HDR display output or full-scene ray tracing.
