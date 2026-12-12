# 3D Models & MCP Tooling: Research and Recommendation

**Project:** Missile game (original IP), Three.js, desktop and mobile browsers, stylized low-poly
**Date:** 2026-12-09
**Scope:** How to design and produce missiles, launchers, terrain props, buildings, ships, a submarine, SAM/AA units, radar and effects, using tooling that an AI coding agent (Claude Code, on Windows) can drive.

> Status of facts: pricing, free tiers and license terms for AI generators change often, and several sources disagreed. Items marked **(verify)** come from third-party or conflicting sources. Read the vendor's current Terms before you ship anything made with that vendor.

---

## TL;DR

1. **Build procedurally in code:** the player missiles (every era and upgrade variant), projectiles, SAM rounds, radar dishes, and simple launchers. Missiles are lathe shapes plus fins. A parametric `buildMissile(spec)` gives unlimited variants for close to zero bytes, with no licensing risk.
2. **Use CC0 asset kits** for the world: buildings, terrain props, trees, rocks, vehicles and ships (Kenney, Quaternius, Poly Pizza CC0-only, ambientCG textures). Restyle them to one shared palette.
3. **Link one MCP first: Blender MCP (`mcp-for-blender`, from ahujasid).** It is free and runs locally. It lets the agent model, inspect (viewport screenshots) and export GLB in Blender, and it already includes Poly Haven, **Poly Pizza (low-poly)** and Sketchfab search/import, with optional AI generators (Hyper3D Rodin, Hunyuan3D, Meshy, Tripo).
4. **Use AI text-to-3D or image-to-3D only for gaps** (for example a stylized submarine or an AA gun), then run decimate/remesh in Blender. AI meshes are rarely clean low-poly. Prefer a paid tier with clear commercial terms for anything you ship.
5. **Optimize every GLB** with `gltf-transform` (meshopt, dedup, prune, instance, palette textures). Budget roughly 50–100 draw calls and about 100–150k on-screen triangles on mobile.

---

## 1. MCP servers for creating or fetching 3D assets

### 1.1 Comparison table

