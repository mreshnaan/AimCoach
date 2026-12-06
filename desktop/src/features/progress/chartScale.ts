// Pixel geometry of the aim-score chart: score 0..1000 up the side, one slot per test along the bottom.

export const MAX_SCORE = 1000;
export const Y_TICKS = [0, 250, 500, 750, 1000];
const MAX_DATE_LABELS = 6;

export interface ChartLayout {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Rank names fit at the right edge. */
  roomy: boolean;
  x: (i: number) => number;
  y: (score: number) => number;
}

export function chartLayout(width: number, height: number, count: number): ChartLayout {
  const roomy = width >= 520;
  const left = 44;
  const right = width - (roomy ? 92 : 14);
  const top = 14;
  const bottom = height - 30;
  const x = (i: number) => (count < 2 ? (left + right) / 2 : left + ((right - left) * i) / (count - 1));
  const y = (score: number) => top + (bottom - top) * (1 - score / MAX_SCORE);
  return { width, height, left, right, top, bottom, roomy, x, y };
}

/** The test whose x is closest to the pointer. */
export function nearestIndex(px: number, layout: ChartLayout, count: number): number {
  if (count < 2) return 0;
  const step = (layout.right - layout.left) / (count - 1);
  return Math.max(0, Math.min(count - 1, Math.round((px - layout.left) / step)));
}

/** Date labels: all when few, else about six plus the last. */
export function showDateLabel(i: number, count: number): boolean {
  if (count <= 8) return true;
  return i === count - 1 || i % Math.ceil(count / MAX_DATE_LABELS) === 0;
}
