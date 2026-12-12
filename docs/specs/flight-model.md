# Flight Model (missile physics)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [missile-baseline](missile-baseline.md), environment-sandbox (WorldQuery), controls (ControlState), research: [physics-and-flight](../research/physics-and-flight.md) §3 |
| Owner files | `src/sim/flight/**` (handling curves, atmosphere), `src/sim/missile/**` (state, step, collision, readout), `src/config/flight.ts`, `src/config/missiles.ts` |

## 1. Purpose
A small, deterministic **arcade flight model** for a player-piloted missile: a point mass with an orientation
driven by commanded body rates (no rigid-body engine). It must feel fast and readable, reward energy
management (hard turns bleed speed, speed is turn authority), and map 1:1 onto upgrade parameters.
It is pure simulation (`src/sim`), runs headless in Node, and never touches rendering.

## 2. Behaviour

### 2.1 Frames and conventions
1. World: right-handed, **+Y up**, 1 unit = 1 m. Body forward `f̂ = q·(0,0,1)` (**+Z**), body up `q·(0,1,0)`, body right `q·(−1,0,0)`.
2. Body rates (rad/s): `pitchRate > 0` = nose up, `yawRate > 0` = nose right, `rollRate > 0` = right wing down.
   As a local angular-velocity vector this is `ω_local = (−pitchRate, −yawRate, +rollRate)`.
3. Fixed step `dt = 1/60 s` (driven by `core/loop`); every equation below is evaluated once per tick, in order.

### 2.2 State (per missile)
| Var | Type | Meaning |
|---|---|---|
| `phase` | `onLauncher` \| `boost` \| `flight` \| `falling` \| `crashed` | see §2.6 |
| `position` `p` | Vector3 (m) | world position |
| `velocity` `v` | Vector3 (m/s) | world velocity |
| `orientation` `q` | Quaternion | flight-frame orientation (no cosmetic bank) |
| `bodyRates` `ω` | {pitch,yaw,roll} rad/s | actual (lagged) body rates |
| `throttle` `τ` | 0..1 | engine setting, slewed toward the input |
| `fuelKg` | kg | remaining main-engine fuel |
| `bankRad` | rad | cosmetic bank-to-turn angle (render only) |
| `boostTimeLeftS` | s | remaining launch booster time |
| `gLoad` | g | normal proper acceleration / g (1.0 in level flight) |
| `prevPosition`, `prevOrientation` | — | previous tick, for render interpolation and swept collision |
| `crash` | CrashInfo \| null | set on the tick the missile crashes |
| `timeS`, `tick` | s, int | time since state creation |

Derived: `m = dryMassKg + fuelKg`, `speed = |v|`, `v̂ = v/speed`, angle of attack `α = angle(f̂, v̂)`,
sideslip `v⊥ = v − (v·f̂)f̂`.

### 2.3 Handling curves
```
authority(v)  = max(minAuthority, smoothstep(v_stall, v_corner, v) · min(1, v_corner / v)^k_hi)
massFactor(m) = (m_ref / m)^k_mass
turnCap(v,m)  = min(ω_peak · authority(v) · massFactor(m),  a_lat_max / max(v, 1))   // G-limit
rollCap(v)    = rollRatePeak · authority(v)
```
`smoothstep(a,b,x) = t²(3−2t)`, `t = clamp((x−a)/(b−a), 0, 1)`.

### 2.4 Per-tick update (phases `boost`, `flight`, `falling`)
1. **Throttle:** `τ ← moveTowards(τ, clamp(input.throttle,0,1), throttleSlew·dt)`.
2. **Rates:** `ω_cmd.pitch = clamp(input.pitch,−1,1)·turnCap`, `ω_cmd.yaw = clamp(input.yaw,−1,1)·turnCap`,
   `ω_cmd.roll = clamp(input.roll,−1,1)·rollCap`. First-order lag: `ω ← ω + (ω_cmd − ω)·(1 − exp(−dt/t_resp))`.
   Then each of pitch/yaw is re-clamped to `±turnCap` (so the G-limit holds even when speed rises suddenly).
3. **Orientation:** `q ← normalize(q ⊗ axisAngle(ω_local·dt))` (body-frame integration).
4. **Weathervane (stall):** if `speed < v_stall`, rotate `f̂` toward `v̂` in world space by
   `min(α, k_wv·(1 − speed/v_stall)·α·dt)`. Nose drops toward the flight path, gravity takes over.
