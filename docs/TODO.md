# TODO

**Workflow for every task:** plan briefly → implement → run it and test it in the browser → update the affected docs and this file → commit with a clear message. Stop for a summary at the end of each milestone.

**Legend:**
- `[x]` done
- `[ ]` open
- *(new)* a task found during the work, not in the original breakdown

## Step 0: Project docs
- [x] Read the codebase (source) and the earlier REA analysis of the live build (`REVERSE_ENGINEERING.md`)
- [x] `docs/ARCHITECTURE.md`, `STACK.md`, `TODO.md`, `CHANGELOG.md`, `DECISIONS.md`, `CONFIG.md`, `GAMEPLAY.md`, `KNOWN_ISSUES.md`
- [x] README: overview, features, controls, screenshots, links to the docs
- [x] Your approval, then commit

## M1 Foundation
- [x] **1.1** Clean up the folder structure and separate `engine/` from `ui/`
  - [x] Remove the `game` import from `state/store.ts`. Wire engine ↔ store in one place (`app/wiring.ts`).
  - [x] Move `ui/hooks.ts` formatters to `ui/format.ts`, and the `App.tsx` wiring hooks to `app/`.
  - [x] Add a lint rule or test that `engine/` never imports react, three, `scene/` or `ui/` (`src/architecture.test.ts`, which also keeps `state/` off the engine singletons).
- [x] **1.2** Central config files: `config/cars.ts`, `config/difficulty.ts`, `config/physics.ts` (plus scoring, traffic, camera, render, audio, input), with re-exports from `config/index.ts` (ADR-010)
- [x] **1.3** Game state machine and screen router
  - [x] Add `garage` to `Phase`. Write a transition table and one `transition()` function.
  - [x] Add a `ScreenRouter` component in place of the inline phase conditionals.
  - [x] Unit tests for allowed and denied transitions.
  - [x] *(new)* Placeholder garage screen, `window.__store` under `?debug`, and 4 garage/menu checks in `verify.mjs`
  - [ ] *(new)* A way into the garage from the start screen (with the showroom, 3.3)
- [x] **1.4** Debug panel (`lil-gui`) and FPS counter, dev only
  - [x] Live-edit the key config values. Load it with a dynamic import, so it never ships in the entry bundle. The flag is `?gui`, not `?debug`: `verify.mjs` runs every check with `?debug`, and the panel would cover the HUD it checks.
  - [x] *(new)* Run cheats (endless lives, refill nitro, full lives, skip 1 km), "copy changed values" and reset
  - [x] *(new)* Game keys are ignored while typing in a text field (`input.ts`)
  - [x] *(new)* 5 dev-tools checks in `verify.mjs`
- [x] *(new)* **1.5** `npm run verify` starts its own preview server. Add a GitHub Actions CI job for lint, test and build.
  - [x] `npm run verify` builds, serves `dist/` with `vite preview` on a free port, finds a Chromium-based browser, and exits 1 on any failed check
  - [x] `.github/workflows/ci.yml`: lint, unit tests, typecheck and build on every push and pull request
  - [x] *(new)* Find and fix the `verify` flake (KNOWN_ISSUES M9): a focus race in the dev-tools check, plus a nitro check that was too tight
  - [ ] *(new)* Run `verify` in CI. This needs a GPU-backed runner, or perf thresholds relaxed for SwiftShader (7.1 / 7.2)

## M2 Gear physics and handling
- [x] *(new)* **2.0** Make spawner fairness use `CarCapabilities` instead of `PLAYER` constants (ADR-008), plus tests
  - [x] `engine/capabilities.ts`: `CarCapabilities`, `playerCapabilities()`, `lateralSpeedAt()`, `laneShiftDistance()`. `Game.start(caps)` hands it to the player physics and `Traffic.reset(caps)`.
  - [x] Tests for 4 capability profiles (default, fast, sluggish steering, low brake floor): the gap rule, the no-wall guarantee, and the player obeying the caps
  - [ ] *(new)* Scale the HUD, FOV, blur and streaks from `game.capabilities.topSpeed` instead of `PLAYER.nitroSpeed` (do it with the tachometer, 2.7)
  - [ ] *(new)* Two-way closing-speed term in the spawner (with 5.2)
- [x] **2.1** Engine model: torque curve, RPM, idle/redline, rev limiter
  - [x] `engine/motor.ts` + `config/engine.ts` (`ENGINE`), with 14 unit tests
  - [x] *(new)* Wire it into the car: acceleration from torque through the gear (with 2.2), add `ENGINE` to the dev panel, and derive `topSpeed` in `CarCapabilities` from the limiter and top gear
- [x] **2.2** Gearbox: ratios, final drive, shift delay, auto mode
  - [x] `engine/gearbox.ts` + `config/gearbox.ts` (`GEARBOX`), `game.drivetrain`, and 19 unit tests
  - [x] Throttle demand from the speed gap (`throttleBand`, `minThrottle`) so cruise-speed ramps don't cause kickdowns
  - [x] *(new)* Fix: no score after the `gameOver` event on the run's last frame
  - [x] *(new)* `verify` gearbox check, and shield the dev-panel speed check from stray hits
  - [ ] *(new)* Playtest the feel in the browser (recovery after a hit is slower now) and tune `mass`/`finalDrive` if needed
