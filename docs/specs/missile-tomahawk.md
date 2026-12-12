# Missile — Tomahawk (first real missile)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [flight-model](flight-model.md), [missile-baseline](missile-baseline.md) (parameter meanings), [missile-view](missile-view.md), [rocket-effects](rocket-effects.md), [asset-pipeline](asset-pipeline.md) |
| Owner files | `src/config/missiles.ts` (`TOMAHAWK`), `src/sim/flight/handling.ts` (`massKg` booster term), `src/sim/missile/step.ts`, `src/game/session/propulsion.ts`, `src/game/session/flight-session.ts` (`boosterSeparated`), `src/render/missile/spent-booster.ts`, `assets-src/blender/build_tomahawk.py`, `public/assets/models/tomahawk.glb` |

## 1. Purpose
The game models **real missiles at real scale**. The first one is a Tomahawk-class subsonic land-attack cruise
missile. Every public figure (size, mass, thrust, speed) is taken from open sources; values that are not public
(turn rate, G limit, response) are **game-chosen** and marked as such. This spec is the template for every later
real missile: *research → public figures table → game-chosen table → Blender model at true scale → preset + tests.*

## 2. Behaviour
1. **On the launcher** the missile carries its solid rocket booster (mass counts, booster mesh visible).
2. **Boost** (`boostDurationS` = 12 s): booster thrust 26.7 kN. Visuals: full rocket flame at `socket_booster`,
   thick smoke trail, engine light.
3. **Booster separation** at the end of boost: the sim drops `boosterMassKg`; the session emits
   `{ type: 'boosterSeparated' }`; the view hides the `booster` mesh and a copy tumbles away under gravity
   (keeps 85 % of the missile velocity, pushed 3 m/s backwards, spins 1.6 rad/s, removed after 8 s); a small
   smoke puff (`EFFECTS_CONFIG.separation`) marks the point.
4. **Cruise**: the turbofan (≈3.1 kN, throttle-controlled) takes over. Visuals: small faint exhaust at
   `socket_exhaust` (flame length × 0.22, radius × 0.6, brightness × 0.3, no shock diamonds, no engine light,
   no nozzle fire); the trail fades to a faint haze (alpha × 0.1, size × 0.5) — real turbofan exhaust is nearly invisible.
5. Phase → visuals mapping is one pure function, `toPropulsionVisual(phase, fuelKg)` →
   `{ propulsion: 'booster' | 'cruise' | 'off', boosterAttached }`.
6. Launch from the ground launcher at **45°** (ground-launched cruise missiles fire at about this angle). At 30°
   the heavy missile is still slow (≈45 m/s at 2 s) and hits the hills in front of the pad.

## 3. Parameters

### 3.1 Public figures (sources in §8)
| Name | Real value | Game value | Notes |
|---|---|---|---|
| Length without / with booster | 5.56 m / 6.25 m | `lengthM` 5.56; booster 0.69 m in the model | |
| Body diameter | 0.52 m | `diameterM` 0.52, `collisionRadiusM` 0.26 | |
| Wingspan (deployed) | 2.67 m | `wingspanM` 2.67 | straight, mid-body, low-mounted |
| Mass without booster | ≈1 300 kg | `dryMassKg` 940 + `fuelMaxKg` 360 | fuel split is an estimate |
| Booster mass | ≈270–300 kg (≈1 600 kg total at launch) | `boosterMassKg` 270 | dropped at burnout |
| Booster | Mk 135-class solid, ≈26.7 kN (6 000 lbf), ≈12 s | `boostThrustN` 26 700, `boostDurationS` 12 | |
| Cruise engine | Williams F107 turbofan, ≈2.7–3.2 kN | `maxThrustN` 3 100 | |
| Cruise speed | ≈880 km/h (≈245 m/s, Mach ≈0.74) | `dragAreaM2` 0.0843 → top speed ≈878 km/h at sea level | `v = √(2T / ρ·CdA)` |
| Endurance | > 1 h (range 1 600+ km) | `burnRateKgPerS` 0.065 → ≈92 min at full throttle | far longer than any island run |

