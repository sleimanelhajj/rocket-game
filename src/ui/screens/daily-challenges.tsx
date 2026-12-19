/** Garage progress and local calendar. Spec: docs/specs/daily-challenges.md. */
import type { DailyBoard, DailyGoal } from '@/config/daily-challenges';
import type { UnitSystem } from '@/config/settings-defaults';
import { cash, formatDistance } from '@/ui/hud/format';
import './daily-challenges.css';

interface DailyProps {
  readonly board: DailyBoard;
  readonly units: UnitSystem;
  readonly practice: boolean;
}

/** Use a calendar boundary rather than a 24-hour interval on daylight-saving days. */
export function watchDate(refresh: () => void) {
  let timer: number;
  function schedule() {
    refresh();
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    window.clearTimeout(timer);
    const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    timer = window.setTimeout(schedule, Math.min(midnight.getTime(), utcMidnight) - now.getTime());
  }
  schedule();
  window.addEventListener('focus', schedule);
  document.addEventListener('visibilitychange', schedule);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('focus', schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
}

function label(goal: DailyGoal, units: UnitSystem) {
  switch (goal.kind) {
    case 'flights':
      return 'Finish flights';
    case 'distance':
      return 'Total distance';
    case 'best':
      return 'One flight';
    case 'repeat':
      return 'Reach ' + formatDistance(goal.thresholdM ?? 0, units);
    case 'target':
      return 'Hit any target';
  }
}

function GoalRow({ goal, units }: { goal: DailyGoal; units: UnitSystem }) {
  const paid = goal.progress === goal.goal;
  const distance = goal.kind === 'distance' || goal.kind === 'best';
  const format = (value: number) => (distance ? formatDistance(value, units) : String(value));
  return (
    <li class={paid ? 'daily__paid' : undefined}>
      <div class="daily__objective">
        <strong>{label(goal, units)}</strong>
        <span>
          {format(goal.progress)} / {format(goal.goal)}
        </span>
      </div>
      <b>
        {paid ? 'Paid ' : '+'}
        {cash(goal.reward)}
      </b>
      <div class="daily__track" aria-hidden="true">
        <i style={{ width: (goal.progress / goal.goal) * 100 + '%' }} />
      </div>
    </li>
  );
}

export function DailyChallenges({ board, units, practice }: DailyProps) {
  const remaining = board.goals.filter((g) => g.progress < g.goal);
  const available = remaining.reduce((sum, g) => sum + g.reward, 0);
  return (
    <section class="daily" aria-labelledby="daily-title">
      <header>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4m8-4v4M3 10h18M9 15l2 2 4-4" />
        </svg>
        <div>
          <h3 id="daily-title">Daily challenges</h3>
          <strong>{available ? cash(available) + ' available today' : 'All rewards paid'}</strong>
        </div>
        <span>
          {board.goals.length - remaining.length}/{board.goals.length} complete
        </span>
      </header>
      <ul>
        {board.goals.map((goal) => (
          <GoalRow key={goal.kind} goal={goal} units={units} />
        ))}
      </ul>
      <small>{practice ? 'Paused in practice' : 'Paid automatically · Resets at midnight'}</small>
    </section>
  );
}
