# Highland performance review

The controls, Distance Run rules, saves, world contact grid and WX-17 mesh remain the comparison anchors. The Phase 2 reference is c84b154. The runtime assets and delivery inventory are in [runtime-delivery.md](runtime-delivery.md). The lab produces [measured tables](performance-results.md).

## How to reproduce a capture

The test browser is visible installed Chrome on Windows, on the same machine for all builds. SystemInfo reported AMD Radeon(TM) Graphics, driver 31.0.12044.3. The WebGPU device reported AMD RDNA 2 and isFallbackAdapter false. WebGL2 exposed ANGLE Direct3D 11 on AMD adapter 164C. The display was 1920×1080 at 60 Hz. Use one hardware browser at a time.

Use Node 22, npm ci and the following commands in the game directory. Each build goes into a new external folder. Copy the two lab scripts onto the unmodified Phase 2 source to capture the original. The lab build uses Vite's production config and a plugin that wraps the normal frame driver for local measurement. These hooks do not ship. Each capture starts a local loopback HTTP server and saves the device report and per-frame data. The test server compresses script, style and text files, simulates immutable asset delivery and uses Chrome network shaping. This tests browser delivery, independent of CDN location.

```powershell
$lab = Join-Path $env:TEMP 'highland-review'
$build = Join-Path $lab 'p25'
node scripts/lab-build.mjs $build
node scripts/lab-run.mjs $build matrix low,medium,high,ultra webgpu 3
node scripts/lab-run.mjs $build matrix high webgl 3
node scripts/lab-run.mjs $build tour high webgpu
node scripts/lab-run.mjs $build experiment high webgpu
node scripts/lab-run.mjs $build load high webgpu 3
node scripts/lab-run.mjs $build early high webgpu 3
node scripts/lab-run.mjs $build slow medium webgpu
node scripts/lab-run.mjs $build failed high webgpu
node scripts/lab-run.mjs $build stability medium webgpu
node scripts/lab-report.mjs $lab
```

## What the measurements mean

- The matrix starts each sample in a fresh browser context. The launch camera, 1920×1080 viewport, day, clear sky, seed 241215, default Distance Run and input sequence are fixed. The first 15 renders after the asset wait warm the view. The following 50 give an **early platform** sample. CPU placement, shader work and uploads can continue after requests finish. The comparison freezes the original pixel budget only in matrix and stationary isolation tests. The public presets remain adaptive. The tour and ten-round run exercise real pacing. The menu has a deliberate 24 FPS cap.
- The measured CPU interval covers the actual frame callback, including any wait for the browser or GPU. The narrower environment timer includes world streaming. Neither is exclusive CPU execution time. The isolation run additionally requests GPU timestamps and polls asynchronously. These are the latest resolved samples and can repeat. Zero or missing values outside those runs mean unavailable. Timestamp polling adds overhead. The primary comparison does not enable it.
- Calls, triangles and renderer memory come from Three's per-frame counters. They include extra passes and can include geometry clipped by the GPU. Allocated texture bytes are estimates, not dedicated VRAM usage. JavaScript heap and DOM counters come from the browser. Trace GC durations can overlap other samples. A shader API call does not necessarily equal time spent by the driver compiling in another process.
- The loading runs use 50 Mbps down, 5 Mbps up and 40 ms latency. The slower run uses 8 Mbps down and 120 ms. First render is the beginning of the first submitted 3D frame. The menu mark records when the shell is mounted. The early test uses the real menu immediately, before waiting for 3D. The conservative test waits for the loading element to be removed, then clicks Distance Run and Play. Gameplay requires both the HUD and a rendered platform frame. The detail wait includes terrain readiness, network idle and 300 ms to settle. It is an approximation, not a fence for the final texture upload. Repeat visits are same-tab navigations, so report any bytes still transferred. Resource Timing excludes the navigation document and can omit worker-internal requests. The failed-asset run uses request interception and cannot measure a warm cache.
- Flight uses the game's real fixed-step simulation with Space and no further steering. The tour also visits three fixed camera poses. Performance samples exclude screenshot capture. The exposure, clipping and camera pose come from the game. Frame-by-frame films use a separate stepped clock and are excluded from FPS statistics.

