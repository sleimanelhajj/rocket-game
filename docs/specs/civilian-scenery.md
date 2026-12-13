# Civilian scenery

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [Environment](environment-sandbox.md), [Course](target-course.md) |
| Owner files | `src/game/app.ts`, `src/render/environment/{civilian-scenery,civilian-plots,civilian-scenery.test,road-surface,scatter,ground-cover,terrain-pebbles}.ts`, `assets-src/blender/build_civilian_01.py`, `public/assets/models/civilian-01.glb` |

## Scope

Distance Run gains settled valleys along the island from the opening kilometre to the far end. Mix slate and clay tiled farmhouses with village clock towers, grain stores and working wind farms. Place these visual landmarks on dry ground clear of existing course sites and roads. Leave Play, procedural fallback terrain, collision, terrain elevations, rewards and existing routes unchanged.

## Rendering

- Join each cluster with a winding paved approach, access lanes and gravel yards. Vary the lane layout by district and taper the approaches to gravel turnarounds. Clip the ground surfaces to the heightfield triangles using the existing road builder. Reserve the occupied plots from tree, grass and rock scatter only in Distance Run.
- Author the architecture and spinning turbine blades in headless Blender. Load a single local vertex-painted GLB on first need. Batch repeated forms using [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) and update only visible rotors following the [dynamic instancing example](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_instancing_dynamic.html).
- Use 24 districts. Build the two ground meshes and up to four model batches per district only when within 3.8 km in three dimensions, then hide the district outside that radius. Hide everything when inactive and release all resources, including models loaded after disposal. Missing optional art must leave flight usable.

## Asset workflow

Run `blender --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_civilian_01.py` with Blender 5.3. This reuses the local course mesh authoring helpers. The six meshes are ClayHouse, SlateHouse, ClockTower, GrainStore, Turbine and Rotor. Rotor uses a hub at local height 84 m and a 5 m forward offset. The GLB is 149,524 bytes.

## Acceptance

Check authored placement against the real Distance terrain and routes, five-metre foundation depth, surface conformity, model names, motion, distance gating and teardown. Keep the existing road tests passing.

## Changelog

- 2026-12-13 · Added villages, farmyards and wind farms with curved roads, gravel turnarounds and spinning rotors. Checked rendered GLB in Blender and adjusted placement to avoid steep slopes.
