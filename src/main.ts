import { startGame } from '@/game/app';
import './main.css';

const root = document.getElementById('app');
if (!root) throw new Error('#app element missing');

startGame(root).catch((err: unknown) => {
  console.error(err);
  root.textContent = 'Failed to start the game. Your browser may not support WebGL2/WebGPU.';
});