## Measured pressure points

The diagnostic test holds the camera and update state still, changing one visible layer per sample. Costs overlap because uncovering the ground changes how many fragments need shading. The values below are observations in order of engineering priority, with inconclusive cuts labelled explicitly.

| Resource or stage | Phase 2 evidence | Intervention |
| --- | --- | --- |
| Terrain filtering and layer mixing | Removing terrain took GPU median from 96.34 to 43.52 ms, despite only 13,160 fewer triangles | Trilinear array filtering alone reached 63.11 ms. Explicit gradients, distance and material masks limit remote scan work. |
| Early scene reconstruction | High averaged about 67 ms in environment update in the original early-platform sample | Bound placement work and reuse cells. Track the visible terrain set with a spatial lookup. |
| Forest geometry | The woodland pose submitted 13.61 million triangles and ran at 6.33 FPS | Partition and cull instances, select detail using projected size, reuse baked distant crowns and cheaper lighting. |
| Ground cover and verge | Hiding the two layers separately removed 726,370 and 376,081 submitted triangles. GPU medians were 92.47 and 86.77 ms vs 96.34 ms. | Clip by camera, reuse placement, limit per-frame cell work and keep textured tufts. |
| HDR passes | On the trilinear-only build, direct rendering changed 63.11 to 47.78 GPU ms. | Use single-sample scene targets, a shared four-tap edge and highlight resolve, and the separate glow pyramid on Ultra. |
| First use of large particle data | The intermediate Medium run gained 68,489,839 texture bytes at impact and blocked for 302 ms. | Decode the flipbook independently, initialize it before first use, avoid cross-cell mipmaps and allocate colour attributes before warming. |
| Cold pipeline creation | One original 50 Mbps High run began warming at 1.17 s and finished at 3.56 s. | Mount interactive UI while warming. Keep the startup material alive through asynchronous compilation on both backends. |
| Texture footprint | High renderer resources exceeded 1 GB. The contact grid and two starter models together were only 3 MB. | Tier-specific standalone maps, shared relief, selective array uploads and explicit disposal of presenter attachments. |
| Model transfer | Detailed woodland alone used 10.17 MB. The full normal request set was 67.47 MB. | Meshopt streams, preview-first scheduling and hashed derivatives. Original models remain editable. |
| Static and distant submissions | Freezing shadows removed 158 calls and 876,318 triangles. Disabling buildings removed 825,524 triangles in the repeat isolation. Neither isolated wall time fell reliably. | Cache stationary shadows briefly, trim distant hedge detail, cull distant mountain sectors and fill the pad depth before terrain. |

One original isolation sweep entered a 1 Hz browser cadence at the buildings cut. Those timings are excluded. Repeating it gave controls of 82.51 and 94.50 GPU ms at start and finish. All vegetation hidden measured 71.76 ms. Buildings hidden measured 88.21, sky plus range hidden 80.94, fog hidden 92.14 and direct presentation 92.34. Water alone measured 117.57 against a drifting control in the first run. These cuts cannot establish a positive saving for each layer. Water, fog and the atmosphere remain present.

The first integrated High experiment returned 30.39 FPS, with the buffer ranging from 1920×1080 to 1728×972. In the next pass, changing opaque draw order and texture filtering reduced hidden shading. At fixed 1920×1080, the short platform sample reached 42.06 FPS with 262 calls and 1.25 million triangles. In that pass, the paired controls measured 18.09 and 20.58 GPU ms, vegetation hidden 12.52, terrain hidden 15.07 and buildings hidden 18.68. The full three-run table takes precedence over these diagnostics.

## Implementation boundaries

