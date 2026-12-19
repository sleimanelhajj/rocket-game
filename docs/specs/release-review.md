# Tactical Missile Launcher — CrazyGames Basic review

| Field | Value |
|---|---|
| Status | Basic candidate built locally. Live QA and rights confirmation pending. |
| Stage | Basic Launch, 22-mission campaign |
| Owner files | `docs/specs/release-review.md` |
| Depends on | [Portal integration](portal.md), [controls](controls.md), [asset register](../../assets/CREDITS.md) |

## Suggested listing

**Tactical Missile Launcher** · English · Single player · 3D arcade action · Suggested tags include flight, upgrades and physics.

Choose a launch angle and steer through mountain valleys. Earn $10 for each gold ring, dodge interceptors and reach the marked objective. When the fuel runs out, glide the rest of the way. Upgrade your missile in the workshop and take on 22 missions against the fictional Marshal Voss. Fly the Sarmat for the final three missions, then build your own targets in Sandbox.

**Controls** — Set the angle with the slider and select Launch. Power is automatic. Move the mouse away from the center to steer, or select WASD in Controls. W and S pitch up and down. A and D turn left and right. On touchscreens, drag to steer and release to center. Use Pause to resume, restart or open settings.

Offer desktop landscape. Enable mobile and individual orientations only after device checks. Basic progress is local. Omit cloud saves, daily challenges and raids from the listing.

## Submission media

Local folder `%USERPROFILE%/.codex/visualizations/2026/12/12/01a26a0d-c9cf-7172-a7c3-6cc14f47d990/portal-qa/submission/`. Keep these five uploads separate from the game ZIP.

| File | Pixels | Bytes | Local check |
|---|---:|---:|---|
| cover-landscape.jpg | 1920 × 1080 | 437,833 | 16∶9 |
| cover-portrait.jpg | 800 × 1200 | 186,338 | 2∶3 |
| cover-square.jpg | 800 × 800 | 145,343 | 1∶1 |
| preview-landscape.mp4 | 1920 × 1080 | 26,376,729 | AVC, 16.267 s |
| preview-portrait.mp4 | 1080 × 1620 | 25,881,368 | AVC, 16.267 s |

