import { openBrowser } from './verify-browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { preview } from 'vite';

// End-to-end check of every feature against the production build.
//
//   npm run verify [outDir] [baseUrl]
//
// `npm run verify` builds first, then this script serves dist/ with `vite preview` on a free
// port and stops it at the end. Pass a baseUrl to test a server you run yourself instead.
// Use the dedicated test browser when running, otherwise launch CHROME_PATH or a detected browser.
// Exits with code 1 if any check fails.
const OUT = process.argv[2] ?? 'docs/after';
const BASE_ARG = process.argv[3];

/** Serves dist/ with vite preview on a free port, unless a baseUrl was given. */
async function startServer() {
  if (BASE_ARG) return { base: BASE_ARG.endsWith('/') ? BASE_ARG : BASE_ARG + '/', close: async () => {} };
  if (!fs.existsSync(path.resolve('dist/index.html'))) throw new Error('dist/ is missing: run `npm run build` first (`npm run verify` does).');
  const server = await preview({ logLevel: 'warn', preview: { port: 4173, strictPort: false, open: false } });
  const base = server.resolvedUrls?.local[0];
  if (!base) throw new Error('vite preview did not report a URL');
  return { base, close: () => server.close() };
}

fs.mkdirSync(OUT, { recursive: true });
const server = await startServer();
const URL = server.base + '?debug';
console.log(`verify: ${server.base}`);
const results = { checks: {}, perf: {}, diagnostics: {} };
const check = (name, ok, detail = '') => {
  results.checks[name] = { ok: !!ok, detail };
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const probe = () => {
  window.__probe = { draws: 0, drawSamples: [], frameTimes: [] };
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = C.prototype[fn];
      if (!orig) continue;
      C.prototype[fn] = function (...a) { window.__probe.draws++; return orig.apply(this, a); };
    }
  }
  let last = performance.now();
  const tick = (t) => {
    const p = window.__probe;
    const dtf = t - last;
    p.frameTimes.push(dtf); last = t;
    if (dtf > 50 && window.__game) {
      const g = window.__game;
      (window.__long ??= []).push({ ms: Math.round(dtf), at: Math.round(t), phase: g.phase, boost: g.player.boosting, speed: Math.round(g.player.speed * 3.6), kinds: [...new Set(g.obstacles.filter(o => o.active).map(o => o.kind))].join(','), level: +g.level.toFixed(2) });
    }
    p.drawSamples.push(p.draws); p.draws = 0;
    if (p.frameTimes.length > 3000) { p.frameTimes.shift(); p.drawSamples.shift(); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__events = [];
  // Diagnostics for flaky runs (KNOWN_ISSUES M9): every app phase change and visibility/focus event.
  const t = () => Math.round(performance.now());
  window.__phaseLog = [];
  document.addEventListener('visibilitychange', () => window.__phaseLog.push([t(), 'visibility', document.visibilityState]));
  window.addEventListener('blur', () => window.__phaseLog.push([t(), 'window blur']));
  let lastPhase = null;
  const watch = () => {
    const phase = window.__store?.getState().phase;
    if (phase && phase !== lastPhase) window.__phaseLog.push([t(), 'phase', phase]);
    lastPhase = phase ?? lastPhase;
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
};

async function sample(page, ms) {
  await page.evaluate(() => { window.__probe.frameTimes = []; window.__probe.drawSamples = []; });
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    const ft = window.__probe.frameTimes.slice(2).sort((a, b) => a - b);
    const ds = window.__probe.drawSamples.slice(2);
    const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
    return {
      fps: +(1000 / avg).toFixed(1),
      p95FrameMs: +ft[Math.floor(ft.length * 0.95)].toFixed(1),
      maxFrameMs: +ft[ft.length - 1].toFixed(1),
      drawCalls: Math.round(ds.reduce((a, b) => a + b, 0) / ds.length),
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    };
  });
}

const G = (page, fn) => page.evaluate(fn);
const state = (page) => G(page, () => {
  const g = window.__game;
  return { phase: g.phase, x: g.player.x, speed: g.player.speed, lives: g.player.lives, boosting: g.player.boosting, combo: g.combo, score: g.stats.score, distance: g.stats.distance, nearMisses: g.stats.nearMisses, laneTarget: g.laneTarget, gear: g.drivetrain.gear, rpm: g.drivetrain.motor.rpm };
});

