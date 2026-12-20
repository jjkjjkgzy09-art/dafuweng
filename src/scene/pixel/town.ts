import { INTERIOR } from "./layout";
import { drawCrispText, hash2, makeCanvas, px } from "./pixels";

const GRASS = ["#5aaa45", "#4f9a3c", "#63b34c", "#3f8a34", "#79c85e", "#6fbf55"];
const MOSS = ["#3d7a32", "#2f6a2a", "#4a8a38"];
const FLOWER = ["#f4a0b5", "#f7c4a8", "#d4a0e8", "#ffe08a", "#ff8fab", "#fff4d6"];
const WOOD = "#8d5524";
const WOOD_DK = "#6b3e26";
const WOOD_LT = "#c9a06a";
const OUT = "#3b2414";

export interface TownCache {
  canvas: HTMLCanvasElement;
  waterMask: Uint8Array;
  lanterns: { x: number; y: number }[];
  mushrooms: { x: number; y: number }[];
  fairy: { x: number; y: number; phase: number }[];
  ribbons: { x: number; y: number; c: string; phase: number; s: number }[];
}

const TOWN_BASE = 704;
function townScale(): number {
  return INTERIOR / TOWN_BASE;
}
function sx(n: number): number {
  return Math.round(n * townScale());
}

function inPond(x: number, y: number): boolean {
  const s = townScale();
  const dx = (x - 498 * s) / 1.18;
  const dy = y - 478 * s;
  const r = (78 + Math.sin(x / 18) * 4 + Math.cos(y / 16) * 3) * s;
  return dx * dx + dy * dy < r * r;
}

function pondEdge(x: number, y: number): boolean {
  if (!inPond(x, y)) return false;
  return !inPond(x + 3, y) || !inPond(x - 3, y) || !inPond(x, y + 3) || !inPond(x, y - 3);
}

function drawGrassTuft(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  const n = hash2(x, y, seed);
  const dark = n > 0.55 ? "#2f6a2a" : "#3d7a32";
  const mid = n > 0.4 ? "#4f9a3c" : "#5aaa45";
  const lite = "#84d066";
  px(ctx, x, y + 4, 10, 6, dark);
  px(ctx, x + 1, y + 2, 3, 6, mid);
  px(ctx, x + 4, y, 3, 8, lite);
  px(ctx, x + 7, y + 1, 3, 7, mid);
  if (n > 0.72) px(ctx, x + 3, y + 3, 2, 2, FLOWER[Math.floor(n * FLOWER.length)]!);
}

function drawWildflower(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  px(ctx, x + 2, y + 4, 2, 5, "#2f6a2a");
  px(ctx, x, y + 1, 6, 4, color);
  px(ctx, x + 1, y, 4, 2, color);
  px(ctx, x + 2, y + 2, 2, 2, "#fff4d6");
}

function drawSteppingStone(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  const n = hash2(x, y, seed);
  const w = 16 + Math.floor(n * 8);
  const h = 12 + Math.floor(hash2(y, x, seed + 3) * 5);
  px(ctx, x, y, w, h, OUT);
  px(ctx, x + 1, y + 1, w - 2, h - 2, n > 0.5 ? "#d8c49a" : "#c9b48a");
  px(ctx, x + 2, y + 2, w - 5, 2, "#efe0c0");
  px(ctx, x + 2, y + h - 3, w - 4, 1, "#a89068");
}

function drawBigTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: "oak" | "peach" | "pine",
) {
  const canopy = kind === "peach" ? ["#f4a0b5", "#e07890", "#ffd0dc"] : kind === "pine" ? ["#2f6e38", "#245828", "#4f9a4a"] : ["#3d8c3a", "#2f6e38", "#5aaa45", "#84d066"];
  px(ctx, x + 28, y + 62, 14, 28, OUT);
  px(ctx, x + 30, y + 64, 10, 26, "#8a5a32");
  px(ctx, x + 32, y + 64, 3, 26, "#c9a06a");
  px(ctx, x + 22, y + 84, 26, 6, "#5a3a22");
  if (kind === "pine") {
    for (let i = 0; i < 5; i++) {
      const w = 28 + i * 12;
      const yy = y + 8 + i * 12;
      px(ctx, x + 36 - w / 2, yy, w, 14, OUT);
      px(ctx, x + 37 - w / 2, yy + 1, w - 2, 12, canopy[i % canopy.length]!);
      px(ctx, x + 40 - w / 2, yy + 2, w - 10, 3, canopy[2]!);
    }
  } else {
    const blobs: [number, number, number, number][] = [
      [8, 18, 52, 36],
      [0, 28, 36, 30],
      [32, 26, 38, 32],
      [14, 6, 40, 28],
      [20, 34, 32, 24],
    ];
    for (const [bx, by, bw, bh] of blobs) {
      px(ctx, x + bx, y + by, bw, bh, OUT);
      px(ctx, x + bx + 2, y + by + 2, bw - 4, bh - 4, canopy[0]!);
      px(ctx, x + bx + 4, y + by + 3, bw - 12, 6, canopy[2] ?? canopy[1]!);
      px(ctx, x + bx + 6, y + by + bh - 8, bw - 10, 4, canopy[1]!);
    }
  }
}

function drawChristmasTree(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, x + 34, y + 108, 16, 22, OUT);
  px(ctx, x + 36, y + 110, 12, 20, "#8a5a32");
  const layers = [
    [18, 18, 48],
    [10, 40, 64],
    [4, 64, 76],
    [0, 88, 84],
  ] as [number, number, number][];
  for (const [ox, oy, w] of layers) {
    px(ctx, x + ox, y + oy, w, 28, OUT);
    px(ctx, x + ox + 2, y + oy + 2, w - 4, 24, "#1f6a32");
    px(ctx, x + ox + 6, y + oy + 4, w - 16, 6, "#3d9a4a");
    px(ctx, x + ox + 8, y + oy + 18, w - 18, 4, "#165428");
  }
  const ornaments: [number, number, string][] = [
    [28, 30, "#e23b3b"],
    [48, 36, "#f6d36a"],
    [22, 54, "#4dabf7"],
    [54, 58, "#e23b3b"],
    [36, 50, "#f6d36a"],
    [18, 78, "#f6d36a"],
    [58, 82, "#e23b3b"],
    [40, 74, "#4dabf7"],
    [30, 96, "#e23b3b"],
    [52, 98, "#f6d36a"],
  ];
  for (const [ox, oy, c] of ornaments) {
    px(ctx, x + ox, y + oy, 6, 6, OUT);
    px(ctx, x + ox + 1, y + oy + 1, 4, 4, c);
    px(ctx, x + ox + 2, y + oy + 1, 2, 1, "#fff8ee");
  }
  px(ctx, x + 38, y + 4, 8, 16, OUT);
  px(ctx, x + 40, y + 2, 4, 6, "#f6d36a");
  px(ctx, x + 34, y + 8, 16, 6, "#f6d36a");
  px(ctx, x + 36, y + 6, 12, 4, "#fff4c8");
  px(ctx, x + 40, y + 8, 4, 4, "#fff8ee");
}

