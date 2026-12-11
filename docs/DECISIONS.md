# Decisions

These are short ADR-style records. **Status** is Accepted, Superseded or Proposed. Add new ones at the bottom, and never rewrite an accepted record: supersede it instead.

---

## ADR-001: The engine is plain TypeScript, separate from React and three.js
**Status:** Accepted (v2.0)
**Context:** The original build kept game state in a mutable module object, mixed with render code, with no tests.
**Decision:** `src/engine/` has no React or three.js imports. Scene and UI read the engine's state each frame, and input writes intents to it.
**Consequences:**
- (+) The simulation can be unit-tested in Node (Vitest) and driven headless with `?debug`.
- (+) The renderer can be swapped or extended (garage scene, replays).
- (−) Module singletons (`game`, `input`, `audio`) are global. Tests construct their own `Game`.

## ADR-002: Arcade target-speed physics instead of a physics engine
**Status:** Accepted (v2.0). **Will be partly superseded by M2** (engine and gearbox).
**Context:** This is a lane-based endless runner, and collision is box versus box on a straight road.
**Decision:** Speed approaches a target chosen by input (cruise, throttle, nitro or brake). Lateral motion is damped, and collision is AABB. No Rapier or cannon.
**Consequences:**
- (+) Deterministic, cheap and tunable from config.
- (+) The spawner can reason about worst-case speeds (`nitroSpeed`, `lateralSpeedHigh`) to guarantee a free lane.
- (−) No real drivetrain feel. M2 adds an engine/gearbox model *on top of* this for longitudinal speed. The spawner's safety maths must then use the car's real top speed and lateral speed (see ADR-008).

**Update (task 2.2):** done as planned. Input still picks the target speed, but the acceleration towards it is engine torque through the gearbox (`engine/gearbox.ts`), and `topSpeed` is capped by the gearing at the limiter. Deceleration (brake, coast) stays target-based until drag and rolling resistance (2.4).

**Update (task 2.4):** air drag, rolling resistance and engine braking now act on the car (`engine/resistance.ts`), and nitro is crank torque through the gear. The target-speed model still decides intent: below the target the car climbs with the net force, at the target it holds (a hold-throttle feed-forward keeps the rpm and throttle honest for audio), and above it an arcade `liftOffDecel` or `brakeDecel` is added to the road load, because real coasting (1–2 m/s²) is too slow for the game. `topSpeed` is also capped where nitro's drive force falls to drag.

## ADR-003: zustand for UI state only; per-frame values bypass React
**Status:** Accepted
**Decision:** The zustand store holds phase, settings, best record and load state. Values that change every frame (speed, score, nitro) are read from `game` and written to the DOM through refs in a `requestAnimationFrame` loop (`Hud.tsx`).
**Consequences:** No React re-renders during play. The store and the engine must be kept in step for `phase` (store actions call `game.*` first).

## ADR-004: Compressed GLB (meshopt + WebP 1024) for the car
**Status:** Accepted
**Context:** The source model was 28.9 MB (24 uncompressed PNGs) and took 7 s+ to become playable.
**Decision:** Compress it with `gltf-transform optimize --compress meshopt --texture-compress webp --texture-size 1024`, and keep the node hierarchy (no join, flatten or instance) so the wheel bones survive.
**Consequences:** The model is 2.0 MB. Meshopt needs `MeshoptDecoder` (bundled from three). KTX2 would cut GPU memory further but needs a transcoder (wasm, about 200 KB). That is revisited in 7.1.

## ADR-005: Procedural world and synthesized audio
**Status:** Accepted
**Decision:**
- Road, traffic, lamps, trees, sky and textures are generated in code (canvas textures, instanced primitives).
- All audio is synthesized with Web Audio.
**Consequences:**
- (+) Tiny download, and no extra licensing.
- (−) The traffic vehicles look low-poly. More cars in M3 need real models, which brings licensing (ADR-009).

## ADR-006: Lazy 3D chunk after first paint
**Status:** Accepted
**Decision:** `GameCanvas` (three, R3F, postprocessing) is loaded with `React.lazy`, after the start screen's fonts load and the browser is idle.
**Consequences:** Mobile Lighthouse went from 39 to 75, and time to interactive from 17.1 s to 4.7 s. The Drive button shows "Warming up n%" until the model loads and the shaders compile.

