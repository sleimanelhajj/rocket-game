/** Optional flights outside the career. See docs/specs/play-modes.md. */
import { useState, useEffect } from 'preact/hooks';
import { watchDate } from './daily-challenges';
import type { ComponentChildren } from 'preact';
import type { Scenario } from '@/config/scenarios';
import { VEHICLES } from '@/config/career';
import type { UnitSystem } from '@/config/settings-defaults';
import type { CareerView, UiActions } from '@/ui/app-shell/types';
import { formatDistance } from '@/ui/hud/format';
import { Button, IconBack, IconPlay, Toggle } from '@/ui/components';
import './play-modes.css';

type Props = { view: CareerView; units: UnitSystem };
export function goalLabel(s: Scenario, units: UnitSystem) {
  const distance = (m: number) => formatDistance(m, units);
  if (s.metric === 'landing')
    return 'Land ' + distance(s.goalM - s.toleranceM) + ' – ' + distance(s.goalM + s.toleranceM);
  return (s.metric === 'altitude' ? 'Climb to ' : 'Reach ') + distance(s.goalM);
}

export function DailyFlight({ view, units }: Props) {
  const s = view.scenario?.value;
  if (!s || !view.startScenario) return null;
  return (
    <section class="daily-loaner">
      <div>
        <small>
          {s.complete ? '✓ ' : ''}
          {VEHICLES[s.vehicle]!.name}
        </small>
        <strong>{goalLabel(s, units)}</strong>
      </div>
      <Button size="sm" onClick={() => view.startScenario?.()}>
        Fly daily
      </Button>
    </section>
  );
}

export function PlayModePanel({
  view,
  units,
  actions,
  results,
  impact,
}: Props & { actions: UiActions; results: boolean; impact: ComponentChildren }) {
  const [clear, confirm] = useState(false);
  const sandbox = view.mode?.value === 'sandbox';
  useEffect(
    () => (!results && !sandbox ? watchDate(view.refreshDaily) : undefined),
    [view, results, sandbox],
  );
  const vehicle = view.career.value.vehicle;
  const s = view.scenario?.value;
  const score = view.scenarioScoreM?.value ?? 0;
  const achieved =
    s &&
    (s.metric === 'landing'
      ? view.outcome?.value === 'ground' && Math.abs(score - s.goalM) <= s.toleranceM
      : score >= s.goalM);
  return (
    <main
      class="garage play-mode"
      aria-label={sandbox ? 'Sandbox' : 'Daily flight'}
      onKeyDownCapture={(e) => {
        if (results && e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
      }}
    >
      <div class="garage__stage">{impact}</div>
      <section class="garage__sheet mode-sheet">
        <div class="garage__content">
          <header>
            <small>{sandbox ? 'Sandbox' : 'Daily flight'}</small>
            {!sandbox && <h1>{VEHICLES[vehicle]!.name}</h1>}
          </header>
          {sandbox ? (
            <div class="mode-tools">
              <select
                aria-label="Sandbox rocket"
                value={vehicle}
                onChange={(e) => {
                  view.setPracticeVehicle(Number(e.currentTarget.value));
                  view.previewUpgrade?.('vehicle');
                }}
              >
                {VEHICLES.map((v, i) => (
                  <option key={i} value={i}>
                    {v.name}
                  </option>
                ))}
              </select>
              <Toggle
                label="Unlimited fuel"
                checked={view.unlimitedFuel.value}
                onChange={(v) => view.setUnlimitedFuel(v)}
              />
              {vehicle === 4 && (
                <Toggle
                  label="Nuclear"
                  checked={!!view.nuclear?.value}
                  onChange={(v) => view.setNuclear?.(v)}
                />
              )}
              {clear ? (
                <div class="mode-clear">
                  <Button size="sm" variant="secondary" onClick={() => confirm(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      view.startSandbox?.();
                      confirm(false);
                    }}
                  >
                    Confirm clear
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => confirm(true)}>
                  Clear island
                </Button>
              )}
            </div>
          ) : (
            s && (
              <div class="mode-score">
                <strong>{goalLabel(s, units)}</strong>
                <progress
                  max={s.goalM}
                  value={Math.min(s.goalM, s.bestM ?? 0)}
                  hidden={s.metric === 'landing'}
                />
                {results && (
                  <div>
                    {achieved
                      ? '✓ Cleared'
                      : s.metric === 'landing' && view.outcome?.value !== 'ground'
                        ? 'Missed'
                        : 'This flight'}
                    <b>{formatDistance(score, units)}</b>
                  </div>
                )}
                {s.bestM !== null && (!results || s.bestM !== score) && (
                  <div>
                    Best today
                    <b>
                      {s.complete ? '✓ ' : ''}
                      {formatDistance(s.bestM, units)}
                    </b>
                  </div>
                )}
              </div>
            )
          )}
          {results && view.replayAvailable.value && (
            <Button variant="secondary" size="sm" onClick={() => view.startReplay()}>
              Watch replay
            </Button>
          )}
        </div>
        <footer class="garage__actions">
          <Button variant="secondary" icon={<IconBack />} onClick={() => view.exitMode?.()}>
            Career
          </Button>
          <Button size="lg" icon={<IconPlay />} onClick={results ? actions.restart : actions.play}>
            {results ? 'Fly again' : 'Play'}
          </Button>
        </footer>
      </section>
    </main>
  );
}
