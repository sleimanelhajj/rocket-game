/** Optional CrazyGames HTML5 v3 integration. See docs/specs/portal.md. */
import { signal, type ReadonlySignal } from '@preact/signals';
import { STORAGE_KEY as KEY, supportsVehicles } from './campaign-save';
import { VEHICLES } from '@/config/career';
import { isPortalBuild } from '@/config/distribution';

type Settings = { muteAudio: boolean };
type Listener = (settings: Settings) => void;
type Ad = 'midgame' | 'rewarded';
interface SDK {
  init(): Promise<void>;
  environment: string;
  game: {
    settings: Settings;
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    addSettingsChangeListener(listener: Listener): void;
    removeSettingsChangeListener(listener: Listener): void;
  };
  ad: {
    requestAd(
      type: Ad,
      callbacks: {
        adStarted(): void;
        adFinished(): void;
        adError(): void;
      },
    ): void;
  };
  user?: {
    addAuthListener(listener: () => void): void;
    removeAuthListener(listener: () => void): void;
  };
  data: Pick<Storage, 'getItem' | 'setItem'>;
}

interface Portal {
  muted: ReadonlySignal<boolean>;
  loadingDone(): void;
  gameplay(active: boolean): void;
  between(): Promise<void>;
  rewarded?: () => Promise<boolean>;
  rewardReady?: ReadonlySignal<boolean>;
  dispose(): void;
}

interface CloudSession {
  data: SDK['data'];
  raw: string | null;
  career: string | null;
}
let cloud: CloudSession | undefined;

function currentSession() {
  if (!cloud) throw Error('Career storage unavailable');
  return cloud;
}

export function loadPortalCareer() {
  return import.meta.env.VITE_CRAZYGAMES === 'full' ? currentSession().career : localStorage.getItem(KEY);
}

export function savePortalCareer(career: string) {
  if (import.meta.env.VITE_CRAZYGAMES !== 'full') {
    localStorage.setItem(KEY, career);
    return;
  }
  const session = currentSession();
  // Never write a stale wallet after an account change or a competing save.
  if (session.data.getItem(KEY) !== session.raw) throw Error('Career changed');
  const raw = JSON.stringify({ career, time: Date.now() });
  session.data.setItem(KEY, raw);
  session.raw = raw;
  session.career = career;
}

function valid(raw: string) {
  try {
    const value = JSON.parse(raw);
    return (
      supportsVehicles(value?.version) &&
      Number.isInteger(value.vehicle) &&
      value.vehicle >= 0 &&
      value.vehicle < VEHICLES.length &&
      Number.isSafeInteger(value.cash) &&
      value.cash >= 0 &&
      Number.isSafeInteger(value.best) &&
      value.best >= 0 &&
      value.levels &&
      typeof value.levels === 'object' &&
      !Array.isArray(value.levels)
    );
  } catch {
    return false;
  }
}

function restore(data: SDK['data']) {
  const raw = data.getItem(KEY);
  const career = raw === null ? null : (JSON.parse(raw)?.career ?? raw);
  if (raw !== null && (typeof career !== 'string' || !valid(career))) return;

  // Only an unstamped Basic career is eligible for one-time migration.
  // The backup marks this browser as migrated across guest/account switches.
  const backup = KEY + ':before-cloud';
  let basic: string | null = null;
  optional(() => {
    if (localStorage.getItem(backup) !== null || localStorage.getItem(KEY + ':saved-at') !== null) return;
    const local = localStorage.getItem(KEY);
    if (!local || !valid(local)) return;
    localStorage.setItem(backup, local);
    basic = local;
  });
  cloud = { data, raw, career };
  if (raw === null && basic) {
    cloud.career = basic;
    try {
      savePortalCareer(basic);
    } catch {
      cloud = undefined;
      localStorage.removeItem(backup);
    }
  }
}

async function initialize() {
  const host = window as Window & { CrazyGames?: { SDK: SDK } };
  if (!host.CrazyGames) {
    const script = document.createElement('script');
    script.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
    await new Promise<void>((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = reject;
      document.head.append(script);
    });
  }
  const sdk = host.CrazyGames?.SDK;
  if (!sdk) return;
  await sdk.init();
  return sdk.environment === 'local' || sdk.environment === 'crazygames' ? sdk : undefined;
}

function optional(action: () => void) {
  try {
    action();
  } catch {
    /* An unavailable SDK feature must not interrupt play. */
  }
}