async function waitReady(page) {
  await page.waitForSelector('button.primary.big:not([disabled])', { timeout: 60000 });
  await G(page, () => window.__game.on((e) => window.__events.push(e.type)));
}

/** Simple autopilot via Q/E lane hops: picks the lane with the most room. */
async function autopilot(page, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const dir = await G(page, () => {
      const g = window.__game;
      if (g.phase !== 'playing') return 0;
      const lanes = [-4, 0, 4];
      const room = lanes.map((x) => {
        let nearest = 999;
        for (const o of g.obstacles) {
          if (!o.active || o.z > 3 || o.z < -90) continue;
          if (Math.abs(o.x - x) < 2.4 || (o.laneChange !== 'none' && o.laneChange !== 'armed' && Math.abs([-4, 0, 4][o.toLane] - x) < 2.4)) nearest = Math.min(nearest, -o.z);
        }
        return nearest;
      });
      const cur = g.laneTarget ?? g.nearestLane(g.player.x);
      let best = cur;
      for (const l of [cur - 1, cur + 1]) if (l >= 0 && l <= 2 && room[l] > room[best] + 8) best = l;
      return Math.sign(best - cur);
    });
    if (dir) await page.keyboard.press(dir < 0 ? 'KeyQ' : 'KeyE');
    await page.waitForTimeout(60);
  }
}

