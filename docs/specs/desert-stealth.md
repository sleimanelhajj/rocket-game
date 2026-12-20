# Drone Campaign aircraft artwork

Status: implemented

Owner files: `assets-src/blender/build_desert_stealth.py`, `public/assets/models/desert-stealth.glb`, `src/render/missile/desert-stealth.test.ts`.

## Exterior design

Give each game model a distinct silhouette at a distance. Use canards and paired outward fins for Kizilelma, a cranked light grey wing for X47B and a wide graphite arrow with a scalloped trailing edge for Okhotnik. Use original metric exterior models, fictional markings, panel seams, faded paint, intake lips, exhaust recesses and outlined gear doors. Include an independent retractable undercarriage with tires, recessed hubs, braces and struts. Their roles in Drone Campaign are fictional.

Public photo references for silhouettes and paint only include [Kızılelma](https://www.thedrive.com/uploads/2022/11/21/Kizilelma_TOPSHOP.jpg), [X-47B](https://wall.alphacoders.com/big.php?i=1076523) and [Okhotnik](https://medium.com/%40Forensic-Archive/russias-s-70-okhotnik-shot-down-by-its-own-su-57-over-ukraine-territory-c5af85aefc10). No reference media ships.

## Validation

Run Blender 5.3 with `--background --factory-startup --python assets-src/blender/build_desert_stealth.py`. Test the three named meshes with Vitest. Check baked color, the metric envelopes and wheel heights below, Y up, nose towards negative Z and readable silhouettes in a render.

Follow [Drone departures](drone-departures.md). Keep the airframe centered along its length and span. Give every root a child mesh named `Gear` plus the root name, aligned with the root for runtime retraction. Use three rigid leg meshes named `NoseLeg`, `PortLeg` and `StarboardLeg` followed by the aircraft name. Each starts at zero rotation and unit scale, with a pivot at the belly. Attach the matching `NoseWheel`, `PortWheel` or `StarboardWheel` mesh at its axle for local X rotation. Fold the nose leg aft and the main legs inward without compressing the tires. Keep exterior details cosmetic. Use one vertex-painted material per mesh.

| Root | Length (m) | Span (m) | Wheel contact below origin (m) |
|---|---:|---:|---:|
| Kizilelma | 14.5 | 10 | 1.85 |
| X47B | 11.63 | 18.93 | 2 |
| Okhotnik | 14 | 20 | 2.3 |

Additional landing references include [Kızılelma in flight](https://www.indiatoday.in/india/story/turkey-drone-giant-baykar-fighter-jet-test-strategic-implications-for-india-2691233-2025-03-09) and [X-47B carrier trials](https://newatlas.com/x-47b-unmanned-autonomus-refueling/37137/).

## Changelog

- Added rigid hinges and wheel pivots on all three jets. Checked the 1,950,584-byte export for axle alignment, ground contact and wheel clearance at full fold.

- Rebuilt the three metric jets and separate moving gear in Blender 5.3.1. Verified the 2,051,232-byte export with the fleet and artwork tests. Inspected top, front and rear views after reimport.

- 2026-12-20 — Built the 789,420-byte GLB in Blender 5.3.1 with one mesh per aircraft. Confirmed the loader test fails before export and passes afterward. Reimported the GLB and inspected front, rear and underside renders.

- 2026-12-20 — Defined three fictional game exteriors and the shared coordinate convention.
