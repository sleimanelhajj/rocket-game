# Research center and city headquarters briefings

Status: implemented

Owner files: `assets-src/blender/build_research.py`, `assets-src/broadcast/research.glb`, `assets-src/broadcast/city-films.mjs`, `assets-src/broadcast/interiors.js`, `scripts/city-films.mjs`, `public/assets/intel/Research.webm`, `public/assets/intel/CityHQ.webm`.

Track through an original laboratory with a moving sample scanner and active instruments. Reuse the command room for the city headquarters, introducing a holographic city model and district operations screens. Both films share the command briefing format. Require distinct scored VP9 WebMs, each decoding to 108 frames at 24 fps, 1024 × 576, 4.5 seconds. Inspect early, middle and late frames for framing, motion and readable displays.

## Rebuild

From the repository root, run Blender 5.3 with `-b --factory-startup -P assets-src/blender/build_research.py`. The headquarters uses the existing [command room](command-film.md). Follow the [opening film prerequisites](opening-film.md) for Chrome, Playwright Core and FFmpeg. Run `node assets-src/broadcast/city-films.mjs <workdir>` and then `node scripts/city-films.mjs <workdir>`. Use `--preview` after the renderer directory for frames 9, 54 and 99 only. Use `node scripts/city-films.mjs --test` to decode the published files without rendering.

Run `python scripts/mission-sound.py` after encoding and before checking the published files. See [mission films](ground-campaign.md).

## Changelog

- 2026-12-18 — Added an original Opus soundtrack and updated published asset checks.

- Built the Blender laboratory and animated a crystal scanner, waveform displays and a city situation table. Reviewed both camera paths and verified silent 108-frame decodes against the existing command film.

- Specified two original interior films and decode checks.
