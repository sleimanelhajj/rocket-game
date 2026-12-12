# UI Kit (design tokens + reusable components)

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Depends on | [architecture](architecture.md), [coding-standards](coding-standards.md), [tech-stack](tech-stack.md) |
| Owner files | `src/ui/theme/**`, `src/ui/components/**`, `src/ui/index.ts` (UI barrel) |

## 1. Purpose
The single set of design tokens and Preact components every screen, HUD and debug panel is built from.
No screen creates ad-hoc styled buttons, panels, sliders etc. — it composes these components and extends
them via props. Visual identity: original **military / aerospace HUD** look — dark gunmetal surfaces,
amber primary accent, phosphor-green instrument text, chamfered (cut-corner) controls, uppercase
letter-spaced labels, monospaced tabular numbers. High contrast, readable on phones in landscape.

## 2. Behaviour (rules)
1. All colours, spacing, radii, font sizes, z-layers, durations and safe-area insets are CSS custom properties
   in `src/ui/theme/tokens.css`. Component CSS uses only `var(--…)` tokens (no raw hex/px except `0` / `1px` hairlines).
2. `src/ui/theme/index.ts` imports `tokens.css` + `base.css` once (done by the app shell).
3. Every interactive control has a hit area ≥ `--touch-target-min` (44 px); `lg` size uses `--touch-target-lg` (56 px).
4. Every interactive control shows a visible focus ring (`--color-focus`) on `:focus-visible`.
5. Components are controlled (value + onChange); they hold no app state.
6. Class names are BEM-like with the `ui-` prefix (`ui-btn`, `ui-btn--primary`). Extra `class` prop is appended.
7. Components are exported only through the barrel `src/ui/components/index.ts`.
8. `prefers-reduced-motion: reduce` disables transitions (`base.css`).

## 3. Parameters — design tokens (`tokens.css`)
| Group | Tokens | Value |
|---|---|---|
| Colour – surfaces | `--color-bg`, `--color-surface`, `--color-surface-raised`, `--color-scrim` | `#0a0e11`, `rgb(14 20 25 / 0.92)`, `#18232b`, `rgb(3 6 8 / 0.72)` |
| Colour – lines/text | `--color-border`, `--color-border-strong`, `--color-text`, `--color-text-muted`, `--color-text-inverse` | `#2b3a45`, `#4a6070`, `#eaf2f4`, `#93a8b3`, `#140e00` |
| Colour – accents | `--color-accent`, `--color-accent-hover`, `--color-hud`, `--color-hud-dim`, `--color-focus` | `#ffb000`, `#ffc640`, `#7dffb4`, `rgb(125 255 180 / 0.35)`, `#4dd2ff` |
| Colour – states | `--color-warning`, `--color-danger`, `--color-danger-hover`, `--color-disabled` | `#ffd23f`, `#ff4b3a`, `#ff6e60`, `#56656e` |
| Spacing | `--space-1 … --space-7` | 4, 8, 12, 16, 24, 32, 48 px |
| Radii | `--radius-sm`, `--radius-md`, `--radius-lg`, `--chamfer` | 2, 4, 8, 8 px |
| Font family | `--font-ui`, `--font-mono` | system-ui stack, ui-monospace stack |
| Font size | `--font-size-xs … --font-size-3xl`, `--font-size-hud-value` | 12, 14, 16, 20, 24, 32, 48 px, `clamp(20px, 4vw, 32px)` |
| Letter spacing | `--tracking-wide` | 0.12em |
| Touch | `--touch-target-min`, `--touch-target-lg` | 44 px, 56 px |
| Z layers | `--z-scene`, `--z-hud`, `--z-controls`, `--z-screen`, `--z-modal`, `--z-toast` | 0, 10, 20, 30, 40, 50 |
| Motion | `--duration-fast`, `--duration-base` | 120 ms, 200 ms |
| Safe area | `--safe-top/right/bottom/left` | `env(safe-area-inset-*, 0px)` |

