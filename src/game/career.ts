/** Browser-local career with whole-metre awards. Spec: docs/specs/career.md. */
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import { DEFAULT_CAREER, PRICES, TRACKS, nextCost, rate, type Career, type Track } from '@/config/career';

export interface CareerStore {
  readonly career: ReadonlySignal<Career>;
  readonly distance: ReadonlySignal<number>;
  readonly earned: ReadonlySignal<number>;
  readonly persistent: ReadonlySignal<boolean>;
  readonly canUndoReset: ReadonlySignal<boolean>;
  resetProgress(): boolean;
  undoReset(): boolean;
  begin(): void;
  advance(metres: number): void;
  finish(): void;
  buy(t: Track): boolean;
}

const STORAGE_KEY = 'missile-launcher:career:v1';

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function whole(value: unknown, limit = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= limit ? value : 0;
}

function readCareer(data: Record<string, unknown>): Career {
  const saved = fields(data.levels);
  const levels = { ...DEFAULT_CAREER.levels };
  for (const t of TRACKS) {
    // All three previous Structure levels count as the single purchase.
    levels[t] = t === 'structure' ? Math.min(1, whole(saved[t], 3)) : whole(saved[t], PRICES[t].length);
  }
  return { cash: whole(data.cash), best: whole(data.best), levels };
}

function hasProgress(profile: Career): boolean {
  return profile.cash > 0 || TRACKS.some((track) => profile.levels[track] > 0);
}

export function createCareerStore(): CareerStore {
  const career = signal<Career>(DEFAULT_CAREER);
  const distance = signal(0);
  const earned = signal(0);
  const persistent = signal(true);
  const backup = signal<Career | undefined>(undefined);
  const canUndoReset = computed(() => !!backup.value);
  let running = false;
  try {
    const data = fields(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    career.value = readCareer(data);
    if (!hasProgress(career.value) && data.beforeReset) {
      const saved = readCareer(fields(data.beforeReset));
      if (hasProgress(saved)) backup.value = { ...saved, best: career.value.best };
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) persistent.value = false;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...career.peek(), beforeReset: backup.peek() }));
      persistent.value = true;
    } catch {
      persistent.value = false;
    }
  }

  function begin() {
    running = true;
    if (backup.peek()) {
      backup.value = undefined;
      save();
    }
    batch(() => {
      distance.value = 0;
      earned.value = 0;
    });
  }

  function advance(metres: number) {
    if (!running) return;
    const reached = Math.floor(metres);
    const previous = distance.peek();
    if (!Number.isSafeInteger(reached) || reached <= previous) return;
    const current = career.peek();
    const credit = (reached - previous) * rate(current);
    const cash = current.cash + credit;
    if (!Number.isSafeInteger(cash)) return;
    batch(() => {
      distance.value = reached;
      earned.value = earned.peek() + credit;
      career.value = { ...current, cash, best: Math.max(reached, current.best) };
    });
  }

  function finish() {
    if (!running) return;
    running = false;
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
    if (running || !hasProgress(current)) return false;
    batch(() => {
      backup.value = current;
      career.value = { ...DEFAULT_CAREER, best: current.best };
      distance.value = 0;
      earned.value = 0;
    });
    save();
    return true;
  }

  function undoReset(): boolean {
    const saved = backup.peek();
    if (running || !saved) return false;
    batch(() => {
      career.value = saved;
      backup.value = undefined;
    });
    save();
    return true;
  }

  return {
    career,
    distance,
    earned,
    persistent,
    canUndoReset,
    begin,
    advance,
    finish,
    buy,
    resetProgress,
    undoReset,
  };
}