5. **Thrust:** `boost` phase: `T = boostThrust` (solid booster, ignores throttle, burns no main fuel).
   Otherwise `T = τ · T_max` if `fuelKg > 0`, else `0`.
6. **Density:** `ρ = ρ0 · exp(−max(0, p.y − seaLevel) / H_atm)`.
7. **Forces → acceleration** (`m` from current fuel):
   ```
   a_thrust = (T / m) · f̂
   a_drag   = −½ ρ · CdA · (1 + k_aoa · sin²α) · speed · v / m
   a_ind    = −k_ind · |v⊥| · v̂                  // speed bleed when nose ≠ velocity
   a_grav   = (0, −g, 0)
   v ← v + (a_thrust + a_drag + a_ind + a_grav)·dt   // semi-implicit Euler, velocity first
   ```
8. **Grip:** rotate `v` toward `f̂` (magnitude preserved) by angle `α · (1 − exp(−k_grip · authority(speed) · dt))`.
   This is the arcade "lift": the velocity follows the nose. The energy cost of turning comes from `a_ind` and the AoA drag term.
9. **Position:** `p ← p + v·dt`.
10. **Fuel:** if not boosting, `fuelKg ← max(0, fuelKg − burnRate · τ^γ · dt)`. When it reaches 0 in `flight`, phase → `falling`.
11. **Bank (cosmetic):** `bankRad ← bankRad + (k_bank · yawRate − bankRad)·(1 − exp(−dt/t_bank))`.
12. **G-load:** `a = (v_new − v_old)/dt`; `gLoad = |(a − a_grav) ⊥ v̂_new| / g` (1.0 in straight level flight).
13. **Collision** (§2.5).

### 2.5 Collision and crash
1. Surface height `S(x,z) = max(groundHeightAt(x,z), seaLevel)`.
2. Swept test along the segment `prevPosition → position`: sample every `≤ collisionStepM` meters; at the first
   sample with `y − collisionRadiusM ≤ S(x,z)`, bisect `collisionBisectIterations` times to find the contact point.
3. At contact: `cause = 'ground'` if `groundHeightAt ≥ seaLevel` at the contact, else `'water'`.
4. If no surface contact and `|x| > halfExtent` or `|z| > halfExtent`: `cause = 'outOfBounds'` at the current position.
5. On crash: `phase ← crashed`, `position ← contact point`, `velocity ← 0`, `crash = { position, velocity (at impact), speedMps, cause, timeS }`.
   A crashed state is frozen: further steps change nothing.
6. **Water entry = crash in Stage 1.** The water branch is isolated in one function (`classifyImpact`) so that the
   dive-capable underwater medium (research §3.4) can later replace it.

### 2.6 Phases
| Phase | Entered when | Behaviour |
|---|---|---|
| `onLauncher` | `createMissileState` | Stationary at the launch pose. No fuel burn, no collision. Throttle tracks input. `gLoad = 1`. |
| `boost` | `controls.launch` is true while `onLauncher` | On entry: `v = f̂_rail · launchSpeedMps`, `boostTimeLeftS = boostDurationS`. Booster thrust, steering allowed (authority-limited). |
| `flight` | boost time elapsed | Main engine, normal handling. |
| `falling` | `fuelKg` reaches 0 | No thrust; glides/falls. Steering still works (authority-limited, weathervane at low speed). |
| `crashed` | collision (§2.5) | Frozen; `crash` info set. Terminal. |

### 2.7 Determinism
`stepMissile` uses no `Date.now`, no `Math.random`, no shared mutable state that affects results.
Same params + same initial state + same control sequence ⇒ bit-identical state (same JS engine).

## 3. Parameters
Global constants live in `src/config/flight.ts`; per-missile values in `src/config/missiles.ts`
(see [missile-baseline](missile-baseline.md) §3 for Mk1 Dart values).

