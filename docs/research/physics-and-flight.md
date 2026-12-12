# Physics & Flight Simulation: Research and Recommendation

*Status: research / pre-implementation · Date: 2026-12-09 · Scope: web (desktop + mobile), Three.js + TypeScript, one missile in a sandbox first*

---

## TL;DR

1. **No rigid-body engine for the missile.** Write a small **custom arcade flight model**: a point mass plus an orientation driven by commanded rates, about 300 lines of TypeScript. It gives full control over feel, is cheap on mobile, is easy to make deterministic, and maps cleanly onto upgrades.
2. **Custom collision queries for gameplay.** Use an analytic heightmap ray-march for terrain, an analytic water plane, and simple primitives (spheres/capsules/OBBs) for targets. All of it uses **swept segment tests**, because the missile moves 2–4 m per tick.
3. **Add Rapier later, lazy-loaded, for cosmetic debris and destructibles only** (`@dimforge/rapier3d-compat`, now v0.21). Keep it outside the deterministic gameplay sim.
4. **Air defense AI is also custom.** It is a radar FSM with terrain-masking line of sight, quadratic lead solving for guns and flak, and **proportional navigation (PN)** for interceptors.
5. **The fixed 60 Hz sim** uses an accumulator, render interpolation, seeded RNG, and input recording, so replays and ghosts come almost for free.

---

## 1. Web physics engines: comparison

| Engine | Lang / delivery | Latest (npm, Dec 2026) | Maintenance | Perf (relative) | Mobile | Size (approx.) | Determinism | Notes for this project |
|---|---|---|---|---|---|---|---|---|
| **Rapier** (`@dimforge/rapier3d`, `-compat`, `-simd`, `-deterministic`) | Rust → WASM; `-compat` embeds the WASM as base64 | **0.21.0** (`-compat`) | Active, maintained by the engine authors (Dimforge); Rust core at 0.3x | High; widely cited as the fastest practical web option | Good (WASM; SIMD build optional) | WASM roughly 1–2 MB raw *(verify with your bundler; the npm unpacked size of 15 MB covers every build)* | **Cross-platform deterministic** for the JS/WASM build. The standard builds dropped `enhanced-determinism`, so use the `-deterministic` flavor if you need it | Best all-round choice when an engine is needed. Clean TS API, snapshots (`takeSnapshot`), shape casts, CCD |
| **Jolt** (`jolt-physics`) | C++ → WASM / asm.js (Emscripten); several flavors (MT, debug) | **1.1.2** | Active, maintained by the engine author (J. Rouwe) | Very high, especially in large scenes | Good; the multithreaded flavor needs COOP/COEP headers | Large package (46.8 MB unpacked across all flavors); a single WASM is a few MB | Deterministic only with a compile flag that the **prebuilt npm packages don't set** | Excellent engine, but you must **manage memory manually** (`destroy()`), and the API is a raw C++ binding. Overkill here |
| **Havok** (`@babylonjs/havok`) | C++ → WASM | current | Maintained by Babylon/Havok | Very high | Good | about **2.0 MB WASM** + 36 KB JS | Not advertised as cross-platform deterministic | MIT-licensed, but the API is shaped for Babylon. Three.js needs manual wiring with little community support |
| **cannon-es** | Pure JS | **0.20.0** (no meaningful releases since about 2022) | **Effectively unmaintained** (per the Three.js manual) | Low to medium; degrades badly with many bodies | OK for small scenes | about 0.77 MB unpacked, small min+gz | JS floats, so deterministic only on the same engine and build | Easy to start with, but a dead end. Not recommended |
| **Ammo.js** (Bullet → asm.js/WASM) | C++ → Emscripten | legacy | Largely unmaintained; PlayCanvas is moving away from it | Medium-high | Heavy on memory | Large (MBs) | Not guaranteed | Legacy. Avoid |

**Takeaway:** if an engine is used at all, use **Rapier**. Its bindings are first-party and it is the only engine with official, cross-platform-deterministic WASM packages. Its TS API and community (react-three-rapier, TresJS) are strong. Jolt is the alternative if the game ever needs thousands of active debris bodies or soft bodies.

---

## 2. Do we need a rigid-body engine for the missile?

