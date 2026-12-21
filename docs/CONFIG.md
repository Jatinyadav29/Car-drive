# Config reference

Gameplay and rendering configuration lives in `src/config/`, one file per domain (ADR-010). Import from `src/config` (the `index.ts` re-exports every file); edit values in the file named in each section heading.

## Interface theme

`src/theme.css` defines the Midnight Luxury palette, type sizes, controls, panels and transition timing. Use the champagne accent for primary actions and selected states. Reserve blue for nitro and keyboard focus, green for vehicle health and red for damage. The interface reuses Rajdhani and Outfit. The in-game Reduced Motion setting turns off shared transitions and the game-over entrance animation.

| File | Holds |
|---|---|
| `units.ts` | `kmh()` (km/h → m/s) |
| `road.ts` | `ROAD`, `ROAD_HALF_WIDTH`, `LANE_CENTERS` |
| `physics.ts` | `PLAYER`, `NITRO` |
| `engine.ts` | `ENGINE` (the car's engine, task 2.1) |
| `gearbox.ts` | `GEARBOX` (gears, final drive, wheel radius, mass, shift points, task 2.2) |
| `scoring.ts` | `LIVES`, `SCORING` |
| `difficulty.ts` | `DIFFICULTY` (the logic stays in `engine/difficulty.ts`) |
| `traffic.ts` | `ObstacleKind`, `OBSTACLES`, `TRAFFIC` |
| `camera.ts` | `CAMERA`, `MENU_CAMERA` |
| `render.ts` | `EFFECTS`, `WORLD`, `QUALITY`, `PERFORMANCE`, `ROAD_TEXTURE`, `SCENERY`, `CAR_VISUAL`, `ASSETS` |
| `audio.ts` | `AUDIO` |
| `input.ts` | `CONTROLS` |
| `storage.ts` | `STORAGE_KEYS` |
| `cars.ts` | `ROSTER`, `STARTER`, `CARS`, `getCar` (model data, wheel positions, rear light offsets and credits) |
| `profiles.ts` | `PROFILES` (driving parameters by roster ID) |

Config files import only each other (`src/architecture.test.ts` checks this).

**Live tuning:** the dev tools panel (`npm run dev`, or `?gui` on a build) edits the values that are read every frame, in `PLAYER`, `ENGINE`, `GEARBOX` (and `GEARBOX.ratios`), `NITRO`, `HANDLING`, `LIVES`, `SCORING`, `DIFFICULTY`, `CAMERA`, `CAMERA.chase`, `EFFECTS` and `WORLD.headlightIntensity`. Speeds are shown in km/h. Values read once at start-up (fog, bloom, counts, sizes) aren't in the panel. **Copy changed values** logs, and copies as JSON, only the values that differ from the defaults, in config units (m/s), ready to paste back into the config files. Edits are not saved.

**Units:** metres, seconds and m/s. The config writes speeds with `kmh(x)`, which is x / 3.6. **Safe range** means values that keep the game playable and the spawner's guarantees valid. Going outside it is possible but needs a playtest, and a `npm test` run for anything that touches spawning or speed.

⚠️ marks values that other systems depend on. Change them together.

## Car stats and physics (`PLAYER`, `physics.ts`)

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `halfWidth` / `halfLength` | 1.05 / 2.7 m | Footprint used until the GLB is measured. | Replaced at runtime |
| `cruiseSpeedStart` → `cruiseSpeedEnd` | 95 → 165 km/h | Speed with no input, rising with difficulty. | 70–180, and must stay above traffic `flowSpeed` |
| `throttleSpeed` | 205 km/h | Target speed while holding throttle. | Above cruiseSpeedEnd, below nitroSpeed |
| `nitroSpeed` ⚠️ | 265 km/h | Nitro target and the default car's `topSpeed` (`playerCapabilities()`, unless the gearing tops out lower), so it sets the **spawner's lane-shift gap**. Also the top of the HUD scale and the FOV/blur scale. | 220–320 |
| `brakeSpeedOverFlow` | 1.25 | Brake target = traffic speed × this (`minSpeedOverFlow`, also used by the work-zone look-ahead). Must be > 1 so you never fall back into traffic. | 1.1–1.6 |
| `throttleBand` | 3 m/s | Throttle demand is the gap to the target over this. Smaller makes the gearbox kick down for small speed gaps. | 1–8 |
| `minThrottle` | 0.2 | Least throttle while below the target, so engine braking never stalls the approach. | 0.2–0.5 (below 0.2 the car can stall short of the target near the limiter; a test checks) |
| `brakeDecel` | 32 m/s² | Brake deceleration above the target, on top of the road load. | 20–45 |
| `liftOffDecel` | 7 m/s² | Arcade lift-off deceleration above the target without braking, on top of the road load and engine braking (together about 1–2.5 m/s²). Replaced `coastDecel` (9, the whole coast) in 2.4. | 3–12 |
| `lateralSpeedLow` / `lateralSpeedHigh` ⚠️ | 11 / 15 m/s | Max sideways speed at low / top speed. Both go into `CarCapabilities`, and `High` feeds the spawner's gap maths. | 8–14 / 12–20 |
| `laneSeekGain` | 2.2 | P-gain when auto-steering to a swiped lane. | 1–3 (higher overshoots) |
| `laneSnapEpsilon` | 0.08 m | Snap distance for the lane target. | 0.03–0.2 |
| `edgeMargin` | 0.25 m | Gap kept from the road edge. | 0–0.6 |
| `attractSpeed` | 70 km/h | Menu attract-mode speed. | 40–120 |
| `wreckDecel` | 14 m/s² | Coast-down after game over. | 8–25 |
| `hitboxScale` | 0.86 | Hitbox width as a fraction of the visual width. | 0.75–1.0 |
| `attractWeave` / `attractWeaveHz` | 1.4 m / 0.05 Hz | Menu weave. | 0–3 / 0.02–0.2 |

## Nitro (`NITRO`, `physics.ts`)

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `drainPerSec` | 0.32 | Tank fraction used per second (a full tank lasts ~3.1 s). | 0.15–0.6 |
| `regenPerSec` | 0.045 | Passive refill (~22 s from empty). | 0–0.15 |
| `nearMissRefill` / `closePassRefill` | 0.10 / 0.05 | Refill per near miss / close pass. | 0–0.3 |
| `minToStart` | 0.08 | Charge needed to start a boost (prevents flicker). | 0.02–0.2 |

## Handling (`HANDLING`, `handling.ts`, task 2.5)

Read by `engine/handling.ts` and `engine/game.ts`. Profiles override these Bentley defaults for each additional car. These defaults feed `CarCapabilities.lateralGrip` and `lateralResponseHigh`.

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `steerResponseLow` / `steerResponseHigh` | 14 / 10 s⁻¹ | Steering damping at standstill / top speed. | 6–20 / 6–16 |
| `lateralGrip` | 160 m/s² | Maximum sideways acceleration before tyre slip; a normal lane change stays below it. | 80–240 |
| `slideRange` | 0.6 | Demand fraction above grip that reaches full slip. | 0.3–1.2 |
| `slideGripLoss` | 0.3 | Grip retained loss while fully sliding (higher keeps the tail moving). | 0–0.6 |
| `slipRise` / `slipRecovery` | 12 / 2.5 s⁻¹ | How quickly tyre slip starts / fades. | 4–30 / 1–6 |
| `hitSlip` | 0.8 | Slip seeded by a collision knockback. | 0.3–1 |
| `pitchPerAccel` / `rollPerAccel` | 0.0018 / 0.00055 rad per m/s² | Suspended body lean per forward / sideways acceleration. | 0.0005–0.005 / 0.0001–0.0015 |
| `maxPitch` / `maxRoll` | 0.06 / 0.08 rad | Clamped static pitch / roll targets. | 0.02–0.12 / 0.03–0.15 |
| `bodyFrequency` / `bodyDamping` | 1.6 Hz / 0.55 | Suspension response and damping. | 0.8–3 / 0.3–1 |
| `hitPitchKick` / `hitRollKick` | −0.6 / 0.9 rad/s | Nose dive and lateral roll impulse on a hit. | −1.2–0 / 0.3–1.5 |

## Engine (`ENGINE`, `engine.ts`)

Read by `engine/motor.ts`, which drives the car through the gearbox (2.2). The scalars are in the dev panel (the torque curve isn't). Units: rpm, N·m and kg·m².

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `idleRpm` | 850 | Speed the idle controller holds with no throttle. Also the floor while in gear (the clutch slips below it). | 600–1200 |
| `redlineRpm` | 6500 | Red zone on the tachometer (2.7). `GEARBOX.upshiftRpm` must not be above it (a test checks). | Below `limiterRpm` |
| `limiterRpm` ⚠️ | 6800 | Fuel is cut at or above this. With the top gear it caps the car's top speed (`gearedTopSpeed`, 270 km/h), which feeds the spawner. | redline + 100–500 |
| `limiterHysteresis` | 300 rpm | Fuel comes back this far below the limiter (the size of the limiter bounce). | 100–600, and the fuel-back point must stay above idle |
| `torqueCurve` | 430 N·m at 1000 → 760 N·m from 3000 to 4500 → 560 N·m at 6800 | Full-throttle crank torque as [rpm, N·m] points in rising rpm order, linear between them and flat beyond the ends. Peak power is about 420 kW (570 PS), at 6300 rpm. | Keep the points in order. A test checks this. |
| `frictionIdle` / `frictionMax` | 25 / 110 N·m | Engine braking with the throttle closed, at idle and at the limiter. | 10–60 / 60–200 |
| `inertia` | 0.6 kg·m² | How quickly the engine revs out of gear (during shifts). Lower revs faster. | 0.2–1.5 |
| `idleThrottle` / `idleBand` | 0.5 / 150 rpm | The idle controller opens the throttle up to this much, reached this far below idle. | 0.2–1 / 50–400 |
| `nitroTorque` ⚠️ | 800 N·m | Extra crank torque while boosting, through the gear (strongest in low gears), cut by the limiter. 205 → 265 km/h takes about 1.8 s of a 3.1 s tank. It replaced `PLAYER.nitroAccel` (10 m/s²) in 2.4. Too low and drag can stop nitro short of `nitroSpeed`, which lowers `topSpeed` and so the spawner's gaps. | 400–1200 |

## Gearbox (`GEARBOX`, `gearbox.ts`)

Read by `engine/gearbox.ts`. Everything is live in the dev panel, but the car's top speed (and so the spawner's gaps) is re-derived only at the next run.

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `ratios` ⚠️ | 3.3, 2.3, 1.75, 1.4, 1.16, 1.0 | Gear ratios, 1st to 6th. Each must be smaller than the one before. The top gear sets the geared top speed with `finalDrive` and `limiterRpm`. | Steps of 0.7–0.9 between gears. Too wide a step makes the box hunt (a test checks). |
| `finalDrive` ⚠️ | 3.42 | Multiplies every gear. Higher accelerates harder but lowers the top speed. | 3.0–3.6. 6th at the limiter must stay at or above `PLAYER.nitroSpeed` (a test checks). |
| `efficiency` | 0.9 | Fraction of crank torque that reaches the wheels. | 0.8–0.95 |
| `wheelRadius` | 0.36 m | Driven wheel radius. | 0.3–0.4 |
| `mass` | 1150 kg | Mass the drive force pushes. Lighter than a real GT on purpose, to keep the arcade pace (70 → 150 km/h in under 4 s, a test checks). | 900–1800 |
| `shiftTime` | 0.18 s | Clutch-open time per shift (no drive). | 0.05–0.4 |
| `upshiftRpm` / `downshiftRpm` | 6300 / 4000 | Auto-mode shift points at full throttle. | Up ≤ `redlineRpm`. Down must stay below up × the smallest ratio step. |
| `cruiseUpshiftRpm` / `cruiseDownshiftRpm` | 3000 / 1500 | Auto-mode shift points with no throttle demand. Demand in between interpolates. | Same rule. Down must be above idle. |


## Road load (`RESISTANCE`, `resistance.ts`)

Read by `engine/resistance.ts` (task 2.4). Live in the dev panel; the car's top speed is re-derived at the next run. Mass is `GEARBOX.mass`.

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `airDensity` | 1.2 kg/m³ | Air density in the drag formula `½·ρ·CdA·v²`. | 1.0–1.3 |
| `dragArea` ⚠️ | 0.7 m² | Drag coefficient × frontal area. Drag is about 0.25 m/s² at 95 km/h and 2.0 m/s² at 265 km/h. With nitro the car must still beat it at `nitroSpeed`, or `topSpeed` (and the spawner's gaps) drops; a test checks the default. | 0.5–1.2 |
| `rollingCoeff` | 0.013 | Tyre rolling resistance × weight: a constant 0.13 m/s² while moving. | 0.008–0.02 |
| `gravity` | 9.81 m/s² | For rolling resistance. | — |

## Lives and damage (`LIVES`, `scoring.ts`)

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `max` | 3 | Hits per run. | 1–10 |
| `invulnSeconds` | 1.6 s | Invulnerability after a hit. | 0.8–3 |
| `hitSpeedFactor` | 0.55 | Speed multiplier on a hit (floored at brake speed). | 0.3–0.9 |
| `knockbackSpeed` | 7 m/s | Sideways push away from the obstacle. | 3–12 |

## Scoring and combo (`SCORING`, `scoring.ts`)

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `pointsPerMeter` | 1 | Distance score rate (× multiplier). | > 0 |
| `nearMissPoints` | 150 | Base near-miss points. | 50–500 |
| `nearMissGap` | 0.95 m | Max body-to-body gap for a near miss. | 0.4–1.5 |
| `closePassGap` | 2.4 m | Max gap for a close pass. Must be > nearMissGap. | 1.5–3.5 |
| `closePassMinSpeed` | 150 km/h | Min speed for a close pass. | 100–220 |
| `closePassPointsFactor` | 0.4 | Close-pass points = near-miss points × this. | 0.1–0.8 |
| `comboStep` | 0.25 | Multiplier added per combo link. | 0.1–1 |
| `maxMultiplier` | 5 | Multiplier cap. | 2–10 |
| `comboWindow` | 4 s | Time allowed between passes before the combo ends. | 2–8 |

## Difficulty ramp (`DIFFICULTY`, `difficulty.ts`)

The ramp uses `level = smoothstep(distance / rampDistance)`. Each pair interpolates from Start (level 0) to End (level 1). *(Task 5.1 adds Easy/Normal/Hard/Insane presets that scale these.)*

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `rampDistance` | 7000 m | Distance to reach full difficulty. | 3000–15000 |
| `rowGapStart` → `rowGapEnd` | 72 → 30 m | Gap between obstacle rows. | 40–120 → 22–50 |
| `rowGapJitter` | 0.25 | ± random fraction on each gap. | 0–0.4 |
| `doubleBlockStart` → `End` | 0.12 → 0.6 | Chance a row blocks 2 of the 3 lanes. | 0–0.3 → 0.3–0.85 |
| `flowSpeedStart` → `End` ⚠️ | 60 → 95 km/h | Moving traffic speed. Must stay well under cruise speed. | 40–80 → 70–120 |
| `laneChangeStart` → `End` | 0 → 0.4 | Chance a car is a lane changer (once unlocked). | 0–0.7 |
| `trucksAt` / `workZonesAt` / `laneChangersAt` | 0.12 / 0.2 / 0.3 | Level at which each feature unlocks. | 0–1 |
| `sectionRowsMin` / `Max` | 6 / 11 | Rows per traffic section (work zones get half). | 3–20 |
| `graceDistance` | 140 m | Empty road before the first row. | 60–300 |

## Obstacles (`OBSTACLES`, `TRAFFIC`, `traffic.ts`)

| Kind | halfWidth × halfLength | Moving | Weight |
|---|---|---|---|
| sedan | 0.92 × 2.15 | yes | 5 |
| coupe | 0.88 × 1.95 | yes | 3 |
| truck | 1.20 × 4.60 | yes | 2 |
| cone | 0.32 × 0.32 | no | 4 |
| barrier | 1.05 × 0.30 | no | 3 |

Keep `halfWidth` under 1.4, so a car in the next lane is still passable. These sizes also drive the instanced part geometry in `scene/vehicleParts.ts`.

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `maxObstacles` ⚠️ | 48 | Pool size. Also the instanced-mesh capacity. Too low silently drops spawns. | 32–96 |
| `despawnBehind` | 14 m | Recycle distance behind the car. | 8–30 (the camera needs ≥ chase distance) |
| `blinkSeconds` / `laneChangeSeconds` | 0.9 / 1.3 s | Indicator time / lane-change time. | 0.5–2 / 0.8–2.5 |
| `laneChangeTriggerFar` / `Near` | −75 / −38 m | Window ahead of the player in which a change may start. | Far < Near < −20 |
| `laneChangeClearance` | 14 m | Clear length needed in the target lane. | 8–25 |
| `laneShiftSafety` ⚠️ | 1.15 | Margin on the room left when the free lane moves (`laneShiftDistance` × this). Below 1 makes shifts unreachable at top speed. | 1.05–1.5 |
| `wallWindow` ⚠️ | 9 m | z window used to check that a lane change doesn't create a wall. | 6–15 |
| `coneSpacing` / `conesPerRow` | 3.2 m / 3 | Cone layout in a work-zone row. | 2–5 / 1–5 |
| `blinkHz` / `barrierFlashHz` / `laneChangeYaw` | 2.2 / 1.4 / 0.09 | Visual signal rates and body yaw. | Visual only |
| `paintColors` | 8 colours | Traffic paint palette. | Any |

## Road (`ROAD` in `road.ts`, `ROAD_TEXTURE` in `render.ts`)

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `laneCount` ⚠️ | 3 | Number of lanes. The spawner, tests and touch steering all assume 3. | 3 (others untested) |
| `laneWidth` | 4 m | Lane width (lane centres are −4, 0, 4). | 3.4–5 |
| `shoulder` | 1.4 m | Tarmac outside the edge lines. | 0.5–3 |
| `viewAhead` / `viewBehind` | 230 / 30 m | World strip kept around the car (spawn horizon). | 150–350 / 20–50 |
| `ROAD_TEXTURE.*` | tile 24 m, dash 6 m, 24 px/m … | Procedural road texture layout and colours. | Visual only |

## Camera (`CAMERA`, `MENU_CAMERA`, `camera.ts`)

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `fovBase` | 58° | Base vertical FOV. | 50–70 |
| `fovSpeedBonus` / `fovNitroBonus` | 12 / 8° | Speed and nitro FOV kick (the main sense-of-speed cue). | 0–20 / 0–15 |
| `fovResponse` | 4 | FOV smoothing rate. | 2–10 |
| `minHorizontalFov` / `maxFov` | 62 / 100° | Portrait framing floor / cap. | 55–75 / 90–110 |
| `chase` | h 2.7, d 7.2, look 10 ahead | Chase camera rig. | – |
| `hood` | h 1.2, d −0.9, look 18 ahead | Hood camera rig. | – |
| `portraitDistanceBonus` / `HeightBonus` | 3.2 / 1.1 m | Pull back on narrow screens. | 0–5 / 0–2 |
| `steerRoll` / `shakeAmount` / `shakeDecay` / `speedJitter` | 0.035 / 0.2 / 1.4 / 0.012 | Camera roll, hit shake and road vibration. | Keep shake ≤ 0.4 |
| `MENU_CAMERA.*` | radius 7.5, speed 0.12 rad/s … | Start-screen orbit. | Visual only |

## Effects and world (`EFFECTS`, `WORLD`, `SCENERY`, `CAR_VISUAL`, `render.ts`)

These are visual-only, so any value is safe gameplay-wise. The ones with a cost:

| Key | Value | Notes |
|---|---|---|
| `EFFECTS.bloomIntensity` / `Threshold` / `Smoothing` | 1.05 / 0.62 / 0.25 | HDR emissives use colours > 1 to cross the threshold. Raising the threshold above ~0.9 kills the lamp and tail-light glow. |
| `EFFECTS.blurStart` / `blurMax` / `blurNitroBoost` | 0.55 / 0.55 / 1.6 | Radial speed blur (High tier only). |
| `EFFECTS.streakCount` | 70 | Instanced streaks. Cheap (one draw call). |
| `WORLD.fogNear` / `fogFar` | 40 / 210 m | Keep `fogFar` ≤ `ROAD.viewAhead`, or the spawn pop-in shows. |
| `WORLD.lampSpacing` | 34 m | Lamp count = span / spacing. |
| `WORLD.treeCount` | 70 | Scaled by the tier's `treeFraction`. |
| `WORLD.headlightIntensity` / `Range` | 60 / 55 | Real spotlights (2 lights). |
| `SCENERY.lampLightIntensity` / `Distance` | 140 / 22 | The single roaming point light. |
| `SCENERY.starCount` | 900 | Points in the sky dome. |
| `CAR_VISUAL.width` ⚠️ | 2.1 m | The model is normalised to this. It sets the measured hitbox. |
| `CAR_VISUAL.wheelNames` ⚠️ | bone names | Must match the GLB's node names, or the wheels won't spin or steer. |
| `CAR_VISUAL.maxPitch` / `maxRoll` | 0.05 / 0.08 rad | Body motion limits. |

## Quality and performance (`QUALITY`, `PERFORMANCE`, `render.ts`)

| Tier | DPR | Bloom | Motion blur | Streaks | Trees | MSAA |
|---|---|---|---|---|---|---|
| low | 0.75–1 | – | – | ✓ | 40% | – |
| medium | 1–1.5 | ✓ | – | ✓ | 70% | – |
| high | 1–2 | ✓ | ✓ | ✓ | 100% | ✓ (4× in the composer) |

| Key | Value | What it does | Safe range |
|---|---|---|---|
| `downgradeFrameMs` | 21 ms | Average frame time that triggers an auto step-down. | 18–30 |
| `sampleSeconds` | 2.5 s | Averaging window. | 1–5 |
| `warmupSeconds` | 2 s | Ignore frames after a (re)start. | 1–4 |
| `maxFrameDelta` | 1/20 s | Clamp on the simulation `dt`. Larger values let fast cars tunnel through obstacles. | 1/60–1/15 |

## Audio (`AUDIO`, `audio.ts`)

| Key | Value | What it does |
|---|---|---|
| `masterVolume` | 0.5 | Master gain (0–1). |
| `engineBaseHz` / `engineHzPerRpm` / `engineNitroHz` | 38 / 0.0125 / 38 | Engine pitch = base + RPM × rate (+ nitro). |
| `engineFilterBaseHz` / `engineFilterRpmHz` / `NitroHz` | 300 / 1000 / 900 | Engine lowpass cutoff scales with RPM fraction. |
| `engineMenu` / `engineDriving` / `engineNitroExtra` / `engineWrecked` | 0.08 / 0.16 / 0.06 / 0.05 | Engine loudness by state. |
| `shiftGain` / `backfireGain` | 0.12 / 0.28 | Synthesized gear-change and high-RPM throttle-lift pops. |
| `windGainMax` / `ambientGain` | 0.22 / 0.07 | Wind (scales with speed²) and ambience pad. |
| `fadeSeconds` / `uiClickGain` | 0.06 / 0.06 | Parameter smoothing, UI click. |

Keep the sum of the gains well under 1. A compressor (−14 dB, 4:1) catches peaks.

## Input (`CONTROLS`, `input.ts`)

Key bindings use `KeyboardEvent.code` arrays. `shiftUp` / `shiftDown` (X / Z, task 2.3) act only with the manual gearbox. Gesture thresholds:

| Key | Value | Safe range |
|---|---|---|
| `swipeFraction` / `swipeMinPx` | 7% of width / 28 px | 4–15% / 16–60 |
| `tapMaxPx` / `tapMaxMs` | 14 px / 260 ms | 8–24 / 150–400 |

## Storage and assets (`STORAGE_KEYS` in `storage.ts`, `ASSETS` in `render.ts`)

| Key | Value | Notes |
|---|---|---|
| `STORAGE_KEYS.garage` | `bnr.garage.v1` | Last selected roster ID and optional six-digit hex paint per car. |
| `STORAGE_KEYS.best` / `settings` | `bnr.best.v2` / `bnr.settings.v2` | Bump the version if the shape changes incompatibly. `loadJSON` merges over the defaults, so adding fields is safe (`transmission`, 2.3, defaults to `'auto'` for older saves). |
| `ASSETS.carModel` / `carModelBytes` | `/models/blue-train-v2.glb` / 2,015,948 | Byte count drives the load-progress bar. Rename the file whenever it changes (it is cached as immutable). |

## Driving profiles (3.1)

The starter retains the live M2 defaults. The other six entries in `src/config/profiles.ts` use model-specific settings. Speeds below are gameplay targets in km/h. The engine limits boost by gearing and drag, and a short nitro charge may expire before reaching the cap.

| Car | Gears | Redline (rpm) | Throttle | Nitro cap |
|---|---:|---:|---:|---:|
| Bentley Blue Train | 6 | 6500 | 205 | 265 |
| BMW M4 Competition | 8 | 7200 | 265 | 310 |
| Audi RS7 Keyvany | 8 | 6600 | 275 | 315 |
| Porsche 930 Turbo | 4 | 6600 | 235 | 270 |
| Porsche 911 Carrera 4S | 8 | 7500 | 290 | 330 |
| Lamborghini Revuelto | 8 | 9500 | 350 | 380 |
| Mercedes-AMG GT3 | 6 | 8000 | 280 | 320 |

These are arcade calibrations. The Audi uses the base RS7 as a reference, the Carrera uses the 992 generation, and the Revuelto uses one effective torque curve without a separate battery or motor simulation. The 1930 Bentley retains its fictional six-speed drivetrain. Ratios, shift points, drag, braking and steering are tuned for gameplay.

Manufacturer references for torque and drivetrain choices include [BMW](https://www.press.bmwgroup.com/india/article/attachment/T0441579EN/615042), [Audi](https://uploads.audi-mediacenter.com/system/production/car_motorizations/1185/file_en/8e06a44da501d26d1aa26806c124c1e4b90d507f/eTD-Audi-RS7-Sportback-TFSI-441kW_240613.pdf), [Porsche 930](https://newsroom.porsche.com/en_US/products/porsche-klassik-magazine-guus-reinerink-taycan-turbo-23319.html), [Porsche 992](https://newsroom.porsche.com/en/2019/technology/porsche-911-carrera-type-992-powertrain-boxer-engine-16978.html), [Lamborghini](https://www.lamborghini.com/original/DAM/lamborghini/facelift_2019/model_detail/revuelto/2024/brochure/REVUELTO_DIGITAL_BROCHURE_EN_2024.pdf) and [Mercedes-AMG](https://www.mercedes-amg.com/en/mercedes-amg-gt3).
