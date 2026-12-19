/** Career garage and results. Spec: screens.md §9. */
import { impactStyle } from '@/config/effects';
import { TARGETS } from '@/config/target-course';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { UnitSystem } from '@/config/settings-defaults';
import {
  nextCost,
  trackCap,
  VEHICLES,
  nextVehicle,
  canBuyVehicle,
  impactPower,
  impactRadius,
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
import { Payload } from './payload';
import { COURSE_RANGE } from '@/config/finale';
import { MissionBrief, TargetList } from './target-list';
import { DailyChallenges, watchDate } from './daily-challenges';
import { workshopGuidance } from './flight-guidance';
import { DailyFlight } from './play-modes';
import './garage.css';

const TRACK_NAMES = {
  fuel: 'Fuel',
  propulsion: 'Propulsion',
  controls: 'Controls',
  structure: 'Structure',
  income: 'Income',
  warhead: 'Warhead',
  radius: 'Radius',
};
const CATEGORIES = [
  { name: 'Flight', tracks: ['fuel', 'propulsion', 'controls', 'structure'] },
  { name: 'Impact', tracks: ['warhead', 'radius'] },
  { name: 'Income', tracks: ['income'] },
] as const;

const UNLOCK_NAMES = ['Pitch authority', 'Yaw and roll', 'Glide control'] as const;
const SYMBOLS = {
  fuel: 'M12 2C9 7 5 10 5 14A7 7 0 0 0 19 14C19 10 15 7 12 2ZM9 14Q9 17 12 17',
  propulsion: 'M14 2 4 14H11L10 22 20 10H13Z',
  controls: 'M12 3 15 9 22 14V17L14 14 13 21H11L10 14 2 17V14L9 9Z',
  structure: 'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 12 11 15 16 9',
  warhead: 'M12 2 17 12V21H7V12ZM7 13H17M7 17H17',
  radius: 'M12 2V7M12 17V22M2 12H7M17 12H22M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M11 12H13',
  income: 'M3 18V7M8 18V12M13 18V9M18 18V5M12 5 18 2 21 8',
};

function controlsBenefit(level: number, complete: boolean) {
  if (complete)
    return ['Basic steering', 'Pitch control', 'Yaw and roll', 'Glide control'][controlStage(level)];
  const stage = controlStage(level);
  if (stage === 3) return 'Sharper steering';
  const next = CONTROL_UNLOCKS[stage];
  if (next === level + 1) return UNLOCK_NAMES[stage];
  if (stage === 1) {
    if (level % 2) return `Quicker turns · full steering at ${next}`;
    if (level + 2 < next) return `Quicker turns at ${level + 2}`;
    return `Full steering at ${next}`;
  }
  return `Steering · glide at ${next}`;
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
    case 'warhead':
      return change((step) => String(impactPower(step)), '× power');
    case 'radius':
      return change((step) => String(impactRadius(step)), ' m blast');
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
    case 'warhead':
    case 'radius':
    case 'propulsion':
      return benefit(c, track, true);
    case 'controls':
      return ['Basic steering', 'Pitch control', 'Yaw and roll', 'Glide control'][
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
  const cap = Math.max(level, trackCap(profile, track));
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
      {cap ? reading(level) : <strong>Mach 1 shield · unlock a higher vehicle tier</strong>}
      {level < cap && reading(level + 1)}
    </section>
  );
}

interface UpgradeProps {
  track: Track;
  view: CareerView;
  buy(t: Track): void;
  recommended: boolean;
  expanded: boolean;
  preview(): void;
}

function Upgrade({ track, view, buy, expanded, preview, recommended }: UpgradeProps) {
  const profile = view.career.value;
  const practice = view.practice.value;
  const editing = view.testUpgrades.value && !view.previewMission?.value;
  const boosted =
    track === 'radius' &&
    view.nuclear?.value &&
    profile.vehicle === 4 &&
    profile.levels.warhead === MAX_LEVEL;
  const level = profile.levels[track];
  const cost = nextCost(profile, track);
  const name = TRACK_NAMES[track];
  const cap = editing ? PRICES[track].length : Math.max(level, trackCap(profile, track));
  const price = !cap ? 'Locked' : cost === null ? 'Max' : cash(cost);
  const description = (
    <>
      {!editing && (
        <svg class="garage__symbol" viewBox="0 0 24 24" aria-hidden="true">
          <path d={SYMBOLS[track]} />
        </svg>
      )}
      <span class="garage__track" id={`workshop-${track}`}>
        <strong>
          {name}
          {recommended && (
            <span role="img" aria-label="Recommended" class="garage__pick">
              ★
            </span>
          )}
        </strong>
        <span
          class={cap ? 'garage__level' : 'ui-visually-hidden'}
          role="img"
          aria-label={cap ? `Level ${level} of ${cap}` : 'Locked'}
        >
          {cap ? level + '/' + cap : 'Locked'}
        </span>
        <small
          class={!practice && cap && !boosted && track !== 'structure' ? 'ui-visually-hidden' : undefined}
        >
          {boosted
            ? impactStyle(profile.levels, true).reach + ' m blast · 3×'
            : !cap
              ? 'Available on ' +
                VEHICLES.find((_, vehicle) => trackCap({ ...profile, vehicle }, track) > 0)?.name
              : practice
                ? installedBenefit(profile, track, view.unlimitedFuel.value, editing)
                : benefit(profile, track, cost === null)}
        </small>
        {!editing && cap > 0 && (
          <span class="garage__meter" aria-hidden="true">
            <i style={{ transform: `scaleX(${level / cap})` }} />
          </span>
        )}
      </span>
    </>
  );
  return (
    <li
      class={cx(
        'garage__upgrade',
        editing && 'garage__upgrade--edit',
        recommended && 'garage__upgrade--pick',
        !practice && cost !== null && profile.cash >= cost && 'garage__upgrade--ready',
      )}
    >
      {practice ? (
        <div class="garage__description">{description}</div>
      ) : (
        <button
          type="button"
          class="garage__description"
          title={recommended ? 'Recommended upgrade' : undefined}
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

function RewardOffers({ view, selected }: { view: CareerView; selected: Track | null }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const daily = view.dailyBonus.value;
  const distance = view.earned.value - daily - view.targetBonus.value - (view.waveBonus?.value ?? 0);
  const upgrade =
    selected && nextCost(view.career.value, selected) !== null
      ? selected
      : upgradeProgress(view.career.value).next;
  if (!upgrade && !daily && !distance) return null;
  async function claim(kind: 'distance' | 'daily' | 'upgrade', track?: Track) {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await view.requestReward?.(kind, track);
      setFailed(!ok);
      if (ok && track) view.previewUpgrade?.(track);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div class="garage__offers">
      <small>Watch an ad for one bonus</small>
      {distance > 0 && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => claim('distance')}>
          2.5× distance pay
        </Button>
      )}
      {daily > 0 && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => claim('daily')}>
          2× daily bonus
        </Button>
      )}
      {upgrade && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => claim('upgrade', upgrade)}>
          +1 per open track · 2× distance pay
        </Button>
      )}
      {upgrade && <small>Permanent upgrades stop at this vehicle’s limits.</small>}
      {failed && <span role="alert">Bonus unavailable. Try again later.</span>}
    </div>
  );
}

