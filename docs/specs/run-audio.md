# Distance Run sound

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Arcade run](arc-run.md), [Settings](settings.md), [Game composition](game-composition.md) |
| Owner files | `src/game/run-audio.ts`, `src/game/run-audio.test.ts` and `src/game/app.ts` |

## 1. Purpose
Make thrust, a successful crossing and an impact distinguishable by ear. Use original synthesized
sounds so Distance Run stays playable offline without a sound pack.

## 2. Behaviour
1. Create a Web Audio context on a pointer or keyboard gesture in Distance Run with nonzero
   master volume. A blocked or missing audio API leaves the game playable in silence.
   If graph creation fails, close the unfinished context and retry only on another gesture.
2. Feed engine power only while the run reports an active engine. More throttle adds brightness
   and volume. Coasting fades the roar and resuming power brings it back.
3. On the first protected Mach crossing, play a short explosive double crack with a rolling
   low tail. Play a single heavier explosion on impact, with a broad, uneven rumble, a
   scatter of small crackles and stereo reflections. The first sound starts immediately.
   An unprotected crossing gets the explosion alone. Leaving the course stays silent.
4. Respect the live master volume. Silence all sources on pause, tab hide, restart, results,
   mode exit or mute. Never replay a finished burst when resuming. Dispose listeners and context
   on game teardown. Keep the free sandbox and benchmark silent.
5. Render both one-shots into short stereo buffers at the context sample rate when the
   mixer is first created. Reuse them for the entire session. A common soft ceiling
   before the master fader keeps overlapping engine, crossing and impact within range.
   The impact must decay before the results panel appears at 2.5 seconds.

## 3. Parameters
| Sound | Parameters |
|---|---|
| Shared noise | One 2 s mono white-noise buffer at the context sample rate |
| Engine | Parallel 110 Hz rumble and 350–1,850 Hz low pass. Relative gains 1.35 and 0.35. Smooth power and cutoff changes with a 40 ms time constant. |
| Crossing | 1.15 s total. Two distinct hits separated by 95 ms, then a low-frequency roll. |
| Explosion | 2.35 s total. A single heavy onset with a longer rumble, scattered grit and stereo echoes. |
| Output | Keep the master fader linear. Soft-limit the combined voices below 0.95 full scale. |

Use an original noise score for each one-shot. Each row gives onset in ms, low-pass
cutoff in Hz, exponential decay time constant in ms and relative gain. Layer the
rows in mono before adding reflections. Apply a short 0.7 ms attack to each burst,
remove sub-bass below 28 Hz, and taper the final 60 ms of each buffer to zero.

| Cue | Onset | Cutoff | Decay | Gain |
|---|---:|---:|---:|---:|
| Crossing | 0 | 5400 | 9 | 0.82 |
| Crossing | 0 | 480 | 27 | 0.95 |
| Crossing | 0 | 95 | 60 | 1.00 |
| Crossing | 95 | 4200 | 12 | 0.65 |
| Crossing | 95 | 380 | 36 | 0.86 |
| Crossing | 95 | 105 | 74 | 0.85 |
| Crossing | 110 | 170 | 210 | 0.34 |
| Impact | 0 | 5600 | 12 | 0.78 |
| Impact | 0 | 640 | 67 | 1.1 |
| Impact | 0 | 95 | 175 | 1.4 |
| Impact | 36 | 220 | 160 | 0.52 |
| Impact | 110 | 105 | 435 | 0.32 |
| Impact | 249 | 165 | 130 | 0.32 |
| Impact | 490 | 105 | 120 | 0.18 |
| Impact | 861 | 86 | 155 | 0.12 |
| Impact | 1334 | 62 | 200 | 0.06 |

For the impact, use a deep, slightly saturated onset and a much quieter series of
progressively darker low rolls, based on the first supplied video. Give the rolls after
200 ms a softer 20 ms attack. Scatter 12 short flecks across 80–830 ms with cutoff
1,000–4,000 Hz, decay 3–11 ms and gain 0.02–0.075. Use a fixed seed for reproducible mixes.
Reflect the signal through 1,250 Hz damping with 0.25 feedback. Use 57 and 73 ms
delays for the crossing and 113 and 151 ms delays for impact. Keep the initial hit
centred and use the different left and right reflections to widen the decay.

Soft-saturate each rendered sample with tanh. Mix the voices with 4× peak headroom
before the 1,025-point waveshaper. Restore the original level up to 0.70, then apply
a smooth tanh knee over the remaining 0.24 to keep peaks below 0.94.

## 4. Interfaces
Create `createRunAudio(ui, settings)` after the Distance Run session. Call `update(run)` after
each Distance Run simulation step and `dispose()` at teardown. The audio module observes UI,
visibility and volume changes independently of simulation ticks.

## 5. Assets
Web Audio, generated noise and filtered stereo buffers only. No network calls or external samples.

## 6. Out of scope
Music, spatial audio and per-channel controls.

## 7. Acceptance criteria
- [x] No playback on the pad, in the sandbox, while muted or without an audio gesture.
- [x] More power changes the existing engine voice. Engine sound fades on loss of power.
- [x] One cue per protected crossing and one explosion per impact, even across paused frames.
- [x] Hidden, paused and stopped sessions cannot leak sound. Retry and teardown are safe.
- [x] At common sample rates, both crossing transients stand out from the gap and fade.
- [x] Impact has a stronger late rumble and a separate stereo tail that dies before results.
- [x] Late rolls swell audibly yet stay much quieter than the initial impact.
- [x] Reuse cached buffers across retries. Protect the combined mix before applying master volume.
- [x] Release a failed audio graph before a new attempt.

## Changelog
- 2026-12-12 — Heard the impact during a starter run. Auditioned the full-power engine, double boom and impact together in a separate Web Audio playback check.
- 2026-12-12 — Implemented the two cached stereo effects, shared peak control and cleanup
  after graph failure in `src/game/run-audio.ts`. All 11 tests passed, including waveform
  checks at 44.1, 48 and 96 kHz. Auditioned the rendered cues in memory.
- 2026-12-12 — Specified a deeper, shorter attack and uneven rolling echoes using the first
  supplied recording for timing and character. All audio remains synthesized.
- 2026-12-12 — Specified the explosive double crossing cue and single sustained impact.
- 2026-12-12 — Implemented the reusable engine loop, crossing pulse and layered impact.
  Six tests check the Web Audio graph, live volume, lifecycle and browser fallback.
- 2026-12-12 — Specified synthesized Distance Run feedback and lifecycle.
