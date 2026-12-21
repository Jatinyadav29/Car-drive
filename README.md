# Bentley Night Run

An endless night-highway driving game in a 1930 "Blue Train" Bentley, built with React, TypeScript and Three.js (react-three-fiber).

Weave through traffic and work zones, shave past cars for **near-miss** combos, burn **nitro**, and manage cumulative body damage.

![Driving at night](docs/after/02-driving.png)

| Nitro | Game over | Mobile |
|---|---|---|
| ![Nitro](docs/after/03-nitro.png) | ![Game over](docs/after/08-game-over.png) | ![Mobile](docs/after/10-mobile-playing.png) |

## Features

**Gameplay**
- Four selectable difficulty presets (Easy, Normal, Hard and Insane), each with a smooth ~7 km ramp. Hard and Insane add oncoming traffic, with faster closing gaps on Insane.
- Three game modes: Endless, a two-minute Time Attack, and Two-Way traffic at every difficulty.
- Optional Rain weather adds falling streaks, glossy wet-road reflections, and lower steering grip.
- Collect road coins and spend them on Engine, Nitro and Handling upgrades that feed the player's `CarCapabilities` profile.
- Crash endings offer a top-down replay of the final five seconds, rebuilt from that run's seed and input log.
- Endless three-lane highway: traffic gets denser and faster, trucks appear, then work zones (cones and barriers), then cars that signal and change lane.
- A traffic generator that never builds a wall: each new row is checked against where moving traffic *will be* when you reach it. This is covered by a 16-seed simulation test.
- **Near miss** (tight pass) and **close pass** (fast overtake in the next lane) build a combo. Named Warmup, Flow, Surge and Afterburn tiers add feedback as the multiplier rises by ×0.25 per pass, up to ×5. The combo ends after 4 s without a pass.
- Nitro tank refilled by near misses; impact damage scales with closing speed, triggers knockback and brief invulnerability, and appears as scratches on the car.
- Separate persistent high scores (score, distance, top speed, best combo) for each difficulty in `localStorage`; the previous score migrates to Normal.
- The engine advances at a fixed 60 Hz and keeps a compact per-tick input log for replay and ghost features.
- Your best run in each difficulty and mode is replayed as a translucent car; the seed and compact input stream are stored locally.
- Pause and resume. The game also pauses automatically when the tab is hidden.

**Feel**
- True night scene: headlight spotlights, streetlight light pools, moonlit sky with stars and a lit city skyline.
- Speed sensation: speed-driven FOV, a radial speed-blur pass, light streaks and a stronger kick on nitro. Camera shake and roll respond to steering. "Reduced motion" turns these off.
- Chase and hood cameras.
- Synthesized audio (Web Audio, no files): engine pitch follows speed, plus wind, an ambient pad, near-miss whooshes, impacts and UI blips. Mute toggle.
- Start, pause and game-over screens; HUD with speedometer arc, combo tiers, damage meter, nitro gauge and impact callouts.

**Controls**

| Action | Keyboard | Touch |
|---|---|---|
| Change lane | ← → / A D / Q E | Swipe, or tap left/right half |
| Throttle | ↑ / W | (always cruising) |
| Brake | ↓ / S | Hold **Brake** |
| Nitro | Space / Shift | Hold **Nitro** |
| Pause | Esc / P | ⏸ button |
| Mute | M | 🔊 button |
| Camera | C | Settings |
| Start / restart | Enter / R | Drive button |

**Performance**
- About 60 draw calls per frame (the original used about 540). Road, scenery and traffic are instanced; traffic and lights are pooled with no per-frame allocation.
- Car model compressed from **28.9 MB to 2.0 MB** (meshopt geometry, WebP textures at 1024 px, wheel rig intact).
- The 3D engine is a lazy chunk, loaded only after the start screen has painted. Shaders are compiled during "Warming up", so the first nitro doesn't hitch.
- Low/Medium/High quality tiers chosen automatically from the device, with automatic downgrade if frame time stays above budget.
- Everything is disposed on unmount; heap stays flat across restarts.

## Before / after

Measured on the same machine with the same scripts: Lighthouse 12, plus a headless Chromium Playwright run (`npm run verify`). The original is https://bentley-endless-drive.vercel.app/ (see [REVERSE_ENGINEERING.md](REVERSE_ENGINEERING.md)).

