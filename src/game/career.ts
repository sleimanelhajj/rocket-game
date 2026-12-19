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
import { loadPortalCareer, savePortalCareer } from './portal';
import { MAP_REVISION, VERSION, hasProgress, readCampaign, type Backup } from './campaign-save';
import { TARGETS, targetUnlocked } from '@/config/target-course';
import { RING_REWARD } from '@/sim/sky-rings';

export type RewardKind = 'distance' | 'upgrade';
export interface CareerStore {
  readonly career: ReadonlySignal<Career>;
  readonly distance: ReadonlySignal<number>;
  readonly earned: ReadonlySignal<number>;
  readonly rewardAvailable: ReadonlySignal<boolean>;
  readonly rewardBonus: ReadonlySignal<number>;
  readonly distanceDelta: ReadonlySignal<number | null>;
  readonly targetBonus: ReadonlySignal<number>;
  readonly ringBonus: ReadonlySignal<number>;
  readonly damage: ReadonlySignal<DamageMap>;
  readonly treeStrikes: ReadonlySignal<readonly TreeStrike[]>;
  readonly completedIds: ReadonlySignal<readonly number[]>;
  readonly persistent: ReadonlySignal<boolean>;
  readonly canReset: ReadonlySignal<boolean>;
  readonly canUndoReset: ReadonlySignal<boolean>;
  resetProgress(): boolean;
  undoReset(): boolean;
  begin(): void;
  advance(metres: number): void;
  collectRing(): void;
  finish(completed?: { targetId?: number; damage?: DamageMap; treeStrikes?: readonly TreeStrike[] }): void;
  buyNuclear(): boolean;
  buyVehicle(): boolean;
  grantReward(kind: RewardKind, track?: Track): boolean;
  buy(t: Track): boolean;
}

export function createCareerStore(): CareerStore {
  const career = signal<Career>(DEFAULT_CAREER);
  const distance = signal(0);
  const earned = signal(0);
  const rewardBonus = signal(0);
  const rewardAvailable = signal(false);
  const distanceDelta = signal<number | null>(null);
  let lastDistance: number | undefined;
  let upgraded = false;
  const targetBonus = signal(0);
  const ringBonus = signal(0);
  const completedIds = signal<readonly number[]>([]);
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
  try {
    const data = readCampaign(JSON.parse(loadPortalCareer() ?? 'null'));
    career.value = data.career;
    completedIds.value = data.completedIds;
    damage.value = data.damage;
    treeStrikes.value = data.treeStrikes;
    backup.value = data.backup;
  } catch (error) {
    if (!(error instanceof SyntaxError)) persistent.value = false;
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
      };
      const serialized = JSON.stringify(saveData);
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
    ringBonus.value = 0;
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
    const total = payout(reached, current) + ringBonus.peek();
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

  function collectRing() {
    if (!running) return;
    const current = career.peek();
    const cash = current.cash + RING_REWARD;
    if (!Number.isSafeInteger(cash)) return;
    batch(() => {
      ringBonus.value += RING_REWARD;
      earned.value += RING_REWARD;
      career.value = { ...current, cash };
    });
  }

  function awardCompletion(targetId?: number) {
    const current = career.peek();
    const target = TARGETS.find(
      (t) =>
        t.id === targetId &&
        (t.id !== 30 || (current.nuclearOwned && finaleReady(current))) &&
        targetUnlocked(current, t) &&
        !completedIds.peek().includes(t.id),
    );
    const bonus = target?.reward ?? 0;
    if (!Number.isSafeInteger(current.cash + bonus)) return;
    batch(() => {
      distanceDelta.value = upgraded && lastDistance !== undefined ? distance.peek() - lastDistance : null;
      lastDistance = distance.peek();
      upgraded = false;
      rewardAvailable.value = true;
      if (target) completedIds.value = [...completedIds.peek(), target.id];
      targetBonus.value = bonus;
      if (bonus) {
        earned.value = earned.peek() + bonus;
        career.value = { ...current, cash: current.cash + bonus };
      }
    });
  }

  function finish(completed?: {
    targetId?: number;
    damage?: DamageMap;
    treeStrikes?: readonly TreeStrike[];
  }) {
    if (!running) return;
    running = false;
    if (completed?.damage) damage.value = completed.damage;
    if (completed?.treeStrikes) treeStrikes.value = completed.treeStrikes;
    if (completed) awardCompletion(completed.targetId);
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
    const distancePay = earned.peek() - targetBonus.peek() - ringBonus.peek();
    const amount = kind === 'distance' ? Math.floor(1.5 * distancePay) : kind === 'upgrade' ? distancePay : 0;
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
      backup.value = undefined;
    });
    save();
    return true;
  }

  return {
    career,
    distance,
    earned,
    rewardBonus,
    distanceDelta,
    rewardAvailable,
    targetBonus,
    ringBonus,
    completedIds,
    damage,
    treeStrikes,
    persistent,
    canReset,
    canUndoReset,
    begin,
    advance,
    collectRing,
    finish,
    buyNuclear,
    buyVehicle,
    grantReward,
    buy,
    resetProgress,
    undoReset,
  };
}
