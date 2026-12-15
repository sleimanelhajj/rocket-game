# New Shepard NS-13 launch site

| Field       | Value                                                       |
| ----------- | ----------------------------------------------------------- |
| Status      | implemented                                                 |
| Depends on  | [Renderer](renderer.md)                                     |
| Owner files | `src/render/civil/site.ts`, `src/render/civil/site.test.ts` |

## 1. Purpose

Reconstruct the sunlit high desert setting of New Shepard NS-13 for an observational visualization of the 2020 uncrewed science flight. Public mission images inform the terrain character and the relationship between the vehicle and its surroundings. Service details are scene dressing.

## 2. Behaviour

1. A concrete apron and dark raised support ground the central vehicle. The deck meets the vehicle at its base, 3 m above grade.
2. Dry gravel, scattered low plants and stones soften the edges of the apron. A service road leads toward corrugated equipment buildings and sparse masts.
3. The main group of structures sits to the camera's right for the intended front three-quarter view. Near structures cast shadows and terrain receives them.
4. The site uses locally generated meshes and textures and produces the same layout on each construction.

## 3. Parameters

| Name                  | Value     | Unit  | Notes                            |
| --------------------- | --------- | ----- | -------------------------------- |
| Platform center       | (0, 3, 0) | m     | Upper surface, Y up              |
| Grade at apron        | 0         | m     | Scene origin                     |
| Terrain radius        | 2,100     | m     | Blends into scene fog            |
| Mesh draw call budget | 70        | calls | Color pass, visible site maximum |

## 4. Interfaces

`createCivilSite(): Group` constructs a site with no asynchronous asset loading. The caller manages ownership and disposes of the site's Three.js resources.

## 5. Rendering and assets

Rough, warm concrete and dry caliche use procedural surface textures. Steel beams, equipment, desert scrub and scattered rock are grouped with instancing. Textures and meshes are generated locally.

- Mission context and photography from [Blue Origin's NS-13 updates](https://www.blueorigin.com/news/new-shepard-mission-ns-13-launch-updates).
- On-pad and liftoff views from [Space.com's flight coverage](https://www.space.com/blue-origin-new-shepard-ns13-launch-success) and [preflight coverage](https://www.space.com/blue-origin-launch-delay-new-shepard-ns13).

## 6. Acceptance criteria

- [x] The central deck upper face is at 3 m and terrain extends at least 2 km in each direction.
- [x] The terrain receives shadows, and platform geometry casts them.
- [x] All surface textures and geometry are generated without a DOM or asset request.
- [x] Dressed terrain and support structures fit the draw call budget.

## Changelog

- 2026-12-15 — created.
