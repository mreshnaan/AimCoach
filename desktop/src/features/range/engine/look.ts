// Mouse look with pointer lock, at the player's in-game sensitivity (the game turns 0.07 degrees per count at sens 1).
const YAW_PER_COUNT = 0.07;

export interface ZoomSens { ads: number; scoped: number }
export const SAME_FEEL: ZoomSens = { ads: 1, scoped: 1 };
/** Zoom from which a sight counts as a scope. */
export const SCOPE_ZOOM = 2.4;

export class Look {
  /** Degrees; yaw positive = right, pitch positive = up. */
  yaw = 0;
  pitch = 0;
  /** Extra scale while zoomed in. */
  zoomScale = 1;
  /** Sensitivity multipliers while aiming down sights and scoped (the game's settings; 1 = same feel as hip). */
  zoomSens: ZoomSens = { ...SAME_FEEL };

  constructor(public sens: number) {}

  /** Zoomed in at `zoom` (1 = not): the multiplier for that zoom over the zoom, as the game does. */
  zoomed(zoom: number, scoped: boolean): void {
    this.zoomScale = zoom > 1 ? (scoped ? this.zoomSens.scoped : this.zoomSens.ads) / zoom : 1;
  }

  move(dx: number, dy: number): void {
    const k = YAW_PER_COUNT * this.sens * this.zoomScale;
    this.yaw += dx * k;
    this.pitch = Math.max(-89, Math.min(89, this.pitch - dy * k));
  }

  reset(): void {
    this.yaw = 0;
    this.pitch = 0;
  }
}

/** Raw input failed once: later clicks ask for a plain lock. */
let rawUnsupported = false;

/**
 * Asks to lock the pointer to the element (raw mouse input when the browser allows it). Must run inside a click:
 * a failed raw request uses up the click, so the plain lock is tried on the next click. Listen for
 * `pointerlockchange` to know when the lock is held.
 */
export async function lockPointer(el: HTMLElement): Promise<void> {
  const request = el.requestPointerLock as (o?: { unadjustedMovement: boolean }) => Promise<void> | undefined;
  if (rawUnsupported) return request.call(el) ?? undefined;
  try {
    await request.call(el, { unadjustedMovement: true });
  } catch (e) {
    rawUnsupported = true;
    throw e;
  }
}
