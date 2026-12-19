# Island offensive

Status — implemented locally

Owner files — `src/game/{mission-workshop.test.tsx}`, `src/ui/screens/payload.tsx`, `src/render/camera/opening-route.ts`, `src/render/environment/{course-view,city-view,fortress.test}.ts`, `public/assets/{intro,intel/end}.webm`, `src/config/finale.ts`, `src/game/{arc-session,career,campaign-save,app,intro,finale.test,mission-media.test}.ts`, `src/sim/{arc-run,finale.test}.ts`, `src/ui/{app-shell/types.ts,screens/garage.tsx,screens/garage.css,screens/target-list.tsx,hud/career-hud.tsx,hud/target-marker.tsx,hud/target-marker.css}`, `src/render/environment/{fortress,finale}.ts`, `assets-src/broadcast/{render.mjs,sequence.js,finale.js}`, `scripts/finale.py`.

## Campaign and workshop

The 23 objectives move outward across the 12 km course. Keep permanent save IDs. #23 remains ID 30. The final playable marker is the outer zone at 10.5 km. Career victory needs the final vehicle with Warhead 40 and the equipped purchase. Offer the Nuclear purchase on Sarmat immediately, with lock reason until Warhead 40, price, outstanding cost and equipped status. Persist the purchase and restore it across undo. Allow post-victory play with it equipped and three times ordinary blast reach. Highlight the next vehicle when all its predecessor’s tracks are complete.

In standalone Targets offer skip forward and jump to finale as an isolated preview. Loan the final vehicle, allow launching, victory film and retries, and return to the original career. Never pay, record damage, spend real currency or grant permanent completion in preview. Clear preview on menu exit. Keep normal practice separate. Power is automatic.

## Attackers and defenses

Keep only the fortress defence. Inside the final sphere launch a visible, fast scripted interceptor toward the player. Allow brief travel through the shell before the encounter ends in an airborne burst. No instant disappearance or ground damage.

## Fortress and film

Fill the enclosure with a sprawling command district using the existing original Blender models. Provide an airstrip, jets, motor pools, towers, hangars, a fortified center and roads. Group repeated meshes for cheap rendering. After victory, leave ruins. The final blast washes the screen white for one second, softened with reduced motion, before a longer scored film. Include Voss, the approaching shock front, parked jets and tanks struck in the yard and a wider view of collapsing buildings. Regenerate the opening distance title. Use fictional effects and timelines.

## Checks

Test purchase, load, isolation, reset, cadence, approach, impact, fleet and building coverage, mission playback and render the browser preview. Validate full tests, typecheck, lint and production build.

## Changelog

- Added Maintenance hangar at mission 16 and retained the final objective ID.

- Retired raids and added a campaign convoy, Iron Gate and the Warhead-only level gate.

- Implemented 20 mission previews, live workshop purchase states, finite-fuel endgame, delayed interception and the 13-second film. Kept the flight and film independent of the paid career in preview. The warning appears even during a coast. Bind the displayed radius to the active impact scale. Remove inactive sliders on loaned equipment.
- Verified the opening on desktop and phone-sized Chrome, the scout through the tank briefing, a full preview flight with keyboard steering, the unmuted finale through victory and a staged interception. The last preview screen kept the previous $20 balance and 104 m best. See [timing](campaign-pacing.md) for model assumptions and [Stage 01](../stages/stage-01-flight-sandbox.md) for checks.