| Criterion | Custom arcade flight model | Full rigid body (engine forces/torques) |
|---|---|---|
| Feel / tunability | **Direct.** Turn rate, grip and stall are explicit parameters | Indirect. You tune inertia tensors, torque and damping to approximate the desired feel |
| Upgrade mapping | 1:1 onto parameters | Feel changes non-linearly when mass or inertia changes |
| Air/water medium switch | Trivial (swap the coefficient set and blend) | Possible, but you still write custom force code |
| Stability at 200+ m/s | Stable (rate-command, semi-implicit Euler) | Needs CCD, small steps and careful damping |
| Mobile cost | Negligible | Small, but WASM load and init plus a world step every tick |
| Determinism | Fully under our control | Depends on the engine and package flavor |
| Collisions | Must be written (swept ray vs heightmap/primitives, which is easy) | Built in |
| Realism | "Plausible", not simulation-grade | Higher ceiling, but realism is not the goal |

**Verdict: hybrid.**

- **Missile, interceptors, flak shells and AA bullets:** custom kinematics in our own fixed-step sim.
- **Gameplay collision:** custom queries (heightmap, water, primitives). A BVH such as `three-mesh-bvh` is used only if a target needs a mesh-accurate hitbox.
- **Rapier, phase 2, lazy-loaded:** debris chunks, collapsing building pieces and ship wreckage. These are cosmetic. Gameplay never reads their state, so they can stay non-deterministic and can be culled freely on low-end devices.

---

## 3. Proposed missile flight model

### 3.1 State (per missile, sim tick)

| Var | Type | Meaning |
|---|---|---|
| `p` | vec3 | position (m, world; +Y up) |
| `v` | vec3 | velocity (m/s) |
| `q` | quat | orientation; the body forward axis `f̂ = q·(0,0,1)` |
| `ω` | vec3 | body angular rate (rad/s): pitch, yaw, roll |
| `τ` | 0..1 (+boost) | throttle (smoothed toward the input) |
| `fuel` | kg | remaining fuel mass |
| `s` | 0..1 | submerged fraction (0 = air, 1 = fully underwater) |
| `hp` | number | structural health (flak and shrapnel damage) |
| `flags` | bitset | `stalled`, `fuelOut`, `inWater`, `armed`, `detonated`, … |
| `prevP`, `prevQ` | — | previous-tick transform, used for render interpolation and swept collision |

Derived values: `m = m_dry + fuel`, `speed = |v|`, `v̂ = v/|v|`, angle of attack `α = angle(f̂, v̂)`.

### 3.2 Forces and kinematics (each tick, `dt = 1/60`)

```
ρ        = lerp(ρ_air(h), ρ_water, s)                    // ρ_air(h) = ρ0·exp(-h/H_atm)  (optional altitude effect)
CdA      = lerp(CdA_air, CdA_water, s) · (1 + k_aoa·sin²α) // extra drag when nose ≠ velocity
T        = τ · T_max · thrustEff(s) · (fuel > 0 ? 1 : 0)   // along f̂
F_thrust = T · f̂
F_drag   = -½ · ρ · CdA · |v| · v
F_grav   = (0, -g·m, 0)
F_buoy   = (0, +ρ_water · V_body · g · s, 0)
v_⊥      = v - (v·f̂) f̂                                     // sideslip component
F_lift   = -k_grip(speed, s) · m · v_⊥                     // "grip": converts sideslip toward the nose
F_ind    = -k_ind · |v_⊥| · m · v̂                          // induced-drag penalty for hard turns

a  = (F_thrust + F_drag + F_grav + F_buoy + F_lift + F_ind) / m
v += a · dt                    // semi-implicit Euler: velocity first …
p += v · dt                    // … then position with the new velocity
fuel -= burnRate · τ^γ · dt    // γ > 1 rewards cruising at partial throttle
```

**Rotation is rate-commanded (arcade), not torque-driven:**

```
ω_cap(speed, s, m) = ω_peak(s) · authority(speed) · (m_ref / m)^k_mass
authority(v)       = smoothstep(v_stall, v_corner, v)  ·  min(1, v_corner / v)^k_hi   // bell-ish curve
ω_cap             ≤ a_lat_max / max(v, 1)                    // G-limit: turn radius grows with speed
ω_cmd              = clamp(input_rates, -ω_cap, ω_cap)          // or from the autopilot (§3.6)
ω                 += (ω_cmd - ω) · (1 - exp(-dt / t_resp))       // first-order response lag
q                  = normalize(q ⊗ quatFromAxisAngle(ω·dt))     // body-frame integration
```

- Roll is automatic **bank-to-turn**: `roll_target = -k_bank · yaw_rate`. It is cosmetic plus a small lift redirect, and it reads well visually.
- The coupling between "grip" and induced drag is the core trade-off. A sharp turn bleeds speed, and speed is what keeps turn authority, so players manage energy.

