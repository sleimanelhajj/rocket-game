# Distance Run art acceptance

Keep the arcade simulation and existing presentation cameras. The player sees a single fictional WX-17 at every upgrade level. The starter paint, trim and geometry must stand alone without the optional meshes. All exported surfaces need UVs. The primary material needs embedded, independently sampled base color, tangent normal and occlusion/roughness/metallic maps. Keep the editable Blender scene and the full texture sources separate from runtime assets.

The ground effect always follows the Distance Run path, including its delayed prop cue. Remove the alternative mode selector and unused separation cue. Preserve the distinct water, bounds and midair results, pause and reset.

Capture an unmodified reference and the candidate at the same fixed step, viewport, tier and camera settings. Inspect the actual workshop, launch pad, flight, impact and retry. Isolate the same GLB under neutral, outdoor and overcast light, then check the join lines, markings, shading, underside, animation pivots and starter through fully upgraded silhouette. Repeat after corrections, including an independent screenshot review. The inspection harness must never be imported by the game.

## Reproduction

Use Chrome with the existing Playwright development dependency. Set `ROUND_ROOT` to a clean reference tree to capture the old artwork with the same scripts. Keep all captures outside the game distribution.

```powershell
node scripts/hero-review.mjs ../review 1920 240
$env:CHECK_UPGRADES = "1"
node scripts/round-check.mjs capture ../review high 1440 1
$env:CHECK_UPGRADES = "0"
node scripts/round-check.mjs movie ../movie high 1440 1
$env:RATE = "60"
$env:FILM_IMPACT = "1"
node scripts/round-check.mjs capture ../impact high 1440 1
```

Play the two turn sequences at 30 fps and the 60 Hz contact sequence at 20 fps. The game capture uses its live animation clock. The two still-image comparisons and impact frames use fixed sampling.

## Visual references

[Afterlight](https://developers.openai.com/blog/building-afterlight-with-astra) and [Heliostat](https://github.com/nbonamy/3d) informed the use of offline occlusion with moving specular highlights. [Building games with Astra](https://developers.openai.com/blog/how-to-build-games-with-astra) and the [3D FPS demonstrations](https://github.com/cktang88/3d-fps) informed the repeatable browser comparisons. [Ninth Sun](https://nikomedia.at/games/ninth-sun/showcase/) separates editable working files from runtime exports. The [Astra showcase](https://github.com/flowith-ai/awesome-gpt-6.3-astra) provided a reference for pairing stills with playback clips.

For surface studies, compare exposed metal to coated material in [Poly Haven’s painted metal scans](https://polyhaven.com/a/rusty_painted_metal) and the [Substance PBR guide](https://community.adobe.com/havfw69955/attachments/havfw69955/substance-3d-assets-and-community-assets/438/2/PBR%20Guide%202018%20version.pdf). The [packed flipbook breakdown](https://asher.gg/blog/wp-content/uploads/2019/11/Creating_Visual_Effects_with_Unreal_Engine_and_Houdini.pdf) informed the separate heat, density and shading channels. All runtime artwork for this pass was authored locally.

## Review on 15 December 2026

- Recorded the prior build at `7011793`. Its 21 mesh primitives had no UVs, and the 11 materials used no images. Compared fresh profiles at the same 1440 × 810 High preset and matching 1920 × 1080 inspection angles.
- The first pass made the seams and markings readable. Large type, regular caps, scattered chips and raised trim made it look miniature. Scaled down the graphics and hardware, refined the shape transitions, added contact shading and localized the paint wear.
- A blind visual review flagged a pale overlap in the dark rear trim, powdery enamel and overly rigid smoke streaks. Corrected the overlapping surfaces, balanced the edge highlights and albedo, sharpened the marks and broke up the streaks. A fourth effects pass thinned the isolated bright dust patches near the ground.
- Verified the same starter outcome and retry in Chrome on WebGPU and WebGL2. Production touch checks cover portrait and landscape, controls, settings persistence, replay and retry. The edited artwork targets the existing camera scale. Fine print becomes visible primarily at close range. The self-shading inside the individual plume frames has a baked direction.
