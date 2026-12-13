/**
 * In-flight HUD. Each readout subscribes only to its own signals → cheap 20 Hz updates.
 * Spec: docs/specs/hud.md
 */
import type { ComponentChildren } from 'preact';
import type { ReadonlySignal } from '@preact/signals';
import { ARC, holdsSpeed } from '@/config/arc-run';
import { controlStage, MACH_ONE } from '@/config/progression';
import { hasMachShield, structureLimit } from '@/config/career';
import type { UnitSystem } from '@/config/settings-defaults';
import { Button, Gauge, IconBack, IconButton, IconPause, StatReadout } from '@/ui/components';
import { formatAltitude, formatGLoad, formatSpeed, fuelTone, gLoadTone, phaseLabel } from './format';
import type { HudView } from './types';
import type { CareerView, PresentationView } from '@/ui/app-shell/types';
import { FlightOptions, Instrument } from './flight-options';
import { LaunchPanel, RunReadout } from './career-hud';
import { TargetMarker } from './target-marker';
import './hud.css';

export interface HudProps {
  readonly presentation?: PresentationView;
  readonly career?: CareerView;
  readonly launchKey?: string;
  readonly hud: HudView;
  readonly units: ReadonlySignal<UnitSystem>;
  readonly showFps: ReadonlySignal<boolean>;
  readonly onPause: () => void;
  readonly onMainMenu?: () => void;
  /** Touch-control visuals owned by the input module. */
  readonly controlsSlot?: ComponentChildren;
}

type Units = { readonly units: ReadonlySignal<UnitSystem> };

function SpeedReadout({
  hud,
  units,
  career,
  cockpit,
}: { hud: HudView; career?: CareerView; cockpit?: boolean } & Units) {
  const speed = hud.speedMps.value;
  const f = formatSpeed(speed, units.value);
  const mach = speed / MACH_ONE;
  const displayMach = mach < 1 ? Math.min(mach, 0.99) : mach;
  const warn = career && mach >= 0.85 && mach < 1 && !hasMachShield(career.career.value.levels.structure);
  return (
    <>
      {cockpit ? (
        <Instrument label="Speed" reading={f} fraction={speed / (3 * MACH_ONE)} />
      ) : (
        <StatReadout label="Speed" value={f.value} unit={f.unit} size="lg" />
      )}
      <div class="hud__pace">
        <span>{Number.isFinite(speed) ? Math.round(speed) : '—'} m/s</span>
        {career && <strong class={warn ? 'hud__warning--warning' : ''}>Mach {displayMach.toFixed(2)}</strong>}
      </div>
      {warn && (
        <strong class="hud__warning--warning" role="status">
          NO SHIELD
        </strong>
      )}
    </>
  );
}

function AltitudeReadout({ hud, units, cockpit }: { hud: HudView; cockpit?: boolean } & Units) {
  const f = formatAltitude(hud.altitudeM.value, units.value);
  return cockpit ? (
    <Instrument label="Altitude" reading={f} fraction={hud.altitudeM.value / 10000} />
  ) : (
    <StatReadout label="Altitude" value={f.value} unit={f.unit} size="lg" align="end" />
  );
}

function GLoadReadout({ hud, limit }: { hud: HudView; limit?: number }) {
  const g = hud.gLoad.value;
  const f = formatGLoad(g);
  if (limit !== undefined) {
    // Compare the shown tenth so a rounded 7.0 / 7 never flashes an overload.
    const high = Number(f.value) > limit;
    return (
      <>
        <StatReadout
          label="G-load"
          value={f.value}
          unit={'/ ' + limit + ' G'}
          size="sm"
          tone={high ? 'danger' : 'normal'}
          align="end"
        />
        {high && (
          <strong class="hud__warning--danger" role="status">
            OVER LIMIT
          </strong>
        )}
      </>
    );
  }
  return (
    <StatReadout label="G-load" value={f.value} unit={f.unit} size="sm" tone={gLoadTone(g)} align="end" />
  );
}

function remainingFuel(hud: HudView, career?: CareerView) {
  return career?.unlimitedFuel.value ? 1 : hud.fuelFraction.value;
}

function FuelGauge({ hud, career }: { hud: HudView; career?: CareerView }) {
  if (career?.unlimitedFuel.value) {
    return <Gauge label="Unlimited fuel" value={1} valueText="∞" class="hud__unlimited" />;
  }
  const v = hud.fuelFraction.value;
  return <Gauge label="Fuel" value={v} tone={fuelTone(v)} />;
}

