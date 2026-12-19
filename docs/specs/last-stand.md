# Last stand

Status — implemented

Owner files — `src/render/environment/fortress{,.test}.ts`, `src/ui/screens/payload.tsx`, `src/config/finale.ts`, `src/sim/{arc-run,finale.test}.ts`, `src/game/{app,arc-session,intro,finale.test}.ts`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.{tsx,css}`, `src/ui/hud/target-marker.tsx`, `src/render/environment/finale.ts`, `assets-src/broadcast/{sequence,finale}.js`, `assets-src/broadcast/render.mjs`, `scripts/{mission-sound,finale}.py`, `assets-src/blender/build_voss.py`, `assets-src/broadcast/voss-gallery.glb`, `src/game/{intro.test,mission-media.test,run-audio,run-audio-mixer}.ts`, `src/render/environment/finale.test.ts`, `index.html`, `src/game/loading.jpg`, `public/assets/{intro,intel/*}.webm`.

## Campaign

The 23rd mission is Marshal Voss’s fortress. The striped amber zone is 10.5 km from the pad. The blue sphere surrounds a command district at 12 km. Crossing the shell triggers a visible 0.72-second scripted interception ending in an aerial burst, without ground damage. Entering the shell never wins.

Offer Nuclear as soon as Sarmat is purchased. Require Warhead 40 and a one-time $5,000 payment. Keep it equipped across retries and after victory. Victory requires the equipped upgrade and a ground hit in the marked area while mission 23 is active. It is a scripted event. See [Island offensive](island-offensive.md) for preview, reset, and free play.

## Presentation

Ship a game-art loading cover and keep the loading indicator readable on mobile. Update the opening location title to 12 km. Give every mission film a matching soundtrack, with engine, mechanical, electronics or command-room ambience as appropriate. Respect master volume, effects level and portal mute. Keep delayed playback recoverable.

Victory starts with a single one-second white wash and the game's largest blast. Cut directly to an original 13-second three-angle film. Voss sees the distant blast from his command room, then the shock front reaches him. Cut to the vehicle yard, then go wide as the base disintegrates. Avoid strobing, reduce the flash in reduced-motion mode, and keep results and ads out of the way until the film finishes. Keep the camera anchored to the current game world in normal play.

## Checks

Apply −2 dB to the victory film after master and effects volume to leave room for decoded peaks. Keep opening, mission films, radio voices and their backing levels unchanged. Check full and reduced volume, including recovery after muted autoplay.

Verify blocked approaches, impact win conditions, locked equipment, practice isolation, clear and reset, master mute, cinematic asset durations, audio tracks, and loading art. Check actual rendered frames and browser handoffs.

## Boundary

End campaign and practice flights at a horizontal range of 12 km from the pad. Cap the paid distance and the recorded best there, even when a step would cross the limit. Render the surrounding island beyond the playable boundary. A shield interception is an airborne effect only and must leave the ground and scenery intact.

## Production and checks

The Blender source builds the observation gallery and commander. With the local renderer dependencies available, run `node assets-src/broadcast/render.mjs <work> finale` and `python scripts/finale.py <work>` with FFMPEG pointing at the encoder. The renderer exports 312 frames at 24 fps. Only the 1280×720 VP9/Opus movie ships to players. Regenerate the other briefings with the mission sound script after rendering the silent shots.

## Changelog

- 2026-12-19 — Reduced victory film playback by 2 dB to accommodate the measured +0.59 dBTP peak at full volume. Verified playback gain at full and reduced settings, including autoplay recovery.

- 2026-12-19 — Renumbered the fortress mission to 23 after the airfield expansion. Purchase and victory conditions are unchanged.

- Made Warhead 40 the sole level requirement for purchase and use on Sarmat.

- Rebuilt the base, added the encounter, permanent purchase, isolated mission shortcut and extended movie. Verified playback through victory in Chrome.

- 2026-12-18 — Added the blocked fortress, workshop choice, marked zone, 20 km limit and victory sequence. Chrome verified a staged approach, 9.008 seconds of unmuted playback, and the handoff to victory with no objective card on the movie. Also inspected the ordinary large impact frames with Nuclear off. The complete player journey still needs a human playthrough.
