import { useState } from 'preact/hooks';
import { MOUSE_SENSITIVITY_LIMITS, SENSITIVITY_LIMITS, type Settings } from '@/config/settings-defaults';
import { SegmentedControl, Slider, Toggle } from '@/ui/components';
import { SteeringChoice } from './steering-choice';
import { BindingTable } from './binding-table';

export const formatSensitivity = (v: number): string => `×${v.toFixed(2)}`;

interface ControlsProps {
  readonly settings: Settings;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly requestGyro?: () => Promise<boolean>;
}

export function ControlsSettings({ settings, onChange, requestGyro }: ControlsProps) {
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  const [pending, setPending] = useState(false);
  const [denied, setDenied] = useState(false);
  const toggleGyro = async (enable: boolean) => {
    setDenied(false);
    if (!enable) return onChange({ gyroEnabled: false });
    setPending(true);
    try {
      if (await requestGyro?.()) onChange({ gyroEnabled: true });
      else setDenied(true);
    } catch {
      setDenied(true);
    } finally {
      setPending(false);
    }
  };
  return (
    <>
      <SteeringChoice settings={settings} onChange={onChange} />
      <BindingTable settings={settings} />
      <Toggle label="Invert Y" checked={settings.invertY} onChange={(invertY) => onChange({ invertY })} />
      {(['pitch', 'yaw'] as const).map((axis) => {
        const field = `${axis}Sensitivity` as const;
        const name = axis.charAt(0).toUpperCase() + axis.slice(1);
        return (
          <Slider
            key={axis}
            label={`${name} sensitivity`}
            value={settings[field]}
            {...SENSITIVITY_LIMITS}
            formatValue={formatSensitivity}
            onChange={(value) => onChange({ [field]: value })}
          />
        );
      })}
      {!touch && settings.steering === 'mouse' && (
        <Slider
          label="Mouse sensitivity"
          value={settings.mouseSensitivity}
          {...MOUSE_SENSITIVITY_LIMITS}
          formatValue={(v) => v.toFixed(3)}
          onChange={(mouseSensitivity) => onChange({ mouseSensitivity })}
        />
      )}
      {touch && (
        <Toggle
          label="Gyro steering"
          checked={settings.gyroEnabled}
          disabled={pending}
          onChange={toggleGyro}
          description="Hold your phone level when enabling tilt steering."
        />
      )}
      {denied && (
        <span class="controls-warning" role="alert">
          Motion access unavailable. Check your device permissions.
        </span>
      )}
      {!touch && (
        <>
          <Toggle
            label="Mouse wheel roll"
            checked={settings.mouseWheelRoll}
            onChange={(mouseWheelRoll) => onChange({ mouseWheelRoll })}
            description="Scroll up to roll right or down to roll left. Steering stays level with the horizon."
          />
          <SegmentedControl
            label="Throttle mode"
            value={settings.throttleMode}
            options={[
              { value: 'hold', label: 'Hold' },
              { value: 'steps', label: 'Steps' },
            ]}
            onChange={(throttleMode) => onChange({ throttleMode })}
          />
          <p class="screen-text">
            {settings.throttleMode === 'steps'
              ? 'Each press changes throttle by 10%.'
              : 'Click for 10% or hold a mouse button to repeat.'}
          </p>
        </>
      )}
    </>
  );
}
