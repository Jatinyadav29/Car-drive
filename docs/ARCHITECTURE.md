# Architecture

This document describes the game **as it is in the repo today** through task 3.4. Planned changes are marked *(planned, task x.y)* and tracked in [TODO.md](TODO.md).

## Core idea

The game engine (`src/engine/`) is plain TypeScript with no React and no three.js. It owns every piece of game state and advances it once per frame. Everything else talks to it in one direction only:

- **Input** writes intents into it (`InputController.sample()` → `game.step()`, `game.requestLane()`).
- **Scene** (react-three-fiber) and **HUD** read from it every frame and write straight to three.js objects or the DOM, so React does not re-render during play.
- **UI state** (zustand) holds only the slow-changing things: phase, settings, best score, load progress.

The engine is a set of module-level singletons (`game`, `input`, `audio`), shared by the scene and the UI.

## Folder structure

```
index.html              entry HTML, meta/OG tags, manifest link
public/
  models/blue-train-v2.glb   car model (meshopt + WebP, 2.0 MB)
  models/cars/source/        raw car GLBs (gitignored)
  models/cars/optimized/     normalised cars (Draco + WebP) + manifest.json, see config/cars.ts
  draco/                     Draco decoder (wasm) for the optimised cars
garage-preview.html     dev-only car preview page (not in the production build)
scripts/optimize-cars.mjs   car GLB pipeline (npm run cars:optimize)
  favicon.svg, og.jpg, manifest.webmanifest, robots.txt
src/
  main.tsx              fonts, React root, ?debug hook (window.__game, window.__store), dev tools loader
  App.tsx               app shell: lazy 3D chunk, screen switch
  app/
    wiring.ts           engine ↔ store: phase actions → game.*, transmission → game.shiftMode, gameOver → finishRun
    useGameWiring.ts    mounts wiring.ts, input → actions, audio unlock/events/visibility
    wiring.test.ts      Vitest: store phase actions ↔ engine, gameOver → results
  architecture.test.ts  Vitest: module boundaries (engine/ framework-free, state/ off the singletons, config/ self-contained)
  config/               every tunable, one file per domain (see CONFIG.md)
    index.ts            re-exports every file: import from 'config'
    road · physics · engine · scoring · difficulty · traffic · camera · render · audio · input · storage · units
    cars.ts             selectable cars: model, size, wheels, credit
  debug/                dev tools, lazy chunk (dev, or ?gui): index.ts, panel.ts (lil-gui), fps.ts
  garage/preview.ts     dev-only car preview (plain three.js)
  styles.css            all CSS (HUD, screens, touch controls)
  engine/               framework-free game logic
    game.ts             Game class: phases, player physics, contacts, scoring, events
    traffic.ts          obstacle pool, row spawner, lane changers, "no wall" guarantee
    capabilities.ts     CarCapabilities: top/lateral speed and brake floor the spawner sizes gaps from (ADR-008)
    motor.ts            the car's engine: torque curve, rpm, idle, rev limiter, engine braking (task 2.1)
    gearbox.ts          gearbox and drivetrain: ratios, shifts, auto mode, wheel force (task 2.2)
    difficulty.ts       distance → difficulty level → spawn/speed params
    input.ts            keyboard + swipe/tap + hold buttons → InputState / actions
    audio.ts            Web Audio synth (engine, wind, ambience, event sounds)
    storage.ts          safe localStorage JSON helpers
    math.ts             clamp, lerp, damp, approach, smoothstep, seeded RNG
    types.ts            Phase, InputState, Obstacle, PlayerState, RunStats, GameEvent
    game.test.ts        Vitest: difficulty, spawner, player, scoring, lives
    capabilities.test.ts Vitest: gap rule and no-wall guarantee for 4 capability profiles
    motor.test.ts       Vitest: torque curve, idle hold, rev limiter, in-gear and free-rev behaviour
    gearbox.test.ts     Vitest: gearing sanity, no shift hunting, shift timing, auto mode, acceleration
  state/store.ts        zustand store: phase, settings, best record, quality tier
  state/phase.ts        app Phase (adds garage), transition table, transition()
  state/phase.test.ts   Vitest: every allowed and denied transition, store phase actions
  scene/                react-three-fiber (lazy chunk)
    GameCanvas.tsx      <Canvas>, GameLoop, lighting, shader warm-up, PerfMonitor
    carAssets.ts        Meshopt and Draco decoding, next-file preload and disposal
    Car.tsx             GLB load, orientation/normalisation, wheels, lights, body motion
    Traffic.tsx         instanced traffic and hazards (parts from vehicleParts.ts)
    Road.tsx            scrolling road texture, verges, rails, posts
    Streetlights.tsx    instanced lamps, light-pool decals, one roaming point light
    Trees.tsx           instanced pine silhouettes
    Sky.tsx             sky dome, stars, moon, skyline
    SpeedStreaks.tsx    instanced light streaks at speed
    Effects.tsx         postprocessing: bloom, vignette, radial speed blur
    CameraRig.tsx       chase/hood/menu-orbit camera, FOV, shake, portrait framing
    scroll.ts           wrap-around positioning for repeating scenery
    textures.ts         canvas-generated textures (road, ground, glows, skyline, moon)
    vehicleParts.ts     low-poly part definitions for traffic vehicles and hazards
  ui/                   React DOM overlay
    ScreenRouter.tsx    phase → overlay (HUD, touch controls, screen) from routes.ts
    routes.ts           ROUTES table: one entry per phase
    Garage.tsx          showroom navigation, pointer controls and Drive
    Hud.tsx             speed arc, score, distance, multiplier, lives, nitro (rAF DOM writes)
    Screens.tsx         StartScreen, PauseMenu, GameOver
    Settings.tsx        quality, camera, gearbox, reduced motion, mute
    TouchControls.tsx   hold buttons (Nitro, Brake), and −/+ gear buttons in manual mode, for touch
    hooks.ts            useMediaQuery/useIsTouch
    format.ts           score, km and km/h formatters
    icons.tsx           inline SVG icons
scripts/verify.mjs      Playwright end-to-end check (43 checks + perf sampling); starts its own preview server
.github/workflows/ci.yml  lint, unit tests, typecheck + build on every push and PR
docs/                   these docs; before/ and after/ screenshots and measurements
```

