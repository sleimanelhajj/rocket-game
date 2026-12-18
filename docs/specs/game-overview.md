# Tactical Missile Launcher — Game Overview

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. The current playable campaign has five hulls and 30 sequential sites. Marshal Voss is the fictional opponent. The following roadmap is historical where it differs.
>
> Owner files include `src/game/arc-session.ts, src/game/defence.ts`.

| Field | Value |
|---|---|
| Status | title implemented, roadmap draft |
| Stage | 0 |
| Depends on | — |
| Owner files | `index.html`, `src/ui/screens/main-menu.tsx`, `src/ui/screens/screens.css`, `src/ui/app-shell/app-shell.test.tsx` |

## Game name
The browser tab and main menu heading both read **Tactical Missile Launcher**.
Distance Run is the campaign and includes optional practice. Keep all existing save keys.

## 1. Purpose
Top-level vision of the game. Every other spec must be consistent with this file.

## 2. Pitch
An original web 3D game (desktop + mobile browser). The player launches a missile and **pilots it after launch** —
managing throttle, steering and fuel — to reach and destroy a defended target. Better flights earn more money,
which buys upgrades and unlocks more advanced missiles from later eras.

> Inspired by the *genre* of "pilot-your-missile + upgrade" casual games. Name, art, missiles, levels and UI are our own.

## 3. Core loop
1. **Prepare** — pick missile, see target briefing.
2. **Launch** — missile leaves launcher.
3. **Pilot** — throttle, steer, manage fuel vs maneuverability; fly low / turn hard to evade defenses.
4. **Impact** — hit target (or crash / get intercepted / run out of fuel).
5. **Reward** — money based on result, precision, style (low flying, near misses).
6. **Upgrade** — thrust, fuel, turning, top speed, warhead; unlock next missile / era.

## 4. Pillars
- **Flight feel first** — controlling the missile must be fun on its own, before any targets exist.
- **Readable, stylized low-poly** — runs smoothly on mid-range phones.
- **Short sessions** — one run ≈ 30–90 seconds.
- **Clear progression** — every upgrade is felt in the flight.

## 5. Planned content (long term, not committed)
- Eras: early rockets → cruise missiles → modern high-performance missiles.
- Mediums: air; later underwater-capable missiles.
- Targets: ground facilities, ships, submarines.
- Threats: radar, AA guns, SAM sites, interceptors.

## 6. Platforms
- Modern desktop browsers (keyboard/mouse) and mobile browsers (touch). Landscape on mobile.

## 7. Out of scope (for now)
Multiplayer, accounts/servers, real-money purchases, native app builds.

## 8. Open questions
- Monetization (none / ads / cosmetic) — decide later.
- Camera style default (chase cam vs nose cam).

## Changelog
- 2026-12-12 — Set the game title to Tactical Missile Launcher.
- 2026-12-09 — created
