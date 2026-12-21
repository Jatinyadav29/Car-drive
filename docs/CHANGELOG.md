# Changelog

Newest first. One section per milestone (or per notable task within one). Each entry says **what** changed and **why**.

## [Unreleased]

### M4 task 4.5: mobile layout and touch controls
- Adjusted compact portrait HUD sizing and moved touch controls clear of the lower instrument panel, including smaller phones.
- Rebalanced landscape safe-area spacing and sized hold buttons and manual shift paddles for the short viewport.
- Kept touch controls visually distinct, responsive while pressed and clearly focused for keyboard access.
- Updated browser checks for garage-based car selection and Quick Play labels; full browser verification passes 64/64 checks, including portrait and landscape touch layouts.

### M4 task 4.4: pause, results and settings screens
- Refined the pause and game-over overlays with a shared glass panel, clear session headings, score emphasis and tighter result cards.
- Grouped pause settings under a labelled session section and made the reduced-motion preference remove modal entrance animation immediately.

### M4 task 4.3: in-run HUD
- Restyled the score, best score, lives, actions, speedometer, tachometer, distance and nitro as a compact Midnight Luxury instrument panel.
- Reduced motion now disables 3D speed streaks, screen speed lines and the hit flash. Near-miss and contact callouts remain readable and are removed on a timer without relying on animation events.

### M4 task 4.2: mountain-highway main menu
- Rebuilt the start screen around the approved AFTERSHIFT concept artwork, with a full-bleed moonlit mountain highway and a left-aligned Midnight Luxury menu rail.
- Promoted Quick Play, surfaced the selected car and garage, and kept settings, credits and controls available in a compact layout.
- Kept the animated 3D attract scene active behind the artwork and disabled entrance motion when reduced motion is enabled.
- Updated browser-check labels for Quick Play.

### M4 task 4.1: AFTERSHIFT identity
- Renamed the game across the start screen, page metadata and app manifest.
- Added Midnight Luxury tokens for typography, champagne accents, slate panels, control states and transitions. Shared controls and panels use the new palette with the existing font files.
- Wired the in-game Motion setting into interface transitions.

### M3 task 3.4: garage preferences
- Added profile-based stat bars, seven paint presets, custom colour input and per-car factory reset.
- Save the active car and each finish independently of scores and settings. Carry paint into gameplay and retain the GT3 livery.
- Added tests for storage failures, material restoration, mobile paint selection and reloading the garage.

### M3 task 3.3: garage showroom
- Added a garage entry point, a studio turntable with lighting and clearcoat, drag rotation, and keyboard and touch car selection.
- Keep the selected car when driving or returning to the menu. Pause rotation by default with reduced motion enabled.
- Verify startup preloading before selecting other models in the garage.

### M3 task 3.2: model selection
- Added a start-screen picker for all seven cars. Each run uses the selected mesh, collision bounds, wheel rig and driving profile.
- Added Draco support alongside Meshopt, disposal on swap, one-file preloading and browser checks for every model.

### M3 task 3.1: seven driving profiles
- Added profile-based drivetrains, drag, braking, steering, grip and body roll. The Bentley retains its existing M2 tuning.
- Feed the active profile to the simulation, spawner, engine audio and tachometer. Reset the drivetrain on car changes.
- Test each profile under load and against seeded traffic. Browser verification cycles through the physics profiles independently of the rendered car.

### Verification in restricted shells
- Added an optional local Playwright browser helper for macOS launch restrictions. Both paths run the same suite and close the preview server even on launch failure.
- Isolate the Q/E check from unfinished autopilot moves and random collisions. Assert the requested direction within the original 700 ms window.

### M3 task 3.0: personal portfolio roster and credits
- Keep the Bentley as starter alongside all six optimised cars. Selection and handling follow in later tasks.
- Link all seven sources, creators and licences from the start screen. Track Bentley permissions separately under H1.

### M2 task 2.7: HUD tachometer and gear indicator
- Replaced the temporary gear-only label with a live semantic RPM tachometer and a gear/mode indicator (`A1`–`A6` or `M1`–`M6`) in the speedo.
- The tachometer tints red at redline/on the limiter and dims during a shift; RPM and gear are announced through accessible progress and label text.
- HUD, camera FOV, motion blur, streaks and wind use `game.capabilities.topSpeed`, so custom or drag-limited cars retain the correct 0–100% speed scale.

