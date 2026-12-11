# Bentley Night Run: Reverse-Engineering Report

**Target:** https://bentley-endless-drive.vercel.app/ (live build, captured 2026-12-11)
**Method:** I captured network traffic and ran static bundle analysis with REA. I pretty-printed and read the full shipped bundle (the game code is lines ~63,650–65,410 of 65,411). I drove the game with Playwright using local Brave (Chromium 158, Apple M2, ANGLE/Metal) and ran Lighthouse 12 in both mobile and desktop modes. The game is fully client-side: there is no backend, API, analytics or storage.
**Evidence key:** **[O]** observed at runtime · **[S]** read in shipped code · **[I]** inferred, not verified

Screenshots of the current state are in `docs/before/` (01–09), and the raw metrics are in `docs/before/results.json`.

---

## 1. Tech stack

| Layer | What ships | Evidence |
|---|---|---|
| Framework | React **19.3.1** (`createRoot`, `StrictMode`) | [S] version strings |
| Rendering | **Three.js r181** (WebGL2) through **@react-three/fiber** (`<Canvas>`, `useFrame`) | [S] `REVISION "181"`, R3F reconciler |
| Helpers | **drei**: `useGLTF` (with Draco and Meshopt decoders wired in but unused), `useProgress` for the loader | [S] |
| Icons | **lucide-react** (gauge, zap, shield, camera, volume, rotate) | [S] |
| Build | **Vite**: a single hashed ES module `assets/index-z4nHWuz9.js` and one CSS file, no code splitting, no source maps | [O] |
| Hosting | **Vercel** static hosting, served from the Mumbai edge (`bom1`), with HSTS | [O] headers |
| Fonts | Google Fonts (Outfit and Rajdhani), render-blocking `<link>` | [O] |
| Audio | Raw **Web Audio API**: synthesized engine, no audio files | [S] |
| Physics | None: hand-written kinematics and AABB collision | [S] |

**Asset loading:** [O] There are 8 requests in total. These are the HTML (0.8 KB), the JS (1.23 MB, about 348 KB gzipped), the CSS (6 KB), 3 font files, and **one model: `/models/vehicle_blue_train_bentley.glb` at 28.9 MB**.

- The model is the Sketchfab export "Vehicle 'Blue Train' Bentley" by Anton Sereda, under the *Sketchfab Standard* license.
- It has 74k triangles, 12 meshes, 8 materials and a skinned wheel rig.
- **23.4 MB of the file is 24 uncompressed PNG textures** (nine at 2048², nine at 1024², six at 512²). Geometry is 5.5 MB.
- It uses no Draco, Meshopt, KTX2 or WebP. PNGs don't recompress, so the transfer is still about 25 MB.

Every other visual is procedural: the road, trees, lamps, traffic, cones and barriers are primitive geometry. Canvas-generated textures provide the asphalt noise and the lamp glow sprite.

## 2. Architecture

```
main ─ <App>
        ├─ <Canvas shadows dpr=[1,1.5] ACES tonemap, PCFSoft shadows>
        │    ├─ color bg #0c1018, fog #2a1c18 (32→128 m)
        │    └─ <World>  useFrame(dt≤0.05) → tick(): physics → car → road → traffic → audio → camera
        │         ├─ <EnvRoom/>   PMREM RoomEnvironment as scene.environment
        │         ├─ <Sky/>       shader sphere, dusk gradient
        │         ├─ lights: hemisphere, ambient, directional "sun" (2048² shadow), blue rim
        │         ├─ <Road/>      8 × 40 m recycled segments
        │         ├─ <Traffic/>   14 recycled obstacle rows
        │         └─ <Car/>       GLB + 2 headlight spotlights + brake point light + exhaust glows
        ├─ <Loader/>  useProgress overlay ("28 MB model")
        └─ <Hud/>     React DOM overlay, re-rendered ~15×/s
```

**State.** [S] A single mutable module-level object `S` (minified `pe`) holds speed, x, steer, distance, nitro, hits, invuln, flash, shake, muted, view, over, time and the car's dimensions. A second object `keys` (`qi`) holds the held inputs. React does not own the game state. The HUD subscribes through a hand-rolled pub/sub (`wc()`), and the simulation pushes a HUD refresh every 66 ms. Reset subscribers re-seed the traffic.

**Game loop.** [S] R3F's `useFrame`, with `dt` clamped to 50 ms. The order is: simulate, then car pose and wheels, then road scroll, then traffic and collision, then the audio params, then the camera. The world moves toward the camera. The car stays at z = 0 and only moves in x.

**States.** [S] There are only two: **playing** and **over** (`S.over`). There is **no start/menu screen**: the run starts the moment the model loads, and the car sits idle until you press W. There is no pause.

