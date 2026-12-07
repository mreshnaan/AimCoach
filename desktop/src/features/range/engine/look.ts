// Mouse look with pointer lock, at the player's in-game sensitivity (the game turns 0.07 degrees per count at sens 1).
const YAW_PER_COUNT = 0.07;

export class Look {
  /** Degrees; yaw positive = right, pitch positive = up. */
  yaw = 0;
  pitch = 0;
  /** Extra scale while scoped (the game keeps the same feel at zoom by default: 1 / zoom). */
  zoomScale = 1;

  constructor(public sens: number) {}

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