| MCP | What it does | Cost / free tier | License of outputs | Maturity | Low-poly game fit |
|---|---|---|---|---|---|
| **Blender MCP** (`mcp-for-blender`, formerly `blender-mcp`, ahujasid) | Two-way socket to Blender: create and modify objects and materials, run arbitrary Blender Python, viewport/camera/wireframe screenshots. Imports from Poly Haven, Sketchfab and **Poly Pizza**. Optional AI generation via Hyper3D Rodin, Hunyuan3D, Meshy, Tripo; images via fal.ai | **Free** (server code is GPL-3.0 since v2.4.0). Third-party generators bill on their own accounts; an optional "premium" lets you skip your own keys | Your own modeling: yours. Imports: the source asset's license. AI: the generator's terms | Most popular 3D MCP; actively developed; renamed package in 2026 | **Excellent.** The agent can model clean low-poly by script, decimate, fix pivots and scale, and export GLB |
| **Meshy MCP** (official, remote `https://mcp.meshy.ai/mcp`; also `meshy-dev/meshy-mcp-server`, MIT) | Text/image-to-3D, AI texturing, remesh (target poly count), export GLB/FBX/OBJ/USDZ/STL | Free plan: **100 credits/month** (image-to-3D about 20 credits, so roughly 5 models/month; remesh 0 credits). Sign-in works on any plan. 2K/4K "Ultra" geometry is paid | **Free: CC BY 4.0** (commercial use allowed **with attribution**). Paid: you own outputs (verify current ToS) | Official and current. Note: `lowpoly` model retires 2026-10-30 and `meshy-7` retires 2026-12-31, so expect model churn | Good for one-off props. Needs remesh/decimate; topology and UVs are messy |
| **Tripo MCP** (official "Tripo Studio MCP": HTTP + OAuth; older `VAST-AI-Research/tripo-mcp` is alpha and Blender-only) | Text/image-to-3D, **`tripo_smart_low_poly_model`** (low-poly retopology), export | Free credits exist; Pro about $19.90/mo for 3,000 credits (verify) | **Conflicting:** Tripo pricing labels Free as "Public models, Non-Commercial"; some Tripo blog posts say CC BY 4.0. **Treat free output as non-commercial.** Paid plans include commercial use | Official Studio MCP is newer; requires a personal Tripo Studio account | **Best of the AI generators for low-poly** thanks to smart low-poly retopology |
| **Hyper3D Rodin** (built into Blender MCP; also on fal.ai) | High-quality text/image-to-3D | Blender MCP ships a free **trial key** (main-site mode, limits not published). fal.ai about $0.40 per generation. Hyper3D site: small signup credits, Business tier for API (verify) | Several sources say outputs are commercially usable; one competitor source disagrees (verify) | Mature generator | Quality is high but meshes are dense and realistic. Needs heavy decimation for a stylized look |
| **Hunyuan3D** (Tencent; via Blender MCP, Tencent Cloud API, or self-hosted 2.x weights) | Open-weight image/text-to-3D | Self-host is free but needs a large GPU. Cloud API is paid | **Tencent Hunyuan 3D Community License: the Territory *excludes the EU, UK and South Korea*.** Products with more than 1M MAU need a separate license. Not OSI open source | Mature weights | **Avoid if you or your players are in the EU/UK/KR.** Legally risky for a public web game |
| **Sketchfab MCPs** (`sketchfab-mcp-server` on npm, `sketchfab-mcp` on PyPI; also built into Blender MCP) | Search and download downloadable models (glTF/GLB) with an API token | Free (Sketchfab account + API token) | **Per-model license** (CC0, CC BY, CC BY-SA, CC BY-NC, ...). Must be checked on every model | Community servers. **Platform risk:** Sketchfab is migrating to Epic's Fab. Its Download API was promised to work until Fab has an equivalent; 2026 status unconfirmed | Mixed. Lots of military and naval content, but quality and poly counts vary widely; many CC BY-NC or "NoAI" models |
| **Poly Pizza MCPs** (e.g. `matthewhallcom/polypizza-mcp`; also built into Blender MCP) | Search low-poly models (10k+) via API key (`X-Auth-Token`) | Free account + API key | Per-model: **CC0 or CC BY** mostly; some NC/SA/ND variants. Filter to CC0 / CC BY | Community | **Very good style match** (Kenney, Quaternius and Google Poly archive are all on it) |
| **Poly Haven** (built into Blender MCP; public API) | HDRIs, PBR textures, a few realistic models | Free | **CC0** | Stable | Good for HDRI sky/lighting and ground textures. Few stylized models |
| **Three.js / glTF MCPs** (e.g. `baryhuang/mcp-threejs`) | Mostly Sketchfab fetch or scene scaffolding | Free | N/A | Experimental | **Low value:** Claude Code can already write Three.js code and run the `gltf-transform` CLI directly. No MCP needed |

### 1.2 Takeaways

- **Only Blender MCP is both free and output-agnostic.** Whatever the agent models in Blender belongs to you. It is also the hub for the other sources (Poly Pizza, Poly Haven, Sketchfab, Rodin, Hunyuan, Meshy, Tripo), so you avoid configuring five separate MCPs.
- **AI generators' free tiers are not "free to ship":** Meshy free means CC BY with attribution required, and Tripo free is probably non-commercial. Hunyuan3D is geographically excluded in the EU, UK and South Korea.
- AI generators produce **realistic, dense, triangulated meshes with baked textures**. For a stylized flat-shaded look you usually spend more time cleaning them up than you would modeling the simple shapes yourself. Use them for complex silhouettes (submarine sail, ship superstructure, AA gun mount) as a **base mesh** that you then simplify.

---

## 2. Free asset libraries (game-friendly licenses)

