/** Career garage and results. Spec: screens.md §9. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { UnitSystem } from '@/config/settings-defaults';
import {
  nextCost,
  PRICES,
  rate,
  structureLimit,
  TRACKS,
  upgradeProgress,
  type Career,
  type Track,
} from '@/config/career';
import {
  CONTROL_UNLOCKS,
  MACH_ONE,
  MAX_LEVEL,
  controlStage,
  fuelSeconds,
  speedLimit,
} from '@/config/progression';
import { Button, IconBack, IconPlay, IconRestart, Toggle } from '@/ui/components';
import type { CareerView, UiActions } from '@/ui/app-shell/types';
import { cash, formatDistance, lossLabel } from '@/ui/hud/format';
import './garage.css';

const TRACK_NAMES = {
  fuel: 'Fuel',
  propulsion: 'Propulsion',
  controls: 'Controls',
  structure: 'Structure',
  income: 'Income',
};
const UNLOCK_NAMES = ['Horizontal fins · pitch', 'Vertical fins · yaw', 'Wing · glide'] as const;
const SYMBOLS = {
  fuel: 'M12 2C9 7 5 10 5 14A7 7 0 0 0 19 14C19 10 15 7 12 2ZM9 14Q9 17 12 17',
  propulsion: 'M14 2 4 14H11L10 22 20 10H13Z',
  controls: 'M12 3 15 9 22 14V17L14 14 13 21H11L10 14 2 17V14L9 9Z',
  structure: 'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 12 11 15 16 9',
  income: 'M3 18V7M8 18V12M13 18V9M18 18V5M12 5 18 2 21 8',
};

function controlsBenefit(level: number, complete: boolean) {
  if (complete) return 'Wing · full control';
  const stage = controlStage(level);
  if (stage === 3) return 'Sharper steering';
  const next = CONTROL_UNLOCKS[stage];
  if (next === level + 1) return UNLOCK_NAMES[stage];
  return `Steering · ${stage === 1 ? 'fins' : 'wing'} at ${next}`;
}

function rateLabel(c: Career) {
  return '$' + rate(c).toFixed(2);
}

function benefit(c: Career, track: Track, complete: boolean) {
  const level = c.levels[track];
  function change(format: (step: number) => string, unit: string) {
    const current = format(level);
    return complete ? current + unit : `${current} → ${format(level + 1)}${unit}`;
  }
  switch (track) {
    case 'fuel':
      return change((step) => String(Number(fuelSeconds(step).toFixed(1))), ' s');
    case 'propulsion':
      return change((step) => String(Math.round(speedLimit(step))), ' m/s');
    case 'income':
      return change((income) => rateLabel({ ...c, levels: { ...c.levels, income } }), '/m');
    case 'controls':
      return controlsBenefit(level, complete);
    case 'structure':
      if (level === 0) {
        const nextSpeed = speedLimit(Math.min(MAX_LEVEL, c.levels.propulsion + 1));
        return nextSpeed >= MACH_ONE ? (
          <span class="garage__warning">Mach 1 shield required</span>
        ) : (
          'Mach 1 shield'
        );
      }
      return complete
        ? `Mach 1 shield · ${structureLimit(level)} G`
        : `${structureLimit(level)} G → ${structureLimit(level + 1)} G`;
  }
}

function practiceBenefit(c: Career, track: Track, unlimitedFuel: boolean) {
  switch (track) {
    case 'fuel':
      return unlimitedFuel ? 'Unlimited' : benefit(c, track, true);
    case 'propulsion':
      return benefit(c, track, true);
    case 'controls':
      return ['Basic steering', 'Horizontal fins', 'Four fins', 'Wing and four fins'][
        controlStage(c.levels.controls)
      ];
    case 'structure':
      return c.levels.structure ? benefit(c, track, true) : `${structureLimit(0)} G`;
    case 'income':
      return 'No earnings';
  }
}

function Upgrade({ track, view, buy }: { track: Track; view: CareerView; buy(t: Track): void }) {
  const profile = view.career.value;
  const practice = view.practice.value;
  const level = profile.levels[track];
  const cost = nextCost(profile, track);
  const name = TRACK_NAMES[track];
  const cap = PRICES[track].length;
  const price = cost === null ? 'Max' : cash(cost);
  return (
    <li class="garage__upgrade">
      <svg class="garage__symbol" viewBox="0 0 24 24" aria-hidden="true">
        <path d={SYMBOLS[track]} />
      </svg>
      <div class="garage__track">
        <strong>{name}</strong>
        <span class="garage__level" role="img" aria-label={`Level ${level} of ${cap}`}>
          {level}/{cap}
          <i style={{ width: `${(level / cap) * 100}%` }} />
        </span>
        <small>
          {practice
            ? practiceBenefit(profile, track, view.unlimitedFuel.value)
            : benefit(profile, track, cost === null)}
        </small>
      </div>
      {!practice && (
        <Button
          size="sm"
          class="garage__price"
          disabled={cost === null || profile.cash < cost}
          aria-label={`Upgrade ${name} ${price}`}
          onClick={() => buy(track)}
        >
          {price}
        </Button>
      )}
    </li>
  );
}

interface GarageProps {
  view: CareerView;
  units: UnitSystem;
  actions: UiActions;
  results: boolean;
  overloaded: boolean;
  shockwave?: boolean;
}

function RunSummary({
  view,
  units,
  overloaded,
  shockwave,
}: Pick<GarageProps, 'view' | 'units' | 'overloaded' | 'shockwave'>) {
  const summary = useRef<HTMLElement>(null);
  // Purchases in this panel apply to the next run only.
  const [loss] = useState(() => lossLabel(controlStage(view.career.peek().levels.controls)));
  const heading = shockwave ? 'Mach 1 shockwave' : overloaded ? 'Structure limit' : 'Flight complete';
  const detail = shockwave ? 'Structure · Mach 1 shield required' : overloaded ? loss : null;
  // Keep held launch keys off the buttons, and announce the result before the shop.
  useLayoutEffect(() => summary.current?.focus({ preventScroll: true }), []);
  return (
    <section
      class="garage__summary"
      tabIndex={-1}
      ref={summary}
      aria-labelledby="run-outcome"
      aria-describedby={detail ? 'run-loss run-stats' : 'run-stats'}
    >
      <div class="garage__outcome">
        <h2 id="run-outcome">{heading}</h2>
        {detail && <strong id="run-loss">{detail}</strong>}
      </div>
      <dl class="garage__result" id="run-stats">
        <div>
          <dt>Distance</dt>
          <dd>{formatDistance(view.distance.value, units)}</dd>
        </div>
        <div>
          <dt>{view.runPractice.value ? 'Practice' : 'Earned (USD)'}</dt>
          <dd>{view.runPractice.value ? 'No payout' : '+' + cash(view.earned.value)}</dd>
        </div>
      </dl>
    </section>
  );
}

function PracticeOptions({ view }: { view: CareerView }) {
  return (
    <div
      class="garage__practice"
      role="group"
      aria-labelledby="practice-title"
      aria-describedby="practice-note"
    >
      <div class="garage__practice-heading">
        <h3 id="practice-title">Practice</h3>
        <span id="practice-note">Cash and best stay unchanged</span>
      </div>
      <Toggle label="Max all upgrades" checked={view.maxUpgrades.value} onChange={view.setMaxUpgrades} />
      <Toggle label="Unlimited fuel" checked={view.unlimitedFuel.value} onChange={view.setUnlimitedFuel} />
    </div>
  );
}

function UpgradeGoal({ profile }: { profile: Career }) {
  const { next, ready, shortfall } = upgradeProgress(profile);
  const target = !next
    ? 'All upgrades owned'
    : ready
      ? `${ready} ready`
      : `${TRACK_NAMES[next]} · ${cash(shortfall)} to go`;
  return (
    <div class="garage__goal">
      <h3>Upgrades</h3>
      <span aria-live="polite">{target}</span>
      {shortfall > 0 && <progress aria-label={target} value={profile.cash} max={profile.cash + shortfall} />}
    </div>
  );
}

function ConfirmReset({ close, reset }: { close(): void; reset(): void }) {
  const cancel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => cancel.current?.querySelector('button')?.focus(), []);
  return (
    <div
      class="garage__confirm"
      role="group"
      aria-labelledby="reset-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <div class="garage__content">
        <h2 id="reset-title">Reset cash and upgrades?</h2>
        <p>You’ll keep your best distance and settings. You can undo this until your next career run.</p>
      </div>
      <div class="garage__actions" ref={cancel}>
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button variant="danger" onClick={reset}>
          Reset
        </Button>
      </div>
    </div>
  );
}

export function Garage({ view, actions, units, results, overloaded, shockwave }: GarageProps) {
  const profile = view.career.value;
  const practice = view.practice.value;
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);
  const canReset = profile.cash > 0 || TRACKS.some((t) => profile.levels[t] > 0);
  const canUndo = view.canUndoReset.value;
  const buy = (track: Track) => {
    if (view.buy(track))
      setNotice(`${TRACK_NAMES[track]} upgraded to level ${view.career.value.levels[track]}.`);
  };
  return (
    <main
      class="garage"
      aria-label={results ? 'Flight results' : 'Distance run'}
      onKeyDownCapture={(event) => {
        if (results && event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
    >
      <h1 class="garage__brand" aria-label="Distance Run">
        <svg viewBox="0 0 66 48" aria-hidden="true" fill="currentColor">
          <path d="M0 43Q17 12 51 8L47 1 66 10 49 24 51 17Q22 19 0 43Z" />
          <path d="M10 47Q29 24 44 23L39 31Q23 35 10 47Z" fill="white" />
        </svg>
        <span>
          Distance <b>Run</b>
        </span>
      </h1>
      <section class="garage__sheet" aria-label="Rocket garage">
        {confirm && !results ? (
          <ConfirmReset
            close={() => setConfirm(false)}
            reset={() => {
              if (view.resetProgress()) setNotice('Cash and upgrades reset.');
              setConfirm(false);
            }}
          />
        ) : (
          <>
            {results && (
              <RunSummary view={view} units={units} overloaded={overloaded} shockwave={shockwave} />
            )}
            <div class="garage__content">
              {!results && (
                <div class="garage__header">
                  <h2>Rocket garage</h2>
                  {!practice && (canReset || canUndo) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!canUndo) setConfirm(true);
                        else if (view.undoReset()) setNotice('Cash and upgrades restored.');
                      }}
                    >
                      {canUndo ? 'Undo reset' : 'Reset'}
                    </Button>
                  )}
                </div>
              )}
              <div class="garage__stats">
                <div>
                  <span>Cash</span>
                  <strong>{cash(profile.cash)}</strong>
                </div>
                <div>
                  <span>Best</span>
                  <strong>{formatDistance(profile.best, units)}</strong>
                </div>
                <div aria-live="polite">
                  <span>{practice ? 'Next run' : 'Rate'}</span>
                  <strong>{practice ? 'Practice' : rateLabel(profile) + '/m'}</strong>
                </div>
              </div>
              {!view.persistent.value && <p role="alert">Progress lasts for this session only.</p>}
              <PracticeOptions view={view} />
              {practice ? (
                <div class="garage__goal">
                  <h3>Upgrades</h3>
                  <span>Preview only</span>
                </div>
              ) : (
                <UpgradeGoal profile={profile} />
              )}
              <ul class="garage__shop">
                {TRACKS.map((track) => (
                  <Upgrade key={track} track={track} view={view} buy={buy} />
                ))}
              </ul>
              <span class="ui-visually-hidden" role="status">
                {notice}
              </span>
            </div>
            <footer class="garage__actions">
              <Button variant="secondary" icon={<IconBack />} onClick={actions.toMenu}>
                Main menu
              </Button>
              <Button
                size="lg"
                icon={results ? <IconRestart /> : <IconPlay />}
                autoFocus={!results}
                onClick={results ? actions.restart : actions.play}
              >
                {results ? 'Retry' : 'Play'}
              </Button>
            </footer>
          </>
        )}
      </section>
    </main>
  );
}
