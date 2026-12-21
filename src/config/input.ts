/** Key bindings and touch gesture thresholds. */

export const CONTROLS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttle: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  nitro: ['Space', 'ShiftLeft', 'ShiftRight'],
  /** Discrete lane hops (handy on keyboards too). */
  laneLeft: ['KeyQ'],
  laneRight: ['KeyE'],
  /** Manual gearbox (task 2.3). Ignored in auto mode. */
  shiftUp: ['KeyX'],
  shiftDown: ['KeyZ'],
  pause: ['Escape', 'KeyP'],
  mute: ['KeyM'],
  camera: ['KeyC'],
  confirm: ['Enter'],
  restart: ['KeyR'],
  /** Minimum swipe distance as a fraction of the screen width (px floor). */
  swipeFraction: 0.07,
  swipeMinPx: 28,
  /** Max movement / duration for a touch to count as a tap. */
  tapMaxPx: 14,
  tapMaxMs: 260,
} as const;