| Library | License | Format | Relevant content for this game | Notes |
|---|---|---|---|---|
| **Kenney** (kenney.nl) | **CC0** | GLB/glTF, FBX, OBJ (most 3D kits) | **Space Kit** (150+ models: rockets, turrets, hangars, radar-like structures), **Tower Defense Kit** (140–160+: turrets, cannons, ballista, terrain tiles; good for AA guns), **City Kits** (suburban, commercial, industrial; facility buildings), **Watercraft Kit** and **Pirate Kit** (boats, docks, water tiles), Car Kit, Nature Kit | Best single style anchor. Consistent, clean, flat-colored, tiny. Modern military content is thin, so restyle sci-fi turrets as SAMs |
| **Quaternius** (quaternius.com, also itch.io and OpenGameArt) | **CC0** | FBX, OBJ, glTF, .blend | **LowPoly Ship Pack** (battleship, cruise ship, etc.), **Spaceships** packs, Ultimate Space Kit (90+), steampunk turrets, nature packs, buildings, modular kits | Excellent quality. No modern military pack found, but the ship pack is directly useful |
| **Poly Pizza** (poly.pizza) | Mostly **CC0 / CC BY 4.0** (check each model) | GLB | Large low-poly catalog that mirrors Kenney and Quaternius plus the old Google Poly archive: **tanks, jets, warships, missiles, rockets, radar dishes, factories** | Search with a license filter. Keep an attribution file for CC BY items |
| **Poly Haven** (polyhaven.com) | **CC0** | glTF, .blend, HDRI EXR/HDR | HDRI skies (time-of-day per era/level), ground/rock/concrete textures | Realistic style. Use for lighting and the sky, not props |
| **ambientCG** (ambientcg.com) | **CC0** | PNG/JPG PBR sets | Terrain, concrete, metal, camo-like textures if needed | Downscale to 256–512 px and compress to KTX2 for mobile |
| **OpenGameArt** | Mixed (filter **CC0**) | Various | CC0 low-poly *missile launcher tank*, *low-poly tank assets*; Quaternius mirrors | Quality varies. Always check the license per item |
| **Sketchfab** (license filter: Downloadable + CC0 / CC BY) | Per model | glTF/GLB | The largest pool of submarines, destroyers, SAM systems (S-300-style, Patriot-style), radar | Avoid NC, ND and "NoAI" models. Watch for real-world trademark/branding. Uncertain long-term availability after the Fab migration |
| **Paid fallback** (CGTrader, Unity Asset Store, itch.io) | Royalty-free (not CC0) | Various | Low-poly warship, submarine and military vehicle packs ($10–40) | Check whether the EULA allows web distribution as embedded files (raw GLB is downloadable from the browser) |

**Coverage map for our asset list:**

| Need | First choice | Fallback |
|---|---|---|
| Player missiles (all eras, upgrades) | **Procedural (code)** | Blender MCP script |
| Launcher (rail, TEL truck, silo, VLS cell) | Procedural / Blender MCP | Kenney Space/Tower Defense parts |
| Terrain, rocks, trees | Kenney Nature Kit, Quaternius nature | Procedural heightmap + instanced props |
| Facilities (bunker, hangar, factory, fuel tanks, radar station) | Kenney City/Industrial/Space kits | Poly Pizza CC0, Blender MCP |
| Ships (patrol boat, destroyer, carrier) | Quaternius Ship Pack, Kenney Watercraft | Poly Pizza CC0; AI base mesh + cleanup |
| Submarine | Blender MCP (simple: capsule hull + sail + planes) | Poly Pizza / Sketchfab CC0; Tripo smart low-poly |
| SAM launcher, AA gun, radar | Kenney Tower Defense / Space turrets, restyled | Blender MCP; Poly Pizza |
| Effects (smoke trail, explosion, flak, water splash) | **Code:** particles / instanced sprites / shaders | Kenney Particle Pack (CC0 2D sprites) |