The 1.5 ms tile budget retains a six-build hard ceiling and guarantees progress. Immediate contact geometry is exempt. Adjacent meshes share the scanned material, with two cached strides per live chunk and a temporary coarse overview during refill. The distance relief worker stays separate from display LOD. Optional textures are requested after the first paint, with terrain unpacking in pairs. Full-quality scans remain available. The appearance of close objects and the existing per-species placements take priority over a blanket density reduction.

When the light and subject are stationary, reuse the shadow map for up to 125 ms. Moving casters near the player still refresh on movement. The adaptive controller uses two half-second windows to reduce, eight to recover and a floor of 80% of the preset cap, or 90% on Low. The game skips hidden rendering. All post effects feed the existing single output transform.

## Phase 2.5 measurement before final download scheduling

Across 150 frames per row, WebGPU Low reached 59.97 FPS at 1333×750, Medium 45.60 at 1788×1006, High 36.28 at 1920×1080 and Ultra 20.93 at 1920×1080. WebGL2 High reached 44.75 at 1920×1080. The respective reference figures were 57.68, 10.29, 7.34, 4.91 and 8.13. On this shared-memory Radeon the two highest presets remain below the requested native targets. For a 60 Hz display, Medium with adaptive resolution is the practical starting point for the textured landscape. Low is the fastest existing option.

The ten-round run at Medium ranged from 43.28 to 47.49 FPS. All ten returned 73 m, two rings and a 15 dollar award. The end of each retry had zero live smoke and fire particles. Geometries went from 204 to 205, programs from 111 to 113 and textures held at 74. Renderer allocation was 459.27 MB after round one and 459.91 MB after round ten. Chrome reported 486 event listeners before a major collection and 72 afterwards. The count included detached DOM objects awaiting collection. New pipeline or shader entries occurred in round two, then none during rounds three through ten. This test bounds short-session growth. It does not rule out a long-session leak.

The intermediate Medium impact's 302 ms block was absent from the ten-round sample. Worst impact intervals ranged from 29 to 64 ms. The original and revised High tours held the forest camera steady. Submitted geometry fell from 13.61 to 1.92 million triangles. The revised tour used 1728×972 in the forest after adaptive scaling. In the High effects-off run, hiding the root also changes the light list, so exclude its first-use ignition stall from cost estimates. Impact and smoke were 44.51 and 44.05 FPS with the root hidden versus 40.44 and 34.77 with it visible. These short windows include camera and clock variance.

The original full High request set was 67,474,037 bytes including resource overhead. The new set measured 50,808,906. Median first-frame submission and conservatively timed input are separate from the visible menu. Using the menu during warmup reached a rendered pad in 3.40–4.21 s across three initial 50 Mbps trials. The initial completion-first warm path still took about ten seconds despite zero transferred resource bytes. A 1.4 s main-thread task coincided with a burst of cached completions. A final scheduling pass admits one optional job at a time, separated by two animation frames and an 80 ms window. Urgent local scenery takes precedence over remote layers and paint refinements. Requests can overlap and no individual response holds the queue. The repeated load measurements distinguish this scheduling change from the first performance run.

With simulated 8 Mbps and 120 ms latency the initial Medium test reached the platform in 8.49 s, then completed the detail wait at 49.53 s. Blocking the optional detailed models, plume sheet, relief and terrain layers retained a playable High platform. This is a controlled local Chrome result. Devices, drivers, server caching and bandwidth affect the actual experience.

## Phase 3 validation

For the controls, wet-surface model, art iterations and capture commands see [Highlands in changing light](highland-weather.md). The [comparison tables](performance-results.md) contain the frame tails, backend, buffers, draw calls, triangle and resource counts. [Feature timings](feature-costs.md) keeps the individual weather switches and effects-off comparisons separate.

### What to play

