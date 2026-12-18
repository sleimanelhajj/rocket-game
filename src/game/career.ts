/** Browser-local career with whole-metre awards. Spec: docs/specs/career.md. */
import { canEquip, finaleReady } from '@/config/finale';
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import {
  DEFAULT_CAREER,
  NUCLEAR_PRICE,
  TRACKS,
  canBuyVehicle,
  nextVehicle,
  nextCost,
  trackCap,
  payout,
  type Career,
  type Track,
} from '@/config/career';
import { NO_DAMAGE, NO_STRIKES, type TreeStrike, type DamageMap } from '@/sim/world/building-damage';
import { savePortalCareer } from './portal';
import type { DailyBoard } from '@/config/daily-challenges';
import {
  MAP_REVISION,
  STORAGE_KEY,
  VERSION,
  hasProgress,
  readCampaign,
  whole,
  type Backup,
} from './campaign-save';
import { clearedCourseIds, TARGETS, targetUnlocked } from '@/config/target-course';
import { completeDaily, dayNumber, newBoard, restoreBoard, savedBoard } from './daily-challenges';

export type RewardKind = 'distance' | 'daily' | 'upgrade';
export interface CareerStore {
  readonly career: ReadonlySignal<Career>;
  readonly distance: ReadonlySignal<number>;
  readonly earned: ReadonlySignal<number>;
  readonly waveBonus: ReadonlySignal<number>;
  readonly rewardAvailable: ReadonlySignal<boolean>;
  readonly rewardBonus: ReadonlySignal<number>;
  readonly distanceDelta: ReadonlySignal<number | null>;
  readonly targetBonus: ReadonlySignal<number>;
  readonly damage: ReadonlySignal<DamageMap>;
  readonly treeStrikes: ReadonlySignal<readonly TreeStrike[]>;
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
  finish(completed?: {
    targetId?: number;
    waveBonus?: number;
    damage?: DamageMap;
    treeStrikes?: readonly TreeStrike[];
  }): void;
  buyNuclear(): boolean;
  buyVehicle(): boolean;
  grantReward(kind: RewardKind, track?: Track): boolean;
  buy(t: Track): boolean;
}

