# Island damage migration

Status: implemented

Owner files: `src/game/campaign-save.ts`, `src/game/career.ts`, `src/game/map-migration.test.ts`, `src/game/career.test.ts`.

An unmarked save uses the original 200 km map. Revision 2 uses the 100 km map. Revision 3 uses the 67.5 km map. Load both active and pre-reset damage from those layouts into the 40 km landscape for the 12 km course by translating matching lots and their impact points by the displacement of their district. Use the same displacement for nearby tree strikes. Keep heights, radii and power in metres or their original units. Preserve unmatched entries, including changed village models and distant strikes. Write map revision 4 on the next ordinary save. Never migrate revision 4 again. Keep wallet version 4, career balances, active objective IDs and daily progress. Drop IDs that no longer exist in the course.

For permanent structure IDs 4, 7 and 30, retain the key and translate the contact. Retired structures keep their original data. Only translate tree strikes whose radius reaches an original district footprint or permanent structure. Preserve an occupied destination key and its source if both are present. Rebuild matching horizontal placements using the shared layout functions, without loading the terrain. Actual terrain slopes can hide optional sheds. Check with `npm test -- src/game/map-migration.test.ts src/game/career.test.ts`.

## Changelog

- 2026-12-18 — Verified revision 4 migration, including revision 3 city lots, tree strikes and retired IDs.

- 2026-12-18 — Moved saved damage from both prior maps and tested active and backup records.

- Added map revision 2 to career writes and translated active and backup scars during load. Verified matching models, changed lots, persistent structure contacts, unknown entries and reset across reloads.

- Defined migration coverage for cities, villages, reset backups and unrecognized records.