### 3.3 Stall, fuel-out, structural limits

| Condition | Behaviour |
|---|---|
| `speed < v_stall` (air) | `authority → ~0.15`. The nose **weathervanes** toward `v̂` and gravity pulls the velocity down: `ω += k_wv · (f̂ × v̂)`. Recovery comes from diving or throttling up |
| `fuel == 0` | Thrust is 0 and the missile becomes a **glider**. Controls still work while speed > v_stall, so the player can still glide onto a target. An optional "last-gasp" burst comes from a reserve fuel upgrade |
| `throttle > 1` (boost) | Burn ×3, thrust ×1.4, heat/IR signature ↑ (easier for interceptors to track) |
| `hp ≤ 0` | Breakup: the warhead detonates at 30% yield (or duds), and debris is spawned |
| Over-G (`ω·v > a_lat_max`) | Clamped by `ω_cap`. Optionally, sustained over-G accumulates `structStress` and causes damage |

### 3.4 Air ↔ water transition (dive-capable models)

- Compute `depth = waterY(x,z) - p.y` against the waterline (flat plane or analytic waves). Then `s = clamp(depth / L_body + 0.5, 0, 1)` smoothly blends every medium coefficient.
- **Water entry** (on the tick where `s` crosses from 0 upward), with `θ_entry = angle(v, waterPlane)`:
  - Non-dive model, or `speed > v_entry_max`: **impact detonation**. It still damages ships at the waterline.
  - `θ_entry < θ_skip` and `speed > v_skip`: **skip** (reflect `v.y`, scale the speed by 0.7). This is risky and fun.
  - Otherwise: **clean entry**. Multiply the speed by `entryLoss`, play the splash/cavitation VFX, and apply a brief control lockout of `t_entryLock`.
- **Underwater:** high `CdA_water`, a lower `ω_peak_water`, `thrustEff = waterThrustEff`, and buoyancy active. Design `V_body` so a fully fuelled missile is **slightly negatively buoyant** and an empty one is **positively buoyant**. That way a dry missile drifts up naturally.
- `depth > crushDepth` means structural damage over time.
- **Surfacing (broach):** while `s` drops below 0.5 the missile needs `v·ŷ > v_broach_min`, otherwise it porpoises at the surface. On exit, play the VFX and restore air coefficients over about 0.2 s, because the `s` blend already smooths the transition.
- **Submarine targets** are only hittable while the missile has `s > 0.5`, or by a proximity burst inside the water volume (depth-scaled blast, §4.3).

### 3.5 Terrain following (assist / upgrade)

- Sample the terrain height under the missile and at **look-ahead points** `p + v̂·speed·t_i` for t_i ∈ {0.5, 1, 2} s. Take `h_req = max(terrain(t_i)) + h_clear`.
- Add a pitch command from a PD on the altitude error: `ω_pitch_cmd += Kp·(h_req - p.y) + Kd·(0 - v.y)`, clamped to the available authority. Blend it with the player input (0 = manual, 1 = full TF).
- Provide a HUD **AGL readout** and **radar-warning cues**. The gameplay loop is "fly low to hide, but low means crash risk".
- Low-altitude clutter (§5.1) makes flying low the main evasion tool, as the design intends.

### 3.6 Controls (desktop + touch), camera-relative

Every input scheme produces a **desired direction** `d̂` or direct body rates. A small **autopilot** turns `d̂` into `ω_cmd`, so one flight model serves every input device.

```
err_axis = f̂ × d̂ ;  err_ang = angle(f̂, d̂)
ω_cmd    = clamp(K_ap · err_ang · normalize(err_axis) - K_d·ω, ω_cap)     // expressed in body frame
```

| Platform | Scheme | Notes |
|---|---|---|
| Desktop (default) | **Mouse-aim** (War-Thunder style): the mouse moves a world-space aim reticle and the missile chases it through the autopilot | Feels great and needs no stick skills. `W/S` or the wheel sets throttle, `Shift` boosts, `Space` triggers a manual detonation |
| Desktop (alt) | Direct rates: WASD/arrows → pitch/yaw rates; gamepad sticks | For "expert" handling |
| Touch (default) | **Drag-to-steer, camera-relative**: a drag vector in screen space, rotated by the camera basis, offsets `d̂` from the current forward vector. A right-thumb throttle slider and a boost button | When the finger lifts, `d̂` holds (or recentres to level flight). Dead zones and expo curves apply |
| Touch (alt) | Virtual joystick → rates; optional **gyro tilt** (requires a permission prompt on iOS) | Offered in settings |