function HoldHint({ hud, career }: { hud: HudView; career: CareerView }) {
  const phase = hud.phase.value;
  const tipLost = phase === 'damaged' && career.career.value.levels.controls === 0;
  if (tipLost || remainingFuel(hud, career) <= 0 || phase === 'crashed') return null;
  const holding =
    holdsSpeed(hud.throttle.value) &&
    hud.speedMps.value >= ARC.slowFallSpeed &&
    (phase === 'cruise' || phase === 'damaged');
  return <small class="hud__hold">{holding ? 'SPEED HOLD' : '50% holds speed'}</small>;
}

function ThrottleGauge({ hud }: { hud: HudView }) {
  return <Gauge label="Throttle" value={hud.throttle.value} />;
}

function StatusLine({ hud, career }: { hud: HudView; career?: CareerView }) {
  const phase = hud.phase.value;
  const hasPriority = !!career && (phase === 'damaged' || phase === 'crashed');
  const controlsLevel = phase === 'damaged' ? career?.career.value.levels.controls : undefined;
  const tone = fuelTone(remainingFuel(hud, career));
  const warning = tone === 'danger' ? 'FUEL CRITICAL' : tone === 'warning' ? 'LOW FUEL' : null;
  return (
    <div class="hud__status" aria-live="polite">
      <span class={phase === 'damaged' ? 'hud__phase hud__warning--warning' : 'hud__phase'}>
        {phaseLabel(phase, controlsLevel === undefined ? undefined : controlStage(controlsLevel))}
      </span>
      {!hasPriority && warning && <span class={`hud__warning hud__warning--${tone}`}>{warning}</span>}
    </div>
  );
}

function FpsReadout({ hud, showFps }: { hud: HudView; showFps: ReadonlySignal<boolean> }) {
  if (!showFps.value) return null;
  return <StatReadout label="FPS" value={String(Math.round(hud.fps.value))} size="sm" />;
}

export function Hud({
  hud,
  units,
  showFps,
  onPause,
  onMainMenu,
  controlsSlot,
  career,
  launchKey,
  presentation,
}: HudProps) {
  const cockpit = presentation?.options.value.cockpit;
  const onPad = career && launchKey && hud.phase.value === 'prelaunch';
  return (
    <div class={career ? (onPad ? 'hud hud--distance hud--pad' : 'hud hud--distance') : 'hud'}>
      {controlsSlot !== undefined && <div class="hud__controls">{controlsSlot}</div>}
      {career && launchKey && hud.phase.value !== 'crashed' && (
        <TargetMarker view={career} units={units.value} />
      )}
      <div class="hud__top">
        <div class="hud__navigation">
          {onMainMenu && hud.phase.value === 'prelaunch' && (
            <Button
              class="hud__interactive hud__menu"
              variant="secondary"
              size="sm"
              icon={<IconBack />}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onMainMenu}
            >
              Main menu
            </Button>
          )}
          <StatusLine hud={hud} career={career} />
        </div>
        {career && <RunReadout view={career} units={units.value} />}
        <div class="hud__top-right" onPointerDown={(e) => e.stopPropagation()}>
          <FpsReadout hud={hud} showFps={showFps} />
          {presentation && hud.phase.value !== 'crashed' && <FlightOptions view={presentation} />}
          <IconButton
            class="hud__interactive"
            label="Pause"
            icon={<IconPause />}
            variant="secondary"
            onClick={onPause}
          />
        </div>
      </div>
      <div class="hud__left">
        <SpeedReadout hud={hud} units={units} career={career} cockpit={cockpit} />
      </div>
      <div class="hud__right">
        <AltitudeReadout hud={hud} units={units} cockpit={cockpit} />
        <GLoadReadout
          hud={hud}
          limit={career ? structureLimit(career.career.value.levels.structure) : undefined}
        />
      </div>
      <div class="hud__bottom-left">
        <ThrottleGauge hud={hud} />
        {career && <HoldHint hud={hud} career={career} />}
      </div>
      <div class="hud__bottom-right">
        <FuelGauge hud={hud} career={career} />
      </div>
      {onPad && <LaunchPanel view={career} launchKey={launchKey} powered={hud.throttle.value > 0} />}
    </div>
  );
}
