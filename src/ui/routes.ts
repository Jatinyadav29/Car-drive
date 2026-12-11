import type { ComponentType } from 'react';
import type { Phase } from '../state/phase';
import { GarageScreen } from './Garage';
import { GameOver, PauseMenu, StartScreen } from './Screens';

export interface Route {
  /** The screen or modal for this phase. */
  screen: ComponentType | null;
  /** The in-run HUD stays mounted under pause and game over so it doesn't re-mount. */
  hud: boolean;
  /** Touch hold buttons (Nitro, Brake), on touch devices only. */
  touchControls: boolean;
}

/** What is shown over the canvas in each phase (ADR-011). */
export const ROUTES: Readonly<Record<Phase, Route>> = {
  menu: { screen: StartScreen, hud: false, touchControls: false },
  garage: { screen: GarageScreen, hud: false, touchControls: false },
  playing: { screen: null, hud: true, touchControls: true },
  paused: { screen: PauseMenu, hud: true, touchControls: false },
  over: { screen: GameOver, hud: true, touchControls: false },
};
