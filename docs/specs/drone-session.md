# Drone campaign session

Status — implemented and tested locally

Owner files — `src/game/{app,arc-session,career,campaign-save}.ts`.

The [Chapter 2 contract](desert-front.md) uses the [arc session](arc-run.md) and its existing screen transitions.

From the main menu, `enterDrones()` asks the wallet to select the unlocked campaign and opens the common garage and Play path in one batch. A rejected entry leaves the screen and run unchanged. The player sets a climb angle and launches from the [aircraft's assigned departure](drone-departures.md). Ring routes start at the run's actual prelaunch position. Retry keeps the chosen angle. Pausing and opening settings retain the active campaign. Returning to the menu settles the flight before restoring the island wallet. Reset and undo both open the island garage.

The session remembers each chapter's launch angle independently until reset or reload. Returning from drones rebuilds the island launch preview. Reconnecting to a garage with a previous run ID preserves reset undo until the next Play.

Each run uses the current fleet and its upgrades. Sandbox and mission previews borrow the last vehicle of that fleet. Practice allows only that fleet's indices and cannot earn campaign credit. During flight, `releasePayload()` delegates to ArcRun and publishes a successful release to the HUD once. A new attempt clears the indicator.

The HUD's `canReleasePayload` signal tracks ArcRun eligibility during active flight. The MQ-9 must lift off before release. The action is unavailable during taxi, pause, replay and after release. Retry clears both release signals.

Regression coverage lives in `src/game/arc-session.test.ts` and includes unlocking, flight and upgrade persistence, reset and undo across reload, practice selection and manual release.

## Changelog

- Aligned ring origins with departures and gated the MQ-9 action on liftoff.
- Connected both fleets to the same launch, workshop and retry transitions. Verified returning to the island menu in Chrome.
