/** Campaign distance readout and skip controls. See docs/specs/opening-route.md. */
import type { UnitSystem } from '@/config/settings-defaults';
import { ROUTE_SECONDS } from '@/render/camera/opening-route';

export function showRoute(units: UnitSystem, reduced: boolean, onEnd: () => void) {
  const overlay = document.createElement('section');
  overlay.className = 'opening-route';
  const caption = document.createElement('span');
  const value = document.createElement('strong');
  const label = document.createElement('small');
  label.textContent = 'to launch pad';
  const track = document.createElement('i');
  const skip = document.createElement('button');
  skip.textContent = 'Skip flight  ›';
  const panel = document.createElement('div');
  panel.append(caption, value, label, track);
  overlay.append(panel, skip);
  document.body.append(overlay);
  const duration = reduced ? 2.5 : ROUTE_SECONDS;
  const dispose = () => {
    overlay.remove();
    window.removeEventListener('keydown', key, true);
  };
  const finish = () => {
    if (!overlay.isConnected) return;
    dispose();
    onEnd();
  };
  function key(e: KeyboardEvent) {
    if (!e.repeat && (e.key === 'Escape' || e.code === 'Space')) {
      e.stopImmediatePropagation();
      e.preventDefault();
      finish();
    }
  }
  skip.onclick = finish;
  skip.focus();
  window.addEventListener('keydown', key, true);
  return {
    duration,
    dispose,
    update(seconds: number, remaining: number, total: number) {
      if (seconds >= duration) return finish();
      const heading =
        reduced || seconds < 1.25
          ? 'Voss’s command center'
          : remaining < 100
            ? 'Launch site'
            : 'Return to base';
      if (caption.textContent !== heading) caption.textContent = heading;
      const text =
        units === 'imperial'
          ? (remaining / 1609.344).toFixed(1) + ' mi'
          : (remaining / 1000).toFixed(1) + ' km';
      if (value.textContent !== text) value.textContent = text;
      track.style.setProperty('--position', (100 * (1 - remaining / total)).toFixed(2) + '%');
    },
  };
}
