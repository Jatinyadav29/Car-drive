import { createRef, useEffect, useState } from 'react';
import { DAMAGE, MODES, SCORING } from '../config';
import { comboTier, game } from '../engine/game';
import { clamp } from '../engine/math';
import { useGameStore } from '../state/store';
import { formatKm, formatKmh, formatScore } from './hooks';
import { MuteIcon, PauseIcon, SoundIcon } from './icons';

const ARC_LENGTH = Math.PI * 52;

/**
 * Heads-up display. Values are written straight to the DOM every frame from
 * the engine state, so the HUD never causes React re-renders during play.
 */
export function Hud() {
  const muted = useGameStore((s) => s.settings.muted);
  const best = useGameStore((s) => s.best.score);
  const wallet = useGameStore((s) => s.wallet);
  const update = useGameStore((s) => s.updateSettings);
  const pause = useGameStore((s) => s.pause);

  // Created once so the frame loop below can depend on a stable object.
  const [refs] = useState(() => ({
    score: createRef<HTMLSpanElement>(),
    mult: createRef<HTMLDivElement>(),
    multValue: createRef<HTMLSpanElement>(),
    comboTier: createRef<HTMLElement>(),
    comboBar: createRef<HTMLElement>(),
    speed: createRef<HTMLSpanElement>(),
    arc: createRef<SVGPathElement>(),
    dist: createRef<HTMLSpanElement>(),
    nitro: createRef<HTMLElement>(),
    nitroWrap: createRef<HTMLDivElement>(),
    damage: createRef<HTMLDivElement>(),
    damageFill: createRef<HTMLElement>(),
    damageValue: createRef<HTMLSpanElement>(),
    flash: createRef<HTMLDivElement>(),
    popups: createRef<HTMLDivElement>(),
    speedlines: createRef<HTMLDivElement>(),
    modeClock: createRef<HTMLSpanElement>(),
  }));


  useEffect(() => {
    let raf = 0;
    const last = { score: '', speed: '', dist: '', damage: -1, mult: '' };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = game.player;
      const score = formatScore(game.stats.score);
      if (score !== last.score && refs.score.current) refs.score.current.textContent = last.score = score;
      const speed = formatKmh(p.speed);
      if (speed !== last.speed && refs.speed.current) refs.speed.current.textContent = last.speed = speed;
      const dist = formatKm(game.stats.distance);
      if (dist !== last.dist && refs.dist.current) refs.dist.current.textContent = last.dist = dist;

      const frac = clamp(p.speed / game.capabilities.nitroSpeed, 0, 1);
      refs.arc.current?.setAttribute('stroke-dashoffset', String(ARC_LENGTH * (1 - frac)));
      refs.arc.current?.classList.toggle('hot', p.boosting);
      if (refs.nitro.current) refs.nitro.current.style.transform = `scaleX(${p.nitro})`;
      refs.nitroWrap.current?.classList.toggle('hot', p.boosting);
      refs.nitroWrap.current?.classList.toggle('full', p.nitro >= 0.999);

      const mult = game.multiplier > 1 ? `×${game.multiplier.toFixed(2).replace(/\.?0+$/, '')}` : '';
      if (mult !== last.mult) {
        last.mult = mult;
        if (refs.multValue.current) refs.multValue.current.textContent = mult;
        refs.mult.current?.classList.toggle('active', mult !== '');
        refs.mult.current?.classList.remove('bump');
        void refs.mult.current?.offsetWidth;
        if (mult) refs.mult.current?.classList.add('bump');
      }
      if (refs.comboBar.current) {
        refs.comboBar.current.style.transform = `scaleX(${game.combo > 0 ? game.comboTimer / SCORING.comboWindow : 0})`;
      }
      if (refs.comboTier.current) {
        refs.comboTier.current.textContent = game.combo > 0 ? comboTier(game.combo) : '';
        refs.mult.current?.setAttribute('data-tier', game.combo > 0 ? comboTier(game.combo).toLowerCase() : '');
      }
      const damage = Math.round(p.damage);
      if (damage !== last.damage) {
        last.damage = damage;
        if (refs.damageFill.current) refs.damageFill.current.style.transform = `scaleX(${damage / DAMAGE.max})`;
        if (refs.damageValue.current) refs.damageValue.current.textContent = `${damage}%`;
        refs.damage.current?.setAttribute('aria-label', `Vehicle damage ${damage}%`);
      }
      refs.damage.current?.classList.toggle('critical', p.damage >= 65);
      refs.damage.current?.classList.toggle('shielded', p.invuln > 0);
      if (refs.modeClock.current) {
        const remaining = Math.max(0, Math.ceil(MODES.timeAttackSeconds - game.stats.duration));
        refs.modeClock.current.textContent = game.mode === 'timeAttack'
          ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
          : game.mode === 'twoWay' ? 'TWO-WAY' : '';
      }
      if (refs.flash.current) refs.flash.current.style.opacity = String(p.flash * 0.6);
      if (refs.speedlines.current) {
        refs.speedlines.current.style.opacity = String(p.boosting ? 0.75 : clamp((frac - 0.6) * 1.5, 0, 0.4));
      }
    };
    raf = requestAnimationFrame(tick);

    // Floating "NEAR MISS" call-outs.
    const off = game.on((e) => {
      const host = refs.popups.current;
      if (!host) return;
      if (e.type === 'nearMiss' || e.type === 'hit' || e.type === 'coin') {
        const el = document.createElement('div');
        if (e.type === 'coin') {
          el.className = 'popup coin';
          el.innerHTML = `<b>COIN</b><span>+${e.amount} ◉</span>`;
        } else if (e.type === 'nearMiss') {
          el.className = `popup ${e.side < 0 ? 'left' : 'right'}${e.close ? ' close' : ''}`;
          el.innerHTML = `<b>${e.close ? 'CLOSE PASS' : 'NEAR MISS'}</b><span>+${e.points}</span><small>${e.tier} · ×${e.multiplier.toFixed(2).replace(/\.?0+$/, '')} · combo ${e.combo}</small>`;
        } else {
          el.className = 'popup hit';
          el.innerHTML = e.totalDamage >= DAMAGE.wreckAt
            ? '<b>WRECKED</b>'
            : `<b>IMPACT</b><span>+${Math.round(e.damage)}% damage · ${Math.round(e.totalDamage)}% total</span>`;
        }
        el.addEventListener('animationend', () => el.remove());
        host.appendChild(el);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      off();
    };
  }, [refs]);

  return (
    <div className="hud">
      <div className="speedlines" ref={refs.speedlines} />
      <div className="hitflash" ref={refs.flash} />
      <div className="popups" ref={refs.popups} aria-live="polite" />

      <div className="hud-top">
        <div className="score-block">
          <span className="label">Score</span>
          <span className="score" ref={refs.score}>
            0
          </span>
          <span className="best">Best {formatScore(best)}</span>
          <span className="coin-balance">◉ {wallet}</span>
        </div>
        <span className="mode-clock" ref={refs.modeClock} />
        <div className="multiplier" ref={refs.mult}>
          <small className="combo-tier" ref={refs.comboTier} />
          <span ref={refs.multValue} />
          <div className="combo-track">
            <i ref={refs.comboBar} />
          </div>
        </div>
        <div className="hud-actions">
          <div className="damage-meter" ref={refs.damage} role="img" aria-label="Vehicle damage 0%">
            <div className="damage-heading"><span>Damage</span><b ref={refs.damageValue}>0%</b></div>
            <div className="damage-track"><i ref={refs.damageFill} /></div>
          </div>
          <button type="button" className="icon-btn" aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => update({ muted: !muted })}>
            {muted ? <MuteIcon /> : <SoundIcon />}
          </button>
          <button type="button" className="icon-btn" aria-label="Pause" onClick={pause}>
            <PauseIcon />
          </button>
        </div>
      </div>

      <div className="hud-bottom">
        <div className="speedo">
          <svg viewBox="0 0 140 80" aria-hidden="true">
            <path d="M18 74 A52 52 0 0 1 122 74" className="arc-bg" />
            <path ref={refs.arc} d="M18 74 A52 52 0 0 1 122 74" className="arc" strokeDasharray={`${ARC_LENGTH} ${ARC_LENGTH}`} />
          </svg>
          <div className="speed-readout">
            <span ref={refs.speed}>0</span>
            <em>km/h</em>
          </div>
          <div className="distance">
            <span ref={refs.dist}>0.00</span> km
          </div>
        </div>
        <div className="nitro" ref={refs.nitroWrap}>
          <span className="label">Nitro</span>
          <div className="nitro-track">
            <i ref={refs.nitro} />
          </div>
        </div>
      </div>
    </div>
  );
}