function UpgradeList({
  view,
  buy,
  offer,
  recommend,
}: Pick<UpgradeProps, 'view' | 'buy'> & { offer: boolean; recommend: Track | null }) {
  const [selected, select] = useState<Track | null>(null);
  return (
    <>
      {offer && <RewardOffers view={view} selected={selected} />}
      <Payload view={view} />
      {CATEGORIES.map(({ name, tracks }) => (
        <ul key={name} class="garage__shop" id={'category-' + name} aria-label={name} tabIndex={-1}>
          {tracks.map((track) => (
            <Upgrade
              key={track}
              track={track}
              view={view}
              buy={buy}
              recommended={recommend === track}
              expanded={selected === track}
              preview={() => {
                const choice = selected === track ? null : track;
                select(choice);
                view.previewUpgrade?.(choice);
              }}
            />
          ))}
        </ul>
      ))}
    </>
  );
}

interface GarageProps {
  view: CareerView;
  units: UnitSystem;
  actions: UiActions;
  results: boolean;
  overloaded: boolean;
  impact?: import('preact').ComponentChildren;
  platform?: boolean;
  shockwave?: boolean;
}

function victory(view: CareerView) {
  const hit = view.hit.value;
  return (
    (!view.runPractice.value || view.previewMission?.value === 30) && hit && hit.id === TARGETS.at(-1)?.id
  );
}

