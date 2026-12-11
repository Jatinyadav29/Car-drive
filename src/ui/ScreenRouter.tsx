import type { Phase } from '../state/phase';
import { useIsTouch } from './hooks';
import { Hud } from './Hud';
import { ROUTES } from './routes';
import { TouchControls } from './TouchControls';

/** Renders the overlay for the current phase from the ROUTES table. */
export function ScreenRouter({ phase }: { phase: Phase }) {
  const touch = useIsTouch();
  const { screen: Screen, hud, touchControls } = ROUTES[phase];
  return (
    <>
      {hud && <Hud />}
      {touchControls && touch && <TouchControls />}
      {Screen && <Screen />}
    </>
  );
}
