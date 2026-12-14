# Flight sound

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Arcade run](arc-run.md), [Settings](settings.md), [Game composition](game-composition.md) |
| Owner files | `src/game/run-audio*.ts` (event handling, voice graph, synthesis, tests), `src/game/app.ts` (session integration), `src/config/effects.ts` (shared course burst timing), `src/config/sky-weather.ts`, `src/ui/hud/flight-options.tsx` |

## 1. Purpose
Make thrust, a successful crossing and an impact distinguishable by ear. Use original synthesized
sounds so Distance Run stays playable offline without a sound pack.

## 2. Behaviour
1. Create a Web Audio context on a pointer or keyboard gesture in either live flight mode or the workshop with nonzero
   master volume. A blocked or missing audio API leaves the game playable in silence.
   If graph creation fails, close the unfinished context and retry only on another gesture.
2. Feed engine power only while the run reports an active engine. More throttle adds brightness
   and volume. Coasting fades the roar and resuming power brings it back.
   Keep the original engine voice and controls through 50% throttle. Above halfway blend in
   a separate thunder-like roll. At full power, the extra bass surges unevenly and carries
   short raspy edges audible on smaller speakers. Keep the crossing and ground impact envelopes.
   Prepare the stereo buffer with the other sounds while the menu is open,
   keeping synthesis out of the simulation and render steps. Balance both channels
   within 5% in RMS level. Start playback once on demand and reuse it until silence or teardown. Fade it
   to zero on throttle reduction. A run at half power or less never starts the extra loop.
3. On the first protected Mach crossing, play a short explosive double crack with a rolling
   low tail. Play a single heavier explosion on impact, with a broad, uneven rumble, a
   scatter of small crackles and stereo reflections. The first sound starts immediately.
   An unprotected crossing gets the explosion alone. Leaving the course stays silent.
4. Respect the live master volume. Silence all sources on pause, tab hide, restart, results,
   mode exit or mute. Never replay a finished burst when resuming. Dispose listeners and context
   on game teardown. Keep the benchmark silent. Sandbox uses the same engine, launch and splash or ground cues.
5. Warm the buffers off the main thread at 48 kHz. Transfer PCM and terminate the worker.
   A missing worker, an early gesture or another context sample rate falls back to local synthesis
   at activation. Reuse buffers for the entire session. A common soft ceiling
   before the master fader keeps overlapping engine, crossing and impact within range.
   The impact must decay before the results panel appears at 2.5 seconds.
6. Only on a course hit, play a shorter, distinct second thump on the frame the
   prop flashes. Advance with the same presentation clock through slow frames.
   Never replay a missed cue after hiding the tab, muting or retrying. Ordinary
   ground impacts retain their original sound.

## 3. Parameters
| Sound | Parameters |
|---|---|
| Shared noise | One 2 s mono white-noise buffer at the context sample rate |
| Engine | Parallel 110 Hz rumble and 350–1,850 Hz low pass. Relative gains 1.35 and 0.35. Smooth power and cutoff changes with a 40 ms time constant. |
| Upper throttle | One cached 5.3 s stereo roll. Square the fraction of power above 50% for its gain. Use 35 ms attack and 12 ms release, with a 90 ms crossfade at the loop boundary. |
| Crossing | 1.15 s total. Two distinct hits separated by 95 ms, then a low-frequency roll. |
| Explosion | 2.35 s total. A single heavy onset with a longer rumble, scattered grit and stereo echoes. |
| Prop burst | 1.15 s total. Emphasise a short crack, a lower thump and a crumbling tail. Use the per-model flash delay in game effect seconds. |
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
| Prop | 0 | 4200 | 14 | 0.70 |
| Prop | 0 | 380 | 46 | 0.85 |
| Prop | 14 | 82 | 150 | 1.15 |
| Prop | 71 | 890 | 35 | 0.32 |
| Prop | 138 | 161 | 137 | 0.32 |
| Prop | 355 | 235 | 96 | 0.18 |

The secondary sound uses 18 flecks, a 72/103 ms stereo delay and softer attacks
of 12 and 16 ms on the last two layers. The effects update triggers it once.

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
Create `createRunAudio(ui, settings, ambient)` after the Distance Run session. Call `launch(position)`
on the shared launch event, `update(run, ringCount)` after each Distance Run simulation step,
`engine(power)` and `impact(position, cause)` in sandbox, and `dispose()` at teardown.
After camera selection call `scene(camera, position, speedMps)` in both modes, including during
impact. The audio module observes UI, visibility, context interruptions and volume changes
independently of simulation ticks.

## 5. Assets
Web Audio, generated noise and filtered stereo buffers only. No network calls or external samples.

