# Known issues

**State:** v2.0.0 plus M1 tasks 1.1–1.2. Tests (20/20), lint, typecheck and build pass, and the last `npm run verify` run passed 28/28 checks.
The issues from the original live build are listed in [REVERSE_ENGINEERING.md](../REVERSE_ENGINEERING.md) §4, and most were fixed in v2.0 (see [CHANGELOG.md](CHANGELOG.md)).

**Severity:**
- **Critical:** blocks play or breaks a core promise.
- **High:** a major quality or performance hit.
- **Medium:** noticeable.
- **Low:** polish.

Each issue is tagged with the task that fixes it, where there is one. Remove an issue (and note it in the CHANGELOG) once it is fixed.

## Critical

None known.

## High

| # | Area | Issue | Evidence | Fix in |
|---|---|---|---|---|
| H1 | Legal | The car model's licence is not confirmed for modification and public redistribution, and the game uses a real brand name ("Bentley"). The six new cars are licensed (CREDITS.md), but four are NonCommercial, two are ShareAlike, all are real brands, and the game has no credits screen yet. | README credits, ADR-009, CREDITS.md | 3.0 / 7.3 |
| H2 | Perf / mobile | Mobile Lighthouse performance is **75** (TBT about 1,050 ms). The lazy 3D chunk is 1.09 MB raw / 290 KB gzip and is parsed on the main thread. | `docs/after/lighthouse-mobile.json` | 7.1 |
| H3 | Perf | Mobile numbers come from desktop Chromium with mobile emulation, **not a real phone**. 60 FPS on mid-range Android or iOS is unverified. | `scripts/verify.mjs` | 7.1 |

## Medium

| # | Area | Issue | Evidence | Fix in |
|---|---|---|---|---|
| M1 | Perf | Frames of **83–150 ms** in the menu right after a quality-tier switch (the canvas and composer are rebuilt and shaders recompile). The same thing could happen mid-run when Auto downgrades. | `results.json` `tier_*_long` | 7.1 |
| M2 | A11y | "Reduced motion" turns off camera shake, the FOV kick and the radial blur, but **not** the speed streaks, the HUD speed lines or the red hit flash. The README says streaks are disabled. | `CameraRig.tsx`, `Effects.tsx`, `SpeedStreaks.tsx`, `Hud.tsx` | 4.3 |
| M3 | Determinism | The simulation uses a variable `dt`, so a run can't be reproduced from a seed and inputs. This blocks ghost runs and replays. | ADR-007 | before 6.4 |
| M4 | Architecture | The spawner's fairness maths hard-codes `PLAYER.nitroSpeed` and `lateralSpeedHigh`. Per-car stats, gears, upgrades and two-way traffic would break the "always a free lane" guarantee. | `traffic.ts` `spawnRow` | 2.x / 3.1 (ADR-008) |
| M5 | Architecture | `App.tsx` decides screens with inline phase checks. There is no garage phase and no central transition table. (The store no longer imports `game`: fixed in 1.1.) | `App.tsx` | 1.3 |
| M6 | Content | There is only one player car and low-poly box traffic. | – | M3 |
| M7 | Testing | No tests cover the UI, the store, input gestures or audio. `verify.mjs` needs a manually started preview server and a local Chrome, and there is no CI. | – | 1.x / 7.2 |
| M8 | Content | The six optimised cars aren't drivable yet. `Car.tsx` loads only the meshopt Bentley (no DRACOLoader), finds wheels by bone name, and turns the model to face −Z. The new cars face +Z and use `wheel_*` nodes. A few small caliper parts may spin with the wheels, and the Audi's source wheels sit slightly asymmetrically. | `Car.tsx`, `config/cars.ts` | 3.2 |

## Low

| # | Area | Issue | Evidence | Fix in |
|---|---|---|---|---|
| L1 | SEO / social | `og:image` is a relative path (`/og.jpg`). Most scrapers need an absolute URL. | `index.html` | 7.3 |
| L2 | PWA | The manifest has only an SVG icon. Installing on Android or iOS needs 192 and 512 px PNGs plus an apple-touch-icon. | `manifest.webmanifest` | 7.3 |
| L3 | Repo size | `docs/after/lighthouse-*.json` adds about 20k lines, and the PNG screenshots are re-committed on every verify run. | git history | 7.3 |
| L4 | Build | `chunkSizeWarningLimit` is raised to 1200 KB, which hides any future growth of the 3D chunk. | `vite.config.ts` | 7.1 |
| L5 | Input | Controls can't be remapped. There is no gamepad support. | `CONTROLS` | backlog |
| L6 | UX | Without a gesture there's no audio until the first key or tap (an autoplay rule). The start screen doesn't hint at this. | `audio.ts` | 4.2 |
| L7 | Docs | The README's architecture section duplicates `docs/ARCHITECTURE.md`. It now links there instead. | – | done in Step 0 |

## Not a problem (checked)

- **Heap:** flat across 5 restarts (22.8 → 21.9 MB).
- **Listeners:** detached on unmount.
- **Per-frame allocation:** none in the engine or renderers.
- **Hidden tab:** the game auto-pauses and audio is suspended.
- **Draw calls:** 42–66 per frame, depending on the quality tier.
