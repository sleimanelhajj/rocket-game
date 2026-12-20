# Flight sound

| Field | Value |
|---|---|
| Status | implemented, live defence cues, vehicle routing and replay impact layers verified in audio graph tests |
| Defence cue owners | `src/game/{run-audio,run-audio-mixer,run-audio-buffers,run-audio.test}.ts` |
| Stage | 1 |
| Depends on | [Arcade run](arc-run.md), [Settings](settings.md), [Game composition](game-composition.md), [Approach whistle](approach-sound.md) |
| Approach and replay routing owners | `src/game/{app,run-audio,run-audio-mixer,run-audio.test,replay-impact,replay-impact.test}.ts` |
| Owner files | `src/render/environment/scenery-impact.ts`, `src/render/effects/rocket-effects.ts`, `scripts/check-mix.cjs` (Chrome mix and loudness checks), `src/game/run-audio*.ts` (event handling, voice graph, `run-audio-blasts.ts` scores, `run-audio-buffers.ts` synthesis and gain, tests), `src/game/app.ts` (session integration), `src/config/effects.ts` (shared course burst timing), `src/config/sky-weather.ts`, `src/ui/hud/flight-options.tsx` |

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
4. Respect the live master volume. Silence all sources on pause, tab hide, restart, garage entry (including results),
   mode exit or mute. Never replay a finished burst when resuming. Dispose listeners and context
   on game teardown. Keep the benchmark silent.
5. Warm the buffers off the main thread at 48 kHz. Transfer PCM and terminate the worker.
   A missing worker, an early gesture or another context sample rate falls back to local synthesis
   at activation. Reuse buffers for the entire session. A common soft ceiling
   before the master fader keeps overlapping engine, crossing and impact within range.
   Keep heavy echoes audible throughout the impact camera hold, then stop them as the garage opens.
6. Only on a course hit, play a shorter, distinct second thump on the frame the
   prop flashes. Advance with the same presentation clock through slow frames.
   Never replay a missed cue after hiding the tab, muting or retrying. Ordinary
   ground impacts use the current vehicle's base cue at entry.

### Base defence

During live flight play a quiet double pulse when scanning starts and a short falling
air rush on successful evasion. Neither repeats while the phase holds. No success
melody, extra hit sound, replay cue or delayed cue after unmuting. Cache both with
the effects bank and route through the effects and master controls.

### Impact progression

Give each vehicle three distinct ground blasts. Shape the 122mm around a sharp
snap, Tomahawk a double strike, Khorramshahr a rolling salvo, Sejjil its existing
crack and spreading echoes, and Sarmat a sustained low roar. Increase body and
bass swells under the existing ceiling. In both practice and career use the
current vehicle's eight upgrade steps. Clamp warhead and radius independently
between the preceding and current caps and weight their progress 60/40.
Play one cue at entry, halfway and full, using constant-power crossfades with up to
two cached voices. Keep the water, collapse and secondary prop cues independent.
Use 2.35 s scores with longer tails for heavier vehicles.
Compare all 15 stops through the Chrome offline mixer with the listener moving from 14 to 462 m.
Treat the entire fleet as one rising sequence, including all four handoffs.
Increase the force of the onset, sustained body and distant roll. Give upgrades
distinct attack rhythms and progressively larger reflections. Check full-cue
RMS and K-weighted energy at every step after mixing and limiting.
Calibrate stereo RMS after synthesis over 0–250, 250–1000 and 1000–1900 ms.
Target 0.75, 0.55 and 0.28 respectively at maximum Sarmat, subtracting 1.55,
2.35 and 4 dB per earlier stop. Blend trims over 50 ms and soften peaks above
0.8. Continue the final trim through the fade.

- [x] Verify rising energy in both channels at three sample rates and rising
      roll levels in Chrome. Require more than 1 dB per step in both channels
      and in ungated K-weighted stereo energy over each three-second slot.