`engine/` never imports React, three.js, R3F, postprocessing, zustand, `scene/`, `ui/`, `state/` or `app/`, and `state/` never imports the engine singletons. `src/architecture.test.ts` enforces both. The engine and the store meet only in `app/wiring.ts`. `config/` imports only its own files. Task 1.3 adds a screen router.

## Game loop

There is one loop, driven by react-three-fiber's `useFrame`:

1. **`GameLoop`** (`scene/GameCanvas.tsx`, priority `-1`, so it runs before every other `useFrame`):
   - `game.step(dt, input.sample())`, where `dt` is clamped to `PERFORMANCE.maxFrameDelta` (50 ms).
   - `audio.update(game)` sets the engine pitch, the filter and the wind gain.
2. **`Game.step`** (`engine/game.ts`), in this order:
   1. If the phase is `paused`, return. Otherwise advance `time`.
   2. While `playing`, recompute `level = difficultyAt(distance)` and `params`.
   3. `updatePlayer`: nitro, target speed, steering or lane-seek, edge clamp, distance and top speed. `menu` (attract weave) and `over` (wreck coast-down) have their own branches.
   4. `traffic.update`: move obstacles relative to the player, despawn them, run lane changes, and spawn new rows (only while `playing`).
   5. While `playing`, `resolveContacts` (hit or near-miss) and `updateScore`.
3. **Renderers** (`Car`, `Traffic`, `Road`, `Streetlights`, `Trees`, `Sky`, `SpeedStreaks`, `CameraRig`, `Effects`) each read `game` in their own `useFrame` and update instance matrices, uniforms and transforms.
4. **HUD** (`ui/Hud.tsx`) runs its own `requestAnimationFrame` loop and writes `textContent` and styles only when a value changes.

