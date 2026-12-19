/** Spec: hud.md §8. Isolate per-frame updates from the garage and flight readouts. */
import { angleHint } from '@/ui/screens/flight-guidance';
import { goalLabel } from '@/ui/screens/play-modes';
import type { CareerView } from '@/ui/app-shell/types';
import type { HudView } from './types';
import type { Settings, UnitSystem } from '@/config/settings-defaults';
import { Button, IconPlay, Slider } from '@/ui/components';
import { cash, formatDistance } from './format';

export function RunReadout({ view, units }: { view: CareerView; units: UnitSystem }) {
  return (
    <div class="hud__run" role="group" aria-label="This flight">
      <span>
        <small>Distance</small>
        {formatDistance(view.distance.value, units)}
      </span>
      {view.runPractice.value ? (
        <strong class="hud__practice">
          {view.mode?.value === 'sandbox'
            ? 'Sandbox'
            : view.mode?.value === 'daily' && view.scenario?.value
              ? goalLabel(view.scenario.value, units)
              : 'Practice'}
        </strong>
      ) : (
        <strong>
          <small>Earned</small>+{cash(view.earned.value)}
        </strong>
      )}
    </div>
  );
}

function touchScreen() {
  return window.matchMedia?.('(pointer: coarse)').matches;
}
export function FlightHint({ hud, view, settings }: { hud: HudView; view: CareerView; settings: Settings }) {
  if (hud.phase.value === 'crashed') return null;
  if (view.interception?.value)
    return (
      <small role="alert" class="hud__coach">
        Interceptor inbound!
      </small>
    );
  if (hud.phase.value === 'damaged' || hud.fuelFraction.value <= 0) return null;
  const touch = touchScreen();
  const steer = touch
    ? settings.gyroEnabled
      ? 'Tilt or drag to steer'
      : 'Drag anywhere to steer'
    : settings.steering === 'wasd'
      ? 'WASD to steer'
      : 'Move mouse to steer';
  return (
    <small class="hud__coach">
      {steer}
      {!touch && settings.mouseWheelRoll && (
        <>
          <br />
          Scroll to roll
        </>
      )}
    </small>
  );
}
export function LaunchPanel({ view }: { view: CareerView }) {
  return (
    <section class="hud__launch" aria-label="Launch controls" onPointerDown={(e) => e.stopPropagation()}>
      <small class="hud__coach">{angleHint(view)}</small>
      <Slider
        label="Launch angle"
        min={0}
        max={85}
        step={1}
        value={view.angle.value}
        formatValue={(deg) => `${deg}°`}
        onChange={(angle) => view.setAngle(angle)}
      />
      <Button icon={<IconPlay />} size="lg" onClick={() => view.launch()}>
        Launch
      </Button>
    </section>
  );
}
