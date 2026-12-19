import { effect, signal, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import { assetUrl } from '@/core/runtime-assets';

import type { CourseTarget } from '@/config/target-course';
import { missionInstruction, regionFor } from '@/config/campaign-regions';
import { releaseKey } from './release-key';
import './briefing.css';

const seen = releaseKey('missile-launcher:broadcast:v6');
const FINALE_GAIN = 10 ** (-2 / 20);

function objectiveCard(next: CourseTarget, hasLandmark: boolean) {
  const card = document.createElement('section');
  card.className = 'mission-film';
  const label = document.createElement('span');
  const title = document.createElement('strong');
  const detail = document.createElement('div');
  label.textContent = regionFor(next.id);
  title.textContent = next.name;
  detail.textContent =
    next.id === 30
      ? 'Equip Nuclear · Hit the amber zone outside the shield'
      : missionInstruction(next.id, hasLandmark) ||
        next.plot ||
        '$' + next.reward.toLocaleString('en-US') + ' reward';
  card.append(label, title, detail);
  return card;
}
export function needsBriefing() {
  try {
    return !localStorage.getItem(seen);
  } catch {
    return true;
  }
}
export function missionVolume({ masterVolume, effectsVolume }: Settings) {
  return masterVolume * effectsVolume;
}

export function victoryWash(parent: HTMLElement, reduced: boolean) {
  const wash = parent.ownerDocument.createElement('div');
  wash.style.cssText = 'position:fixed;inset:0;z-index:9998;pointer-events:none;background:#fff';
  wash.style.opacity = reduced ? '0.22' : '1';

  parent.ownerDocument.body.append(wash);
  return wash;
}

/** A blocked codec or an interrupted connection can never trap the player. */
export function briefing(
  parent: HTMLElement,
  mute: ReadonlySignal<boolean>,
  volume: number,
  next?: CourseTarget | null,
  wash?: HTMLElement,
  hasLandmark = true,
  reducedMotion = false,
) {
  const mission = next !== undefined;
  const panel = document.createElement('div');
  panel.style.cssText =
    'position:fixed;inset:0;background:#080d12;z-index:9999;display:grid;place-items:center;';
  const film = document.createElement('video');
  film.style.cssText = 'width:100%;height:100%;object-fit:contain;position:absolute';
  film.playsInline = true;
  film.preload = 'auto';
  const call = next?.id === 42 ? 'column-order' : next?.id === 30 ? 'base-fallen' : undefined;
  const voice = call ? new Audio(assetUrl('/assets/audio/' + call + '.mp3')) : null;
  if (voice) voice.volume = volume;
  film.volume = volume * (next === null ? FINALE_GAIN : voice ? 0.18 : 1);
  const skip = document.createElement('button');
  const sound = document.createElement('button');
  skip.textContent = mission ? 'Continue  ›' : 'Skip intro  ›';
  const silent = signal(false);
  const off = effect(() => {
    film.muted = mute.value || silent.value || !volume;
    if (voice) voice.muted = film.muted;
    sound.textContent = silent.value ? 'Sound off' : 'Sound on';
    sound.hidden = mute.value || !volume;
  });
  for (const b of [skip, sound])
    b.style.cssText =
      'background:#0a121be0;color:white;border:1px solid #ffffff58;padding:10px 17px;font:600 14px system-ui;border-radius:5px;cursor:pointer';
  const row = document.createElement('div');
  row.style.cssText = 'position:absolute;right:3%;top:max(4%,env(safe-area-inset-top));display:flex;gap:8px';
  row.append(sound, skip);
  panel.append(film);
  if (wash) {
    wash.style.zIndex = 'auto';
    panel.append(wash);
    film.onplaying = () => wash.remove();
  }
  panel.append(row);
  if (next) panel.append(objectiveCard(next, hasLandmark));
  // The fixed game root has its own stacking context below the loading screen.
  parent.ownerDocument.body.append(panel);
  return new Promise<void>((resolve) => {
    let closed = false;
    let holding = false;
    function finish(watched = true) {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      off();
      film.ontimeupdate = film.onplaying = film.onended = null;
      if (voice) {
        voice.onended = null;
        voice.pause();
      }
      film.pause();
      film.removeAttribute('src');
      panel.remove();
      window.removeEventListener('keydown', key, true);
      try {
        if (!mission && watched) localStorage.setItem(seen, '1');
      } catch {
        /* ephemeral */
      }
      resolve();
    }
    function key(e: KeyboardEvent) {
      if (!e.repeat && (e.key === 'Escape' || e.code === 'Space')) {
        e.stopImmediatePropagation();
        e.preventDefault();
        finish();
      }
    }
    const stall = mission ? 4500 : 30000;
    let timeout = setTimeout(() => finish(false), stall);
    film.ontimeupdate = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => finish(false), stall);
    };
    window.addEventListener('keydown', key, true);
    skip.onclick = () => finish();
    skip.focus();
    sound.onclick = () => {
      silent.value = !silent.peek();
    };
    if (voice) {
      film.addEventListener(
        'playing',
        () => {
          if (!closed)
            void voice.play().catch(() => {
              if (holding || film.ended) finish();
            });
        },
        { once: true },
      );
      voice.onended = () => {
        if (holding || film.ended) finish();
      };
    }
    film.onended = () => {
      if (!voice || voice.paused || voice.ended) return finish();
      // The score has finished. Show the last well-lit shot under the longer radio call.
      // Seeking clears HTMLMediaElement.ended, so track the hold independently.
      holding = true;
      film.ontimeupdate = null;
      clearTimeout(timeout);
      timeout = setTimeout(() => finish(), 7000);
      if (Number.isFinite(film.duration) && film.duration > 0.3) {
        try {
          film.currentTime = film.duration - 0.3;
          if (!reducedMotion) film.classList.add('mission-radio-hold');
        } catch {
          // A non-seekable stream can keep its last frame until the call ends.
        }
      }
    };
    film.onerror = () => finish(false);
    const clip = next?.briefing ?? (next?.plot ? 'host' + next.id : (next?.model ?? 'end'));
    film.src = assetUrl(mission ? '/assets/intel/' + clip + '.webm' : '/assets/intro.webm');

    void film.play().catch(() => {
      if (closed) return;
      silent.value = true;
      void film.play().catch(() => finish(false));
    });
  });
}

/** Let the pad and its first shader uploads paint before displaying interactive controls. */
export async function waitForPad(
  intro: Promise<void> | undefined,
  schedule: (draw: () => void) => void = requestAnimationFrame,
) {
  const painted = new Promise<void>((resolve) => schedule(() => schedule(() => schedule(resolve))));
  await Promise.all([intro, painted]);
}

export function canShowGame(first: boolean, ready: boolean, screen: string) {
  return ready || (first ? screen === 'menu' : screen !== 'flight');
}
