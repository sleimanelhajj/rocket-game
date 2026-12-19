# CrazyGames video ad eligibility

| Field | Value |
|---|---|
| Status | implemented, live Preview verification pending |
| Stage | 1 |
| Depends on | [Portal](portal.md), [career](career.md), [screens](screens.md) |
| Owner files | `src/game/portal.ts`, `src/game/portal-ads.test.ts`, `src/game/app.ts`, `src/game/arc-session.ts`, `src/ui/screens/garage.tsx`, `src/ui/screens/garage.css`, `src/ui/screens/garage-ads.test.tsx` |

## Contract

1. Follow [CrazyGames placement requirements](https://docs.crazygames.com/requirements/ads/). Standalone and Basic have no video offers or midgame requests, even after the break interval. Basic earns no ad revenue.
2. Full requires a callable SDK ad request method. Hide offers if missing at connection. Skip requests when hidden, playing, disposed, already requesting or missing the method. Skips consume no cooldown. Returning to the tab never starts an ad automatically.
3. Only request midgame at a natural break at least 180 seconds after connection or the last request. Only offer a single optional reward after a paid career run. Keep Retry immediately available. Never chain ads for one reward.
4. Block input while pending. Use [video callbacks](https://docs.crazygames.com/sdk/video-ads/) to mute on start and restore prior platform and visibility settings on completion or failure. Recover after 30 seconds without start or 180 seconds without completion after start. Errors, timeouts, stale callbacks and cancellation never pay. A successful finish pays at most once for the same run.
5. Hide reward choices and block their requests for 60 seconds after a completed video of either type. This is a game pacing decision. An unfilled request does not start this timer. Show a matching No thanks action beside the choices to dismiss them without starting an ad or leaving the workshop.
6. [Ring earnings](sky-rings.md) are always a flat $10 each. Both optional reward calculations use only earned distance cash. Omit the distance offer if it would pay zero.

## Acceptance

Exercise the portal adapter with simulated callbacks, then verify the resulting wallet and workshop with the career, arc session and UI suites. In CrazyGames Preview confirm Basic has no offers or pauses. After Full approval check unfilled requests, opt-in completion, mute, focus, a natural break and unobstructed continuation. Local tests cannot establish live fill or earnings.

## Changelog

- 2026-12-19 — Verified with the v3 SDK in local mode that an optional upgrade pays the original distance amount and excludes [rings](sky-rings.md) and completion bonuses.

- 2026-12-18 — Verified hidden-tab skips, missing SDK method, cooldown, matched dismissal, Basic results, unfilled Full retry and duplicate finish handling with a simulated SDK. The six local portal, session, career and workshop suites passed 113 tests.
- 2026-12-18 — Specified visibility and SDK availability checks before video requests.
- 2026-12-18 — Added reward spacing and an equal dismissal choice.