---

## 3. Procedural modeling in code (Three.js)

**Recommendation:** generate the **player missile family** procedurally. Also consider procedural generation for enemy interceptor missiles, flak bursts, radar dishes and simple launch rails.

### 3.1 Sketch

```ts
type MissileSpec = {
  era: 'v1'|'v2'|'coldwar'|'modern'|'hypersonic';
  length: number;          // meters, e.g. 5.0
  radius: number;          // e.g. 0.25
  nose: 'ogive'|'cone'|'blunt';
  bodyProfile: [number, number][];   // (y, r) points for LatheGeometry
  fins: { count: 3|4; rows: { z: number; span: number; chord: number; sweep: number }[] };
  wings?: boolean;          // V-1 / cruise-missile style
  boosterStages?: number;
  palette: { body: string; stripe: string; nose: string };
  radialSegments: 6|8|12;   // low-poly faceting
};
// buildMissile(spec): LatheGeometry (body+nose) + ExtrudeGeometry (fins, mirrored by count)
//  -> mergeGeometries -> one mesh, one palette material, flatShading:true
//  -> pivot at the center of mass, nose toward +Z
```

### 3.2 Pros and cons

| Pros | Cons |
|---|---|
| Near-zero download size; unlimited variants (eras, upgrade tiers, skins) from data | Organic or complex shapes (ships, sub, buildings) are tedious in code |
| Upgrades can *visually* map to stats (longer body means more fuel, bigger fins mean more agility) | Artists cannot tweak it in a DCC tool (mitigate: export the result as GLB via `GLTFExporter` for review) |
| No licensing or AI-ToS risk; 100% original IP | Need care for normals and flat shading, and for merging into one draw call |
| The AI agent writes it very well: it is just TypeScript, and the agent can unit-test dimensions | Bevels and detail are harder; keep the style intentionally simple |
| Consistent style and scale guaranteed | — |

**Hybrid trick:** write the same generator as a Blender Python script (driven by Blender MCP) for the assets you want baked to GLB. The specs live in one JSON file used by both.

---

## 4. Production pipeline

### 4.1 Flow

```
Source (procedural JS | Blender MCP modeling | CC0 kit | AI base mesh)
  -> Blender: clean, apply transforms, set origin, scale to meters, assign palette material
  -> Export glTF Binary (.glb): +Y up, apply modifiers, no cameras/lights, selected objects only
  -> gltf-transform: dedup, prune, weld, instance, (simplify), meshopt, texture compress
  -> /public/models/<category>/<name>.glb   (+ entry in assets manifest with license/source)
  -> Three.js GLTFLoader + MeshoptDecoder (+ KTX2Loader if KTX2 used)
```

### 4.2 Conventions

| Topic | Convention |
|---|---|
| Units | **1 unit = 1 meter.** Real-ish scale, with gameplay exaggeration allowed (e.g. missiles ×1.5) but documented |
| Up axis | glTF/Three.js **+Y up**. The Blender exporter converts Z-up automatically ("+Y Up" option on) |
| Forward | **+Z forward** for all vehicles and missiles in the GLB. `Object3D.lookAt()` points a non-camera object's +Z at the target, so steering code stays trivial. In Blender, model the nose toward **−Y** (it becomes +Z after export) |
| Pivot / origin | Missiles: center of mass. Vehicles and buildings: ground contact at the center of the base. Turrets: separate child nodes (`turret`, `barrel`, `radar_dish`) with pivots on their rotation axes |
| Naming | Files `kebab-case`: `missile-coldwar-sam.glb`, `ship-destroyer-a.glb`. Nodes `snake_case` with roles: `hull`, `turret`, `barrel_l`, `muzzle_socket`, `exhaust_socket`, `lod1` |
| Sockets | Empty nodes for VFX and attachments: `exhaust_socket`, `muzzle_socket`, `smoke_socket` |
| Materials | **One shared palette texture** (e.g. 128–256 px color-swatch atlas, UVs snapped to swatches) or plain `baseColorFactor` materials. MeshStandard or MeshLambert/Toon in-engine |
| Shading | Flat shading / hard edges. Avoid normal maps on mobile |
| Transforms | Apply rotation and scale before export (no negative scales) |
| Metadata | `assets/manifest.json`: `{name, file, source, author, license, url, attributionRequired}` |

