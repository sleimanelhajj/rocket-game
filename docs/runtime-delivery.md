# Campaign runtime assets

See [the current delivery contract](specs/performance.md). The Vite build emits one texture resolution per map and one gzip pack per model or binary fallback field. The loader retries a failed pack once and uses the bundled JavaScript decoder when native decompression is unavailable. Campaign fleet and launcher packs share the startup preload with the island contact field. The optional introduction uses a fingerprinted URL.

After building, measure all production files including HTML and scripts with `(Get-ChildItem dist -Recurse -File | Measure-Object Length -Sum).Sum`. Keep the sum below 50,000,000 bytes.

## Opening broadcast

Follow the [opening film](specs/opening-film.md) and [score](specs/broadcast-audio.md) workflows. Render 432 frames at 24 fps. The browser requests the 4,663,305-byte WebM on first Play or manual replay. The city geometry is one additional 278,217-byte pack, requested only near a district or in its workshop preview.

# Historical Phase 2.5 runtime assets

## Reproduction

The editable Blender files, source textures, original exports in `public/assets` and existing credit records stay in place. The [offline encoder](../scripts/build-runtime-assets.mjs) writes only `assets/runtime`. Run it after regenerating an export. The normal build uses the committed derivatives and requires neither encoder.

```powershell
npm install --prefix <tools> meshoptimizer@1.2.0 sharp@0.35.6
node scripts/build-runtime-assets.mjs <tools>
npm run build
```

Each row below counts a distinct file once. Transfer numbers are encoded payload sizes before HTTP headers. They exclude code, styles, workers, HTML, retries and raw fallbacks. A browser can request fewer layers depending on quality and the route. These are build inventories rather than timings.

## Models

| Export | Primitives | Triangles | Source bytes | Previous transfer | New transfer |
| --- | ---: | ---: | ---: | ---: | ---: |
| wx17-start | 26 | 190,296 | 3,775,032 | 1,889,341 | 1,889,341 |
| launcher-01 | 22 | 24,750 | 1,396,088 | 267,421 | 178,836 |
| range-apron | 8 | 15,240 | 720,148 | 720,148 | 100,537 |
| course-01 | 9 | 59,751 | 3,730,124 | 701,918 | 472,231 |
| civilian-01 | 18 | 80,380 | 6,848,612 | 1,097,600 | 817,974 |
| vegetation-preview | 16 | 1,872 | 566,152 | 505,781 | 229,133 |
| vegetation-02 | 64 | 63,024 | 11,477,568 | 10,165,289 | 4,515,902 |
| tomahawk | 26 | 190,296 | 49,755,572 | unused | omitted |
| vegetation-01 | 16 | 8,078 | 747,692 | unused | omitted |
| scatter-01 | 5 | 224 | 21,072 | unused | omitted |

The first model already uses Meshopt and WebP. The other six active models use the existing Three.js decoder and gzip transport. The [decoder regression](../src/render/environment/packed-model.test.ts) checks all 137 primitives against the source, including shared indices. Positions, triangle order, colours, wind weights and UVs are lossless. Normals use 12-bit octahedral encoding with maximum component error below 0.001. The woodland encoder checks all cutout alpha values byte for byte. Its opaque 1024 px bark and rock maps become 768 px WebPs. The high and ultra presets share these models.

## Texture budgets

| Group | Before | High | Medium |
| --- | ---: | ---: | ---: |
| Highland maps including both previews | 25,006,664 | 25,006,664 | 25,006,664 |
| Rural maps | 12,480,704 | 5,221,774 | 2,904,330 |
| Hero upgrades | 6,371,106 | 4,596,020 | 1,716,668 |
| Concrete | 4,441,340 | 3,784,756 | 2,105,946 |
| Plume sheet | 2,419,718 | 2,419,718 | 2,419,718 |
| Canopy | 293,980 | 293,980 | 293,980 |
| **Models, textures and four island files with identical coverage** | **67,354,225** | **50,520,081** | **43,644,475** |

High retains 4K hero colour and normal maps with 2K ORM. Medium uses 2K throughout. The village atlas and road strips are 2048² and 768 × 1536 on High, 1536² and 512 × 1024 on Medium. Concrete uses a 1024² wear map, with aggregate and relief at 2048² on High and 1536² on Medium. Ultra selects the full standalone maps. Low shares Medium variants where requested. The tier applies to subsequent loads. Changing the preset does not force a refetch of every resident map.

At four bytes per texel with a full mip chain, the unique rural, hero refinement and apron images together account for approximately 528 MiB before, 340 MiB on High and 145 MiB on Medium. This estimate excludes duplicate bindings, transient buffers, fallback maps and all other scene resources. WebP reduces transfer bytes. The GPU savings come from dimensions. KTX2 was not introduced in this pass. Terrain panels still need CPU unpacking into arrays, while the resized standalone maps work with both existing backend paths without an additional transcoder or format fallback.

## Delivery

The [Vite plugin](../scripts/runtime-delivery.ts) only emits active assets and their fallbacks. It fingerprints the actual bytes of each file independently, including gzip files. Raw variants support missing or broken gzip streams. [Vercel rules](../vercel.json) make hashed assets immutable for a year and revalidate the HTML. Local preview uses the same immutable asset header. The HTML preloads only the 844,891-byte contact field and two packed startup models, totalling 2,913,068 bytes. The compressed models inflate as the network stream arrives.

The menu can use preview trees and terrain. Full woodland, highland refinements, apron scans and the plume sheet wait for the application to release optional downloads. Three.js resolves textures through the default loading manager. Fetch requests resolve the same manifest explicitly. See the [environment review](highland-environment.md) for delayed-transfer checks, source rights and the deterministic terrain contract.

## Release forest and terrain

Build the checked-in compact scans offline using `python scripts/pack-terrain.py` with Pillow. The Vite release loads vegetation-01 once and uses half-resolution nonstarter scans. The dev server retains the full highland layers and vegetation preview upgrade. Check the [production measurements](specs/performance.md) after any pack change.