**Entities**
- **Car:** [S] The GLB is auto-oriented from the wheel positions, normalized to 2.1 m wide, and centered. Materials are cloned and tuned (glow is emissive, glass is transparent). The front wheel bones steer, all wheels spin, and the body pitches and rolls with accel and steer.
- **Road:** [S] 8 segments × 40 m (320 m in all), each with about 50 separate meshes: ground, asphalt box, sheen plane, 10 dashes, edge lines, curbs, rails, posts, 2 lamps (pole, arm, emissive head, additive sprite) and 6 trees (3 meshes each). Seeded PRNG (mulberry32-style) scenery, and segments wrap when they pass the camera. **The streetlights emit no light.** They are emissive boxes plus a glow sprite.
- **Traffic and obstacles:** [S] 14 rows spaced 26–44 m apart. Each row blocks 1–2 of the 3 lanes (x = −5.33, 0, 5.33), and one lane is always left open. The row is "car" (52%) or "cone"/"barrier" (48%). Cars move forward at 11–21 m/s in 6 random colors. It is pooled: every row has 2 slots, and each slot mounts all three types and toggles their visibility.

**Input.** [S] The keyboard only: WASD and the arrow keys, Space for nitro, C to toggle the camera, M to mute, Enter or R to restart. Window `blur` clears the held keys. **There are no touch or pointer controls.** `pointerdown` only unlocks audio.

**Physics.** [S] Throttle and drag, with a 180 km/h top speed (240 on nitro). The brake is 28 m/s², and reverse is allowed down to −32 km/h. Coast drag is `1.15 + 0.28·v`. Steering rate drops at high speed, and x is clamped to ±6.5 m. Nitro drains at 28%/s, refills at 13%/s, and needs speed > 1.5 m/s.

**Collision.** [S] AABB checks in z (car half-length + obstacle half-length) and x (half-widths) against rows within about 2.4 m. A hit costs 58% of your speed and adds shake, a flash and 1.75 s of invulnerability, and pushes the car 0.85 m sideways. **3 hits end the run.**

**Scoring.** [S] Distance in km only. There is no score, multiplier, near-miss or combo, and no high score or persistence (no `localStorage` use).

**Difficulty curve.** [S] **None.** The spawn parameters never change. Difficulty only goes up with the player's own speed. [O] Holding W in the center lane ended the run at 0.44 km in about 10 s.

**Audio.** [S] A Web Audio graph is created on the first key or pointer press:
- Engine: a sawtooth plus a triangle wave through a lowpass filter, with pitch and filter tracking speed and nitro.
- Tire or wind noise: looped white noise through a bandpass filter, driven by steering and braking.
- Hit thud: a square-wave pitch drop.
- M mutes it, through the master gain.

There is no music and no ambient sound bed.

## 3. Visuals and feel

| Aspect | Current implementation |
|---|---|
| Camera | Chase cam at (0.72x, 2.55, 6.8) with exponential follow, looking ahead 9 m with a slight roll into turns. Hood cam (C) is available too. [S] |
| FOV / speed feel | FOV 55° rising to 59° at top speed (barely visible), jumping to 72° on nitro. A CSS "speedlines" overlay fades in above 110 km/h. No motion blur, no geometry streaks, and no bloom. [S] |
| Lighting | It is really **dusk**, not night: an orange-horizon sky shader plus a 2.35-intensity directional "sun" casting 2048² PCF-soft shadows. The headlights are 2 spotlights (no shadows), and the tail light is a red point light. Lamps are fake glows only. [S][O] |
| Night effects | Fog, emissive materials marked `toneMapped:false` (which only make sense with bloom, and there is no bloom), additive lamp sprites, and a CSS vignette. [S] |
| HUD | A good-looking glass-panel HUD: an SVG arc speedometer, a D/N/R gear indicator, distance, a nitro bar, hit pips, keycap hints that light up, camera and audio toggles, and a credit line. [O] |
| Transitions | The loader fades out over 520 ms. The game-over modal pops in instantly. A red hit flash covers the screen, and the camera shakes. [S][O] |
| Screenshots | 01 loader · 02 idle · 03 cruising (179 km/h) · 04 nitro · 06 game over · 07 hood cam · 08 mobile portrait · 09 mobile landscape |

## 4. Problems by severity

**Critical** blocks players or breaks a core promise. **High** is a major quality or performance hit. **Medium** is noticeable. **Low** is polish.