**Camera:** a spring-damped chase cam behind and above along `-f̂`, with look-ahead along `v̂`. FOV widens with speed (60°→75°). Use a short camera-shake budget on flak hits and a separate underwater filter/fog. Because touch steering is relative to the camera, keep the camera lag low (spring ω about 8–12 rad/s) to avoid control lag.

### 3.7 Fixed timestep and interpolation

- `SIM_HZ = 60` (`dt = 1/60`). Each frame: `acc += min(frameDt, 0.25)`. While `acc ≥ dt`: `simTick(); acc -= dt`. Cap at about 5 steps per frame to avoid the spiral of death.
- Render: `α = acc / dt`, `pos = lerp(prevP, p, α)`, `rot = slerp(prevQ, q, α)`. This adds a one-tick visual delay of about 16 ms, which is fine.
- Input is **sampled into a per-tick command struct** (throttle, aim dir or rates, buttons). That same struct is what replays record.
- A 30 fps mobile device runs 2 ticks per frame. The sim cost is microseconds, so the sim never limits frame rate. Rendering is the only constraint.

### 3.8 Baseline missile, "Mk1 Dart" (starting parameters)

Units: 1 world unit = 1 m. Speeds are **game-compressed** (real cruise missiles are slower and real SAM missiles much faster) so that a map of about 8×8 km plays in 1–3 minutes.

| Group | Parameter | Value | Notes |
|---|---|---|---|
| Mass | `m_dry` | 220 kg | |
| | `fuel_max` | 80 kg | |
| | `m_ref` / `k_mass` | 260 kg / 0.5 | A full tank turns slightly worse |
| Propulsion | `T_max` | 12 000 N | about 4 g of accel when full |
| | `burnRate` / `γ` | 1.0 kg/s / 1.4 | about 80 s at full throttle, about 200 s at 50% |
| | boost: thrust ×, burn × | 1.4 / 3.0 | |
| | `throttleSlew` | 1.5 /s | time for the engine to spool |
| Aero (air) | `ρ0` / `H_atm` | 1.225 / 4000 m | Altitude makes the missile faster and more visible |
| | `CdA_air` | 0.40 m² | Gives a top speed of about 220 m/s at sea level (T = drag) |
| | `k_aoa` | 3.0 | Drag growth with angle of attack |
| | `k_grip` (at v_corner) | 4.0 /s | Scales with `authority(speed)` |
| | `k_ind` | 0.30 | Speed bleed in turns |
| Handling | `ω_peak` | 90 °/s (1.57 rad/s) | at `v_corner` |
| | `v_corner` | 140 m/s | Best turn speed |
| | `v_stall` | 55 m/s | |
| | `k_hi` | 0.6 | Authority fall-off above the corner speed |
| | `a_lat_max` | 20 g (196 m/s²) | The G-limit caps the turn to about 51 °/s at 220 m/s |
| | `t_resp` | 0.12 s | Rate response lag |
| | `k_bank` | 0.5 | Cosmetic bank-to-turn |
| Water | `diveCapable` | true (sandbox) | Toggle per model |
| | `ρ_water` / `CdA_water` | 1000 / 0.004 m² | Game-tuned, giving a top underwater speed of about 60 m/s |
| | `waterThrustEff` | 0.6 | |
| | `V_body` | 0.25 m³ | Buoyancy 2450 N vs weight 2940 N full / 2160 N empty |
| | `ω_peak_water` | 40 °/s | |
| | `v_entry_max` / `entryLoss` | 160 m/s / 0.55 | |
| | `θ_skip` / `v_skip` | 8° / 100 m/s | |
| | `crushDepth` | 60 m | |
| Structure | `hp` | 100 | Flak burst about 20–40, interceptor hit = kill |
| Warhead | `R_full` / `R_max` | 8 m / 25 m | Blast falloff radii |
| | `dmg_max` | 1000 | |
| | `fuseProx` | 4 m | Proximity fuse radius (an upgrade can enable it) |
| Signature | `rcs` | 1.0 | Multiplies radar detection range (§5.1) |
| | `irSig` | 1.0 (×2 when boosting) | Used by IR interceptors |

### 3.9 Upgrade → parameter mapping