**World frame:** the player stays at z = 0 and only moves in x. Obstacles hold `z` relative to the player (negative is ahead). Scenery wraps using `game.scroll` (`scene/scroll.ts`).

**Timestep:** variable, clamped at 50 ms. The simulation is deterministic for a given seed *and* the same sequence of `dt` values, but not across different frame rates. Ghost runs and replays (6.4, 6.7) need a fixed timestep (see [DECISIONS.md](DECISIONS.md) ADR-007).

**Paused rendering:** `<Canvas frameloop="demand">` while paused, so the GPU idles.

## State machine

There are two phase types:
- **`Phase`** (`state/phase.ts`) is the app phase, held in `useGameStore.phase`: `menu | garage | playing | paused | over`.
- **`SimPhase`** (`engine/types.ts`) is the engine's: the same without `garage`. Behind the garage the engine stays in its `menu` attract mode.

`TRANSITIONS` in `state/phase.ts` lists every allowed change, and `transition(from, to)` returns `to` if it is allowed and `from` otherwise. Every store phase action goes through it, so a refused action changes nothing (for example `pause` from the menu, or `toMenu` mid-run). `state/phase.test.ts` checks all 25 from/to pairs. `app/wiring.ts` keeps the engine in step.

```mermaid
stateDiagram-v2
    [*] --> menu : app load (attract mode behind StartScreen)
    menu --> garage : Garage button
    garage --> menu : Menu / Esc
    garage --> playing : Drive / Enter (after sceneReady)
    menu --> playing : Drive / Enter (after sceneReady)
    playing --> paused : Esc / P / pause button / tab hidden
    paused --> playing : Resume / Esc / Enter
    paused --> playing : Restart / R
    paused --> menu : Main menu
    playing --> over : lives reach 0 (gameOver event)
    over --> playing : Drive again / Enter / R
    over --> menu : Main menu
```

| Phase | Simulation | Spawning | Scoring | Screen |
|---|---|---|---|---|
| `menu` | Attract mode: 70 km/h, slow weave, orbit camera | no | no | `StartScreen` |
| `garage` | Same as `menu` (the engine is in `menu`) | no | no | `GarageScreen` |
| `playing` | Full | yes | yes | `Hud` (+ `TouchControls` on touch) |
| `paused` | Frozen (`step` returns early), canvas on demand | – | – | `Hud` + `PauseMenu` |
| `over` | Coast to a stop, existing traffic keeps moving | no | no | `Hud` + `GameOver` |

Garage is optional. The same canvas and vehicle stay mounted. Showroom.tsx hides road scenery, adds the lit turntable, and rotates the platform marker and vehicle around a shared pivot. CameraRig frames the platform according to aspect ratio. Road materials are restored when the temporary clearcoat is disposed.

**Screens:** `App.tsx` renders `<ScreenRouter phase={phase} />`. `ui/routes.ts` maps each phase to its screen, and to whether the HUD and the touch controls are shown (the "Screen" column above). Adding a phase means adding a row to `TRANSITIONS` and to `ROUTES`, and TypeScript fails until both have one.

**Who changes the phase:**
- UI actions call store actions (`startRun`, `toGarage`, `pause`, `resume`, `toMenu`), which only change store state, through `transition()`. `startRun` also bumps `runId`, so a restart from `paused` is told apart from a resume.
- `app/wiring.ts` subscribes to the store and applies each change to the engine (`runId` changed → `game.startCar(s.selectedCar)`, `paused` → `game.pause()`, `paused → playing` → `game.resume()`, `menu` (except from `garage`) → `game.toMenu()`, `garage` → nothing). It also copies `settings.transmission` into `game.shiftMode` on wiring and on every store change. zustand notifies synchronously, so the engine has switched before React renders the new phase.
- The engine ends a run by itself (`hit` → `phase = 'over'` → emits `gameOver`). The wiring calls `finishRun(game.stats)`, which saves the best record and sets `phase: 'over'`.
- `src/app/wiring.test.ts` covers each of these with a fresh `Game`.

