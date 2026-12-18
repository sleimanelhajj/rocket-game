# Settings

> **2026-12-18 · Implemented** · [Campaign controls](controls.md#campaign-controls) supersede earlier binding behaviour. Keep legacy saved fields for compatibility. Desktop settings expose mouse, pitch and yaw sensitivity, invert Y and Hold or Steps thrust. Only touch devices offer tilt steering.
>
> Owner files include `src/config/settings-defaults.ts` and `src/ui/screens/controls-settings.tsx`.
>
> 2026-12-18 · Implemented and tested schema v5. Desktop Controls persist a Mouse wheel roll toggle, default off for existing and new players.

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [ui-kit](ui-kit.md), [screens](screens.md), [tech-stack](tech-stack.md) |
| Owner files | `src/config/graphics.ts`, `src/config/graphics.test.ts`, `src/config/bindings.ts`, `src/config/bindings.test.ts`, `src/config/settings-defaults.ts`, `src/game/settings/**`, `src/ui/screens/settings-screen.tsx` |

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
| `graphicsOverrides` | `{}` | — | partial `GraphicsOptions` | includes the optional `adaptiveResolution` boolean, sanitized against the preset |
| `invertY` | `false` | — | bool | pitch axis inversion |
| `pitchSensitivity`, `yawSensitivity`, `rollSensitivity` | 1.0 | × | 0.25–3.0, step 0.05 | steering multiplier |
| `units` | `metric` | — | `metric` · `imperial` | HUD units |
| `masterVolume` | 0.8 | fraction | 0–1, step 0.05 | shown as % |
| `showFps` | `false` | — | bool | HUD FPS readout |
| `effectsVolume`, `ambienceVolume` | 1, 0.65 | fraction | 0–1, step 0.05 | separate effects and outdoor sound levels |
| `reducedMotion` | `false` | — | bool | suppress extra camera motion, also respect OS preference |
| `steering` | `mouse` | — | mouse · wasd | Desktop steering, ignore legacy mouseEnabled |
| `SETTINGS_SCHEMA_VERSION` | 6 | — | — | bump + add migration on shape change |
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
Language, cloud sync, auto-detecting quality from measured FPS.

## 7. Acceptance criteria
- [x] `load()` on empty storage yields `DEFAULT_SETTINGS` (or the given first-run defaults; a saved choice wins).
- [x] `update()` then `flush()` persists a versioned envelope; a new store `load()`s the same values.
- [x] Unversioned (v0) and corrupt data migrate/sanitize to valid settings.
- [x] Out-of-range numbers are clamped; invalid enums fall back to defaults.
- [x] Storage failure on load/save does not throw.
- [x] Changing a control on SettingsScreen calls `onChange` with the right patch.

## 8. Schema v3 (implemented)
Replace sensitivity with pitchSensitivity, yawSensitivity, rollSensitivity (each inherits old value or 1).
Keep invertY. Add mouseEnabled (true for new settings) and gyroEnabled (false), mouseSensitivity (0.004, range 0.001–0.02 step
0.001), throttleMode ('hold' default or 'steps'), keyboard and gamepad maps from controls §9.
Migrate v2 without dropping graphics overrides, units, volume or FPS. Accept only supported physical
KeyboardEvent.code values (letters, digits, arrows, punctuation, numpad, F1–F12, Shift, editing/navigation,
Space, Enter). Exclude Ctrl, Alt, Meta and Escape. Buttons are integers 0–16. Repair duplicates deterministically,
keeping valid assignments first then unclaimed defaults. Every action remains bound. Reject unknown keys.
Scan in controls §9 order. Preserve the first owner of a valid primary, then restore each available
own default, then distribute remaining unused defaults in action order. Alias keys never override primaries.
Numpad codes include digits, arithmetic operators, decimal and Enter. Navigation/editing includes arrows,
Home, End, PageUp, PageDown, Insert, Delete, Backspace and Tab. Physical letter and digit codes are case-sensitive.
- [x] Check v2 migration, v3 roundtrip and duplicate/invalid binding repair.
- [x] Validate default and custom aliases, code and button ranges, and immutable conflict swaps.

## 9. Schema v4
Preserve all v3 preferences. Fill absent channel volumes and reduced motion from the defaults.
Keep the flight View menu's separate environmental audio preference independent of these gains.

- [x] Round trip v4 settings, preserve v3 mute and bindings, reject invalid values.
- [x] Expose labeled effects and ambience sliders and a reduced motion switch.

## Changelog
- 2026-12-15 — Implemented and tested v4 migration and the three independent sliders and reduced motion switch.
- 2026-12-15 — Specified schema v4 audio channels and reduced motion.
- 2026-12-13 — The saved Adaptive resolution switch uses v3 graphics overrides. Existing saves inherit the preset default.
- 2026-12-12 — specified v3 controls migration and sanitization.
- 2026-12-09 — created and implemented (Stage 1)
- 2026-12-11 — schema v2: `ultra` tier + `graphicsOverrides` (migration v1→v2); see [graphics-settings](graphics-settings.md)
- 2026-12-12 — `options.defaults` (first-run / reset values): the game starts on the device-suggested graphics preset
- 2026-12-12 — implemented schema v3, including independent axes, device preferences, throttle mode and repaired maps.

- 2026-12-18 — Implemented desktop steering selection. Tested steering persistence and fallback to Mouse for old or invalid settings in schema v6. Owners include src/game/settings/settings-schema.ts and its tests.
