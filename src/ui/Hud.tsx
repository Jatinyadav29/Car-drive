import { createRef, useEffect, useState } from 'react';
import { DAMAGE, SCORING } from '../config';
import { game } from '../engine/game';
import { clamp } from '../engine/math';
import { useGameStore } from '../state/store';
import { formatKm, formatKmh, formatScore } from './format';
import { MuteIcon, PauseIcon, SoundIcon } from './icons';

const ARC_LENGTH = Math.PI * 52;

/**
 * Heads-up display. Values are written straight to the DOM every frame from
 * the engine state, so the HUD never causes React re-renders during play.
 */
export function Hud() {
  const muted = useGameStore((s) => s.settings.muted);
  const best = useGameStore((s) => s.best.score);
  const update = useGameStore((s) => s.updateSettings);
  const pause = useGameStore((s) => s.pause);

  // Created once so the frame loop below can depend on a stable object.
  const [refs] = useState(() => ({
    score: createRef<HTMLSpanElement>(),
    mult: createRef<HTMLDivElement>(),
    multValue: createRef<HTMLSpanElement>(),
    comboBar: createRef<HTMLElement>(),
    speed: createRef<HTMLSpanElement>(),
    arc: createRef<SVGPathElement>(),
    dist: createRef<HTMLSpanElement>(),
    nitro: createRef<HTMLElement>(),
    nitroWrap: createRef<HTMLDivElement>(),
    damage: createRef<HTMLDivElement>(),
    flash: createRef<HTMLDivElement>(),
    popups: createRef<HTMLDivElement>(),
    speedlines: createRef<HTMLDivElement>(),
    gear: createRef<HTMLSpanElement>(),
    tach: createRef<HTMLProgressElement>(),
  }));


  useEffect(() => {
    let raf = 0;
    const last = { score: '', speed: '', dist: '', damage: -1, mult: '', gear: '' };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = game.player;
      const score = formatScore(game.stats.score);
      if (score !== last.score && refs.score.current) refs.score.current.textContent = last.score = score;
      const speed = formatKmh(p.speed);
      if (speed !== last.speed && refs.speed.current) refs.speed.current.textContent = last.speed = speed;
      const dist = formatKm(game.stats.distance);
      if (dist !== last.dist && refs.dist.current) refs.dist.current.textContent = last.dist = dist;

      const d = game.drivetrain;
      const gear = `${d.mode === 'manual' ? 'M' : 'A'}${d.gear}`;
      if (gear !== last.gear && refs.gear.current) {
        refs.gear.current.textContent = last.gear = gear;
        refs.gear.current.setAttribute('aria-label', `Gear ${gear}${d.shiftTimer > 0 ? ', shifting' : ''}`);
      }
      refs.gear.current?.classList.toggle('shifting', d.shiftTimer > 0);
      refs.gear.current?.classList.toggle('limiter', d.motor.limiter);

      if (refs.tach.current) {
        refs.tach.current.value = d.motor.rpm;
        refs.tach.current.setAttribute('aria-valuetext', `${Math.round(d.motor.rpm)} rpm, gear ${d.gear}`);
        refs.tach.current.classList.toggle('redline', d.motor.rpm >= game.profile.engine.redlineRpm);
        refs.tach.current.classList.toggle('limiter', d.motor.limiter);
        refs.tach.current.classList.toggle('shifting', d.shiftTimer > 0);
      }

      const frac = clamp(p.speed / game.capabilities.topSpeed, 0, 1);
      const reducedMotion = useGameStore.getState().settings.reducedMotion;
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
      if (p.damage !== last.damage && refs.damage.current) {
        last.damage = p.damage;
        const fill = refs.damage.current.querySelector('i');
        if (fill) fill.style.transform = `scaleX(${Math.max(0, 1 - p.damage / DAMAGE.max)})`;
        refs.damage.current.setAttribute('aria-label', `${Math.round(p.damage)}% damage`);
      }
      refs.damage.current?.classList.toggle('shielded', p.invuln > 0);
      if (refs.flash.current) refs.flash.current.style.opacity = reducedMotion ? '0' : String(p.flash * 0.6);
      if (refs.speedlines.current) {
        refs.speedlines.current.style.opacity = reducedMotion ? '0' : String(p.boosting ? 0.75 : clamp((frac - 0.6) * 1.5, 0, 0.4));
      }
    };
    raf = requestAnimationFrame(tick);

    // Floating "NEAR MISS" call-outs.
    const off = game.on((e) => {
      const host = refs.popups.current;
      if (!host) return;
      if (e.type === 'nearMiss' || e.type === 'hit') {
        const el = document.createElement('div');
        if (e.type === 'nearMiss') {
          el.className = `popup ${e.side < 0 ? 'left' : 'right'}${e.close ? ' close' : ''}`;
          el.innerHTML = `<b>${e.close ? 'CLOSE PASS' : 'NEAR MISS'}</b><span>+${e.points}</span>`;
        } else {
          el.className = 'popup hit';
          el.innerHTML = e.totalDamage < DAMAGE.wreckAt ? `<b>CONTACT</b><span>${Math.round(e.totalDamage)}% damage</span>` : '<b>WRECKED</b>';
        }
        const reducedMotion = useGameStore.getState().settings.reducedMotion;
        const removePopup = () => el.remove();
        if (reducedMotion) el.style.animation = 'none';
        el.addEventListener('animationend', removePopup, { once: true });
        window.setTimeout(removePopup, 1100);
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
        </div>
        <div className="multiplier" ref={refs.mult}>
          <span ref={refs.multValue} />
          <div className="combo-track">
            <i ref={refs.comboBar} />
          </div>
        </div>
        <div className="hud-actions">
          <div className="damage-meter" ref={refs.damage} role="img" aria-label="0% damage">
            <span>Damage</span><i />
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
          <span className="gear-readout" ref={refs.gear} aria-label="Gear">
            A1
          </span>
          <progress
            className="tachometer"
            ref={refs.tach}
            value={0}
            max={game.profile.engine.limiterRpm}
            aria-label="Engine RPM"
            aria-valuetext="0 rpm"
          />
          <div className="speed-readout">
            <span ref={refs.speed}>0</span>
            <em>km/h</em>
          </div>
          <div className="distance">
            <span className="distance-label">DISTANCE</span>
            <span><b ref={refs.dist}>0.00</b> km</span>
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
