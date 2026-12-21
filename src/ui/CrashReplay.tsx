import { useEffect, useMemo, useRef, useState } from 'react';
import type { GhostRecord } from '../engine/ghost';
import { simulateCrashFrames } from '../engine/crashReplay';
import type { CrashFrame } from '../engine/crashReplay';
import { useGameStore } from '../state/store';

function paint(canvas: HTMLCanvasElement, frame: CrashFrame, index: number, total: number, raining: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const center = w / 2;
  const scale = Math.min(w / 14, 30);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = raining ? '#081725' : '#070a10';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = raining ? '#18252c' : '#161a21';
  ctx.fillRect(center - scale * 6, 0, scale * 12, h);
  ctx.strokeStyle = 'rgba(232, 226, 208, 0.4)';
  ctx.lineWidth = 2;
  for (const lane of [-2, 2]) {
    const x = center + lane * scale;
    for (let y = -12; y < h; y += 28) ctx.fillRect(x - 1, y, 2, 15);
  }

  for (const obstacle of frame.obstacles) {
    const x = center + obstacle.x * scale;
    const y = h * 0.73 + obstacle.z * 1.15;
    if (y < -20 || y > h + 20) continue;
    if (obstacle.kind === 'coin') {
      ctx.beginPath();
      ctx.fillStyle = '#ffd66e';
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const colors: Record<string, string> = { cone: '#ff681f', barrier: '#e97820', truck: '#8e9aab', sedan: '#a85048', coupe: '#496db1' };
    const width = Math.max(10, obstacle.halfWidth * scale * 1.8);
    const height = Math.max(8, obstacle.halfLength * 2.1);
    ctx.fillStyle = colors[obstacle.kind] ?? '#8790a0';
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
  }

  const playerX = center + frame.playerX * scale;
  const playerY = h * 0.73;
  ctx.fillStyle = frame.damage >= 100 ? '#ff705b' : '#75dfff';
  ctx.fillRect(playerX - 12, playerY - 21, 24, 42);
  ctx.fillStyle = '#132a38';
  ctx.fillRect(playerX - 8, playerY - 12, 16, 12);
  ctx.fillStyle = '#ff4c35';
  ctx.fillRect(playerX - 10, playerY + 16, 6, 3);
  ctx.fillRect(playerX + 4, playerY + 16, 6, 3);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, h - 6, w, 6);
  ctx.fillStyle = '#ffad55';
  ctx.fillRect(0, h - 6, w * ((index + 1) / Math.max(1, total)), 6);
}

export function CrashReplay({ record, onClose }: { record: GhostRecord; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const status = useRef<HTMLSpanElement>(null);
  const frames = useMemo(() => simulateCrashFrames(record), [record]);
  const [replayKey, setReplayKey] = useState(0);
  const reducedMotion = useGameStore((s) => s.settings.reducedMotion);

  useEffect(() => {
    if (!canvas.current || frames.length === 0) return;
    let raf = 0;
    const started = performance.now();
    const draw = (now: number) => {
      const index = reducedMotion ? frames.length - 1 : Math.min(frames.length - 1, Math.floor((now - started) / (1000 / 60)));
      const frame = frames[index];
      if (frame) paint(canvas.current!, frame, index, frames.length, record.weather === 'rain');
      if (status.current) status.current.textContent = reducedMotion
        ? `Impact frame · ${Math.round(frame?.damage ?? 0)}% damage`
        : `${Math.min(index + 1, frames.length)} / ${frames.length} · ${Math.round(frame?.damage ?? 0)}% damage`;
      if (!reducedMotion && index < frames.length - 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [frames, record.weather, reducedMotion, replayKey]);

  return (
    <section className="crash-replay" aria-label="Crash replay">
      <div className="crash-replay-heading">
        <h3>Crash replay · last 5 seconds</h3>
        <span ref={status}>Reconstructing…</span>
      </div>
      {frames.length > 0 ? (
        <canvas ref={canvas} width={480} height={260} aria-label="Top-down playback of the final seconds before impact" />
      ) : (
        <p className="hint">This run could not be reconstructed.</p>
      )}
      <div className="crash-replay-actions">
        <button type="button" onClick={() => setReplayKey((key) => key + 1)}>Replay again</button>
        <button type="button" className="primary" onClick={onClose}>Close replay</button>
      </div>
    </section>
  );
}