## ADR-007: Variable timestep, clamped (to revisit for ghosts and replays)
**Status:** Accepted for now. Revisit in M6.
**Context:** `game.step(dt)` uses the frame `dt`, clamped to 50 ms. The RNG is seeded, but the results still depend on the frame times.
**Decision:** Keep it until 6.4 (ghost run) or 6.7 (crash replay).
**Consequences:**
- Ghosts and replays can't be re-simulated from inputs alone.
- Option A: a fixed 60 Hz step with an accumulator and interpolated rendering, which gives true determinism and input-log replays.
- Option B: record player and obstacle transforms (a snapshot ring buffer), which is simpler but bigger.
- **Recommendation:** A, done before 6.4, as its own task.

## ADR-008: Spawner fairness must track the player's real capabilities
**Status:** Accepted (task 2.0). The two-way term is still open (5.2).
**Context:**
- `traffic.ts` sizes row gaps from `PLAYER.nitroSpeed` and `PLAYER.lateralSpeedHigh`.
- With gears, per-car stats (3 cars), upgrades (6.6) and two-way traffic (5.2), these stop being constants.
**Decision (proposed):**
- Pass a `CarCapabilities { topSpeed, lateralSpeed }` into `Traffic` at run start.
- Two-way traffic gets its own closing-speed term.
- Extend the 16-seed "never blocks every lane" test to every car × difficulty.
**Update (task 2.0):** done, with three refinements.
- `CarCapabilities` is `{ topSpeed, lateralSpeedLow, lateralSpeedHigh, minSpeedOverFlow }`. Lateral speed varies with forward speed, so the gap uses `lateralSpeedAt(caps, topSpeed)`. The work-zone look-ahead needs the brake floor, so that is a capability too.
- The player physics reads the same object (`Game.start(caps)`), so the car can't be faster than the spawner assumes. `PLAYER` stays the source for the default car until 3.1.
- There are no per-car stats or difficulty presets yet, so the tests use 4 capability profiles across the whole difficulty ramp. Rerun them with the real cars (3.1) and presets (5.1).

## ADR-009: Car assets and licensing (Proposed)
**Status:** Proposed (blocks 3.1–3.2)
**Context:**
- There is only one car model (Sketchfab, Anton Sereda). Its licence has not been confirmed for modification and redistribution.
- M3 needs 3 cars.
- The game also uses the "Bentley" name, a real brand.
**Options:**
- (a) Source 2 more CC-BY/CC0 models, ideally unbranded classic cars.
- (b) Build stylized procedural cars.
- (c) Re-skin the one model.
- Separately, consider an unbranded title before a public release.
**Decision:** Pending your choice.
**Update (task 3.0):** six free Sketchfab cars were added and optimised (`docs/CREDITS.md`). Their licences: four are NonCommercial, as CC BY-NC (BMW M4, Audi RS7, Lamborghini Revuelto) or CC BY-NC-SA (Mercedes-AMG GT3). One is CC BY-SA (Porsche 911 Carrera 4S) and one CC BY (Porsche 930 Turbo). All are real brands, and the GT3 carries Red Bull and sponsor livery. They're fine for a non-commercial project with attribution. A commercial release would need the NC cars replaced, and generic names or liveries should be considered either way.

## ADR-010: Config split by domain (task 1.2)
**Status:** Accepted (task 1.2)
**Decision:**
- Move `src/config.ts` to `src/config/{cars,physics,difficulty,scoring,traffic,camera,render,audio,input,index}.ts`, with `index.ts` re-exporting everything so imports keep working.
- `engine/difficulty.ts` stays as the *logic*, and `config/difficulty.ts` holds the *presets*.
**Update (task 1.2):** done. Three extra files hold values that no listed domain owns: `road.ts` (`ROAD`, `LANE_CENTERS`, `ROAD_HALF_WIDTH`, shared by the engine, scene and render config), `storage.ts` (`STORAGE_KEYS`) and `units.ts` (`kmh`). Config files import only each other, which `architecture.test.ts` checks.

## ADR-011: Garage and screen routing (task 1.3)
**Status:** Accepted (task 1.3)
**Decision:**
- Extend `Phase` to `'menu' | 'garage' | 'playing' | 'paused' | 'over'`.
- Add a `ScreenRouter` component that maps phase to screen, instead of the inline conditionals in `App.tsx`.
- Make transitions explicit: a table of allowed `from → to` pairs, enforced in one `transition()` function and unit-tested.
**Update (task 1.3):** done, with two refinements.
- The engine keeps its own `SimPhase` (without `garage`), and `Phase` lives in `state/phase.ts`. The engine has nothing to simulate in a garage, so it stays in its menu attract mode and the scene keeps rendering behind the garage screen.
- The routes are a table (`ui/routes.ts`), not a switch, so phase → screen is data that TypeScript checks for completeness.