| Upgrade | Parameters affected | Trade-off (keeps choices interesting) |
|---|---|---|
| Engine / Thrust | `T_max` ↑, `burnRate` ↑ (smaller) | Faster, but range shrinks |
| Fuel tank | `fuel_max` ↑ | Heavier, so `ω_cap` drops via `k_mass` |
| Control fins / Turn rate | `ω_peak` ↑, `a_lat_max` ↑, `t_resp` ↓ | Slight `CdA_air` ↑ |
| Airframe / Top speed | `CdA_air` ↓, `k_hi` ↓ | `v_stall` ↑ |
| Warhead | `dmg_max` ↑, `R_full`/`R_max` ↑ | `m_dry` ↑ |
| Stealth coating | `rcs` ↓ | cost only |
| Dive kit | `diveCapable`, `waterThrustEff`, `ω_peak_water`, `crushDepth` | `m_dry` ↑ |
| Terrain-follow avionics | unlocks the TF assist, `h_clear` ↓ | — |
| Armor | `hp` ↑ | `m_dry` ↑ |

Missile **models** are just parameter presets (JSON). Different handling, such as a "brick rocket" vs a "glider", falls out of the same equations.

---

## 4. Collision and hit detection

The missile moves 2–4 m per tick (interceptors up to about 8 m), so **every test is a swept segment `prevP → p`** (plus the body radius). There are no discrete overlap checks.

### 4.1 Terrain (heightmap)

- The terrain is a regular grid heightfield with bilinear `height(x,z)`. It is shared with rendering and the AI.
- Segment test: march along the segment in steps of about half a cell. At the first sample where `p.y < height`, **bisect** 4–6 iterations to find the contact. This is cheap, exact enough, and has no tunneling. (Option: a 2D DDA over grid cells with a per-cell min/max.)
- The terrain normal at the contact gives the impact angle, which drives VFX and ricochet if that is ever wanted.

### 4.2 Water and targets

| Thing | Shape | Test |
|---|---|---|
| Water surface | Plane `y = waterY` (+ analytic waves sampled at x,z) | Analytic segment/plane crossing; drives §3.4 |
| Buildings | OBB (one or a few per building) | Segment vs OBB (slab test) |
| Ships | 2–5 OBBs or capsules (hull, superstructure) | Segment vs capsule/OBB; waterline-aware |
| Submarines | Capsule, only when submerged | Segment vs capsule |
| Interceptors / AA shells vs missile | Sphere vs swept sphere (both moving) | Closest approach of two segments over the tick; also triggers the **proximity fuse** |

- Broad phase: a **uniform grid / spatial hash** over the map, which is plenty for dozens to hundreds of entities. Use `three-mesh-bvh` only if a mesh-accurate hitbox is ever needed.
- Rapier can replace all of this later (`castShape`, `castRay`), but it isn't needed for the MVP.

### 4.3 Explosions and damage

```
for each damageable within R_max of blast point b:
    r   = distance(b, closestPointOnHitbox)
    f   = r <= R_full ? 1 : 1 - smoothstep(R_full, R_max, r)       // or (R_full / r)^2 clamp
    los = raycastTerrain(b → target) ? 0.25 : 1                    // optional terrain shielding
    dmg = dmg_max · f · los · (1 - armor) · mediumFactor
```

- Direct-hit bonus: an impact on the hitbox adds `×1.5` and bypasses armor partially.
- **Underwater blast:** `mediumFactor = 1.5` with `R × 1.3` against subs and ship hulls below the waterline (a bubble-jet effect). Air bursts against submerged subs count for 0.
- Targets have HP pools per component (ship: hull/bridge/engines). Building state goes intact → damaged → destroyed, which drives VFX and score.
- Chain reactions: fuel or ammo depots spawn a secondary blast.

---

## 5. Air-defense AI

All of it is custom and runs in the fixed-step sim at 60 Hz. Expensive LOS checks are throttled to 10 Hz per site.

### 5.1 Radar detection (per site)