function drawPavilion(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, x + 8, y + 78, 132, 18, OUT);
  px(ctx, x + 10, y + 80, 128, 14, "#8a5a32");
  px(ctx, x + 18, y + 42, 112, 40, OUT);
  px(ctx, x + 20, y + 44, 108, 36, "#f3e0b8");
  px(ctx, x + 22, y + 46, 104, 4, "#fff4d6");
  px(ctx, x + 4, y + 28, 140, 18, OUT);
  px(ctx, x + 6, y + 30, 136, 14, "#c44536");
  px(ctx, x + 18, y + 16, 112, 16, OUT);
  px(ctx, x + 20, y + 18, 108, 12, "#a83228");
  px(ctx, x + 40, y + 6, 68, 14, OUT);
  px(ctx, x + 42, y + 8, 64, 10, "#c44536");
  px(ctx, x + 68, y, 12, 10, "#f6d36a");
  px(ctx, x + 70, y + 2, 8, 6, "#fff4c8");
  px(ctx, x + 28, y + 50, 18, 16, OUT);
  px(ctx, x + 30, y + 52, 14, 12, "#f6d36a");
  px(ctx, x + 32, y + 54, 10, 8, "#fff4c8");
  px(ctx, x + 64, y + 50, 18, 16, OUT);
  px(ctx, x + 66, y + 52, 14, 12, "#f6d36a");
  px(ctx, x + 68, y + 54, 10, 8, "#fff4c8");
  px(ctx, x + 100, y + 50, 18, 16, OUT);
  px(ctx, x + 102, y + 52, 14, 12, "#f6d36a");
  px(ctx, x + 104, y + 54, 10, 8, "#fff4c8");
  px(ctx, x + 66, y + 62, 16, 20, OUT);
  px(ctx, x + 68, y + 64, 12, 18, "#8a5a32");
  px(ctx, x + 24, y + 40, 6, 42, "#3d8c3a");
  px(ctx, x + 118, y + 38, 6, 44, "#3d8c3a");
  px(ctx, x + 20, y + 48, 10, 6, "#5aaa45");
  px(ctx, x + 116, y + 52, 12, 6, "#5aaa45");
  px(ctx, x + 22, y + 60, 8, 8, "#4f9a3c");
  px(ctx, x + 118, y + 66, 10, 8, "#4f9a3c");
  drawCrispText(ctx, "园", x + 74, y + 36, { size: 11, color: "#fff4d6" });
}

function drawMushroom(ctx: CanvasRenderingContext2D, x: number, y: number, cap: string) {
  px(ctx, x + 10, y + 22, 10, 16, OUT);
  px(ctx, x + 12, y + 24, 6, 14, "#f3e0b8");
  px(ctx, x + 2, y + 8, 28, 18, OUT);
  px(ctx, x + 4, y + 10, 24, 14, cap);
  px(ctx, x + 8, y + 12, 8, 4, "#fff4d6");
  px(ctx, x + 18, y + 16, 5, 4, "#fff4d6");
  px(ctx, x + 6, y + 18, 4, 3, "#fff8ee");
}

function drawSunflower(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, x + 10, y + 28, 4, 28, "#2f6a2a");
  px(ctx, x + 4, y + 40, 10, 4, "#3d8c3a");
  px(ctx, x + 12, y + 46, 10, 4, "#3d8c3a");
  px(ctx, x + 2, y + 8, 22, 22, OUT);
  px(ctx, x + 4, y + 10, 18, 18, "#f0c14a");
  px(ctx, x + 8, y + 14, 10, 10, "#8a5a32");
  px(ctx, x + 10, y + 16, 6, 6, "#c9843a");
}

function drawPotPlant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, x + 4, y + 22, 18, 14, OUT);
  px(ctx, x + 6, y + 24, 14, 10, "#c45c1a");
  px(ctx, x + 8, y + 26, 10, 3, "#e07a2f");
  px(ctx, x + 2, y + 8, 22, 16, OUT);
  px(ctx, x + 4, y + 10, 18, 12, "#3d8c3a");
  px(ctx, x + 8, y + 6, 10, 10, "#5aaa45");
  px(ctx, x + 10, y + 12, 4, 4, "#f4a0b5");
}

function drawLanternPost(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, x + 10, y + 18, 4, 28, OUT);
  px(ctx, x + 11, y + 20, 2, 26, "#8a5a32");
  px(ctx, x + 4, y + 4, 16, 16, OUT);
  px(ctx, x + 6, y + 6, 12, 12, "#e23b3b");
  px(ctx, x + 8, y + 8, 8, 8, "#f6d36a");
  px(ctx, x + 10, y + 10, 4, 4, "#fff4c8");
}

function drawGarland(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const sag = Math.sin(t * Math.PI) * 16;
    const y = y0 + (y1 - y0) * t + sag;
    const c = i % 3 === 0 ? "#e23b3b" : i % 3 === 1 ? "#2f8a3a" : "#f6d36a";
    px(ctx, x, y, 6, 5, c);
    if (i % 2 === 0) px(ctx, x + 2, y + 5, 3, 3, "#fff4c8");
  }
}

function drawLily(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, x, y + 2, 16, 10, "#2f6e38");
  px(ctx, x + 2, y, 12, 12, "#3d8c3a");
  px(ctx, x + 6, y + 4, 5, 5, "#f4a0b5");
  px(ctx, x + 7, y + 5, 3, 3, "#fff4d6");
}

