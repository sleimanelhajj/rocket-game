# City art

| Field | Value |
|---|---|
| Status | implemented |
| Depends on | [Asset pipeline](asset-pipeline.md) |
| Owner files | `assets-src/blender/build_city.py`, `assets-src/city.blend`, `public/assets/models/city.glb`, `src/render/environment/city-art.test.ts` |

## Intent

Give the city seven distinct silhouettes at flight altitude. Model recessed glazing, roof equipment and street frontage in the near meshes. Retain roof contours and broad facade bands at distance. Add a parked car, street lamp and clothed adult walker for street scale. Use original mesh work. Design references include the floor and opening workflow of [Building Tools](https://github.com/ranjian0/building_tools) and the rooftop and street detail of [Cinematic City](https://github.com/Prithvi-Web/cinematic-city-blender).

## Export

Use metres with +Y up and +Z forward. Centre each footprint on the ground at the origin. Each building also has a matching mesh with the suffix Far. Export one root mesh per name with a single shared material and baked vertex colours. Keep the GLB below 5 MB without external dependencies.

| Name | Width × height × depth (m) |
|---|---|
| Crown | 32 × 124 × 26 |
| Pinnacle | 30 × 180 × 28 |
| Tower | 26 × 72 × 26 |
| Offices | 32 × 38 × 24 |
| Apartments | 32 × 23 × 22 |
| Shops | 28 × 11 × 20 |
| Depot | 38 × 12 × 28 |
| ParkedCar | 1.9 × 1.5 × 4.4 |
| StreetLight | 0.4 × 6 × 1.5 |
| Pedestrian | 0.55 × 1.75 × 0.55 |

## Test plan

Run the GLB test before modelling and after regeneration. Check root names, material sharing, colour attributes, dimensions, ground contact, size and triangle reduction through Three.js. Inspect a rendered lineup for silhouette, glazing and street detail. Regeneration replaces both the editable Blender scene and the GLB.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_city.py
node node_modules/vitest/vitest.mjs run src/render/environment/city-art.test.ts
```

## Changelog

- Added a bronze slab with a split crown and a stepped glass skyscraper. Inspected the five-tower lineup in Blender Cycles. Rebuilt the 17-mesh kit at 2,401,192 bytes. Crown uses 3,476 triangles near and 340 far. Pinnacle uses 4,336 near and 440 far. Checked the exported heights, colours, footprints and material sharing with Three.js.

- Planned the expansion to eleven cities on eight by eight blocks. Keep the original lots, save keys and open approaches, add destructible 124 m and 180 m landmarks, extend the street surfaces and gardens, and fit the new skyline in workshop previews.

- Planned the city library and GLB checks.
- Built and visually inspected the 13 meshes in Blender. The GLB passed all 18 checks at 1,867,776 bytes. Near buildings use 2,168 to 9,120 triangles each. Far buildings use 108 to 696.