### 3.2 Game-chosen (not public)
| Name | Value | Unit | Why |
|---|---|---|---|
| `maxLateralAccelMps2` | 98.1 (10 g) | m/s² | a real ≈5 g turn at 245 m/s has a ≈1.2 km radius — unplayable on the 2 km island |
| `peakTurnRateRadPerS` | 0.7 | rad/s | min turn radius at cruise ≈350 m (Mk1 Dart is much tighter) |
| `cornerSpeedMps` / `stallSpeedMps` | 200 / 75 | m/s | |
| `rateResponseS` | 0.25 | s | heavier, slower to respond than Mk1 |
| `peakRollRateRadPerS` | 1.8 | rad/s | |
| `throttleSlewPerS` | 0.35 | 1/s | turbofan spools slowly |
| `launchSpeedMps` | 20 | m/s | rail exit |
| `refMassKg` | 1 300 | kg | mass factor = 1 at cruise mass |
| others | see `TOMAHAWK` | | `aoaDragFactor` 4, `gripPerS` 2.5, `inducedDragPerS` 0.25, `minAuthority` 0.12, … |

### 3.3 Model (`build_tomahawk.py`, true scale, smooth-shaded PBR, ≈2 450 tris)
| Part (node) | Notes |
|---|---|
| `nose` | blunt tangent ogive, 0.78 m, dark tip |
| `body` | 0.52 m cylinder, panel seams, yellow warhead band |
| `tailcone` | tapers to the engine exit |
| `nozzle` | turbofan exhaust |
| `wings` | 2.67 m span, airfoil section, low on the body |
| `fins` | 4 swept tail fins in an X |
| `intake` | ventral flush scoop for the turbofan |
| `booster` | 0.69 m solid booster with nozzle (hidden after separation) |
| `socket_exhaust` / `socket_booster` | flame anchors for cruise / boost |

Launcher 01 was re-tuned for it: rail at 45°, missile centre 3.6 m above ground, rail 5.4 m long,
rail top 0.28 m below the missile axis (`LAUNCHER_CONFIG` + `build_launcher_01.py`).

## 4. Interfaces
- `TOMAHAWK: MissileParams` (new fields on every preset: `lengthM`, `diameterM`, `wingspanM`, `boosterMassKg`).
- `massKg(params, fuelKg, boosterAttached = false)`.
- `SessionEvent` adds `{ type: 'boosterSeparated' }`.
- `MissileVisualState` adds optional `propulsion`, `boosterAttached`; `MissileView` adds `debris` (add to scene) and `reset()`.
- `ExhaustFlame.update(throttle, engineOn, timeS, mode: 'rocket' | 'turbofan')`.
- `RocketEffects.update` state adds `propulsion`; `RocketEffects.boosterSeparated(at)`.

## 5. Rendering / Assets
`public/assets/models/tomahawk.glb`, built by `assets-src/blender/build_tomahawk.py` into its own Blender scene
("Tomahawk"); `export_glb.py` rebuilds Tomahawk + launcher. Exports use `use_active_scene` so other scenes never leak in.

## 6. Out of scope (this step)
Wings stowed on the launcher and unfolding after launch; terrain-following autopilot; GPS/TERCOM guidance; a map
big enough for real ranges (see §9).

## 7. Acceptance criteria
- [x] Preset matches the public airframe figures (tests: `tomahawk.test.ts`)
- [x] Sea-level top speed on turbofan thrust is 860–900 km/h (tests)
- [x] Boost lasts 12 s, then phase `flight` at 150–280 m/s with the booster mass gone (tests)
- [x] Endurance > 60 min (tests)
- [x] Turn radius at cruise > 300 m and ≥ 1.5 × the Mk1 Dart's (tests)
- [x] `boosterSeparated` emitted exactly once (tests: `flight-session.test.ts`)
- [x] Boost flame at `socket_booster`; after separation booster hidden, a copy falls, flame moves to `socket_exhaust` and shrinks (tests: `vehicle-models.test.ts`)
- [x] Cruise trail has no nozzle fire and is fainter; separation adds a puff (tests: `rocket-effects.test.ts`)
- [x] In the browser: launches at 45°, clears the hills, BOOST → CRUISE, booster tumbles away, no console errors

## 8. Sources
- [Tomahawk (missile) — Wikipedia](https://en.wikipedia.org/wiki/Tomahawk_(missile))
- [Tomahawk — CSIS Missile Threat](https://missilethreat.csis.org/missile/tomahawk/)
- [BGM-109 Tomahawk — designation-systems.net](https://www.designation-systems.net/dusrm/m-109.html)
- [Tomahawk — NAVAIR](https://www.navair.navy.mil/product/Tomahawk)

## 9. Open questions
- The island (2 km) is small for a missile that reaches ≈600 km/h during boost: it can leave the area before
  burnout. A larger map (≥ 10 km) is recommended before targets/air defences are added.

## Changelog
- 2026-12-11 — created and implemented: Tomahawk preset, booster mass + separation, boost/cruise visuals, true-scale Blender model, launcher at 45°
