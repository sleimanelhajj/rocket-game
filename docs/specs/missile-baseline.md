# Missile (baseline) — "Mk1 Dart"

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [flight-model](flight-model.md), [asset-pipeline](asset-pipeline.md), research: [physics-and-flight](../research/physics-and-flight.md) §3.8–3.9 |
| Owner files | `src/config/missiles.ts` (`MissileParams`, `MK1_DART`); behaviour in `src/sim/missile/**` |

## 1. Purpose
The first (and in Stage 1 the only) player missile. It defines the baseline numbers every later missile
model and upgrade is measured against. A missile **model** is only a parameter preset (`MissileParams`);
all behaviour comes from the [flight model](flight-model.md).

## 2. Behaviour
1. Starts `onLauncher`, resting on the launcher rail at the launch pose (pose supplied by the launcher/game layer;
   the rail should be pitched up, e.g. 20–45°, so the missile clears the ground).
2. On launch it leaves the rail **along the rail's forward axis (+Z)** at `launchSpeedMps`, then the solid
   booster fires for `boostDurationS` at `boostThrustN` (independent of throttle, no main fuel used).
3. Then the main engine (throttle-controlled, fuel-limited) takes over (`flight`).
4. Fuel out → `falling` (glider). Ground/water/bounds contact → `crashed`.
5. Speeds are **game-compressed**: top speed ≈ 221 m/s at sea level, ≈ 80 s of full-throttle fuel.

## 3. Parameters (Mk1 Dart, `MK1_DART` in `src/config/missiles.ts`)
| Name | Value | Unit | Range | Notes |
|---|---|---|---|---|
| `dryMassKg` | 220 | kg | 150–400 | `m_dry` |
| `fuelMaxKg` | 80 | kg | 40–200 | starts full |
| `refMassKg` | 260 | kg | — | `m_ref` for mass factor |
| `massTurnExponent` | 0.5 | — | 0–1 | `k_mass`; full tank turns ~7 % worse |
| `maxThrustN` | 12 000 | N | 6k–30k | `T_max`; ≈ 4 g when full |
| `burnRateKgPerS` | 1.0 | kg/s | 0.3–3 | at throttle 1 |
| `burnExponent` | 1.0 | — | 1–2 | `γ`; 1 = proportional to throttle |
| `throttleSlewPerS` | 1.5 | 1/s | 0.5–5 | engine spool |
| `dragAreaM2` | 0.40 | m² | 0.2–0.8 | `CdA_air`; top speed √(T/(½ρ0·CdA)) ≈ 221 m/s |
| `aoaDragFactor` | 3.0 | — | 0–6 | `k_aoa` |
| `gripPerS` | 4.0 | 1/s | 1–10 | `k_grip`, scaled by authority |
| `inducedDragPerS` | 0.30 | 1/s | 0–1 | `k_ind`; speed bleed in turns |
| `peakTurnRateRadPerS` | 1.5708 (90 °/s) | rad/s | 0.5–3 | `ω_peak` at corner speed |
| `cornerSpeedMps` | 140 | m/s | 80–250 | best turn speed |
| `stallSpeedMps` | 55 | m/s | 20–100 | |
| `highSpeedFalloffExp` | 0.6 | — | 0–2 | `k_hi` |
| `minAuthority` | 0.15 | — | 0–0.5 | authority floor (stall / on launch) |
| `maxLateralAccelMps2` | 196.2 (20 g) | m/s² | 50–400 | G-limit; caps turn to ≈ 51 °/s at 220 m/s |
| `rateResponseS` | 0.12 | s | 0.03–0.5 | `t_resp` |
| `peakRollRateRadPerS` | 3.0 (≈172 °/s) | rad/s | 1–6 | roll input (optional) |
| `weathervaneRatePerS` | 1.5 | 1/s | 0–5 | `k_wv`, below stall only |
| `bankPerYawRate` | 0.5 | s | 0–1.5 | `k_bank`; bank rad per rad/s yaw (cosmetic) |
| `bankResponseS` | 0.25 | s | 0.05–1 | `t_bank` (cosmetic) |
| `launchSpeedMps` | 30 | m/s | 10–80 | rail exit speed |
| `boostDurationS` | 1.5 | s | 0.5–4 | solid booster burn |
| `boostThrustN` | 18 000 | N | 8k–40k | booster thrust (≈ 6 g) |
| `initialThrottle` | 1.0 | — | 0–1 | throttle at creation |
| `collisionRadiusM` | 0.3 | m | 0.1–1 | body radius for surface contact |

## 4. Interfaces
- `MissileParams` (typed, readonly) and `MK1_DART` exported from `src/config/missiles.ts`.
- Consumed by `src/sim/missile` (`createMissileState`, `stepMissile`) and the debug tuning panel (which may
  pass a modified copy of `MK1_DART`).

### 4.1 Upgrade → parameter mapping (later stages)
| Upgrade | Parameters | Trade-off |
|---|---|---|
| Engine / Thrust | `maxThrustN` ↑, `burnRateKgPerS` ↑ | range shrinks |
| Fuel tank | `fuelMaxKg` ↑ | heavier → turn cap ↓ via `massTurnExponent` |
| Control fins | `peakTurnRateRadPerS` ↑, `maxLateralAccelMps2` ↑, `rateResponseS` ↓ | `dragAreaM2` slightly ↑ |
| Airframe | `dragAreaM2` ↓, `highSpeedFalloffExp` ↓ | `stallSpeedMps` ↑ |
| Booster | `boostThrustN` ↑, `boostDurationS` ↑ | `dryMassKg` ↑ |
| Warhead / Armor / Dive kit / Stealth | future params (`dmg_max`, `hp`, water set, `rcs`) | `dryMassKg` ↑ |

## 5. Rendering / Assets
- Blender model "Mk1 Dart", nose along +Z after export (see asset-pipeline). ~3.5 m long, ~0.3 m body radius.
- Exhaust flame/trail scaled by `throttle` (booster: larger flame during `boost`). No flame in `falling`/`onLauncher`.

## 6. Out of scope (this stage)
Warhead, HP, signature, underwater parameters, boost/afterburner input, multiple models.

## 7. Acceptance criteria
- [x] `MK1_DART` values equal this table; every field documented here and nowhere else hard-coded.
- [x] Terminal speed at sea level with full throttle is 221 ± 2 m/s.
- [x] Full-throttle fuel endurance is 80 ± 1 s.
- [x] Launch exits along the rail's forward axis at `launchSpeedMps`.

## 8. Open questions
- Should the player hold launch or is a single tap enough? (Stage 1: single tick `launch = true`.)

## Changelog
- 2026-12-09 — created (Stage 1) from research §3.8
- 2026-12-09 — implemented (`MK1_DART`); terminal speed, endurance and launch covered by tests in `src/sim/**`
- 2026-12-11 — the game now flies the real-scale [Tomahawk](missile-tomahawk.md); Mk1 Dart stays as the arcade reference preset. New fields on every preset: `lengthM`, `diameterM`, `wingspanM`, `boosterMassKg` (Mk1: 3.2 / 0.34 / 1.0 / 0)
