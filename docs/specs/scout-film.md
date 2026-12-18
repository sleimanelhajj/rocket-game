# Scout briefing

Status: implemented

Owner files: `assets-src/broadcast/scout.mjs`, `assets-src/broadcast/scout-modules.js`, `scripts/command.py`, `public/assets/intel/Scout.webm`.

Practice can return to the advance scout after a later objective. Show the actual animated scout running toward a tracking camera across the same island airfield with no UI. Use 72 scored VP9 frames at 24 fps and 1024 × 576. Verify the encoded file and inspect early, middle and late poses.

## Rebuild

Use the [opening film dependencies](opening-film.md). Run `node assets-src/broadcast/scout.mjs <workdir>/scout-frames`, then `python scripts/command.py <workdir>/scout-frames --scout`. Test an existing movie with `python scripts/command.py --test --scout`.

Run `python scripts/mission-sound.py` after encoding and before checking the published files. See [mission films](ground-campaign.md).

## Changelog

- 2026-12-18 — Added an original Opus soundtrack and updated published asset checks.

- Rendered the gameplay rig through its own stride update at 3.5 m/s. Verified all 72 frames and inspected frames 9, 36 and 65.

- Specified a three-second practice briefing using the [scout](scout.md).