### 4.3 gltf-transform commands

Install (dev dependency in the repo, so the agent can run it):

```bash
npm i -D @gltf-transform/cli
```

Typical commands:

```bash
# All-in-one (current default geometry compression is meshopt; check `optimize -h` for your version)
npx gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 512

# Explicit steps when you need control
npx gltf-transform dedup in.glb t1.glb
npx gltf-transform prune t1.glb t2.glb
npx gltf-transform weld t2.glb t3.glb
npx gltf-transform instance t3.glb t4.glb          # repeated meshes -> EXT_mesh_gpu_instancing
npx gltf-transform simplify t4.glb t5.glb --ratio 0.5 --error 0.001   # LOD generation
npx gltf-transform meshopt t5.glb out.glb

# KTX2 (GPU-compressed textures; needs KTX-Software `toktx` on PATH)
npx gltf-transform etc1s in.glb out.glb            # small, color/albedo
npx gltf-transform uastc in.glb out.glb            # higher quality, larger
```

- **Meshopt over Draco** for web games: faster decode, also compresses animation, and three.js ships `MeshoptDecoder`. Draco is only worth it for very dense meshes.
- **KTX2** matters only if you use real textures (terrain, ambientCG). Palette atlases at 128–256 px can stay PNG/WebP.
- Use `gltf-transform inspect file.glb` in CI or by the agent to enforce budgets (see table below).

### 4.4 Mobile budgets (starting points; profile on real devices)

| Asset class | Triangles (LOD0) | LOD1 / LOD2 | Textures | GLB size target | Notes |
|---|---|---|---|---|---|
| Player missile | 300–1,500 | 300 / — | palette 128 px | procedural (0 KB) or < 30 KB | Close to camera always; 8–12 radial segments |
| Enemy missile / interceptor | 100–400 | — | palette | < 15 KB | **InstancedMesh** for salvoes |
| Launcher (TEL, silo, rail) | 800–3,000 | 40% / 10% | palette | < 80 KB | |
| SAM launcher / AA gun / radar | 500–2,500 | 40% / 10% | palette | < 60 KB | Separate turret/barrel/dish nodes for animation |
| Building / facility | 200–2,000 | 40% / box impostor | palette (+ 1 shared 256 px detail) | < 60 KB | Instance repeated buildings |
| Small ship / patrol boat | 800–2,500 | 40% / 10% | palette | < 80 KB | |
| Large ship (destroyer, carrier) | 3,000–8,000 | 40% / 10% | palette | < 200 KB | |
| Submarine | 1,000–3,000 | 40% / 10% | palette | < 80 KB | Surfaced and submerged (shader fade) |
| Terrain props (tree, rock, crate) | 30–400 | — | palette | < 20 KB | Always instanced |
| Terrain chunk | 2k–8k per chunk | lower grid | 512 px KTX2 or vertex colors | — | Heightmap generated in code |
| VFX | sprites / particles | — | 1 atlas 512 px | — | GPU particles; additive blending; cap counts on mobile |
| **Per-frame totals (mobile)** | **≤ 100–150k tris** | | **≤ 32–64 MB GPU texture memory** | **Initial download ≤ 5 MB** | **≤ 50–100 draw calls** |

### 4.5 LODs

- Generate with `gltf-transform simplify` (or Blender Decimate via MCP) at about 40% and 10%, stored either as nodes `lod0/lod1/lod2` in one GLB or as separate files. Build a `THREE.LOD` at load time.
- For low-poly assets under 500 triangles, skip LOD and rely on instancing and frustum culling.
- Prefer **draw-call reduction** (merge static meshes per material, InstancedMesh, one palette material) over polygon shaving. On mobile web, draw calls are usually the bottleneck.

