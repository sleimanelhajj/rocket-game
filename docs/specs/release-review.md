# Tactical Missile Launcher — CrazyGames Basic review

| Field | Value |
|---|---|
| Status | Basic candidate built locally. Live QA and rights confirmation pending. |
| Stage | Basic Launch, 22-mission campaign |
| Owner files | `docs/specs/release-review.md` |
| Depends on | [Portal integration](portal.md), [controls](controls.md), [asset register](../../assets/CREDITS.md) |

## Suggested listing

**Tactical Missile Launcher** · English · Single player · 3D arcade action · Suggested tags include flight, upgrades and physics.

Choose a launch angle and steer a missile through mountain valleys toward a marked objective. When the fuel runs out, glide the rest of the way. Upgrade your missile in the workshop and take on 22 missions against the fictional Marshal Voss. Fly the Sarmat for the final three missions, then build your own targets in Sandbox.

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

The [endgame](endgame.md) includes a purchasable nuclear upgrade for the fortress. Disclose this to QA alongside the fictional setting, protected building objective and destructible city scenery. Check the ending for civilian harm and real-world references before submission.

- [x] Update the [asset register](../../assets/CREDITS.md) for eight packed models, 16 mission films including the ending, 14-second intro, two Voss calls, loading art and runtime notices.
- [ ] Retain authorship and commercial distribution records for Blender models, generated portraits, cover captures, video edits, music, embedded fonts and [synthetic voice](broadcast-audio.md). Verify the applicable tool and voice terms and any branding permissions. The [Poly Haven license](https://polyhaven.com/license) covers its CC0 scans. The project ledger alone cannot establish clearance for every asset.
- [ ] Review city impacts, pedestrians, building collapse, dialogue, finale, Sandbox and marketing together against [CrazyGames gameplay rules](https://docs.crazygames.com/requirements/gameplay/) and [QA guidance](https://docs.crazygames.com/faq/). The portal requires PEGI 12 compatibility and targets ages 13+. Military strikes near inhabited scenery and recognizable weapon names warrant review even in a fictional conflict. Check for visible injuries, civilian targeting incentives and imagery resembling current conflicts. Keep previews focused on flight and military objectives. No external rating or acceptance is implied.

## Local checks

The Basic ZIP contains 75 files, 44,134,041 bytes raw and 41,693,350 bytes compressed. The root contains index.html and NOTICE.txt. All entries were decompressed successfully. SHA-256 `DCF427B4AB0CC732164C3408FFE19ED3A12FFCCA231D00D8B28BC5FF4F4A1585`.

Cold local Chrome under WebGL with an SDK test double, including full intro and flyover, reported 18,156,175 encoded resource bytes when gameplay started at 24.21 seconds. Before delaying terrain details it reported 22,173,111 bytes at 24.33 seconds. This measures completed resource entries, excluding HTML, the remote SDK and network overhead. The first playable time includes the skippable opening. Check the portal's own transfer report.

Workshop controls fit the tested 1216×684, 1077×606, 907×510, 821×462, 800×450 and 390×844 Chrome viewports. All six affordable choices used identical yellow buttons. Verified the Sarmat purchase of Nuclear at fuel and propulsion 32, persistence through reload, pause events, Sandbox editor and launch. Test saves were confined to isolated browser profiles. Automated checks cover collision, mission ordering and save recovery. A continuous human campaign, actual portal embedding and mobile hardware remain outstanding.

## Basic submission checklist

- [ ] Select the fresh 22-mission Basic ZIP with root `index.html`, relative bundled paths and required notices. Ignore historical ZIPs in the visualization folder. Record the final revision, file count, unpacked bytes and first-play transfer separately.
- [ ] Check [technical limits](https://docs.crazygames.com/requirements/technical/) of 1,500 files and 250 MB total. In [Developer Portal Preview](https://developer.crazygames.com/), measure a cold load through the first playable pad. The initial limit is 50 MB, or 20 MB for mobile homepage eligibility. ZIP size alone cannot establish either result.
- [ ] The [Basic rules](https://docs.crazygames.com/requirements/intro/) allow an optional SDK. This build uses it, so check gameplayStart at actual control availability after the film, pause and resume events, platform mute, background recovery and local save persistence. Confirm zero ads, purchases or external promotions. Check any additional personal data collection for applicable notice and consent obligations.
- [ ] Test English readability at DPR 1 in 821 × 462, 907 × 510, 1077 × 606 and 1216 × 684 frames and portal fullscreen. Check stable physics at 60 and 144 Hz, keyboard and mouse focus, audio recovery, replay, upgrades and a returning save. Check 4 GB Chromebook performance. For mobile, include 800 × 450, 1080 × 607, safe areas, gestures and interruption recovery on iOS and Android.
- [ ] Validate the listing and five media fields in Preview. Record unresolved QA warnings and resolve blockers before submission. After launch monitor [playtime, retention, gameplay conversion and click-through](https://docs.crazygames.com/resources/basic-launch-metrics/).

## Changelog

- 2026-12-19 — Reviewed the 22-mission listing, official Basic requirements, local submission assets and remaining clearance checks. No upload or live portal test performed.
