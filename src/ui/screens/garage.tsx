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
import { Button, IconBack, IconPlay, IconRestart } from '@/ui/components';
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
const BENEFITS = {
  fuel: ['1× capacity', '2× capacity', '3× capacity', '4× capacity'],
  propulsion: ['1× pace', '1.2× pace', '1.45× pace', '1.75× pace'],
  controls: ['Basic', 'Horizontal fins · pitch', 'Vertical fins · yaw', 'Wing · level glide'],
};
const SYMBOLS = {
  fuel: 'M12 2C9 7 5 10 5 14A7 7 0 0 0 19 14C19 10 15 7 12 2ZM9 14Q9 17 12 17',
  propulsion: 'M14 2 4 14H11L10 22 20 10H13Z',
  controls: 'M12 3 15 9 22 14V17L14 14 13 21H11L10 14 2 17V14L9 9Z',
  structure: 'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 12 11 15 16 9',
  income: 'M3 18V7M8 18V12M13 18V9M18 18V5M12 5 18 2 21 8',
};

function benefit(c: Career, track: Track, level: number): string | undefined {
  if (track === 'structure') return structureLimit(level) + ' G';
  if (track === 'income') return cash(rate({ ...c, levels: { ...c.levels, income: level } })) + '/m';
  return BENEFITS[track][level];
}

function Upgrade({ track, profile, buy }: { track: Track; profile: Career; buy(t: Track): void }) {
  const level = profile.levels[track];
  const cost = nextCost(profile, track);
  const name = TRACK_NAMES[track];
  const price = cost === null ? 'Max' : cash(cost);
  return (
    <li class="garage__upgrade">
      <svg class="garage__symbol" viewBox="0 0 24 24" aria-hidden="true">
        <path d={SYMBOLS[track]} />
      </svg>
      <div class="garage__track">
        <strong>{name}</strong>
        <span class="garage__bars" aria-label={`Level ${level} of ${PRICES[track].length}`}>
          {PRICES[track].map((p, i) => (
            <i key={p} class={i < level ? 'is-owned' : ''} />
          ))}
        </span>
        <small>
          {track === 'controls' && cost !== null ? '' : benefit(profile, track, level)}
          {track !== 'controls' && cost !== null && ' → '}
          {cost !== null && benefit(profile, track, level + 1)}
          {cost !== null && PRICES[track].length === 1 && ' · One-time'}
        </small>
      </div>
      <Button
        size="sm"
        class="garage__price"
        disabled={cost === null || profile.cash < cost}
        aria-label={`Upgrade ${name} ${price}`}
        onClick={() => buy(track)}
      >
        {price}
      </Button>
    </li>
  );
}

interface GarageProps {
  view: CareerView;
  units: UnitSystem;
  actions: UiActions;
  results: boolean;
  overloaded: boolean;
}

function RunSummary({ view, units, overloaded }: Pick<GarageProps, 'view' | 'units' | 'overloaded'>) {
  const summary = useRef<HTMLElement>(null);
  // Purchases in this panel apply to the next run only.
  const [loss] = useState(() => lossLabel(view.career.peek().levels.controls));
  // Keep held launch keys off the buttons, and announce the result before the shop.
  useLayoutEffect(() => summary.current?.focus({ preventScroll: true }), []);
  return (
    <section
      class="garage__summary"
      tabIndex={-1}
      ref={summary}
      aria-labelledby="run-outcome"
      aria-describedby={overloaded ? 'run-loss run-stats' : 'run-stats'}
    >
      <div class="garage__outcome">
        <h2 id="run-outcome">{overloaded ? 'Structure limit' : 'Flight complete'}</h2>
        {overloaded && <strong id="run-loss">{loss}</strong>}
      </div>
      <dl class="garage__result" id="run-stats">
        <div>
          <dt>Distance</dt>
          <dd>{formatDistance(view.distance.value, units)}</dd>
        </div>
        <div>
          <dt>Earned (USD)</dt>
          <dd>+{cash(view.earned.value)}</dd>
        </div>
      </dl>
    </section>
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
        <p>You’ll keep your best distance and settings. You can undo this until you press Play.</p>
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

export function Garage({ view, actions, units, results, overloaded }: GarageProps) {
  const profile = view.career.value;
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
            {results && <RunSummary view={view} units={units} overloaded={overloaded} />}
            <div class="garage__content">
              {!results && (
                <div class="garage__header">
                  <h2>Rocket garage</h2>
                  {(canReset || canUndo) && (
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
                <div>
                  <span>Rate</span>
                  <strong>{cash(rate(profile))}/m</strong>
                </div>
              </div>
              {!view.persistent.value && <p role="alert">Progress lasts for this session only.</p>}
              <UpgradeGoal profile={profile} />
              <ul class="garage__shop">
                {TRACKS.map((track) => (
                  <Upgrade key={track} track={track} profile={profile} buy={buy} />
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