## 4. Interfaces — components (`src/ui/components`)
| Component | Props (required **bold**) | Variants / states | Accessibility |
|---|---|---|---|
| `Button` | **children**, `variant`, `size`, `icon`, `iconEnd`, `fullWidth`, `disabled`, `type`, `onClick`, `class`, `aria-label`, `autoFocus` | variant `primary` (default) · `secondary` · `ghost` · `danger`; size `sm` · `md` (default) · `lg`; disabled | native `<button type="button">`; disabled blocks click |
| `IconButton` | **label**, **icon**, `variant` (default `ghost`), `size`, `disabled`, `onClick` | square, same variants/sizes | `aria-label={label}`, `title={label}` |
| `Panel` | **children**, `title`, `actions`, `variant` | `solid` (default) · `translucent` | `<section aria-labelledby>` when titled |
| `Modal` | **open**, **onClose**, **title**, **children**, `footer`, `closeOnBackdrop` (true), `showCloseButton` (true) | open / closed (renders nothing) | `role="dialog" aria-modal="true" aria-labelledby`; focus moves into dialog on open, Tab/Shift+Tab trapped, **Esc calls onClose**, focus restored on close |
| `Slider` | **label**, **value**, **min**, **max**, **onChange**, `step`, `formatValue`, `disabled`, `id` | disabled | native `<input type="range">` with `<label for>`; displays formatted value; onChange(number) on input |
| `Toggle` | **label**, **checked**, **onChange**, `disabled`, `description` | on / off / disabled | `<button role="switch" aria-checked>`; Space/Enter toggle (native button) |
| `SegmentedControl<T>` | **label**, **options** `{value,label}[]`, **value**, **onChange**, `disabled` | selected / unselected | `role="radiogroup"` + `role="radio" aria-checked`; roving tabindex; ←/→/↑/↓ move & select |
| `StatReadout` | **label**, **value** (string), `unit`, `tone`, `size`, `align` | tone `normal` · `warning` · `danger`; size `sm` · `md` · `lg` | label + value in `<div role="group" aria-label>`; tabular numbers |
| `Gauge` | **label**, **value** (0..1, clamped), `tone`, `orientation`, `showValue`, `valueText` | horizontal (default) / vertical; tones as above | `role="meter"` `aria-valuemin=0 aria-valuemax=100 aria-valuenow` (percent) |
| `Stack` / `Row` | **children**, `gap` (`none`/`xs`…`xl`), `align`, `justify`, `wrap`, `class` | vertical / horizontal flex | layout only |
| `Screen` | **children**, `title`, `backdrop` (`opaque` · `dim` · `none`), `align` (`center` · `start`), `class` | full viewport, safe-area padding, `z-index: --z-screen` | `<main>`-like region `role="region" aria-label={title}` |
| `Icon` set | `IconPlay`, `IconPause`, `IconSettings`, `IconRestart`, `IconClose`, `IconBack` | inline SVG, `currentColor` | `aria-hidden="true"` |

Helper: `cx(...classes)` joins truthy class names.

## 5. Rendering / Assets
Pure CSS + inline SVG icons; no images or web fonts (system fonts only, zero download cost).

## 6. Out of scope (this stage)
Native `<select>` dropdown (SegmentedControl covers ≤ 4 options), tooltips, toasts, tabs, theming switch, i18n.

## 7. Acceptance criteria
- [x] Button fires `onClick` when enabled, not when `disabled`; applies variant/size classes.
- [x] IconButton exposes its `label` as accessible name.
- [x] Slider calls `onChange` with a number on input.
- [x] Toggle reports `aria-checked` and calls `onChange(!checked)`.
- [x] SegmentedControl selects by click and arrow keys.
- [x] Modal: Esc and close button call `onClose`; focus moves inside on open; Tab wraps; renders nothing when closed.
- [x] Gauge clamps to 0..1 and exposes `aria-valuenow` in percent.
- [x] All sizes ≥ 44 px hit area (CSS `min-height: var(--touch-target-min)`).

## 8. Open questions
- Final brand font (currently system stacks).

## Changelog
- 2026-12-09 — created and implemented (Stage 1); Button/Toggle/Segmented guard clicks while disabled; Screen focuses its `[autofocus]` child on mount; extra tokens `--blur-panel`, `--opacity-disabled`, component size tokens