---

## 5. Recommended approach

| Layer | Approach | Why |
|---|---|---|
| Player missiles and upgrades | **Procedural TypeScript generator** (`src/gfx/missileFactory.ts`) driven by era/upgrade data | Unlimited variants, 0 KB, original, agent-friendly |
| Enemy projectiles, flak, smoke trails, explosions | **Code** (InstancedMesh, particles, simple shaders) | Performance and style control |
| World kit (buildings, nature, ships, generic turrets) | **CC0 kits** (Kenney first for style anchor, then Quaternius, Poly Pizza CC0) recolored to our palette in Blender | Fast, free, legally clean |
| Bespoke military units (SAM TEL, radar truck, AA gun, submarine, VLS destroyer) | **Agent models in Blender via Blender MCP** (Python, primitives, bevel, decimate) and exports GLB; screenshots for review | Original IP, exact budget control |
| Gaps that are hard to model | **AI generator as base mesh** (Tripo smart low-poly or Meshy plus remesh) on a **paid plan**, cleaned up in Blender | Speed, with commercial rights |
| Optimization | `gltf-transform` scripts in `package.json` (`npm run assets:build`) | Reproducible; agent can run and check budgets |

### 5.1 The single best free MCP to link first: **Blender MCP (`mcp-for-blender`)**

**Why:** free, local, no vendor lock-in, and outputs are yours. It gives the agent eyes (viewport screenshots) and hands (bpy) in a real DCC, and already includes Poly Pizza, Poly Haven and Sketchfab import. You can enable AI generators later without adding another MCP.

### 5.2 Setup steps (Windows, Claude Code)

> Do these yourself. Nothing has been installed as part of this research.

1. **Install Blender** 4.x or 5.x (needs ≥ 3.0) from blender.org.
2. **Install uv** (the Python tool runner):
   ```powershell
   winget install --id=astral-sh.uv -e
   ```
   Open a **new** terminal and check: `uvx --version`.
3. **Install the Blender add-on:**
   ```powershell
   uvx mcp-for-blender install-addon
   ```
   (Legacy alternative: download `addon.py` from the GitHub repo, then Blender > Edit > Preferences > Add-ons > Install..., and enable "Blender MCP".)
   If Windows Smart App Control blocks the launcher: `py -m pip install mcp-for-blender` then `py -m blender_mcp install-addon`.
4. **In Blender:** press `N` in the 3D viewport, open the **MCP for Blender** sidebar tab, tick the integrations you want (Poly Haven, Poly Pizza, Sketchfab; leave AI generators off initially), and click **Start/Connect MCP server** (listens on `localhost:9876`).
5. **Register with Claude Code** (project scope, so the whole repo uses it; telemetry off):
   ```powershell
   claude mcp add blender --scope project -e DISABLE_TELEMETRY=true -e BLENDER_MCP_SAFE_MODE=1 -- uvx mcp-for-blender
   ```
   If you get `spawn uvx ENOENT`, use the full path from `where uvx`, or wrap the command as `cmd /c uvx mcp-for-blender`.
6. **Verify:** in Claude Code run `/mcp` (should show `blender` connected), then ask "take a viewport screenshot of the Blender scene."
7. **Optional keys** (later): Sketchfab API token in the add-on panel; Poly Pizza API key; Hyper3D/Meshy/Tripo keys only after you pick a paid plan.
8. **Rules for the agent** (put them in CLAUDE.md): save the .blend before `execute_blender_code`; export only to `assets/src/`; always apply transforms; follow the conventions in section 4.2; log each imported asset's license in `assets/manifest.json`.