| Name | Value | Unit | Range | Notes |
|---|---|---|---|---|
| `GRAVITY_MPS2` | 9.81 | m/s² | — | `g` |
| `AIR_DENSITY_SEA_LEVEL_KG_M3` | 1.225 | kg/m³ | — | `ρ0` |
| `AIR_DENSITY_SCALE_HEIGHT_M` | 4000 | m | 2000–∞ | `H_atm`; altitude above sea level |
| `MIN_DIRECTIONAL_SPEED_MPS` | 0.01 | m/s | — | below this, `v̂`/AoA are undefined → grip, AoA drag, weathervane skipped |
| `COLLISION_STEP_M` | 2 | m | 0.5–5 | swept-test sample spacing |
| `COLLISION_BISECT_ITERATIONS` | 6 | — | 4–10 | contact refinement |

## 4. Interfaces
Module `src/sim/missile` (barrel `index.ts`), helpers in `src/sim/flight`.

```ts
createMissileState(params: MissileParams, launchPose: Pose): MissileState          // phase 'onLauncher'
createFlyingMissileState(params, pose: Pose, speedMps: number): MissileState       // air start (debug/tests), phase 'flight'
stepMissile(state, controls: ControlState, params, world: WorldQuery, dt): MissileState
  // MUTATES and returns `state` (no per-tick allocation). Crashed states are returned unchanged.
toKinematicSnapshot(state, out?): KinematicSnapshot   // orientation includes cosmetic bank
getMissileHud(state, params, world): MissileHud       // { phase, speedMps, altitudeM (above S(x,z)), fuelFraction, throttle, gLoad }
// flight helpers: authority, turnRateCapRadPerS, rollRateCapRadPerS, airDensity, terminalSpeedMps, massKg
```
- Reads: `ControlState` (pitch/yaw/roll/throttle/launch; `boost` ignored in Stage 1), `WorldQuery`.
- Emits: nothing directly. The game layer detects `phase` transitions and publishes `missile:launched` /
  `missile:crashed` (payload = `state.crash`) on the event bus.
- Render interpolates `prevPosition/prevOrientation → position/orientation` (orientation with bank applied via snapshot).

## 5. Rendering / Assets
None in this module. Render reads `toKinematicSnapshot` (and may use `phase`/`throttle` for exhaust effects).

## 6. Out of scope (this stage)
- Underwater medium, buoyancy, skip/clean water entry, crush depth (research §3.4) — water entry is a crash.
- Boost/afterburner input (`ControlState.boost`), structural HP/damage, over-G stress, warhead, signatures.
- Terrain-follow assist, mouse-aim autopilot (input layer may add it later; this model takes rates).
- Altitude ceiling (only horizontal bounds end the run).

## 7. Acceptance criteria
- [x] Under full throttle the missile accelerates toward `terminalSpeedMps(altitude)` and never exceeds it by more than 2 %.
- [x] With zero throttle, drag reduces speed in level flight.
- [x] Fuel burns at `burnRate · τ^γ` kg/s (±0.5 %); at 0 kg thrust stops and phase becomes `falling`.
- [x] Booster phase burns no main fuel; launch leaves the rail along its forward axis at `launchSpeedMps`.
- [x] Pitch-up input raises the nose and the missile climbs.
- [x] Turn rate never exceeds `turnRateCapRadPerS` (peak authority × mass factor and the G-limit `a_lat_max / v`); velocity turn rate never exceeds the G-limit.
- [x] A sustained hard turn ends with lower speed than straight flight over the same time.
- [x] Crash on terrain from a fake `WorldQuery` reports cause `ground` with the contact point on the surface (±0.5 m); no tunneling through a ridge ≥ `COLLISION_STEP_M` thick at top speed (thinner features may be missed; terrain features are ≥ 1 grid cell).
- [x] Crash on sea level reports cause `water`; leaving `halfExtent` reports `outOfBounds`.
- [x] Same inputs → identical state (determinism).
- [x] No DOM / render imports in `src/sim/flight` or `src/sim/missile`.

## 8. Open questions
- Fuel burn exponent `γ`: research proposes 1.4 (rewards cruising); Stage 1 uses 1.0 (strictly proportional) — playtest.
- Should crossing the horizontal bounds be a soft wall / warning instead of an instant end?
- Constant gravity sink: with a level nose the missile settles ~1° below the nose (grip equilibrium). Acceptable arcade feel or add a lift bias?

## Changelog
- 2026-12-09 — created (Stage 1), from research §3.1–3.3, §3.7, §4.1–4.2
- 2026-12-09 — implemented; acceptance criteria covered by `src/sim/flight/flight.test.ts`, `src/sim/missile/missile.test.ts`, `src/sim/missile/collision.test.ts`
