# Startup resource hints

Status — Implemented and checked in production HTML.

Owner files — `scripts/runtime-delivery.ts`, `src/core/runtime-delivery.test.ts`.

The [portable campaign build](performance.md) starts the app through a dynamic import so the landing screen can offer Retry if loading fails. Keep that import and Vite's stylesheet handling intact.

For production HTML, discover the game app from the entry's direct dynamic imports. Add a module preload for its emitted file and each transitive static dependency. Preload their styles as styles, leaving Vite responsible for attaching the stylesheet and reporting errors. Use anonymous CORS to match the actual requests. Reuse the output bundle's fingerprinted names, preserve the configured relative base and emit each URL once. Leave the existing contact field and vehicle model hints in place.

Exclude later dynamic imports such as Rapier, workers, films and other optional resources. With no bundle or no separate app chunk, leave the built-in links alone. Development and preview must remain usable.

Verify with `src/core/runtime-delivery.test.ts` and inspect a production build in a scratch directory. Check the emitted links against the files, including the absence of deferred modules, and confirm that the entry still handles a failed app import.

## Changelog

- 2026-12-19 — Added relative resource hints for the app, Three core and renderer modules and the app style. The production page has seven startup links. Optional features stay deferred.
