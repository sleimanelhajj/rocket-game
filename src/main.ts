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
    loading?.remove();
    console.error(err);
    root.textContent = 'Failed to start the game. Your browser may not support WebGL2/WebGPU.';
  });
