import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/outfit/latin-400.css';
import '@fontsource/outfit/latin-500.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { game } from './engine/game';
import { useGameStore } from './state/store';
import './styles.css';

const params = new URLSearchParams(location.search);

// `?debug` exposes the engine and the UI store for automated browser tests.
if (params.has('debug')) {
  Object.assign(window, { __game: game, __store: useGameStore });
}

// Dev tools (lil-gui config panel + FPS meter): on in `npm run dev` (turn off with `?gui=0`),
// and in a production build only with `?gui`. A separate chunk that a normal visit never loads.
const gui = params.get('gui');
if (gui !== '0' && (import.meta.env.DEV || gui !== null)) {
  void import('./debug').then((m) => m.mountDebugTools(game));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
