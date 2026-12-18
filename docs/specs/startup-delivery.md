# Startup delivery

> **2026-12-18 · Implemented** · [Campaign contract](campaign-flight.md) takes precedence over earlier behaviour below. Use the current [portable delivery](performance.md) contract for the campaign. Retain an interactive returning menu while shaders compile. The campaign package omits the earlier WX-17 textures.
>
> Owner files include `src/game/{starter-surface,intro,app}.ts, src/core/runtime-assets.ts`.

## Phase 2.5

Preload the three content-addressed gameplay files alongside the module graph. Publish the real menu and workshop as soon as their stores and world exist. Display an island landscape captured from the game behind them until the first live frame. The status becomes a small progress indicator and failure restores the full retry panel. A menu interaction can finish before the 3D renderer is ready.

Give visual upgrades their own queue after the first render. Keep the full collision field, menu actions and saved settings independent of the refinements. See [runtime assets](../runtime-delivery.md) for texture sizes, packaging, compatibility and fallback decisions.

## Phase 2 change · 2026-12-15

[Environment delivery and coverage](../highland-environment.md#loading-and-coverage) describes the combined contact grid, starter textures, temporary overview, incremental model swaps and delayed patch retry. An environment material stays alive until asynchronous shader preparation has completed on both renderers.

A live cold load remained on the island status for more than two minutes while transferring a single 49,755,572-byte GLB. Boot the same geometry with a compact texture set and keep the editable master intact. Fetch only the two models, terrain data, settings and renderer on the critical path. Show real transferred bytes while requests are active. Bound stalled transfers and model decoding, using the existing fallback paths. Provide a retry action for startup failures.

After startup, load the 4K maps in the background. Replace the textures on the shared game material without replacing any live scene objects, animation state or geometry. A missing detail map must leave the startup artwork usable. The island renderer already supports deferred visual textures. The effect atlas also loads independently. Do not gate the first frame on these optional downloads.

Verify a cold load with late and failed visual assets, both render backends, and normal play through a result and retry. The fixed-step simulation, input handling and camera are unchanged.