**Second MCP, only if needed:** Meshy remote MCP (`claude mcp add -s user --transport http meshy https://mcp.meshy.ai/mcp`, then `/mcp` > Authenticate) or the official Tripo Studio MCP (HTTP + OAuth; see Tripo's MCP guide). Prefer Tripo for its smart low-poly tool, but only on a commercial plan.

---

## 6. Risks and mitigations

| Risk | Detail | Mitigation |
|---|---|---|
| **AI generator ToS: commercial rights** | Meshy free = CC BY 4.0 (attribution). Tripo free = likely non-commercial (sources conflict). Rodin free-tier rights are disputed | Use paid tiers for shipped assets; save a copy of the ToS version and date with each generation in the manifest |
| **Hunyuan3D territory exclusion** | Community license excludes the **EU, UK, South Korea**; separate license needed above 1M MAU | Do not use Hunyuan3D for a publicly distributed web game |
| **Copyrightability of AI output** | Purely AI-generated assets may not be protectable by copyright in some jurisdictions (e.g. US Copyright Office position), so competitors could reuse them | Keep hero assets (player missiles, signature units) human/agent-authored or substantially edited |
| **AI content policies on weapons** | Generator usage policies may restrict weapon or military content (not verified per vendor) | Check each vendor's acceptable-use policy. Stylized, fictional designs lower the risk |
| **Real-world likeness / trademarks** | Copying real missile systems, markings, ship names or national insignia closely can raise trademark or export-sensitivity concerns, and store-review issues | Use fictional factions, generic silhouettes "inspired by" eras, no real insignia or unit names |
| **CC BY / per-model licenses** | Sketchfab and Poly Pizza mix CC0, CC BY, NC, ND, SA and "NoAI" | Filter to CC0 / CC BY; keep a credits screen generated from `manifest.json`; reject NC/ND/SA |
| **Web distribution of paid assets** | GLBs are downloadable from the browser; some EULAs forbid "easily extractable" distribution | Prefer CC0; read EULAs for paid packs |
| **Sketchfab platform change** | Migrating to Fab; non-CC-BY free licenses are not migrated; API future uncertain | Download and vendor needed models now; record source URLs |
| **Blender MCP security** | `execute_blender_code` runs arbitrary Python; the socket has no authentication | Keep it on localhost, enable safe mode, save work, don't expose port 9876 |
| **Style inconsistency** | Mixing kits and AI looks patchy | One palette texture, one material model, flat shading, the same bevel/edge rules; recolor everything in Blender |
| **Vendor churn** | Meshy retired `lowpoly` (Oct 2026) and `meshy-7` (Dec 2026); package renames (blender-mcp to mcp-for-blender) | Pin versions; keep source .blend files in repo (Git LFS) so assets don't depend on a service |

---

## 7. Suggested next actions

1. Install Blender MCP (section 5.2) and connect it to Claude Code.
2. Define the palette (8–16 swatches per era) and `MissileSpec` JSON. Implement `missileFactory.ts` with 5 era presets.
3. Download Kenney Space, Tower Defense, City/Industrial, Nature and Watercraft kits plus the Quaternius Ship Pack; build a recolor-and-export Blender script.
4. Add `assets:build` (gltf-transform) and `assets:check` (budget check via `inspect`) npm scripts.
5. Have the agent model the SAM TEL, radar, AA gun and submarine in Blender via MCP. Review screenshots and iterate.
6. Decide whether any gap justifies a paid AI generator plan.

---

## Sources

**MCP servers / tools**
- Blender MCP repo and README: https://github.com/ahujasid/blender-mcp · https://raw.githubusercontent.com/ahujasid/blender-mcp/HEAD/README.md
- PyPI blender-mcp (rename note): https://pypi.org/project/blender-mcp/
- Blender MCP on Cursor/Windows (ENOENT tips): https://forum.cursor.com/t/how-to-make-blender-mcp-work-with-cursor-on-windows-11/68139
- Meshy remote MCP docs: https://docs.meshy.ai/en/api/remote-mcp
- Meshy MCP server repo: https://github.com/meshy-dev/meshy-mcp-server
- Meshy pricing and credits: https://docs.meshy.ai/webapp/pricing · https://meshy.ai/pricing
- Tripo MCP (official guide): https://www.tripo3d.ai/product-doc/mcp/mcp-guide
- Tripo MCP (VAST-AI-Research, alpha): https://github.com/VAST-AI-Research/tripo-mcp
- Tripo commercial-use help: https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially
- Tripo licensing blog (conflicting free-tier claims): https://www.tripo3d.ai/blog/commercial-use-ai-3d-models
- Hyper3D Rodin pricing: https://hyper3d.ai/pricing · fal.ai Rodin: https://fal.ai/models/fal-ai/hyper3d/rodin/llms.txt
- Rodin pricing analysis (third party): https://www.costbench.com/software/ai-3d-generation/rodin-hyper3d/
- Hunyuan3D-2 license: https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE
- Hunyuan3D-2.1 model card: https://www.huggingface.co/tencent/Hunyuan3D-2.1/blob/main/README.md
- Hunyuan3D license summary: https://deepwiki.com/Tencent/Hunyuan3D-2/9-license-and-terms
- Sketchfab MCP (npm): https://npmjs.com/package/sketchfab-mcp-server · (PyPI): https://pypi.org/project/sketchfab-mcp
- mcp-threejs: https://github.com/baryhuang/mcp-threejs
- Poly Pizza MCP: https://lobehub.com/en/mcp/matthewhallcom-polypizza-mcp
- Poly Pizza API notes: https://tessl.io/registry/skills/github/jasonkneen/tiny-world-builder/poly-pizza-api

**Asset libraries**
- Kenney Space Kit: https://kenney.nl/assets/space-kit · Pirate Kit: https://kenney.nl/assets/pirate-kit · all assets: https://kenney.nl/assets
- Kenney Watercraft Kit (OGA): https://opengameart.org/content/watercraft-kit
- Kenney bundles: https://kenney.itch.io/kenney-game-assets
- Quaternius Ultimate Space Kit: https://quaternius.com/packs/ultimatespacekit.html
- Quaternius LowPoly Ship Pack: https://opengameart.org/content/lowpoly-ship-pack
- Quaternius CC0 collection: https://opengameart.org/content/all-cc0-uploader-quaternius
- Quaternius LowPoly Spaceships: https://quaternius.itch.io/lowpoly-spaceships
- Poly Pizza: https://poly.pizza
- Poly Haven license: https://www.polyhaven.com/license
- ambientCG: https://ambientcg.com
- OGA CC0 missile launcher tank: https://opengameart.org/content/missile-launcher-tank · low-poly tank assets: https://opengameart.org/content/low-poly-tank-assets
- Sketchfab to Fab migration: https://sketchfab.com/blogs/community/sketchfab-update-what-you-need-to-know-now-that-fabs-live/ · https://dev.epicgames.com/documentation/fab/migrating-assets-to-fab

**Pipeline / performance**
- glTF Transform CLI: https://gltf-transform.dev/cli · npm: https://www.npmjs.com/package/@gltf-transform/cli
- glTF Transform changelog (meshopt default, simplify options): https://www.github.com/donmccurdy/glTF-Transform/blob/main/CHANGELOG.md
- Draw calls & instancing (three.js): https://jvinhit.github.io/blog/threejs-08-performance-and-instancing/
- Draw-call reduction with gltf-transform instance: https://discourse.threejs.org/t/expeditione-how-i-packed-an-interactive-3d-encyclopedia-into-1mb-and-9-draw-calls/90075
- Mobile budget discussion: https://discourse.threejs.org/t/three-scene-optimization-texture-size-calculation-in-gpu-compression-merge-meshes-what-the-limits/23972
- Mobile optimization case study: https://javascript.plainenglish.io/how-we-optimized-our-three-js-application-to-run-on-mobile-devices-4a3bc9e572f4
