/** Local daily scenario results, independent of career. See play-modes.md. */
import { signal } from '@preact/signals';
import { scenarioFor, type Scenario } from '@/config/scenarios';

const utcDay = () => Math.floor(Date.now() / 86400000);
const key = (day: number) => 'missile-launcher:scenario:v1:' + day;

function readBest(day: number) {
  try {
    const raw = localStorage.getItem(key(day));
    const best = Number(raw);
    if (raw && Number.isSafeInteger(best) && best >= 0) return best;
  } catch {
    /* Storage can be disabled. */
  }
  return null;
}

function better(goal: Scenario, candidate: number | null, best: number | null) {
  if (candidate === null) return best;
  if (best === null) return candidate;
  if (goal.metric !== 'landing') return Math.max(best, candidate);
  return Math.abs(candidate - goal.goalM) < Math.abs(best - goal.goalM) ? candidate : best;
}

export function createScenarios() {
  const day = utcDay();
  const scenario = signal(scenarioFor(day, readBest(day)));
  const scenarioScoreM = signal(0);
  function refresh() {
    const next = utcDay();
    if (next !== scenario.peek().day) scenario.value = scenarioFor(next, readBest(next));
  }
  function advance(distance: number, altitudeM: number) {
    const metric = scenario.peek().metric;
    const score = Math.floor(metric === 'altitude' ? altitudeM : distance);
    scenarioScoreM.value = metric === 'landing' ? score : Math.max(scenarioScoreM.peek(), score);
  }
  function finish(ground: boolean) {
    const goal = scenario.peek();
    if (goal.metric === 'landing' && !ground) return;
    const saved = readBest(goal.day);
    const best = better(goal, scenarioScoreM.peek(), better(goal, saved, goal.bestM));
    scenario.value = scenarioFor(goal.day, best);
    if (best === saved) return;
    try {
      localStorage.setItem(key(goal.day), String(best));
    } catch {
      /* Keep today's result in memory. */
    }
  }
  return { scenario, scenarioScoreM, refresh, advance, finish };
}
