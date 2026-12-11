# Changelog

Newest first. One section per milestone (or per notable task within one). Each entry says **what** changed and **why**.

## [Unreleased]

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
