# Island damage migration

Status: implemented

Owner files: `src/game/campaign-save.ts`, `src/game/career.ts`, `src/game/map-migration.test.ts`, `src/game/career.test.ts`.

An unmarked save uses the original 200 km map. Load both active and pre-reset damage into the 100 km map by translating matching lots and their impact points by the displacement of their district. Use the same displacement for nearby tree strikes. Keep heights, radii and power in metres or their original units. Preserve unmatched entries, including changed village models and distant strikes. A map revision of 2 covers both records on the next ordinary save. Never migrate marked records again. Leave wallet version 4, career data, completed IDs and daily progress intact.

For permanent structure IDs 4, 7, 25 and 30, retain the key and translate the contact. Retired structures keep their original data. Only translate tree strikes whose radius reaches an original district footprint or permanent structure. Preserve an occupied destination key and its source if both are present. Rebuild matching horizontal placements using the shared layout functions, without loading the terrain. Actual terrain slopes can hide optional sheds. Check with `npm test -- src/game/map-migration.test.ts src/game/career.test.ts`.

## Changelog

- Added map revision 2 to career writes and translated active and backup scars during load. Verified matching models, changed lots, persistent structure contacts, unknown entries and reset across reloads.

- Defined migration coverage for cities, villages, reset backups and unrecognized records.
