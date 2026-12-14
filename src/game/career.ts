/** Browser-local career with whole-metre awards. Spec: docs/specs/career.md. */
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import { DEFAULT_CAREER, PRICES, TRACKS, nextCost, payout, type Career, type Track } from '@/config/career';
import type { DailyBoard } from '@/config/daily-challenges';
import { TARGETS } from '@/config/target-course';
import { completeDaily, dayNumber, newBoard, restoreBoard, savedBoard } from './daily-challenges';

export interface CareerStore {
  readonly career: ReadonlySignal<Career>;
  readonly distance: ReadonlySignal<number>;
  readonly earned: ReadonlySignal<number>;
  readonly targetBonus: ReadonlySignal<number>;
  readonly completedIds: ReadonlySignal<readonly number[]>;
  readonly dailyBonus: ReadonlySignal<number>;
  readonly daily: ReadonlySignal<DailyBoard>;
  readonly persistent: ReadonlySignal<boolean>;
  readonly canReset: ReadonlySignal<boolean>;
  readonly canUndoReset: ReadonlySignal<boolean>;
  resetProgress(): boolean;
  undoReset(): boolean;
  begin(): void;
  advance(metres: number): void;
  refreshDaily(): void;
  finish(completed?: { targetId?: number; ringBonus?: number }): void;
  buy(t: Track): boolean;
}

const STORAGE_KEY = 'missile-launcher:career:v1';
const VERSION = 2;
const LEGACY_LEVELS: Record<Track, readonly number[]> = {
  fuel: [0, 13, 27, 40],
  propulsion: [0, 13, 27, 40],
  controls: [0, 1, 14, 40],
  structure: [0, 2, 2, 2],
  income: [0, 10, 20, 40],
};

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function whole(value: unknown, limit = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= limit ? value : 0;
}

function readCareer(data: Record<string, unknown>, legacy: boolean): Career {
  const saved = fields(data.levels);
  const levels = { ...DEFAULT_CAREER.levels };
  for (const t of TRACKS) {
    levels[t] = legacy ? (LEGACY_LEVELS[t][whole(saved[t], 3)] ?? 0) : whole(saved[t], PRICES[t].length);
  }
  return { cash: whole(data.cash), best: whole(data.best), levels };
}

function readCompleted(ids: unknown): readonly number[] {
  return Array.isArray(ids) ? TARGETS.filter((t) => ids.includes(t.id)).map((t) => t.id) : [];
}

function hasProgress(profile: Career, ids: readonly number[]): boolean {
  return ids.length > 0 || profile.cash > 0 || TRACKS.some((track) => profile.levels[track] > 0);
}

