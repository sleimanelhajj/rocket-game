import './main.css';
import { benchmarkEnabled } from './game/benchmark-flag';

const root = document.getElementById('app');
const loading = document.getElementById('loading');
if (!root) throw new Error('#app element missing');

function showRetry(container: HTMLElement, message: string) {
  container.classList.remove('compact');
  const status = container.querySelector('output');
  if (status) status.textContent = message;
  if (container.querySelector('button')) return;
  const retry = document.createElement('button');
  retry.textContent = 'Retry';
  retry.onclick = () => location.reload();
  container.append(retry);
}

async function boot(root: HTMLElement) {
  const panel = loading ?? root;
  const slow = window.setTimeout(() => {
    showRetry(panel, 'Startup is taking longer than usual. Keep waiting or retry.');
  }, 30_000);
  try {
    const { startGame } = await import('@/game/app');
    if (import.meta.env.DEV && benchmarkEnabled(import.meta.env.DEV, location.search)) {
      const { runBenchmark } = await import('./game/perf');
      await runBenchmark(root, startGame);
    } else {
      await startGame(root);
    }
    requestAnimationFrame(() => {
      loading?.style.setProperty('--loaded', '100%');
      loading?.classList.add('ready');
      window.setTimeout(() => loading?.remove(), 350);
    });
  } catch (err) {
    console.error(err);
    showRetry(panel, 'Could not start the game. Check your connection and browser graphics support.');
  } finally {
    clearTimeout(slow);
  }
}
void boot(root);
