# Landmark collapse sequences

Status — implemented and tested locally · Stage 1

Owner files — `src/render/environment/{building-breakup,signature-collapse,signature-collapse.test,course-view,airfield-view,headquarters-lights,headquarters-lights.test,scenery-impact,settled-buildings}.ts`. See the [camera](camera.md), [impact replay](replay-impact.md), [building damage](building-damage.md) and [city view](city-view.md) contracts.

`src/render/environment/building-breakup.ts` accepts a sixth, optional sequence argument after `simulate`. Use the existing rigid fracture cells and grounded landings. Only a full collapse with an explicit sequence uses these timed motions. Generic and partial damage retain their existing physics. Keep the same source geometry, UVs, lighting normals and paved surfaces.

* **Radar** — buckle the support and tip the reflector as a single assembly around the walkway. At 0.6 seconds the dish tears into independently rotating pieces.
* **Hangar and maintenance shed** — throw the sliding panels forward (+Z) and sideways first. Let the roof and trusses hold briefly, then buckle inward and drop in staggered bays. Keep the runway and painted lines fixed.
* **Headquarters** — use the 180 m Pinnacle with four-metre floors. Darken the blue glass by 70% underneath the separate window lighting overlay. Drop the crown at 0.25 seconds and release successively lower floors down to the base at 0.85 seconds. The lighting overlay turns off just before each release.

Evaluate these shots from absolute impact age, independent of Rapier loading or frame history. Settle by 2.92 seconds. A saved full strike on the radar or either hangar must reconstruct the same rubble as a live hit or a replay seek. City headquarters keep the existing simplified rubble on reload. Avoid extra draw calls or per-frame allocations for the fracture animation.

Run `node node_modules/vitest/vitest.mjs run src/render/environment/signature-collapse.test.ts` to check the meshes, timing, partial damage, seeking and settled poses.

### City buffer lifetime

See [city view](city-view.md#preparing-tower-damage) for shared cuts. Preserve the full-precision source positions and deterministic piece order, separate ordinary and headquarters cuts, and never share mutable poses. Use versioned civilian vertex attributes. Frozen, settled and paused rubble must not request repeated position, normal or colour uploads. Preserve the existing camera, blackout, timing and physics.

## Changelog

- 2026-12-19 — Switched civilian rubble to versioned uploads and isolated mutable impact buffers from shared cuts. Checked ordinary and headquarters geometry byte for byte through playback, settlement and rewind in `src/render/environment/city-fractures.test.ts`.

- 2026-12-19 — Added timed radar, hangar and headquarters sequences. Verified direct hits in the browser, including the aircraft inside the maintenance bay. The 0.75 s hold applies to live and Chase cameras.
