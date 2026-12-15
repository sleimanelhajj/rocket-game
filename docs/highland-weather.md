# Highlands in changing light

Select Distance Run, press Play and open **View**. Try **Heavy rain** in daylight, then **After rain** and **Golden hour**. The showers change during play. Paused previews take effect immediately. The automatic cycle leaves damp ground behind as the sun comes out. For the mountain skyline, try **Morning** with **Valley mist**.

[Sky and weather](specs/sky-weather.md) covers the saved choices, timing, altitude fade and shader inputs. [Ground plume art](cinematic-art.md) explains how the existing artwork responds to light, contact and wind. [Feature timings](feature-costs.md) lists individual experiments. See the [three-build measurements](performance-results.md) for delivery, frame tails and resource counters.

## Rendering choices

- The sun, hemisphere light, horizon and sky probe share the same daylight controls. Distant crests fade with angle and cloud cover. The skyline is a scenic layer with no parallax. The low-cost Near setting skips probe filtering. Rendering stays in linear space until the final display transform.
- The two cloud layers share the sky draw. Precipitation uses a single camera-relative batch, capped at 128, 464, 896 or 1,344 streaks by effects tier. Cloud coverage, light, wetness and rain intensity blend independently of the simulation.
- [Lagarde's wet-surface study](https://seblagarde.wordpress.com/2013/03/19/water-drop-3a-physically-based-wet-surfaces/) illustrates the difference between damp porous surfaces and standing water. Here the material darkens first. Shallow depressions fill unevenly as the effective water level rises. Two scales of relief, scan detail, material type, road crown, wheel tracks and slope shape the pavement masks. The terrain keeps its existing normals and material weights. Surface water is cosmetic and never changes world heights or contact.
- A shared 256×256 texture carries relief, ripple offsets and phases. Rain generates waves and brief splash highlights near the camera. Low keeps a horizon tint and grazing-angle highlights. Medium adds a broken sky reflection, near ripples and apron silhouettes. High and Ultra layer another ripple field. The 384×384 local map approximates static yard equipment and nearby trees. It omits moving objects, and it can miss fine edges. No additional full scene is rendered per puddle.
- The original animated volume sheets provide the smoke and flame shapes. [Epic's flipbook workflow](https://dev.epicgames.com/documentation/en-us/unreal-engine/niagara-flipbook-baker-quick-start-guide-in-unreal-engine) describes the bake and playback approach. The project uses its own bake and runtime shader. The light and weather affect the visual playback only. No third-party artwork or runtime fluid solver was added.

## Image review

1. The first village and mountain views lost distant contrast. Adjusted the sky exposure and skylight balance, tested the sun through cloud and moved the review camera to a clear sight line for golden hour. Added a grazing view over the slab to check reflections.
2. Compared wet materials on WebGPU and WebGL2. Corrected the view-space normal handling and inspected ground contact and highlights through the full impact sequence. The comparison uses the same camera and stepped presentation clock.
3. Refined cloud detail, shadow tint and the silhouettes in reflected sky. The close forest view exposed edge-on crown cards. Fading the horizontal cards at low angles and clamping foliage textures removed those lines in the final capture. Shorter, varied rain and less glare on gravel preserve ground detail.

## Reproducing the visual review

Use the local production capture setup in [performance.md](performance.md). Store comparable builds under p2, p25 and p3 in the same lab directory. Use the corresponding lab build script for each revision. The p2 reference predates instrumentation. Perform the following runs serially on the same display, after the performance matrix. Use tour on all three builds, film on p2 and p3, and layers on p25 and p3. The gallery reads the saved files and never sends the captures to the application server.

```powershell
$build = Join-Path $lab 'p3'
node scripts/lab-run.mjs $build tour high webgpu
node scripts/lab-run.mjs $build nofx high webgpu
node scripts/lab-run.mjs $build layers medium,high webgpu
node scripts/lab-run.mjs $build weather high webgpu
node scripts/lab-run.mjs $build film high webgpu
node scripts/lab-run.mjs $build movie medium webgpu
node scripts/lab-run.mjs $build weatherfilm high webgpu
node scripts/lab-report.mjs $lab
node scripts/lab-cost.mjs $lab
node scripts/lab-gallery.mjs $lab
```

The feature switch runs live under art3, the third visual pass before the final canopy and rain polish. To repeat them, build that directory with lab-build and run the following. The surface variant is the full reference.

```powershell
$review = Join-Path $lab 'art3'
node scripts/lab-run.mjs $review isolate high webgpu
foreach ($cut in 'surface','reflect','wet') {
  $env:OVERRIDES = @{auditCut=$cut} | ConvertTo-Json -Compress
  node scripts/lab-run.mjs $review isolate high webgpu 1 "-$cut"
}
Remove-Item Env:OVERRIDES
node scripts/lab-cost.mjs $lab
```

Set the FFMPEG environment variable to an executable with libx264 and drawtext if ffmpeg is outside PATH. Open gallery/index.html or serve that directory locally. The gameplay and weather recordings use browser capture timestamps and silent 30 FPS video. The displayed game counter uses actual frame intervals. Screen recording adds work and can drop captures. The comparison plays 36 simulation samples per second at 12 samples per second, or one-third speed. These movies are excluded from the benchmark.

### Additional performance checks

For Low and Medium at native resolution, set `$env:OVERRIDES='{"adaptiveResolution":false}'` in the review shell and run `node scripts/lab-run.mjs $build matrix low,medium webgpu 3 -native`. Clear the override before running the other views. For the paired weather check, repeat layers with the four common keys clear, storm, dry and combined from the isolation object in lab-run. Pass those poses as JSON in the POSES environment variable and use the suffix -paired. The scheduled Phase 2.5 reference for these comparisons includes the final optional-download queue.

The stress pass uses `$env:ROUNDS='32'`, `$env:WEATHER='auto'` and `$env:TEST_RESULTS_BLUR='1'` with `node scripts/lab-run.mjs $build stability medium webgpu 1 -extended`. This adds a DOM observer and changes only the results panel backdrop for a subset of rounds. Keep it separate from the standard ten-round sample.