export function buildTown(): TownCache {
  const { canvas, ctx } = makeCanvas(INTERIOR, INTERIOR);
  const waterMask = new Uint8Array(INTERIOR * INTERIOR);
  const lanterns: { x: number; y: number }[] = [];
  const mushrooms: { x: number; y: number }[] = [];
  const fairy: { x: number; y: number; phase: number }[] = [];
  const ribbons: { x: number; y: number; c: string; phase: number; s: number }[] = [];

  for (let ty = 0; ty < INTERIOR; ty += 8) {
    for (let tx = 0; tx < INTERIOR; tx += 8) {
      const n = hash2(tx, ty, 7);
      px(ctx, tx, ty, 8, 8, GRASS[Math.floor(n * GRASS.length)]!);
      if (n > 0.7) px(ctx, tx + 2, ty + 3, 3, 2, "#84d066");
      if (n < 0.22) px(ctx, tx + 1, ty + 5, 4, 2, MOSS[Math.floor(n * 10) % MOSS.length]!);
    }
  }

  for (let i = 0; i < 220; i++) {
    const x = 8 + Math.floor(hash2(i, 2, 9) * (INTERIOR - 24));
    const y = 8 + Math.floor(hash2(i, 5, 4) * (INTERIOR - 24));
    if (inPond(x, y)) continue;
    drawGrassTuft(ctx, x, y, i);
  }
  for (let i = 0; i < 160; i++) {
    const x = 10 + Math.floor(hash2(i, 11, 3) * (INTERIOR - 28));
    const y = 10 + Math.floor(hash2(i, 13, 8) * (INTERIOR - 28));
    if (inPond(x, y)) continue;
    drawWildflower(ctx, x, y, FLOWER[i % FLOWER.length]!);
  }

  for (let y = 0; y < INTERIOR; y++) {
    for (let x = 0; x < INTERIOR; x++) {
      if (!inPond(x, y)) continue;
      waterMask[y * INTERIOR + x] = 1;
      const s = townScale();
      const dx = x - 498 * s;
      const dy = y - 478 * s;
      const d = Math.sqrt(dx * dx + dy * dy);
      let color = "#3d8ec4";
      if (d > 62 * s) color = "#2a6a96";
      else if (d > 44 * s) color = "#3d8ec4";
      else if (d > 26 * s) color = "#4aa3d8";
      else color = "#7ec8e8";
      if (pondEdge(x, y)) color = "#1f5a82";
      px(ctx, x, y, 1, 1, color);
    }
  }
  for (let a = 0; a < 28; a++) {
    const ang = (a / 28) * Math.PI * 2;
    const s = townScale();
    const x = 498 * s + Math.cos(ang) * 82 * s;
    const y = 478 * s + Math.sin(ang) * 70 * s;
    px(ctx, x, y, 6, 4, "#c9b48a");
    px(ctx, x + 1, y + 1, 4, 2, "#efe0c0");
  }

  const pathPts: [number, number][] = [];
  const addPath = (x0: number, y0: number, x1: number, y1: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const wobble = Math.sin(t * 8) * 10;
      pathPts.push([x0 + (x1 - x0) * t + wobble, y0 + (y1 - y0) * t]);
    }
  };
  addPath(sx(120), sx(560), sx(250), sx(430), 8);
  addPath(sx(250), sx(430), sx(340), sx(360), 6);
  addPath(sx(340), sx(360), sx(430), sx(300), 6);
  addPath(sx(430), sx(300), sx(520), sx(250), 6);
  addPath(sx(250), sx(430), sx(360), sx(500), 6);
  addPath(sx(360), sx(500), sx(470), sx(470), 5);
  addPath(sx(180), sx(220), sx(280), sx(280), 6);
  addPath(sx(280), sx(280), sx(340), sx(340), 5);
  addPath(sx(520), sx(250), sx(600), sx(340), 6);
  addPath(sx(140), sx(140), sx(220), sx(200), 5);
  for (let i = 0; i < pathPts.length; i++) {
    const [x, y] = pathPts[i]!;
    if (inPond(x, y)) continue;
    drawSteppingStone(ctx, x, y, i + 4);
  }

  drawBigTree(ctx, sx(18), sx(18), "oak");
  drawBigTree(ctx, sx(88), sx(8), "peach");
  drawBigTree(ctx, sx(600), sx(12), "pine");
  drawBigTree(ctx, sx(628), sx(70), "oak");
  drawBigTree(ctx, sx(12), sx(560), "pine");
  drawBigTree(ctx, sx(78), sx(600), "oak");
  drawBigTree(ctx, sx(600), sx(590), "peach");
  drawBigTree(ctx, sx(540), sx(620), "oak");
  drawBigTree(ctx, sx(300), sx(8), "peach");
  drawBigTree(ctx, sx(430), sx(4), "oak");
  drawBigTree(ctx, sx(8), sx(280), "oak");
  drawBigTree(ctx, sx(630), sx(280), "pine");
  drawBigTree(ctx, sx(160), sx(600), "peach");
  drawBigTree(ctx, sx(250), sx(20), "oak");

  drawChristmasTree(ctx, sx(300), sx(250));
  drawPavilion(ctx, sx(148), sx(148));

  drawMushroom(ctx, sx(250), sx(500), "#e23b3b");
  drawMushroom(ctx, sx(430), sx(530), "#c45c1a");
  drawMushroom(ctx, sx(560), sx(360), "#e89ab0");
  drawMushroom(ctx, sx(120), sx(400), "#e23b3b");
  mushrooms.push(
    { x: sx(264), y: sx(516) },
    { x: sx(444), y: sx(546) },
    { x: sx(574), y: sx(376) },
    { x: sx(134), y: sx(416) },
  );

  drawSunflower(ctx, sx(90), sx(470));
  drawSunflower(ctx, sx(118), sx(500));
  drawSunflower(ctx, sx(620), sx(470));
  drawSunflower(ctx, sx(590), sx(500));
  drawPotPlant(ctx, sx(230), sx(250));
  drawPotPlant(ctx, sx(300), sx(200));
  drawPotPlant(ctx, sx(400), sx(210));
  drawPotPlant(ctx, sx(200), sx(360));

  const lanternSpots: [number, number][] = [
    [sx(140), sx(300)],
    [sx(250), sx(300)],
    [sx(430), sx(250)],
    [sx(520), sx(300)],
    [sx(200), sx(430)],
    [sx(470), sx(400)],
    [sx(360), sx(540)],
    [sx(560), sx(540)],
    [sx(80), sx(220)],
    [sx(600), sx(200)],
  ];
  for (const [x, y] of lanternSpots) {
    drawLanternPost(ctx, x, y);
    lanterns.push({ x: x + 12, y: y + 12 });
  }

  drawGarland(ctx, sx(160), sx(150), sx(290), sx(148));
  drawGarland(ctx, sx(300), sx(168), sx(430), sx(150));
  drawGarland(ctx, sx(70), sx(70), sx(200), sx(60));
  drawGarland(ctx, sx(500), sx(50), sx(640), sx(70));
  drawGarland(ctx, sx(40), sx(620), sx(180), sx(640));
  drawGarland(ctx, sx(520), sx(640), sx(670), sx(620));

  for (let i = 0; i < 22; i++) {
    fairy.push({
      x: sx(80) + hash2(i, 1, 30) * sx(540),
      y: sx(40) + hash2(i, 2, 31) * sx(80),
      phase: hash2(i, 3, 32) * 6,
    });
  }

  drawLily(ctx, sx(460), sx(450));
  drawLily(ctx, sx(510), sx(490));
  drawLily(ctx, sx(540), sx(460));
  drawLily(ctx, sx(480), sx(510));
  drawLily(ctx, sx(530), sx(500));

  px(ctx, 0, 0, INTERIOR, 10, WOOD_DK);
  px(ctx, 0, INTERIOR - 10, INTERIOR, 10, WOOD_DK);
  px(ctx, 0, 0, 10, INTERIOR, WOOD_DK);
  px(ctx, INTERIOR - 10, 0, 10, INTERIOR, WOOD_DK);
  px(ctx, 2, 2, INTERIOR - 4, 6, WOOD);
  px(ctx, 2, INTERIOR - 8, INTERIOR - 4, 6, WOOD);
  px(ctx, 2, 2, 6, INTERIOR - 4, WOOD);
  px(ctx, INTERIOR - 8, 2, 6, INTERIOR - 4, WOOD);
  px(ctx, 4, 4, INTERIOR - 8, 2, WOOD_LT);
  px(ctx, 4, INTERIOR - 6, INTERIOR - 8, 2, WOOD_LT);

  const ribbonColors = ["#e23b3b", "#2f8a3a", "#f6d36a", "#fff4d6", "#e89ab0"];
  for (let i = 0; i < 18; i++) {
    ribbons.push({
      x: hash2(i, 8, 40) * INTERIOR,
      y: hash2(i, 9, 41) * INTERIOR,
      c: ribbonColors[i % ribbonColors.length]!,
      phase: hash2(i, 10, 42) * 8,
      s: 4 + Math.floor(hash2(i, 11, 43) * 5),
    });
  }

  return { canvas, waterMask, lanterns, mushrooms, fairy, ribbons };
}

