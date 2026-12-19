import { INTERIOR } from "./layout";
import { drawSprite, hash2, makeCanvas, px } from "./pixels";
import { getIcon } from "./sprites";

const GRASS = ["#6fbf55", "#63b34c", "#79c85e", "#5aaa45", "#84d066"];
const DIRT = ["#c9a06a", "#be945c", "#d4ae78"];
const STONE = ["#cfc6b4", "#c2b8a4", "#d8d0c0"];
const WATER = ["#3d8ec4", "#4aa3d8", "#2f7aaf"];

export interface TownCache {
  canvas: HTMLCanvasElement;
  waterMask: Uint8Array;
  lanterns: { x: number; y: number }[];
  ducks: { x: number; y: number; phase: number }[];
  clouds: { x: number; y: number; s: number }[];
}

function riverY(x: number): number {
  return 210 + Math.sin(x / 46) * 38 + Math.sin(x / 19) * 12;
}

function inRiver(x: number, y: number): boolean {
  const cy = riverY(x);
  const w = 18 + Math.sin(x / 30) * 4;
  return Math.abs(y - cy) < w;
}

function inPond(x: number, y: number): boolean {
  const dx = x - 520;
  const dy = y - 470;
  return dx * dx / 1.3 + dy * dy < 52 * 52;
}

export function buildTown(): TownCache {
  const { canvas, ctx } = makeCanvas(INTERIOR, INTERIOR);
  const waterMask = new Uint8Array(INTERIOR * INTERIOR);
  const lanterns: { x: number; y: number }[] = [];
  const ducks: { x: number; y: number; phase: number }[] = [];

  for (let ty = 0; ty < INTERIOR; ty += 8) {
    for (let tx = 0; tx < INTERIOR; tx += 8) {
      const n = hash2(tx, ty, 7);
      const base = GRASS[Math.floor(n * GRASS.length)]!;
      px(ctx, tx, ty, 8, 8, base);
      if (n > 0.62) px(ctx, tx + 2, ty + 3, 2, 2, "#84d066");
      if (n < 0.28) px(ctx, tx + 5, ty + 1, 2, 1, "#5aaa45");
    }
  }
  for (let y = 0; y < INTERIOR; y++) {
    for (let x = 0; x < INTERIOR; x++) {
      if (inRiver(x, y) || inPond(x, y)) {
        const color = WATER[Math.floor(hash2(x >> 1, y >> 1, 3) * WATER.length)]!;
        waterMask[y * INTERIOR + x] = 1;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // dirt footpaths + cobble plaza
  for (let y = 0; y < INTERIOR; y++) {
    for (let x = 0; x < INTERIOR; x++) {
      if (waterMask[y * INTERIOR + x]) continue;
      const pathH = Math.abs(y - 352) < 10;
      const pathV = Math.abs(x - 352) < 10;
      const ring = Math.abs(Math.hypot(x - 352, y - 352) - 118) < 8;
      const farm = y > 80 && y < 170 && x > 70 && x < 250;
      const tea = y > 500 && y < 620 && x > 80 && x < 240;
      if (pathH || pathV || ring) {
        const n = hash2(x, y, 11);
        px(ctx, x, y, 1, 1, n > 0.55 ? STONE[0]! : n > 0.25 ? STONE[1]! : STONE[2]!);
      } else if (farm || tea) {
        px(ctx, x, y, 1, 1, DIRT[Math.floor(hash2(x >> 1, y >> 1, 5) * DIRT.length)]!);
      }
    }
  }

  // crop rows
  const wheat = getIcon("wheat");
  const tea = getIcon("tea");
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 8; col++) {
      drawSprite(ctx, wheat, 78 + col * 20, 88 + row * 16, 1);
    }
  }
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      drawSprite(ctx, tea, 90 + col * 20, 512 + row * 18, 1);
    }
  }

  // flowers and clover
  const flower = getIcon("flower");
  for (let i = 0; i < 70; i++) {
    const x = 20 + Math.floor(hash2(i, 2, 9) * (INTERIOR - 40));
    const y = 20 + Math.floor(hash2(i, 5, 4) * (INTERIOR - 40));
    if (waterMask[y * INTERIOR + x]) continue;
    if (hash2(i, 8, 1) > 0.45) drawSprite(ctx, flower, x, y, 1);
    else px(ctx, x, y, 2, 2, hash2(i, 1, 2) > 0.5 ? "#f4a0b5" : "#f6d36a");
  }

  // trees
  const tree = getIcon("tree");
  const pine = getIcon("pine");
  const peach = getIcon("peach");
  const bamboo = getIcon("bamboo");
  const treeSpots: [number, number, HTMLCanvasElement][] = [
    [36, 40, tree],
    [70, 28, peach],
    [640, 36, pine],
    [610, 70, tree],
    [40, 640, pine],
    [80, 660, tree],
    [650, 640, peach],
    [620, 600, tree],
    [300, 40, peach],
    [400, 36, tree],
    [280, 650, pine],
    [430, 660, peach],
    [48, 300, bamboo],
    [48, 340, bamboo],
    [640, 300, bamboo],
    [648, 350, bamboo],
    [180, 300, tree],
    [500, 280, peach],
    [200, 430, tree],
    [500, 560, pine],
  ];
  for (const [x, y, spr] of treeSpots) drawSprite(ctx, spr, x, y, 2);

  // stone lanterns + hanging lanterns
  const stone = getIcon("stonelantern");
  const lantern = getIcon("lantern");
  const lanternSpots = [
    [300, 300],
    [400, 300],
    [300, 400],
    [400, 400],
    [250, 352],
    [450, 352],
    [352, 250],
    [352, 450],
  ];
  for (const [x, y] of lanternSpots) {
    drawSprite(ctx, stone, x, y, 2);
    lanterns.push({ x: x + 8, y: y + 4 });
  }
  for (const [x, y] of [
    [320, 250],
    [370, 250],
    [320, 430],
    [370, 430],
  ] as [number, number][]) {
    drawSprite(ctx, lantern, x, y, 2);
    lanterns.push({ x: x + 10, y: y + 10 });
  }

  // pagoda + market
  drawSprite(ctx, getIcon("pagoda"), 328, 300, 3);
  drawSprite(ctx, getIcon("stall"), 250, 330, 2);
  drawSprite(ctx, getIcon("milktea"), 430, 330, 2);
  drawSprite(ctx, getIcon("stall"), 250, 380, 2);
  drawSprite(ctx, getIcon("milktea"), 430, 380, 2);
  drawSprite(ctx, getIcon("stall"), 330, 430, 2);

  // bridges
  const bridge = getIcon("bridge");
  for (let x = 40; x < INTERIOR - 40; x++) {
    const y = riverY(x);
    if (Math.abs(x - 352) < 14 || Math.abs(y - 352) < 14) {
      drawSprite(ctx, bridge, x - 8, y - 10, 2);
      break;
    }
  }
  drawSprite(ctx, bridge, 200, riverY(200) - 10, 2);
  drawSprite(ctx, bridge, 500, riverY(500) - 10, 2);

  // lily pads
  const lily = getIcon("lily");
  for (let i = 0; i < 18; i++) {
    const x = 40 + Math.floor(hash2(i, 3, 12) * (INTERIOR - 80));
    const y = Math.round(riverY(x) + (hash2(i, 7, 2) - 0.5) * 16);
    drawSprite(ctx, lily, x, y, 1);
  }
  drawSprite(ctx, lily, 500, 460, 1);
  drawSprite(ctx, lily, 530, 478, 1);
  drawSprite(ctx, lily, 548, 450, 1);

  ducks.push({ x: 160, y: riverY(160) - 4, phase: 0.2 });
  ducks.push({ x: 430, y: riverY(430) + 2, phase: 1.4 });
  ducks.push({ x: 540, y: 468, phase: 2.1 });

  return {
    canvas,
    waterMask,
    lanterns,
    ducks,
    clouds: [
      { x: 40, y: 24, s: 2 },
      { x: 280, y: 18, s: 2 },
      { x: 520, y: 30, s: 2 },
    ],
  };
}

