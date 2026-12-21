# Stack

Versions are the ones **installed** from `package-lock.json` (the ranges in `package.json` are in brackets). Node v22.24.0 was used locally.

## Runtime dependencies

| Package | Version | Why it's here |
|---|---|---|
| `react` / `react-dom` | 19.3.1 (`^19.3.1`) | UI shell, screens and HUD structure. `StrictMode` is on. |
| `three` | 0.187.0 (`^0.187.0`) | WebGL renderer, materials, instancing, GLTFLoader, the meshopt decoder and RoomEnvironment. |
| `@react-three/fiber` | 9.8.2 (`^9.8.2`) | A declarative scene graph and a `useFrame` loop on top of three.js. |
| `postprocessing` | 6.39.6 (`^6.39.6`) | Bloom, vignette and a custom radial speed-blur effect in one merged pass. |
| `zustand` | 5.1.0 (`^5.1.0`) | Small UI store (phase, settings, best record). It can be read outside React with `getState()`. |
| `@fontsource/rajdhani` | 5.3.1 | Display font (600 and 700), self-hosted so there is no render-blocking Google Fonts request. |
| `@fontsource/outfit` | 5.3.1 | Body font (400 and 500). |

There is no physics library, no drei and no icon library. All three were dropped to keep the bundle small (see [DECISIONS.md](DECISIONS.md)).

## Dev dependencies

| Package | Version | Why it's here |
|---|---|---|
| `lil-gui` | 0.21.0 (`^0.21.0`) | Dev tools config panel (`src/debug/`, task 1.4). Bundled only into the lazy `debug-*.js` chunk, which loads only in `npm run dev` or with `?gui`. |
| `vite` | 8.4.2 (`^8.4.0`) | Dev server and production bundler. Splits the lazy `GameCanvas` chunk. |
| `@vitejs/plugin-react` | 6.3.1 (`^6.3.0`) | React Fast Refresh and the JSX transform. |
| `typescript` | 7.0.2 (`~7.0.2`) | Type checking (`tsc -b`). `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUnusedLocals` and `noUnusedParameters` are on. |
| `vitest` | 5.1.2 (`^5.1.2`) | Unit tests: the engine (`engine/game.test.ts`), the engine ↔ store wiring (`app/wiring.test.ts`) and module boundaries (`architecture.test.ts`). |
| `oxlint` | 1.97.0 (`^1.94.0`) | Fast linter with the react, typescript and oxc plugins (`.oxlintrc.json`). |
| `playwright-core` | 1.66.0 (`^1.66.0`) | Drives a local Chromium-based browser in `scripts/verify.mjs`. No browsers are bundled. |
| `@gltf-transform/cli` | 4.5.1 (`^4.5.1`) | One-off GLB compression (meshopt plus WebP). |
| `@gltf-transform/core`, `extensions`, `functions` | 4.5.1 (`^4.5.1`) | `scripts/optimize-cars.mjs`: reading, rewriting and compressing the car GLBs. |
| `meshoptimizer` | 1.2.0 (`^1.2.0`) | Normal-aware mesh simplification (`simplifyWithAttributes`) in the car pipeline. |
| `draco3dgltf` | 1.5.9 (`^1.5.9`) | Draco encoder for the car pipeline. |
| `sharp` | 0.35.6 (`^0.35.6`) | WebP texture encoding in the car pipeline. |
| `@types/react`, `@types/react-dom`, `@types/three`, `@types/node` | 19.3.x / 0.187 / 26.x | Typings. |

Add new libraries here with their version and the reason, in the same commit that adds them.

## Scripts

| Script | Command | Notes |
|---|---|---|
| `dev` | `vite` | http://localhost:5173. Opens with the dev tools (config panel + FPS meter); `?gui=0` hides them. Add `?debug` to expose `window.__game` and `window.__store`. |
| `build` | `tsc -b && vite build` | Typecheck, then build to `dist/`. |
| `preview` | `vite preview` | Serves `dist/` on :4173. |
| `test` | `vitest run` | 27 tests (12 engine, 5 wiring, 5 phase transitions and store actions, 5 module boundaries). |
| `lint` | `oxlint src` | |
| `typecheck` | `tsc -b` | |
| `verify:browser` | `npm run verify:browser` | Optional dedicated Chromium for restricted shells. Start in a regular terminal and leave running during verification. See README for cleanup. |
| `verify` | `npm run build && node scripts/verify.mjs [outDir] [baseUrl]` | Builds, serves `dist/` with `vite preview` on a free port (from 4173), runs 64 end-to-end checks plus perf sampling, and writes screenshots and `results.json` to `outDir` (default `docs/after/`). With a `baseUrl` it tests that server instead. With no helper running, the browser is `CHROME_PATH`, or the first one found of Chrome, Chromium, Brave, Edge (macOS, Linux, Windows paths) or Playwright's own Chromium. Exits 1 if any check fails. `results.json` also has `diagnostics`: phase, visibility and blur events per run. |