### M2 task 2.6: RPM, shift and backfire audio
- Engine synthesis now follows the live drivetrain RPM instead of road speed, with the lowpass cutoff driven by RPM fraction and a nitro opening.
- `Game` emits `shift` and `backfire` events; the audio engine synthesizes an up/downshift transient and a short exhaust pop on high-RPM throttle lift.
- Added `AUDIO.engineHzPerRpm`, `engineFilterRpmHz`, `shiftGain` and `backfireGain` to the central audio config.
- Added a unit test that manual gear changes emit the correct shift event.

### M2 task 2.5: speed-sensitive steering, grip and body motion
- New framework-free `engine/handling.ts` and `config/handling.ts` (`HANDLING`) implement speed-scaled steering response, grip-limited sideways acceleration, tyre slip/recovery and damped suspension pitch/roll.
- `Game` now exposes `player.vx`, `player.ay`, `player.slip` and `player.body`; hits seed slide/slip and body angular kicks. `Car.tsx` turns slip and lateral speed into visual yaw, while the real physics remains in the lateral state for lane taps and steering.
- `laneShiftDistance()` now counts steering lag/grip for each lane crossed and feeds the spawner's gap/safety calculations; a 2-lane shift takes twice the 1-lane modelled distance.
- The dev panel exposes `HANDLING`, and the handling tests cover interpolation, acceleration/grip limits, slip build/recovery, suspension settling and lane-change lag.

### M2 task 2.4: drag, rolling resistance and nitro torque
- New `engine/resistance.ts` and `config/resistance.ts` (`RESISTANCE`): air drag (`½·ρ·CdA·v²`, Cd·A 0.7 m²) and rolling resistance (`Crr·m·g`). Below the target the car climbs with drive force minus this road load; above it, the road load and engine braking (the drivetrain now returns negative force with the throttle closed) add to the arcade `liftOffDecel` or `brakeDecel`.
  **Why:** the fourth part of M2's drivetrain. The car now pulls hard low down, fades at the top, and slows faster from high speed than from low.
- **Nitro is engine torque.** `PLAYER.nitroAccel` (a flat 10 m/s²) is replaced by `ENGINE.nitroTorque` (800 N·m at the crank), which goes through the gear and is cut with the fuel by the rev limiter. That replaces 2.3's special case for boosting in a lower gear.
- `PLAYER.coastDecel` (9 m/s², the whole coast) is replaced by `liftOffDecel` (7 m/s²) on top of the road load and engine braking.
- `holdThrottle()` gives the throttle that exactly balances the road load, used as a feed-forward in the throttle demand, so the car still holds its cruise speed and the engine shows a realistic part throttle there (for engine audio, 2.6).
- `playerCapabilities().topSpeed` is now `min(nitroSpeed, terminalSpeed())`: also capped where nitro's drive force falls to drag, so a draggy car (dev panel, or per-car stats in 3.1) gets the spawner gaps it really needs. The default car is unchanged at 265 km/h. Speed is clamped to the caps and never falls below the brake floor by itself (mid-shift or on the limiter the net force is negative).
- Feel (unit-test measurements): 70 → 150 km/h 2.9 s (2.7), 150 → 205 km/h about 4.0 s (3.6 with no drag; the last 5 km/h is the `throttleBand` taper), nitro 205 → 264 km/h 1.8 s with 42% of the tank left (before: about 1.2 s), coast 265 km/h → cruise 5.4 s (5.2), brake 205 km/h → floor 1.1 s.
- Dev panel: new `RESISTANCE` folder and `ENGINE.nitroTorque`; `nitroAccel` and `coastDecel` removed.
- New `resistance.test.ts` (tests 83 → 96): drag and rolling resistance, hold throttle balancing the load, nitro pulling harder in low gears and being cut by the limiter, terminal speed (default and draggy car, which lowers `topSpeed`), coasting faster from high speed, holding cruise on part throttle, a full tank reaching top speed from the throttle speed, and the brake floor. The capabilities test now checks that caps are a ceiling: a 340 km/h profile tops out where the engine does.
- `verify`: 43/43.

