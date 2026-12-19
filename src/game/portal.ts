/** Optional CrazyGames HTML5 v3 integration. See docs/specs/portal.md. */
import { signal, type ReadonlySignal } from '@preact/signals';
import { STORAGE_KEY as KEY, supportsVehicles } from './campaign-save';
import { VEHICLES } from '@/config/career';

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
  data: Pick<Storage, 'getItem' | 'setItem'>;
}

interface Portal {
  muted: ReadonlySignal<boolean>;
  loadingDone(): void;
  gameplay(active: boolean): void;
  between(): Promise<void>;
  rewarded?: () => Promise<boolean>;
  dispose(): void;
}

const STAMP = KEY + ':saved-at';
let cloud: SDK['data'] | undefined;

// The game store owns the local save. A failed write can be retried on the next connection.
function upload(raw: string, time: number) {
  cloud?.setItem(KEY, JSON.stringify({ career: raw, time }));
}
export function savePortalCareer(raw: string) {
  if (import.meta.env.VITE_CRAZYGAMES !== 'full') return;
  try {
    const time = Date.now();
    localStorage.setItem(STAMP, String(time));
    upload(raw, time);
  } catch {
    // Local play remains available when Progress Save is disabled.
  }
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
  const local = localStorage.getItem(KEY);
  const time = Number(localStorage.getItem(STAMP)) || 0;
  const raw = data.getItem(KEY);
  cloud = data;
  if (!raw) {
    if (local && valid(local)) savePortalCareer(local);
    return;
  }
  const remote = JSON.parse(raw);
  const career = remote?.career ?? raw;
  if (typeof career !== 'string' || !valid(career)) return;
  const stamp = Number.isSafeInteger(remote.time) ? remote.time : 0;
  if (local && valid(local) && time > stamp) {
    upload(local, time);
    return;
  }
  if (local && local !== career) localStorage.setItem(KEY + ':before-cloud', local);
  localStorage.setItem(KEY, career);
  localStorage.setItem(STAMP, String(stamp));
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
export async function connectPortal(): Promise<Portal> {
  const mode = import.meta.env.VITE_CRAZYGAMES;
  const muted = signal(false);
  const offline: Portal = { muted, loadingDone() {}, gameplay() {}, async between() {}, dispose() {} };
  if ((mode !== 'basic' && mode !== 'full') || typeof window === 'undefined') return offline;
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
  if (full) optional(() => restore(sdk.data));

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
    if (!full || disposed || active || cancel) return Promise.resolve(false);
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
    rewarded: full && sdk.ad ? () => request('rewarded') : undefined,
    async between() {
      if (Date.now() >= nextBreak) await request('midgame');
    },
    dispose() {
      if (disposed) return;
      cancel?.();
      gameplay(false);
      loadingDone();
      disposed = true;
      document.removeEventListener('visibilitychange', visibilityChanged);
      cloud = undefined;
      optional(() => game.removeSettingsChangeListener(settings));
    },
  };
}
