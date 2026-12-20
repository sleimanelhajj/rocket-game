# Stage 01 · Tactical Missile Launcher

Status implemented locally, portal and player trials pending.

The [campaign chooser](../specs/campaign-chooser.md) offers rockets and drones from the first menu. Defeat Voss to unlock Drone Campaign and Sandbox on the same 23-mission island. Standalone private testing opens drones independently.

| Area | Current spec | Owner files |
|---|---|---|
| Campaign chooser | [Access and progress](../specs/campaign-chooser.md) | src/game/{campaign-access,career,campaign-save}.ts, src/ui/screens/main-menu.tsx |
| First flight, film and fleet | [Campaign](../specs/campaign-flight.md) | src/game/{app,intro,arc-session}.ts, src/render/missile/fleet.ts, assets-src/blender/build_campaign.py |
| Desktop steering selection | [Controls](../specs/controls.md), [settings](../specs/settings.md) | src/game/player-input.ts, src/game/settings/, src/ui/screens/ |
| Arcade steering and camera | [Run](../specs/arc-run.md), [camera](../specs/camera.md) | src/sim/arc-run.ts, src/game/player-input.ts, src/render/camera/ |
| Opening and narration | [Film](../specs/opening-film.md), [audio](../specs/broadcast-audio.md) | assets-src/broadcast/, assets-src/audio/, src/game/intro.ts |
| Eleven cities along the 12 km course | [Layout](../specs/city-sites.md), [view](../specs/city-view.md), [Blender art](../specs/city-art.md), [parks](../specs/city-gardens.md) | src/config/city-sites.ts, src/render/environment/city-*.ts |
| Terrain refresh and shader warmup | [Frame stalls](../specs/loading-stalls.md) | src/render/environment/terrain-surface.ts, src/render/effects/warm-scene.ts |
| 23 objectives, workshop, migration and rewards | [Career](../specs/career.md), [course](../specs/target-course.md), [screens](../specs/screens.md) | src/config/{career,target-course}.ts, src/game/{career,campaign-save}.ts, src/ui/screens/garage.tsx |
| Drone Campaign | [Chapter](../specs/desert-front.md), [fleet](../specs/drone-catalog.md), [camera](../specs/desert-chase.md), [workshop](../specs/drone-workshop.md), [session](../specs/drone-session.md), [replay](../specs/drone-replay.md), [sound](../specs/drone-sound.md), [save](../specs/drone-portal.md) | src/game/{app,arc-session,career,player-input}.ts, src/sim/arc-run.ts, src/render/missile/drone-fleet.ts, src/ui/screens/garage.tsx, assets-src/blender/build_desert_*.py |
| Runway, two hangars and three aircraft | [Maintenance](../specs/maintenance-bay.md), [films](../specs/airfield-films.md) | assets-src/blender/course_maintenance.py, assets-src/broadcast/airfield.js, src/config/{airfield,mission-media}.ts, src/render/environment/airfield-view.ts |
| Landmark destruction and camera | [Sequences](../specs/signature-collapse.md), [damage](../specs/building-damage.md) | src/render/environment/{signature-collapse,headquarters-lights}.ts, src/render/camera/signature-impact.ts |
| Regions and flight guidance | [Campaign playability](../specs/campaign-playability.md) | src/config/campaign-regions.ts, src/game/{arc-session,player-input}.ts, src/ui/screens/flight-guidance.ts |
| Optional gold routes | [Rewards](../specs/sky-rings.md), [hoops](../specs/ring-view.md) | src/sim/sky-rings.ts, src/render/environment/sky-rings.ts, src/game/{arc-session,career}.ts, src/ui/hud/career-hud.tsx |
| Airfield and Iron Gate | [Challenge](../specs/base-defence.md), [flyby](../specs/base-defence-view.md) | src/sim/{arc-run,base-defence}.ts, src/render/environment/base-defence-view.ts, src/ui/screens/flight-guidance.ts |
| Five approach whistles and contact sound | [Whistle](../specs/approach-sound.md), [mixer](../specs/run-audio.md) | src/game/{app,approach-cue,approach-sound,run-audio,run-audio-mixer}.ts |
| Workshop purchases | [Screens](../specs/screens.md) | src/ui/screens/{garage.tsx,garage.css,payload.tsx,flight-guidance.ts} |
| Rendering cost | [Measurements](../specs/performance.md), [terrain](../specs/terrain-lod.md), [vegetation](../specs/vegetation.md) | src/render/environment/{terrain-lod-mesh,terrain-overview,highland-sky-range,city-view,road-surface,scatter,ground-cover}.ts |
| Persistent terrain deformation | [Impact craters](../specs/impact-craters.md) | src/sim/world/craters.ts, src/render/environment/{crater-geometry,terrain-lod-mesh}.ts, src/game/arc-session.ts |
| City builder and destruction sandbox | [Play modes](../specs/play-modes.md) | src/config/sandbox-layout.ts, src/game/arc-session.ts, src/render/environment/sandbox-view.ts, src/ui/screens/play-modes.tsx |
| Mission previews and finale | [Island offensive](../specs/island-offensive.md) | src/game/arc-session.ts, src/render/environment/fortress.ts, src/ui/screens/{payload,target-list}.tsx |
| Loading art, mission soundtracks and finale | [Last Stand](../specs/last-stand.md) | index.html, src/game/{loading.jpg,intro.ts,mission-media.test.ts}, src/config/finale.ts, src/render/environment/finale.ts, assets-src/broadcast/, scripts/mission-sound.py |
| Impact | [Effects](../specs/rocket-effects.md), [surroundings](../specs/civilian-scenery.md) | src/render/effects/ground-shockwave.ts, src/render/environment/scenery-impact.ts, src/sim/world/structure-contact.ts |
| Replay | [Timeline](../specs/flight-presentation.md), [impact](../specs/replay-impact.md) | src/game/{app,flight-presentation,replay-impact}.ts, src/render/camera/replay-impact.ts, src/render/effects/{rocket-effects,ground-impact}.ts, src/ui/hud/flight-options.css |
| Browser delivery | [Startup hints](../specs/runtime-preload.md), [Performance](../specs/performance.md), [portal](../specs/portal.md), [ads](../specs/portal-ads.md) | src/config/distribution.ts, scripts/runtime-delivery.ts, scripts/pack-terrain.py, src/game/{starter-surface,portal}.ts |
| Final missions and voice | [Endgame](../specs/endgame.md), [Voss](../specs/boss-radio.md) | src/game/{app,intro,endgame-session.test}.ts, assets-src/audio/boss_radio.py |
| Submission | [Basic review](../specs/release-review.md), [assets](../specs/asset-review.md), [content](../specs/content-review.md) | scripts/runtime-delivery.ts, src/config/mission-media.ts, assets/CREDITS.md |

