# City districts

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Course](target-course.md), [Civilian scenery](civilian-scenery.md) |
| Owner files | `src/config/{city-sites,target-course}.ts`, `src/sim/world/{distance-world,target-course,structure-contact,city-sites.test}.ts`, `src/game/campaign-pacing.test.ts` |

## Layout

Use the compact course positions for authored Distance Run. Place a city around each of these five military props. Keep the streets, shops and other scenery after a clear. Leave the original settlements and both truck routes in place. Leave procedural terrain alone.

| Name | ID | Character |
|---|---:|---|
| Kilbrae | 16 | Quarry depots and open yards |
| Strathmore | 18 | Residential blocks with a commercial centre |
| Dunrock | 22 | Dense financial quarter and towers |
| Glenhaven | 25 | Garrison town with warehouses |
| Alderwick | 27 | High-rise centre with apartments |

Westburn and Eastbank flank the opening flight beyond the first small village. Lochside, Bracken, Northgate and Stonecross line the route north. Each of these six cities hosts one objective on an existing lot. Their seeds are independent of career IDs.

Use eight by eight blocks on a 108 × 96 m grid. Set 16 m streets around the blocks and a 22 m north–south avenue through a 104 × 88 m square. Keep the plaza clear. Buildings on an approach can absorb hits until demolished. Vary building density, skylines and curb parking by district. Keep people on straight sidewalks clear of vehicle lanes. The plaza, street life and variation between buildings draw on the [Cinematic City overview](https://github.com/Prithvi-Web/cinematic-city-blender). All positions and models are original.

Grade a 448 × 400 m half-extent into the existing target area, excluding vegetation. Use the existing shore and apron protection and two-cell blend. A 600 m radius encloses each district. The shared layout supplies world coordinates, base elevation, yaw in radians, road rectangles, a plaza flag and walker origins and displacements.

Start a second military vehicle on each of the five original plazas, 29 m north and 40 m farther east or west from the centre, on the same side as the city. Tanks remain on the level patch. Supply trucks follow the [street circuit](truck-motion.md). The [course table](target-course.md#course) gives the names, IDs and separate first-clear awards. After the original objective, activate the vehicle for a separate flight. Previously completed careers retain their existing clears.

## Contacts

Use swept boxes at authored yaw for all static city models, including parked cars and lights. Keep pedestrians cosmetic. Award only existing objective and distance rewards. Keep the current Radius rules for nearby campaign objectives.

| Model | Width × height × depth (m) |
|---|---|
| Crown | 32 × 124 × 26 |
| Pinnacle | 30 × 180 × 28 |
| Tower | 26 × 72 × 26 |
| Offices | 32 × 38 × 24 |
| Apartments | 32 × 23 × 22 |
| Shops | 28 × 11 × 20 |
| Depot | 38 × 12 × 28 |
| ParkedCar | 1.9 × 1.5 × 4.4 |
| StreetLight | 0.4 × 6 × 1.5 |

## Checks

- [x] Verify dry, level streets and footprints, clear sidewalks and no building overlaps on Island 01.
- [x] Check swept contacts after a clear, saved obstruction removal and the existing settlements.
- [x] Check 23 urban contacts across eleven cities and test [campaign progression](campaign-pacing.md) separately.

## Changelog

- Added objectives in all districts without duplicating a building. Verified 2,222 urban building lots, four city commanders, three city headquarters and two research centers.

- Expanded five original grids around their unchanged cores and added six cities for 2,222 damageable buildings including 414 Towers, 109 Crowns and 51 Pinnacles. The shared map keeps all 40 objectives. Verified dry level lots, road clearances, swept hits and post-collapse passage on Island 01. Ran the 40-marker simulation without changing guidance or rewards.

- Planned the expansion to eleven cities on eight by eight blocks. Keep the original lots, save keys and open approaches, add destructible 124 m and 180 m landmarks, extend the street surfaces and gardens, and fit the new skyline in workshop previews.

- Added [one commander in each city](ground-campaign.md) using an existing apartment. Persist its rubble and reduce its collision height after completion.

- 2026-12-18 — Verified separate vehicle clears, a clear route inside each plaza and replay after loading a finished 30-site save.

- 2026-12-18 — Specified one further objective inside each square, with open approaches and independent clears.

- 2026-12-18 — Implemented the five layouts and terrain grading. Stored the full district list on the world so filtering the active objectives leaves all contacts intact. Tested every static instance after a clear and checked that an unrelated tower contact earns no objective credit.

- 2026-12-18 — Specified five districts, collision geometry, shared layout and grading.

- 2026-12-18 — Bound Westburn and Northgate command centers to existing office lots and verified all four command buildings against the physical contact and saved rubble systems.

### Compact map — implemented

Preserve each local street grid and building count. Keep vehicle clearances, routes, safehouses, rubble, level foundations and existing building scales. Fit the eleven districts to the 10× Distance Run grid. Reuse individual high rises, offices and depots as objectives. Test direct contacts, persisted destruction and multi-building damage at large game radii. Owners include `src/config/{target-course,city-sites}.ts`, `src/sim/world/command-posts.test.ts` and `src/render/environment/city-view.ts`.
