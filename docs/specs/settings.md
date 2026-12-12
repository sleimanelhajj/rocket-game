# Settings

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [screens](screens.md), [tech-stack](tech-stack.md) |
| Owner files | `src/config/settings-defaults.ts`, `src/game/settings/**`, `src/ui/screens/settings-screen.tsx` |

## 1. Purpose
Player preferences (graphics, controls, units, audio, debug) held in one signal store, persisted locally in
IndexedDB (`idb-keyval`) with a schema version so future versions can migrate old saves.

## 2. Behaviour
1. `Settings` fields and defaults live in `src/config/settings-defaults.ts` (type + `DEFAULT_SETTINGS` + limits).
2. Store: `createSettingsStore(storage, options?)` → `{ settings, update(patch), reset(), load(), flush(), dispose() }`.
   `settings` is a `ReadonlySignal<Settings>` (immutable object; every change replaces it).
3. `update(patch)` sanitizes the merged result, sets the signal, and schedules a save after
   `SETTINGS_SAVE_DEBOUNCE_MS` (debounce — slider drags write once). `flush()` saves immediately if pending.
4. `load()` reads key `SETTINGS_STORAGE_KEY`; result → `migrateSettings(raw)` → `sanitizeSettings` → signal.
   Nothing saved → the store's defaults (`options.defaults`, else `DEFAULT_SETTINGS`); the game passes
   `DEFAULT_SETTINGS` with the device-suggested `graphicsQuality` (desktop High, touch Low —
   [graphics-settings](graphics-settings.md) rule 7). `reset()` returns to the same defaults.
   Storage errors are caught: settings fall back to defaults, the game still runs.
5. Saved format (envelope): `{ version: SETTINGS_SCHEMA_VERSION, data: Settings }`.
6. **Migration**: `MIGRATIONS[n]` upgrades data from version `n` to `n+1`. A raw object without envelope is treated
   as version 0. Data from a *newer* version than known is sanitized as-is (unknown keys dropped).
7. **Sanitize**: unknown keys dropped; wrong types → default; numbers clamped to limits and NaN → default;
   enums outside allowed list → default.
8. Storage is abstracted by `SettingsStorage { get(key): Promise<unknown>; set(key, value): Promise<void> }`;
   `createIdbSettingsStorage()` (idb-keyval) for the game, `createMemorySettingsStorage()` for tests.
9. Consumers (renderer quality, input sensitivity/invert, audio volume, HUD units/FPS) read `settings.value`
   or use `effect()`; they never write except through `update`.

## 3. Parameters
| Name | Default | Unit | Range | Notes |
|---|---|---|---|---|
| `graphicsQuality` | `medium` | — | `low` · `medium` · `high` · `ultra` | preset, see [graphics-settings](graphics-settings.md) |
| `graphicsOverrides` | `{}` | — | partial `GraphicsOptions` | per-option overrides, sanitized against the preset |
| `invertY` | `false` | — | bool | pitch axis inversion |
| `sensitivity` | 1.0 | × | 0.25–3.0, step 0.05 | steering multiplier |
| `units` | `metric` | — | `metric` · `imperial` | HUD units |
| `masterVolume` | 0.8 | fraction | 0–1, step 0.05 | shown as % |
| `showFps` | `false` | — | bool | HUD FPS readout |
| `SETTINGS_SCHEMA_VERSION` | 2 | — | — | bump + add migration on shape change |
| `SETTINGS_STORAGE_KEY` | `missile-launcher:settings` | — | — | IndexedDB key |
| `SETTINGS_SAVE_DEBOUNCE_MS` | 300 | ms | 0–2000 | |

## 4. Interfaces
- `src/game/settings`: `createSettingsStore`, `sanitizeSettings`, `migrateSettings`, `serializeSettings`,
  `MIGRATIONS`, `createIdbSettingsStorage`, `createMemorySettingsStorage`, types `SettingsStore`, `SettingsStorage`.
- UI side: `SettingsScreen` receives `settings: ReadonlySignal<Settings>`, `onChange(patch)`, `onReset`, `onBack`
  (type `SettingsView` in `src/ui/app-shell/types.ts`; `SettingsStore` satisfies it).

## 5. Rendering / Assets
See [screens](screens.md) — SettingsScreen.

## 6. Out of scope (this stage)
Key rebinding, per-channel audio volumes, language, cloud sync, auto-detecting quality from measured FPS.

## 7. Acceptance criteria
- [x] `load()` on empty storage yields `DEFAULT_SETTINGS` (or the given first-run defaults; a saved choice wins).
- [x] `update()` then `flush()` persists a versioned envelope; a new store `load()`s the same values.
- [x] Unversioned (v0) and corrupt data migrate/sanitize to valid settings.
- [x] Out-of-range numbers are clamped; invalid enums fall back to defaults.
- [x] Storage failure on load/save does not throw.
- [x] Changing a control on SettingsScreen calls `onChange` with the right patch.

## Changelog
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-11 — schema v2: `ultra` tier + `graphicsOverrides` (migration v1→v2); see [graphics-settings](graphics-settings.md)
- 2026-12-12 — `options.defaults` (first-run / reset values): the game starts on the device-suggested graphics preset