### M2 task 2.3: manual gearbox, and gear buttons on touch
- **Manual mode.** New setting **Gearbox: Auto / Manual** (start screen and pause menu, saved in `bnr.settings.v2` as `transmission`; older saves default to auto). In manual, Z / X shift down / up and the box never shifts by itself. `app/wiring.ts` copies the setting into `game.shiftMode`, which applies only while `playing`: the menu attract mode and the wreck after game over still shift by themselves.
  **Why:** the third part of M2's drivetrain. 2.2 left `shiftTo()` ready for it.
- New `manualShift()` in `engine/gearbox.ts`: one gear up or down, and a downshift that would put the engine past the limiter is refused. `game.requestShift(±1)` keeps one request made mid-shift and makes it when the clutch closes, so a quick double tap goes down two gears.
- **Touch:** with manual on, −/+ paddle buttons sit above Brake and Nitro in portrait and beside them (inboard) in landscape. They fire on touch-down through the new `input.trigger()`, and they don't count as lane taps.
- HUD: a minimal gear readout at the top-left of the speedo (`A4` / `M4`). It dims during a shift and turns red on the limiter. The tachometer (2.7) replaces it.
- Fix: nitro's extra acceleration ignored the gear, so in manual mode a boost could push the car past a lower gear's limiter. It is now dropped while the limiter cuts in an engaged gear below top. Top gear is still capped by the car's top speed (ADR-008), so auto mode is unchanged.
- Tests 74 → 83: over-rev refusal, range limits, no self-shifting on the limiter, no boosting past a gear's top speed, requests only during a manual run, the mid-shift queue, handing back to auto in the menu, a tall gear pulling weaker, and the wiring of the setting.
- `verify` 38 → 43 checks: picking Manual in the pause menu (and that it persists), X / Z shifting, no gear buttons in auto, the + and − touch buttons (and that they aren't read as lane taps). Both layout-overlap checks now include the gear buttons; the first landscape run found Brake overlapping the speedo, which led to the side-by-side landscape layout.

### M2 task 2.2: gearbox, and the engine drives the car
- New `engine/gearbox.ts` and `config/gearbox.ts` (`GEARBOX`). It has a six-speed box with a final drive, wheel force through the gear, a clutch-open shift time (the engine lifts on upshifts and blips on downshifts), and an auto mode whose shift points move with throttle demand. Upshifts go one gear at a time, and downshifts skip straight to the right gear. `shiftTo()` is ready for manual mode (2.3).
  **Why:** the second part of M2's drivetrain. It connects the 2.1 engine to the car.
- **The car now accelerates with engine torque.** The target-speed model (ADR-002) still chooses the target, but the flat `PLAYER.accel` (11 m/s²) is gone. Acceleration is now wheel force over `GEARBOX.mass`, so it is strongest in low gears and fades towards top speed. `nitroAccel` is now extra on top of the engine (24 → 10 m/s²). Throttle demand comes from the speed gap (`throttleBand`, `minThrottle`), so the slowly rising cruise speed doesn't kick the box down. `game.drivetrain` exposes gear and rpm for the tachometer and engine audio (2.6–2.7).
  Feel: at full throttle, 70 → 150 km/h takes 2.7 s (2.0 s before) and 70 → 205 km/h takes 5.2 s (3.4 s before), so the car pulls hard low down and fades near the top. After a hit the car climbs back more slowly. Braking and coasting are unchanged until drag lands (2.4).
- `playerCapabilities().topSpeed` is now `min(nitroSpeed, geared top speed)`: top gear at the limiter, 270 km/h. If the gearing is shortened in the dev panel, the spawner's gaps (ADR-008) follow from the next run.
- Dev panel: new `ENGINE`, `GEARBOX` and `GEARBOX.ratios` folders, and `throttleBand`/`minThrottle` in `PLAYER` (`accel` removed).
- Fix: on the frame a run ended, `step()` still added score after the `gameOver` event, so the results screen could show one frame less than `game.stats`. Exposed by the new speeds in `wiring.test.ts`.
- New `gearbox.test.ts` (tests 55 → 74): ratio order, nitro speed below the geared top, no shift hunting at any demand, positive drive at minimum throttle, speed↔rpm, shift refusal and timing, lift/blip, kickdown and short-shifting, a full run up the gears without passing the limiter, the arcade pace, determinism, and in-game cruise → kickdown → throttle speed and the coast-down to 1st after a crash.
- `verify`: new check "the auto gearbox runs up the gears with the rpm in range" (38 checks). The dev-panel check now shields the car, because the engine can't climb from a stray hit back to 150 km/h within its 3 s wait. That failed 1 run in 3 before the change, and passed 3 of 3 after.

### M2 task 2.1: engine model
- New `engine/motor.ts` (named "motor" so it isn't confused with the `engine/` folder) and `config/engine.ts` (`ENGINE`). It has a full-throttle torque curve ([rpm, N·m] points, linear between them), engine-braking friction that rises with rpm, an idle controller, a rev limiter with hysteresis, and free-revving against the engine's inertia when out of gear. `stepMotor()` takes the drivetrain's rpm while in gear, or `null` in neutral or mid-shift, and returns net crank torque. `powerAt()` gives kW, for the stat bars later (3.4).
  **Why:** this is the first part of M2's drivetrain. Gears, drag and nitro torque (2.2–2.4) build on it.
- **Not wired into the car yet.** Engine rpm depends on the gear ratio, so the engine starts driving the car together with the gearbox (2.2). Gameplay is unchanged, and `npm run verify` passes 37/37.
- New `motor.test.ts` (tests 41 → 55): config sanity, curve interpolation and ends, the power peak, idle hold (from a stall and from 6000 rpm), lift-off engine braking, the limiter bounce at 60 Hz, determinism, and in-gear behaviour (following the wheels, idle hold below idle, cutting and restoring at the limiter). With the limiter disabled, 2 of them fail.

### M2 task 2.0: spawner fairness follows the car (ADR-008)
- New `engine/capabilities.ts`: `CarCapabilities { topSpeed, lateralSpeedLow, lateralSpeedHigh, minSpeedOverFlow }`, with `playerCapabilities()` (read from `PLAYER`), `lateralSpeedAt()` and `laneShiftDistance()`.
  **Why:** the spawner sized its lane-shift gap from `PLAYER.nitroSpeed` and `lateralSpeedHigh`, and its work-zone look-ahead from `brakeSpeedOverFlow`. Gears (M2), per-car stats (3.1) and upgrades (6.6) make those per-car values, and with constants a faster car could meet rows it can't steer through.
- `Game.start(caps?)` takes the car for the run. The player's nitro target, lateral speed and brake floor read it, and `Traffic.reset(caps)` sizes the gaps from the same object, so the two can't drift apart. With no argument it uses `PLAYER`, so behaviour is unchanged. The throttle target is capped at the car's top speed.
- The hard-coded 1.15 margin is now `TRAFFIC.laneShiftSafety`.
- New `capabilities.test.ts` (tests 27 → 41): the helpers, and for each of 4 profiles (default, fast, sluggish steering, low brake floor) every moved free lane has room at top speed, no wall forms over the full difficulty ramp (6 seeds), and the player obeys the caps. Making the spawner ignore the caps fails 3 of them.
- Fixes KNOWN_ISSUES M4.

### M1 task 1.5: self-contained verify, and CI
- `npm run verify` builds, and `scripts/verify.mjs` serves `dist/` itself with Vite's `preview()` API on a free port, then stops it in a `finally` block. A `baseUrl` argument still tests an external server.
  **Why:** it used to need `npm run preview` in another terminal, and could silently test a stale `dist/`.
- The browser is found automatically: `CHROME_PATH`, then Chrome, Chromium, Brave, Edge (macOS, Linux, Windows paths), then Playwright's Chromium. Missing browsers and a missing `dist/` give clear errors.
- `verify` prints `n/m checks passed`, lists the failures, and exits 1 if any check failed. Before, it always exited 0.
- `results.json` has a new `diagnostics` section (phase, visibility and blur events per run), added to track down M9.
- Fixed the M9 flake. In the dev-tools check, the key went to the lil-gui folder button, because the field was focused while its folder was still animating open. The game was right to pause: the key wasn't typed into a text field. Before the fix it failed in 5 of 6 isolated runs, and after it passed 6 of 6. The nitro check now fills the tank and waits up to 2.5 s for the boost, instead of a fixed 900 ms.
- New `.github/workflows/ci.yml`: `npm ci`, lint, unit tests, typecheck and build on every push and pull request (Node 22, Ubuntu). The browser checks stay local because the runners have no GPU (M7).

### M1 task 1.4: dev tools (config panel and FPS meter)
- New `src/debug/` (lil-gui 0.21): a config panel with sliders for the values read every frame (`PLAYER`, `NITRO`, `LIVES`, `SCORING`, `DIFFICULTY`, `CAMERA`, `EFFECTS`, headlights), with speeds in km/h. It also has run cheats (endless lives, refill nitro, full lives, skip 1 km), **copy changed values** (JSON diff against the defaults) and **reset all**.
  **Why:** M2 (gears and handling) is mostly tuning work. Editing live is faster than an edit-and-reload loop, and the diff makes it easy to put good values back into the config.
- FPS meter: FPS, average and worst frame time, phase, km/h and difficulty level, at the bottom centre.
- Loaded with a dynamic import, in `npm run dev` (unless `?gui=0`) or with `?gui` on a build. It is its own 9.6 KB gzip chunk that a normal visit never fetches. The entry chunk grew by 0.2 KB, for the loader.
  The TODO planned the flag as `?debug`. It is `?gui` because `verify.mjs` runs every check with `?debug`, and the panel would cover the HUD those checks look at.
- Fix: game keys are ignored while a text field has focus (`engine/input.ts`). Typing "p" into a panel field used to pause the game, and ArrowUp throttled.
- New boundary test: only `main.tsx` reaches `src/debug`, and only `debug/` imports lil-gui (tests 26 → 27).
- `verify.mjs`: 5 new checks (the chunk is not loaded without `?gui`, the panel and FPS meter show, an edit applies live, typing doesn't drive the game, no page errors): 37/37.

### M1 task 1.3: state machine and screen router (ADR-011)
- New `state/phase.ts`: the app `Phase` adds `garage`; `TRANSITIONS` lists every allowed change, and `transition()` applies it. Every store phase action goes through it, and a refused action changes nothing.
  **Why:** phase rules were spread over the store and the input handler. The garage (M3) and the difficulty and mode screens (M5, M6) add phases, and need one table to extend.
- The engine's phase type is now `SimPhase` (no `garage`). Behind the garage the engine keeps its menu attract mode.
- New store action `toGarage`. Esc in the garage returns to the menu, and Enter starts a run.
- `ui/ScreenRouter.tsx` and the `ui/routes.ts` table replace the inline `phase === …` checks in `App.tsx`.
- `ui/Garage.tsx`: a placeholder garage screen (Drive / Menu). It isn't linked from the start screen yet (task 3.3).
- Behaviour change: `toMenu` and `startRun` mid-run (`playing`) are now refused. Nothing in the UI called them.
- `?debug` also exposes `window.__store`. `verify.mjs` has 4 new checks (garage open, Esc back, Enter drives, Menu from pause): 32/32 pass.
- Tests 20 → 26: every allowed and denied transition, store actions (refusals, resume vs restart), and the garage wiring.

### M1 task 1.2: config split by domain (ADR-010)
- `src/config.ts` is now `src/config/{road,physics,scoring,difficulty,traffic,camera,render,audio,input,storage,units}.ts`, next to the existing `cars.ts`. `config/index.ts` re-exports all of them, so every `from '../config'` import is unchanged.
  **Why:** M2 (gears), M3 (per-car stats) and M5 (difficulty presets) each grow one domain. Separate files keep those changes apart.
- `kmh()` is now exported from `config/units.ts`.
- New boundary test: `config/` imports only its own files.
- No value changed and no behaviour change: same export list, same bundle sizes, `npm run verify` 28/28.

### M1 task 1.1: engine and UI separation
- `state/store.ts` no longer imports the `game` singleton. Its phase actions only change UI state, `startRun` bumps a new `runId`, and `finishRun` takes the run's stats as an argument.
  **Why:** the store was the last place where UI state reached into the engine. Tests and the garage (1.3) need to drive the store without a live engine.
- New `src/app/wiring.ts`: the one place that applies store phase changes to the engine and turns the engine's `gameOver` into `finishRun`. `src/app/useGameWiring.ts` holds the input and audio wiring hooks moved out of `App.tsx`.
- Formatters moved from `ui/hooks.ts` to `ui/format.ts`.
- New tests (12 → 19): `app/wiring.test.ts` (start, pause, resume, menu, restart from paused and over, gameOver → results, unwire) and `architecture.test.ts` (`engine/` never imports React, three.js, R3F, postprocessing, zustand, `scene/`, `ui/`, `state/` or `app/`; `state/` never imports `game`, `input` or `audio`).
- No behaviour change: `npm run verify` passes 28/28.

### M3 prep: six car models optimised (tasks 3.0–3.2, partial)
- `scripts/optimize-cars.mjs` (`npm run cars:optimize`) turns the raw Sketchfab GLBs in `public/models/cars/source/` (gitignored) into `public/models/cars/optimized/*.glb`: 89–98k triangles, 0.4–4.9 MB each, Draco + WebP 2K.
  **Why:** the raw files were 20–74 MB and 117k–2.5M triangles.
- Every car shares one frame: metres at real length, nose to +Z, tyres on y = 0, and wheels split into `wheel_FL|FR|RL|RR` nodes pivoting at the axle. The wheels are found by geometry, because node names differ in every model. Front wheels modelled steered (BMW, both Porsches) are straightened.
  **Why:** the game can swap cars without per-model fix-ups or name tables (the current `CAR_VISUAL.wheelNames` approach).
- `src/config/cars.ts`: id, name, model URL, size, wheel positions and radii, and credit for each car.
- `docs/CREDITS.md`: author, source, licence and the modifications made to each car, plus what the NC and SA licences require.
- Dev-only `/garage-preview.html` (`src/garage/preview.ts`): turntable, spinning and steering wheels, y = 0 / +Z guides, and a wheels-only view (`?body=0`). Not in the production build.
- Draco decoder in `public/draco/`.

### Step 0: Project docs
- Added `docs/ARCHITECTURE.md`, `STACK.md`, `TODO.md`, `CHANGELOG.md`, `DECISIONS.md`, `CONFIG.md`, `GAMEPLAY.md` and `KNOWN_ISSUES.md`, reverse-engineered from the current source.
  **Why:** the M1–M7 roadmap touches every system, and these docs set the baseline the roadmap changes against.
- README: links to the docs, and the duplicated architecture section is trimmed.
- Found during the review and tracked in KNOWN_ISSUES and TODO:
  - Reduced motion doesn't cover streaks, speed lines or the hit flash.
  - The spawner hard-codes the player's capabilities.
  - The variable timestep blocks ghost runs and replays.
  - Hitches when switching quality tiers.
  - The asset licence is still open.

## 2.0.0 (2026-12-11): Rewrite

This is a full rewrite of the original live build (https://bentley-endless-drive.vercel.app/, analysed in `REVERSE_ENGINEERING.md`).

- **Engine:** framework-free TypeScript engine, with tests. Seeded traffic spawner with a no-wall guarantee, a 7 km difficulty ramp, trucks, work zones and lane-changing cars.
  **Why:** the original had no difficulty curve, and its runs ended in about 10 s at top speed.
- **Scoring:** near miss and close pass, combo multiplier up to ×5, and nitro refilled by passes. The high score persists in `localStorage`.
  **Why:** before, the only score was distance, and nothing was saved.
- **States:** start screen with attract mode, pause, auto-pause when the tab is hidden, and a game-over screen with the real top speed.
  **Why:** the original game started immediately and always reported a top speed of "0 km/h".
- **Touch:** swipe, tap and hold buttons, plus portrait-aware camera framing.
  **Why:** the game couldn't be played on mobile at all.
- **Scene:** a true night scene with headlights, lamp pools, sky, skyline, bloom, speed blur and streaks.
  **Why:** the original read as dusk and gave little sense of speed.
- **Performance:**
  - Draw calls cut from 536–604 to 42–66 (instancing).
  - GLB cut from 28.9 MB to 2.0 MB (meshopt + WebP).
  - Lazy 3D chunk and shader warm-up, so the first nitro no longer hitches.
  - Quality tiers with automatic downgrade.
- **Load:** mobile Lighthouse from 39 to 75, time to interactive from 17.1 s to 4.7 s, page weight from 25.3 MB to 2.45 MB.
- **Tooling:** Vitest, oxlint, and `scripts/verify.mjs` (28 end-to-end checks). Vercel immutable caching. OG image, manifest and robots.txt.
- **Credit:** the model author is credited.