The [DVIDS long shot](https://www.dvidshub.net/video/65330/dismounted-controlled-detonation)
has a sharp leading crack followed by a lower diffuse roll. Use that contrast
as an artistic reference. Keep the existing immediate response. For Sejjil, multiply the scored layer gains by 1.32 before saturation. Widen left and
right echo spacing to 149/196 ms and 208/279 ms. Move the initial bass layer
from 95 to 82 to 63 Hz, extending its decay constant from 175 to 255 to 343 ms.
All layers use original seeded noise.

- [x] Verify stronger mid and late sections at 44.1, 48 and 96 kHz, controlled peaks and silence by garage entry.
- [x] Verify upgrade routing, both tracks independently, distinct entry cues and unchanged water.

## 3. Parameters
| Sound | Parameters |
|---|---|
| Shared noise | One 2 s mono white-noise buffer at the context sample rate |
| Engine | Parallel 110 Hz rumble and 350–1,850 Hz low pass. Relative gains 1.35 and 0.35. Smooth power and cutoff changes with a 40 ms time constant. |
| Upper throttle | One cached 5.3 s stereo roll. Square the fraction of power above 50% for its gain. Use 35 ms attack and 12 ms release, with a 90 ms crossfade at the loop boundary. |
| Crossing | 1.15 s total. Two distinct hits separated by 95 ms, then a low-frequency roll. |
| Explosion | 2.35 s plus heavier tails. A single heavy onset with a longer rumble, scattered grit and stereo echoes. |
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

For the Sejjil reference impact in the table, use a deep, slightly saturated onset and a much quieter series of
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
on the shared launch event, `update(run)` after each Distance Run simulation step,
and `dispose()` at teardown.
After camera selection call `scene(camera, position, speedMps)`, including during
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

- Verify distinct scan and evasion buffers once per encounter, silence on clear,
  no queued effects across mute, and fresh cues after restart.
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
- [x] Impact has a stronger late rumble and a separate stereo tail that lasts until garage entry for vehicles three through five.
- [x] Late rolls swell audibly yet stay much quieter than the initial impact.
- [x] Reuse cached buffers across retries. Protect the combined mix before applying master volume.
- [x] Release a failed audio graph before a new attempt.

## Environmental sound

Add optional filtered wind and rain in both modes with smoothed gain from speed and weather. Enable only after a gesture, obey volume, pause, visibility and results. The environmental toggle must leave existing Distance Run sounds alone. Use native [Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Advanced_techniques).

## Scene mix

Use the active camera position, forward and rolled up vectors for the listener. Three
equal-power panners share the effects fader. Lock ignition at the pad, track the engine
and the crossing with the visible subject, and anchor water, collapse and debris at contact. Route the main fleet blast directly to the stereo effects bus.
Use inverse distance, 14 m reference and 0.68 rolloff. Darken each path from 16 kHz
towards 1.2 kHz over distance, reaching half the range at 48 m. Smooth tonal changes.
Fall back to a direct connection when spatial nodes are unavailable. No room reverb.

| Voice | Parameters |
|---|---|
| Ignition | 0.84 s. Spark at 0 ms, 155 Hz body at 28 ms and broad 810 Hz wash at 54 ms. |
| Movement | Smooth 0–340 m/s to a 480–2260 Hz band pass with gain up to 0.26, even on coast. Increase roll playback rate from 0.91 to 1.12. |
| Water | 1.52 s. Low 125 Hz slap and a delayed 3.8 kHz sheet of spray, followed by 44 drops. |
| Debris | Use filtered impacts only. Remove tonal clinks and all hit confirmation sounds. |
| Collapse | A separate cached stereo layer for damaged buildings. Stagger cracks, bass impacts and smaller falling fragments. Start with the delayed flash for masonry targets and with visible damage for nearby scenery. Play at most once per impact. |
| Variation | Deterministic per-run pitch variation within ±3% for launch and contact. Start times unchanged. |
| Weather | Independent gain for an unpositioned stereo bed. Wind gusts through a 460 Hz low pass, rain filtered around 3400 Hz. 240 ms fades. |
| Routing | Effects and ambience levels precede the shared ceiling. Master follows it. Stop muted groups immediately. |

- [x] Check emitter anchoring, camera rotation, distance filtering, speed, one-shot deduplication and reuse.
- [x] Check weather and effects isolation, pause, suspension, retry, hidden tab and disposal.
- [x] Check distinct launch, water and collapse envelopes and controlled peaks.
- [x] Compare prepared and fallback buffers, check termination and gesture gating.

### Offline listening check

Run `node scripts/check-mix.cjs` with Chrome installed. If Playwright Core is installed
outside the project, set `PLAYWRIGHT_CORE` to its absolute module path. The optional
first argument sets the output directory, which defaults to `dist/audio-check`.
The script uses the real worker and mixer with a scripted camera and event sequence.
It writes a nine-second flight mix, a nine-second Sejjil comparison, a 45-second
`Fleet-blasts.wav` comparison and measurements to JSON. The fleet reel plays
122mm, Tomahawk, Khorramshahr, Sejjil and Sarmat starting at 0, 9, 18, 27 and
36 seconds. Each group plays entry, half and full upgrades three seconds apart. It checks lateral movement,
near and far impacts, a bounded peak and silence after teardown. Browser device
activation and live gameplay timing need separate checks.

In one headless Chrome 158 run at 48 kHz the 5,971,200 bytes of PCM took 86.2 ms
to prepare off-thread. Building the mixer took 5.1 ms with that bank available.
The default mix peaked at 0.752. Moving the listener from 14 to 84 m reduced
left-channel RMS by 12.84 dB over the first second of an isolated ground cue.
Teardown produced digital silence. Timing varies by device.

The 2026-12-18 Chrome 159 offline check used the revised 6,685,440 byte bank.
The worker took 62.6 ms to synthesize it and the mixer took 2.4 ms to initialize.
The scripted explosion and collapse sequence remained under the master ceiling.
The full mix peaked at 0.752 and teardown produced silence.

## Changelog

- 2026-12-20 — Added a cached scan pulse and falling air rush for evasion.
  Verified phase gating, restart, mute and effects controls in the 46 passing flight and approach audio tests.
- 2026-12-20 — Specified live scan and evasion feedback for [base defence](base-defence.md).

- Matched replay debris to the secondary flash and routed debris and collapse through the spatial contact path. Verified camera movement, cached voices, one collapse per hit and cancellation on mute or seek.

- 2026-12-19 — Routed all five vehicle whistles through live flight, practice and replay.
  Verified contact blast independence and fallback selection. All 42 flight and approach sound tests passed.

- 2026-12-19 — Verified the [whistle](approach-sound.md) against the engine in Chrome and heard both impact and building collapse on a replay.

- Added a two-second stereo echo loop after the 2.35-second burst for vehicles three through five. They stop when the garage shows results. Let only the single low victory layer carry into the final film. Stop it on skip, mute, tab hide or retry.

- 2026-12-18 — Implemented the fleet-wide gain progression and individual
  upgrade rhythms. Kept Sejjil's original scores. All 32 flight audio tests
  passed. At 14 m and 80% master in Chrome 159, the 48 kHz reel gained
  1.37–2.93 dB per step with K weighting and peaked at 0.73 full scale.

- 2026-12-18 — Specified continuous loudness growth across all fifteen stops.

- 2026-12-18 — Implemented all 15 fleet impacts and auditioned mono previews.
  Chrome 159 at 48 kHz prepared 19,319,040 bytes in 167 ms off thread and
  initialized the mixer in 6.9 ms. At 14 m and 80% master the reel peaked
  at 0.743. Both channels gained at least 4.8 dB per stop over 350–2,000 ms.
  All 32 audio tests passed, including stereo energy checks at three rates.

- 2026-12-18 — Specified three distinct sounds per vehicle with local upgrade ranges.

- 2026-12-18 — Added continuous impact progression and the nine-second
  `impact-progression.wav` listening check in `scripts/check-mix.cjs`. Chrome 159
  rendered base, half and full upgrades at 14 m with 80% master. The left
  channel measured −27.65, −21.18 and −15.68 dBFS RMS from 350 ms to 2 s
  after each onset. Peak was 0.727. The 48 kHz bank now uses 8,490,240 bytes.
  Auditioned a mono preview and passed all 32 flight audio tests.

- 2026-12-18 — Removed score tones and tonal debris. Added a cached 2.1 s stereo collapse with staggered structural cracks, falling slabs and 62 smaller fragments. Verified course flash timing, scenery damage, duplicate suppression and the offline Chrome mix.

- 2026-12-18 — Specified removal of tonal hit feedback and dedicated collapse audio.

- Removed ring chimes. Portal mute silences active channels and takes precedence over mixer settings.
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

### Cinematic pullback

Keep the primary fleet blast on a stereo effects path independent of camera translation. The player should hear all fifteen steps even when a city explosion moves the camera hundreds of metres away. Preserve world-space falloff on water, debris, collapse, launch and engine sounds. Check the complete output with varying camera distances.

- 2026-12-18 — Reran the output check while increasing listener distance from 14 to 462 m. With the original spatial path, the first two stops fell from −38.38 to −42.56 dB. The revised stereo path rises from −33.69 to −7.90 dB K-weighted over the 15 stops at 80% master, with increases of 1.31 to 2.98 dB. Peak sample was 0.705. Water still attenuates between 14 and 84 m.

## Impact update

Stronger vehicles carry stereo ground echoes through the camera hold. Garage, restart, mute and pause silence them.

## Approach and replay

Drive the synthesized whistle from normalized approach progress in live flight and
in a playing replay. Route it through effects and the master limiter. Zero progress
or contact releases the whistle. Leave the opening film and menu silent on this path.

During replay on the results screen, use the contact frame supplied by playback
to trigger the same vehicle, upgrade and water sounds as live flight, plus one
collapse when requested. Play the recorded target's debris on its secondary flash.
For masonry without a scenery collapse at contact, add one collapse on that flash.
Track the replay camera every impact frame and send debris and collapse through
the live spatial contact path. Keep replay water on the effects bus. Leaving
the course stays silent. Playback owns its
contact timing and never changes live flight flags. Silence playback on pause,
seek, rewind, exit, mute, hidden tab, interrupted context, restart and teardown.
Resuming after a skipped contact must not start a delayed explosion.

Pass the replay playing signal through a reader to `createRunAudio`. Call
`update(run, practice, approach)` during flight, `replayApproach(approach, vehicle)` and `replayContact(contact, collapse)`
during playback. Follow contact with `replayScene(camera, position, flash)` on
continuous impact frames. Use `stopReplaySound()` on discontinuities and
discard pending debris when playback is interrupted.

Select the approach whistle by the current run's vehicle in career and practice.
Playback uses the recorded vehicle on every frame, including before contact.
Use the starter (index zero) for a missing vehicle. Contact stops the approach. Only the contact frame determines the blast
and upgrade mix. Changing the whistle selection must leave those sounds unchanged.

- [x] Check all five live and recorded selections, fallback behavior and contact blast independence.

- [x] Verify shared whistle pitch and buffers, effects and platform mute,
      replay-only contact and collapse, and immediate heavy echo cutoff on
      seek and pause in the Web Audio graph tests.
