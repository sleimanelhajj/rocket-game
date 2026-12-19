# Approach whistle

Status implemented and verified in local Chrome · Stage 1

The mixer drives a short warning swell in the last moments of flight. The sound follows
approach progress so a change of trajectory can ease the warning back down. A falling
tone with an unstable upper partial carries over the engine. Filtered air gives the
tone a rough edge. This is a cinematic cue inspired by the distinction between air
noise and film whistles in [The Naked Scientists](https://www.thenakedscientists.com/articles/questions/why-do-bombs-make-whistle-sound-they-fall?page=1).

Owners — `src/game/{approach-sound,approach-cue,app,run-audio,run-audio-mixer,flight-presentation}.ts` and adjacent tests.

`src/game/approach-sound.ts` owns hull voicing and playback. Its adjacent test checks the
contours, energy, headroom and voice lifetime. The caller supplies the active hull index.

## Hull sounds

Each hull retains a falling whistle audible on small speakers. Heavier hulls add midrange
body, change the cadence and reach audible levels earlier in the same approach window.

| Hull | Contour and texture |
| --- | --- |
| 122mm | Original airy, high whistle with a late drop |
| Tomahawk | Nearly straight glide with two close tones beating together |
| Khorramshahr | Early pitch drop, throbbing low octave and darker air |
| Sejjil | Two-step dive with a rapid rasp and choppy air |
| Sarmat | Long accelerating plunge over a heavy, uneven growl and surging wind |

Use the current game height and downward speed to fade in over roughly the last 1.25 seconds of a descent, with extra lead for slow starter flights. Do not sustain a whistle in level flight or during climbs, on the pad, over open water or after contact. A pull-up cancels the cue even if no impact follows. Use the recorded intensity for playback. This deliberate cinematic pitch fall is distinct from [the Doppler effect and supersonic propagation](https://openstax.org/books/physics/pages/14-3-doppler-effect-and-sonic-booms).

## Contract

- `createApproachSound(ctx, destination)` routes one original synthesized mono loop through
  an envelope to the supplied effects bus. Cache each hull loop on first use.
- `update(intensity, vehicle = 0)` accepts progress from 0 to 1 and a zero-based hull index.
  Unknown hulls use the starter. Smooth changes and keep each voice below 0.35 peak before mixing.
  Ignore duplicate progress only for the same hull. Clamp high progress and treat nonfinite progress as zero.
- Zero or `silence()` fades out within 12 ms at impact, pause or reset. A restart gets
  its own envelope so an old stop event cannot cut the new cue.
- `dispose()` releases playback and prevents restart. The mixer owns the audio context.

## Changelog

- 2026-12-19 — Captured the scheduled audio in Chrome for all five vehicles. Each live flight and its replay used the same vehicle-specific waveform. The replay left the career save unchanged.

- 2026-12-19 — Added five hull-specific whistles with distinct pitch curves, wind textures
  and pulses. The starter retains the original sound. A solo Chrome OfflineAudioContext
  render at 48 kHz with 75 progress updates over 1.25 seconds measured RMS levels of
  0.069, 0.077, 0.087, 0.102 and 0.120 in hull order. The highest sample peak was 0.314.

- 2026-12-19 — Implemented the live and recorded cue. A fresh Chrome launch gave about 0.95 seconds of audible warning before contact. Continuous replay started one whistle and one impact. Checked the mixed output and the short cue on a village building strike.
