/** Spec: hud.md §8. Isolate per-frame updates from the garage and flight readouts. */
import { angleHint, safeBands } from '@/ui/screens/flight-guidance';
import { droneAirframe } from '@/config/drone-airframes';
import { isDefended } from '@/sim/base-defence';
import type { CareerView } from '@/ui/app-shell/types';
import type { HudView } from './types';
import type { Settings, UnitSystem } from '@/config/settings-defaults';
import { Button, IconPlay, Slider } from '@/ui/components';
import { cash, formatDistance } from './format';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

function RingGain({ total }: { total: number }) {
  const previous = useRef(total);
  const [gain, setGain] = useState(0);
  useLayoutEffect(() => {
    setGain(Math.max(0, total - previous.current));
    previous.current = total;
  }, [total]);
  return gain > 0 ? (
    <span key={total} class="hud__ring" aria-hidden="true" onAnimationEnd={() => setGain(0)}>
      +{cash(gain)}
    </span>
  ) : null;
}

export function RunReadout({ view, units }: { view: CareerView; units: UnitSystem }) {
  return (
    <div class="hud__run" role="group" aria-label="This flight">
      <span>
        <small>Distance</small>
        {formatDistance(view.distance.value, units)}
      </span>
      {view.runPractice.value ? (
        <strong class="hud__practice">{view.mode?.value === 'sandbox' ? 'Sandbox' : 'Practice'}</strong>
      ) : (
        <strong class="hud__earnings">
          <small>Earned</small>+{cash(view.earned.value)}
          <RingGain total={view.ringBonus?.value ?? 0} />
        </strong>
      )}
    </div>
  );
}

function touchScreen() {
  return window.matchMedia?.('(pointer: coarse)').matches;
}
interface FlightHintProps {
  hud: HudView;
  view: CareerView;
  settings: Settings;
}

export function FlightHint({ hud, view, settings }: FlightHintProps) {
  if (hud.phase.value === 'crashed' || hud.phase.value === 'prelaunch') return null;
  const career = view.career.value;
  const ready =
    career.drone && career.vehicle === 2 && view.canReleasePayload?.value && !view.payloadReleased?.value;
  return (
    <>
      {ready &&
        (touchScreen() ? (
          <Button
            class="hud__interactive"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => view.releasePayload?.()}
          >
            Release
          </Button>
        ) : (
          <small class="hud__coach">Left click to release</small>
        ))}
      <SteeringHint hud={hud} view={view} settings={settings} />
    </>
  );
}

function SteeringHint({ hud, view, settings }: FlightHintProps) {
  const phase = view.defence?.value;
  if (phase === 'scan' || phase === 'incoming' || phase === 'hit') return null;
  if (view.interception?.value)
    return (
      <small role="alert" class="hud__coach">
        Interceptor inbound!
      </small>
    );
  if (phase === 'evaded') return null;
  if (phase === 'clear')
    return (
      <small role="status" class="hud__coach">
        Scan clear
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
export function DefenceAlert({ view, units }: { view: CareerView; units: UnitSystem }) {
  const phase = view.defence?.value;
  if (phase === 'evaded' && !view.interception?.value)
    return (
      <div class="hud__defence hud__defence--evaded" role="status">
        <strong>
          <b aria-hidden="true">✓ </b>Missile evaded
        </strong>
      </div>
    );
  if (phase !== 'scan' && phase !== 'incoming') return null;
  return (
    <div class={`hud__defence hud__defence--${phase}`} role="alert">
      <strong>{phase === 'incoming' ? 'Incoming!' : 'Missile scan'}</strong>
      <span>{phase === 'incoming' ? 'Steer hard · Hold one direction' : safeBands(units)}</span>
    </div>
  );
}
const departureHints = {
  pad: 'Lift off vertically, then tip forward',
  rail: 'Set the rail angle, then launch',
  runway: 'Take off from the runway, then climb',
};

export function LaunchPanel({ view, units }: { view: CareerView; units: UnitSystem }) {
  const defended = isDefended(view.targets[view.selected.value]?.id);
  const career = view.career.value;
  const departure = career.drone ? droneAirframe(career.vehicle).departure : undefined;
  const hint = departure ? departureHints[departure] : angleHint(view);
  return (
    <section class="hud__launch" aria-label="Launch controls" onPointerDown={(e) => e.stopPropagation()}>
      <small class="hud__coach">{defended ? 'Defence · ' + safeBands(units) : hint}</small>
      <Slider
        label={departure === 'pad' || departure === 'runway' ? 'Climb angle' : 'Launch angle'}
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
