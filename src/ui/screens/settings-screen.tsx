/** Settings screen (live apply). Spec: docs/specs/screens.md §2.8, docs/specs/settings.md */
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import type { ReadonlySignal } from '@preact/signals';
import { MASTER_VOLUME_LIMITS, type Settings, type UnitSystem } from '@/config/settings-defaults';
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
import { ControlsSettings } from './controls-settings';
export { formatSensitivity } from './controls-settings';
import './screens.css';

const PERCENT = 100;
const AUDIO_CONTROLS = [
  ['masterVolume', 'Master volume'],
  ['effectsVolume', 'Effects volume'],
  ['ambienceVolume', 'Ambience volume'],
] as const;

const UNIT_OPTIONS: ReadonlyArray<SegmentOption<UnitSystem>> = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
];

export const formatVolume = (v: number): string => `${Math.round(v * PERCENT)}%`;

export interface SettingsScreenProps {
  readonly settings: ReadonlySignal<Settings>;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly onReset: () => void;
  readonly onBack: () => void;
  readonly requestGyro?: () => Promise<boolean>;
}

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="settings-section">
      <h3 class="settings-section__title">{title}</h3>
      <Stack gap="sm">{children}</Stack>
    </section>
  );
}

export function SettingsScreen({ settings, onChange, onReset, onBack, requestGyro }: SettingsScreenProps) {
  const s = settings.value;
  const controls = useRef<HTMLDivElement>(null);
  const showControls = () => {
    controls.current?.focus({ preventScroll: true });
    controls.current?.scrollIntoView?.({ block: 'start' });
  };
  return (
    <Screen title="Settings" backdrop="dim" align="start">
      <Panel
        title="Settings"
        class="screen-panel settings-panel"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={showControls}>
              Controls
            </Button>
            <Button size="sm" icon={<IconBack />} onClick={onBack} autoFocus>
              Back
            </Button>
          </>
        }
      >
        <Stack gap="lg">
          <Section title="Graphics">
            <GraphicsSettings tier={s.graphicsQuality} overrides={s.graphicsOverrides} onChange={onChange} />
          </Section>
          <div class="controls-section" ref={controls} tabIndex={-1}>
            <Section title="Controls">
              <ControlsSettings settings={s} onChange={onChange} requestGyro={requestGyro} />
            </Section>
          </div>
          <Section title="Display">
            <SegmentedControl
              label="Units"
              options={UNIT_OPTIONS}
              value={s.units}
              onChange={(units) => onChange({ units })}
            />
            <Toggle label="Show FPS" checked={s.showFps} onChange={(showFps) => onChange({ showFps })} />
            <Toggle
              label="Reduce motion"
              checked={s.reducedMotion}
              onChange={(reducedMotion) => onChange({ reducedMotion })}
            />
          </Section>
          <Section title="Audio">
            {AUDIO_CONTROLS.map(([key, label]) => (
              <Slider
                key={key}
                label={label}
                value={s[key]}
                {...MASTER_VOLUME_LIMITS}
                formatValue={formatVolume}
                onChange={(value) => onChange({ [key]: value })}
              />
            ))}
          </Section>
          <Row justify="between" wrap gap="sm">
            <Button variant="ghost" onClick={onReset}>
              Reset defaults
            </Button>
          </Row>
        </Stack>
      </Panel>
    </Screen>
  );
}
