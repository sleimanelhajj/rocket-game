# Persistent building damage

Status — implemented
Owner files — `src/sim/world/{building-damage,structure-contact,target-course}.ts`, `src/config/{airfield,target-course,civilian-sites,village-dressing}.ts`, `src/game/{app,arc-session,career,campaign-save}.ts`, `src/render/environment/{settled-buildings,rubble-layer,building-breakup,city-view,civilian-scenery,scenery-impact,course-view,airfield-view}.ts` and associated tests.

Ground hits leave permanent damage in the current career. Save one entry per affected building alongside the wallet at impact, including direct hits, nearby damage and unmarked streets, villages and outbuildings. Keep surviving sections after a partial hit. Keep supported bays outside a partial impact standing even on small buildings. Compare roof vertices after plane cuts, as fracture subdivision changes their count. A second strike on the damaged structure can finish it. A fully collapsed structure stays down. Its ground rubble replaces tall collision, including when an objective becomes available later. Keep each objective's existing order and reward. A damaged objective still requires its own clear.

The live collapse owns the impact shot. Keep the exposed interior slabs in one static, culled draw per damaged district. Rebuild static rubble from the saved local damage pattern when a site comes into view again, in both near and far views. Reuse authored geometry, cull debris with its district and release physics resources after the shot. Replays use the preflight state. No ongoing debris simulation or unbounded list of past flights.

Keep existing v4 saves valid. Ignore malformed entries, retain the old fallback for cleared buildings, share the career save with portal storage and restore damage on undo. Reset clears damage. A practice session has a separate temporary map that survives practice retries and disappears on exit. Other scenery and rewards are unchanged.

## Radar

Keep the broken dish and platform after clearing a campaign radar. Restore the settled geometry from a full `target:<id>` strike at the original contact. Keep nearby, uncredited radar damage temporary and retain the previous hidden-prop fallback in saves without a strike record.

## Hangar aircraft

Retain the first wreck of each aircraft caught in a partial strike. The only extra damage records are `jet:7:JetA`, `jet:7:JetB` and `jet:44:JetB`. Each uses the ordinary validated strike shape and has no separate reward. A full collapse already covers every remaining aircraft. Reuse the 15 × 6 × 22 m game boxes and local offsets from the [airfield layout](target-course.md) in the live shot, saved wrecks and contacts. Treat each destroyed aircraft as low rubble. Approaches above that rubble pass through an otherwise open bay. A neighbouring blast, replay rewind and a career reload must all keep earlier wrecks in place.

## Acceptance

Verify partial and complete damage, missed impacts, another visit after reloading the save, reset and undo, new practice flights, both detail levels and contact over the remains of a previously tall building.

## Changelog

- 2026-12-19 — Kept radar wreckage after reload. Verified independent parked-aircraft damage and low contact over the rubble through two strikes and a save round trip.
- 2026-12-19 — Preserve the optional terrainContact boolean for [craters](impact-craters.md). Tree damage from a building strike must not suppress subsequent terrain damage within the same area.

- Delayed live swaps until the front reaches the wall. Limited total collapse to the inner 36% of blast reach and made partial damage depend on distance from the facing surface.

- 2026-12-18 — Saved individual lots and objective structures in v4. Verified 13 damaged buildings, including five partial collapses, after a Chrome reload in Kilbrae. Entering practice showed the intact district. Returning to career restored the damaged district and the same wallet. Ground debris is reconstructed deterministically, so individual chips can differ from the live physics animation. Full collapses use a 1.8 m contact height. Partial collapses retain the original coarse contact box.

## Tree history and larger cities — implemented

Owner files — `src/sim/world/building-damage.ts`, `src/game/{campaign-save,career,arc-session,app}.ts`, `src/render/environment/tree-strikes.ts`. Save a finite, sanitized list of ground contacts with the map, using the same contact point, reach and power as the live animation. Keep the preflight record until impact playback ends and for replay. Allow a separate practice history. Reset and undo include trees. Preserve existing v4 saves. Allow all new city lots within the save limit.

- 2026-12-18 — Fallen trees retain the orientation of the first hit across forest batches, distance changes and reloads. The campaign stores up to 8,192 distinct strike areas. Verified a Kilbrae impact, career reset, undo and reload with 13 damaged buildings and one strike area.

## Compact campaign

Use [map revision 4](map-migration.md) for existing player saves and reset backups. A blocking building can be destroyed on an earlier attempt. If an inactive objective already collapsed, point its live marker at its remaining rubble when it activates. Keep its award available once. Practice uses its own damage. Owners include `src/game/arc-session.ts`, `src/game/distance-goals.test.tsx`, `src/game/campaign-save.ts` and `src/sim/world/command-posts.test.ts`.

Changelog — Shared the corrected contact height with the active marker, verified practice isolation and migrated matching lots on older saves.

## Impact update

Chip only facing bays on wave arrival. Reserve collapse for the inner zone or direct strikes. Repeated distant grazes cannot finish a structure. Preserve strikes through 720 m.
