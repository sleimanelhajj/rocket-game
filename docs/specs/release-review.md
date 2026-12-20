# Tactical Missile Launcher — CrazyGames Basic review

| Field | Value |
|---|---|
| Status | Drone Campaign archive verified locally. Submission on hold at owner request while commercial permissions remain uncertain. |
| Stage | Local Basic preparation, 23 island missions shared across both campaigns |
| Owner files | `docs/specs/release-review.md`, `assets/CREDITS.md`, `index.html`, `src/game/loading.jpg`, `src/game/mission-media.test.ts` |
| Depends on | [Portal integration](portal.md), [controls](controls.md), [asset register](../../assets/CREDITS.md) |

## Suggested listing

**Tactical Missile Launcher** · English · Single player · 3D arcade action · Suggested tags include flight, upgrades and physics.

Choose a launch angle and steer through mountain valleys. Earn $10 for each gold ring, dodge interceptors and reach the marked objective. When the fuel runs out, glide the rest of the way. Upgrade your missile in the workshop and take on 23 missions against the fictional Marshal Voss. Fly the Sarmat for the last three island missions. Defeat Voss to unlock Sandbox and Drone Campaign. Start with an FPV quad and replay the same island with slower aircraft. Earn credits for distance, rings and first clears, upgrade each aircraft and unlock a fleet of six drones.

**Controls** — Set the angle with the slider and select Launch. Power is automatic. Move the mouse away from the center to steer, or select WASD in Controls. W and S pitch up and down. A and D turn left and right. On touchscreens, drag to steer and release to center. Use Pause to resume, restart or open settings. In Drone Campaign, the FPV lifts vertically, the Shahed uses the rail and the other four aircraft start on a runway. After liftoff, click the flight view or use Release to launch the Reaper’s projectile, then steer it toward the objective.

Offer desktop landscape. Enable mobile and individual orientations only after device checks. Basic progress is local. Omit cloud saves, daily challenges and raids from the listing.

## Submission media

### 23-mission release · local review complete