| # | Sev | Area | Problem | Evidence |
|---|---|---|---|---|
| 1 | **Critical** | Mobile | **The game cannot be played on touch devices.** It has no touch, swipe or tilt controls. Taps, long-presses and swipes left the speed at 0. | [O] `mobileSpeedBeforeAfterTouch: ["0","0"]` |
| 2 | **Critical** | Load / bundle | **A 28.9 MB GLB is loaded before play.** Uncompressed 2048² PNGs are about 260 MB of GPU memory once decoded. Lighthouse mobile: **Perf 39**, TTI 17.1 s, Speed Index 12.8 s, 25.3 MB total weight. Time to playable is 7.3 s even on a fast desktop link. | [O] Lighthouse, GLB parse |
| 3 | **High** | Gameplay | **There is no difficulty ramp.** Spawn density, mix and traffic speed are constant, so runs are either trivially easy at low speed or end in about 10 s at full speed. | [S][O] |
| 4 | **High** | Bug | **Game-over text says "best glance of 0 km/h".** It prints the *current* speed, which is decaying toward 0, and labels it "best". No top speed is tracked. | [O] screenshot 06 |
| 5 | **High** | Features | **There is no score system, high score, pause, start screen or settings.** Only distance is shown, and nothing persists. | [S] |
| 6 | **High** | Perf | **About 540 draw calls per frame (about 600 on nitro).** Nothing is instanced, every mesh creates its own material, and almost every mesh casts shadows into a 2048² PCF-soft map, which doubles the work. On an M2 it holds 60 FPS. A mid-range phone would not. | [O] WebGL draw-call probe |
| 7 | **High** | Perf | **A 333 ms frame hitch on the first nitro** (average FPS 46.8 in that window). This is probably shader or material compilation on first use. | [O] `nitro.maxFrameMs: 333` · cause [I] |
| 8 | **Medium** | Mobile / resize | **Portrait framing is broken.** The camera uses a fixed vertical FOV, so in portrait the car fills about 60% of the screen and you can barely see the road ahead. The audio and camera toggles overlap the keycap hints. Keyboard hints show on touch devices. | [O] screenshot 08, layout rects |
| 9 | **Medium** | Audio | **The engine likely keeps droning in a background tab.** rAF stops, but the oscillators keep their last gain, and there is no `visibilitychange` suspend. The `AudioContext` is never closed. | [S] code path · runtime [I] |
| 10 | **Medium** | Feel | **Weak sense of speed and night.** The 4° FOV change is imperceptible, and there is no motion blur, streaks or bloom. The scene reads as dusk lit by the sun. Streetlights don't light the road. | [S][O] |
| 11 | **Medium** | Gameplay | **Limited variety.** There are 3 obstacle types and identical box-shaped traffic cars. No traffic changes lanes, and the scenery is the same everywhere. Near misses earn nothing. | [S] |
| 12 | **Medium** | Bundle | **One 1.23 MB JS chunk** (348 KB gzipped) with no lazy loading. Three.js, R3F and drei all load before any UI shows. | [O] |
| 13 | **Medium** | A11y | Lighthouse scores 100, but the real gaps are: no `prefers-reduced-motion` support (shake, flash, speedlines), the canvas has no label, there is no `aria-live` for game events, the hit pips use color only, and controls can't be remapped. | [S] |
| 14 | **Low** | Code quality | Magic numbers everywhere (more than 100 inline tunables). One global mutable object. Debug `console.info` calls left in production. | [S][O] |
| 15 | **Low** | Best practices | **Favicon 404** produces a console error and costs a Lighthouse Best Practices point (96). No web manifest or OG/social meta tags. | [O] |
| 16 | **Low** | Perf | Render-blocking Google Fonts. The GLB has `max-age=0`, so it is revalidated on every visit. | [O] headers |
| 17 | **Low** | Gameplay | Reversing (−32 km/h) has no purpose in an endless runner and lets parked obstacles drift away. Restarting with Enter while the Restart button is focused triggers the reset twice (harmless). | [S] |
| 18 | **Low** | Legal | The credit names the car but not the model's author. Check the Sketchfab Standard license terms and credit Anton Sereda. | [O] GLB `asset.extras` |

**Not a problem:** I saw no memory leak in a single session (the heap stayed at 79–90 MB). Event listeners are cleaned up correctly. The road and traffic are already pooled, so nothing is allocated per frame. R3F handles canvas resizing. Lighthouse Accessibility and SEO both score 100.

## 5. Baseline numbers (to compare against later)

| Metric | Before |
|---|---|
| Lighthouse mobile (Perf / A11y / BP / SEO) | **39** / 100 / 96 / 100 |
| Lighthouse desktop | **88** / 100 / 96 / 100 |
| Mobile TTI / Speed Index / TBT | 17.1 s / 12.8 s / 12,520 ms |
| Total transfer | 25.3 MB (GLB 28.9 MB raw) |
| JS bundle | 1.23 MB raw / 348 KB gzip, 1 chunk |
| Load to playable (desktop, fast link) | 7.3 s |
| Draw calls per frame (idle / cruise / nitro) | 536 / 546 / 604 |
| FPS on M2 (cruise / nitro) | 59.3 / 46.8 (333 ms hitch) |
| JS heap | ~80–90 MB |
| Touch playable | No |
| Persistent high score / pause / start screen | No / No / No |
