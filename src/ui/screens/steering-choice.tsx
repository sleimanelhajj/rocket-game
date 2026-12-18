import type { Settings } from '@/config/settings-defaults';
import { SegmentedControl } from '@/ui/components';

interface SteeringChoiceProps {
  readonly settings: Settings;
  readonly onChange: (patch: Partial<Settings>) => void;
}

export function SteeringChoice({ settings, onChange }: SteeringChoiceProps) {
  if (window.matchMedia?.('(pointer: coarse)').matches) return null;
  return (
    <SegmentedControl
      label="Steering"
      options={[
        { value: 'mouse', label: 'Mouse' },
        { value: 'wasd', label: 'WASD' },
      ]}
      value={settings.steering}
      onChange={(steering) => onChange({ steering })}
    />
  );
}
