# Architecture

| Field | Value |
|---|---|
| Status | approved (Stage 1 start) |
| Stage | 1 |
| Depends on | [tech-stack](tech-stack.md), [coding-standards](coding-standards.md) |
| Owner files | `src/**` |

## 1. Purpose
How the code is organized so that every part is reusable, testable and replaceable. All agents and contributors follow this.

## 2. Layers (dependency direction →)

```
config ──► core ──► sim ──► game ──► (render, ui, input) ──► main.ts
```

| Folder | Contains | May import | Must NOT import |
|---|---|---|---|
| `src/config/` | Tuning values mirroring specs (plain typed objects) | nothing | anything |
| `src/core/` | Generic engine utilities: fixed-step loop, typed event bus, seeded RNG, math helpers, typed result helpers | `config`, `three` **math only** | sim, render, ui, input, DOM |
| `src/sim/` | **Pure game simulation**: flight model, missile state, heightfield queries, collision. Deterministic, headless. | `core`, `config`, `three` **math only** (`Vector3`, `Quaternion`, `Matrix4`, `MathUtils`, `Euler`) | render, ui, input, DOM, `Object3D`, renderer |
| `src/input/` | Device adapters (keyboard, mouse, touch, gamepad) → one `ControlState` | `core`, `config` | sim, render, ui |
| `src/render/` | Three.js: renderer bootstrap, scene, environment meshes, missile view, camera rigs, effects | `core`, `config`, `sim` (read-only types/queries) | ui, input |
| `src/ui/` | Preact UI: reusable component kit, HUD, screens, settings | `core`, `config`, `ui/*` | sim internals, render |
| `src/game/` | Composition root: ECS world (koota), systems that connect input → sim → render/ui, run state machine | everything above | — |
| `src/main.ts` | Bootstraps `game/` | `game` | — |

**Rule:** `sim/` and `core/` must run in Node (Vitest) with no DOM and no WebGL. This is what makes test-first possible.

## 3. Simulation vs rendering
- Simulation runs at a **fixed 60 Hz** (`core/loop`). Rendering runs every animation frame and **interpolates** between the previous and current sim state (alpha = accumulator / dt).
- Sim state is plain data. Render reads it, never writes it.
- Input is sampled once per sim tick into an immutable `ControlState`.

## 4. Communication
- Direct function calls inside a layer.
- Cross-layer notifications via the typed event bus (`core/events`): e.g. `run:started`, `missile:crashed`, `settings:changed`.
- UI ↔ game state via `@preact/signals` stores in `game/stores` (UI reads signals; game writes them at ≤ 20 Hz for HUD).

## 5. Reuse rules
- **UI**: every button, panel, slider, toggle, modal, stat readout comes from `src/ui/components/`. Screens compose them; no ad-hoc styled elements. Styling via design tokens in `src/ui/theme/tokens.css`.
- **Render**: shared materials/palette in `src/render/materials/`; no inline material creation in feature code.
- **Config**: no magic numbers in logic — read from `src/config/*`. Every config file links to its spec.
- Before creating something new, check `src/**/index.ts` barrels and the spec index.

## 6. Folder template per module
```
src/<layer>/<module>/
  index.ts          # public API (only thing other modules import)
  <module>.ts       # implementation
  <module>.test.ts  # tests (Vitest), written first
  types.ts          # (optional) public types
```
Each module has a spec in `docs/specs/` and the spec lists it under "Owner files".

## 7. Acceptance criteria
- [ ] `npm test`, `npm run typecheck`, `npm run lint` pass.
- [ ] No file in `sim/` or `core/` imports from `render/`, `ui/`, `input/` or touches `window`/`document`.

## Changelog
- 2026-12-09 — created