Start with adaptive Medium on this Radeon. It preserved the textured landscape and held 40.73–48.74 FPS across ten consecutive standard rounds. Active flight averaged 49.62 FPS, impact 41.74 and the smoke window through results 40.10. The flight buffer varied between 1431×804 and 1788×1006. For the highest fixed 1080p speed with the detailed High preset, WebGL2 was faster in the short pad comparison. The `?webgl=1` URL requests that backend. Higher sustained performance during a complete WebGL2 run remains unverified.

### Matched platform comparison

All rows use a 1920×1080 display, clear daylight and three fresh production trials per build. The internal resolution is fixed as shown. The middle column uses the scheduled Phase 2.5 build, including the last delivery change in cb6732f. The unsuffixed Phase 2.5 results above and in the raw report remain available to show the earlier measurement cycle. The tour and ten-round reference predate that last scheduling change.

| Preset | Internal buffer | Phase 2 FPS | Phase 2.5 FPS | Phase 3 FPS | Final 1% low | Final p95 ms | Final p99 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGPU Low | 1333×750 | 57.68 | 58.88 | 59.58 | 36.43 | 17.60 | 22.60 |
| WebGPU Medium | 1788×1006 | 10.29 | 53.10 | 48.31 | 25.61 | 33.60 | 36.80 |
| WebGPU High | 1920×1080 | 7.34 | 37.80 | 37.04 | 10.42 | 49.10 | 85.40 |
| WebGPU Ultra | 1920×1080 | 4.91 | 21.77 | 22.42 | 9.10 | 75.30 | 84.50 |
| WebGL2 High | 1920×1080 | 8.13 | 55.45 | 50.54 | 13.14 | 24.00 | 64.20 |

Mean platform intervals changed by about +9.9% for WebGPU Medium, +2.0% for WebGPU High and +9.8% for WebGL2 High from scheduled 2.5 to 3. Tail latency regressed on WebGL2 High, with p99 rising from 25.5 to 64.2 ms. At 150 frames the 1% low reflects two frames. These are brief windows after the readiness wait. Background uploads, compilation and placement can finish at different points relative to that wait. Compare both the average and the range in the detailed report.

### Loading and transfer

All figures here come from local production artifacts in visible Chrome. They exclude the latency to a real deployment. Early High trials at 50 Mbps and 40 ms showed the menu at 1.47, 1.71 and 2.02 seconds in sorted order. Entering immediately reached a rendered pad at 3.74, 3.90 and 4.63 seconds with 4,130,349 bytes of completed resource transfers. Using the UI while the shaders warm matters.

| High WebGPU · median seconds | Original | 2.5 scheduled | 3 |
| --- | ---: | ---: | ---: |
| First 3D frame submitted, conservative path | 3.42 | 3.01 | 3.61 |
| Pad when waiting for progress to clear | 15.38 | 5.86 | 6.97 |
| Detail wait complete | 15.73 | 18.11 | 20.48 |
| Repeat pad on the same conservative path | 12.92 | 5.45 | 6.22 |
| Full resource transfer, decimal MB | 67.47 | 50.81 | 50.82 |

The detail queue shifts work later, so full detail took longer even as the early pad became available sooner. The warm target was missed. Chrome reported 3.78–4.44 MB of completed resource transfers through the final warm pad including the contact grid and starter artwork. The scheduled 2.5 trials reported zero through this point. Both used the same cache policy. Memory pressure and cache retention can vary. The data cannot establish why entries were unavailable.

### Frame pacing and retained objects

The original and final High WebGPU pad windows submitted 441 vs 262 calls and 3.64 vs 1.25 million triangles. The final three High trials pooled to 37.04 FPS, with a 10.42 FPS 1% low and an 85.4 ms p99. WebGL2 High reached 50.54 FPS, with a 13.14 FPS 1% low and a 64.2 ms p99. These tails matter even when mean FPS is in the target band. Ultra remains below 30 FPS. A Low trial that unexpectedly ran on WebGL2 is retained under a separate fallback label. Its replacement and the other two Low trials confirmed WebGPU.

