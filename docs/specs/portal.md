# CrazyGames portal

| Field | Value |
|---|---|
| Status | implemented, simulated cloud checks passed, live portal verification pending |
| Owner files | `src/config/distribution.ts`, `src/render/environment/city-view.ts`, `src/ui/screens/main-menu.tsx`, `index.html`, `src/main.ts`, `src/main.test.ts`, `src/game/release-key.ts`, `src/game/release-key.test.ts`, `src/game/portal.ts`, `src/game/portal.test.ts`, `src/game/portal-cloud.test.ts`, `src/game/run-audio.ts`, `src/game/run-audio.test.ts`, `src/game/app.ts`, `src/game/career.ts` |

## Contract

- `src/config/distribution.ts` identifies Basic and Full builds independently of network or SDK availability. Omit standalone-only review tools, native menu autofocus and city pedestrians in both builds. The initial Play action remains available.

- Basic and Full share the stable `:crazygames` suffix for career, reset backup and briefing across builds. Keep the default site isolated per commit.
- Start gameplay at the first playable pad, stop on pause, replay, impact or hidden document. Mute while hidden, and preserve the platform mute on return. Accept only local and crazygames SDK environments after initialization. Basic must never request ads or sync cloud data.
- Show Retry on game import or startup failure. After 30 seconds of pending startup, offer Retry while allowing a late successful frame to unlock the game.

- Standalone builds never load the SDK. Set VITE_CRAZYGAMES to basic to enable [v3 initialization](https://docs.crazygames.com/sdk/intro/), lifecycle and [platform mute](https://docs.crazygames.com/sdk/game/). Use full only after approval and enabling Progress Save in the dashboard.
- Full uses the [Data module](https://docs.crazygames.com/sdk/data/) for guest and signed-in career saves. After SDK initialization read the stable [career key](career.md) before writing. Accept raw and timestamped v3/v4 saves. Import a valid Basic save once into an empty slot, preserve the original as a local backup and never replay a Full mirror into another account. Existing SDK progress wins regardless of browser timestamps. Protect malformed records from automatic replacement.
- On [sign-in](https://docs.crazygames.com/sdk/user/) stop writes and reload to read the selected career. CrazyGames refreshes on sign-out. Keep play available in memory when Full storage is unavailable. A failed save should indicate unavailable persistence and allow the next save in the same session to retry.
- Apply the [reward cooldown and dismissal rules](portal-ads.md). Follow [ad placement rules](https://docs.crazygames.com/requirements/ads/) and [video callbacks](https://docs.crazygames.com/sdk/video-ads/). Only allow ads outside gameplay. Request midgame at natural breaks after three minutes, at least three minutes apart. Rewards require explicit user choice and a successful finish callback. Block game input until completion or error. Mute only while playing ads or when the platform asks. Recover from unavailable services, SDK exceptions and missing callbacks.

## Verification

After Full approval, enable Progress Save and check in Preview with test profiles. Start from a Basic career and verify a single guest import. Sign in to an existing profile with different progress and check that its career wins. Sign out and verify guest progress returns. Test guest transfer to a fresh profile and restore that profile on a second browser, including reset and undo. Allow up to 30 seconds for SDK synchronization and check the 1 MB [Data limit](https://docs.crazygames.com/sdk/data/). Local SDK success alone cannot verify the dashboard setting.

Run the normal Vite build with the selected environment value. Verify launch, mute changes and SDK events in the portal Preview tool. Under Full, verify a guest save, a signed-in save, an unfilled request, an optional completed reward and a natural break. The local SDK simulates ad playback. The automated tests use a fake SDK and make no external requests.

Check the [technical limits](https://docs.crazygames.com/requirements/technical/) in Preview. Keep the archive under 250 MB and 1,500 files with relative paths. Measure up to first playable gameplay for the 50 MB initial limit or 20 MB mobile homepage limit. Check the [required iframe layouts](https://docs.crazygames.com/requirements/gameplay/), including 821 × 462 desktop and 800 × 450 mobile.

## Changelog

- 2026-12-19 — Shared the release check for standalone and portal builds. Only standalone populates pedestrians and requests native focus. Tested Basic and Full locally with the v3 SDK, including mute, fullscreen, reward simulation and a reload.

- 2026-12-19 — Replaced shared Full career mirrors with direct SDK storage. Tested migration, account isolation, interrupted writes, blocked storage, sign-in and cross-device reset recovery with simulated SDK profiles.

- Standalone retains the mission skip and test controls. Basic and Full omit these controls. Added the current [local measurements and review gates](release-review.md).

- 2026-12-18 — Added startup recovery, hidden-tab lifecycle and mute coverage. Basic and Full now share a stable portal save. Standalone saves still use the release identifier.

- 2026-12-18 — Verified release-specific sync, timestamps and backups with a simulated SDK.

- 2026-12-18 — Accept both career formats during the impact upgrade migration.

- Added v3 lifecycle reporting, platform audio priority, opt-in reward and midgame callbacks and timestamped career sync. Added disabled SDK, invalid record and missing callback tests.

- Specified opt-in portal builds, local recovery, ad placement and audio priority.

- 2026-12-18 — Packaged a separate Basic review build. Reward choices for Full are documented in [career](career.md). Keep SDK scripts out of standalone play.
