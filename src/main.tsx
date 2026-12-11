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

// `?debug` exposes the engine and the UI store for automated browser tests.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __game: game, __store: useGameStore });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