The same High tour poses in 2.5 and 3 used 1728×972. Frame time went from 35.92 to 36.48 ms in the woods, 21.29 to 22.52 ms around the village and 19.13 to 18.53 ms at altitude. Each sample has only 20 frames. The dense woodland remains expensive. In the 1536×864 impact samples the visible effect averaged 24.72 ms in 2.5 and 24.64 ms in 3. Suppressing it saved 3.64 ms in the final build. The early ignition gap in the 2.5 hidden run is excluded from the effect estimates.

Ten Medium trials in a single session all returned 73 m, two rings, $7 distance and $8 ring rewards. The daily reward added $4 where eligible. The simulation, contact samples, run rules, input mapping and save schema are unchanged. Effects and scenery remain separate from the fixed-step gameplay. These runs check the stock course only.

The ten retry samples ended with no live smoke or fire. After explicit collections at the first and last retries, DOM nodes stayed at 197 and listeners at 63. Retained JS rose from 38.4 to 40.9 MiB. The harness also stores timing records. Renderer estimates went from 438.0 to 438.6 MiB, with 77 textures throughout. Geometry count went from 206 to 207. Program count rose from 115 to 117 on the second retry and then held. No sustained increase in renderer resources was evident over this window. Individual slow intervals remained, up to 108 ms around initial movement and 250 ms late in the smoke and results window. These measurements cannot rule out a leak over much longer sessions.

### Holding the camera still

At fixed native resolution with the adaptive pixel cap disabled, final WebGPU Low reached 59.22 FPS and Medium 45.09 FPS. The capped figures were 59.58 and 48.31 FPS. These are separate three-trial captures. Upscaling from the capped buffer offered a limited improvement on the pad. The standard adaptive policy remains available for heavier scenes.

The first weather comparison saw large variance, including 39% higher frame time in a clear High village and 48% in a clear Medium village. The second capture used the scheduled Phase 2.5 build, the same poses in the same order, and ran the two builds back to back. In that pass High took 3.09% longer in the clear village and 8.48% longer in the rainy village. The clear slab took 8.54% longer and heavy rain took 10.36% longer. That last result misses the 10% goal. Medium wet pavement held near 60 FPS. The Medium village repeat submitted fewer triangles in Phase 3 at the same camera pose. The spread and changing background work rule out a precise shader tax from these cross-build results.

Turning off the rain batch alone saved 2.27 ms across the three paired High experiments on the third art pass. Cloud coverage averaged 2.55 ms with one reversal. Simplified lighting and mist banks gave no consistent gain. The wet shader comparisons changed dry controls about as much as wet views, so they do not establish a reliable standalone reflection cost. For wet scenes the Medium preset uses fewer streaks and one ripple field while retaining reflections. These choices limit overhead without changing weather, contact, or visibility rules.

### Longer session and the results panel

A separate automatic-weather session lasted 243 seconds including startup, with 32 consecutive runs and retries. The minimum and maximum round averages were 39.20 and 47.90 FPS. Programs reached 117 in round two, then 119 in round 18 during the weather cycle, and held through round 32. Texture count stayed at 77. From the first to the last collected checkpoint, renderer estimates rose from 459.26 to 460.35 MB, geometry count from 204 to 206 and retained JS from 38.5 to 43.4 MiB. Chrome retained 200 nodes and 65 listeners at both checkpoints. All retries released live smoke and fire. The longer test does not establish that all heap growth is temporary.

During the longer test, the results panel used the original 6 px backdrop blur in 16 rounds and no blur in the other 16. The median worst interval after it appeared dropped from 61.6 to 55.6 ms. Seven of 175 observed intervals exceeded 75 ms with blur and three of 188 without. Overall means were close, 34.78 and 34.36 ms. This is a short observation window and weather changed over the session. The final CSS keeps the 92% opaque tinted panel and omits its backdrop filter on results only. The workshop remains unchanged. All other timed captures and the video predate this last panel-only adjustment.
