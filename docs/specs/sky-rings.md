# Campaign route rings

Status implemented and tested locally · Stage 1

Owners — `src/sim/sky-rings.ts`, `src/game/{arc-session,app,career}.ts`, `src/ui/app-shell/types.ts`, `src/ui/hud/career-hud.tsx`, `src/ui/screens/garage.tsx`, `src/render/environment/sky-rings.ts` and the matching tests.

## Flight

Show a short chain of optional gold rings on the way to the current objective on all 23 missions. Keep the objective marker and usual flight controls. No mandatory gate, penalty, auto-steering, combo or objective changes. Use the launch point and current mission anchor, including the outer zone on the final mission. Keep the course fixed in flight, including on vehicle missions. Start new attempts with a fresh set. Show practice routes without awarding career cash. No gates in the free builder, between vehicles without a mission, or in the workshop.

Place 2–12 vertical hoops on a broad arc, oriented across the route. Adapt the size and spacing to the distance. Match the arc to the vehicle, using a lower arc for the Sarmat. Check the glowing rim against steep terrain at close intervals. Leave room before the objective and clear local ground and water. Reveal the route at liftoff to keep the angled pad view clear. Render at most the next three. Keep the completed flight’s route for replay, even after entering the workshop or changing gear. Use position to reconstruct the view during replay and backwards seeking. Hide all hoops at contact, through the explosion and in results.

## Layout

In game metres, let L be the horizontal route length. Ignore overlapping anchors under 1 m. Place two gates plus one per complete 900 m and one more from 450 m, capped at 12. For count N, distribute centres evenly from 0.8/(N+1) to 1−1.25/(N+1) of L, ending at 0.64 on two-ring routes. Add a parabolic arch to the line between the endpoints. The apex offset is 9.5% of L below 450 m, 10.5% for longer Sarmat runs and 17.5% otherwise.

Set the radius to 6.2% of L with an 8 m minimum, limited to 300 m and 21% of distance along the route. Sample the [outer glow](ring-view.md) at up to 2 m lateral intervals over 1.16 radii. Keep the sampled rim at least 1 m above ground or water. Sample only while preparing the flight.

## Earning

Count forward crossings of the circular opening using the whole fixed-step segment, even at high speed. Each hoop pays exactly $10 once per launch. Missing one leaves later rings available. No payout from proximity, reversing, recrossing the same hoop, replay, practice or Sandbox. On collection, show a short gold +$10 near the live earnings. Keep the amount through later distance updates, misses, interceptions and completion. Show the ring portion separately in the report. Never multiply the bonus with Income or ads. Preserve existing saves, distance, target bonuses and upgrade costs.

## Changelog

- The new Maintenance hangar uses its own anchor for the optional route.

- 2026-12-19 — Verified automatic first flight and separate distance, ring and target totals in Chrome. Independently checked ring counts on 111 simulated flights across all missions. Adjusted the Sejjil arc and ridge clearance. Replaying a finished attempt retains its original route.

- Specified optional mission routes and fixed $10 rewards. This replaces the retired single northbound course.
- 2026-12-18 — Retired the former combo activity.
- 2026-12-14 — Introduced the original ring activity.
