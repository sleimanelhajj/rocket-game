# Chapter 2 aircraft in the campaign camera

Owner files — `src/render/missile/{drone-fleet,missile-view,fleet}.ts`.

See [departures](drone-departures.md) and [Chapter 2](desert-front.md). Load both
Blender packs with loadModel. Rotate their noses to local +Z and keep each
aircraft at unit scale. The simulation supplies the origin above the surface.
Only the Shahed needs a belly correction for the launcher rail.

Keep the FPV level during vertical rise and tip it nose down as it accelerates.
Use a brief launch flash for the Shahed, no sustained propeller exhaust and a
subtle jet outlet glow with a dark centre and soft rim. In flight, vary the
quad tilt with pitch commands while keeping the disk near level. Animate
propeller hubs and add subtle blade blur to the powered quad. Roll the wheels around their axles as each plane moves along
the runway. Fold the nose leg aft and the mains on mirrored hinges over 1.5
seconds after rotation. Use rigid transforms throughout. Restore gear on
replay seeks, retries and workshop inspection.

The MQ-9 carries a two-metre store at the exported wing pylon. Keep its size
constant as it moves from that mount to the snapshot position. The carrier
peels away according to release age. Replay seeks reproduce separation and
restore the mounted store before release. Impact visibility follows the shared
state.

Use the campaign workshop turntable and offsets. Choose camera framing by
airframe dimensions and viewport without changing geometry. Check all six
meshes at portrait and landscape aspect ratios during close-ups and at rest.
The view owns neither the camera nor flight physics.

## Changelog

- Replaced the independent desert camera with the shared campaign view.
- Switched to metric aircraft, distinct departure visuals and seekable gear.
