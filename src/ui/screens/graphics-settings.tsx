/**
 * Graphics section of the settings screen: preset (Low/Medium/High/Ultra) + per-option overrides.
 * Spec: docs/specs/graphics-settings.md §2
 */
import {
  GRAPHICS_OPTION_VALUES,
  resolveGraphics,
  sanitizeGraphicsOverrides,
  suggestLowerPreset,
  type GraphicsOptionKey,
  type GraphicsOptions,
  type GraphicsOverrides,
  type QualityTier,
} from '@/config/graphics';
import { SegmentedControl, Stack, Toggle, type SegmentOption } from '@/ui/components';

const PRESET_OPTIONS: ReadonlyArray<SegmentOption<QualityTier>> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'ultra', label: 'Ultra' },
];

/** Labels for the multi-value options, in GRAPHICS_OPTION_VALUES order. */
const CHOICE_ROWS: ReadonlyArray<{ key: GraphicsOptionKey; label: string; names: Readonly<Record<string, string>> }> = [
  { key: 'terrainDetail', label: 'Terrain detail', names: { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' } },
  { key: 'water', label: 'Water', names: { simple: 'Simple', medium: 'Medium', high: 'High', ultra: 'Ultra' } },
  { key: 'vegetation', label: 'Trees & grass', names: { off: 'Off', low: 'Low', medium: 'Med', high: 'High', ultra: 'Ultra' } },
  { key: 'shadowQuality', label: 'Shadows', names: { off: 'Off', low: 'Low', high: 'High', ultra: 'Ultra' } },
  { key: 'effects', label: 'Effects detail', names: { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' } },
  { key: 'viewDistance', label: 'View distance', names: { near: 'Near', medium: 'Medium', far: 'Far', max: 'Max' } },
  { key: 'renderScale', label: 'Resolution', names: { '0.75': '75%', '1': '100%', '1.5': '150%', '2': '200%' } },
];

const TOGGLE_ROWS: ReadonlyArray<{ key: 'adaptiveResolution' | 'clouds' | 'fog' | 'bloom' | 'ambientOcclusion' | 'antialias'; label: string }> = [
  { key: 'adaptiveResolution', label: 'Adaptive resolution' },
  { key: 'clouds', label: 'Clouds' },
  { key: 'fog', label: 'Fog & haze' },
  { key: 'bloom', label: 'Glow (bloom)' },
  { key: 'ambientOcclusion', label: 'Ambient occlusion' },
  { key: 'antialias', label: 'Anti-aliasing (after restart)' },
];

export interface GraphicsSettingsProps {
  readonly tier: QualityTier;
  readonly overrides: GraphicsOverrides;
  readonly onChange: (patch: { graphicsQuality?: QualityTier; graphicsOverrides: GraphicsOverrides }) => void;
}

export function GraphicsSettings({ tier, overrides, onChange }: GraphicsSettingsProps) {
  const g = resolveGraphics(tier, overrides);
  const suggested = suggestLowerPreset(tier, {
    coarsePointer: window.matchMedia?.('(pointer: coarse)').matches ?? false,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
  const recommendation = PRESET_OPTIONS.find((option) => option.value === suggested);
  const setOption = <K extends GraphicsOptionKey>(key: K, value: GraphicsOptions[K]): void =>
    onChange({ graphicsOverrides: sanitizeGraphicsOverrides(tier, { ...overrides, [key]: value }) });

  return (
    <Stack gap="sm">
      <SegmentedControl
        label={g.custom ? 'Graphics preset (customised)' : 'Graphics preset'}
        options={PRESET_OPTIONS}
        value={tier}
        onChange={(graphicsQuality) => onChange({ graphicsQuality, graphicsOverrides: {} })}
      />
      {recommendation && <small>For smoother play on this device, try {recommendation.label}.</small>}
      {TOGGLE_ROWS.map(({ key, label }) => (
        <Toggle key={key} label={label} checked={g[key]} onChange={(v) => setOption(key, v)} />
      ))}
      {CHOICE_ROWS.map(({ key, label, names }) => {
        const values = GRAPHICS_OPTION_VALUES[key] as readonly (string | number | boolean)[];
        const options = values.map((v) => ({ value: String(v), label: names[String(v)] ?? String(v) }));
        return (
          <SegmentedControl
            key={key}
            label={label}
            options={options}
            value={String(g[key])}
            onChange={(id) => {
              const picked = values.find((v) => String(v) === id);
              if (picked !== undefined) setOption(key, picked as GraphicsOptions[typeof key]);
            }}
          />
        );
      })}
    </Stack>
  );
}
