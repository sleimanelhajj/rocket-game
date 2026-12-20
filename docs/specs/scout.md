# Advance scout

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `assets-src/blender/build_scout.py`, `public/assets/models/scout.glb`, `src/render/environment/scout.ts`, `src/render/environment/scout.test.ts` |
| Course owners | `src/config/target-course.ts`, `src/sim/world/target-course.ts`, `src/render/environment/course-view.ts`, `src/render/environment/course-view.test.ts` |
| UI owners | `src/ui/screens/garage.tsx`, `src/ui/screens/target-list.tsx`, `src/ui/screens/flight-guidance.ts`, `src/ui/hud/target-marker.tsx` |

## Behaviour

CrazyGames Basic and Full open with **Uncrewed truck** even if the SDK is
unavailable. Use the existing Blender Truck from course-01 at 55% scale and
its normal vehicle breakup. Never request the soldier or show the airborne
reaction during play, replay or retry. Keep ID 41, the 120 m starting point,
3.5 m/s approach capped at 65 m, collision bounds, ten-metre splash, $20
reward and course order. Match the guidance, list and reset copy to the target.

### Standalone

A helmeted soldier in field dress runs toward the camera along local +Z with a
rifle braced across the chest. Model a roughly 1.9 m adult with boots, webbing,
pack and field equipment.

The course owns translation and visibility. `loadScout()` returns a Three.js
group with its origin at ground level. `update(seconds)` samples the stride at
absolute elapsed time. Alternate hips, knees and feet, with a forward lean and
shoulder counter-rotation while keeping the hands on the rifle. `dispose()`
releases the dedicated geometry and materials.

## Acceptance

- [x] Both portal modes load only the shared course asset for mission one.
      Check travel, splash, vehicle breakup, reset and unchanged objective IDs.

- [x] Check the exported model with GLTFLoader, under 350 kB and ten meshes.
- [x] Confirm height, forward orientation, opposing legs, ground clearance
      and stable world placement over a full cycle.
- [x] Check geometry and material cleanup.

Rebuild with Blender 5.3 in background mode using
`blender --background --factory-startup --python assets-src/blender/build_scout.py`.

## Changelog

- Replaced the portal runner with the uncrewed truck. Verified both portal
  variants and retained the standalone runner test.

- Added level-zero splash contact, a short outward tumble and retry coverage.

- Implemented the vertex-coloured, nine-mesh model with a stabilized head and
  1.6 strides per second. Checked the 245,704-byte GLB in Three.js and
  Blender 5.3.1. The course handles placement and visibility.

- Specified the advance scout, visible equipment and running animation.

## Standalone impact update

A ground burst within ten metres clears the running scout at level zero. The intact figure tumbles away. Reset his pose on retry. Additional owners include src/sim/world/target-course.ts and src/render/environment/course-view.ts and their tests.