function RunSummary({
  view,
  units,
  overloaded,
  shockwave,
  platform,
}: Pick<GarageProps, 'view' | 'units' | 'overloaded' | 'shockwave' | 'platform'>) {
  const { won } = workshopGuidance(view, units);
  const hit = view.hit.value;
  const delta = view.distanceDelta?.value;
  const summary = useRef<HTMLElement>(null);
  const report = view.report.value;
  const speed =
    report &&
    (units === 'imperial'
      ? formatSpeed(report.peakSpeedMps, units)
      : { value: Math.round(report.peakSpeedMps), unit: 'm/s' });
  // Purchases in this panel apply to the next run only.
  const [loss] = useState(() => lossLabel(controlStage(view.career.peek().levels.controls)));
  const heading = view.intercepted?.value
    ? 'Intercepted by the shield'
    : victory(view)
      ? 'Victory · Marshal Voss defeated'
      : platform
        ? 'Launcher destroyed'
        : shockwave
          ? 'Mach 1 shockwave'
          : overloaded
            ? 'Structure limit'
            : view.distance.value >= COURSE_RANGE
              ? 'Map boundary reached'
              : 'Flight complete';
  const detail = view.intercepted?.value
    ? 'The base is sealed. Follow the amber marker.'
    : platform
      ? 'Retry repairs the launcher'
      : shockwave
        ? 'Structure · Mach 1 shield required'
        : overloaded
          ? loss
          : null;
  // Keep held launch keys off the buttons, and announce the result before the shop.
  useLayoutEffect(() => summary.current?.focus({ preventScroll: true }), []);
  return (
    <section
      class={cx(
        'garage__summary',
        won && 'garage__summary--win',
        !!victory(view) && 'garage__summary--victory',
      )}
      tabIndex={-1}
      ref={summary}
      aria-labelledby="run-outcome"
      aria-describedby={
        (victory(view) ? '' : 'run-status ') +
        (detail ? 'run-loss ' : '') +
        'run-stats' +
        (report ? ' run-peaks' : '')
      }
    >
      <details class="garage__report">
        <summary>
          <div class="garage__outcome">
            {!victory(view) && (
              <span id="run-status" class="garage__status">
                {won ? 'Mission clear' : hit && hit.id < 0 ? 'Threat stopped' : 'Target missed'}
              </span>
            )}
            <h2 id="run-outcome" class={heading === 'Flight complete' ? 'ui-visually-hidden' : undefined}>
              {heading}
            </h2>
            {hit && !victory(view) && (
              <strong class="garage__hit">
                {hit.plot ? 'Eliminated' : 'Hit'} · {hit.name}
              </strong>
            )}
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
          {!view.runPractice.value && delta != null && (
            <div class="garage__delta">
              {delta > 0 ? '+' : delta < 0 ? '−' : ''}
              {formatDistance(Math.abs(delta), units)} since upgrade
            </div>
          )}
        </summary>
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
        <FlightRewards view={view} />
      </details>
    </section>
  );
}