export function drawTownLive(
  ctx: CanvasRenderingContext2D,
  town: TownCache,
  t: number,
) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(town.canvas, 0, 0);

  // water shimmer
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (let y = 0; y < INTERIOR; y += 3) {
    for (let x = 0; x < INTERIOR; x += 5) {
      if (!town.waterMask[y * INTERIOR + x]) continue;
      const sparkle = Math.sin(t * 3 + x * 0.2 + y * 0.15);
      if (sparkle > 0.72) ctx.fillRect(x, y, 2, 1);
    }
  }

  const duck = getIcon("duck");
  const koi = getIcon("koi");
  for (const d of town.ducks) {
    const bob = Math.round(Math.sin(t * 2 + d.phase) * 1);
    drawSprite(ctx, duck, d.x + Math.sin(t + d.phase) * 6, d.y + bob, 1);
  }
  drawSprite(ctx, koi, 500 + Math.sin(t * 1.4) * 10, 472 + Math.cos(t) * 4, 1);
  drawSprite(ctx, koi, 180 + Math.cos(t * 1.1) * 12, riverY(180) + 4, 1);

  // lantern twinkle
  for (let i = 0; i < town.lanterns.length; i++) {
    const L = town.lanterns[i]!;
    const glow = 0.25 + 0.2 * Math.sin(t * 4 + i);
    ctx.fillStyle = `rgba(246, 211, 106, ${glow})`;
    ctx.fillRect(L.x - 2, L.y - 2, 8, 8);
  }

  // drifting clouds
  const cloud = getIcon("cloud");
  for (const c of town.clouds) {
    const x = ((c.x + t * 12) % (INTERIOR + 40)) - 20;
    ctx.globalAlpha = 0.85;
    drawSprite(ctx, cloud, x, c.y, c.s);
    ctx.globalAlpha = 1;
  }

  // blossom petals
  ctx.fillStyle = "#f4a0b5";
  for (let i = 0; i < 16; i++) {
    const x = (hash2(i, 1, 20) * INTERIOR + t * (8 + i)) % INTERIOR;
    const y = (hash2(i, 4, 21) * INTERIOR + t * (14 + (i % 5))) % INTERIOR;
    ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
}
