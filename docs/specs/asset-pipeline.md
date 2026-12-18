# Art & 3D Asset Pipeline

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. The five metric models, two aircraft and named animation pivots live in a single Blender scene with vertex colours. Rebuild with Blender 5.3 in background mode from the repository root using --python assets-src/blender/build_campaign.py.
>
> Owner files include `assets-src/blender/build_campaign.py, assets-src/campaign-fleet.blend, public/assets/models/campaign-fleet.glb`.

| Field | Value |
|---|---|
| Status | draft — awaiting user approval |
| Stage | 0 (used from Stage 1) |
| Depends on | [tech-stack](tech-stack.md), [3D models research](../research/3d-models-and-mcp.md) |

## 1. Purpose
How every 3D model is made, licensed, exported and optimized. The [Distance Run hero](distance-hero.md) uses [authored PBR maps](hero-materials.md). The background assets retain their own existing art direction.

## 2. Sources (in priority order)
| Asset kind | Source | License |
|---|---|---|
| WX-17 | Editable Blender scene, original texture set and detachable cosmetic layers | ours |
| Launcher, SAM site, radar, AA gun, submarine | Designed in **Blender via Blender MCP** (`mcp-for-blender`) | ours |
| Terrain props, buildings, ships, nature | Kenney, Quaternius, Poly Pizza (**CC0 only**) | CC0 |
| Terrain shape | **Designed in Blender** (`assets-src/blender/build_terrain_island_01.py`), exported as a u16 height map — see [terrain-authoring](terrain-authoring.md) | ours |
| Textures | Poly Haven, ambientCG — terrain uses 4 Poly Haven 1K diffuse maps, converted to WebP in Blender; listed in `assets/CREDITS.md` — see [terrain-material](terrain-material.md) | CC0 |
| Gaps | AI generators (Meshy/Tripo/Rodin) — **paid plan only**, license verified per asset | per vendor |
| Effects (flame, trail, explosions) | Code / shaders, no textures — see [rocket-effects](rocket-effects.md) | ours |

Every imported asset gets a line in `assets/CREDITS.md` (source URL, author, license) — even CC0.
Avoid Hunyuan3D (license excludes EU/UK/KR). Sketchfab: per-model license check required.

## 3. Conventions
- Units: **1 unit = 1 meter**. Real-ish scale.
- World: **+Y up**. Model forward: **+Z** (glTF convention); in Blender the nose points **−Y**. Cameras look down −Z (Three.js default).
- Origin: at the object's center of mass (missiles) or ground contact (buildings/units).
- Named empties for attachment points: `socket_exhaust`, `socket_warhead`, `socket_launch` …
- One shared colour-swatch material/palette texture where possible (fewer draw calls).
- File names: `kebab-case`, e.g. `sam-launcher-01.glb`.

## 4. Export & optimization
1. Blender → GLB (apply transforms, +Y up).
2. `gltf-transform` → meshopt compression, dedupe, prune; KTX2 only for real textures; simplify for LODs.
3. Output to `public/assets/models/`.

## 5. Budgets (per asset, mobile)
| Asset | Triangles (LOD0) |
|---|---|
| Player missile | ≤ 2k |
| Launcher / SAM / AA unit | ≤ 3–5k |
| Building | ≤ 1–3k |
| Ship / submarine | ≤ 5–8k |
| Whole frame | ≤ 100–150k, ≤ 100–150 draw calls |

## 6. Setup — Blender MCP (Windows) — installed 2026-12-09
1. Install Blender (4.x+).
2. `winget install astral-sh.uv` (from a **non-admin** PowerShell — admin context fails for user-scope packages)
3. Open Blender once (creates the user add-ons folder), then `uvx mcp-for-blender install-addon`; enable it in Preferences → Add-ons
4. `claude mcp add blender --scope user -e DISABLE_TELEMETRY=true -- "<full path to uvx.exe>" mcp-for-blender` (user scope; full uvx path because Claude may not see the winget PATH)
5. In Blender press N → **MCP for Blender** tab → start the server. Start a **new** Claude session afterwards (MCP tools load at session start).

## 7. Acceptance criteria
- [x] Stage 1 missile (Mk1 Dart, 1 372 tris) and launcher (Launcher 01, 2 230 tris) designed in Blender, within budget. Sources: `assets-src/blender/`.
- [ ] Every non-original asset listed in `assets/CREDITS.md`.

## 8. Open questions
- Exact Tripo MCP setup and AI-vendor content policies on weapons (unverified).

## Changelog
- 2026-12-14 — Added compressed island assets. See the [Blender sources](../../assets-src/blender/README.md) for regeneration instructions.
- 2026-12-09 — created from Stage 0 research
- 2026-12-09 — first models shipped: one shared 64×64 `palette` swatch material (nearest filtering); scripts in `assets-src/blender/` rebuild + export. `gltf-transform` step not needed yet (GLBs 93 KB / 142 KB).
- 2026-12-09 — user decision: all models (incl. player missiles) are properly designed in Blender, not built from code primitives. Blender required from Stage 1.
- 2026-12-11 — terrain shape from Blender, Poly Haven CC0 terrain textures (credits in `assets/CREDITS.md`), effects fully in code
- 2026-12-12 — vegetation: textures painted procedurally inside the Blender build script (numpy → PNG, no downloads), stand-in cards rendered with Cycles; scripts run headless (`blender --background --factory-startup --python-expr …`) when the MCP add-on is not connected; vertex-colour attributes exported by name (`export_vertex_color="NAME"`). See [vegetation](vegetation.md).