## Build output (current)

| Chunk | Raw | Gzip |
|---|---|---|
| `index-*.js` (React, UI, engine, store) | 264 KB | 84 KB |
| `GameCanvas-*.js` (three, R3F, postprocessing, scene) | 1,091 KB | 290 KB |
| `debug-*.js` (lil-gui + `src/debug`, loaded only with `?gui`) | 34 KB | 9.6 KB |
| CSS | 12.8 KB | 3.7 KB |
| Fonts (woff2 and woff, 4 faces) | ~110 KB | – |
| `models/blue-train-v2.glb` | 2.0 MB | – |

`vite.config.ts` raises `chunkSizeWarningLimit` to 1200 KB so the lazy 3D chunk doesn't warn.

## TypeScript config

- `tsconfig.json` holds the references to `tsconfig.app.json` (`src/`, ES2023 + DOM, bundler resolution, `noEmit`) and `tsconfig.node.json` (`vite.config.ts`).
- TS 7 enables `strict` by default.

## CI (GitHub Actions)

`.github/workflows/ci.yml` runs on every push and pull request: `npm ci`, then lint, unit tests, and typecheck plus build (`npm run build`), on Ubuntu with Node 22. A newer push to the same ref cancels the older run.

`npm run verify` is **not** in CI yet. GitHub's runners have no GPU, so WebGL falls back to SwiftShader, and the FPS and long-frame checks would fail for reasons that have nothing to do with the code. Run it locally before merging.

## Deploy (Vercel)

`vercel.json`:
- `framework: vite`, `buildCommand: npm run build`, `outputDirectory: dist`.
- `Cache-Control: public, max-age=31536000, immutable` on `/assets/*` (hashed) and `/models/*`. The model file name is versioned (`blue-train-v2.glb`), so **any model change must use a new file name** and update `ASSETS.carModel` in config.

To deploy, import the repo in Vercel, or run `npx vercel --prod`. The previous live build (before this rewrite) is at https://bentley-endless-drive.vercel.app/.

## Environment variables

**None.** The game is fully client-side: no backend, API keys, analytics or env vars. Runtime flags are query parameters:

| Flag | Effect |
|---|---|
| `?debug` | Exposes `window.__game` (the engine) and `window.__store` (the zustand store), used by `verify.mjs`. |
| `?gui` | Loads the dev tools in a production build: the lil-gui config panel and the FPS meter. They're on by default in `npm run dev`, and `?gui=0` turns them off. |

If env vars are added later (for example `VITE_*` for a leaderboard), list them here and in `.env.example`.

## Assets

- **Car model:** "Vehicle 'Blue Train' Bentley" by Anton Sereda (Sketchfab). It was compressed from 28.9 MB to 2.0 MB with:
  ```bash
  npx gltf-transform optimize source.glb public/models/blue-train-v3.glb \
    --compress meshopt --texture-compress webp --texture-size 1024 \
    --join false --flatten false --instance false --simplify false --palette false
  ```
  After compressing, bump `ASSETS.carModel` and `ASSETS.carModelBytes` (`src/config/render.ts`). The flags keep the wheel bones intact, because `Car.tsx` finds them by name.
- **Selectable cars:** six Sketchfab models (credits and licences in `CREDITS.md`). Put the raw GLB in `public/models/cars/source/` (gitignored), add its real length to `CARS` in `scripts/optimize-cars.mjs`, run `npm run cars:optimize [name]`, check it in `/garage-preview.html` (`npm run dev`), then copy the numbers from `optimized/manifest.json` into `src/config/cars.ts`. If the car faces backwards in the preview, flip its `frontSign`.
- Everything else (road, traffic, lamps, trees, sky, textures, audio) is generated in code.
