import { type TourLayout, WORLD_HEIGHT as H, WORLD_WIDTH as W } from "./layout";
import { makeCanvas, mulberry32, px } from "./pixels";

export const TOUR_SKY = "#86ad73";
type Ctx = CanvasRenderingContext2D;
const PAD = 256;

// Bake once per scene, never redraw the landscape while the camera moves.
function road(ctx: Ctx, layout: TourLayout) {
  const route = layout.ids.map(layout.tileCenter);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  route.forEach(({ x, y }, i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  for (const [width, color] of [
    [78, "#43362766"], [70, "#886048"], [65, "#d1a271"],
    [58, "#fff0c7"], [51, "#e6c790"],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  const random = mulberry32(1220);
  route.forEach((a, i) => {
    const b = route[(i + 1) % route.length]!;
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    for (let j = 0; j < 14; j++) {
      px(ctx, random() * 54 - 27, random() * 40 - 20, 3 + random() * 6, 3,
        j % 2 ? "#d7ae7b" : "#f6dca7");
    }
    ctx.beginPath();
    ctx.moveTo(-4, -8); ctx.lineTo(5, 0); ctx.lineTo(-4, 8);
    ctx.strokeStyle = "#92603d";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  });
}

export function buildTourTown(layout: TourLayout): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas((W + 2 * PAD) / 1.6, (H + 2 * PAD) / 1.6);
  ctx.scale(1 / 1.6, 1 / 1.6);
  ctx.translate(PAD, PAD);
  px(ctx, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD, TOUR_SKY);
  road(ctx, layout);
  const img = new Image();
  img.onload = () => {
    // Mirror the outer strip to bleed into the safe area on narrow phones.
    for (const sx of [-1, 0, 1]) for (const sy of [-1, 0, 1]) {
      ctx.save();
      ctx.translate(sx > 0 ? W * 2 : 0, sy > 0 ? H * 2 : 0);
      ctx.scale(sx ? -1 : 1, sy ? -1 : 1);
      const aspect = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      const sw = W / aspect, sh = H / aspect;
      ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, W, H);
      ctx.restore();
    }
    road(ctx, layout);
  };
  img.onerror = () => { img.onerror = null; img.src = "/assets/city-bg.webp"; };
  img.src = "/assets/town-tour.webp";
  return canvas;
}

export function drawTourTown(ctx: Ctx, town: HTMLCanvasElement | null) {
  if (!town) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(town, -PAD, -PAD, W + PAD * 2, H + PAD * 2);
}