## Verification

Run Vitest, tsc --noEmit, ESLint and vite build. Serve the production output via vite preview. In a fresh browser, press Play, skip or complete the briefing, fly, buy Fuel, retry and inspect the wave. Check return play with a saved career. For the optional portal, use Basic before approval and test Full in the platform preview after approval. See [asset register](../../assets/CREDITS.md).

## Changelog

### 2026-12-20 · Aircraft departures

The [FPV, rail and runway starts](../specs/drone-departures.md) share the campaign island. The quad rises vertically, the delta uses a short boost and the remaining aircraft roll and retract their wheels. Each banks and sheds speed on turns. The [camera](../specs/drone-framing.md) fits the models at metric scale. Verified all starts in Chrome, including a touch-emulated Reaper release. Verified gear, bank, campaign switching and the original rocket start.

### 2026-12-20 · Campaign polish and Drone Campaign

The launch camera now centers the side offset over 0.65 s. A small mouse guard prevents accidental post-click steering. Seven island missions use earlier warnings, a timed evasion cue and damage-aware input. See [pacing](../specs/campaign-pacing.md) for the observed retry clusters. Voss has a [new opening line](../specs/broadcast-audio.md) with the same ending. Portal builds start with an [uncrewed truck](../specs/scout.md).

Defeating Voss unlocks [Drone Campaign](../specs/desert-front.md). Chapter 2 uses the same island, missions, camera, controls, workshop, destruction and replay as Distance Run. Six metric Blender aircraft have individual speed, turn and endurance settings. The Reaper can release its payload once by click or tap. Verified launch, purchases, replay, chapter switching and six capped range checks. [Basic archive](../specs/release-review.md) verification is local. Submission remains on hold pending permissions.

