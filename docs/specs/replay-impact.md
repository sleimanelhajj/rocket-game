# Replay impact

Status — implemented and tested locally, including secondary flash and spatial replay audio

Owners — `src/game/{app,flight-presentation,replay-impact}.ts`, `src/render/camera/{replay-impact,signature-impact,signature-impact.test}.ts`, `src/render/effects/{rocket-effects,ground-impact}.ts`, `src/render/environment/tree-clearance.ts`, `src/ui/hud/flight-options.css` and corresponding tests. See [flight presentation](flight-presentation.md) and [effects](rocket-effects.md).

Run the recorded scene through contact, then show six seconds of ground effects or three seconds of splash or aerial effects. A boundary exit has no explosion. At contact hide the rocket, use its recorded velocity, cause, target, seed and upgrades and frame the effects. Restore the launch-time buildings, target state, terrain, trees and sandbox layout before the strike. Recreate the crater at impact. Animate building fragments, secondary blasts and settling debris on the replay clock. Support starting or seeking directly into the blast, holding a frame, changing angles and seeking back before impact.

Reset transient geometry on rewind and exit. Restore the settled world on exit. Playback must have no path to score, damage persistence or mission events. Use the completed run even if the player has since bought an upgrade.

Replay the [approach sound](approach-sound.md) and play one impact and applicable building collapse on continuous playback across contact. Forward the secondary flash from the effect clock to [flight audio](run-audio.md) for a single spatial debris sound. Track the replay camera for debris and collapse. Silence on pause, discontinuity, hidden document or exit. Recreate the [defence flyby](base-defence-view.md) from the recorded cues. Both ordinary interceptions and the shield produce an aerial burst, never ground rubble.

## Framing

For a direct hit on either radar, either hangar or a CityHQ tower, use the shared [impact camera](camera.md) in live play and in Chase replay. Hold the opening view for 0.75 s and ease back over the settling rubble. Honour the other replay angles. Use the original impact flag and target, independent of the selected mission in the workshop. Preserve the existing shot for splash damage, interceptions and the final cinematic.

Forward the struck CityHQ identifier only for direct ground contacts. On both clocks, render the launch-time completion and damage state until the visible effects end. A clear cannot hide the struck object before its [collapse](signature-collapse.md).

Allow for a fireball above the roof. Keep the contact and its footprint above the transport at typical landscape sizes. At compact heights place playback and camera choices on two short rows. Re-sort the smoke if the player changes angle while paused, without advancing the particles. Use the existing instanced fragment buffer to show a limited spray even during Low replay. Leave live quality settings unchanged.

Use [tree clearance](vegetation.md) for foreground interference while preserving trees near the impact. For an aerial collision frame the explosion itself, independent of its height over the island.

`src/render/camera/replay-impact.ts` frames the recorded strike and the ground beneath it. Use the live impact framing size in metres, with a minimum of 18 m. Include elevated hits and allow extra horizontal room in portrait.

Chase looks along the incoming horizontal velocity. Profile looks from the side. Wide shows more terrain from above. Orbit sweeps around the site. Ease back and up during the explosion, keeping the foreground rubble visible as the smoke rises. Hold the settled view for reduced motion. Clear the local terrain at the eye and check the sightline for ridges.

Derive every pose from replay time and the recorded inputs so that seeking and changing camera angles need no prior frames. Check framing, terrain clearance and seeking with `node node_modules/vitest/vitest.mjs run src/render/camera/replay-impact.test.ts`.

## Changelog

- Forwarded the effect clock's secondary flash to the replay mixer. Verified the flash on forward playback and reconstruction, and reset it on rewind. Audio routing lives in `src/game/run-audio.ts` and `src/game/run-audio-mixer.ts`.

- 2026-12-19 — Held each direct landmark hit for 0.75 s in Chase. Preserved alternate camera choices, preflight damage and blackout timing.

- 2026-12-19 — Added the live whistle, blast and collapse to continuous replay, with silent scrubbing. Keep the launch-time [route](sky-rings.md) until contact.

- 2026-12-19 — Replaced the frozen contact frame with an in-memory reconstruction. Added replay-only particle detail, roof and airborne framing, canopy clearance and earlier terrain restoration. Verified a ground strike and a village building collapse in Chrome. Pausing, changing angle, rewinding across contact, restarting and exiting retained the same serialized career. Checked 1280 × 720, 960 × 640, 821 × 462 and 390 × 844 viewports. Aerial and splash effects have automated coverage.