const INTERVAL = 180_000;
const REWARD_COOLDOWN = 60_000;
export async function connectPortal(): Promise<Portal> {
  const mode = import.meta.env.VITE_CRAZYGAMES;
  cloud = undefined;
  const muted = signal(false);
  const offline: Portal = { muted, loadingDone() {}, gameplay() {}, async between() {}, dispose() {} };
  if (!isPortalBuild() || typeof window === 'undefined') return offline;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sdk = await Promise.race([
    initialize().catch(() => undefined),
    new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), 10_000);
    }),
  ]);
  clearTimeout(timer);
  if (!sdk) return offline;
  const full = mode === 'full';
  const rewardReady = signal(full && typeof sdk.ad?.requestAd === 'function');
  let cooldown: ReturnType<typeof setTimeout> | undefined;
  const game = sdk.game;
  let playing = false;
  let active = false;
  let loading = true;
  let disposed = false;
  let adPlaying = false;
  let platformMute = false;
  let cancel: (() => void) | undefined;
  let nextBreak = Date.now() + INTERVAL;
  const updateMute = () => {
    muted.value = document.hidden || platformMute || adPlaying;
  };
  const settings: Listener = (value) => {
    platformMute = Boolean(value.muteAudio);
    updateMute();
  };
  optional(() => game.loadingStart());
  optional(() => settings(game.settings));
  optional(() => game.addSettingsChangeListener(settings));
  function signedIn() {
    if (disposed) return;
    cloud = undefined;
    location.reload();
  }
  if (full) {
    optional(() => restore(sdk.data));
    optional(() => sdk.user?.addAuthListener(signedIn));
  }

  function gameplay(requested: boolean) {
    if (disposed || cancel) return;
    playing = requested;
    const next = playing && !document.hidden;
    if (next === active) return;
    active = next;
    optional(() => (next ? game.gameplayStart() : game.gameplayStop()));
  }
  function visibilityChanged() {
    updateMute();
    gameplay(playing);
  }
  document.addEventListener('visibilitychange', visibilityChanged);
  updateMute();

  function loadingDone() {
    if (!loading) return;
    loading = false;
    optional(() => game.loadingStop());
  }

  function request(type: Ad) {
    if (!full || disposed || playing || document.hidden || cancel || typeof sdk?.ad?.requestAd !== 'function')
      return Promise.resolve(false);
    if (type === 'rewarded' && !rewardReady.peek()) return Promise.resolve(false);
    nextBreak = Date.now() + INTERVAL;
    return new Promise<boolean>((resolve) => {
      const root = document.getElementById('app');
      const inert = Boolean(root?.inert);
      if (root) root.inert = true;
      const blocker = document.createElement('div');
      blocker.textContent = 'Loading ad…';
      blocker.setAttribute('role', 'status');
      blocker.style.cssText =
        'position:fixed;inset:0;z-index:999;display:grid;place-items:center;background:#091116cc;color:white';
      document.body.append(blocker);
      const block = (event: Event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const inputs = [
        'keydown',
        'keyup',
        'pointerdown',
        'pointerup',
        'click',
        'wheel',
        'touchstart',
      ] as const;
      for (const name of inputs) window.addEventListener(name, block, { capture: true, passive: false });
      const abort = () => finish(false);
      cancel = abort;
      let timeout = setTimeout(abort, 30_000);
      function finish(success: boolean) {
        if (cancel !== abort) return;
        cancel = undefined;
        clearTimeout(timeout);
        for (const name of inputs) window.removeEventListener(name, block, true);
        blocker.remove();
        if (root) root.inert = inert;
        adPlaying = false;
        if (success) {
          rewardReady.value = false;
          clearTimeout(cooldown);
          cooldown = setTimeout(() => {
            rewardReady.value = true;
          }, REWARD_COOLDOWN);
        }
        updateMute();
        resolve(success);
      }
      try {
        sdk!.ad.requestAd(type, {
          adStarted() {
            if (cancel !== abort) return;
            clearTimeout(timeout);
            timeout = setTimeout(abort, 180_000);
            adPlaying = true;
            updateMute();
          },
          adFinished: () => finish(true),
          adError: abort,
        });
      } catch {
        abort();
      }
    });
  }
  return {
    muted,
    loadingDone,
    gameplay,
    rewardReady,
    rewarded: rewardReady.peek() ? () => request('rewarded') : undefined,
    async between() {
      if (Date.now() >= nextBreak) await request('midgame');
    },
    dispose() {
      if (disposed) return;
      cancel?.();
      clearTimeout(cooldown);
      gameplay(false);
      loadingDone();
      disposed = true;
      document.removeEventListener('visibilitychange', visibilityChanged);
      cloud = undefined;
      if (full) optional(() => sdk.user?.removeAuthListener(signedIn));
      optional(() => game.removeSettingsChangeListener(settings));
    },
  };
}
