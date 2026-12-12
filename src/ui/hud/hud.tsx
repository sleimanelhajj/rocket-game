/**
 * In-flight HUD. Each readout subscribes only to its own signals → cheap 20 Hz updates.
 * Spec: docs/specs/hud.md
 */
import type { ComponentChildren } from 'preact';
import type { ReadonlySignal } from '@preact/signals';
import type { UnitSystem } from '@/config/settings-defaults';
import { Gauge, IconButton, IconPause, StatReadout } from '@/ui/components';
import { formatAltitude, formatGLoad, formatSpeed, fuelTone, gLoadTone, phaseLabel } from './format';
import type { HudView } from './types';
import './hud.css';

export interface HudProps {
  readonly hud: HudView;
  readonly units: ReadonlySignal<UnitSystem>;
  readonly showFps: ReadonlySignal<boolean>;
  readonly onPause: () => void;
  /** Touch-control visuals owned by the input module. */
  readonly controlsSlot?: ComponentChildren;
}

type Units = { readonly units: ReadonlySignal<UnitSystem> };

function SpeedReadout({ hud, units }: { hud: HudView } & Units) {
  const f = formatSpeed(hud.speedMps.value, units.value);
  return <StatReadout label="Speed" value={f.value} unit={f.unit} size="lg" />;
}

function AltitudeReadout({ hud, units }: { hud: HudView } & Units) {
  const f = formatAltitude(hud.altitudeM.value, units.value);
  return <StatReadout label="Altitude" value={f.value} unit={f.unit} size="lg" align="end" />;
}

function GLoadReadout({ hud }: { hud: HudView }) {
  const g = hud.gLoad.value;
  const f = formatGLoad(g);
  return <StatReadout label="G-load" value={f.value} unit={f.unit} size="sm" tone={gLoadTone(g)} align="end" />;
}

function FuelGauge({ hud }: { hud: HudView }) {
  const v = hud.fuelFraction.value;
  return <Gauge label="Fuel" value={v} tone={fuelTone(v)} />;
}

function ThrottleGauge({ hud }: { hud: HudView }) {
  return <Gauge label="Throttle" value={hud.throttle.value} />;
}

function StatusLine({ hud }: { hud: HudView }) {
  const tone = fuelTone(hud.fuelFraction.value);
  const warning = tone === 'danger' ? 'FUEL CRITICAL' : tone === 'warning' ? 'LOW FUEL' : null;
  return (
    <div class="hud__status" aria-live="polite">
      <span class="hud__phase">{phaseLabel(hud.phase.value)}</span>
      {warning && <span class={`hud__warning hud__warning--${tone}`}>{warning}</span>}
    </div>
  );
}

function FpsReadout({ hud, showFps }: { hud: HudView; showFps: ReadonlySignal<boolean> }) {
  if (!showFps.value) return null;
  return <StatReadout label="FPS" value={String(Math.round(hud.fps.value))} size="sm" />;
}

export function Hud({ hud, units, showFps, onPause, controlsSlot }: HudProps) {
  return (
    <div class="hud">
      {controlsSlot !== undefined && <div class="hud__controls">{controlsSlot}</div>}
      <div class="hud__top">
        <StatusLine hud={hud} />
        <div class="hud__top-right">
          <FpsReadout hud={hud} showFps={showFps} />
          <IconButton class="hud__interactive" label="Pause" icon={<IconPause />} variant="secondary" onClick={onPause} />
        </div>
      </div>
      <div class="hud__left">
        <SpeedReadout hud={hud} units={units} />
      </div>
      <div class="hud__right">
        <AltitudeReadout hud={hud} units={units} />
        <GLoadReadout hud={hud} />
      </div>
      <div class="hud__bottom-left">
        <ThrottleGauge hud={hud} />
      </div>
      <div class="hud__bottom-right">
        <FuelGauge hud={hud} />
      </div>
    </div>
  );
}