function FlightRewards({ view }: { view: CareerView }) {
  const hit = view.hit.value;
  const target = view.targetBonus.value;
  const daily = view.dailyBonus.value;
  const wave = view.waveBonus?.value ?? 0;
  const bonus = view.rewardBonus?.value ?? 0;
  if (view.runPractice.value || (!hit && !daily && !wave && !bonus)) return null;
  return (
    <div class="garage__rewards">
      <div>
        <span>Distance {cash(view.earned.value - daily - target - wave - bonus)}</span>
        {target > 0 && <span>Target +{cash(target)}</span>}
        {wave > 0 && <span>Defence +{cash(wave)}</span>}
        {bonus > 0 && <span>Video +{cash(bonus)}</span>}
        {daily > 0 && <span>Daily +{cash(daily)}</span>}
      </div>
    </div>
  );
}

function PracticeOptions({ view }: { view: CareerView }) {
  return (
    <div
      class="garage__practice"
      id="category-Practice"
      tabIndex={-1}
      role="group"
      aria-labelledby="practice-title"
      aria-describedby="practice-note"
    >
      <div class="garage__practice-heading">
        <h3 id="practice-title">Practice</h3>
        <span id="practice-note">Cash and best stay unchanged</span>
      </div>
      <Toggle
        label="Test upgrades & rockets"
        checked={view.testUpgrades.value}
        onChange={view.setTestUpgrades}
      />
      <Toggle label="Unlimited fuel" checked={view.unlimitedFuel.value} onChange={view.setUnlimitedFuel} />
    </div>
  );
}