export function createCareerStore(): CareerStore {
  const career = signal<Career>(DEFAULT_CAREER);
  const distance = signal(0);
  const earned = signal(0);
  const targetBonus = signal(0);
  const completedIds = signal<readonly number[]>([]);
  const dailyBonus = signal(0);
  const persistent = signal(true);
  const backup = signal<(Career & { completedIds: readonly number[] }) | undefined>(undefined);
  const canUndoReset = computed(() => !!backup.value);
  const canReset = computed(() => !canUndoReset.value && hasProgress(career.value, completedIds.value));
  let running = false;
  let savedDaily: unknown;
  try {
    const data = fields(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    const legacy = data.version === undefined || data.version === 1;
    career.value = readCareer(data, legacy);
    completedIds.value = readCompleted(data.completedIds);
    savedDaily = data.daily;
    if (data.beforeReset) {
      const raw = fields(data.beforeReset);
      // Older resets kept clears on the active save, outside the backup.
      const oldFormat = raw.completedIds === undefined;
      const saved = readCareer(raw, legacy);
      const ids = readCompleted(raw.completedIds);
      const activeIds = oldFormat ? [] : completedIds.value;
      if (!hasProgress(career.value, activeIds) && hasProgress(saved, ids)) {
        backup.value = { ...saved, best: career.value.best, completedIds: oldFormat ? completedIds.value : ids };
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) persistent.value = false;
  }

  const courseCleared = () => completedIds.peek().length === TARGETS.length;
  const daily = signal(
    restoreBoard(dayNumber(new Date()), career.peek().levels, savedDaily, courseCleared()),
  );
  // Once recorded, keep the latest board date even if midnight just cleared all counters.
  let hasDailyHistory = savedDaily !== undefined;

  function refreshDaily() {
    const day = dayNumber(new Date());
    if (day > daily.peek().day) daily.value = newBoard(day, career.peek().levels, courseCleared());
  }

  function save() {
    try {
      const saveData = {
        version: VERSION,
        ...career.peek(),
        completedIds: completedIds.peek().length ? completedIds.peek() : undefined,
        beforeReset: backup.peek(),
        daily: hasDailyHistory ? savedBoard(daily.peek()) : undefined,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
      persistent.value = true;
    } catch {
      persistent.value = false;
    }
  }

  function clearResult() {
    distance.value = 0;
    earned.value = 0;
    targetBonus.value = 0;
    dailyBonus.value = 0;
  }

  function begin() {
    running = true;
    if (backup.peek()) {
      backup.value = undefined;
      save();
    }
    batch(clearResult);
  }

  function advance(metres: number) {
    if (!running) return;
    const reached = Math.floor(metres);
    const previous = distance.peek();
    if (!Number.isSafeInteger(reached) || reached <= previous) return;
    const current = career.peek();
    const total = payout(reached, current);
    const cash = current.cash + (total - earned.peek());
    if (!Number.isSafeInteger(cash)) return;
    batch(() => {
      distance.value = reached;
      earned.value = total;
      if (cash !== current.cash || reached > current.best) {
        career.value = { ...current, cash, best: Math.max(reached, current.best) };
      }
    });
  }

  function awardCompletion(targetId?: number, ringBonus = 0) {
    refreshDaily();
    const current = career.peek();
    const target = TARGETS.find((t) => t.id === targetId && !completedIds.peek().includes(t.id));
    const bonus = target?.reward ?? 0;
    const result = completeDaily(daily.peek(), distance.peek(), bonus > 0);
    const total = bonus + result.bonus + whole(ringBonus);
    if (!Number.isSafeInteger(current.cash + total)) return;
    hasDailyHistory = true;
    batch(() => {
      daily.value = result.board;
      if (target) completedIds.value = [...completedIds.peek(), target.id];
      targetBonus.value = bonus;
      dailyBonus.value = result.bonus;
      if (total) {
        earned.value = earned.peek() + total;
        career.value = { ...current, cash: current.cash + total };
      }
    });
  }

  function finish(completed?: { targetId?: number; ringBonus?: number }) {
    if (!running) return;
    running = false;
    if (completed) awardCompletion(completed.targetId, completed.ringBonus);
    save();
  }

  function buy(t: Track): boolean {
    if (running || !TRACKS.includes(t)) return false;
    const current = career.peek();
    const cost = nextCost(current, t);
    if (cost === null || cost > current.cash) return false;
    const levels = { ...current.levels, [t]: current.levels[t] + 1 };
    career.value = { ...current, cash: current.cash - cost, levels };
    save();
    return true;
  }
  function resetProgress(): boolean {
    const current = career.peek();
    if (running || !canReset.peek()) return false;
    batch(() => {
      backup.value = { ...current, completedIds: completedIds.peek() };
      completedIds.value = [];
      career.value = { ...DEFAULT_CAREER, best: current.best };
      clearResult();
    });
    save();
    return true;
  }

  function undoReset(): boolean {
    const saved = backup.peek();
    if (running || !saved) return false;
    batch(() => {
      const { completedIds: ids, ...profile } = saved;
      career.value = profile;
      completedIds.value = ids;
      // Undo after midnight may close the last available site under a new daily goal.
      if (courseCleared()) {
        const board = daily.peek();
        daily.value = restoreBoard(board.day, profile.levels, savedBoard(board), true);
      }
      backup.value = undefined;
    });
    save();
    return true;
  }

  return {
    career,
    distance,
    earned,
    targetBonus,
    completedIds,
    dailyBonus,
    daily,
    refreshDaily,
    persistent,
    canReset,
    canUndoReset,
    begin,
    advance,
    finish,
    buy,
    resetProgress,
    undoReset,
  };
}