The [cover and video specifications](https://docs.crazygames.com/requirements/game-covers/) call for these three still formats and two full-frame 1080p previews, each 15–20 seconds and at most 50 MB. Both MP4s played to the end in local Chrome with 488 frames each and zero decoded audio bytes. The landscape hash matches the source recorded for the loading image. All three stills show the same launcher lifting off against mountains, without borders, logos or text. The landscape subject is small at thumbnail scale. Consider a tighter crop if click-through is weak.

- [ ] Review both videos against the final release. Check each starts with its matching cover, shows current gameplay at normal speed, and has no sound, cursor, black bars, black transitions, store icons or promotional text. Replace obsolete mission counts or removed mechanics if present. File inspection alone cannot establish these points.

## Rights and suitability

The [endgame](endgame.md) includes a nuclear upgrade bought with game currency. Disclose this to QA alongside the fictional conflict, armed scout, commander objectives, air defences and destructible city scenery. Both portal builds omit city pedestrians. Review the ending and briefing films for depictions of harm and real-world references before submission.

- [x] Update the [asset register](../../assets/CREDITS.md) for eight packed models, 16 mission films including the ending, 14-second intro, two Voss calls, loading art and runtime notices.
- [ ] Retain authorship and commercial distribution records for Blender models, generated portraits, cover captures, video edits, music, embedded fonts and [synthetic voice](broadcast-audio.md). Verify the applicable tool and voice terms and any branding permissions. The [Poly Haven license](https://polyhaven.com/license) covers its CC0 scans. The project ledger alone cannot establish clearance for every asset.
- [ ] Review city impacts, the portal pedestrian exclusion, building collapse, dialogue, finale, Sandbox and marketing together against [CrazyGames gameplay rules](https://docs.crazygames.com/requirements/gameplay/) and [QA guidance](https://docs.crazygames.com/faq/). The portal requires PEGI 12 compatibility and targets ages 13+. Military strikes near inhabited scenery and recognizable weapon names warrant review even in a fictional conflict. Check for visible injuries, civilian targeting incentives and imagery resembling current conflicts. Keep previews focused on flight and military objectives. No external rating or acceptance is implied.

## Local checks

The local Basic candidate `Tactical-Missile-Launcher-Basic-Replay.zip` contains 75 files, 44,219,387 bytes raw and 41,746,805 bytes compressed. The root contains `index.html` and `NOTICE.txt`. All entries passed decompression and CRC verification. SHA-256 `9A7818F8DB81AF7B157E66C169FA3C08EDCEDFC106241D61D4F897BBF043759B`. The candidate includes changes after main revision `44ea2ea`. No draft, upload or submission has been made.

### Browser and campaign checks

- The baseline automated Chrome campaign used the rendered HUD, ordinary input and 242 purchases. It completed 22 missions in 68 launches and reached the victory film in about 23 min 16 s including roughly 50 s of test pauses. The final balance was $56,600. Sandbox unlocked on reload. The largest retry clusters were missions 11 and 12 with 7 and 20 misses. This run preceded the gold routes and two defence encounters.
- After both additions three simulated campaigns finished all 22 missions and unlocked Sandbox in 39, 36 and 36 launches. Independent segment checks matched every ring payout on the 111 attempts. Ring openings cleared authored terrain and structures. The routes leave the last approach to the player, including a ridge by mission 11 and buildings by mission 13. Automating controls cannot measure player enjoyment. Check missions 11–12 again with new players before changing the economy.
- Chrome verified the first 104 m flight paid $10 distance, $20 for two rings and $20 for the objective. A full replay, restart and exit preserved the serialized save. Checked a building impact with smoke, fragments and collapse audio, pause, camera changes and backwards seeking. Confirmed evasion and interception, both altitude exemptions and the radio calls after missions 19 and 21. The final film played through to results.
- 1,316 Vitest tests in 180 files and five offline narration tests passed. TypeScript, ESLint and standalone, Basic and Full production builds passed. Vite still warns about large chunks, including the separate Rapier bundle.

### SDK and performance

The official v3.8.2 SDK ran in its local environment inside an isolated browser iframe. Verified both builds with fullscreen, platform mute, gameplay start and stop. Basic has no rewarded offers. Full's simulated upgrade video advanced all six open tracks by one, increased $50 to $60 and restored an identical save after reload. Platform accounts, account switching on the live service, cross-device saves, ad delivery and revenue remain unverified.

The final Basic iframe recorded 15,503,644 encoded bytes in completed resource entries at gameplay start after skipping the intro and flyover. Full recorded 15,504,452. The remote SDK has opaque resource sizes. These measurements omit later requests and cannot establish portal transfer or mobile eligibility.

Chrome 159 with a 4× CPU slowdown, four reported threads and 4 GB of reported memory selected Low. The RTX 5060 Laptop GPU remained active. On the first WebGPU flight, 1280 × 720 averaged 60.8 frames/s with a 32.3 ms 95th percentile frame interval. A 390 × 844 touch viewport averaged 108.6 frames/s with a 14.8 ms 95th percentile. Earlier WebGL tests dropped to 24.6 frames/s in flight. These short CPU-throttled runs cannot predict physical phone or Chromebook performance.

An earlier cold local Chrome run under WebGL with an SDK test double, including full intro and flyover, reported 18,156,175 encoded resource bytes when gameplay started at 24.21 seconds. Before delaying terrain details it reported 22,173,111 bytes at 24.33 seconds. This measures completed resource entries, excluding HTML, the remote SDK and network overhead. The first playable time includes the skippable opening. Check the portal's own transfer report.

Workshop controls fit the tested 1216×684, 1077×606, 907×510, 821×462, 800×450 and 390×844 Chrome viewports. All six affordable choices used identical yellow buttons. Verified the Sarmat purchase of Nuclear at fuel and propulsion 32, persistence through reload, pause events, Sandbox editor and launch. Test saves were confined to isolated browser profiles. Automated checks cover collision, mission ordering and save recovery. A continuous human campaign, actual portal embedding and mobile hardware remain outstanding.

## Basic submission checklist

- [ ] Select the fresh 22-mission Basic ZIP with root `index.html`, relative bundled paths and required notices. Ignore historical ZIPs in the visualization folder. Record the final revision, file count, unpacked bytes and first-play transfer separately.
- [ ] Check [technical limits](https://docs.crazygames.com/requirements/technical/) of 1,500 files and 250 MB total. In [Developer Portal Preview](https://developer.crazygames.com/), measure a cold load through the first playable pad. The initial limit is 50 MB, or 20 MB for mobile homepage eligibility. ZIP size alone cannot establish either result.
- [ ] The [Basic rules](https://docs.crazygames.com/requirements/intro/) allow an optional SDK. This build uses it, so check gameplayStart at actual control availability after the film, pause and resume events, platform mute, background recovery and local save persistence. Confirm zero ads, purchases or external promotions. Check any additional personal data collection for applicable notice and consent obligations.
- [ ] Test English readability at DPR 1 in 821 × 462, 907 × 510, 1077 × 606 and 1216 × 684 frames and portal fullscreen. Check stable physics at 60 and 144 Hz, keyboard and mouse focus, audio recovery, replay, upgrades and a returning save. Check 4 GB Chromebook performance. For mobile, include 800 × 450, 1080 × 607, safe areas, gestures and interruption recovery on iOS and Android.
- [ ] Validate the listing and five media fields in Preview. Record unresolved QA warnings and resolve blockers before submission. After launch monitor [playtime, retention, gameplay conversion and click-through](https://docs.crazygames.com/resources/basic-launch-metrics/).

## Changelog

- 2026-12-19 — Packaged the ring and defence build. Updated local browser, campaign, media, rights and SDK findings. Hosted Preview remains on hold.

- 2026-12-19 — Reviewed the 22-mission listing, official Basic requirements, local submission assets and remaining clearance checks. No upload or live portal test performed.