| | Before | After |
|---|---|---|
| Lighthouse performance (mobile / desktop) | 39 / 88 | **75 / 97** |
| Lighthouse SEO | 100 | 100 |
| Mobile time to interactive | 17.1 s | **4.7 s** |
| Mobile total blocking time | 12,520 ms | **~1,050 ms** |
| Mobile speed index | 12.8 s | **2.2 s** |
| Page weight | 25.3 MB | **2.45 MB** |
| Car model | 28.9 MB (24 PNGs) | **2.0 MB** (meshopt + WebP) |
| JS (gzip) | 348 KB, one chunk | **83 KB** entry + 290 KB lazy 3D chunk |
| Load to playable (desktop, local) | 7.3 s | **1.6 s** |
| Draw calls per frame | 536–604 | **42–66** (by tier) |
| FPS cruising / on nitro | 59.3 / 46.8 (333 ms hitch) | **60 / 60** (no frame over 17 ms) |
| JS heap | 80–90 MB | **~22 MB** |
| Touch play | ✗ | ✓ swipe, tap, hold buttons |
| High score / pause / start screen | ✗ / ✗ / ✗ | ✓ / ✓ / ✓ |
| Near-miss combo, difficulty ramp | ✗ | ✓ |
| Game-over top speed | always "0 km/h" (bug) | real value |
| Model author credited | ✗ | ✓ |

The automated check in [`scripts/verify.mjs`](scripts/verify.mjs) drives the production build through 28 checks: keyboard and touch controls, nitro, near misses, pause and auto-pause, mute, resize, game over, restart, high-score persistence, layout overlap on phones (portrait and landscape), per-tier FPS and draw calls, heap growth and console errors. Screenshots land in `docs/after/`.

## Stack

- **Vite 8** + **React 19** + **TypeScript** (strict, `erasableSyntaxOnly`)
- **three.js r187** through **@react-three/fiber 9**
- **postprocessing** for bloom, vignette, ACES tone mapping and a custom speed-blur effect
- **zustand** for UI state
- **Vitest** for engine tests, **oxlint** for linting, **playwright-core** for end-to-end verification
- **@gltf-transform/cli** for model compression

## Architecture

The game engine is plain TypeScript with no React or three.js. It owns all game state and advances it in fixed steps. The scene and UI only read from it, and input only writes intents to it.

```mermaid
flowchart LR
  subgraph Engine["src/engine (framework-free)"]
    Input[input.ts<br/>keys · swipe · tap · hold] --> Game
    Game[game.ts<br/>player · scoring · combo · damage]
    Traffic[traffic.ts<br/>pooled spawner, no-wall guarantee] --> Game
    Difficulty[difficulty.ts<br/>distance → params] --> Traffic
    Game -- events --> Audio[audio.ts<br/>Web Audio synth]
    Game --> Storage[storage.ts]
  end
  Config[config.ts<br/>every tunable] -.-> Engine
  Config -.-> Scene
  Game -- events --> Store[state/store.ts<br/>zustand: phase · settings · best]
  subgraph Scene["src/scene (react-three-fiber, lazy chunk)"]
    Loop[GameLoop<br/>fixed 60 Hz ticks + input log] --> Game
    Game -. read each frame .-> Car & TrafficView[Traffic] & Road & Lights[Streetlights] & Camera[CameraRig] & FX[Effects]
  end
  subgraph UI["src/ui (React DOM)"]
    HUD[Hud<br/>rAF DOM writes] 
    Screens[Start · Pause · Game over]
    Touch[TouchControls]
  end
  Store --> UI
  Game -. read each frame .-> HUD
  Touch --> Input
```

```
src/
  config.ts        all tunables: speeds, difficulty, scoring, camera, lighting, quality tiers, audio
  engine/          game logic, traffic spawner, input, audio, storage (+ tests)
  state/store.ts   UI state, settings, high score
  scene/           3D: car, traffic, road, lights, sky, camera, post-processing
  ui/              HUD, screens, settings, touch controls
scripts/verify.mjs end-to-end feature + performance check
docs/before, docs/after   screenshots and measurements
```

## Running it

```bash
npm install
npm run dev          # http://localhost:5173  (add ?debug to expose window.__game)
npm test             # engine tests
npm run lint
npm run build        # typecheck + production build to dist/
npm run preview      # serve dist/ on :4173

# end-to-end verification (needs a Chromium-based browser)
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run verify
```

### Deploying

The project is ready for Vercel: `vercel.json` sets the Vite build and gives hashed `/assets/*` and the versioned `/models/*` file a one-year immutable cache. Import the repo in Vercel, or run `npx vercel --prod`.

To re-compress the model from a new source GLB:

```bash
npx gltf-transform optimize source.glb public/models/blue-train-v3.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --join false --flatten false --instance false --simplify false --palette false
```

Then bump `ASSETS.carModel` and `ASSETS.carModelBytes` in `src/config.ts`.

## Credits

- Car model: ["Vehicle 'Blue Train' Bentley"](https://sketchfab.com/antonsereda) by **Anton Sereda** on Sketchfab, compressed for the web. Confirm the model's license allows modification and redistribution before deploying publicly.
- Fonts: Rajdhani and Outfit (SIL Open Font License) via Fontsource.
