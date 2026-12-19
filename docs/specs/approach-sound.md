# Approach whistle

Status implemented and verified in local Chrome · Stage 1

The mixer drives a short warning swell in the last moments of flight. The sound follows
approach progress so a change of trajectory can ease the warning back down. A falling
tone with an unstable upper partial carries over the engine. Filtered air gives the
tone a rough edge. This is a cinematic cue inspired by the distinction between air
noise and film whistles in [The Naked Scientists](https://www.thenakedscientists.com/articles/questions/why-do-bombs-make-whistle-sound-they-fall?page=1).

Owners — `src/game/{approach-sound,approach-cue,app,run-audio,run-audio-mixer,flight-presentation}.ts` and adjacent tests.

Use the current game height and downward speed to fade in over roughly the last 1.25 seconds of a descent, with extra lead for slow starter flights. Do not sustain a whistle in level flight or during climbs, on the pad, over open water or after contact. A pull-up cancels the cue even if no impact follows. Use the recorded intensity for playback. This deliberate cinematic pitch fall is distinct from [the Doppler effect and supersonic propagation](https://openstax.org/books/physics/pages/14-3-doppler-effect-and-sonic-booms).

## Contract

- `createApproachSound(ctx, destination)` routes one original synthesized mono loop through
  an envelope to the supplied effects bus. Create the loop only on first use and reuse it.
- `update(intensity)` accepts progress from 0 to 1. Raise gain while lowering pitch from
  about 1.6 kHz to 650 Hz. Smooth changes and keep full level below 0.35 peak before mixing.
  Ignore duplicate progress. Clamp high values and treat nonfinite values as zero.
- Zero or `silence()` fades out within 12 ms at impact, pause or reset. A restart gets
  its own envelope so an old stop event cannot cut the new cue.
- `dispose()` releases playback and prevents restart. The mixer owns the audio context.

## Changelog

- 2026-12-19 — Implemented the live and recorded cue. A fresh Chrome launch gave about 0.95 seconds of audible warning before contact. Continuous replay started one whistle and one impact. Checked the mixed output and the short cue on a village building strike.
