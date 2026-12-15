# Civil flight study

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `src/civil/study.ts`, `src/render/civil`, `src/ui/screens/flight-study.tsx`, `src/game/app.ts` |

Use one civilian research flight for the opening view and primary activity. Reconstruct New Shepard NS-13 as described in [Blue Origin's flight report](https://www.blueorigin.com/news/new-shepard-mission-ns-13-launch-updates). Mark interpolated motion explicitly. The historical study has no targets or steering. It cannot change careers or be selected for arcade play. Preserve Play, Distance Run, Highland Drive and Settings. Missing model data must leave the existing menu usable.

## Acceptance

- Start at the pad, default to the reference finish. Select full-stack, capsule or booster framing, drag to inspect from any side, adjust distance, select a cosmetic finish and restore the default. Save only the finish preference.
- Play, pause and seek the reconstructed flight in seconds, including backward across separation. Offer 1× to 32× review. Stop on touchdown, support replay and return home. Elapsed profile time stays independent of rendering speed. Suppress motion in a hidden tab.
- The capsule stays in view through separation, coast and canopy descent. Use one Three renderer with a distinct scene. Terrain and stage are illustrative. Display model altitude, signed velocity and vertical coordinate acceleration. Show a plot and allow CSV export. Let students compare gravitational acceleration and the reading of a virtual scale under a test mass. Label assumptions and evidence in the game.
- Test reference persistence, invalid storage, speed changes, pause, restart, camera limits, scale readings, display on touch and desktop, WebGPU, WebGL2 and arcade regressions.

## Classroom walkthrough

1. Choose **Inspect** to orbit, zoom, compare exterior views and select a finish. Reference is the original visual study. Optional finishes change only the accent colour.
2. Choose **Launch study**. Set playback to 1× for mission time, or accelerate to 32× for a review. Click the altitude plot to seek. The event buttons pause at named points. The [profile notes](new-shepard-profile.md) distinguish published observations and estimates. Flight data opens an in-game summary and source link.
3. Select **Apogee**, then **Scale experiment**. Compare the nearly zero floor reaction with local gravity. Change the test mass, then seek to the ground. The ideal horizontal scale reads the vertical support force on the loose mass. A mass of 1 kg at rest on the ground reads about 9.8 N. A mass falling with the capsule reads nearly zero. The model ignores tilt and motion inside the cabin.
4. Export the CSV. It contains the model at integer seconds 0 through 609 plus the exact estimated turning point, with positive vertical speed upward. These are reconstructed samples. The scale uses the mass selected at export. The script does not simulate a changed vehicle load.

The model represents the capsule's vertical flight only. Lateral separation in the landscape, staging, the illustrative canopies, sound and viewing angles are artwork. The simulation stops at touchdown. The vehicle has no steerable path, environmental inputs, booster return or validation for engineering decisions. The powered ascent and atmospheric return use interpolation, with a gravity model during free fall. The game offers no claim of exact external geometry or point-by-point accuracy.

## Reproduce

Use Node 22.18, Chrome and the locked npm dependencies. Start the development server with `npm run dev`. Run the following from the project root for a production check.

```powershell
npm ci
npm run typecheck
npm run lint
npm test -- --maxWorkers=4
npm run build
node scripts/check-study.mjs dist/review
node scripts/play-release.mjs dist/arcade
```

Both scripts accept an optional second argument pointing to a different build directory. To force WebGL2 run the study check with `$env:WEBGL='1'`. For a silent browser recording install the Playwright video encoder with `npx playwright-core install ffmpeg` and set `$env:MOVIE='1'`. Clear those variables between runs. No game hooks are needed. The study's fallback for missing model data is the existing arcade menu.

## Changelog

- 2026-12-15 · Integrated the profile, inspection cameras, animated descent and data export.

- 2026-12-15 · Defined student flight study and camera behaviour.