### 2026-12-19 · Release performance and media

The [desktop runs](../specs/performance.md#desktop-release-measurements) cover early Play, the full introduction and skipped story, village textures and [cached building fragments](../specs/city-view.md). Graphics settings can suggest a lower preset without changing saved choices. The skipped pad and airfield costs still need attention.

Checked the [23-mission media and build](../specs/release-review.md), both [radio holds](../specs/boss-radio.md), replay sound and finale peak. Replaced the loading art, prepared three covers and two previews locally, and recorded [license evidence](../specs/asset-review.md) and [content risks](../specs/content-review.md). Use BGM-109 only on CrazyGames. The hosted Preview and any new chapter remain outside this pass.

### 2026-12-19 · Release cleanup

Restored the two-frame offline [briefing preview](../specs/airfield-films.md) and checked the active [screens](../specs/screens.md), [HUD](../specs/hud.md) and [session](../specs/game-composition.md) instructions against the shipped modes. Keep generated previews, review packages, local paths and capture logs outside source control. The [submission review](../specs/release-review.md) stays local until authorized.

### 2026-12-19 · Airfield expansion and landmark destruction

The runway now spans 1.1 km. Mission 15 has two parked aircraft. Mission 16 uses a maintenance shed 410 m east with one aircraft, a crane, service deck and tool cabinets. Each has a three-second briefing and its own damage history. The [career migration](../specs/map-migration.md) preserves completed campaigns, cash and the reset backup. The final three missions now occupy slots 21–23.

Full hits topple radar dishes, eject hangar doors ahead of collapsing roofs and extinguish headquarters windows from the top down. The live and Chase cameras hold for 0.75 s. Checked the radar, both hangars and Bracken headquarters in Chrome with saved test careers. Full validation passed 1,383 tests, type checking, lint and three local production builds. The [timing model](../specs/campaign-pacing.md) gives 27.84 minutes unaided and 24.85 with eight videos. These are estimates. The [scout review](../specs/content-review.md) leaves mission 1 intact pending feedback. Portal testing remains on hold.

### 2026-12-19 · Workshop, fleet sound and flight rendering

Each rocket gets a distinct approach whistle, with increasing energy across the fleet. Continuous replay follows the recorded vehicle. The next rocket and nuclear warhead have prominent pinned actions with locked, saving and ready states. The armed payload has a separate equipped indication. Keep all mission order, payouts and thresholds unchanged.

The [local comparison](../specs/performance.md) reduced average terrain draws from about 129 to 43 per frame. Verified 1,337 browser-game unit and integration tests, five offline audio tests, TypeScript, ESLint, three production builds and local Chrome. The [Basic candidate](../specs/release-review.md) and two new gameplay previews passed local file checks. Commercial provenance and content recommendations are recorded separately. Physical devices and private hosted testing are separate release checks.

### 2026-12-19 · Flight routes, interception and approach sound

Each of the 22 objectives has 2–12 optional gold rings. Each forward crossing earns $10 once per flight. The first Chrome flight earned $50 including two rings. Three simulated campaigns finished all objectives in 39, 36 and 36 launches with independent pickup counts. The low, high, intercepted and evaded outcomes were exercised in Chrome. The same descent whistle and impact play during continuous replay. Scrubbing remains silent. See the [local review](../specs/release-review.md) for the current build, measurements and test limits.

### 2026-12-19 · Replay, radio and portal checks

Watch replay follows the strike through the explosion and settling rubble. The split comparison and its capture passes have been removed. Rebuilt both Voss calls using the opening mix. Basic and Full omit city pedestrians. Full isolates account saves and spaces optional rewards. The [release review](../specs/release-review.md) records the campaign run, physical device gaps, SDK checks, rights review and local package. Hosted testing is on hold.

### 22 missions and Basic candidate

Corrected hull range and descent pose. Terrain grades now blend into surrounding slopes. Two passes, the revised valley road and a clear building meadow share the terrain and collision grid. Sejjil and Sarmat prices fell, all affordable choices turn yellow, Northgate no longer requires protection, and daily and attacking units retired. Mission 19 leads to the convoy, Iron Gate and the final fortress on Sarmat. Two new Voss calls play over briefings. Nuclear equipment requires Warhead 40 and $5,000. Career victory unlocks the saved 63-lot editor. Standalone preview tools are excluded from portal builds.

The [pacing model](../specs/campaign-pacing.md) estimates 27.62 minutes without videos and 24.54 with eight. All 1,226 tests, type checks, lint and both builds passed. Browser checks covered the opening, pad, impact workshop, an upgrade, nuclear purchase and reload, pause, building placement and a free flight. See the review sheet for limits on those checks.

### 2026-12-19 — Compact workshop and extra flights

The shop shows prices, progress and a highlighted recommendation. Results include an automatic, matched pair of site views. The regular impact animation and camera still play first. Daily flights rotate five loaners at UTC midnight and record local bests separately. Career victory unlocks an isolated sandbox with all five vehicles and session damage. Low uses smooth terrain shading and textured ground with improved vegetation colours.

### 2026-12-19 — Regional missions and persistent craters

Campaign and practice use automatic power and open-canvas touch steering. Five regions group the 20 objectives. Two missions require direct hits and two protect nearby buildings. Workshop guidance replaces periodic fuel advice. Compare significant impacts in 3D from the same viewpoint. The latest 64 qualifying ground strikes form bowls that affect rendering and later flights. Practice keeps separate damage.

The [pacing model](../specs/campaign-pacing.md) estimates 30.24 minutes without videos and 24.75 with eight. It credits hits at range and omits the extra mission checks. Human timing remains open.

### Island offensive

The [20 missions](../specs/target-course.md) progress outward to a fortress 12 km from the pad. The [14.8 km island](../specs/island-environment.md) contains 11 districts with 2,714 buildings, 24 rural sites, 14 road links and one moving truck. Revision 4 migrates matching saved damage. First clears pay $1,675 combined. Simulated runs with 70% accuracy took 29.02 minutes unaided or 24.54 minutes with eight videos. Human timing is pending.

The [workshop](../specs/island-offensive.md) highlights vehicle purchases, sells the final upgrade and lends equipment for individual mission previews. The HUD distinguishes incoming raids, interceptions and periodic fuel advice. Stage changes ease out of boosted speed. Direct hits and peripheral damage use the contact side of the building. The ground wave keeps expanding, the scout tumbles and the echo lasts through the impact camera.

Verified 1,166 tests, type checking, lint and the production build. Production Chrome covered desktop and phone-sized layouts, first launch, next briefing and mission preview. A keyboard-only steering run from the default pad reached the finale on finite fuel, played the 13-second film and returned to the workshop without a payout. Checked the shield encounter and paid purchase separately. Real phones, portal ads and a full human playthrough remain open.

### Earlier Last Stand and the 20 km campaign

The [30-objective course](../specs/target-course.md) starts with the scout, a tank and radar. Two trucks follow graded roads. Eleven cities and 24 civilian sites share the [67.5 km landscape](../specs/island-environment.md). Playable flight range is 20 km from the pad. Map revision 3 relocates saved damage and tree strikes, including reset backups.

Players choose [Mouse or WASD](../specs/controls.md) before Play or in Settings. Schema 6 keeps Mouse as the default. Touch input remains available on mobile. [Flight effects](../specs/rocket-effects.md) include denser exhaust, white impact clouds and a ground shockwave from Warhead 16.

[Distance earnings](../specs/career.md) fund five vehicle tiers. First clears add $2,710 in total. An optional upgrade video grants one level per open track and an extra copy of distance pay. The [timing model](../specs/campaign-pacing.md) checks that Sarmat and Warhead 40 are available before the last mission.

The [loading cover and mission films](../specs/last-stand.md) introduce the campaign. The fortress shield blocks direct hits. Select the Nuclear option in the workshop and reach the marked ground zone to trigger the nine-second ending.

### Previous city campaign

- 2026-12-18 — City revision. All 35 campaign goals stay still. Optional visitors move during upgrades at 3–5 minute intervals and pass harmlessly in the workshop. Removed the best-run ghost and hit chime. Added a narrated opening on Play, five districts with ten objectives, moving pedestrians, damage reactions, ground debris and building sounds. Scripted estimates are 57.40 minutes without videos and 51.49 with twelve early rewards. A real mobile device, human completion times and a hosted portal trial remain unverified.
- Verified 1,067 tests in 141 files, TypeScript, ESLint, standalone and Basic builds. Standalone 24,062,083 bytes and Basic 24,063,163 bytes, each across 52 files. Basic ZIP 23,011,964 bytes. Chrome played 18.008 seconds of film and returned to the pad. Desktop and touch emulation covered the workshop, previews, launch and retry.

### Prior 30-objective build

- 2026-12-18 — Added five Blender hulls, an original introduction, 30 objectives ending at Voss’s headquarters, incoming threats, animated post-impact workshop, seven upgrade tracks, ground response, automatic quality and opt-in CrazyGames support. Removed rings. Player timing and device coverage remain open.

Release check · 1,009 tests passed across 136 files. TypeScript, ESLint and Vite passed. The standalone output is 19,864,352 bytes. The optional Basic package is 19,865,435 bytes before ZIP compression. Both contain 51 files. The Three renderer still triggers Vite’s 500 kB chunk warning. The scripted pacing checks assume 60% clears after entering nominal range. They do not replace player tests.

### Commander and flight update
[Ground campaign](../specs/ground-campaign.md) adds five fictional commanders and 16 mission films. [Mouse-only desktop controls](../specs/controls.md) isolate steering from keyboard and gamepad. Kokoro replaces the opening voice. The three heavy hulls have updated Blender meshes. Sejjil releases its fins on the spent stage. [Destruction](../specs/civilian-scenery.md) combines rigid-body collisions, smaller debris, a delayed dust surge and wider impact framing. Island scale, original objectives and upgrades remain unchanged. All 40 objectives cleared in the finite-fuel simulation. Timing estimates from the 35-site campaign are historical.

## 2026-12-18 — Voss broadcast, impact upgrades and flight response

Implemented the [18-second opening](../specs/opening-film.md) with [Marshal Voss speaking](../specs/broadcast-audio.md). The new intro plays once on Play for returning players. In the [workshop](../specs/career.md), Warhead and Blast Radius now each allow 8, 16, 24, 32 and 40 purchases across the five vehicles. Save v4 maps every old v3 step to eight smaller steps, keeping the total price and maximum effects. [Impacts](../specs/rocket-effects.md) open in red and leave a rising smoke column. The [camera](../specs/camera.md) follows the cloud during the 3.4-second ground shot.

[Mouse steering](../specs/arc-run.md) responds faster as speed rises from 180 to 600 m/s. At 992 m/s on the first vehicle with full Controls, a half-second turn at 60% mouse travel changed heading by 11.6° compared with 3.4° previously. Simulated all 40 course objectives with upgraded vehicles. Chrome checks covered the returning-player opening, mouse reversals above 800 m/s, a migrated save and the same ground contact in landscape and portrait.

## 2026-12-18 — Persistent damage, fleet practice and audio

The [building damage](../specs/building-damage.md) save preserves collapsed and partially damaged buildings in cities, villages and course sites. Reset clears them and undo restores them. The [workshop](../specs/screens.md) offers every model under Test upgrades & rockets. A [practice session](../specs/career.md) uses temporary equipment, clears and damage.

[Marshal Voss](../specs/broadcast-audio.md) speaks in a lower register with an uneven tremor over the tense score. Play presents the revised film once. [Ground blast audio](../specs/run-audio.md) blends the original, heavier and largest cues according to both upgrades. Chrome verification covered all five previews, a locked Sarmat launch with no career write, the full unmuted opening, and a city visit after reloading a damaged save. The four remaining progression checks concern the first tank and the duration of rewarded play on the 30- and 35-site courses. Prices, awards and flight handling remain unchanged.

### 2026-12-18 — Skylines and impact feedback

Expanded five cities and added six more. The [city layouts](../specs/city-sites.md) contain 2,222 destructible buildings including 124 m and 180 m towers. The first village stays small. Inspect districts in the Targets tab. [Tree strikes and rubble](../specs/building-damage.md) survive subsequent runs and reloads. [Career reset and undo](../specs/career.md) cover both from the garage and post-flight workshop.

The [main flash](../specs/rocket-effects.md) now starts on the damage centre. [Camera shake](../specs/camera.md) and [15 fleet sounds](../specs/run-audio.md) scale with Warhead and Radius. [Air streaks](../specs/speed-effects.md) continue above Mach 1.

Chrome checks covered district previews, Mach 2.49 cruise, a controlled Kilbrae impact, reset to the 122 mm, undo and persistence after reload. TypeScript, lint and Vite passed. The full suite passed 1,092 of 1,096 tests. Three earlier campaign timing expectations and the first tank clearance estimate remain open. The Basic ZIP contains 69 files and occupies 36,504,836 bytes.

### 2026-12-18 — Scout opening and moving traffic

The [41-objective campaign](../specs/target-course.md) opens with the [running scout](../specs/scout.md), then the tank, the village command tower, a radar, a moving truck and the Westburn office. Four [trucks](../specs/truck-motion.md) share live poses with their markers, contacts and playback. The [new opening](../specs/opening-film.md) includes dialogue and the radar blast. [Command room](../specs/command-film.md) and [scout](../specs/scout-film.md) clips extend the mission library.

[Mouse steering](../specs/controls.md) uses the horizon as its reference and offers opt-in wheel roll. [Blast audio](../specs/run-audio.md) increases at all 14 transitions, including the four vehicle changes, even during camera pullback.

Verified the default launch, $100 first result, tank unlock and the following command room in separate Chrome checks. The 60 Hz finite-fuel marker simulation passed all 41 missions. TypeScript, lint and both Vite builds passed. The Basic ZIP is 38,228,506 bytes with 72 files. Vitest passed 1,113 of 1,115 tests. Two older estimates for distance-reward play exceed their original limits. No full human campaign has been timed.

### 2026-12-18 — Compact island and city campaign

The [40-objective course](../specs/target-course.md) uses 100 km sides with the final base 30 km from the pad. The 11 cities retain 2,222 buildings and the 24 civilian sites retain 336 structures. There are 23 urban objectives. The scout and tank lead to Lt. Rusk in the west village clock tower. Four other commanders remain in city apartments. Three city headquarters and two research centers use existing towers and [new mission films](../specs/research-films.md). The two airfield fighters have an intervening objective. Retired the Citadel relay, leaving $1,109,820 in first clears.

Existing saves retain active clear IDs, money and upgrades. [Map revision 2](../specs/map-migration.md) moves matching lots and nearby tree strikes, including the undo snapshot. A previous launch can remove a blocking building. Later markers follow rubble height. The [timing simulation](../specs/campaign-pacing.md) measured 38.81 minutes without reward videos and 29.73 with eight 30-second videos at 80% accuracy on reachable attempts. At 60% the model took 49.56 and 36.87 minutes. These estimates omit extra exploration and obstacle clearing. A human playthrough remains open.

Chrome verified the production starter flight and tank briefing. Isolated browser scenarios exercised the village, research and headquarters handoffs and a controlled Kilbrae impact with 32 saved building records. Vitest passed 1,117 tests in 147 files. TypeScript, ESLint, production and Basic builds passed. The Basic ZIP is 40,379,461 bytes with 74 files. Vite still reports chunks over 500 kB.

### 2026-12-18 — Release saves and opening return flight

Each new production commit starts the [career](../specs/career.md) and broadcast from zero. Reloading the same release keeps progress. Settings remain shared. First Play starts the narrated video and an [11-second camera flight](../specs/opening-route.md) from Voss’s base to the launch pad. The camera travels across the live island, with distance in the player’s selected units. The subsequent menu offers Distance Run and Settings. There is no separate video button. Reduced motion shows the command center briefly before cutting to the pad.

Chrome checks covered desktop and portrait layouts, automatic playback on Play, a skipped film, the base-to-pad transition, old-save isolation and menu restoration after reload. The 80% timing model now estimates about 39 minutes without ads and 29.91 minutes with eight successful reward offers. Vitest passed 1,127 tests across 150 files. Type checking and ESLint passed.

- 2026-12-18 — Verified the 20 km course with 1,147 tests, TypeScript, lint and a production build. Chrome exercised the starter flight through the tank briefing. A staged approach verified the final zone, scored film and victory screen. Simulated completion took 39.78 minutes without ads and 31.42 minutes with eight rewarded videos. Real-player timing remains open.
