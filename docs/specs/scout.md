# Advance scout

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `assets-src/blender/build_scout.py`, `public/assets/models/scout.glb`, `src/render/environment/scout.ts`, `src/render/environment/scout.test.ts` |

## Behaviour

A helmeted soldier in field dress runs toward the camera along local +Z with a
rifle braced across the chest. Model a roughly 1.9 m adult with boots, webbing,
pack and field equipment.

The course owns translation and visibility. `loadScout()` returns a Three.js
group with its origin at ground level. `update(seconds)` samples the stride at
absolute elapsed time. Alternate hips, knees and feet, with a forward lean and
shoulder counter-rotation while keeping the hands on the rifle. `dispose()`
releases the dedicated geometry and materials.

## Acceptance

- [x] Check the exported model with GLTFLoader, under 350 kB and ten meshes.
- [x] Confirm height, forward orientation, opposing legs, ground clearance
      and stable world placement over a full cycle.
- [x] Check geometry and material cleanup.

Rebuild with Blender 5.3 in background mode using
`blender --background --factory-startup --python assets-src/blender/build_scout.py`.

## Changelog

- Added level-zero splash contact, a short outward tumble and retry coverage.

- Implemented the vertex-coloured, nine-mesh model with a stabilized head and
  1.6 strides per second. Checked the 245,704-byte GLB in Three.js and
  Blender 5.3.1. The course handles placement and visibility.

- Specified the advance scout, visible equipment and running animation.

## Impact update

A ground burst within ten metres clears the running scout at level zero. The intact figure tumbles away. Reset his pose on retry. Additional owners include src/sim/world/target-course.ts and src/render/environment/course-view.ts and their tests.
