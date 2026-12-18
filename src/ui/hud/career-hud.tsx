/** Spec: hud.md §8. Isolate per-frame updates from the garage and flight readouts. */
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
        <strong class="hud__practice">Practice</strong>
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
  const slow = touch ? 'Slide THR down' : 'Right click';
  const steer = touch
    ? settings.gyroEnabled
      ? 'Tilt to steer'
      : 'Drag to steer'
    : settings.steering === 'wasd'
      ? 'WASD to steer'
      : 'Move mouse to steer';
  const save = !!view.conserve?.value && !view.unlimitedFuel.value;
  return (
    <small class="hud__coach">
      {save ? 'Top speed · ' + slow + ' to 50% to save fuel' : steer}
      {!touch && !save && (
        <>
          <br />
          Left + / Right − thrust
          {settings.mouseWheelRoll && (
            <>
              <br />
              Scroll to roll
            </>
          )}
        </>
      )}
    </small>
  );
}

export function LaunchPanel({ view, powered }: { view: CareerView; powered: boolean }) {
  const throttle = touchScreen() ? 'Slide THR up' : 'Left click the scene';
  return (
    <section class="hud__launch" aria-label="Launch controls" onPointerDown={(e) => e.stopPropagation()}>
      {(!powered || view.career.value.best <= 500) && (
        <small class="hud__coach">
          {powered ? 'Set your angle, then launch' : throttle + ' to power up'}
        </small>
      )}
      <Slider
        label="Launch angle"
        min={0}
        max={85}
        step={1}
        value={view.angle.value}
        formatValue={(deg) => `${deg}°`}
        onChange={(angle) => view.setAngle(angle)}
      />
      <Button
        disabled={!powered}
        icon={powered ? <IconPlay /> : undefined}
        size="lg"
        onClick={() => view.launch()}
      >
        {powered ? 'Launch' : 'Raise throttle'}
      </Button>
    </section>
  );
}
