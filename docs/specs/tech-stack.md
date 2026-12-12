# Tech Stack

| Field | Value |
|---|---|
| Status | approved |
| Stage | 0 |
| Depends on | [rendering research](../research/rendering-and-stack.md), [physics research](../research/physics-and-flight.md), [3D models research](../research/3d-models-and-mcp.md) |

## 1. Purpose
The single list of technologies, packages and versions the game is built with, and what we build ourselves.
Adding/removing a dependency requires updating this file first.

## 2. Decisions

| Area | Choice | Version (2026-12-09) | Why |
|---|---|---|---|
| Language | TypeScript (strict) | **6.0.3 (pinned)** — TS 7 rejected `baseUrl` and is unsupported by typescript-eslint (<6.1) | Type safety, AI-friendly |
| Build / dev server | Vite | 8.4.2 | Fast, standard |
| 3D engine | Three.js, `WebGPURenderer` (`three/webgpu`) + TSL shaders, auto WebGL2 fallback | three 0.187.0 (r187) | Largest ecosystem, small, one codebase for WebGPU + WebGL2 |
| Game architecture | ECS with `koota` + custom fixed-timestep loop (60 Hz sim, interpolated render) | koota 0.6.6 | Clean separation sim ↔ render, scales to many entities |
| Flight model | **Custom** arcade model | — | Gameplay feel needs full control; see `flight-model.md` |
| Gameplay collision | **Custom** swept tests: terrain heightmap, analytic water plane, simple hitboxes | — | Cheap, deterministic, no WASM |
| Rigid-body physics | Rapier (`@dimforge/rapier3d-compat`), **lazy-loaded, cosmetic debris only**, not before Stage 2+ | 0.21.x | Maintained, deterministic build available |
| Menus / UI | Preact + `@preact/signals` DOM overlay | 11.3 | Small, reactive |
| In-flight HUD | Plain DOM, updated 10–20×/s | — | Cheapest |
| Input | Unified control state: keyboard, mouse, gamepad, touch stick (`nipplejs` or custom), optional gyro | nipplejs 1.0.4 | One input model for all devices |
| Audio | **Custom** thin Web Audio wrapper | — | Howler appears unmaintained |
| Save data | `idb-keyval` with versioned migrations | 6.3 | Simple IndexedDB |
| Sky | `SkyMesh` (three) → later `@takram/three-atmosphere` | — | Built-in first |
| Water | **Custom** TSL ocean starting from `WaterMesh` | — | No maintained WebGPU ocean package |
| Terrain | **Custom** chunked heightmap (same data used for render + collision) | — | Must match collision exactly |
| Post-processing | three built-in `RenderPipeline` | — | Works with WebGPU |
| Particles | **Custom** smoke trail + explosions; evaluate `three.quarks` 0.18 for secondary FX | — | Signature effects must be ours |
| Assets | glTF/GLB, optimized with `@gltf-transform/cli` (meshopt, KTX2 only for real textures) | 4.5.1 | Web standard |
| Unit tests | Vitest (sim/flight logic is pure TS → testable headless) | 5.1.2 | Fast |
| Node types (dev only) | `@types/node` | 22 | Lets tests read shipped asset files with `node:fs` (e.g. `src/game/island-01.asset.test.ts`); never used by game code |
| E2E tests | Playwright incl. mobile emulation | 1.65.2 | Desktop + mobile checks |
| PWA | `vite-plugin-pwa` (only real fullscreen path on iPhone) | 2.0 | Stage 6 |

**Rejected:** React Three Fiber (v10 WebGPU still beta; per-frame sim shouldn't go through React).
**Runner-up:** Babylon.js 9 — more built-in (particles, Havok), bigger bundle. Revisit only if Three.js blocks us.

## 3. Package vs custom (summary)
| Use a package | Build custom |
|---|---|
| Rendering (three), ECS (koota), UI (preact), saves (idb-keyval), touch stick, asset optimization (gltf-transform), tests, debris physics (Rapier, later) | Flight model, collision, terrain, ocean shader, missile trail & explosions, audio wrapper, game loop, air-defense AI, procedural missile models |

## 4. Performance budget (mobile "low")
| Item | Budget |
|---|---|
| Frame rate | ≥ 30 fps mid-range phone (low), ≥ 60 fps desktop |
| Draw calls | ≤ 100–150 |
| Triangles on screen | ≤ 100–150k |
| Pixel ratio | capped at 1.5 |
| Initial download | ≈ 5 MB |

## 5. Risks
- ~23% of Android devices lack WebGPU → WebGL2 path is a first-class test target.
- WebGPU first-frame stutter → precompile shaders during loading, use instancing.
- iPhone: no Fullscreen API / orientation lock → PWA.
- TypeScript 7 is new → pin older version if tooling breaks.
- Versions/sizes are from npm metadata and need benchmarking (Rapier/Jolt WASM size).

## 6. Acceptance criteria
- [ ] User approves this stack.
- [ ] Project scaffold builds and runs with these exact versions pinned in `package.json`.
- [ ] Game runs on both WebGPU and forced-WebGL2 paths.

## Changelog
- 2026-12-09 — created from Stage 0 research
- 2026-12-09 — approved by user; TypeScript pinned to 6.0.3 (TS 7 broke tsconfig `baseUrl` and ESLint); `@` alias = `/src` in Vite, `./src/*` in tsconfig paths
- 2026-12-11 — added `@types/node@22` (dev) for asset tests; rendering effects use three's `RenderPipeline` + `BloomNode` (no new package)
