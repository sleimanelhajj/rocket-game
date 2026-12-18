# Command center briefing

Status: implemented

Owner files: `assets-src/blender/build_command.py`, `assets-src/broadcast/command.glb`, `assets-src/broadcast/command.js`, `assets-src/broadcast/render.mjs`, `scripts/command.py`, `public/assets/intel/Command.webm`.

Use this interior for Westburn, Slate, Eastbank, Dunrock and Northgate. See [city interiors](research-films.md) for the headquarters and labs, and [campaign](ground-campaign.md) for the first village. Track past banks of operator consoles toward a tactical map with animated tracks, radar and equipment status panels. Use original Blender geometry. Match other scored mission clips with a 1024 × 576 VP9 WebM at 24 fps. Decode exactly 108 frames, checking the header and reviewing early, middle and late frames.

## Rebuild

Run Blender in background mode with `--factory-startup -P assets-src/blender/build_command.py`. Use the [opening renderer prerequisites](opening-film.md), then run `node assets-src/broadcast/render.mjs <workdir>/command-frames command` and `python scripts/command.py <workdir>/command-frames`. Check an existing encode with `python scripts/command.py --test`.

Run `python scripts/mission-sound.py` after encoding and before checking the published files. See [mission films](ground-campaign.md).

## Changelog

- 2026-12-18 — Added an original Opus soundtrack and updated published asset checks.

- Rendered the original room with eight workstations, moving radar sweeps and illuminated map tracks. Verified a silent 108-frame decode and reviewed frames 9, 54 and 99.

- Specified a 4.5-second tour of the command center.
