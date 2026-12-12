/** Settings screen (live apply). Spec: docs/specs/screens.md §2.8, docs/specs/settings.md */
import type { ComponentChildren } from 'preact';
import type { ReadonlySignal } from '@preact/signals';
import {
  MASTER_VOLUME_LIMITS,
  SENSITIVITY_LIMITS,
  type Settings,
  type UnitSystem,
} from '@/config/settings-defaults';
import {
  Button,
  IconBack,
  Panel,
  Row,
  Screen,
  SegmentedControl,
  Slider,
  Stack,
  Toggle,
  type SegmentOption,
} from '@/ui/components';
import { GraphicsSettings } from './graphics-settings';
import './screens.css';

const PERCENT = 100;
const SENSITIVITY_DECIMALS = 2;

const UNIT_OPTIONS: ReadonlyArray<SegmentOption<UnitSystem>> = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
];

export const formatSensitivity = (v: number): string => `×${v.toFixed(SENSITIVITY_DECIMALS)}`;
export const formatVolume = (v: number): string => `${Math.round(v * PERCENT)}%`;

export interface SettingsScreenProps {
  readonly settings: ReadonlySignal<Settings>;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly onReset: () => void;
  readonly onBack: () => void;
}

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="settings-section">
      <h3 class="settings-section__title">{title}</h3>
      <Stack gap="sm">{children}</Stack>
    </section>
  );
}

export function SettingsScreen({ settings, onChange, onReset, onBack }: SettingsScreenProps) {
  const s = settings.value;
  return (
    <Screen title="Settings" backdrop="dim" align="start">
      <Panel title="Settings" class="screen-panel">
        <Stack gap="lg">
          <Section title="Graphics">
            <GraphicsSettings tier={s.graphicsQuality} overrides={s.graphicsOverrides} onChange={onChange} />
          </Section>
          <Section title="Controls">
            <Toggle label="Invert Y" checked={s.invertY} onChange={(invertY) => onChange({ invertY })} />
            <Slider
              label="Sensitivity"
              value={s.sensitivity}
              min={SENSITIVITY_LIMITS.min}
              max={SENSITIVITY_LIMITS.max}
              step={SENSITIVITY_LIMITS.step}
              formatValue={formatSensitivity}
              onChange={(sensitivity) => onChange({ sensitivity })}
            />
          </Section>
          <Section title="Display">
            <SegmentedControl
              label="Units"
              options={UNIT_OPTIONS}
              value={s.units}
              onChange={(units) => onChange({ units })}
            />
            <Toggle label="Show FPS" checked={s.showFps} onChange={(showFps) => onChange({ showFps })} />
          </Section>
          <Section title="Audio">
            <Slider
              label="Master volume"
              value={s.masterVolume}
              min={MASTER_VOLUME_LIMITS.min}
              max={MASTER_VOLUME_LIMITS.max}
              step={MASTER_VOLUME_LIMITS.step}
              formatValue={formatVolume}
              onChange={(masterVolume) => onChange({ masterVolume })}
            />
          </Section>
          <Row justify="between" wrap gap="sm">
            <Button variant="ghost" onClick={onReset}>
              Reset defaults
            </Button>
            <Button icon={<IconBack />} onClick={onBack} autoFocus>
              Back
            </Button>
          </Row>
        </Stack>
      </Panel>
    </Screen>
  );
}
