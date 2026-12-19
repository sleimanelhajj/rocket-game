# Endgame and creative play
Implemented locally. Owner files include src/config/target-course.ts, src/sim/world/target-course.ts, src/render/environment/course-view.ts, src/game/{app,arc-session,career}.ts and src/game/{endgame,endgame-session,new-vehicle-range}.test.ts.

The two hangars at missions 15 and 16 precede Northgate. Clear Stonecross to hear Voss send a tank column from his army base. Unlock Sarmat by finishing every Sejjil track and buying the vehicle. Missions 21–23 require Sarmat. One moving column counts as one objective. Its tanks follow the road from mission 22 and never attack the pad. A regular hit on the base leaves lasting partial damage and 50% integrity. A second hit, or a single Warhead 40 hit, clears it. Voss responds over the radio. The last mission is the fortress. Buying the nuclear option requires Sarmat, Warhead 40 and the displayed price. Fuel and propulsion levels are independent.

Keep one protected building mission at Westburn. Drop the Northgate restriction, automatic raids, daily modes and all their payouts. Keep the old save IDs valid. Unlock the free city builder on the home screen only after winning, separate from career. Reuse existing Blender assets for all placements. The creative flight may use any vehicle with all upgrades, with no payouts. Retain local building plans independently of campaign damage. Keep the existing test shortcuts in standalone builds only.

## Changelog
- Verify the two hangars as independent clears across reload. Award $110 then $112, continue to Northgate and leave the last three unlock rules intact.

- Stonecross is mission 20. Sarmat gates the same three objectives.
- Replace the late grind with a moving convoy, a two-hit compound and a final Sarmat mission. Add two Voss radio calls.
