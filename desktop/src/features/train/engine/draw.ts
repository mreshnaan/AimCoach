// Canvas drawing for the aim range. No game logic here.
import type { Phase } from '@/features/train/engine/phases';
import type { PeekGeometry } from '@/features/train/engine/peek';

export interface Colours { ink: string; red: string; teal: string; wall: string; range: string }

const FLASH_MS = 350;
const FONT = '600 15px Inter, sans-serif';

/** Resolve the theme's CSS colours (which use light-dark()) into canvas-usable values. */
export function readColours(): Colours {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const read = (name: string) => {
    probe.style.color = `var(--${name})`;
    return getComputedStyle(probe).color;
  };
  const out = { ink: read('ink'), red: read('red'), teal: read('teal'), wall: read('wall'), range: read('range') };
  probe.remove();
  return out;
}

export function drawBackground(ctx: CanvasRenderingContext2D, W: number, H: number, col: Colours) {
  ctx.fillStyle = col.range;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = col.wall;
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += W / 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawTarget(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  const disc = (rad: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  };
  disc(r, colour);
  disc(r * 0.45, 'rgba(255,255,255,.85)');
  disc(r * 0.18, colour);
}

/** Peek drill: two walls, the floor, the enemy when visible and a HEAD/body flash after a hit. */
export function drawPeek(ctx: CanvasRenderingContext2D, W: number, H: number, col: Colours, p: Phase, geo: PeekGeometry | null, now: number) {
  const floor = H * 0.82;
  ctx.fillStyle = col.wall;
  ctx.fillRect(0, floor, W, H - floor);

  if (geo) {
    const { cx, hy, hr, fh } = geo;
    const bw = hr * 1.5;
    const torsoTop = hy + hr * 1.1;
    const torsoH = fh * 0.42;
    ctx.fillStyle = col.red;
    ctx.beginPath();
    ctx.arc(cx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(cx - bw, torsoTop, bw * 2, torsoH, 6);
    ctx.fill();
    ctx.fillRect(cx - bw * 0.75, torsoTop + torsoH, bw * 1.5, floor - (torsoTop + torsoH));
  }

  ctx.fillStyle = col.ink;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, H * 0.2, W * 0.34, floor - H * 0.2);
  ctx.fillRect(W * 0.66, H * 0.2, W * 0.34, floor - H * 0.2);
  ctx.globalAlpha = 1;

  if (p.flash && now - p.flash.t < FLASH_MS) {
    ctx.fillStyle = p.flash.head ? col.teal : col.ink;
    ctx.font = FONT;
    ctx.fillText(p.flash.head ? 'HEAD' : 'body', p.flash.x + 12, p.flash.y - 10);
  }
}

export function drawHud(ctx: CanvasRenderingContext2D, text: string, col: Colours) {
  ctx.fillStyle = col.ink;
  ctx.font = FONT;
  ctx.fillText(text, 14, 24);
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, col: Colours) {
  ctx.strokeStyle = col.teal;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    ctx.moveTo(x + dx * 4, y + dy * 4);
    ctx.lineTo(x + dx * 11, y + dy * 11);
  }
  ctx.stroke();
  ctx.fillStyle = col.teal;
  ctx.fillRect(x - 1, y - 1, 2, 2);
}
