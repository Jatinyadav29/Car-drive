import type { Game } from '../engine/game';

/**
 * A small fixed overlay: FPS, average and worst frame time over the last half second,
 * plus the phase, speed and difficulty level. Plain DOM, written twice a second.
 */
export function mountFpsMeter(game: Game): () => void {
  const el = document.createElement('div');
  el.className = 'debug-fps';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);

  let raf = 0;
  let last = performance.now();
  let windowStart = last;
  let frames = 0;
  let worst = 0;
  const tick = (now: number) => {
    const dt = now - last;
    last = now;
    frames += 1;
    worst = Math.max(worst, dt);
    if (now - windowStart >= 500) {
      const avg = (now - windowStart) / frames;
      const kmh = Math.round(game.player.speed * 3.6);
      el.textContent =
        `${Math.round(1000 / avg)} fps · ${avg.toFixed(1)} ms · max ${worst.toFixed(0)} ms\n` +
        `${game.phase} · ${kmh} km/h · level ${game.level.toFixed(2)}`;
      el.classList.toggle('slow', avg > 20);
      windowStart = now;
      frames = 0;
      worst = 0;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    el.remove();
  };
}
