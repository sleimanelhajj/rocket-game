# Tactical Missile Launcher — CrazyGames Basic review

| Field | Value |
|---|---|
| Status | Basic candidate built locally. Live QA and rights confirmation pending. |
| Stage | Basic Launch, 23-mission campaign |
| Owner files | `docs/specs/release-review.md` |
| Depends on | [Portal integration](portal.md), [controls](controls.md), [asset register](../../assets/CREDITS.md) |

## Suggested listing

**Tactical Missile Launcher** · English · Single player · 3D arcade action · Suggested tags include flight, upgrades and physics.

Choose a launch angle and steer through mountain valleys. Earn $10 for each gold ring, dodge interceptors and reach the marked objective. When the fuel runs out, glide the rest of the way. Upgrade your missile in the workshop and take on 23 missions against the fictional Marshal Voss. Fly the Sarmat for the final three missions, then build your own targets in Sandbox.

**Controls** — Set the angle with the slider and select Launch. Power is automatic. Move the mouse away from the center to steer, or select WASD in Controls. W and S pitch up and down. A and D turn left and right. On touchscreens, drag to steer and release to center. Use Pause to resume, restart or open settings.

Offer desktop landscape. Enable mobile and individual orientations only after device checks. Basic progress is local. Omit cloud saves, daily challenges and raids from the listing.

## Submission media

Keep the three covers and two previews in `promo-current/submission/` under the local media working directory, separate from the game ZIP. Local paths, verification logs, browser captures and draft builds stay outside the repository.

| File | Pixels | Bytes | Local check |
|---|---:|---:|---|
| cover-landscape.jpg | 1920 × 1080 | 437,833 | 16∶9 |
| cover-portrait.jpg | 800 × 1200 | 186,338 | 2∶3 |
| cover-square.jpg | 800 × 800 | 145,343 | 1∶1 |
| preview-landscape.mp4 | 1920 × 1080 | 40,644,816 | AVC, 16.100 s |
| preview-portrait.mp4 | 1080 × 1620 | 36,973,326 | AVC, 16.100 s |

The [cover and video specifications](https://docs.crazygames.com/requirements/game-covers/) call for these three still formats and two full-frame 1080p previews, each 15–20 seconds and at most 50 MB. Both MP4s played to the end in local Chrome with zero decoded audio bytes. The landscape hash matches the source recorded for the loading image. All three stills show the same launcher lifting off against mountains, without borders, logos or text. The landscape subject is small at thumbnail scale. Consider a tighter crop if click-through is weak.

- [x] Both new silent previews begin with half a second of the corresponding still. The native captures use the Basic gameplay at the branch point, Medium and fixed resolution. They show two ring pickups, an airfield warning and evasion, then the command building and its collapse. The previous workshop is outside the edit. They preserve wall-clock speed at 30 fps, with no mouse cursor, custom marketing copy or black transitions. Both decoded from start to finish in Chrome. The edit combines three separate flights.

## Rights and suitability

The [endgame](endgame.md) includes a nuclear upgrade bought with game currency. Disclose this to QA alongside the fictional conflict, armed scout, commander objectives, air defences and destructible city scenery. Both portal builds omit city pedestrians. See [content review](content-review.md) for the sampled films and editorial risks. Check [asset provenance](asset-review.md) before making commercial declarations.

- [x] Update the [asset register](../../assets/CREDITS.md) for eight packed models, 17 mission films including the ending, 14-second intro, two Voss calls, loading art and runtime notices.
- [ ] Retain authorship and commercial distribution records for Blender models, generated portraits, cover captures, video edits, music, embedded fonts and [synthetic voice](broadcast-audio.md). Verify the applicable tool and voice terms and any branding permissions. The [Poly Haven license](https://polyhaven.com/license) covers its CC0 scans. The project ledger alone cannot establish clearance for every asset.
- [x] Reviewed the portal pedestrian exclusion, scout reaction, city and commander targets, dialogue, Sandbox, end film and preview frames against the [gameplay rules](https://docs.crazygames.com/requirements/gameplay/) and [PEGI descriptors](https://pegi.info/what-do-the-labels-mean). The first rewarded human hit warrants particular attention. The internal review confers no rating. The scout and its reward are unchanged.

## Local checks

The 23-mission local package `Tactical-Missile-Launcher-Basic-Airfield.zip` has 76 files, 44,460,741 bytes unpacked and 41,980,536 bytes compressed. SHA-256 `959fec8900299bf390d8a76c4e01c6cf73bb294d4003064089a15cbfccf39d75`. Verified CRCs, index.html, notices, all 63 asset path hashes and the three new or changed payloads against local files. This is a working copy based on `eaadb6b`. No upload, review or publication.

Local Chrome checked the radar, Bracken headquarters and both hangar missions, live and replay, using prepared careers and normal mouse input. The airfield checks included a direct hit on the serviced aircraft, a near miss that only damaged the building and a full splash clear. Separate pacing simulations are documented in [campaign timing](campaign-pacing.md). All 1,383 tests in 186 files passed alongside type checking, ESLint and three Vite builds. Large existing dependency chunks still trigger warnings.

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

- [ ] Select the fresh 23-mission Basic ZIP with root `index.html`, relative bundled paths and required notices. Ignore historical ZIPs in the visualization folder. Record the final revision, file count, unpacked bytes and first-play transfer separately.
- [ ] Check [technical limits](https://docs.crazygames.com/requirements/technical/) of 1,500 files and 250 MB total. In [Developer Portal Preview](https://developer.crazygames.com/), measure a cold load through the first playable pad. The initial limit is 50 MB, or 20 MB for mobile homepage eligibility. ZIP size alone cannot establish either result.
- [ ] The [Basic rules](https://docs.crazygames.com/requirements/intro/) allow an optional SDK. This build uses it, so check gameplayStart at actual control availability after the film, pause and resume events, platform mute, background recovery and local save persistence. Confirm zero ads, purchases or external promotions. Check any additional personal data collection for applicable notice and consent obligations.
- [ ] Test English readability at DPR 1 in 821 × 462, 907 × 510, 1077 × 606 and 1216 × 684 frames and portal fullscreen. Check stable physics at 60 and 144 Hz, keyboard and mouse focus, audio recovery, replay, upgrades and a returning save. Check 4 GB Chromebook performance. For mobile, include 800 × 450, 1080 × 607, safe areas, gestures and interruption recovery on iOS and Android.
- [ ] Validate the listing and five media fields in Preview. Record unresolved QA warnings and resolve blockers before submission. After launch monitor [playtime, retention, gameplay conversion and click-through](https://docs.crazygames.com/resources/basic-launch-metrics/).

## Workshop and fleet candidate

**Status** Packaged and verified locally, hosted Preview pending · Owner files `docs/specs/{release-review,asset-review,content-review}.md`, `assets/CREDITS.md`.

Review the Basic package against its media and licensing record. Capture both preview orientations from current campaign gameplay with a matching cover first. Report device and hosted Preview checks separately from simulated tests. Keep review submission and publication on hold.

## Changelog

- 2026-12-19 — Made the submission asset reference portable and checked the repository for temporary captures and local settings. The portal remains on hold.

- 2026-12-19 — Recorded the local Airfield archive and Chrome checks. The Developer Portal is on hold at the owner’s request.

- 2026-12-19 — Workshop and fleet candidate.

- 2026-12-19 — Packaged the ring and defence build. Updated local browser, campaign, media, rights and SDK findings. Hosted Preview remains on hold.

- 2026-12-19 — Reviewed the 22-mission listing, official Basic requirements, local submission assets and remaining clearance checks. No upload or live portal test performed.
