# Island damage migration

Status: implemented

Owner files: `src/game/campaign-save.ts`, `src/game/campaign-save.test.ts`, `src/game/career.ts`, `src/game/map-migration.test.ts`, `src/game/career.test.ts`.

An unmarked save uses the original 200 km map. Revision 2 uses the 100 km map. Revision 3 uses the 67.5 km map. Load both active and pre-reset damage from those layouts into the 40 km landscape for the 12 km course by translating matching lots and their impact points by the displacement of their district. Use the same displacement for nearby tree strikes. Keep heights, radii and power in metres or their original units. Preserve unmatched entries, including changed village models and distant strikes. Revision 4 uses the compact campaign. Revision 5 moved the barracks. Keep revision 5 coordinates in revision 6, which inserts the second hangar. Keep the wallet at version 4.

On pre-6 vehicle saves, add ID 44 without a payout only after the first hangar and Northgate have both been cleared, or after the finale. Apply this rule to the undo snapshot as well. Keep ID 44 playable and eligible for its single reward if the player reached only the first hangar. Save revision 6 on the next write.

For permanent structure IDs 4, 7 and 30, retain the key and translate the contact. Retired structures keep their original data. Only translate tree strikes whose radius reaches an original district footprint or permanent structure. Preserve an occupied destination key and its source if both are present. Rebuild matching horizontal placements using the shared layout functions, without loading the terrain. Actual terrain slopes can hide optional sheds. Check with `npm test -- src/game/map-migration.test.ts src/game/career.test.ts`.

## Changelog

- 2026-12-19 — Tested the inserted airfield objective, reset backup and preservation of existing damage and balances.

- 2026-12-18 — Verified revision 4 migration, including revision 3 city lots, tree strikes and retired IDs.

- 2026-12-18 — Moved saved damage from both prior maps and tested active and backup records.

- Added map revision 2 to career writes and translated active and backup scars during load. Verified matching models, changed lots, persistent structure contacts, unknown entries and reset across reloads.

- Defined migration coverage for cities, villages, reset backups and unrecognized records.
