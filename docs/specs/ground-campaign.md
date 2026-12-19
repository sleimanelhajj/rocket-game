# Ground campaign and mission films
Status — implemented

Use the [current course](target-course.md) for positions and payouts. In mission 6, Lt. Rusk occupies the clock tower in the first village west of the pad. Four more commanders occupy Strathmore, Dunrock, Glenhaven and Alderwick apartments. Reuse existing city buildings for two headquarters, one research center, two command posts and a signal exchange. Direct contact concludes the assignment. A purchased blast radius that reaches the centre of the command building also counts, consistent with the other sites. Clipping the edge alone can cause partial damage. The same structure participates in world contact and collapse. All characters are fictional adults. Show the next objective in a short skippable video after a successful campaign impact. No cinema on misses, ordinary practice or interception. A successful finale preview includes the ending. Keep the blast and collapse visible before advancing. Use the original score with local neural dialogue for the opening. Adapt the impact camera and dust to the site and strengthen the initial flash, ejection and smoke.

Owner files — src/config/{target-course,mission-media}.ts, assets-src/broadcast/airfield.js, src/game/app.ts, src/game/intro.ts, src/game/briefing.css, src/render/camera/distance-camera.ts, src/sim/world/structure-contact.ts, scripts/intel.py, scripts/mission-sound.py, public/assets/intel/*.webm, src/render/effects, assets-src/broadcast, assets-src/audio, scripts/runtime-delivery.ts.
Changelog — 2026-12-19 added [two airfield briefings](airfield-films.md) on missions 15 and 16. Updated the reduced mission list, final preview and movie. Previously added the mission film and occupied building contracts.

## Impact readability
Use smaller staggered internal floor fragments and delay low dust until the first floor sections strike. Keep a softer secondary dust surge during the collapse. Limit the strength of distant collateral damage. Cleared apartments use low rubble contact on later runs so their old roofs cannot stop the player.

## Film delivery
The first Play per release opens the narrated film and [flight back to the pad](opening-route.md). On an objective clear, play 3.4 seconds of impact at 90% speed, then request the next scored clip. Continue skips playback. A stall of 4.5 seconds returns to the workshop. Render each 3D prop once and supply site names and rewards from the active course. Commander clips cut from an exterior to a generated still on an in-world screen and reveal the plot. After the final campaign win, hold a single white wash until the first frame of the [finale](last-stand.md). Reduce brightness under reduced motion and keep the flash and extra low-frequency blast out of practice. Mission audio uses master × effects volume and follows portal mute. Retry blocked playback muted and let the player restore sound. No mission footage is required for the first flight.

Rebuild with `node assets-src/broadcast/render.mjs <workdir>/intel-frames intel` and `python scripts/intel.py <workdir>` using the same tools as [the opening](opening-film.md). Fourteen equipment and site clips, five commander clips ship as 1024 × 576 VP9 at 24 fps. The 13-second ending ships separately in 720p. Exterior equipment clips last three seconds, the [command room](command-film.md), laboratory and city HQ last 4.5 seconds and commander clips last five. The [scout clip](scout-film.md) and command room have separate build scripts.

After rendering or replacing footage, run `python scripts/mission-sound.py` with NumPy installed and FFmpeg with libopus on PATH or in FFMPEG. Preserve VP9 packets and score each briefing with an original 48 kHz Opus track. Synchronize the scout footsteps to the rig, vehicle engines to camera approach and radio acquisition to the commander cut. Give electronics and interior shots distinct instrument patterns. Verify every track with `python scripts/mission-sound.py --test`. Rebuild the finale separately.

## Verification on the earlier 40-objective build
Chrome played the new 18-second neural opening and completed a starter flight at 114 m. A separate browser scenario placed the rocket above the Kilbrae truck and then the apartment, verifying the actual contacts, destruction, payout, film, continue and retry flow. The finite-fuel game simulation cleared all 40 objectives with a maxed final vehicle. Neither scenario measures a full human campaign.

- 2026-12-18 — Verified the starter flight through the tank briefing in production Chrome. A separate tank-clear check played the 4.5-second [command room](command-film.md) before the village tower. The 41-marker simulation passed.

Changelog — Updated the opening commander exterior, linked the [two new interiors](research-films.md) and verified the three transitions in Chrome. Use `node assets-src/broadcast/render.mjs <workdir>/intel-frames intel host36` to rebuild just the village footage before encoding.

## Village briefing

The first commander film must open on the Blender village clock tower, cottages and slate roofs instead of the apartment skyline. Cut to Rusk's intercepted message at the original time. Keep the other commanders unchanged. Supply an optional single shot argument to the offline renderer for independent rebuilds. Owners include `assets-src/broadcast/{sequence.js,intel.js,render.mjs}` and `public/assets/intel/host36.webm`.

- 2026-12-18 — Added 19 distinct Opus soundtracks and verified unchanged VP9 payloads, full audio and video decodes and exact sample counts. Owners include scripts/mission-sound.py, scripts/city-films.mjs, scripts/command.py and public/assets/intel/*.webm. The separate finale belongs to last-stand.md.

- 2026-12-18 — Moved Rusk to mission 8. Implemented and tested the victory wash, bass layer, practice exclusion, film levels, autoplay recovery and portal mute. Owners include src/game/intro.test.ts, src/game/run-audio.ts, src/game/run-audio-mixer.ts and src/game/run-audio.test.ts.
