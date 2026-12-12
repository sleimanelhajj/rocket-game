import { useState } from 'preact/hooks';
import { DEFAULT_GAMEPAD, DEFAULT_KEYBOARD } from '@/config/bindings';
import { MOUSE_SENSITIVITY_LIMITS, SENSITIVITY_LIMITS, type Settings } from '@/config/settings-defaults';
import { Button, SegmentedControl, Slider, Toggle } from '@/ui/components';
import { BindingTable } from './binding-table';

export const formatSensitivity = (v: number): string => `×${v.toFixed(2)}`;

interface ControlsProps {
  readonly settings: Settings;
  readonly onChange: (patch: Partial<Settings>) => void;
  readonly requestGyro?: () => Promise<boolean>;
}

export function ControlsSettings({ settings, onChange, requestGyro }: ControlsProps) {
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
      <p class="screen-text">
        Select a key or button to change it. Each reset arrow restores both devices for that action.
      </p>
      <BindingTable settings={settings} onChange={onChange} />
      <Button
        variant="secondary"
        size="sm"
        onClick={() => onChange({ keyboard: DEFAULT_KEYBOARD, gamepad: DEFAULT_GAMEPAD })}
      >
        Reset all bindings
      </Button>
      <Toggle label="Invert Y" checked={settings.invertY} onChange={(invertY) => onChange({ invertY })} />
      {(['pitch', 'yaw', 'roll'] as const).map((axis) => {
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
      <Toggle
        label="Mouse steering"
        checked={settings.mouseEnabled}
        onChange={(mouseEnabled) => onChange({ mouseEnabled })}
        description="Click the scene during flight to lock the pointer. Pause to release it."
      />
      <Slider
        label="Mouse sensitivity"
        value={settings.mouseSensitivity}
        {...MOUSE_SENSITIVITY_LIMITS}
        formatValue={(v) => v.toFixed(3)}
        onChange={(mouseSensitivity) => onChange({ mouseSensitivity })}
      />
      <Toggle
        label="Gyro steering"
        checked={settings.gyroEnabled}
        disabled={pending}
        onChange={toggleGyro}
        description="Hold your phone level when enabling tilt steering."
      />
      {denied && (
        <span class="controls-warning" role="alert">
          Motion access unavailable. Check your device permissions.
        </span>
      )}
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
          : 'Hold a throttle control to change it continuously.'}
      </p>
    </>
  );
}