## Car controller

The car uses an arcade, target-speed model, not force-based physics (ADR-002). The code is in `Game.updatePlayer`.

- **Longitudinal:** the target speed is picked by priority: nitro (265 km/h), then brake (1.25 × traffic flow speed), then throttle (205 km/h), then cruise (95 → 165 km/h, rising with difficulty). Below the target the car accelerates with the net of engine torque through the gearbox (nitro adds crank torque) and the road load (see below). Above it, speed `approach`es the target at `brakeDecel` or `liftOffDecel`, plus the road load and engine braking. The car never drops below the brake floor by itself, and never passes `caps.topSpeed`.
- **Lateral (2.5):** the steer axis (−1…1) sets a target sideways speed, `lerp(11, 15 m/s)` by speed. `HANDLING.steerResponseLow/High` makes the response fall from 14 to 10 s⁻¹ with forward speed. `stepLateral()` dampens toward that target while capping tyre acceleration at `lateralGrip` and tracking signed slip; hard reversals or hit knockback build slip, which reduces grip and lets the tail carry on. Swipes and taps set `laneTarget`, and a P-controller seeks the lane centre and snaps when closer than 8 cm. Manual steering cancels the lane target. `laneShiftDistance()` includes repeated steering lag/grip for the spawner's no-wall guarantee.
- **Body attitude (2.5):** `stepBody()` applies damped-spring pitch and roll targets from forward and sideways acceleration. Hit knockback seeds slip and adds pitch/roll angular kicks; `scene/Car.tsx` applies the body attitude and a tail yaw/slip yaw without changing the rigid x-position model.
- **Limits:** x is clamped to the road edge (minus the car's half-width and `edgeMargin`).
- **Nitro:** needs 8% charge to start, drains 32%/s, regenerates 4.5%/s, and is refilled by near misses and close passes.
- **Visuals** (`scene/Car.tsx`): the Bentley GLB is auto-oriented from the wheel bones and normalised to 2.1 m wide. Front bones steer, all wheels spin, and the body pitches and rolls with acceleration and lateral speed. Headlight spotlights, brake lamps (brighter when braking), a nitro flame and a blob shadow complete it. The measured footprint is sent back with `game.setCarSize()`.

### Engine and gearbox (M2)

The target-speed model stays as the driver's intent. Since task 2.2 the acceleration towards it comes from the engine, through the gearbox, and since 2.4 against drag and rolling resistance, with engine braking and nitro torque.

- **Engine** (`engine/motor.ts`, config `ENGINE`): `stepMotor(state, spec, throttle, coupledRpm, dt, boostTorque = 0)` returns net crank torque. `boostTorque` (nitro, `ENGINE.nitroTorque`) adds to the full-throttle torque, scales with the throttle and is cut with the fuel by the limiter. Full-throttle torque comes from an [rpm, N·m] curve (linear between points), and with the throttle closed the engine brakes with a friction torque that rises with rpm. In gear the drivetrain passes `coupledRpm` (wheel speed × ratio), and below idle the engine holds idle (slipping clutch). Out of gear (`null`) it revs freely against its inertia. An idle controller holds `idleRpm`, and the rev limiter cuts fuel at `limiterRpm` until revs fall `limiterHysteresis` below it. `redlineRpm` is for the tachometer and auto upshifts (2.2, 2.7).
- **Gearbox** (`engine/gearbox.ts`, config `GEARBOX`): `game.drivetrain` holds the motor, the selected gear (1-based), the shift timer and the mode. `stepDrivetrain(d, spec, engine, speed, demand, dt, boostTorque = 0)` runs every frame in every phase, so rpm and gear are always live for the HUD and audio (2.6, 2.7), and returns the forward acceleration: `wheelForce = torque × ratio × finalDrive × efficiency / wheelRadius`, over `mass`. It is negative with the throttle closed (engine braking) or on the limiter. During a shift (`shiftTime`) the clutch is open: no force reaches the wheels, and the engine revs freely, lifting for an upshift and blipping for a downshift. Then it re-engages at the wheels' rpm.
- **Road load (2.4)** (`engine/resistance.ts`, config `RESISTANCE`): `roadLoad()` is air drag `½·ρ·CdA·v²` plus rolling resistance `Crr·m·g` (none at a standstill). It is about 0.4 m/s² at 95 km/h and 2.1 m/s² at 265 km/h. Below the target the car climbs with `driveAccel − load` (mid-shift or on the limiter that is negative, and the car loses a little speed); above it, the decel is `liftOffDecel` (or `brakeDecel`) + load + engine braking.
- **Throttle demand:** `holdThrottle()` (the throttle that exactly balances the road load in the current gear: a feed-forward) plus `(target − speed) / throttleBand`, clamped to `[minThrottle, 1]` while below target; just the hold throttle at the target, and 0 above it. Nitro is always 1. A slowly rising cruise target therefore gives a light throttle and doesn't kick the box down every frame. `minThrottle` keeps net torque positive, so the car always reaches its target (a test checks this up to the limiter).
- **Auto mode:** the shift points move with demand, from `cruiseUpshiftRpm`/`cruiseDownshiftRpm` (3000/1500) to `upshiftRpm`/`downshiftRpm` (6300/4000). Upshifts go one gear at a time. Downshifts (a kickdown, or the speed loss after a hit) jump straight to the highest gear at or above the downshift point. A test checks that no ratio step can cause shift hunting.
- **Manual mode (2.3):** `game.shiftMode` is the driver's choice, applied to `drivetrain.mode` only while `playing`; `menu` and `over` force auto. Z / X and the touch −/+ buttons emit the `shiftDown` / `shiftUp` input actions, which call `game.requestShift(±1)` → `manualShift()`. That refuses a downshift past `limiterRpm` and otherwise uses `shiftTo()`. A request made mid-shift is queued (one deep) and made when the clutch closes. Nitro is crank torque, so the limiter cuts it with the fuel and boosting can't exceed a gear's top speed (2.4; in 2.3 this was a special case).
- **Top speed:** `playerCapabilities().topSpeed` is `min(nitroSpeed, terminalSpeed)`. `terminalSpeed()` is the fastest the car goes flat out in top gear with nitro: where drive force falls to the road load, or top gear at the limiter (270 km/h) if that comes first, as it does for the default car. So the spawner's gaps (ADR-008) always cover the fastest the car can go. The caps are a ceiling: a profile with a higher `topSpeed` than the physics allows tops out where its physics does.
- **HUD tachometer (2.7):** `Hud.tsx` writes the live drivetrain RPM to a semantic `<progress>` tachometer and keeps the automatic or manual gear indicator in sync. Redline and limiter states are CSS states, while the shift state dims the indicator. HUD, camera, blur, streak and wind speed fractions divide by `game.capabilities.topSpeed`, not the legacy nitro target.

### Driving profiles (3.1)

The values above describe the default Bentley. `Game.startCar(id)` applies the corresponding entry in `PROFILES`. Changing IDs creates a fresh drivetrain at the attract speed so a gear from the previous car cannot leak into a shorter gearbox. Regular restarts retain the active profile. The engine and traffic use the same derived capabilities. The tachometer and sound read the active engine limits. Rendering and measured collision bounds remain with the scene.

### Model swapping (3.2)

The menu and garage pickers update `selectedCar` and save it alongside per-car paint preferences. A keyed Car instance loads the chosen GLB, updates collision bounds and compiles its shaders before enabling Drive. Starting a run passes the same ID to `game.startCar`. The Bentley uses Meshopt and its original bones. Six Draco assets use a single half-turn at the root to align +Z with road direction −Z. Each wheel spins on local X using its own radius. Front wheels steer around Y.

The loader prefetches only the next compressed GLB, wrapping back to the Bentley. Replaced and late-arriving models release geometry, materials, textures, bitmaps and skeletons. Only the current request can update progress or enable Drive.

### Garage preferences (3.4)

The store reads the selected ID and paint overrides from `bnr.garage.v1`. Unknown IDs and invalid hex codes are ignored. GarageOptions reads live profile values for the bars. CarRig reapplies the active finish on model, colour or phase changes. Temporary materials share the original textures. Bentley and Mercedes use a shader mask for their baked base colours so markings remain visible. Original clears the selected override and restores factory paint.

## Spawning

The spawner is in `engine/traffic.ts`.

- **Pool:** 48 `Obstacle` objects, allocated once and recycled when they fall 14 m behind the car.
- **Rows:** `cursor` walks ahead of the player. Each row blocks 1 or 2 of the 3 lanes (`doubleBlockChance`) and always leaves one lane free. The free lane is chosen next to the previous one when possible, and the row gap is stretched if the player needs more time to shift lanes at top speed (`laneShiftDistance` × `laneShiftSafety`).
- **Car capabilities (ADR-008):** `Game.start(caps)` passes a `CarCapabilities` to `Traffic.reset(caps)`. The gap maths and the work-zone look-ahead read it, and so does the player physics, so the spawner always assumes the car that is driving. It defaults to `playerCapabilities()` (from `PLAYER`).
- **Sections:** rows come in sections of 6–11. A section is either `traffic` (moving sedans, coupés, trucks) or `work` (parked cones and barriers, at half length). Trucks unlock at difficulty 0.12, work zones at 0.2 and lane-changers at 0.3.
- **No-wall guarantee:** parked hazards and moving traffic close in at different speeds, so a work-zone row checks where existing moving cars *will be* when the player reaches it, and never leaves a lane free that one of those cars will fill. Lane-changers only move if the target lane is clear (`laneClear`), the move would not block every lane (`wouldWall`), and no parked hazard is ahead. The 16-seed simulation test in `game.test.ts` covers this, and `capabilities.test.ts` repeats it for 4 car profiles.
- **Lane changers:** `armed` → `blinking` (0.9 s indicator) → `moving` (1.3 s smoothstep) → `none`.

## Collision

The code is in `Game.resolveContacts`.

- **Shape:** axis-aligned boxes. The player's hitbox is 86% of the visual width. A hit happens when `|dz| < halfLength sum` and `|dx| < hitHalfWidth + obstacle halfWidth`, the obstacle has not been hit before, and `invuln <= 0`.
- **Hit:** lose a life, become invulnerable for 1.6 s, speed × 0.55 (but not below brake speed), knockback of 7 m/s away from the obstacle, the combo ends, and shake and flash are set. A `hit` event is emitted, plus `gameOver` at 0 lives.
- **Pass:** once an obstacle is fully behind the car it is marked `passed` and the gap is measured. A gap under 0.95 m is a **near miss**. A gap under 2.4 m at 150 km/h or more is a **close pass**. Neither counts if the obstacle was hit or the player is invulnerable. See [GAMEPLAY.md](GAMEPLAY.md).

## HUD

The HUD is in `ui/Hud.tsx` and `styles.css`.

- It mounts in `playing`, `paused` and `over`. React renders the structure once, and then a `requestAnimationFrame` loop writes values through refs, only when they change.
- Contents: the speed arc and km/h, score, distance, multiplier and combo bar, lives pips, nitro gauge, speed-line overlay, hit flash, near-miss popups (from `game.on` events), a pause button and a mute button.
- Touch: `TouchControls.tsx` adds hold buttons for Nitro and Brake, and in manual mode −/+ gear buttons that fire on touch-down (`input.trigger()`). Steering is by swipe or by tapping either half of the screen.

## Audio

The audio engine is in `engine/audio.ts`. It uses no audio files.

- It is created on the first `pointerdown` or `keydown` (autoplay policy). The graph is: master gain → compressor → destination.
- **Continuous sounds:**
  - Engine: a sawtooth plus a square sub-oscillator through a resonant lowpass. Pitch and cutoff follow km/h and nitro.
  - Wind: looped noise through a bandpass that opens with speed.
  - Ambience: 3 sines with a slow tremolo.
- **Event sounds** (`onEvent`): near miss (panned whoosh plus a pitch blip that rises with the combo), hit (thud), combo end, game over, and a UI click.
- **Lifecycle:** suspended on pause and when the tab is hidden, resumed on return. Mute ramps the master gain. The context is closed when `GameCanvas` unmounts.

M2 ties the engine sound to RPM and adds shift and backfire sounds *(planned, task 2.6)*.

## Rendering and performance

- **Instancing:** road, scenery and traffic are instanced. Traffic is built from part definitions (`vehicleParts.ts`), with one `InstancedMesh` per part across all vehicles. That gives 42–66 draw calls per frame.
- **Quality tiers** (`QUALITY` in config): low, medium and high set the DPR, bloom, motion blur, streaks, tree density and MSAA. The initial auto tier comes from `pointer: coarse` and `deviceMemory`. `PerfMonitor` steps down one tier when the average frame time stays above 21 ms for 2.5 s. This only happens with Quality set to Auto.
- **Warm-up:** `gl.compileAsync(scene, camera)` runs before `sceneReady`, so the first nitro doesn't hitch.
- **Dev tools:** `main.tsx` imports `src/debug` dynamically, only in `npm run dev` (unless `?gui=0`) or with `?gui`. The lil-gui panel writes straight into the config objects, which the engine and renderers read every frame. The FPS meter is a fixed DOM overlay updated twice a second. A normal visit never fetches the chunk, and `verify.mjs` checks this.
- **Load order:** the entry chunk (React, the UI and the engine, 83 KB gzipped) paints the start screen. After the fonts load and the browser is idle, the 3D chunk (`GameCanvas`, 290 KB gzipped) loads with `React.lazy`.

## Module map

```mermaid
flowchart LR
  subgraph Entry
    Main[main.tsx] --> App[App.tsx<br/>screen switch]
    App --> Wiring[app/useGameWiring.ts<br/>app/wiring.ts]
  end

  subgraph Engine["src/engine (framework-free)"]
    Input[input.ts<br/>keys · swipe · tap · holds]
    Game[game.ts<br/>phase · player · contacts · score]
    Traffic[traffic.ts<br/>pool · spawner · lane changes]
    Diff[difficulty.ts]
    Motor[motor.ts<br/>torque · rpm · limiter]
    Gearbox[gearbox.ts<br/>gears · shifts · wheel force]
    Audio[audio.ts<br/>Web Audio synth]
    Storage[storage.ts]
    Math[math.ts · types.ts]
  end

  Config[config/<br/>all tunables]
  Store[state/store.ts<br/>zustand]

  subgraph Scene["src/scene (lazy chunk)"]
    Canvas[GameCanvas<br/>GameLoop · PerfMonitor]
    Car[Car.tsx]
    TrafficView[Traffic.tsx + vehicleParts]
    World[Road · Streetlights · Trees · Sky]
    Cam[CameraRig]
    FX[Effects · SpeedStreaks]
  end

  subgraph UI["src/ui (React DOM)"]
    Hud[Hud.tsx]
    Screens[Screens.tsx · Settings.tsx]
    Touch[TouchControls.tsx]
  end

  Wiring --> Input
  Wiring --> Audio
  Wiring <--> Store
  App --> Store
  App -- React.lazy --> Canvas
  App --> Hud & Screens & Touch

  Canvas -- "step(dt, input.sample())" --> Game
  Canvas -- "update(game)" --> Audio
  Input -. sample .-> Canvas
  Game --> Traffic --> Diff
  Game --> Gearbox --> Motor
  Game -- events --> Audio
  Game -- gameOver --> Wiring
  Store --> Storage
  Wiring -- start/pause/resume/toMenu --> Game

  Game -. read per frame .-> Car & TrafficView & World & Cam & FX & Hud
  Store --> Screens & Canvas
  Touch -- setHold --> Input
  Car -- setCarSize --> Game

  Config -.-> Engine & Scene & UI & Store
```
