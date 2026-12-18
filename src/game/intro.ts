import { effect, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import { assetUrl } from '@/core/runtime-assets';

import type { CourseTarget } from '@/config/target-course';
import { releaseKey } from './release-key';
import './briefing.css';

const seen = releaseKey('missile-launcher:broadcast:v6');

function objectiveCard(next: CourseTarget) {
  const card = document.createElement('section');
  card.className = 'mission-film';
  const label = document.createElement('span');
  const title = document.createElement('strong');
  const detail = document.createElement('div');
  label.textContent = next.plot ? 'Intercept   /   Eliminate commander' : 'Next objective';
  title.textContent = next.name;
  detail.textContent =
    next.id === 30
      ? 'Equip Nuclear · Hit the amber zone outside the shield'
      : (next.plot ?? '$' + next.reward.toLocaleString('en-US') + ' reward');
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
  wash.style.cssText = 'position:fixed;inset:0;z-index:9998;pointer-events:none;background:#fffcea';
  wash.style.opacity = reduced ? '0.22' : '0.54';
  if (!reduced) wash.animate?.([{ opacity: 1 }, { opacity: 0.54 }], { duration: 600, easing: 'ease-out' });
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
) {
  const mission = next !== undefined;
  const panel = document.createElement('div');
  panel.style.cssText =
    'position:fixed;inset:0;background:#080d12;z-index:9999;display:grid;place-items:center;';
  const film = document.createElement('video');
  film.style.cssText = 'width:100%;height:100%;object-fit:contain;position:absolute';
  film.playsInline = true;
  film.preload = 'auto';
  film.volume = volume;
  const skip = document.createElement('button');
  const sound = document.createElement('button');
  skip.textContent = mission ? 'Continue  ›' : 'Skip intro  ›';
  sound.textContent = 'Sound on';
  let silent = false;
  const off = effect(() => {
    film.muted = mute.value || silent || !volume;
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
  if (next) panel.append(objectiveCard(next));
  // The fixed game root has its own stacking context below the loading screen.
  parent.ownerDocument.body.append(panel);
  return new Promise<void>((resolve) => {
    let closed = false;
    function finish(watched = true) {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      off();
      film.ontimeupdate = film.onplaying = null;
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
      silent = !silent;
      film.muted = mute.peek() || silent || !volume;
      sound.textContent = silent ? 'Sound off' : 'Sound on';
    };
    film.onended = () => finish();
    film.onerror = () => finish(false);
    const clip = next?.briefing ?? (next?.plot ? 'host' + next.id : (next?.model ?? 'end'));
    film.src = assetUrl(mission ? '/assets/intel/' + clip + '.webm' : '/assets/intro.webm');

    void film.play().catch(() => {
      if (closed) return;
      silent = true;
      film.muted = true;
      sound.textContent = 'Sound off';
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
  return ready || (!first && screen !== 'flight');
}