export function createCareerStore(): CareerStore {
  const career = signal<Career>(DEFAULT_CAREER);
  const distance = signal(0);
  const earned = signal(0);
  const waveBonus = signal(0);
  const rewardBonus = signal(0);
  const rewardAvailable = signal(false);
  const distanceDelta = signal<number | null>(null);
  let lastDistance: number | undefined;
  let upgraded = false;
  const targetBonus = signal(0);
  const completedIds = signal<readonly number[]>([]);
  const dailyBonus = signal(0);
  const damage = signal<DamageMap>(NO_DAMAGE);
  const treeStrikes = signal(NO_STRIKES);
  const persistent = signal(true);
  const backup = signal<Backup | undefined>(undefined);
  const canUndoReset = computed(() => !!backup.value);
  const canReset = computed(
    () =>
      !canUndoReset.value &&
      (treeStrikes.value.length > 0 ||
        damage.value.size > 0 ||
        hasProgress(career.value, completedIds.value)),
  );
  let running = false;
  let savedDaily: unknown;
  try {
    const data = readCampaign(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    career.value = data.career;
    completedIds.value = data.completedIds;
    damage.value = data.damage;
    treeStrikes.value = data.treeStrikes;
    savedDaily = data.daily;
    backup.value = data.backup;
  } catch (error) {
    if (!(error instanceof SyntaxError)) persistent.value = false;
  }

  const courseCleared = () => clearedCourseIds(completedIds.peek()).length === TARGETS.length;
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
      const before = backup.peek();
      const saveData = {
        version: VERSION,
        mapRevision: MAP_REVISION,
        ...career.peek(),
        completedIds: completedIds.peek().length ? completedIds.peek() : undefined,
        damage: damage.peek().size ? [...damage.peek()] : undefined,
        treeStrikes: treeStrikes.peek().length ? treeStrikes.peek() : undefined,
        beforeReset: before
          ? { ...before, damage: before.damage?.size ? [...before.damage] : undefined }
          : undefined,
        daily: hasDailyHistory ? savedBoard(daily.peek()) : undefined,
      };
      const serialized = JSON.stringify(saveData);
      localStorage.setItem(STORAGE_KEY, serialized);
      savePortalCareer(serialized);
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
    waveBonus.value = 0;
    distanceDelta.value = null;
    rewardAvailable.value = false;
    rewardBonus.value = 0;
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

  function awardCompletion(targetId?: number, wavePay = 0) {
    refreshDaily();
    const current = career.peek();
    const target = TARGETS.find(
      (t) =>
        t.id === targetId &&
        (t.id !== 30 || (current.nuclearOwned && finaleReady(current))) &&
        targetUnlocked(current, t) &&
        !completedIds.peek().includes(t.id),
    );
    const bonus = target?.reward ?? 0;
    const result = completeDaily(daily.peek(), distance.peek(), bonus > 0);
    const wave = whole(wavePay);
    const total = bonus + result.bonus + wave;
    if (!Number.isSafeInteger(current.cash + total)) return;
    hasDailyHistory = true;
    batch(() => {
      distanceDelta.value = upgraded && lastDistance !== undefined ? distance.peek() - lastDistance : null;
      lastDistance = distance.peek();
      upgraded = false;
      waveBonus.value = wave;
      rewardAvailable.value = true;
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

  function finish(completed?: {
    targetId?: number;
    waveBonus?: number;
    damage?: DamageMap;
    treeStrikes?: readonly TreeStrike[];
  }) {
    if (!running) return;
    running = false;
    if (completed?.damage) damage.value = completed.damage;
    if (completed?.treeStrikes) treeStrikes.value = completed.treeStrikes;
    if (completed) awardCompletion(completed.targetId, completed.waveBonus);
    save();
  }

  function buyNuclear() {
    const profile = career.peek();
    if (running || !canEquip(profile) || profile.nuclearOwned || profile.cash < NUCLEAR_PRICE) return false;
    career.value = { ...profile, nuclearOwned: true, cash: profile.cash - NUCLEAR_PRICE };
    save();
    return true;
  }
  function buyVehicle() {
    const current = career.peek();
    const next = nextVehicle(current);
    if (running || !next || !canBuyVehicle(current)) return false;
    upgraded = true;
    career.value = { ...current, vehicle: current.vehicle + 1, cash: current.cash - next.price };
    save();
    return true;
  }

  function grantReward(kind: RewardKind, track?: Track) {
    if (running || !rewardAvailable.peek()) return false;
    const current = career.peek();
    const levels = { ...current.levels };
    if (kind === 'upgrade') {
      if (track !== undefined && (!TRACKS.includes(track) || nextCost(current, track) === null)) return false;
      let advanced = false;
      for (const key of TRACKS) {
        const cap = trackCap(current, key);
        if (levels[key] >= cap) continue;
        levels[key]++;
        advanced = true;
      }
      if (!advanced) return false;
    }
    // Use the settled amount even when the player bought Income after this flight.
    const distancePay = earned.peek() - targetBonus.peek() - dailyBonus.peek() - waveBonus.peek();
    const amount =
      kind === 'daily'
        ? dailyBonus.peek()
        : kind === 'distance'
          ? Math.floor(1.5 * distancePay)
          : kind === 'upgrade'
            ? distancePay
            : 0;
    if (
      (amount <= 0 && kind !== 'upgrade') ||
      !Number.isSafeInteger(current.cash + amount) ||
      !Number.isSafeInteger(earned.peek() + amount)
    )
      return false;
    batch(() => {
      rewardAvailable.value = false;
      rewardBonus.value = amount;
      if (kind === 'upgrade') upgraded = true;
      earned.value += amount;
      career.value = { ...current, levels, cash: current.cash + amount };
    });
    save();
    return true;
  }

  function buy(t: Track): boolean {
    if (running || !TRACKS.includes(t)) return false;
    const current = career.peek();
    const cost = nextCost(current, t);
    if (cost === null || cost > current.cash) return false;
    upgraded = true;
    const levels = { ...current.levels, [t]: current.levels[t] + 1 };
    career.value = { ...current, cash: current.cash - cost, levels };
    save();
    return true;
  }
  function resetProgress(): boolean {
    const current = career.peek();
    if (running || !canReset.peek()) return false;
    batch(() => {
      lastDistance = undefined;
      upgraded = false;
      backup.value = {
        ...current,
        completedIds: completedIds.peek(),
        damage: damage.peek(),
        treeStrikes: treeStrikes.peek(),
      };
      treeStrikes.value = NO_STRIKES;
      damage.value = NO_DAMAGE;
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
      const { completedIds: ids, damage: before, treeStrikes: trees, ...profile } = saved;
      treeStrikes.value = trees ?? NO_STRIKES;
      damage.value = before ?? NO_DAMAGE;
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
    waveBonus,
    rewardBonus,
    distanceDelta,
    rewardAvailable,
    targetBonus,
    completedIds,
    damage,
    treeStrikes,
    dailyBonus,
    daily,
    refreshDaily,
    persistent,
    canReset,
    canUndoReset,
    begin,
    advance,
    finish,
    buyNuclear,
    buyVehicle,
    grantReward,
    buy,
    resetProgress,
    undoReset,
  };
}
