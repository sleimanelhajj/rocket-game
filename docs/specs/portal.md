# CrazyGames portal

| Field | Value |
|---|---|
| Status | implemented, live portal verification pending |
| Owner files | `src/game/release-key.test.ts`, `src/game/portal.ts`, `src/game/portal.test.ts`, `src/game/run-audio.ts`, `src/game/run-audio.test.ts`, `src/game/app.ts`, `src/game/career.ts` |

## Contract

- Standalone builds never load the SDK. Set VITE_CRAZYGAMES to basic to enable [v3 initialization](https://docs.crazygames.com/sdk/intro/), lifecycle and [platform mute](https://docs.crazygames.com/sdk/game/). Use full only after approval and enabling Progress Save in the dashboard.
- Full builds sync version 3 and 4 career data before loading the store through the [Data module](https://docs.crazygames.com/sdk/data/). Use the same [release key](career.md) for cloud and local saves, including timestamps and pre-sync backups. Never import a previous release. Keep a timestamped local mirror to retry interrupted writes and prefer a newer valid save. Preserve the prior local save before replacing it. Ignore malformed records.
- Follow [ad placement rules](https://docs.crazygames.com/requirements/ads/) and [video callbacks](https://docs.crazygames.com/sdk/video-ads/). Only allow ads outside gameplay. Request midgame at natural breaks after three minutes, at least three minutes apart. Rewards require explicit user choice and a successful finish callback. Block game input until completion or error. Mute only while playing ads or when the platform asks. Recover from unavailable services, SDK exceptions and missing callbacks.

## Verification

Run the normal Vite build with the selected environment value. Verify launch, mute changes and SDK events in the portal Preview tool. Under Full, verify a guest save, a signed-in save, an unfilled request, an optional completed reward and a natural break. The local SDK simulates ad playback. The automated tests use a fake SDK and make no external requests.

## Changelog

- 2026-12-18 — Verified release-specific sync, timestamps and backups with a simulated SDK.

- 2026-12-18 — Accept both career formats during the impact upgrade migration.

- Added v3 lifecycle reporting, platform audio priority, opt-in reward and midgame callbacks and timestamped career sync. Added disabled SDK, invalid record and missing callback tests.

- Specified opt-in portal builds, local recovery, ad placement and audio priority.

- 2026-12-18 — Packaged a separate Basic review build. Reward choices for Full are documented in [career](career.md). Keep SDK scripts out of standalone play.