### Upper-throttle design
Like [Tone.js noise](https://github.com/Tonejs/Tone.js/blob/dev/Tone/source/Noise.ts),
the mixer caches generated audio for looping. [Native gain automation](https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/setTargetAtTime)
handles throttle changes. Using the existing mixer keeps the offline build and the
current volume, pause and mute controls. Roll synthesis uses seeded noise, two 92 Hz
low passes with a 28 Hz bass cut, a 1,050 Hz edge layer and irregular swells spaced
75–395 ms apart. A quiet 17 ms reflection widens the sound. Use the shared soft
ceiling while keeping the engine, master fader and one-shot buffers independent.

## 6. Out of scope
Music and recorded assets.

## 7. Acceptance criteria
- [x] Confirm the same gain and filter targets at 30% and 50%, gradual entry above 50%,
      silence on return to half, and one cached roll across repeated throttle changes.
- [x] At 44.1, 48 and 96 kHz check the roll's energy, low-frequency weight, movement,
      stereo balance and variation, safe peaks, seamless loop and clean stop on pause.
- [x] With ambience off, keep the pad silent. Respect mute and require a gesture for all sound.
- [x] More power changes the existing engine voice. Engine sound fades on loss of power.
- [x] One cue per protected crossing, one primary explosion per impact and a single
      additional burst on a course hit, even across paused frames.
- [x] Hidden, paused and stopped sessions cannot leak sound. Retry and teardown are safe.
- [x] At common sample rates, both crossing transients stand out from the gap and fade.
- [x] Impact has a stronger late rumble and a separate stereo tail that dies before results.
- [x] Late rolls swell audibly yet stay much quieter than the initial impact.
- [x] Reuse cached buffers across retries. Protect the combined mix before applying master volume.
- [x] Release a failed audio graph before a new attempt.

## Environmental sound

Add optional filtered wind and rain in both modes with smoothed gain from speed and weather. Enable only after a gesture, obey volume, pause, visibility and results. The environmental toggle must leave existing Distance Run sounds alone. Use native [Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Advanced_techniques).

## Scene mix

Use the active camera position, forward and rolled up vectors for the listener. Three
equal-power panners share the effects fader. Lock ignition at the pad, track the engine
and the crossing with the visible subject, and anchor impacts and debris at contact.
Use inverse distance, 14 m reference and 0.68 rolloff. Darken each path from 16 kHz
towards 1.2 kHz over distance, reaching half the range at 48 m. Smooth tonal changes.
Fall back to a direct connection when spatial nodes are unavailable. No room reverb.

| Voice | Parameters |
|---|---|
| Ignition | 0.84 s. Spark at 0 ms, 155 Hz body at 28 ms and broad 810 Hz wash at 54 ms. |
| Movement | Smooth 0–340 m/s to a 480–2260 Hz band pass with gain up to 0.26, even on coast. Increase roll playback rate from 0.91 to 1.12. |
| Water | 1.52 s. Low 125 Hz slap and a delayed 3.8 kHz sheet of spray, followed by 44 drops. |
| Debris | Keep the prop flash cue, add scattered clinks from 80 to 830 ms. Play lower for masonry. |
| Score | Two quiet dry mallet tones, 784 and 1175 Hz, 90 ms apart. 0.48 s total. One for each new ring count or successful course contact. |
| Variation | Deterministic per-run pitch variation within ±3% for launch and contact. Start times unchanged. |
| Weather | Independent gain for an unpositioned stereo bed. Wind gusts through a 460 Hz low pass, rain filtered around 3400 Hz. 240 ms fades. |
| Routing | Effects and ambience levels precede the shared ceiling. Master follows it. Stop muted groups immediately. |

- [x] Check emitter anchoring, camera rotation, distance filtering, speed, one-shot deduplication and reuse.
- [x] Check weather and effects isolation, pause, suspension, retry, hidden tab and disposal.
- [x] Check distinct launch, water and score envelopes and controlled peaks.
- [x] Compare prepared and fallback buffers, check termination and gesture gating.

### Offline listening check

Run `node scripts/check-mix.cjs` with Chrome installed. If Playwright Core is installed
outside the project, set `PLAYWRIGHT_CORE` to its absolute module path. The optional
first argument sets the output directory, which defaults to `dist/audio-check`.
The script uses the real worker and mixer with a scripted camera and event sequence.
It writes a nine-second WAV and measurements to JSON. It checks lateral movement,
near and far impacts, a bounded peak and silence after teardown. Browser device
activation and live gameplay timing need separate checks.

In one headless Chrome 158 run at 48 kHz the 5,971,200 bytes of PCM took 86.2 ms
to prepare off-thread. Building the mixer took 5.1 ms with that bank available.
The default mix peaked at 0.752. Moving the listener from 14 to 84 m reduced
left-channel RMS by 12.84 dB over the first second of an isolated ground cue.
Teardown produced digital silence. Timing varies by device.

## Changelog
- 2026-12-15 — Implemented scene audio and worker preparation. Verified 23 audio tests and auditioned a mono preview of the offline stereo mix.
- 2026-12-15 — Specified spatial flight sound, independent controls and distinct launch, movement, score and water cues.
- 2026-12-13 — Added independent wind and rain layers and tested activation, pause and mute in both modes.
- 2026-12-13 — Added the cached secondary sound. Verified all 16 audio tests,
  including mute, pause, waveform shape and buffer reuse.
- 2026-12-13 — Specified a separate prop sound synchronized with the second flash.
- 2026-12-13 — Implemented the extra engine layer and verified all 15 audio tests.
  At 48 kHz, its 2,035,200-byte buffer measured 0.203 left and 0.200 right RMS.
  Auditioned a 50% → 100% → 50% offline mix using the generated buffer and a
  reconstruction of the base filters. Full-power RMS increased by about 6.7 dB
  in that comparison. Actual playback varies with the engine's random noise.
- 2026-12-13 — Specified a rolling thunder layer above 50% throttle and preserved the existing lower-power engine.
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
