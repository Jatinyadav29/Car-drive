# Gameplay

Choose any of the seven cars on the start screen or in the Garage. In the Garage, use the arrows or Left/Right to change cars, drag to rotate, and choose Drive to start. Esc returns to the menu. Reduced motion disables automatic spin on entry. Restart keeps the current car. Returning to the menu allows a change. The first visit starts with the Bentley. Subsequent visits restore the last car if local storage is available.

The garage compares normal speed targets, nitro caps and peak engine torque. Speed bars share a 400 km/h scale. Torque uses an 800 Nm scale. Choose a swatch or press + to open the system colour picker. Original restores only the displayed car’s factory finish. Every change is applied to the showroom and the road and saved automatically in this browser. The speed and gearing examples below describe the Bentley.

This is the current behaviour (v2.0.0). Numbers come from `src/config/`. See [CONFIG.md](CONFIG.md) for the ranges.

## Goal

Drive an endless three-lane night highway. Score points for distance and for near misses, and survive three hits.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer (analog-ish) | ← → / A D | – |
| Hop one lane | Q / E | Swipe left/right (one long drag can hop several lanes), or tap the left/right half of the screen |
| Throttle | ↑ / W | – (the car always cruises) |
| Brake | ↓ / S | Hold **Brake** |
| Nitro | Space / Left Shift / Right Shift | Hold **Nitro** |
| Shift down / up (manual gearbox only) | Z / X | **−** above Brake, **+** above Nitro (beside them in landscape) |
| Pause / resume | Esc / P | ⏸ button |
| Mute | M | 🔊 button |
| Camera (chase ↔ hood) | C | Settings |
| Start / confirm | Enter | **Drive** button |
| Restart | R (from pause or game over) | **Restart** (pause) / **Drive again** (game over) |

Steering cancels any swipe lane target. Keys are cleared when the window loses focus, when the tab is hidden, and when you leave `playing`.

## Modes

There is one mode today: **Endless**. *(Planned: Time Attack and Two-Way in 6.3, ghost run in 6.4.)*

The start screen shows **attract mode**: the car weaves at 70 km/h with an orbiting camera and no traffic.

## Difficulty

There are no presets yet *(planned, 5.1)*. A single ramp eases from 0 to 1 over the first **7 km** (smoothstep):

| | Start (0 km) | End (7 km+) |
|---|---|---|
| Gap between rows | 72 m | 30 m |
| Chance a row blocks 2 lanes | 12% | 60% |
| Traffic speed | 60 km/h | 95 km/h |
| Your cruise speed | 95 km/h | 165 km/h |
| Lane-change chance (once unlocked) | 0% | 40% |

Features unlock along the ramp:
- **Trucks** at 0.12 (about 2.1 km).
- **Work zones** (cones and barriers) at 0.2 (about 2.6 km).
- **Lane-changing cars** at 0.3 (about 3.2 km). They signal for 0.9 s, then move over 1.3 s.

The first obstacle is 140 m ahead. Every row leaves at least one lane open, and the spawner guarantees no wall of traffic can form (see [ARCHITECTURE.md](ARCHITECTURE.md#spawning)).

## Speed

| Input | Target speed |
|---|---|
| Nothing | Cruise (95 → 165 km/h with difficulty) |
| Throttle | 205 km/h |
| Nitro | 265 km/h |
| Brake | 1.25 × traffic speed (always faster than traffic) |

The Bentley gets to its target speed through a six-speed automatic gearbox. It pulls hardest in low gears and shifts up near 6300 rpm under full throttle, or early when cruising. Pressing the throttle while cruising kicks it down a few gears. Nitro adds a boost on top of the engine. The speedo includes a live tachometer that turns red at redline and when the limiter cuts fuel.

**Manual gearbox:** pick **Gearbox → Manual** in the settings (start screen or pause menu; it is saved and can be changed mid-run). Then Z / X (or the **−** / **+** buttons on touch) shift one gear down or up, and the box never shifts by itself. The HUD shows the gear at the top-left of the speedometer: `A4` in auto, `M4` in manual. It dims during a shift and turns red on the rev limiter.
- A downshift that would over-rev the engine is refused.
- A shift pressed during a shift is kept and made as soon as the clutch closes, so a quick double tap goes down two gears.
- On the limiter the car holds the gear's top speed, and nitro can't push past it: the limiter cuts nitro with the fuel. In 6th the Bentley's top speed (265 km/h) comes first.
- A gear that is too tall pulls weakly, so after a hit, shift down to get going again.
- The menu attract mode and the wreck after game over always shift by themselves.

**Nitro:** the tank starts full. It needs 8% to start a boost, drains 32%/s and regenerates 4.5%/s. Each near miss adds 10% and each close pass adds 5%.

## Scoring

- **Distance:** 1 point per metre × the current multiplier.
- **Near miss:** you pass an obstacle with **less than 0.95 m** of gap between the bodies. It is worth 150 × multiplier.
- **Close pass:** a gap of **less than 2.4 m** (for example, overtaking in the next lane) while you are going **150 km/h or faster**. It is worth 150 × 0.4 = 60 × multiplier.
- Passes don't count if you hit that obstacle or are invulnerable.

## Combo

- Every near miss or close pass adds +1 to the combo.
- **Multiplier** = 1 + 0.25 × combo, capped at **×5** (from 16 in a row).
- The combo ends after **4 s** without a pass, or immediately when you get hit. The multiplier then resets to ×1.
- The HUD shows the multiplier and a bar for the time left. Each pass pops up its points, and a rising blip plays with every link.

## Lives and damage

You have **3 lives**. A hit (axis-aligned box overlap, with the player's hitbox at 86% of the car's width):
- costs 1 life,
- cuts speed to 55% (but never below brake speed),
- knocks the car sideways at 7 m/s away from the obstacle,
- ends the combo,
- gives 1.6 s of invulnerability,
- shakes the camera and flashes the screen.

At 0 lives the run ends, and the car coasts to a stop. *(Planned: a damage bar replaces the three lives in 6.2.)*

## End of run

The **Run over** screen shows score, distance, top speed, near misses, best combo and whether you set a new best.

The best record (best of each of score, distance, top speed and combo) is saved in `localStorage` (`bnr.best.v2`) and shown on the start screen. *(Planned: a separate best per difficulty in 5.3.)*

## Pause

Pause freezes the simulation and the audio. It happens automatically when the tab is hidden. The pause menu offers Resume, Restart and Menu.

## Settings

The settings are saved in `bnr.settings.v2`:

| Setting | Options | Default |
|---|---|---|
| Quality | Auto, Low, Medium, High | Auto |
| Camera | Chase, Hood | Chase |
| Motion (reduced motion) | Full, Reduced (turns off camera shake, the speed and nitro FOV kick, and the radial blur; streaks, HUD speed lines and the hit flash stay on, see KNOWN_ISSUES) | Follows `prefers-reduced-motion` |
| Sound | On, Muted | On |
