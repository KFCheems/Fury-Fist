import './ui/styles.css';
import { FuryFistApp } from './ui/app';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const uiRoot = document.getElementById('ui-root') as HTMLElement | null;

if (canvas && uiRoot) {
  const app = new FuryFistApp(canvas, uiRoot);
  void app.init();
}
