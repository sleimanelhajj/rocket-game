# City districts

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Course](target-course.md), [Civilian scenery](civilian-scenery.md) |
| Owner files | `src/render/environment/{city-gardens.test,city-view,city-view.test,road-surface}.ts`, `src/config/{city-sites,target-course}.ts`, `src/sim/world/{distance-world,settled-terrain,target-course,structure-contact,city-sites.test}.ts`, `src/game/campaign-pacing.test.ts` |

## Layout

Omit pedestrian instances and their updates from Basic and Full CrazyGames builds, including replays and Sandbox. Preserve standalone walking, city geometry, mission actors and scoring. Check the same district both before and after a blast in all three builds.

Use the compact course positions for authored Distance Run. Preserve these five original district seeds. Keep the streets, shops and other scenery after a clear. Retain rural settlements and the valley truck. Leave procedural terrain alone.

| Name | ID | Character |
|---|---:|---|
| Kilbrae | 16 | Quarry depots and open yards |
| Strathmore | 18 | Residential blocks with a commercial centre |
| Dunrock | 22 | Dense financial quarter and towers |
| Glenhaven | 25 | Garrison town with warehouses |
| Alderwick | 27 | High-rise centre with apartments |

Westburn and Eastbank flank the opening flight beyond the first small village. Lochside, Bracken, Northgate and Stonecross line the route north. Each of these six cities hosts one objective on an existing lot. Their seeds are independent of career IDs.

Start with eight by eight blocks on a 108 × 96 m grid. Set 16 m streets around the blocks and a 22 m north–south avenue through a 104 × 88 m square. Keep the plaza clear. Buildings on an approach can absorb hits until demolished. Vary building density, skylines and curb parking by district. Keep people on straight sidewalks clear of vehicle lanes. The plaza, street life and variation between buildings draw on the [Cinematic City overview](https://github.com/Prithvi-Web/cinematic-city-blender). All positions and models are original.

Grade a 665 × 400 m half-extent into the existing target area, excluding vegetation. Keep the existing shore and apron protection. Blend the edges into the surrounding relief over several hundred metres while preserving foundations, kerbs and road profiles. A 770 m radius encloses each district. The shared layout supplies world coordinates, base elevation, yaw in radians, road rectangles, a plaza flag and walker origins and displacements.

Keep one objective per city. Kilbrae has the plaza radar, and the other cities use actual buildings. The [course table](target-course.md#course) gives the remaining objectives and first-clear awards.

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
- [x] Check 11 urban contacts across eleven cities and test [campaign progression](campaign-pacing.md) separately.

## 12 km course

The 11 districts have 2,714 buildings, an increase of 492. Two columns of cities share north–south avenues and a road from Lochside to Bracken connects both sides. Reserve the connecting roads from vegetation, including their shoulders. Terrace four hillside districts so the links rise less than 0.36 m per horizontal metre.

Give all eleven towns distinct street outlines with corner cutbacks and varied neighbourhood widths. Add winding east–west links, a village spur and an airfield approach. Road grading must preserve the airport, building foundations and village contacts.

## Changelog

- Restrict pedestrian rendering to standalone play for the portal suitability review.

- 2026-12-19 — Blended the edges of the actual occupied blocks into the hills across up to 12 grid cells. Verified road kerbs, building footprints, rural edges and selective full detail on the course.

- 2026-12-18 — Verified 11 different outlines and 14 graded links including three crossings, the airfield and two villages.

- 2026-12-18 — Each city gains 20 edge blocks and 80 buildings.

- 2026-12-18 — Moved all eleven districts and kept all 2,222 building lots. Checked 18 urban objectives and one remaining plaza objective per original district.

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

Preserve each original downtown block. Keep vehicle clearances, routes, safehouses, rubble, level foundations and existing building scales. Fit the eleven districts to the 4× Distance Run grid. Reuse individual high rises, offices and depots as objectives. Test direct contacts, persisted destruction and multi-building damage at large game radii. Owners include `src/config/{target-course,city-sites}.ts`, `src/sim/world/command-posts.test.ts` and `src/render/environment/city-view.ts`.
