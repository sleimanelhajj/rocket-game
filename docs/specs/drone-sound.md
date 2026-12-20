# Drone campaign sound

Status — motor synthesis and routing tested locally

Owner files — `src/game/{run-audio,run-audio-mixer,run-audio-buffers,run-audio.test}.ts`.

Both fleets use the [same flight audio](run-audio.md) mixer, spatial positioning, approach, impact and replay. The first five drones use the rocket approach and impact sounds at the same index. The S-70 shares the fifth rocket's whistle and blast samples with the X-47B.

Match [drone departures](drone-departures.md) with a high multirotor buzz for the FPV, pulsing propeller loops for the Shahed and Reaper, and turbine whine over filtered exhaust noise for the jets. Only the rail-launched Shahed keeps the ignition cue. Increase pitch and volume from quiet startup through takeoff, then follow throttle. Fade on coast and impact. Mute, pause and restart stop the motor. Use one looping source per powered aircraft, with three cached mono samples and individual pitch settings. Leave rocket audio and replay cues intact.

Scale impact strength across each aircraft's upgrade range from the active fleet catalog. The X-47B reaches the strongest sample at level 36. The S-70 starts at the base sample at 36 and reaches full strength at 40. Victory retains the shared finale cue.

Verify motor loop seams, source reuse, throttle and mute behavior, live and replay whistle selection and cached blast identity in `src/game/run-audio.test.ts`.

## Changelog

- Specified motor families and startup timing for each departure.

- Mapped both fleets to the same live and replay audio bank.
