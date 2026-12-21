# AFTERSHIFT

An endless night-highway driving game with seven cars, starting in a 1930 "Blue Train" Bentley, built with React, TypeScript and Three.js (react-three-fiber).

Weave through traffic and work zones, shave past cars for **near-miss** combos, burn **nitro**, and keep the bodywork in one piece across three hits.

![Driving at night](docs/after/02-driving.png)

| Start screen | Nitro | Near miss |
|---|---|---|
| ![Start screen](docs/after/01-start-screen.png) | ![Nitro](docs/after/03-nitro.png) | ![Near miss](docs/after/04-near-miss.png) |
| **Hood camera** | **Game over** | **Mobile** |
| ![Hood camera](docs/after/06-hood-camera.png) | ![Game over](docs/after/08-game-over.png) | ![Mobile](docs/after/10-mobile-playing.png) |

## Features

**Gameplay**
- Choose a car from the start-screen dropdown. Open **Garage** to browse with the arrow keys or buttons and drag to rotate the car. Compare driving stats and choose a swatch or a custom paint colour. Your last car and each car’s finish are saved in this browser. Drive becomes available after loading and shader warmup.
- Endless three-lane highway with a smooth difficulty ramp over ~7 km: traffic gets denser and faster, trucks appear, then work zones (cones and barriers), then cars that signal and change lane.
- A traffic generator that never builds a wall: each new row is checked against where moving traffic *will be* when you reach it. This is covered by a 16-seed simulation test.
- **Near miss** (tight pass) and **close pass** (fast overtake in the next lane) build a combo. Each one raises the multiplier by ×0.25, up to ×5, and the combo ends after 4 s without a pass.
- Nitro tank refilled by near misses; three lives with knockback and brief invulnerability.
- Persistent high score (score, distance, top speed, best combo) in `localStorage`.
- Pause and resume. The game also pauses automatically when the tab is hidden.

**Feel**
- True night scene: headlight spotlights, streetlight light pools, moonlit sky with stars and a lit city skyline.
- Speed sensation: speed-driven FOV, a radial speed-blur pass, light streaks and a stronger kick on nitro. Camera shake and roll respond to steering. "Reduced motion" turns off shake, the FOV kick and the blur (streaks and the hit flash aren't covered yet: see [KNOWN_ISSUES](docs/KNOWN_ISSUES.md)).
- Chase and hood cameras.
- Synthesized audio (Web Audio, no files): engine pitch follows speed, plus wind, an ambient pad, near-miss whooshes, impacts and UI blips. Mute toggle.
- Start, pause and game-over screens; HUD with speedometer arc, combo bar, lives, nitro gauge and near-miss popups.

**Controls**

| Action | Keyboard | Touch |
|---|---|---|
| Change lane | ← → / A D / Q E | Swipe, or tap left/right half |
| Throttle | ↑ / W | (always cruising) |
| Brake | ↓ / S | Hold **Brake** |
| Nitro | Space / Shift | Hold **Nitro** |
| Shift down / up (manual gearbox) | Z / X | **−** / **+** buttons |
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

The automated check in [`scripts/verify.mjs`](scripts/verify.mjs) drives the production build through gameplay and rendering checks covering credits, keyboard and touch controls, the manual gearbox, the garage and menu flow, the dev tools panel, nitro, near misses, pause and auto-pause, mute, resize, game over, restart, high-score persistence, layout overlap on phones (portrait and landscape), per-tier FPS and draw calls, heap growth and console errors. Screenshots land in `docs/after/`.

## Stack

- **Vite 8** + **React 19** + **TypeScript** (strict, `erasableSyntaxOnly`)
- **three.js r187** through **@react-three/fiber 9**
- **postprocessing** for bloom, vignette, ACES tone mapping and a custom speed-blur effect
- **zustand** for UI state
- **Vitest** for engine tests, **oxlint** for linting, **playwright-core** for end-to-end verification
- **@gltf-transform/cli** for model compression

## Documentation

| Doc | What's in it |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Folder structure, game loop, state machine, car controller, spawning, collision, HUD, audio, module diagram |
| [Stack](docs/STACK.md) | Libraries and versions, scripts, build output, Vercel deploy, env |
| [Gameplay](docs/GAMEPLAY.md) | Controls, modes, difficulty ramp, scoring, combo, lives |
| [Config](docs/CONFIG.md) | Every tunable, what it does and its safe range |
| [Decisions](docs/DECISIONS.md) | ADRs: engine split, physics model, state, assets, timestep |
| [Known issues](docs/KNOWN_ISSUES.md) | Open bugs and performance problems, by severity |
| [TODO](docs/TODO.md) | Roadmap M1–M7 as checkboxes |
| [Changelog](docs/CHANGELOG.md) | What changed in each milestone and why |
| [Reverse-engineering report](REVERSE_ENGINEERING.md) | Analysis of the original live build (the "before") |

## Architecture

The engine (`src/engine/`) is plain TypeScript with no React or three.js. It owns all game state and advances it once per frame. The scene (react-three-fiber, a lazy chunk) and the HUD read from it, and input writes intents to it. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the folder map, the state machine and the module diagram.

## Running it

```bash
npm install
npm run dev          # http://localhost:5173 with the dev tools panel + FPS meter (?gui=0 hides them;
                     # ?gui shows them on a build; ?debug exposes window.__game and window.__store)
npm test             # engine tests
npm run lint
npm run build        # typecheck + production build to dist/
npm run preview      # serve dist/ on :4173

# end-to-end verification (needs a Chromium-based browser)
npm run verify       # builds, serves dist/ itself, finds Chrome/Chromium/Brave/Edge
                     # (or set CHROME_PATH); exits 1 on any failed check
```

### When macOS blocks browser startup

If Chromium reports a MachPortRendezvous permission denial in a restricted shell, open a regular Terminal in this project and run `npm run verify:browser`. Leave it running while you run `npm run verify` from the project in the other shell. Both shells must share the same project files and localhost network.

The helper starts a separate headless browser on 127.0.0.1 with a temporary profile. Keep the endpoint in `node_modules/.bentle-playwright` private. Stop the helper with Ctrl+C. If it crashed, remove that file after confirming the helper has stopped. Without the file, verification launches its own browser as usual.

### Deploying

The project is ready for Vercel: `vercel.json` sets the Vite build and gives hashed `/assets/*` and the versioned `/models/*` file a one-year immutable cache. Import the repo in Vercel, or run `npx vercel --prod`.

To re-compress the model from a new source GLB:

```bash
npx gltf-transform optimize source.glb public/models/blue-train-v3.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --join false --flatten false --instance false --simplify false --palette false
```

Then bump `ASSETS.carModel` and `ASSETS.carModelBytes` in `src/config/render.ts`.

## Credits

- Car model: ["Vehicle 'Blue Train' Bentley"](https://sketchfab.com/antonsereda) by **Anton Sereda** on Sketchfab, compressed for the web. Confirm the model's license allows modification and redistribution before deploying publicly.
- Fonts: Rajdhani and Outfit (SIL Open Font License) via Fontsource.
