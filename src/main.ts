import { startGame } from '@/game/app';
import './main.css';
import { benchmarkEnabled } from './game/benchmark-flag';

const root = document.getElementById('app');
const loading = document.getElementById('loading');
if (!root) throw new Error('#app element missing');

const startup =
  import.meta.env.DEV && benchmarkEnabled(import.meta.env.DEV, location.search)
    ? import('./game/perf').then((m) => m.runBenchmark(root, startGame))
    : startGame(root);
startup
  .then(() => {
    requestAnimationFrame(() => {
      loading?.style.setProperty('--loaded', '100%');
      loading?.classList.add('ready');
      window.setTimeout(() => loading?.remove(), 350);
    });
  })
  .catch((err: unknown) => {
    loading?.classList.remove('compact');
    console.error(err);
    const status = loading?.querySelector('output');
    if (status)
      status.textContent = 'Could not start the game. Check your connection and browser graphics support.';
    const retry = document.createElement('button');
    retry.textContent = 'Retry';
    retry.onclick = () => location.reload();
    (loading ?? root).append(retry);
  });
