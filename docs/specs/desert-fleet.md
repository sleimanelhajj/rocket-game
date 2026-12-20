# Drone Campaign aircraft exteriors

| Field | Value |
|---|---|
| Status | implemented |
| Owner files | `assets-src/blender/build_desert_fleet.py`, `public/assets/models/desert-fleet.glb`, `src/render/environment/desert-fleet.asset.test.ts` |
| Stage | Chapter 2 |
| Depends on | [Asset pipeline](asset-pipeline.md) |

## Purpose

Give the chase camera and close review distinct profiles for three aircraft. Follow the [departure spec](drone-departures.md) at one metre per scene unit. Surface details and moving parts are fictional artwork. Model only the visible shells.

## Interface and acceptance

Blender exports four independent roots in `public/assets/models/desert-fleet.glb`, Y up, −Z forward. Use identity transforms and centre aircraft near the origin.

Keep `GearReaper` at the origin. Retract its three rigid legs by rotating around belly hinges, preserving unit scale. The deployed legs start with identity rotation. Spin the wheel children around their local X axes.

| Hinge | Pivot in aircraft coordinates (m) | Wheel |
|---|---|---|
| NoseLegReaper | (0, −0.4, −3.06) | NoseWheelReaper |
| PortLegReaper | (−0.236, −0.364, 0.54) | PortWheelReaper |
| StarboardLegReaper | (0.236, −0.364, 0.54) | StarboardWheelReaper |

| Name | Review envelope | Visible features |
|---|---|---|
| FPV | 225 mm motor diagonal, five-inch propellers | carbon frame, exposed hardware, lens, four Y-axis Rotor children and skids 55 mm below origin |
| Shahed | length 3.5 m, span 2.5 m | delta planform, end plates and Z-axis Prop child |
| Reaper | length 11 m, span 20.1 m | tapered wings, ventral optics, canted tail, Z-axis Prop and GearReaper child with three wheels touching at Y = −2.1 m |
| Missile | length 1 | independent cosmetic prop |

- Check names, hub positions, millimetre-level ground contact, envelopes, triangle detail and materials. Place the separate two-metre cosmetic prop at local (2.23, −0.54, 0).
- [x] Vary painted surfaces, polished hardware and glass response. Include visible seams and worn edges.
- [x] Keep the library below 6 MB. No external textures, animation tracks or lights.

## Exterior photo references

The [DVIDS runway photograph](https://www.dvidshub.net/image/7645707/air-force-maintainers-prepare-mq-9-take-off) informs the tyre finish and stance.

Use the [freestyle quad](https://shop.rubberquads.com/products/the-squirrel-o4-pro-built-and-tuned), [Kyiv outdoor exhibit](https://thisisbeirut.com.lb/articles/1328899/belgium-probes-drone-sightings-after-flights-halted-overnight) and [Reaper flight photo](https://www.wenweipo.com/a/202303/15/AP64114394e4b0b6003c01885b.html) for visual context only. No photographic assets are bundled.

## Rebuild

From the project root in PowerShell, reuse the course mesh helpers and export with Blender 5.3.

```powershell
& 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' --background --factory-startup --python-exit-code 1 --python assets-src/blender/build_desert_fleet.py
node node_modules/vitest/vitest.mjs run desert-fleet.asset
```

## Changelog

- Split the Reaper undercarriage into three hinged assemblies with centred wheel pivots. The deployed ground contact, pivot locations and unit scales passed the Three.js test after export (2,185,044 bytes).

- Replaced uniform review spans with metric geometry and added retractable undercarriage. The original export failed the new ground-contact test. Reimported the updated models in Blender 5.3.1, inspected all three exteriors and recessed the delta wing hinge covers. The 2,173,480 byte export passed the Three.js geometry checks.

- 2026-12-20 — The test failed before export. Reimported the models in Blender and reviewed overhead, oblique and rear angles. Revised the antenna sweep, end plates and propeller clearance. Final 1,226,780 byte export passed the Three.js test and focused lint check.

- 2026-12-20 — Specified the Drone Campaign exterior library.
