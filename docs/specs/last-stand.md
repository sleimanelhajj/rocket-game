# Last stand

Status — implemented

Owner files — `src/config/finale.ts`, `src/sim/{arc-run,finale.test}.ts`, `src/game/{app,arc-session,intro,finale.test}.ts`, `src/ui/app-shell/types.ts`, `src/ui/screens/garage.{tsx,css}`, `src/ui/hud/target-marker.tsx`, `src/render/environment/finale.ts`, `assets-src/broadcast/{sequence,finale}.js`, `assets-src/broadcast/render.mjs`, `scripts/{mission-sound,finale}.py`, `assets-src/blender/build_voss.py`, `assets-src/broadcast/voss-gallery.glb`, `src/game/{intro.test,mission-media.test,run-audio,run-audio-mixer}.ts`, `src/render/environment/finale.test.ts`, `index.html`, `src/game/loading.jpg`, `public/assets/{intro,intel/*}.webm`.

## Campaign

The 30th mission is the fictional Marshal’s shielded fortress. Its shield turns back any attempt to enter, regardless of equipment. The HUD points at the striped amber zone 17 km from the pad. The blue shield surrounds the fortress at 20 km. Unlock the Nuclear option on Sarmat with Warhead 40. Selecting it in the workshop is a deliberate choice. Retain the choice for retries, clear it on reset and keep practice separate. The final clear requires a ground contact within the marked area during the active mission with that option. It is a scripted victory trigger. There is no simulation of nuclear effects or real air defenses. Show the goal on the HUD and explain a failed approach. Award victory once and keep practice and replay effects separate from the saved state.

## Presentation

Ship a game-art loading cover and keep the loading indicator readable on mobile. Update the opening location title to 20 km. Give every mission film a matching soundtrack, with engine, mechanical, electronics or command-room ambience as appropriate. Respect master volume, effects level and portal mute. Keep delayed playback recoverable.

Victory starts with a single bright wash and the game's largest blast. Cut directly to an original 9-second two-angle film. Voss sees the distant blast from his command room, then the shock front reaches him. Cut outside as the base disintegrates. Avoid strobing, reduce the flash in reduced-motion mode, and keep results and ads out of the way until the film finishes. Keep the camera anchored to the current game world in normal play.

## Checks

Verify blocked approaches, impact win conditions, locked equipment, practice isolation, clear and reset, master mute, cinematic asset durations, audio tracks, and loading art. Check actual rendered frames and browser handoffs.

## Boundary

End campaign and practice flights at a horizontal range of 20 km from the pad. Cap the paid distance and the recorded best there, even when a step would cross the limit. Render the surrounding island beyond the playable boundary. A shield interception is an airborne effect only and must leave the ground and scenery intact.

## Production and checks

The Blender source builds the observation gallery and commander. With the local renderer dependencies available, run `node assets-src/broadcast/render.mjs <work> finale` and `python scripts/finale.py <work>` with FFMPEG pointing at the encoder. The renderer exports 216 frames at 24 fps. Only the 1280×720 VP9/Opus movie ships to players. Regenerate the other briefings with the mission sound script after rendering the silent shots.

## Changelog

- 2026-12-18 — Added the blocked fortress, workshop choice, marked zone, 20 km limit and victory sequence. Chrome verified a staged approach, 9.008 seconds of unmuted playback, and the handoff to victory with no objective card on the movie. Also inspected the ordinary large impact frames with Nuclear off. The complete player journey still needs a human playthrough.
