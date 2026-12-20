import { INTERIOR } from "./layout";
import { hash2, makeCanvas, px } from "./pixels";

const PLACEHOLDER = "#6d8f52";
const WOOD_DK = "#5a3018";
const WOOD = "#8a4e24";
const WOOD_MID = "#a86a34";
const WOOD_LT = "#d4b07a";
const STONE = "#c4b08a";
const STONE_LT = "#ead9b4";
const STONE_DK = "#8a7354";
const OUT = "#3b2414";

export interface TownCache {
  canvas: HTMLCanvasElement;
  ready: boolean;
  courtyard: HTMLCanvasElement;
}

const CITY_WEBP = "/assets/city-bg.webp";
const CITY_PNG = "/assets/city-bg.png";

function paintPlaceholder(ctx: CanvasRenderingContext2D) {
  px(ctx, 0, 0, INTERIOR, INTERIOR, PLACEHOLDER);
  for (let y = 0; y < INTERIOR; y += 8) {
    for (let x = 0; x < INTERIOR; x += 8) {
      const n = hash2(x, y, 11);
      if (n > 0.62) px(ctx, x + 2, y + 3, 3, 2, "#7ea45c");
      if (n < 0.18) px(ctx, x + 1, y + 5, 4, 2, "#5a7a40");
    }
  }
}

function drawInnerFrame(ctx: CanvasRenderingContext2D) {
  const s = INTERIOR;
  px(ctx, 0, 0, s, 14, WOOD_DK);
  px(ctx, 0, s - 14, s, 14, WOOD_DK);
  px(ctx, 0, 0, 14, s, WOOD_DK);
  px(ctx, s - 14, 0, 14, s, WOOD_DK);

  px(ctx, 2, 2, s - 4, 10, WOOD);
  px(ctx, 2, s - 12, s - 4, 10, WOOD);
  px(ctx, 2, 2, 10, s - 4, WOOD);
  px(ctx, s - 12, 2, 10, s - 4, WOOD);

  px(ctx, 4, 4, s - 8, 3, WOOD_LT);
  px(ctx, 4, 4, 3, s - 8, WOOD_LT);
  px(ctx, 4, s - 7, s - 8, 2, WOOD_MID);
  px(ctx, s - 7, 4, 2, s - 8, WOOD_MID);

  px(ctx, 12, 12, s - 24, 3, STONE_DK);
  px(ctx, 12, s - 15, s - 24, 3, STONE_DK);
  px(ctx, 12, 12, 3, s - 24, STONE_DK);
  px(ctx, s - 15, 12, 3, s - 24, STONE_DK);
  px(ctx, 13, 13, s - 26, 1, STONE_LT);
  px(ctx, 13, 13, 1, s - 26, STONE_LT);

  ctx.fillStyle = "rgba(40, 24, 12, 0.38)";
  ctx.fillRect(14, 14, s - 28, 8);
  ctx.fillRect(14, s - 22, s - 28, 8);
  ctx.fillRect(14, 14, 8, s - 28);
  ctx.fillRect(s - 22, 14, 8, s - 28);
  ctx.fillStyle = "rgba(40, 24, 12, 0.18)";
  ctx.fillRect(14, 22, s - 28, 6);
  ctx.fillRect(14, s - 28, s - 28, 6);
  ctx.fillRect(22, 14, 6, s - 28);
  ctx.fillRect(s - 28, 14, 6, s - 28);

  for (let i = 18; i < s - 18; i += 16) {
    px(ctx, i, 5, 6, 2, WOOD_LT);
    px(ctx, i, s - 8, 6, 2, STONE);
    px(ctx, 5, i, 2, 6, WOOD_LT);
    px(ctx, s - 8, i, 2, 6, STONE);
  }

  px(ctx, 0, 0, 14, 14, OUT);
  px(ctx, s - 14, 0, 14, 14, OUT);
  px(ctx, 0, s - 14, 14, 14, OUT);
  px(ctx, s - 14, s - 14, 14, 14, OUT);
  px(ctx, 2, 2, 10, 10, WOOD_MID);
  px(ctx, s - 12, 2, 10, 10, WOOD_MID);
  px(ctx, 2, s - 12, 10, 10, WOOD_MID);
  px(ctx, s - 12, s - 12, 10, 10, WOOD_MID);
  px(ctx, 4, 4, 4, 2, WOOD_LT);
  px(ctx, s - 10, 4, 4, 2, WOOD_LT);
  px(ctx, 4, s - 10, 4, 2, WOOD_LT);
  px(ctx, s - 10, s - 10, 4, 2, WOOD_LT);
}

function paintCity(cache: TownCache, img: HTMLImageElement) {
  const ctx = cache.canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, INTERIOR, INTERIOR);
  ctx.drawImage(img, 0, 0, INTERIOR, INTERIOR);
  drawInnerFrame(ctx);
  cache.ready = true;
}

function loadCityImage(cache: TownCache) {
  const tryLoad = (src: string, fallback?: string) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => paintCity(cache, img);
    img.onerror = () => {
      if (fallback) tryLoad(fallback);
    };
    img.src = src;
  };
  tryLoad(CITY_WEBP, CITY_PNG);
}

export function buildCourtyardPattern(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(64, 64);
  const grass = ["#6d8f52", "#64864a", "#76985a", "#5c7e44", "#7ea45c"];
  for (let y = 0; y < 64; y += 4) {
    for (let x = 0; x < 64; x += 4) {
      const n = hash2(x, y, 21);
      px(ctx, x, y, 4, 4, grass[Math.floor(n * grass.length)]!);
      if (n > 0.78) px(ctx, x + 1, y + 1, 2, 1, "#8fb56a");
      if (n < 0.12) px(ctx, x + 2, y + 2, 1, 1, "#4e6e38");
    }
  }
  const petals = ["#f4a0b5", "#f7c4d4", "#ffe08a", "#fff4d6"];
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(hash2(i, 3, 8) * 60);
    const y = Math.floor(hash2(i, 7, 9) * 60);
    px(ctx, x, y, 2, 2, petals[i % petals.length]!);
  }
  return canvas;
}

export function buildTown(): TownCache {
  const { canvas, ctx } = makeCanvas(INTERIOR, INTERIOR);
  paintPlaceholder(ctx);
  drawInnerFrame(ctx);
  const cache: TownCache = {
    canvas,
    ready: false,
    courtyard: buildCourtyardPattern(),
  };
  loadCityImage(cache);
  return cache;
}

export function drawTownLive(ctx: CanvasRenderingContext2D, town: TownCache, _t: number) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(town.canvas, 0, 0);
}

export function drawCourtyard(
  ctx: CanvasRenderingContext2D,
  pattern: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.imageSmoothingEnabled = false;
  const pw = pattern.width;
  const ph = pattern.height;
  const x0 = Math.floor(x / pw) * pw;
  const y0 = Math.floor(y / ph) * ph;
  for (let yy = y0; yy < y + h; yy += ph) {
    for (let xx = x0; xx < x + w; xx += pw) {
      ctx.drawImage(pattern, xx, yy);
    }
  }
}