function UpgradeGoal({ view, results }: Pick<GarageProps, 'view' | 'results'>) {
  const profile = view.career.value;
  const { next, ready, shortfall } = upgradeProgress(profile);
  const target = view.practice.value
    ? 'Preview only'
    : !next
      ? nextVehicle(profile)
        ? 'Vehicle upgrades complete'
        : 'All upgrades owned'
      : ready
        ? `${ready} ready`
        : `${TRACK_NAMES[next]} · ${cash(shortfall)} to go`;
  return (
    <div class={ready && !view.practice.value ? 'ui-visually-hidden' : 'garage__goal'}>
      <h3 class="ui-visually-hidden">{results ? 'Upgrades' : 'Upgrade workshop'}</h3>
      <span aria-live="polite">{target}</span>
      {!view.practice.value && shortfall > 0 && (
        <progress aria-label={target} value={profile.cash} max={profile.cash + shortfall} />
      )}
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
          Start again with the 122mm rocket against the advance scout. All buildings and trees will be
          restored. You’ll keep your best distance, daily progress and settings. You can undo this until your
          next career run.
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

function RocketProgress({ profile, name }: { profile: Career; name: string }) {
  const previous = { ...profile, vehicle: profile.vehicle - 1 };
  let total = 0;
  let installed = 0;
  for (const track of TRACKS) {
    const start = profile.vehicle ? trackCap(previous, track) : 0;
    const cap = trackCap(profile, track);
    total += cap - start;
    installed += Math.max(0, Math.min(profile.levels[track], cap) - start);
  }
  return (
    <small class="garage__rocket-progress">
      {installed}/{total} upgrades
      <span
        class="garage__meter"
        role="meter"
        aria-label={'Upgrades for ' + name}
        aria-valuemin={0}
        aria-valuenow={installed}
        aria-valuemax={total}
      >
        <i style={{ transform: `scaleX(${installed / total})` }} />
      </span>
    </small>
  );
}

export function Garage({
  view,
  actions,
  units,
  results,
  overloaded,
  shockwave,
  platform,
  impact,
}: GarageProps) {
  const profile = view.career.value;
  const practice = view.practice.value;
  const guidance = workshopGuidance(view, units);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [page, setPage] = useState('Garage');
  const vehicle = VEHICLES[profile.vehicle] ?? VEHICLES[0];
  const next = nextVehicle(profile);
  const available = TRACKS.filter((t) => trackCap(profile, t) > 0);
  const full = available.filter((t) => profile.levels[t] >= trackCap(profile, t)).length;
  useEffect(() => () => view.previewUpgrade?.(null), [view, page, practice]);
  useEffect(() => watchDate(view.refreshDaily), [view.refreshDaily]);
  const completed = view.daily.value.goals.filter((goal) => goal.progress >= goal.goal).length;
  const maxed = full + '/' + available.length + ' tracks maxed';
  const fleetReady = !!next && !practice && full === available.length;
  const canReset = view.canReset.value;
  const canUndo = view.canUndoReset.value;
  const buy = (track: Track) => {
    if (view.buy(track)) {
      view.previewUpgrade?.(track);
      setNotice(`${TRACK_NAMES[track]} upgraded to level ${view.career.value.levels[track]}.`);
    }
  };
  return (
    <main
      class={cx('garage', results && 'garage--results')}
      aria-label={results ? 'Flight results' : 'Distance run'}
      onKeyDownCapture={(event) => {
        if (results && event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
    >
      <div class="garage__stage">
        {results && (
          <RunSummary
            view={view}
            units={units}
            overloaded={overloaded}
            platform={platform}
            shockwave={shockwave}
          />
        )}
        {impact}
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
        {!confirm && (
          <section class="garage__progress" aria-label="Campaign progress">
            {!practice && (
              <>
                <div class="ui-visually-hidden">{guidance.region}</div>
                <MissionBrief view={view} units={units} />
                {!view.targets.length && <strong>{guidance.objective}</strong>}
              </>
            )}
            {view.previewMission?.value && (
              <div class="garage__preview">
                <span>Preview · No rewards</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    view.exitPreview?.();
                    setPage('Garage');
                  }}
                >
                  Return to career
                </Button>
              </div>
            )}

            <div class="garage__tip">
              {guidance.recommend && guidance.recommend !== 'structure' ? (
                <>
                  {guidance.message.split(' · ').map((part, index) => (
                    <span
                      key={index}
                      class={index || !results || guidance.won ? 'ui-visually-hidden' : undefined}
                    >
                      {index ? ' · ' : ''}
                      {part}
                    </span>
                  ))}
                </>
              ) : (
                guidance.message
              )}
            </div>
            {!practice && next && <RocketProgress profile={profile} name={next.name} />}
            <div class={cx('garage__vehicle', fleetReady && 'garage__vehicle--ready')}>
              <div>
                <small class="ui-visually-hidden">
                  {fleetReady ? maxed : 'Vehicle ' + (profile.vehicle + 1) + ' / ' + VEHICLES.length}
                </small>
                <strong>{vehicle.name}</strong>
              </div>
              {view.testUpgrades.value && !view.previewMission?.value && (
                <label class="garage__test-rocket">
                  Practice rocket
                  <select
                    value={view.career.value.vehicle}
                    onChange={(event) => {
                      if (view.setPracticeVehicle(Number(event.currentTarget.value)))
                        view.previewUpgrade?.('vehicle');
                    }}
                  >
                    {VEHICLES.map(({ name }, index) => (
                      <option key={name} value={index}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!practice && next && (
                <>
                  <div>
                    <small class={fleetReady ? undefined : 'ui-visually-hidden'}>
                      {fleetReady
                        ? profile.cash >= next.price
                          ? 'Buy next rocket'
                          : cash(next.price - profile.cash) + ' to go'
                        : maxed}
                    </small>
                    <strong>
                      <span class="ui-visually-hidden">Next · </span>
                      {next.name}
                    </strong>
                  </div>
                  <Button
                    variant={canBuyVehicle(profile) ? 'primary' : 'secondary'}
                    size="sm"
                    aria-label={'Buy vehicle ' + next.name + ' ' + cash(next.price)}
                    disabled={!canBuyVehicle(profile)}
                    onClick={() => {
                      if (view.buyVehicle()) {
                        view.previewUpgrade?.('vehicle');
                        setNotice(next.name + ' purchased.');
                      }
                    }}
                  >
                    {canBuyVehicle(profile) ? 'Buy ' : ''}
                    {cash(next.price)}
                  </Button>
                </>
              )}
            </div>
          </section>
        )}
      </div>
      <section class="garage__sheet" aria-label={results ? 'Flight report' : 'Rocket garage'}>
        {confirm ? (
          <ConfirmReset
            close={() => setConfirm(false)}
            reset={() => {
              if (view.resetProgress()) setNotice('122mm ready. Advance scout selected.');
              setConfirm(false);
            }}
          />
        ) : (
          <>
            <nav class="garage__pages" aria-label="Distance Run sections">
              {['Garage', 'Targets', 'Daily'].map((name) => (
                <button type="button" key={name} aria-pressed={page === name} onClick={() => setPage(name)}>
                  {results && name === 'Garage' ? 'Workshop' : name}
                  {name === 'Targets' && <small>{view.targets.length}</small>}
                  {name === 'Daily' && view.daily.value.goals.length > 0 && (
                    <small>
                      {completed}/{view.daily.value.goals.length}
                    </small>
                  )}
                </button>
              ))}
            </nav>
            {page === 'Garage' && (
              <>
                <div class="garage__toolbar">
                  <details class="garage__balance">
                    <summary>
                      <span class="ui-visually-hidden">Cash</span>
                      <strong>{cash(profile.cash)}</strong>
                    </summary>
                    <div class="garage__stats">
                      <div>
                        <span>Best</span>
                        <strong>{formatDistance(profile.best, units)}</strong>
                      </div>
                      <div aria-live="polite">
                        <span>{practice ? 'Next run' : 'Rate'}</span>
                        <strong>{practice ? 'Practice' : rateLabel(profile) + '/m'}</strong>
                      </div>
                    </div>
                  </details>
                  <nav class="garage__categories" aria-label="Upgrade categories">
                    {[
                      ...CATEGORIES.map((c) => c.name),
                      ...(view.previewMission?.value ? [] : ['Practice']),
                    ].map((category) => (
                      <button
                        type="button"
                        key={category}
                        aria-controls={'category-' + category}
                        onClick={() => {
                          const section = document.getElementById('category-' + category);
                          section?.scrollIntoView?.({ block: 'start' });
                          section?.focus({ preventScroll: true });
                        }}
                      >
                        {category}
                      </button>
                    ))}
                  </nav>
                </div>
              </>
            )}
            <div class="garage__content" key={page}>
              {page === 'Daily' ? (
                <>
                  <DailyFlight view={view} units={units} />
                  <DailyChallenges board={view.daily.value} units={units} practice={practice} />
                </>
              ) : page === 'Targets' ? (
                <TargetList view={view} units={units} onPreview={() => setPage('Garage')} />
              ) : (
                <>
                  {!view.persistent.value && <p role="alert">Progress lasts for this session only.</p>}
                  {view.sandboxUnlocked?.value && !practice && (
                    <Button class="mode-unlock" icon={<IconPlay />} onClick={() => view.startSandbox?.()}>
                      Sandbox
                    </Button>
                  )}
                  <UpgradeGoal view={view} results={results} />
                  <UpgradeList
                    recommend={practice ? null : guidance.recommend}
                    offer={
                      results &&
                      !practice &&
                      !view.runPractice.value &&
                      !!view.requestReward &&
                      !!view.rewardAvailable?.value
                    }
                    key={practice ? 'practice' : 'career'}
                    view={view}
                    buy={buy}
                  />
                  {!view.previewMission?.value && <PracticeOptions view={view} />}
                  {!practice && (canReset || canUndo) && (
                    <div class="garage__header">
                      <h2>Career</h2>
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
                    </div>
                  )}
                  <span class="ui-visually-hidden" role="status">
                    {notice}
                  </span>
                </>
              )}
            </div>
            {results ? (
              <footer class="garage__result-actions">
                <Button variant="ghost" onClick={actions.toMenu}>
                  Main menu
                </Button>
                {view.replayAvailable.value && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      view.previewUpgrade?.(null);
                      view.startReplay();
                    }}
                  >
                    Watch replay
                  </Button>
                )}
                <Button
                  size="lg"
                  icon={guidance.won ? <IconPlay /> : <IconRestart />}
                  onClick={actions.restart}
                >
                  {victory(view) ? 'Fly again' : guidance.won ? 'Next launch' : 'Retry'}
                </Button>
              </footer>
            ) : (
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