- [x] **2.3** Manual mode, and on-screen gear buttons on mobile
  - [x] `manualShift()` (refuses an over-revving downshift), `game.shiftMode` and `game.requestShift()` with a one-deep queue; menu and game over always shift by themselves
  - [x] Persisted **Gearbox: Auto / Manual** setting, Z / X keys, and −/+ paddle buttons on touch (above Brake/Nitro, beside them in landscape)
  - [x] *(new)* Minimal gear readout (`A4` / `M4`) in the speedo until the tachometer (2.7)
  - [x] *(new)* Fix: nitro could push past a lower gear's limiter in manual mode
  - [x] 9 unit tests, 5 `verify` checks (43), and the landscape layout check covers the gear buttons
  - [ ] *(new)* Playtest manual on a real phone: button size and placement, and whether a shift-light or haptic tick is needed (with 2.7)
- [x] **2.4** Drag, rolling resistance, nitro torque
  - [x] `engine/resistance.ts` + `config/resistance.ts` (`RESISTANCE`): drag, rolling resistance, `holdThrottle()` feed-forward, `terminalSpeed()`
  - [x] Engine braking reaches the car; `coastDecel` → `liftOffDecel` on top of the road load
  - [x] Nitro is `ENGINE.nitroTorque` through the gear (replaces `nitroAccel`); the limiter cuts it, so the 2.3 special case is gone
  - [x] `topSpeed` also capped where nitro meets drag; dev-panel `RESISTANCE` folder and `nitroTorque`
  - [x] 13 unit tests (96), `verify` 43/43
  - [ ] *(new)* Playtest the coast and nitro feel in the browser with 2.2's playtest
- [x] **2.5** Speed-sensitive steering, body roll/pitch, grip and slide
  - [x] `engine/handling.ts` + `config/handling.ts` (`HANDLING`), speed-scaled steering response, tyre grip/slip, and suspension pitch/roll
  - [x] Wire lateral acceleration and hit slip into `Game`, body pitch/roll into the car renderer, and handling stats into `CarCapabilities`
  - [x] Unit tests for response, grip limits, slip recovery, suspension settling and lane-change lag
  - [x] *(new)* Browser-playtest sharp lane changes and hits; tune grip/slip, body springs and lane P-gain as needed
  - [x] *(new)* Keep the lane-swipe controls working with the new lateral model (`verify`: keyboard and mobile lane checks pass)
- [ ] **2.6** Engine audio tied to RPM, shift and backfire sounds
- [ ] **2.7** HUD tachometer and gear indicator
- [x] *(new)* Keep the lane-swipe controls working with the new lateral model (touch players must not need analog steering)

## M3 Car selection
- [ ] *(new)* **3.0** Decide car assets and licensing (ADR-009). This blocks 3.1–3.2.
  - [x] Six Sketchfab models optimised, with credits in `docs/CREDITS.md`
  - [ ] Decide whether the NC and SA licences and the brand names are acceptable (see CREDITS.md), and pick the cars to ship
  - [ ] In-game credits screen (CC BY attribution)
- [ ] **3.1** Data-driven car configs (3 cars)
  - [x] `src/config/cars.ts` with geometry and credits for six cars
  - [ ] Per-car handling stats (needs M2)
- [ ] **3.2** Load and swap car models (per-car wheel-bone mapping, dispose on swap, preload the next car)
  - [x] Normalised GLBs with standard wheel node names (`scripts/optimize-cars.mjs`)
  - [ ] `Car.tsx`: add DRACOLoader, use `wheel_*` nodes spinning about local X, and drop the −Z re-orientation (the new models face +Z)
- [ ] **3.3** Garage showroom scene (turntable, lighting, clearcoat). A dev-only preview exists: `/garage-preview.html`.
- [ ] **3.4** Stat bars, colour picker, lock/unlock state (persisted)

## M4 Home screen and UI redesign
- [ ] **4.1** Design system (fonts, colours, panels, buttons, transitions) as CSS tokens
- [ ] **4.2** Animated 3D main menu with Quick Play
- [ ] **4.3** HUD redesign (and reduced motion covering streaks, speed lines and the hit flash: KNOWN_ISSUES M2)
- [ ] **4.4** Pause, game-over and settings screens
- [ ] **4.5** Mobile layout and touch controls pass

## M5 Difficulty
- [ ] **5.1** Difficulty presets (Easy, Normal, Hard, Insane) and a selection screen
- [ ] **5.2** Two-way traffic for Hard and above (oncoming lanes, closing-speed-aware spawner, tests)
- [ ] **5.3** A separate best score per difficulty (migrate `bnr.best.v2` → v3)

## M6 Extra features (in order)
- [ ] **6.1** Near-miss combo (already exists from v2.0: this is a review and polish pass, with combo tiers and feedback)
- [ ] **6.2** Damage bar (replaces 3 lives, with damage scaled by impact speed and visible damage)
- [ ] **6.3** Modes: Endless, Time Attack, Two-Way (reuse 5.2)
- [ ] *(new)* **6.35** Fixed-timestep simulation with an input log (ADR-007), before ghosts and replays
- [ ] **6.4** Ghost run
- [ ] **6.5** Weather (rain, wet-road reflections, grip changes)
- [ ] **6.6** Coins and upgrades (feeds `CarCapabilities`)
- [ ] **6.7** Crash replay

## M7 Polish and release
- [ ] **7.1** Performance pass: pooling, instancing, quality presets, 60 FPS on a real mobile device, tier-switch hitch (KNOWN_ISSUES M1), chunk size, KTX2
- [ ] **7.2** Bug sweep against KNOWN_ISSUES.md
- [ ] **7.3** Final docs, README screenshots and a Vercel deploy (absolute OG URL, PNG icons, licence check)