1. **Range gate:** `d < R_radar · rcs^0.25 · weatherFactor`. The fourth-root RCS term follows the radar equation, so stealth reduces range modestly rather than dramatically.
2. **Elevation limits:** `el_min ≤ elevation ≤ el_max` (sites can't see straight up, and their low-angle coverage is limited).
3. **Terrain masking (LOS):** ray-march the heightmap from the antenna (`siteY + mastHeight`) to the missile, using the same routine as §4.1. Any blocked sample means *not visible*.
4. **Radar horizon (optional realism flavor):** `d_horizon ≈ 4.12·(√h_radar + √h_target)` km on real Earth. In game scale, use a tunable curvature term or skip it, because terrain masking already rewards flying low.
5. **Ground clutter:** if missile AGL < `h_clutter` (e.g. 30 m), `pDetect *= AGL / h_clutter`.
6. **Detection accumulator:** `track += (visible ? pDetect : -decay) · dt`. Search → Track (at ≥ 1.0) → Lock (after `t_lock`) → Fire. Losing LOS drops the lock after `t_memory`, during which the site **dead-reckons** the last-known state.
7. **Datalink:** sites can share tracks within a network radius, so taking out the search radar first blinds the SAMs (a nice strategic layer).

HUD feedback: RWR-style indicators for "searched / tracked / locked / missile launched". This is essential for the player's evasion decisions.

### 5.2 Gun lead (AA guns, flak)

Solve for the time of flight `t` at which a projectile with speed `s_p` meets the target, using the relative position `r` and the target velocity `u`:

```
(u·u - s_p²)·t² + 2(r·u)·t + r·r = 0   →  smallest positive root t
aimPoint = target.p + u·t (+ ½·a_target·t² for "smart" sites, - ½·g·t² drop compensation)
```

- **AA guns:** fire at the aim point with angular dispersion `σ` (difficulty knob) at a fixed RPM. Each bullet is a cheap ballistic point checked with the swept sphere test from §4.2.
- **Flak:** time-fused shells detonate at `t_fuse = t` (plus noise) and create a **burst sphere** (R about 10–15 m, damage falloff) plus a lingering black-puff VFX. Sharp turns invalidate the lead solution, which rewards the intended "jink" gameplay.
- Turret slew-rate limits (°/s) make crossing targets at close range hard to track. This is a natural, readable weakness.

### 5.3 Interceptor guidance (proportional navigation)

Interceptors use a **simplified version of the missile's own flight model** (thrust phase → coast, G-limit, drag). With `r = p_target - p_int` and `v_r = v_target - v_int`:

```
Ω     = (r × v_r) / (r·r)                 // line-of-sight rotation rate
V_c   = -(r·v_r) / |r|                    // closing speed
a_cmd = N · V_c · (Ω × r̂)                 // true PN, N ≈ 3–5
a_cmd = clampMagnitude(a_cmd ⊥ v_int, a_lat_max_int)  // G-limit
(optional APN: + N/2 · a_target⊥ for "elite" sites)
```

- **Seeker gimbal / FOV limit:** if `angle(v_int, r) > gimbalMax`, or the terrain blocks LOS (§5.1, step 3), the seeker loses lock. The interceptor then flies straight on its last command and self-destructs after `t_lost`.
- **Energy:** a short boost of 2–4 s, then coast with drag. Late in flight, low speed means low authority. The player beats interceptors with a **late hard turn**, by **dragging them into terrain**, or by **outrunning them in the coast phase**. These are all emergent.
- **Proximity fuse:** use the closest approach over the tick (§4.2) within `R_fuse_int` (about 6 m) and apply damage by distance.
- Difficulty knobs: `N`, `a_lat_max_int`, boost time, seeker gimbal, sensor noise on `Ω`, launch salvo size and reload.
- **IR variant:** acquisition range scales with `irSig`. Boosting increases detectability, and flares could become a later upgrade.

---

## 6. Destruction and debris options

| Option | Cost | Look | Recommended use |
|---|---|---|---|
| **Pre-fractured meshes** (Blender Cell Fracture → glTF chunks) swapped in on destruction | Low runtime, moderate authoring | Convincing | **Buildings, ships**. Chunks become Rapier bodies (phase 2) or a simple ballistic sim |
| **Custom ballistic debris** (InstancedMesh, gravity + ground bounce against the heightmap, no engine) | Very low | Good at speed | **MVP default.** Hundreds of chunks on mobile |
| **Rapier rigid-body debris** (convex hulls, sleep + lifetime + pooling) | Medium (about 1–2 MB WASM, lazy-loaded) | Best (stacking, tumbling) | Phase 2 polish; quality-tier gated |
| **Shader / animation collapse** (vertex sink + dust particles + swap to a ruin mesh) | Very low | Stylized | Large buildings and towers; also a fallback for low-end mobile |
| **Runtime CSG / Voronoi fracture** (e.g. `three-bvh-csg`) | High CPU | Dynamic | Not recommended for mobile |
| **Particles / VFX** (explosions, smoke trails, splash, flak puffs, underwater bubbles), e.g. `three.quarks` or custom GPU instancing | Low-medium | Essential | Always |
| Decals / scorch / craters (terrain heightmap deform + decal) | Low | Great feedback | MVP+ |

Rule: **debris never affects gameplay state.** It is purely visual, so it can be non-deterministic and quality-scaled.

---

## 7. Package vs custom

| Concern | Decision | Package (if any) | Rationale |
|---|---|---|---|
| Rendering | Package | `three` | Given |
| Missile flight model | **Custom** | — | Core feel; small; must map to upgrades |
| Interceptor / shell kinematics | **Custom** | — | Shares code with the missile model |
| Fixed-step loop, interpolation | **Custom** | — | About 40 lines; standard pattern |
| Terrain heightfield queries | **Custom** | — | Shared by collision, AI LOS and TF |
| Water surface / medium blend | **Custom** | (water shader: three.js `Water` example or custom) | Gameplay logic is analytic |
| Target collision (primitives) | **Custom** | `three-mesh-bvh` only if mesh hitboxes are needed | Few shapes, swept tests |
| Spatial broad phase | **Custom** (grid/hash) | — | Trivial at this scale |
| Air-defense AI (radar FSM, lead, PN) | **Custom** | — | Gameplay-defining; simple math |
| Debris / destructible physics | **Package (phase 2)** | `@dimforge/rapier3d-compat` (lazy) | Mature contact solver; not worth writing |
| Particles / VFX | Package or custom | `three.quarks` (or custom instanced) | Saves time |
| Math | Package | `three` math (or `gl-matrix`) | Avoid per-tick allocations: reuse temp vectors |
| Seeded RNG | Custom (about 10 lines, e.g. mulberry32/sfc32) | — | Determinism |
| Input / touch | Custom (+ optional `nipplejs` for the joystick) | — | Camera-relative logic is ours |
| Tuning UI | Package | `lil-gui` / `tweakpane` | Live parameter tuning in the sandbox (dev only) |

---

## 8. Determinism and replay

- **Sim/render split:** a pure `simTick(state, cmd, dt)` with no `Date.now`, no `Math.random` and no render-state reads. All randomness (flak dispersion, sensor noise) comes from a **seeded PRNG** stored in the state.
- **Replay format:** `{ buildVersion, levelId, seed, params hash, cmd[] per tick }`. Store compact per-tick commands, roughly 4–8 bytes each with delta/RLE. Replays and ghost runs are re-simulations.
- **Checkpoint hashes:** hash the key state every N ticks to detect desyncs and to validate leaderboard submissions server-side (headless Node re-sim).
- **Floating-point caveats:** the same build in the same JS engine is effectively deterministic. Across engines (V8 vs JavaScriptCore), `Math.sin/cos/exp/pow` are **not guaranteed bit-identical** (Rapier's docs warn about exactly this). For cross-device validation, use polynomial approximations or lookup tables for the few transcendental calls in the sim, or accept "same-engine" determinism and a tolerance check on the server.
- Gameplay never depends on Rapier. If it ever does, use `@dimforge/rapier3d-deterministic`, with identical body creation order.
- **Iteration order:** iterate entities in a stable order (arrays by ID, not `Map` insertion order after deletions or `Set` order that depends on spawn timing).
- Cosmetic systems (debris, particles, camera shake) run off a separate RNG and are excluded from hashing.

---

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Tunneling** at high speed (missile 3–4 m/tick, interceptors more) | Missed hits, flying through hills | Swept segment tests everywhere; bisection on the heightmap |
| Arcade model feels "floaty" or "on rails" | Core fun | Live tuning panel in the sandbox; energy bleed (`k_ind`) and response lag (`t_resp`) are the key feel knobs; playtest early |
| **PN interceptors are unbeatable or useless** | Difficulty | Expose N, G-limit, boost time and gimbal as per-site difficulty; guarantee a counterplay window (coast phase, terrain masking) |
| Touch controls imprecise / fatiguing | Mobile retention | Aim-direction autopilot (not raw rates), assists (TF, auto-level), sensitivity/expo settings, landscape lock |
| Large map float precision (camera jitter > ~10 km from origin) | Visual jitter | Keep maps ≤ 8–10 km or use **floating origin** (rebase the world around the missile) |
| WASM loading on iOS Safari (memory, `-compat` base64 bloat) | Load time / crashes | Rapier lazy-loaded and optional; the MVP ships without any WASM |
| GC hitches from per-tick allocation | Frame drops on mobile | Pooled vectors/objects; preallocated projectile and debris pools |
| Water transition edge cases (skip vs entry vs detonation) | Bugs / confusion | Explicit state machine with clear VFX/HUD feedback; unit tests on the transition tables |
| Cross-browser determinism for leaderboards | Rejected valid runs | Same-engine determinism plus server tolerance, or deterministic math helpers |
| cannon-es / Ammo.js chosen by habit | Dead dependency | Standardize on Rapier for any rigid-body needs |
| Scope creep into "real sim" (Mach effects, real aero tables) | Schedule | Explicitly arcade; any realism must improve readability or fun |

---

## 10. Suggested build order (sandbox)

1. Fixed-step loop + interpolation + debug tuning panel.
2. Missile flight model in air (§3.2–3.3) with mouse-aim + keyboard; chase camera.
3. Heightmap terrain + swept collision + detonation/blast (§4).
4. Static targets with HP; scoring.
5. Touch controls (drag-to-steer, throttle slider).
6. Water medium (§3.4) + ship/sub targets.
7. Radar site + AA gun + flak, then a PN interceptor site (§5).
8. Input recording/replay + state hashing (§8).
9. Debris/VFX pass; Rapier debris behind a quality toggle (§6).

---

## Sources

- Rapier JS determinism guide: https://rapier.rs/docs/user_guides/javascript/determinism
- Rapier determinism (templates/Rust): https://rapier.rs/docs/user_guides/templates/determinism/
- Rapier GitHub: https://github.com/dimforge/rapier
- `@dimforge/rapier3d-compat` npm registry (v0.21.0): https://registry.npmjs.org/@dimforge/rapier3d-compat/latest
- `@dimforge/rapier3d` (Yarn mirror, 0.19 changelog note): https://classic.yarnpkg.com/en/package/@dimforge/rapier3d
- `@dimforge/rapier3d-deterministic` README: https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-deterministic@0.19.3/README.md
- Rapier 0.35 vs Box2D vs Jolt vs Godot benchmarks (Godot Rapier blog): https://godot.rapier.rs/blog/v0-35-0
- `jolt-physics` npm (v1.1.2): https://npmjs.com/package/jolt-physics
- JoltPhysics.js README: https://unpkg.com/jolt-physics@1.1.0/README.md
- PlayCanvas: Alternatives to ammo.js: https://developer.playcanvas.com/user-manual/physics/ammo-alternatives/
- Three.js manual, Physics: https://threejs.org/manual/en/physics.html
- Three.js forum, JavaScript physics engine discussion: https://discourse.threejs.org/t/javascript-physics-engine/91960
- Game physics libraries overview (2026): https://app.cinevva.com/tutorials/2026-01-18-game-physics-libraries
- `cannon-es` npm registry (v0.20.0): https://registry.npmjs.org/cannon-es/latest
- Havok plugin docs (Babylon.js): https://documentation-epx38z8s4-babylonjs.vercel.app/features/featuresDeepDive/physics/havokPlugin
- `@babylonjs/havok` npm: https://www.npmjs.com/package/@babylonjs/havok
- Havok WASM size data point (immersive-web-sdk commit): https://github.blesdmm.dns-dynamic.net/facebook/immersive-web-sdk/commit/44a46ff70c1bcc88fdcabfdda566113ea01f2d9b
- Glenn Fiedler, "Fix Your Timestep!": https://gafferongames.com/post/fix_your_timestep/
- Jakub Tomsu, fixed timestep without interpolation / input in fixed timestep: https://jakubtomsu.github.io/posts/fixed_timestep_without_interpolation , https://jakubtomsu.github.io/posts/input_in_fixed_timestep
- Introduction to Proportional Navigation (GameDev, Part I): https://www.moddb.com/members/blahdy/blogs/gamedev-introduction-to-proportional-navigation-part-i
- Roblox DevForum, PN missile guidance implementation: https://devforum.roblox.com/t/proportional-navigation-missile-guidance-system/3647829
- Many-vs-Many Missile Guidance via Virtual Targets (arXiv 2511.02526): https://arxiv.org/pdf/2511.02526
- three-mesh-bvh: https://github.com/gkjohnson/three-mesh-bvh
- three-bvh-csg: https://github.com/gkjohnson/three-bvh-csg
- three.quarks (particle VFX): https://github.com/Alchemist0823/three.quarks

*Values marked "approx." or "verify" (WASM sizes, perf rankings) come from secondary sources or npm metadata. Benchmark them in our own scene before committing.*