export function drawTownLive(ctx: CanvasRenderingContext2D, town: TownCache, t: number) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(town.canvas, 0, 0);

  ctx.fillStyle = "rgba(255,255,255,0.38)";
  for (let y = sx(400); y < sx(560); y += 4) {
    for (let x = sx(410); x < sx(590); x += 6) {
      if (!town.waterMask[y * INTERIOR + x]) continue;
      const sparkle = Math.sin(t * 3.2 + x * 0.18 + y * 0.14);
      if (sparkle > 0.68) ctx.fillRect(x, y, 3, 1);
    }
  }
  ctx.fillStyle = "rgba(126,200,232,0.45)";
  for (let i = 0; i < 8; i++) {
    const rx = sx(450) + ((t * 18 + i * 28) % 90);
    const ry = sx(450) + Math.sin(t * 1.6 + i) * 18 + i * 4;
    if (town.waterMask[Math.round(ry) * INTERIOR + Math.round(rx)]) {
      ctx.fillRect(Math.round(rx), Math.round(ry), 8, 2);
    }
  }

  for (let i = 0; i < town.lanterns.length; i++) {
    const L = town.lanterns[i]!;
    const glow = 0.18 + 0.16 * Math.sin(t * 3.4 + i);
    ctx.fillStyle = `rgba(246, 211, 106, ${glow})`;
    ctx.fillRect(L.x - 10, L.y - 10, 22, 22);
    ctx.fillStyle = `rgba(255, 244, 200, ${glow + 0.12})`;
    ctx.fillRect(L.x - 4, L.y - 4, 10, 10);
  }
  for (let i = 0; i < town.mushrooms.length; i++) {
    const m = town.mushrooms[i]!;
    const glow = 0.16 + 0.14 * Math.sin(t * 2.8 + i * 1.3);
    ctx.fillStyle = `rgba(255, 210, 120, ${glow})`;
    ctx.fillRect(m.x - 8, m.y - 10, 24, 22);
  }

  for (const f of town.fairy) {
    const on = Math.sin(t * 4 + f.phase) > 0.1;
    ctx.fillStyle = on ? "#fff4c8" : "#f6d36a";
    ctx.fillRect(Math.round(f.x), Math.round(f.y + Math.sin(t + f.phase) * 2), 3, 3);
  }

  for (const r of town.ribbons) {
    const x = (r.x + t * (10 + r.s) + Math.sin(t * 0.8 + r.phase) * 18) % INTERIOR;
    const y = (r.y + t * (8 + (r.s % 4)) + Math.cos(t * 0.7 + r.phase) * 12) % INTERIOR;
    ctx.fillStyle = r.c;
    ctx.fillRect(Math.round(x), Math.round(y), r.s, 2);
    ctx.fillRect(Math.round(x + 1), Math.round(y + 2), 2, r.s - 1);
  }

  ctx.fillStyle = "#fff8ee";
  for (let i = 0; i < 14; i++) {
    const x = (hash2(i, 1, 50) * INTERIOR + t * (6 + i)) % INTERIOR;
    const y = (hash2(i, 4, 51) * INTERIOR + t * (10 + (i % 5))) % INTERIOR;
    ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
}