Keep the three [cover formats and two previews](https://docs.crazygames.com/requirements/game-covers/) in the local `release-media/submission/` directory. Preserve the lossless masters, capture logs and earlier set outside the repository. The [media register](../../assets/CREDITS.md) records the source assets and hashes. Do not insert the trailers into the game download.

| File | Pixels | Bytes | Verified format |
|---|---:|---:|---|
| cover-landscape.jpg | 1920 × 1080 | 583,706 | 16∶9 |
| cover-portrait.jpg | 800 × 1200 | 305,159 | 2∶3 |
| cover-square.jpg | 800 × 800 | 234,241 | 1∶1 |
| preview-landscape.mp4 | 1920 × 1080 | 42,667,259 | H.264, 18.634 s |
| preview-portrait.mp4 | 1080 × 1620 | 42,521,994 | H.264, 18.567 s |

The covers frame the campaign Sejjil diagonally against an alpine ridge at dawn. Each orientation was rendered from game geometry and island heights and reviewed at thumbnail size. Omit logos, labels and borders. The 1280 × 720 starting image uses a smaller encoding of the landscape art.

Both silent 30 fps previews open with six frames of the matching cover. Normal-speed gameplay from the 23-mission branch point shows the two ring bonuses, radar fall, Bracken collapse, defended approach and maintenance hangar strike. The footage precedes the performance and radio changes. No menu overlay, added marketing copy or visible attack on a person. Both edits decoded in full with FFmpeg, with no black frame or freeze of 350 ms or longer. The two films and three covers remain local.

## Rights and suitability

The [endgame](endgame.md) includes a nuclear upgrade bought with game currency. Disclose this to QA alongside the fictional conflict, uncrewed first vehicle, commander objectives, air defences and destructible city scenery. Both portal builds omit city pedestrians. See [content review](content-review.md) for the sampled films and editorial risks. Check [asset provenance](asset-review.md) before making commercial declarations.

- [x] Update the [asset register](../../assets/CREDITS.md) for ten packed models, 17 mission films including the ending, 14-second intro, two Voss calls, loading art and runtime notices.
- [ ] Retain authorship and commercial distribution records for Blender models, generated portraits, cover captures, video edits, music, embedded fonts and [synthetic voice](broadcast-audio.md). Verify the applicable tool and voice terms and any branding permissions. The [Poly Haven license](https://polyhaven.com/license) covers its CC0 scans. The project ledger alone cannot establish clearance for every asset.
- [x] Reviewed the portal pedestrian exclusion, uncrewed first mission, city and commander targets, dialogue, Sandbox, end film and preview frames against the [gameplay rules](https://docs.crazygames.com/requirements/gameplay/) and [PEGI descriptors](https://pegi.info/what-do-the-labels-mean). Commander objectives and the nuclear ending remain sensitive. This internal review confers no rating.

## Local checks

The [Drone Campaign](desert-front.md) source review covers three new Blender exports. The [asset register](../../assets/CREDITS.md) records the source hashes. Local `Tactical-Missile-Launcher-Basic-Drone-Departures.zip` contains 79 files, 45,310,546 bytes unpacked and 42,676,357 bytes compressed. SHA-256 `d7dce12b5d1cd3e0d835c9ffe5d6e199e7cf7c77fe0fcf9f97d6d4e00b4ace0a`. Verified CRC, root index, earlier notice text and all 65 runtime hash directories. Compared the four changed runtime payloads to local originals and confirmed scout exclusion. No upload, agreement or submission.

The [wallet tests](../../src/game/campaign-save.test.ts) cover both saved profiles. Reset, undo and [simulated portal storage](drone-portal.md) passed. The [range checks](../../src/game/drone-range.test.ts) compare six drone flights to their rocket equivalents. A full manual drone campaign is still outstanding.

### Earlier island checks

Local Chrome confirmed the initial Basic truck clear, purchase, next pad and reload with the purchase intact. The isolated Basic preview ran without an external SDK connection. Both portal builds display BGM-109. Standalone keeps Tomahawk. [Performance samples](performance.md#desktop-release-measurements) cover the full and skipped opening and two later strike sites.

The [pacing review](campaign-pacing.md#voss-campaign-steering-review) completed 23 island missions with three simulated pilots. The seven defended sites yielded 30.27–30.53 modeled minutes without rewards and 27.77–29.60 with eight videos. Expect variation from human steering and workshop time. Basic has no ads. No physical device or hosted run was attempted.

A scripted career using exact mission coordinates at 12 Hz, finite fuel and earned upgrades completed all 23 objectives in 39 launches, reached the ending and unlocked Sandbox. This verifies progression only. Test retention and difficulty with human players separately. Chrome runs with prepared checkpoints verified live and replay strikes at Bracken HQ and the maintenance hangar, including delayed debris sound.

The [film and sound review](content-review.md#evidence-and-limits) covered the opening, 22 transitions, ending and both Voss calls. The browser rendered the overlays at 980 × 554. The opening, calls and finale played through. The remaining short films were sampled in the browser and fully decoded offline. A 2 dB playback trim brings the ending peak to approximately −1.4 dBTP. The two calls now keep a bright frame while the dialogue finishes. Adjacent missions 8 and 9 still share the command room, 18 and 19 use the same apartment exterior and 21 shows a single tank before the column.

### Previous 22-mission browser and campaign checks

- The baseline automated Chrome campaign used the rendered HUD, ordinary input and 242 purchases. It completed 22 missions in 68 launches and reached the victory film in about 23 min 16 s including roughly 50 s of test pauses. The final balance was $56,600. Sandbox unlocked on reload. The largest retry clusters were missions 11 and 12 with 7 and 20 misses. This run preceded the gold routes and two defence encounters.
- After both additions three simulated campaigns finished all 22 missions and unlocked Sandbox in 39, 36 and 36 launches. Independent segment checks matched every ring payout on the 111 attempts. Ring openings cleared authored terrain and structures. The routes leave the last approach to the player, including a ridge by mission 11 and buildings by mission 13. Automating controls cannot measure player enjoyment. Check missions 11–12 again with new players before changing the economy.
- Chrome verified the first 104 m flight paid $10 distance, $20 for two rings and $20 for the objective. A full replay, restart and exit preserved the serialized save. Checked a building impact with smoke, fragments and collapse audio, pause, camera changes and backwards seeking. Confirmed evasion and interception, both altitude exemptions and the radio calls after missions 19 and 21. The final film played through to results.
- 1,316 Vitest tests in 180 files and five offline narration tests passed. TypeScript, ESLint and standalone, Basic and Full production builds passed. Vite still warns about large chunks, including the separate Rapier bundle.

### Previous 22-mission SDK and performance checks

The official v3.8.2 SDK ran in its local environment inside an isolated browser iframe. Verified both builds with fullscreen, platform mute, gameplay start and stop. Basic has no rewarded offers. Full's simulated upgrade video advanced all six open tracks by one, increased $50 to $60 and restored an identical save after reload. Platform accounts, account switching on the live service, cross-device saves, ad delivery and revenue remain unverified.

The final Basic iframe recorded 15,505,180 encoded bytes in completed resource entries at gameplay start after skipping the intro and flyover. Full recorded 15,505,996. The remote SDK has opaque resource sizes. These measurements omit later requests and cannot establish portal transfer or mobile eligibility.

[Paired first-flight results](performance.md) on auto Low with the laptop’s RTX 5060 and Chrome at 4× CPU slowdown averaged 67.15 FPS on WebGL 2, 87.4 on WebGPU and 124.65 on the emulated touch viewport. Only local and emulated checks were requested for this pass. A physical phone and an entry-level computer remain unverified.

An earlier cold local Chrome run under WebGL with an SDK test double, including full intro and flyover, reported 18,156,175 encoded resource bytes when gameplay started at 24.21 seconds. Before delaying terrain details it reported 22,173,111 bytes at 24.33 seconds. This measures completed resource entries, excluding HTML, the remote SDK and network overhead. The first playable time includes the skippable opening. Check the portal's own transfer report.

The updated workshop was checked in Chrome at 1216 × 684, 1077 × 606, 907 × 510, 821 × 462, 800 × 450, 667 × 375, 568 × 320, 390 × 844 and 320 × 568. Verified the next vehicle purchase and the Sarmat purchase and toggle, with separate checks for missing funds and locked levels. Earlier checks showed all six affordable choices used identical yellow buttons. Verified the Sarmat purchase of Nuclear at fuel and propulsion 32, persistence through reload, pause events, Sandbox editor and launch. Test saves were confined to isolated browser profiles. Automated checks cover collision, mission ordering and save recovery. A continuous human campaign, actual portal embedding and mobile hardware remain outstanding.

## Basic submission checklist

- [ ] After owner clearance, select the verified Drone Campaign Basic ZIP with root `index.html`, relative bundled paths and required notices. Ignore historical ZIPs in the visualization folder. Record the final revision, file count, unpacked bytes and first-play transfer separately.
- [ ] Check [technical limits](https://docs.crazygames.com/requirements/technical/) of 1,500 files and 250 MB total. In [Developer Portal Preview](https://developer.crazygames.com/), measure a cold load through the first playable pad. The initial limit is 50 MB, or 20 MB for mobile homepage eligibility. ZIP size alone cannot establish either result.
- [ ] The [Basic rules](https://docs.crazygames.com/requirements/intro/) allow an optional SDK. This build uses it, so check gameplayStart at actual control availability after the film, pause and resume events, platform mute, background recovery and local save persistence. Confirm zero ads, purchases or external promotions. Check any additional personal data collection for applicable notice and consent obligations.
- [ ] Test English readability at DPR 1 in 821 × 462, 907 × 510, 1077 × 606 and 1216 × 684 frames and portal fullscreen. Check stable physics at 60 and 144 Hz, keyboard and mouse focus, audio recovery, replay, upgrades and a returning save. Check 4 GB Chromebook performance. For mobile, include 800 × 450, 1080 × 607, safe areas, gestures and interruption recovery on iOS and Android.
- [ ] Validate the listing and five media fields in Preview. Record unresolved QA warnings and resolve blockers before submission. After launch monitor [playtime, retention, gameplay conversion and click-through](https://docs.crazygames.com/resources/basic-launch-metrics/).

## Workshop and fleet candidate

**Status** Drone Campaign source review complete, package verified locally, hosted Preview on hold · Owner files `docs/specs/{release-review,asset-review,content-review}.md`, `assets/CREDITS.md`.

Review the Basic package against its media and licensing record. Capture both preview orientations from current campaign gameplay with a matching cover first. Report device and hosted Preview checks separately from simulated tests. Keep review submission and publication on hold.

## Changelog

- 2026-12-20 — Updated the two-campaign listing and checked Drone Campaign source assets and wallet progression. Commercial permissions, hosted testing and submission remain on hold.

- 2026-12-19 — Replaced the local promo set and loading art, verified the Basic archive and recorded 23-mission visual, sound, timing and progression checks.

- 2026-12-19 — Made the submission asset reference portable and checked the repository for temporary captures and local settings. The portal remains on hold.

- 2026-12-19 — Recorded the local Airfield archive and Chrome checks. The Developer Portal is on hold at the owner’s request.

- 2026-12-19 — Workshop and fleet candidate.

- 2026-12-19 — Packaged the ring and defence build. Updated local browser, campaign, media, rights and SDK findings. Hosted Preview remains on hold.

- 2026-12-19 — Reviewed the 22-mission listing, official Basic requirements, local submission assets and remaining clearance checks. No upload or live portal test performed.
