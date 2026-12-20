# Drone views and MQ-9 payload in flight replay

Status — implemented and tested locally

Owner files — `src/game/{flight-presentation,flight-presentation.test}.ts`
and `src/render/camera/flight-views{,.test}.ts`.

Extends [flight presentation](flight-presentation.md) for the [drone campaign](desert-front.md).

## Metric framing

Use [airframe dimensions](drone-departures.md) for live alternate views and
all replay angles. Fit span and length within both portrait and landscape
views. Maintain clearance over the ground without losing sight of the FPV
at pad height. Follow the 2 m payload after release. Retain Chapter 1 camera
positions for numeric length inputs. Use the recorded flight time for wheel
retraction, starting at zero on launch and allowing backward seeks.

Test projected bounds at both aspect ratios, near-plane clearance, camera
position for Chapter 1 and payload framing.

## Payload timing

Pass `run.payloadReleased` as an optional cue on every simulation tick.
Record the time of the first true value independently of the 20 Hz pose
sampling interval. Retain this time when thinning long recordings.

During replay, show the carrier before that instant and the released payload
from that instant through impact. Derive `sample.payloadReleased` from the
playback clock so seeking backwards restores the carrier. Preserve normal
pose interpolation. Reset clears the release time. Flights with no release
always return false. Use `payloadAgeS` in both live and replay rendering to cue a short departure without changing the camera.

Verify release between pose samples, seeking across release in either
direction, impact playback and a fresh flight after reset.

## Changelog

- Tested metric framing for all six airframes in portrait and landscape, including the FPV near the pad during a vertical climb.
- Recorded release independently from pose sampling and verified seeking in both directions.
