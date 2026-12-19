# CrazyGames portal

| Field | Value |
|---|---|
| Status | implemented, live portal verification pending |
| Owner files | `index.html`, `src/main.ts`, `src/main.test.ts`, `src/game/release-key.ts`, `src/game/release-key.test.ts`, `src/game/portal.ts`, `src/game/portal.test.ts`, `src/game/run-audio.ts`, `src/game/run-audio.test.ts`, `src/game/app.ts`, `src/game/career.ts` |

## Contract

- Basic and Full share the stable `:crazygames` suffix for career, reset backup and briefing across builds. Keep the default site isolated per commit.
- Start gameplay at the first playable pad, stop on pause, replay, impact or hidden document. Mute while hidden, and preserve the platform mute on return. Accept only local and crazygames SDK environments after initialization. Basic must never request ads or sync cloud data.
- Show Retry on game import or startup failure. After 30 seconds of pending startup, offer Retry while allowing a late successful frame to unlock the game.

- Standalone builds never load the SDK. Set VITE_CRAZYGAMES to basic to enable [v3 initialization](https://docs.crazygames.com/sdk/intro/), lifecycle and [platform mute](https://docs.crazygames.com/sdk/game/). Use full only after approval and enabling Progress Save in the dashboard.
- Full builds sync version 3 and 4 career data before loading the store through the [Data module](https://docs.crazygames.com/sdk/data/). Use the same [release key](career.md) for cloud and local saves, including timestamps and pre-sync backups. Keep the same key across portal releases. Keep a timestamped local mirror to retry interrupted writes and prefer a newer valid save. Preserve the prior local save before replacing it. Ignore malformed records.
- Follow [ad placement rules](https://docs.crazygames.com/requirements/ads/) and [video callbacks](https://docs.crazygames.com/sdk/video-ads/). Only allow ads outside gameplay. Request midgame at natural breaks after three minutes, at least three minutes apart. Rewards require explicit user choice and a successful finish callback. Block game input until completion or error. Mute only while playing ads or when the platform asks. Recover from unavailable services, SDK exceptions and missing callbacks.

## Verification

Run the normal Vite build with the selected environment value. Verify launch, mute changes and SDK events in the portal Preview tool. Under Full, verify a guest save, a signed-in save, an unfilled request, an optional completed reward and a natural break. The local SDK simulates ad playback. The automated tests use a fake SDK and make no external requests.

Check the [technical limits](https://docs.crazygames.com/requirements/technical/) in Preview. Keep the archive under 250 MB and 1,500 files with relative paths. Measure up to first playable gameplay for the 50 MB initial limit or 20 MB mobile homepage limit. Check the [required iframe layouts](https://docs.crazygames.com/requirements/gameplay/), including 821 × 462 desktop and 800 × 450 mobile.

## Changelog

- Standalone retains the mission skip and test controls. Basic and Full omit these controls. Added the current [local measurements and review gates](release-review.md).

- 2026-12-18 — Added startup recovery, hidden-tab lifecycle and mute coverage. Basic and Full now share a stable portal save. Standalone saves still use the release identifier.

- 2026-12-18 — Verified release-specific sync, timestamps and backups with a simulated SDK.

- 2026-12-18 — Accept both career formats during the impact upgrade migration.

- Added v3 lifecycle reporting, platform audio priority, opt-in reward and midgame callbacks and timestamped career sync. Added disabled SDK, invalid record and missing callback tests.

- Specified opt-in portal builds, local recovery, ad placement and audio priority.

- 2026-12-18 — Packaged a separate Basic review build. Reward choices for Full are documented in [career](career.md). Keep SDK scripts out of standalone play.
