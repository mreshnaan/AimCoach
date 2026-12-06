// Canvas drawing for the aim range. No game logic here.

/** Resolve CSS colours (which may use light-dark()) into canvas-usable values. */
export function readColours() {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const out = {};
  for (const name of ['ink', 'red', 'teal', 'wall', 'range']) {
    probe.style.color = `var(--${name})`;
    out[name] = getComputedStyle(probe).color;
  }
  probe.remove();
  return out;
}

export function drawBackground(ctx, W, H, col) {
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

export function drawTarget(ctx, x, y, r, colour) {
  const disc = (rad, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  };
  disc(r, colour);
  disc(r * 0.45, 'rgba(255,255,255,.85)');
  disc(r * 0.18, colour);
}

/** Peek drill: two walls, the floor, and the enemy figure when visible. */
export function drawPeek(ctx, W, H, col, p, geo) {
  const floor = H * 0.82;
  ctx.fillStyle = col.wall;
  ctx.fillRect(0, floor, W, H - floor);

  if (p.state === 'show' && geo) {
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

  if (p.flash && performance.now() - p.flash.t < 350) {
    ctx.fillStyle = p.flash.head ? col.teal : col.ink;
    ctx.font = '600 15px Inter, sans-serif';
    ctx.fillText(p.flash.head ? 'HEAD' : 'body', p.flash.x + 12, p.flash.y - 10);
  }
}

export function drawHud(ctx, text, col) {
  ctx.fillStyle = col.ink;
  ctx.font = '600 15px Inter, sans-serif';
  ctx.fillText(text, 14, 24);
}

export function drawCrosshair(ctx, x, y, col) {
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
