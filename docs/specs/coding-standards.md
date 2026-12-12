# Coding Standards & Workflow

| Field | Value |
|---|---|
| Status | approved |
| Stage | 1 |

## 1. Workflow per feature (mandatory)
1. **Spec first** — create/update the spec in `docs/specs/` from `_TEMPLATE.md` (parameters + acceptance criteria).
2. **Test first** — write failing Vitest tests that encode the spec's behaviour and acceptance criteria.
3. **Implement** the minimum to pass.
4. **Refactor** — keep tests green.
5. **Document** — set spec status to `implemented`, fill "Owner files", add changelog line, update `docs/README.md` index.

## 2. TypeScript
- `strict` on. No `any` (use `unknown` + narrowing). No non-null `!` unless justified in a comment.
- Prefer `readonly` data and pure functions in `sim/` and `core/`.
- Named exports only. Each module exposes its API via `index.ts`.
- Units in names when ambiguous: `speedMps`, `turnRateRadPerS`, `massKg`, `angleDeg`.
- Files: `kebab-case.ts`; types/classes `PascalCase`; functions/vars `camelCase`; constants `SCREAMING_SNAKE` only for true constants.

## 3. Tests
- Location: next to the code, `*.test.ts(x)`.
- `sim/`, `core/`, `input/` mapping logic: unit tests in Node environment.
- `ui/` components: `@testing-library/preact` in jsdom (`// @vitest-environment jsdom` at file top).
- `render/`: test pure helpers (geometry generation, LOD selection, math); do not test WebGL output.
- Tests name behaviour: `it('loses speed when turning hard')`.
- Floating-point: use `toBeCloseTo`.

## 4. Clean code
- Functions ≤ ~40 lines; files ≤ ~300 lines — split otherwise.
- No magic numbers: config or named constants.
- No duplicated components/utilities: search `index.ts` barrels first; extend existing component via props.
- Dispose Three.js resources (geometry, material, texture) in `dispose()`.
- No global mutable singletons except the composition root in `game/`.

## 5. Commands
| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm test` | All tests |
| `npm run typecheck` | Types |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm run terrain:erode` | Erode the Blender base height map → shipped terrain + masks ([terrain-erosion](terrain-erosion.md)). Offline scripts live in `scripts/`, run with Node type stripping, import `src/` files by `.ts` path and may only import modules with no runtime `@/` imports |

## Changelog
- 2026-12-09 — created
- 2026-12-12 — `scripts/` folder + `npm run terrain:erode`; tsconfig includes `scripts` with `allowImportingTsExtensions`.
