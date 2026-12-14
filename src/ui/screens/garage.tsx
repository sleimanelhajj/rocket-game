/** Career garage and results. Spec: screens.md §9. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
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
import { Button, cx, IconBack, IconButton, IconPlay, IconRestart, Toggle } from '@/ui/components';
import type { CareerView, UiActions } from '@/ui/app-shell/types';
import { cash, formatDistance, formatSpeed, lossLabel } from '@/ui/hud/format';
import { TargetList } from './target-list';
import { DailyChallenges, watchDate } from './daily-challenges';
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

function installedBenefit(c: Career, track: Track, unlimitedFuel = false, editing = true) {
  switch (track) {
    case 'fuel':
      if (!unlimitedFuel) return benefit(c, track, true);
      return editing ? benefit(c, track, true) + ' · Unlimited' : 'Unlimited';
    case 'propulsion':
      return benefit(c, track, true);
    case 'controls':
      return ['Basic steering', 'Horizontal fins', 'Four fins', 'Wing and four fins'][
        controlStage(c.levels.controls)
      ];
    case 'structure':
      return c.levels.structure ? benefit(c, track, true) : `${structureLimit(0)} G`;
    case 'income':
      return editing ? rateLabel(c) + '/m' : 'No earnings';
  }
}

function PracticeLevel({
  track,
  level,
  setLevel,
}: {
  track: Track;
  level: number;
  setLevel: CareerView['setPracticeLevel'];
}) {
  const name = TRACK_NAMES[track];
  const cap = PRICES[track].length;
  return (
    <div class="garage__adjust">
      <IconButton
        label={`Decrease ${name}`}
        icon="−"
        variant="secondary"
        disabled={level === 0}
        onClick={() => setLevel(track, level - 1)}
      />
      <input
        class="ui-slider__input"
        aria-label={`${name} level`}
        type="range"
        min={0}
        max={cap}
        step={1}
        value={level}
        onInput={(event) => setLevel(track, event.currentTarget.valueAsNumber)}
      />
      <IconButton
        label={`Increase ${name}`}
        icon="+"
        variant="secondary"
        disabled={level === cap}
        onClick={() => setLevel(track, level + 1)}
      />
    </div>
  );
}

function Comparison({ profile, track }: { profile: Career; track: Track }) {
  const level = profile.levels[track];
  const cap = PRICES[track].length;
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => ref.current?.scrollIntoView?.({ block: 'nearest' }), []);
  function reading(step: number) {
    const equipment = { ...profile, levels: { ...profile.levels, [track]: step } };
    const sameEquipment = track === 'controls' && step > level && controlStage(step) === controlStage(level);
    return (
      <div>
        <span>
          {step === level ? 'Current' : 'Next'} · {step}/{cap}
        </span>
        <strong>{sameEquipment ? 'Sharper steering' : installedBenefit(equipment, track)}</strong>
        <div class="garage__meter" aria-hidden="true">
          <i style={{ transform: `scaleX(${step / cap})` }} />
        </div>
      </div>
    );
  }
  return (
    <section class="garage__comparison" ref={ref} aria-label={TRACK_NAMES[track] + ' preview'}>
      {reading(level)}
      {level < cap && reading(level + 1)}
    </section>
  );
}

interface UpgradeProps {
  track: Track;
  view: CareerView;
  buy(t: Track): void;
  expanded: boolean;
  preview(): void;
}

function Upgrade({ track, view, buy, expanded, preview }: UpgradeProps) {
  const profile = view.career.value;
  const practice = view.practice.value;
  const editing = view.testUpgrades.value;
  const level = profile.levels[track];
  const cost = nextCost(profile, track);
  const name = TRACK_NAMES[track];
  const cap = PRICES[track].length;
  const price = cost === null ? 'Max' : cash(cost);
  const description = (
    <>
      {!editing && (
        <svg class="garage__symbol" viewBox="0 0 24 24" aria-hidden="true">
          <path d={SYMBOLS[track]} />
        </svg>
      )}
      <span class="garage__track" id={`workshop-${track}`}>
        <strong>{name}</strong>
        <span class="garage__level" role="img" aria-label={`Level ${level} of ${cap}`}>
          {level}/{cap}
        </span>
        <small>
          {practice
            ? installedBenefit(profile, track, view.unlimitedFuel.value, editing)
            : benefit(profile, track, cost === null)}
        </small>
        {!editing && (
          <span class="garage__meter" aria-hidden="true">
            <i style={{ transform: `scaleX(${level / cap})` }} />
          </span>
        )}
      </span>
    </>
  );
  return (
    <li class={cx('garage__upgrade', editing && 'garage__upgrade--edit')}>
      {practice ? (
        <div class="garage__description">{description}</div>
      ) : (
        <button
          type="button"
          class="garage__description"
          aria-label={`Preview ${name}`}
          aria-describedby={`workshop-${track}`}
          aria-expanded={expanded}
          onClick={preview}
        >
          {description}
        </button>
      )}
      {editing && <PracticeLevel track={track} level={level} setLevel={view.setPracticeLevel} />}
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
      {expanded && <Comparison key={level} profile={profile} track={track} />}
    </li>
  );
}

function UpgradeList({ view, buy }: Pick<UpgradeProps, 'view' | 'buy'>) {
  const [selected, select] = useState<Track | null>(null);
  return (
    <ul class="garage__shop">
      {TRACKS.map((track) => (
        <Upgrade
          key={track}
          track={track}
          view={view}
          buy={buy}
          expanded={selected === track}
          preview={() => select(selected === track ? null : track)}
        />
      ))}
    </ul>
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
  compact,
}: Pick<GarageProps, 'view' | 'units' | 'overloaded' | 'shockwave'> & { compact: boolean }) {
  const summary = useRef<HTMLElement>(null);
  const report = view.report.value;
  const speed =
    report &&
    (units === 'imperial'
      ? formatSpeed(report.peakSpeedMps, units)
      : { value: Math.round(report.peakSpeedMps), unit: 'm/s' });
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
      aria-describedby={(detail ? 'run-loss ' : '') + 'run-stats' + (report ? ' run-peaks' : '')}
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
      {report && speed && (
        <dl class="garage__peaks" id="run-peaks">
          <div>
            <dt>Top speed</dt>
            <dd>
              {speed.value} {speed.unit}
            </dd>
          </div>
          <div>
            <dt>Peak altitude</dt>
            <dd>{formatDistance(report.peakAltitudeM, units)}</dd>
          </div>
        </dl>
      )}
      {compact && <FlightRewards view={view} />}
      {compact && !view.persistent.value && <p role="alert">Progress lasts for this session only.</p>}
    </section>
  );
}

function FlightRewards({ view }: { view: CareerView }) {
  const hit = view.hit.value;
  const target = view.targetBonus.value;
  const daily = view.dailyBonus.value;
  const rings = view.rings?.value;
  const ringCash = view.runPractice.value ? 0 : (rings?.bonus ?? 0);
  if (!hit && !daily && !rings?.count) return null;
  return (
    <div class="garage__rewards">
      {hit && <strong>Hit · {hit.name}</strong>}
      {!!rings?.count && (
        <strong>
          ◎ {rings.count} / {rings.total} rings{ringCash > 0 ? ' +' + cash(ringCash) : ''}
        </strong>
      )}
      {!view.runPractice.value && (
        <div>
          <span>Distance {cash(view.earned.value - daily - target - ringCash)}</span>
          {target > 0 && <span>Target +{cash(target)}</span>}
          {daily > 0 && <span>Daily +{cash(daily)}</span>}
        </div>
      )}
    </div>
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
      <Toggle label="Test upgrades" checked={view.testUpgrades.value} onChange={view.setTestUpgrades} />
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
        <h2 id="reset-title">Reset cash, upgrades and targets?</h2>
        <p>
          Start again at the tank. You’ll keep your best distance, daily progress and settings. You can undo
          this until your next career run.
        </p>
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
  const [page, setPage] = useState('Garage');
  const [expanded, setExpanded] = useState(false);
  const compact = results && !expanded;
  useEffect(() => watchDate(view.refreshDaily), [view.refreshDaily]);
  const completed = view.daily.value.goals.filter((goal) => goal.progress >= goal.goal).length;
  const canReset = view.canReset.value;
  const canUndo = view.canUndoReset.value;
  const buy = (track: Track) => {
    if (view.buy(track))
      setNotice(`${TRACK_NAMES[track]} upgraded to level ${view.career.value.levels[track]}.`);
  };
  return (
    <main
      class={cx('garage', results && 'garage--results', compact && 'garage--compact')}
      aria-label={results ? 'Flight results' : 'Distance run'}
      onKeyDownCapture={(event) => {
        if (results && event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
    >
      {!results && (
        <h1 class="garage__brand" aria-label="Distance Run">
          <svg viewBox="0 0 66 48" aria-hidden="true" fill="currentColor">
            <path d="M0 43Q17 12 51 8L47 1 66 10 49 24 51 17Q22 19 0 43Z" />
            <path d="M10 47Q29 24 44 23L39 31Q23 35 10 47Z" fill="white" />
          </svg>
          <span>
            Distance <b>Run</b>
          </span>
        </h1>
      )}
      <section class="garage__sheet" aria-label={results ? 'Flight report' : 'Rocket garage'}>
        {confirm && !results ? (
          <ConfirmReset
            close={() => setConfirm(false)}
            reset={() => {
              if (view.resetProgress()) setNotice('Progress reset. Tank selected.');
              setConfirm(false);
            }}
          />
        ) : (
          <>
            {results && (
              <>
                <RunSummary
                  view={view}
                  units={units}
                  overloaded={overloaded}
                  shockwave={shockwave}
                  compact={compact}
                />
                <div class="garage__result-actions">
                  <Button size="lg" icon={<IconRestart />} onClick={actions.restart}>
                    Retry
                  </Button>
                  <Button
                    variant="secondary"
                    aria-expanded={expanded}
                    onClick={() => {
                      setPage('Garage');
                      setExpanded(!expanded);
                    }}
                  >
                    Workshop
                  </Button>
                  {compact && view.replayAvailable.value && (
                    <Button variant="secondary" onClick={view.startReplay}>
                      Watch replay
                    </Button>
                  )}
                  <Button variant="ghost" onClick={actions.toMenu}>
                    Main menu
                  </Button>
                </div>
              </>
            )}
            {!compact && (
              <>
                <nav class="garage__pages" aria-label="Distance Run sections">
                  {['Garage', 'Targets', 'Daily'].map((name) => (
                    <button
                      type="button"
                      key={name}
                      aria-pressed={page === name}
                      onClick={() => setPage(name)}
                    >
                      {name}
                      {name === 'Targets' && <small>{view.targets.length}</small>}
                      {name === 'Daily' && (
                        <small>
                          {completed}/{view.daily.value.goals.length}
                        </small>
                      )}
                    </button>
                  ))}
                </nav>
                <div class="garage__content" key={page}>
                  {page === 'Daily' ? (
                    <DailyChallenges board={view.daily.value} units={units} practice={practice} />
                  ) : page === 'Targets' ? (
                    <TargetList view={view} units={units} />
                  ) : (
                    <>
                      {!results && (
                        <div class="garage__header">
                          <h2>Upgrade workshop</h2>
                          {!practice && (canReset || canUndo) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                if (!canUndo) setConfirm(true);
                                else if (view.undoReset()) setNotice('Cash, upgrades and targets restored.');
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
                      {practice ? (
                        <div class="garage__goal">
                          <h3>Upgrades</h3>
                          <span>Preview only</span>
                        </div>
                      ) : (
                        <UpgradeGoal profile={profile} />
                      )}
                      <UpgradeList key={practice ? 'practice' : 'career'} view={view} buy={buy} />
                      <div class="garage__ghost">
                        <Toggle
                          label="Best ghost"
                          checked={view.ghostEnabled.value}
                          onChange={view.setGhostEnabled}
                        />
                        <small>{view.hasGhost.value ? 'Best ghost available' : 'Set a best to unlock'}</small>
                      </div>
                      <PracticeOptions view={view} />
                      <span class="ui-visually-hidden" role="status">
                        {notice}
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
            {!results && (
              <footer class="garage__actions">
                <Button variant="secondary" icon={<IconBack />} onClick={actions.toMenu}>
                  Main menu
                </Button>
                <Button size="lg" icon={<IconPlay />} autoFocus onClick={actions.play}>
                  Play
                </Button>
              </footer>
            )}
          </>
        )}
      </section>
    </main>
  );
}