let browser;
try {
  browser = await openBrowser();
  // ================= DESKTOP =================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.addInitScript(probe);
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    const debugChunks = [];
    const carsRequested = new Set();
    page.on('request', r => {
      const file = r.url().split('/').pop();
      if (file.endsWith('.glb')) carsRequested.add(file);
    });
    page.on('request', (r) => /\/assets\/debug-/.test(r.url()) && debugChunks.push(r.url()));

    const t0 = Date.now();
    await page.goto(URL);
    await waitReady(page);
    await page.getByRole('radiogroup', { name: 'Difficulty' }).getByRole('radio', { name: 'Hard' }).click();
    const selectedDifficulty = await G(page, () => JSON.parse(localStorage.getItem('bnr.settings.v2') || '{}').difficulty);
    check('difficulty selection persists', selectedDifficulty === 'hard', selectedDifficulty);
    await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Time' }).click();
    const selectedMode = await G(page, () => JSON.parse(localStorage.getItem('bnr.settings.v2') || '{}').mode);
    check('game mode selection persists', selectedMode === 'timeAttack', selectedMode);
    await page.getByRole('radiogroup', { name: 'Difficulty' }).getByRole('radio', { name: 'Normal' }).click();
    await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Endless' }).click();
    results.perf.loadToPlayableMs = Date.now() - t0;
    check('loads and enables Quick Play', true, `${results.perf.loadToPlayableMs} ms`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/01-start-screen.png` });
    results.perf.menu = await sample(page, 2000);

    check('AFTERSHIFT branding is consistent', await page.title() === 'AFTERSHIFT'
      && await page.getByRole('heading', { name: 'AFTERSHIFT', exact: true }).isVisible()
      && (await (await page.request.get(server.base + 'manifest.webmanifest')).json()).name === 'AFTERSHIFT');
    await page.getByRole('button', { name: 'Credits' }).click();
    const credits = page.getByRole('dialog', { name: 'Credits' });
    const rows = credits.locator('li');
    const sources = await rows.locator('a:first-child').evaluateAll(links => links.map(link => link.href));
    check('credits: seven distinct models, starter first and three links per car',
      await credits.isVisible() && new Set(sources).size === 7 && (await rows.first().innerText()).includes('Bentley Blue Train · Starter')
      && await rows.locator('a').count() === 21, sources.join(', '));
    await credits.getByRole('button', { name: 'Close' }).click();

    check('menu preloads just the next car', carsRequested.size === 2 && carsRequested.has('2021_bmw_m4_competition.glb'), [...carsRequested].join(', '));

    // Showroom: menu → garage → Esc → menu.
    const phases = () => G(page, () => ({ app: window.__store.getState().phase, sim: window.__game.phase }));
    await page.getByRole('button', { name: 'Garage' }).click();
    await page.waitForTimeout(300);
    const inGarage = await phases();
    await page.getByText('Pause spin').click();
    await page.screenshot({ path: OUT + '/garage.png' });
    const drag = await page.locator('.showroom-drag').boundingBox();
    await page.mouse.move(400, drag.y + drag.height / 2);
    await page.mouse.down();
    await page.mouse.move(640, drag.y + drag.height / 2, { steps: 5 });
    await page.mouse.up();
    const turned = await G(page, () => window.__store.getState().rotation);
    check('garage: dragging turns the platform and pauses spin', turned > 1 && await page.getByText('Auto spin').isVisible());
    await page.getByLabel('Previous car').click();
    await page.waitForSelector('.showroom .primary:enabled');
    check('garage: previous wraps to the GT3', await page.locator('.showroom h1').innerText().then(text => text.includes('GT3')));
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('.showroom .primary:enabled');
    check('garage: keyboard cycles back to starter', await G(page, () => window.__store.getState().selectedCar === 'blue-train'));
    const garageShown = await page.locator('#garage-title').isVisible();
    check('garage: opens over the attract mode', inGarage.app === 'garage' && inGarage.sim === 'menu' && garageShown, JSON.stringify(inGarage));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const back = await phases();
    const startShown = await page.locator('.start-screen').isVisible();
    check('garage: Esc returns to the start screen', back.app === 'menu' && startShown, JSON.stringify(back));
    await page.getByRole('button', { name: 'Garage' }).click();
    await page.waitForTimeout(200);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const drove = await phases();
    check('garage: Enter starts a run', drove.app === 'playing' && drove.sim === 'playing', JSON.stringify(drove));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.waitForTimeout(400);
    check('paused: Menu returns to the start screen', (await phases()).app === 'menu' && (await page.locator('.start-screen').isVisible()));

    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    check('Enter starts a run', (await state(page)).phase === 'playing');
    await page.keyboard.down('KeyW');
    await autopilot(page, 5000);
    await page.screenshot({ path: `${OUT}/02-driving.png` });
    const s1 = await state(page);
    check('throttle raises speed above cruise', s1.speed * 3.6 > 150, `${(s1.speed * 3.6).toFixed(0)} km/h`);
    check('the auto gearbox runs up the gears with the rpm in range', s1.gear >= 3 && s1.rpm > 850 && s1.rpm < 6820, `gear ${s1.gear}, ${s1.rpm.toFixed(0)} rpm`);

    // A hop starts from the active target, while a collision cancels it.
    // Let the last autopilot hop settle and isolate this input from random hits.
    await G(page, () => { window.__game.player.invuln = 3; });
    await page.waitForFunction(() => window.__game.laneTarget === null, null, { timeout: 2000 });
    const lane0 = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    const hopKey = lane0 === 0 ? 'KeyE' : 'KeyQ';
    await page.keyboard.press(hopKey);
    await page.waitForTimeout(700);
    const lane1 = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    check('Q/E hops one lane', lane1 === lane0 + (hopKey === 'KeyE' ? 1 : -1), `${lane0} → ${lane1}`);

    // Nitro (shielded so a stray hit can't cancel the boost mid-check)
    // Full tank too: a hit or an empty tank just before this point made the check flaky (M9).
    await G(page, () => { window.__game.player.invuln = 3; window.__game.player.nitro = 1; });
    await page.keyboard.down('Space');
    await page.waitForFunction(() => window.__game.player.boosting && window.__game.player.speed * 3.6 > 205, null, { timeout: 2500 }).catch(() => {});
    const sN = await state(page);
    results.perf.nitro = await sample(page, 1200);
    await page.screenshot({ path: `${OUT}/03-nitro.png` });
    await page.keyboard.up('Space');
    check('Space boosts with nitro', sN.boosting && sN.speed * 3.6 > 205, `${(sN.speed * 3.6).toFixed(0)} km/h`);
    check('no long frame on first nitro (shader warm-up)', results.perf.nitro.maxFrameMs < 120, `max ${results.perf.nitro.maxFrameMs} ms`);

    // Drive a while to collect near misses and see the difficulty ramp
    await autopilot(page, 20000);
    results.perf.cruise = await sample(page, 3000);
    const s2 = await state(page);
    const ev = await G(page, () => window.__events);
    check('near misses register and build a combo', ev.includes('nearMiss'), `${s2.nearMisses} near misses, score ${Math.round(s2.score)}`);
    await page.screenshot({ path: `${OUT}/04-near-miss.png` });

    // Pause / resume with Escape
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const dA = (await state(page)).distance;
    await page.waitForTimeout(800);
    const dB = (await state(page)).distance;
    const pausedUi = await page.isVisible('text=Paused');
    await page.screenshot({ path: `${OUT}/05-paused.png` });
    check('Esc pauses: simulation frozen and menu shown', dA === dB && pausedUi);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check('Esc resumes', (await state(page)).phase === 'playing');

    // Manual gearbox (2.3): pick it in the pause menu, then shift with X / Z.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.getByRole('radiogroup', { name: 'Gearbox' }).getByRole('radio', { name: 'Manual' }).click();
    const savedMode = await page.evaluate(() => JSON.parse(localStorage.getItem('bnr.settings.v2') || '{}').transmission);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    // Start from 5th, so both shifts are real (the car is usually in 6th by now).
    await G(page, () => { const g = window.__game; g.player.invuln = 6; g.drivetrain.gear = 5; g.drivetrain.shiftTimer = 0; });
    const g0 = (await state(page)).gear;
    await page.keyboard.press('KeyX');
    await page.waitForTimeout(400);
    const g1 = (await state(page)).gear;
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(2500);
    await page.keyboard.up('KeyW');
    const g2 = await state(page);
    const gearText = await page.textContent('.gear-readout');
    const tach = await page.evaluate(() => {
      const el = document.querySelector('progress.tachometer');
      return el ? { value: el.value, max: el.max } : null;
    });
    check('manual gearbox: the setting persists, X shifts up, and the box never shifts by itself',
      savedMode === 'manual' && g0 === 5 && g1 === 6 && g2.gear === g1 && gearText === `M${g1}` && !!tach && tach.max === 6800,
      `${savedMode}, ${g0} → ${g1} → ${g2.gear}, HUD ${gearText}, ${g2.rpm.toFixed(0)} rpm, tach ${tach?.value.toFixed(0)}/${tach?.max}`);
    await page.keyboard.press('KeyZ');
    await page.waitForTimeout(400);
    const g3 = (await state(page)).gear;
    check('manual gearbox: Z shifts down', g3 === g1 - 1, `${g1} → ${g3}`);
    await G(page, () => window.__store.getState().updateSettings({ transmission: 'auto' }));

    // Tab hidden → auto pause
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(200);
    check('hiding the tab auto-pauses', (await state(page)).phase === 'paused');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.click('button:has-text("Resume")');
    await page.waitForTimeout(200);

    // Mute
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(150);
    const muted = await page.evaluate(() => JSON.parse(localStorage.getItem('bnr.settings.v2') || '{}').muted);
    const muteBtn = await page.getAttribute('.hud-actions button:nth-of-type(1)', 'aria-label');
    check('M toggles mute and persists it', muted === true && muteBtn === 'Unmute');
    await page.keyboard.press('KeyM');

    // Hood camera
    await page.keyboard.press('KeyC');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/06-hood-camera.png` });
    await page.keyboard.press('KeyC');
    await page.keyboard.up('KeyW');

    // Resize mid-run
    await page.setViewportSize({ width: 700, height: 900 });
    await page.waitForTimeout(800);
    const canvasSize = await page.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    await page.screenshot({ path: `${OUT}/07-resized-portrait.png` });
    check('canvas follows window resize', canvasSize[0] === 700 && canvasSize[1] === 900, canvasSize.join('×'));
    await page.setViewportSize({ width: 1280, height: 720 });

    // Crash out: drive straight into traffic until the run ends
    await G(page, () => {
      const g = window.__game;
      g.player.damage = 95;
      g.player.invuln = 0;
      const o = g.obstacles.find((item) => !item.active);
      if (o) Object.assign(o, { active: true, kind: 'barrier', moving: false, x: g.player.x, z: -0.1, speed: 0, halfWidth: 1.1, halfLength: 1, passed: false, hit: false, lane: g.nearestLane(g.player.x) });
    });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(1600);
    const overText = await page.evaluate(() => document.querySelector('.game-over')?.innerText ?? '');
    await page.screenshot({ path: `${OUT}/08-game-over.png` });
    check('damage ends the run with a results screen', /Run over/i.test(overText) && /Top speed/i.test(overText), overText.replace(/\n+/g, ' | ').slice(0, 140));
    const topSpeedShown = /(\d+) km\/h/.exec(overText)?.[1];
    check('game over shows the real top speed (old bug: always 0)', +topSpeedShown > 100, `${topSpeedShown} km/h`);
    const best = await page.evaluate(() => JSON.parse(localStorage.getItem('bnr.best.v3') || '{}'));
    check('high score saved per difficulty to localStorage', best.normal?.score > 0, JSON.stringify(best));

    await page.keyboard.press('KeyR');
    await page.waitForTimeout(300);
    check('R restarts from game over', (await state(page)).phase === 'playing');

    // Reload → best persists on the start screen
    await page.reload();
    await waitReady(page);
    const bestLine = await page.textContent('.best-line').catch(() => '');
    check('best score shown after reload', /Best/.test(bestLine ?? ''), bestLine ?? '');

    // Memory across several restarts
    const heap0 = await G(page, () => performance.memory.usedJSHeapSize / 1048576);
    for (let i = 0; i < 5; i++) {
      await G(page, () => document.querySelector('button.primary.big')?.click());
      await page.waitForTimeout(150);
      await G(page, () => { window.__game.player.damage = 98; window.__game.player.invuln = 0; });
      await page.keyboard.press('Escape');
      await page.click('button:has-text("Menu")');
      await page.waitForTimeout(150);
    }
    const heap1 = await G(page, () => performance.memory.usedJSHeapSize / 1048576);
    results.perf.heapAcrossRestartsMB = [+heap0.toFixed(1), +heap1.toFixed(1)];
    check('no heap growth across 5 runs', heap1 - heap0 < 15, `${heap0.toFixed(1)} → ${heap1.toFixed(1)} MB`);

    // Test physics through the debug engine without changing the rendered mesh (3.2).
    const profiles = await G(page, () => {
      const g = window.__game;
      const ids = ['bmw-m4', 'audi-rs7-keyvany', 'porsche-930-turbo', 'porsche-911-carrera-4s',
        'lamborghini-revuelto', 'mercedes-amg-gt3', 'blue-train'];
      const readings = ids.map(id => {
        g.startCar(id);
        return { id, gears: g.profile.gearbox.ratios.length, cap: Math.round(g.capabilities.topSpeed * 3.6) };
      });
      g.toMenu();
      return readings;
    });
    check('all seven driving profiles load and restore the starter',
      profiles.map(p => p.gears).join() === '8,8,4,8,8,6,6' && new Set(profiles.map(p => p.cap)).size === 7,
      JSON.stringify(profiles));


    // Exercise real GLBs, shader warmup, rig bounds and profile selection together.
    for (const { id, cap } of profiles) {
      await page.evaluate((carId) => window.__store.getState().selectCar(carId), id);
      await page.waitForFunction(() => {
        const s = window.__store.getState();
        return s.sceneReady || s.loadError;
      }, null, { timeout: 60000 });
      const error = await G(page, () => window.__store.getState().loadError);
      if (error) throw new Error(id + ': ' + error);
      await page.click('button.primary.big');
      await page.waitForSelector('progress.tachometer');
      const measured = await G(page, () => {
        const g = window.__game;
        return { cap: Math.round(g.capabilities.topSpeed * 3.6), width: g.player.halfWidth * 2,
          length: g.player.halfLength * 2, tach: document.querySelector('progress.tachometer').max === g.profile.engine.limiterRpm };
      });
      check('drive model: ' + id, measured.cap === cap && measured.tach && measured.width > 1 && measured.length > 3,
        JSON.stringify(measured));
      await page.waitForTimeout(800);
      await page.screenshot({ path: OUT + '/drive-' + id + '.png' });
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Menu' }).click();
    }

    await page.evaluate(() => window.__store.getState().selectCar('mercedes-amg-gt3'));
    await page.evaluate(() => window.__store.getState().selectCar('porsche-930-turbo'));
    await page.evaluate(() => window.__store.getState().selectCar('audi-rs7-keyvany'));
    await page.waitForSelector('button.primary.big:not([disabled])', { timeout: 60000 });
    await page.waitForTimeout(500);
    const latest = await G(page, () => ({ id: window.__store.getState().selectedCar, length: window.__game.player.halfLength * 2 }));
    check('rapid swaps retain the last mesh', latest.id === 'audi-rs7-keyvany' && Math.abs(latest.length - 5.009) < 0.001, JSON.stringify(latest));
    const garage = page.getByRole('button', { name: 'Garage' });
    await garage.click();
    const stats = await page.locator('.garage-stats').innerText();
    check('garage: Audi stats reflect the profile', ['275', '315', '800'].every(value => stats.includes(value)), stats.replace(/\s+/g, ' '));
    await page.getByLabel('Jade', { exact: true }).click();
    await page.getByLabel('Next car').click();
    await page.waitForSelector('.showroom .primary:enabled');
    const original = page.getByRole('button', { name: 'Original' });
    check('garage: colour stays with the selected car', await original.getAttribute('aria-pressed') === 'true');
    await page.getByLabel('Custom colour').fill('#aabbcc');
    await page.getByLabel('Previous car').click();
    await page.waitForSelector('.showroom .primary:enabled');
    await page.reload();
    await waitReady(page);
    await garage.click();
    const jade = await page.getByLabel('Jade', { exact: true }).getAttribute('aria-pressed');
    check('garage: reload restores car and paint', jade === 'true' && await page.locator('.showroom h1').innerText().then(text => text.includes('RS7')));
    await page.screenshot({ path: OUT + '/garage-restored.png' });
    await page.getByRole('button', { name: 'Drive' }).click();
    await page.waitForSelector('progress.tachometer');
    await page.waitForTimeout(900);
    await page.screenshot({ path: OUT + '/paint-road.png' });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Menu' }).click();
    await garage.click();
    await page.getByLabel('Next car').click();
    await page.waitForSelector('.showroom .primary:enabled');
    const custom = await page.getByLabel('Custom colour').inputValue();
    await original.click();
    const saved = await G(page, () => JSON.parse(localStorage.getItem('bnr.garage.v1')));
    check('garage: custom paint persists and original resets just one car',
      custom === '#aabbcc' && !saved.paints['porsche-930-turbo'] && saved.paints['audi-rs7-keyvany'] === '#12b694');
    results.desktopErrors = errors;
    results.longFrames = await page.evaluate(() => window.__long ?? []);
    check('no console errors (desktop)', errors.length === 0, errors.join(' / '));
    check('dev tools chunk is not loaded without ?gui', debugChunks.length === 0, debugChunks.join(', '));
    results.diagnostics.desktop = await G(page, () => window.__phaseLog);
    await ctx.close();
  }

  // ================= DEV TOOLS (?gui) =================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.addInitScript(probe);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL + '&gui');
    await waitReady(page);
    await page.waitForSelector('.debug-gui', { timeout: 10000 });
    await page.waitForTimeout(800);
    const fpsText = await page.locator('.debug-fps').textContent();
    check('?gui shows the config panel and FPS meter', /\d+ fps/.test(fpsText ?? ''), (fpsText ?? '').split('\n')[0]);
    await page.keyboard.press('Enter');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(3500);
    await page.getByText('PLAYER', { exact: true }).click();
    const field = page.locator('.lil-controller', { hasText: 'throttleSpeed (km/h)' }).locator('input');
    // The folder animates open: focusing the field before it is shown silently fails, and the key
    // then goes to the folder button, which correctly does reach the game (KNOWN_ISSUES M9).
    await field.click();
    await page.waitForFunction(() => document.activeElement?.closest('.lil-controller')?.textContent.includes('throttleSpeed'), null, { timeout: 2000 });
    const beforeKey = (await state(page)).phase;
    await field.press('KeyP'); // a game key typed into the field must not pause
    await page.waitForTimeout(100);
    const afterKey = (await state(page)).phase;
    await field.fill('150');
    // Shielded: a stray hit drops the car to the brake floor, and the engine
    // (2.2) can't climb back to 150 km/h inside the wait.
    await G(page, () => { window.__game.player.invuln = 5; });
    await field.press('Enter');
    await page.waitForTimeout(3000);
    const tuned = await state(page);
    check('panel edits apply live (throttleSpeed → 150 km/h)', Math.abs(tuned.speed * 3.6 - 150) < 3, `${(tuned.speed * 3.6).toFixed(0)} km/h`);
    check('typing in the panel does not drive the game', beforeKey === 'playing' && afterKey === 'playing', `${beforeKey} → ${afterKey}`);
    await page.screenshot({ path: `${OUT}/14-dev-tools.png` });
    check('no page errors (dev tools)', errors.length === 0, errors.join(' | '));
    results.diagnostics.devTools = await G(page, () => window.__phaseLog);
    await page.keyboard.up('KeyW');
    await ctx.close();
  }

  // ================= QUALITY TIERS =================
  for (const quality of ['high', 'medium', 'low']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((q) => localStorage.setItem('bnr.settings.v2', JSON.stringify({ quality: q })), quality);
    const page = await ctx.newPage();
    await page.addInitScript(probe);
    await page.goto(URL);
    await waitReady(page);
    await page.keyboard.press('Enter');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(3000);
    results.perf[`tier_${quality}`] = await sample(page, 4000);
    results.perf[`tier_${quality}_long`] = await page.evaluate(() => window.__long ?? []);
    console.log('tier', quality, JSON.stringify(results.perf[`tier_${quality}`]));
    await ctx.close();
  }

  // ================= MOBILE =================
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript(probe);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL);
    await waitReady(page);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/09-mobile-start.png` });
    await page.getByRole('button', { name: 'Garage' }).tap();
    await page.getByLabel('Next car').tap();
    await page.waitForSelector('.showroom .primary:enabled');
    await page.getByLabel('Cobalt', { exact: true }).tap();
    check('garage: mobile paint selection', await page.getByLabel('Cobalt', { exact: true }).getAttribute('aria-pressed') === 'true');
    await page.screenshot({ path: OUT + '/garage-mobile.png' });
    await page.getByLabel('Previous car').tap();
    await page.waitForSelector('.showroom .primary:enabled');
    const ready = await G(page, () => window.__store.getState().selectedCar === 'blue-train');
    check('garage: touch selects and restores a car', ready);
    await page.getByRole('button', { name: '← Menu' }).tap();
    await page.tap('button.primary.big');
    await page.waitForTimeout(1500);
    check('mobile: tap Quick Play starts', (await state(page)).phase === 'playing');
    const touchUi = await page.isVisible('.touch-controls');
    check('mobile: touch controls shown', touchUi);
    await page.screenshot({ path: `${OUT}/10-mobile-playing.png` });

    const cdp = await ctx.newCDPSession(page);
    const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const swipe = async (x0, x1, y) => {
      await touch('touchStart', x0, y);
      for (let i = 1; i <= 6; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / 6, y); await page.waitForTimeout(16); }
      await touch('touchEnd');
    };
    await G(page, () => { window.__game.player.invuln = 99; });
    const before = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    await swipe(120, 300, 420);
    await page.waitForTimeout(800);
    const afterSwipe = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    check('mobile: swipe right changes lane', afterSwipe === Math.min(2, before + 1), `${before} → ${afterSwipe}`);
    await touch('touchStart', 60, 420);
    await touch('touchEnd');
    await page.waitForTimeout(800);
    const afterTap = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    check('mobile: tap left side changes lane', afterTap === Math.max(0, afterSwipe - 1), `${afterSwipe} → ${afterTap}`);

    const nb = await page.locator('.nitro-btn').boundingBox();
    await touch('touchStart', nb.x + nb.width / 2, nb.y + nb.height / 2);
    await page.waitForTimeout(700);
    const boosting = (await state(page)).boosting;
    await page.screenshot({ path: `${OUT}/11-mobile-nitro.png` });
    await touch('touchEnd');
    await page.waitForTimeout(200);
    const laneAfterNitro = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    check('mobile: holding Nitro boosts (and is not read as a lane tap)', boosting && laneAfterNitro === afterTap);
    const bb = await page.locator('.hold-btn.brake').boundingBox();
    await touch('touchStart', bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(500);
    const braking = await G(page, () => window.__game.player.braking);
    await touch('touchEnd');
    check('mobile: holding Brake brakes', braking);

    // Manual gearbox: −/+ buttons appear above Brake and Nitro and shift on touch-down.
    check('mobile: no gear buttons in auto mode', (await page.locator('.shift-btn').count()) === 0);
    await G(page, () => window.__store.getState().updateSettings({ transmission: 'manual' }));
    await page.waitForTimeout(400);
    await G(page, () => { const d = window.__game.drivetrain; d.gear = 4; d.shiftTimer = 0; });
    const mg0 = (await state(page)).gear;
    const up = await page.locator('.shift-btn.up').boundingBox();
    const laneBeforeShift = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    await touch('touchStart', up.x + up.width / 2, up.y + up.height / 2);
    await touch('touchEnd');
    await page.waitForTimeout(500);
    const mg1 = (await state(page)).gear;
    const laneAfterShift = await G(page, () => window.__game.nearestLane(window.__game.player.x));
    check('mobile: the + button shifts up (and is not read as a lane tap)', mg0 === 4 && mg1 === 5 && laneAfterShift === laneBeforeShift, `${mg0} → ${mg1}`);
    const dn = await page.locator('.shift-btn.down').boundingBox();
    await touch('touchStart', dn.x + dn.width / 2, dn.y + dn.height / 2);
    await touch('touchEnd');
    await page.waitForTimeout(500);
    const mg2 = (await state(page)).gear;
    check('mobile: the − button shifts down', mg2 === mg1 - 1, `${mg1} → ${mg2}`);
    await page.screenshot({ path: `${OUT}/15-mobile-manual.png` });

    // Layout: nothing overlapping between HUD blocks and touch buttons
    const overlap = await page.evaluate(() => {
      const els = ['.score-block', '.hud-actions', '.speedo', '.nitro', '.hold-btn.brake', '.nitro-btn', '.shift-btn.up', '.shift-btn.down'].map((s) => [s, document.querySelector(s)?.getBoundingClientRect()]);
      const hits = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        const [na, a] = els[i]; const [nb, b] = els[j];
        if (a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(`${na}×${nb}`);
      }
      return hits;
    });
    check('mobile: HUD and touch buttons do not overlap', overlap.length === 0, overlap.join(', '));
    results.perf.mobile = await sample(page, 2500);
    await ctx.close();

    const ctx2 = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    // Manual mode, so the layout check covers the gear buttons too.
    await ctx2.addInitScript(() => localStorage.setItem('bnr.settings.v2', JSON.stringify({ transmission: 'manual' })));
    const p2 = await ctx2.newPage();
    await p2.goto(URL);
    await waitReady(p2);
    await p2.waitForTimeout(800);
    await p2.screenshot({ path: `${OUT}/12-mobile-landscape-start.png` });
    await p2.tap('button.primary.big');
    await p2.waitForTimeout(2500);
    await p2.screenshot({ path: `${OUT}/13-mobile-landscape-playing.png` });
    const overlapL = await p2.evaluate(() => {
      const els = ['.score-block', '.hud-actions', '.speedo', '.nitro', '.hold-btn.brake', '.nitro-btn', '.shift-btn.up', '.shift-btn.down'].map((s) => [s, document.querySelector(s)?.getBoundingClientRect()]);
      const hits = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        const [na, a] = els[i]; const [nb, b] = els[j];
        if (a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(`${na}×${nb}`);
      }
      return hits;
    });
    check('mobile landscape: HUD and touch buttons do not overlap', overlapL.length === 0, overlapL.join(', '));
    await ctx2.close();
    check('no page errors (mobile)', errors.length === 0, errors.join(' / '));
  }

  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results.perf, null, 1));
} finally {
  try {
    await browser?.close();
  } finally {
    await server.close();
  }
}

const checks = Object.values(results.checks);
const failed = Object.entries(results.checks).filter(([, c]) => !c.ok).map(([name]) => name);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) {
  console.log('Failed:\n  ' + failed.join('\n  '));
  process.exitCode = 1;
}
