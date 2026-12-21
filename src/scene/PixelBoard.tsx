import { useEffect, useMemo, useRef } from "react";
import { TILES, activeTileIdsOf } from "../../shared/board";
import { HOP_MS_PER_TILE, playerColorOf, STOCK_MARKET_UNLOCK_ROUND } from "../../shared/constants";
import { signatureOf } from "../../shared/properties";
import type { ClientGameView, PlayerState, TileRuntime } from "../../shared/types";
import { sfx } from "../audio";
import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  createTourLayout,
  type TourLayout,
} from "./pixel/layout";
import { loadPixelAssets } from "./pixel/assets";
import { getBuildingSprite, getOwnedPlotSprite, getTypeBadgeSprite, makeFlagSprite } from "./pixel/buildings";
import { drawCrispText, drawSprite, drawSpriteFit, ensurePixelFont, px } from "./pixel/pixels";
import { getAvatarPortraitSprite, getAvatarSprite, getIcon, specialIconName } from "./pixel/sprites";
import {
  drawMortgageHatch,
  drawOwnerWash,
  stoneFillOf,
} from "./pixel/tiles";
import { buildTourTown, drawTourTown, TOUR_SKY } from "./pixel/tourTown";

export type CameraCommand = { type: "fit" | "me" | "turn" | "in" | "out"; nonce: number };

interface Cam {
  overview: boolean;
  safeTop?: number;
  safeBottom?: number;
  dockInset?: number;
  x: number;
  y: number;
  zoom: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
}

interface HopState {
  path: number[] | null;
  pending: number[] | null;
  from: number;
  t: number;
  animPos: number;
  hop: number;
  lastKey: string;
  landTile: number;
  dust: DustPuff[];
}

const HOP_SEC = HOP_MS_PER_TILE / 1000;
const DETAIL_ZOOM = 0.78;

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function viewInsets(vw: number, vh: number, dockInset = 284) {
  const mobile = vw < 720 || vh > vw * 1.15;
  return mobile
    ? { top: 120, bottom: Math.max(284, Math.min(dockInset, vh - 250)), left: 4, right: 4 }
    : { top: 78, bottom: 188, left: 188, right: 78 };
}

function fitZoom(vw: number, vh: number, dockInset?: number) {
  const ins = viewInsets(vw, vh, dockInset);
  const availW = Math.max(120, vw - ins.left - ins.right);
  const availH = Math.max(120, vh - ins.top - ins.bottom);
  return Math.max(0.08, Math.min(availW / WORLD_WIDTH, availH / WORLD_HEIGHT));
}

function visibleCenter(vw: number, vh: number, dockInset?: number) {
  const ins = viewInsets(vw, vh, dockInset);
  return {
    x: ins.left + (vw - ins.left - ins.right) / 2,
    y: ins.top + (vh - ins.top - ins.bottom) / 2,
  };
}

function focusWorld(cam: Cam, wx: number, wy: number, vw: number, vh: number) {
  const c = visibleCenter(vw, vh, cam.dockInset);
  cam.x = wx - (c.x - vw / 2) / cam.zoom;
  cam.y = wy - (c.y - vh / 2) / cam.zoom;
}

function fitCamera(cam: Cam, vw: number, vh: number) {
  cam.overview = true;
  const top = 76 + (cam.safeTop ?? 0), bottom = 48 + (cam.safeBottom ?? 0);
  cam.zoom = Math.max(.08, Math.min((vw - 10) / WORLD_WIDTH, (vh - top - bottom) / WORLD_HEIGHT));
  cam.x = WORLD_WIDTH / 2;
  cam.y = WORLD_HEIGHT / 2 - (top - bottom) / (2 * cam.zoom);
}

function clampCam(cam: Cam, vw: number, vh: number) {
  if (cam.overview) { fitCamera(cam, vw, vh); return; }
  const minZ = fitZoom(vw, vh, cam.dockInset);
  cam.zoom = clamp(cam.zoom, minZ, 3.2);
  const center = visibleCenter(vw, vh, cam.dockInset);
  const cx = (center.x - vw/2) / cam.zoom, cy = (center.y - vh/2) / cam.zoom;
  const halfW = Math.min(WORLD_WIDTH / 2, Math.max(0, vw / (2 * cam.zoom) - 128));
  const ins = viewInsets(vw, vh, cam.dockInset);
  const visibleHeight = Math.max(0, vh - ins.top - ins.bottom);
  const halfH = Math.min(WORLD_HEIGHT / 2, Math.max(0, visibleHeight / (2 * cam.zoom) - 96));
  cam.x = clamp(cam.x + cx, halfW, WORLD_WIDTH - halfW) - cx;
  cam.y = clamp(cam.y + cy, halfH, WORLD_HEIGHT - halfH) - cy;
}

function worldToScreen(cam: Cam, wx: number, wy: number, vw: number, vh: number) {
  return {
    x: (wx - cam.x) * cam.zoom + vw / 2,
    y: (wy - cam.y) * cam.zoom + vh / 2,
  };
}

function screenToWorld(cam: Cam, sx: number, sy: number, vw: number, vh: number) {
  return {
    x: (sx - vw / 2) / cam.zoom + cam.x,
    y: (sy - vh / 2) / cam.zoom + cam.y,
  };
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function pawnStackOffset(slot: number, count: number) {
  if (count <= 1) return { x: 0, y: 0 };
  const cols = Math.min(3, count);
  const remaining = Math.min(cols, count - Math.floor(slot / cols) * cols);
  return {
    x: (slot % cols - (remaining - 1) / 2) * (count === 2 ? 31 : 23),
    y: count > 3 ? Math.floor(slot / cols) * 23 - 12 : 0,
  };
}

function pawnDrawScale(count: number) {
  if (count <= 1) return 0.52;
  if (count === 2) return 0.34;
  if (count === 3) return 0.3;
  return 0.25;
}

function pawnAnchor(layout: TourLayout, index: number, slot: number, count: number) {
  const off = pawnStackOffset(slot, count);
  const c = layout.tileCenter(index);
  return { x: c.x + off.x, y: c.y + off.y + (count >= 4 ? -16 : -9) };
}

function spawnDust(hop: HopState, x: number, y: number) {
  for (let i = 0; i < 7; i++) {
    const ang = (Math.PI * 2 * i) / 7 + Math.random() * 0.4;
    hop.dust.push({
      x,
      y: y + 10,
      vx: Math.cos(ang) * (18 + Math.random() * 22),
      vy: Math.sin(ang) * (8 + Math.random() * 10) - 12,
      life: 0.28 + Math.random() * 0.12,
      max: 0.4,
    });
  }
}

function contrastInk(hex: string): string {
  const raw = hex.replace("#", "");
  const n = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const r = Number.parseInt(n.slice(0, 2), 16) || 0;
  const g = Number.parseInt(n.slice(2, 4), 16) || 0;
  const b = Number.parseInt(n.slice(4, 6), 16) || 0;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.62 ? "#2b180c" : "#fff8ee";
}

function ownerOf(state: ClientGameView, rt: TileRuntime) {
  return rt.ownerId ? state.players.find((p) => p.id === rt.ownerId) ?? null : null;
}

function ownerColorOf(owner: PlayerState | null) {
  return owner ? owner.color || playerColorOf(owner.seat) : undefined;
}

function drawBaseTilesLayer(layout: TourLayout, ctx: CanvasRenderingContext2D, state: ClientGameView, selected: number | null) {
  for (const i of layout.ids) {
    const def = TILES[i]!;
    const r = layout.tileRect(i);
    const rt = state.tiles[i]!;
    const c = layout.tileCenter(i);
    ctx.beginPath();
    ctx.roundRect(r.x, r.y + 3, r.w, r.h, 13);
    ctx.fillStyle = "#815838";
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h - 1, 13);
    ctx.fillStyle = def.kind === "city" && selected !== i ? "#fff3d7" : stoneFillOf(def, selected === i);
    ctx.fill();
    ctx.strokeStyle = selected === i ? "#e38726" : "#815838";
    ctx.lineWidth = selected === i ? 4 : 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(r.x + 3, r.y + 3, r.w - 6, r.h - 7, 11);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fff9e9";
    ctx.stroke();
    if (def.kind === "city") {
      if (!rt.ownerId) {
        // A small for-sale sign on grass. Only owned plots get a building.
        const x = c.x - 20, y = r.y + 9;
        px(ctx, x + 2, y + 26, 36, 6, "#a2be77");
        px(ctx, x + 6, y + 23, 25, 7, "#c5d88a");
        px(ctx, x + 18, y + 8, 5, 21, "#855336");
        px(ctx, x + 5, y + 2, 31, 19, "#80543a");
        px(ctx, x + 7, y + 4, 27, 15, "#fae0a5");
        px(ctx, x + 9, y + 6, 23, 11, "#fff3cf");
        px(ctx, x + 14, y + 8, 13, 3, "#bd5c3c");
        px(ctx, x + 16, y + 13, 9, 2, "#bd5c3c");
        px(ctx, x + 3, y + 22, 4, 4, "#f5ae6d");
        px(ctx, x + 32, y + 21, 5, 5, "#f1a0a2");
      }
      px(ctx, c.x-15, r.y+3, 30, 4, def.color ?? "#b69a66");
    } else if (def.kind === "commerce") {
      // Distinct newspaper kiosk; do not reuse the chance gift icon.
      const x = c.x - 20, y = r.y + 11;
      px(ctx,x,y+12,40,29,"#755c49");
      px(ctx,x+3,y+15,34,23,"#f3dcb1");
      px(ctx,x-3,y+7,46,11,"#9a6e62");
      px(ctx,x,y+3,40,7,"#c58876");
      px(ctx,x+8,y+3,4,12,"#f9e9c3");px(ctx,x+28,y+3,4,12,"#f9e9c3");
      px(ctx,x+6,y+18,14,14,"#fff8e4");px(ctx,x+22,y+18,12,14,"#fff8e4");
      for(let n=0;n<3;n++){px(ctx,x+8,y+20+n*3,10,1,"#8a9b92");px(ctx,x+24,y+20+n*3,8,1,"#8a9b92");}
    } else {
      const icon = getIcon(specialIconName(def.kind));
      const size = 42;
      drawSpriteFit(ctx, icon, r.x + (r.w-size)/2, r.y+9, size, size);
    }
  }
}

function drawOwnershipLayer(layout: TourLayout, ctx: CanvasRenderingContext2D, state: ClientGameView) {
  for (const i of layout.ids) {
    const def = TILES[i]!;
    const rt = state.tiles[i]!;
    if (def.kind !== "city" && def.kind !== "rail") continue;
    const owner = ownerOf(state, rt);
    const color = ownerColorOf(owner);
    if (!owner || !color) continue;
    const r = layout.tileRect(i);
    drawOwnerWash(ctx, r.x, r.y, r.w, r.h, color);
    const flag = makeFlagSprite(rt.level, color);
    drawSpriteFit(ctx, flag, r.x + r.w - 20, r.y + 3, 18, 18);
    const avatar = getAvatarPortraitSprite(owner.avatar);
    drawSpriteFit(ctx, avatar, r.x + 3, r.y + 3, 16, 16);
    if (rt.mortgaged) drawMortgageHatch(ctx, r.x, r.y, r.w, r.h);
  }
}

function buildingAnchor(layout: TourLayout, index: number) {
  const r = layout.tileRect(index);
  return { x: r.x + r.w / 2 - 23, y: r.y + 4, size: 46 };
}

function drawBuildingLayer(layout: TourLayout, ctx: CanvasRenderingContext2D, state: ClientGameView) {
  for (const i of layout.ids) {
    const def = TILES[i]!;
    const rt = state.tiles[i]!;
    if (def.kind !== "city" || !rt.ownerId) continue;
    const owner = ownerOf(state, rt);
    const color = ownerColorOf(owner);
    if (!color) continue;
    const visual = rt.propertyType === "signature" ? signatureOf(def.name)?.visual : undefined;
    const sprite =
      rt.level <= 0 || !rt.propertyType
        ? getOwnedPlotSprite()
        : getBuildingSprite(rt.propertyType, rt.level, color, visual);
    const pos = buildingAnchor(layout, i);
    drawSpriteFit(ctx, sprite, pos.x, pos.y, pos.size, pos.size);
    if (rt.level > 0 && rt.propertyType) {
      const badge = getTypeBadgeSprite(rt.propertyType);
      if (badge) drawSpriteFit(ctx, badge, pos.x - 1, pos.y + pos.size - 16, 15, 15);
      px(ctx, pos.x + pos.size - 18, pos.y + pos.size - 13, 18, 11, "#3b2414");
      px(ctx, pos.x + pos.size - 17, pos.y + pos.size - 12, 16, 9, color);
      drawCrispText(ctx, `Lv${rt.level}`, pos.x + pos.size - 9, pos.y + pos.size - 8, {
        size: 8,
        color: contrastInk(color),
        weight: "800",
      });
    }
  }
}

function shortName(def: (typeof TILES)[number]): string {
  if(def.kind === "city") return def.name;
  if(def.kind === "rail") return def.name.replace("北京南站","京南站").replace("上海虹桥站","虹桥站");
  if(def.kind === "sports") return "体彩";
  if(def.kind === "commerce") return "商业风云";
  if(def.kind === "swan") return "大事件";
  if(def.kind === "market") return "黑市";
  if(def.kind === "chance") return "奇遇";
  if(def.kind === "rest") return "停车区";
  if(def.kind === "tax") return "税务局";
  return def.name;
}

// Keep the map fully labelled at overview scale. Prices denote land cost;
// the inspect sheet contains live rent, construction details and owner.
function plotPrice(def: (typeof TILES)[number]) {
  return typeof def.price === "number" ? "¥" + def.price : "";
}
function compactName(def: (typeof TILES)[number]) {
  return def.kind === "commerce" ? "风云" : def.kind === "rest" ? "停车" :
    def.kind === "tax" ? "税务" : shortName(def);
}
function specialPalette(kind: string) {
  return ({ start: "#d7e7b3", chance: "#ffdda0", swan: "#e8cfe8",
    market: "#cfe1d9", commerce: "#f4c9aa", jail: "#e5d9d1",
    hospital: "#eed0d2", tax: "#f3d6a7", rail: "#d5e1ec", stock: "#cce5d7",
    sports: "#bee1d7", rest: "#d6e4f4" } as Record<string,string>)[kind] || "#f6e5c3";
}

function drawOverviewTiles(layout: TourLayout, ctx: CanvasRenderingContext2D, state: ClientGameView, selected: number | null, zoom: number, t: number) {
  const focusAge = state.focusTileAt ? Date.now() - state.focusTileAt : 99999;
  for (const id of layout.ids) {
    const def = TILES[id]!, rt = state.tiles[id]!, r = layout.tileRect(id), c = layout.tileCenter(id);
    const owner = ownerOf(state, rt), color = ownerColorOf(owner);
    const city = def.kind === "city", rail = def.kind === "rail";
    const focused = id === selected || (id === state.focusTileId && focusAge < 2500);
    ctx.fillStyle = "#5a432b";
    ctx.beginPath(); ctx.roundRect(r.x, r.y + 4, r.w, r.h - 2, 8); ctx.fill();
    ctx.fillStyle = city ? "#fff3da" : specialPalette(def.kind);
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h - 3, 8); ctx.fill();
    ctx.strokeStyle = focused ? "#f7b748" : color || "#8d704d";
    ctx.lineWidth = focused ? 4 + Math.sin(t * 8) : color ? 4 : 1.8;
    ctx.stroke();
    if (city || rail) {
      ctx.fillStyle = color || def.color || "#c5ac77";
      ctx.fillRect(r.x + 5, r.y + 4, r.w - 10, 6);
      if (owner) {
        const visual = rt.propertyType === "signature" ? signatureOf(def.name)?.visual : undefined;
        const icon = rail ? getIcon(specialIconName("rail")) : rt.level <= 0 || !rt.propertyType ? getOwnedPlotSprite() :
          getBuildingSprite(rt.propertyType, rt.level, color || "#9b8f70", visual);
        drawSpriteFit(ctx, icon, r.x + 5, r.y + 12, 25, 24);
        drawCrispText(ctx, rt.mortgaged ? "抵押" : "Lv" + rt.level, r.x + r.w - 20, r.y + 23,
          { size: 17, maxWidth: 34, color: "#6b4d36", weight: "700" });
      }
      const label = compactName(def);
      drawCrispText(ctx, label, c.x, r.y + 43, { size: label.length > 3 ? 24 : 30, maxWidth: r.w - 8, color: "#382b20" });
      ctx.font = '700 26px Arial, sans-serif';
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#276748";
      ctx.fillText(plotPrice(def), c.x, r.y + 69, r.w - 8);
    } else {
      const label = compactName(def);
      const icon = getIcon(specialIconName(def.kind));
      drawSpriteFit(ctx, icon, c.x - 15, r.y + 8, 30, 30);
      drawCrispText(ctx, label, c.x, r.y + 53, { size: label.length > 3 ? 24 : 30, maxWidth: r.w - 8, color: "#382b20" });
      if (def.kind === "stock" && state.round < STOCK_MARKET_UNLOCK_ROUND) {
        drawCrispText(ctx, "未开市", c.x, r.y + 73, { size: 17, color: "#79634b" });
      }
    }
    if (rt.trap === "bomb") drawSpriteFit(ctx, getIcon("bomb"), r.x + r.w - 24, r.y + 4, 22, 22);
  }
}

function drawDynamicTextLayer(layout: TourLayout, ctx: CanvasRenderingContext2D, state: ClientGameView, zoom: number) {
  for (const id of layout.ids) {
    const def = TILES[id]!, r = layout.tileRect(id);
    const title = def.kind === "stock" && state.round < STOCK_MARKET_UNLOCK_ROUND ? "股市休市" : shortName(def);
    const owner = ownerOf(state, state.tiles[id]!);
    const bg = ownerColorOf(owner) || "#fff3d7";
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(r.x+3, r.y+50, r.w-6, r.h-54, 6);ctx.fill();
    drawCrispText(ctx, title, r.x + r.w/2, r.y + (def.price ? 60 : 67),
      { size: title.length > 3 ? 20 : 22, color: contrastInk(bg), maxWidth: r.w - 7 });
    if (def.price) {
      ctx.font = '700 17px Arial, sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = contrastInk(bg); ctx.fillText(plotPrice(def), r.x + r.w / 2, r.y + 77, r.w - 7);
    }
  }
}

function overviewPawnAnchor(layout: TourLayout, id: number, slot: number, count: number) {
  const r = layout.tileRect(id);
  const delta = count === 1 ? 0 : (slot - (count - 1) / 2) * Math.min(18, 90 / count);
  return { x: r.x + r.w / 2 + delta, y: r.y + 8 };
}
function drawOverviewPawn(ctx: CanvasRenderingContext2D, p: PlayerState, x: number, y: number, count: number, active: boolean, hopping: boolean, frac: number) {
  if (p.bankrupt) return;
  const radius = count === 1 ? 15 : 10;
  const yy = y - (hopping ? Math.sin(frac * Math.PI) * 18 : 0);
  ctx.beginPath();ctx.arc(x,yy,radius,0,Math.PI*2);ctx.fillStyle=p.color || playerColorOf(p.seat);ctx.fill();
  ctx.strokeStyle=active?"#ffe9a4":"#fff7e7";ctx.lineWidth=active?4:2;ctx.stroke();
  if(count <= 2) drawSpriteFit(ctx,getAvatarPortraitSprite(p.avatar),x-radius+2,yy-radius+2,(radius-2)*2,(radius-2)*2);
  else drawCrispText(ctx,String(p.seat+1),x,yy,{size:15,color:contrastInk(p.color||playerColorOf(p.seat))});
}

function drawTrapFocusLayer(layout: TourLayout, zoom: number,
  ctx: CanvasRenderingContext2D,
  state: ClientGameView,
  selected: number | null,
  t: number,
) {
  for (const i of layout.ids) {
    const rt = state.tiles[i]!;
    const r = layout.tileRect(i);
    if (rt.trap === "bomb") drawSprite(ctx, getIcon("bomb"), r.x + 42, r.y + 44, 1);
  }
  if (selected !== null && layout.has(selected)) {
    const r = layout.tileRect(selected);
    ctx.strokeStyle = "rgba(246, 211, 106, 0.95)";
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  }
  const focusId = state.focusTileId;
  const focusAge = state.focusTileAt ? Date.now() - state.focusTileAt : 99999;
  if (focusId !== null && focusId !== undefined && layout.has(focusId) && focusAge < 2500) {
    const fr = layout.tileRect(focusId);
    const pulse = 0.45 + Math.sin(t * 10) * 0.35;
    ctx.strokeStyle = `rgba(246, 211, 106, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(fr.x + 1, fr.y + 1, fr.w - 2, fr.h - 2);
    ctx.fillStyle = `rgba(255, 244, 200, ${0.18 + pulse * 0.18})`;
    ctx.fillRect(fr.x + 2, fr.y + 2, fr.w - 4, fr.h - 4);
    if (zoom >= DETAIL_ZOOM) return; // Close-up already names the plot.
    const call = TILES[focusId]!.name;
    const cw = Math.max(54, call.length * 14 + 12);
    px(ctx, fr.x + fr.w / 2 - cw / 2, fr.y - 18, cw, 16, "#3b2414");
    px(ctx, fr.x + fr.w / 2 - cw / 2 + 1, fr.y - 17, cw - 2, 14, "#fff4c8");
    drawCrispText(ctx, call, fr.x + fr.w / 2, fr.y - 10, { size: 13 });
  }
}

function drawPawn(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  x: number,
  y: number,
  hopFrac: number,
  hopping: boolean,
  active: boolean,
  moving: boolean,
  bubble: string | undefined,
  moveTag: string | undefined,
  t: number,
  scale: number,
  showName: boolean,
  stockGod: boolean,
) {
  if (player.bankrupt) return;
  const color = player.color || playerColorOf(player.seat);
  const idle = hopping ? 0 : Math.sin(t * 3.1 + player.seat) * 2.2;
  const arc = hopping ? Math.sin(hopFrac * Math.PI) * 22 : 0;
  const squash = hopping
    ? hopFrac < 0.18
      ? 0.82 + hopFrac
      : hopFrac > 0.82
        ? 1.18 - (hopFrac - 0.82)
        : 1.08
    : 1 + Math.sin(t * 3.1 + player.seat) * 0.03;
  const stretch = hopping ? 2 - squash : 1;
  const py = y - arc + idle;
  const sprite = getAvatarSprite(player.avatar);
  const fit = (80 * scale) / Math.max(1, sprite.height);
  const sw = sprite.width * fit;
  const sh = sprite.height * fit;

  ctx.save();
  ctx.fillStyle = "rgba(40, 24, 12, 0.28)";
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 12, 12 * scale + 6, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const glow = 0.45 + Math.sin(t * 5 + player.seat) * 0.25;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.28 + glow * 0.25;
  ctx.beginPath();
  ctx.ellipse(x, y + 11, 16 * scale + 8, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#3b2414";
  ctx.beginPath();
  ctx.ellipse(x, y + 10, 14 * scale + 6, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y + 10, 12 * scale + 5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff8ee";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (active || moving) {
    const pulse = 0.55 + Math.sin(t * 6) * 0.35;
    ctx.strokeStyle = moving ? `rgba(255,255,255,${0.55 + pulse * 0.4})` : `rgba(246,211,106,${0.55 + pulse * 0.4})`;
    ctx.lineWidth = moving ? 3 : 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 16 * scale + 10 + pulse * 3, 8 + pulse * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = active ? "#f6d36a" : "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, py - 12, 18 * scale + 12 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(x, py);
  ctx.scale(squash, stretch);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(-sw / 2), Math.round(-sh + 6), Math.round(sw), Math.round(sh));
  ctx.restore();

  if (showName) {
    const label = player.name.slice(0, 4);
    const tw = Math.max(28, label.length * 10 + 8);
    px(ctx, x - tw / 2, py - sh - 10, tw, 13, "#3b2414");
    px(ctx, x - tw / 2 + 1, py - sh - 9, tw - 2, 11, color);
    drawCrispText(ctx, label, x, py - sh - 4, { size: 9, color: contrastInk(color) });
  }

  if (stockGod) {
    px(ctx, x - 22, py - sh - 8, 44, 12, "#3b2414");
    px(ctx, x - 21, py - sh - 7, 42, 10, "#f6d36a");
    drawCrispText(ctx, "👑股神", x, py - sh - 2, { size: 8, color: "#3b2414", weight: "800" });
  }

  if (moveTag) {
    const tw = Math.min(132, moveTag.length * 10 + 12);
    px(ctx, x - tw / 2, py - sh - 22, tw, 14, "#3b2414");
    px(ctx, x - tw / 2 + 1, py - sh - 21, tw - 2, 12, "#fff4c8");
    drawCrispText(ctx, moveTag, x, py - sh - 15, { size: 9, maxWidth: tw - 6 });
  } else if (bubble) {
    const bw = Math.min(90, bubble.length * 10 + 10);
    px(ctx, x - bw / 2, py - sh - 20, bw, 14, "#3b2414");
    px(ctx, x - bw / 2 + 1, py - sh - 19, bw - 2, 12, "#fff3bf");
    drawCrispText(ctx, bubble.slice(0, 8), x, py - sh - 13, { size: 9 });
  }
}

function drawDust(ctx: CanvasRenderingContext2D, dust: DustPuff[]) {
  for (const p of dust) {
    const a = Math.max(0, p.life / p.max);
    ctx.fillStyle = `rgba(232, 214, 170, ${0.75 * a})`;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    ctx.fillStyle = `rgba(90, 58, 34, ${0.35 * a})`;
    ctx.fillRect(Math.round(p.x + 2), Math.round(p.y + 1), 2, 2);
  }
}

function drawFloatLayer(layout: TourLayout,
  ctx: CanvasRenderingContext2D,
  state: ClientGameView,
  floats: { id: string; playerId: string; amount: number; born: number; tileId?: number; tag?: string }[],
  now: number,
) {
  const rows = new Map<number, number>();
  for (const f of floats) {
    const owner = state.players.find((pl) => pl.id === f.playerId);
    const tileId = f.tileId ?? owner?.position ?? 0;
    if (!layout.has(tileId)) continue;
    const c = layout.tileCenter(tileId);
    const age = (now - f.born) / 2200;
    const row = rows.get(tileId) ?? 0;
    rows.set(tileId, row + 1);
    const floatY = c.y - 62 - row * 36 - age * 16;
    const label = `${f.amount > 0 ? "+" : "-"}¥${Math.abs(f.amount).toLocaleString("zh-CN")}`;
    if (f.tag) {
      drawCrispText(ctx, f.tag, c.x, floatY - 16, {
        size: 11,
        color: "#fff8ee",
        weight: "800",
        stroke: "#1a1008",
        strokeWidth: 4,
      });
    }
    drawCrispText(ctx, label, c.x, floatY, {
      size: 15,
      color: f.amount >= 0 ? "#3dff7a" : "#ff6b5a",
      weight: "800",
      stroke: "#1a1008",
      strokeWidth: 4,
    });
  }
}

function moveKeyOf(view: ClientGameView) {
  const m = view.lastMove;
  return m ? `${m.playerId}-${m.from}-${m.to}-${view.round}-${m.path.join(",")}` : "";
}

export function PixelBoard({
  state,
  selectedTile,
  onSelectTile,
  bubbles,
  holdHop = false,
  holdFloats = false,
  cameraCmd,
  onHopBusy,
}: {
  state: ClientGameView;
  selectedTile: number | null;
  onSelectTile?: (id: number) => void;
  bubbles: Record<string, string>;
  holdHop?: boolean;
  holdFloats?: boolean;
  cameraCmd?: CameraCommand | null;
  onHopBusy?: (busy: boolean) => void;
}) {
  // Snapshots may contain a new array on every broadcast, even when the
  // route is identical. Only change geometry when its ordered IDs change.
  const routeKey = activeTileIdsOf(state).join(",");
  const layout = useMemo(() => createTourLayout(routeKey.split(",").map(Number)), [routeKey]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef<Cam>({ overview: true, x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, zoom: 1.15 });
  const townRef = useRef<HTMLCanvasElement | null>(null);
  const hopsRef = useRef<Record<string, HopState>>({});
  const floatsRef = useRef<{ id: string; playerId: string; amount: number; born: number; tileId?: number; tag?: string }[]>([]);
  const lastActionId = useRef("");
  const seenCashRef = useRef<Set<string> | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ active: false, moved: false, lx: 0, ly: 0, pinch: 0 });
  const followRef = useRef<false | "me" | "turn">(false);
  const initialMove = useRef(moveKeyOf(state));
  const lastCmd = useRef(0);
  const stateRef = useRef(state);
  const selectedRef = useRef(selectedTile);
  const bubblesRef = useRef(bubbles);
  const holdHopRef = useRef(holdHop);
  const holdFloatsRef = useRef(holdFloats);
  const onSelectRef = useRef(onSelectTile);
  const onHopBusyRef = useRef(onHopBusy);
  const hopBusyRef = useRef(false);
  stateRef.current = state;
  selectedRef.current = selectedTile;
  bubblesRef.current = bubbles;
  holdHopRef.current = holdHop;
  holdFloatsRef.current = holdFloats;
  onSelectRef.current = onSelectTile;
  onHopBusyRef.current = onHopBusy;

  useEffect(() => {
    void ensurePixelFont();
    void loadPixelAssets();
  }, []);

  useEffect(() => {
    townRef.current = buildTourTown(layout);
  }, [layout]);

  useEffect(() => {
    if (!state.dice) return;
    sfx.dice();
  }, [state.dice?.[0], state.dice?.[1], state.lastMove?.to]);

  useEffect(() => {
    if (!cameraCmd || cameraCmd.nonce === lastCmd.current) return;
    lastCmd.current = cameraCmd.nonce;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const vw = canvas.clientWidth;
    const vh = canvas.clientHeight;
    const cam = camRef.current;
    if (cameraCmd.type === "fit") {
      followRef.current = false;
      fitCamera(cam, vw, vh);
    } else if (cameraCmd.type === "me" || cameraCmd.type === "turn") {
      cam.overview = false;
      followRef.current = cameraCmd.type;
      const me = cameraCmd.type === "turn" ? state.players[state.turnIndex] : state.players.find((p) => p.id === state.youId);
      if (me) {
        const c = layout.tileCenter(me.position);
        cam.zoom = Math.max(fitZoom(vw, vh, cam.dockInset) * 2.2, vw < 720 ? 1.18 : 1.08);
        focusWorld(cam, c.x, c.y, vw, vh);
      }
    } else if (cameraCmd.type === "in") {
      cam.overview = false;
      cam.zoom = Math.max(.85, cam.zoom * 1.22);
    } else if (cameraCmd.type === "out") {
      if (cam.overview || cam.zoom / 1.22 < .65) { followRef.current = false; fitCamera(cam, vw, vh); }
      else cam.zoom /= 1.22;
    }
    clampCam(cam, vw, vh);
  }, [cameraCmd, state.players, state.youId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    let last = performance.now();
    let lastDashboardKey = "";
    const root = canvas.closest<HTMLElement>(".game-root");

    const resize = () => {
      const layout = layoutRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const root = canvas.closest<HTMLElement>(".game-root");
      const css = root && getComputedStyle(root);
      camRef.current.safeTop = css ? parseFloat(css.getPropertyValue("--safe-top")) || 0 : 0;
      camRef.current.safeBottom = css ? parseFloat(css.getPropertyValue("--safe-bottom")) || 0 : 0;
      if (camRef.current.overview) fitCamera(camRef.current, w, h);
      else {
        const view=stateRef.current;
        const player=followRef.current === "me" ? view.players.find(p=>p.id===view.youId) : view.players[view.turnIndex];
        if(followRef.current && player){const c=layout.tileCenter(player.position);focusWorld(camRef.current,c.x,c.y,w,h);}
        clampCam(camRef.current,w,h);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Rail transfers and multi-choice actions grow the mobile dock. Avoid
    // putting the active pawn behind it, without resetting a manual pan.
    const dock = canvas.closest(".game-root")?.querySelector<HTMLElement>(".tour-controls");
    const dockObserver = new ResizeObserver(() => {
      if (!dock) return;
      const cam = camRef.current;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const overview = cam.overview;
      cam.dockInset = w <= 720 ? canvas.getBoundingClientRect().bottom - dock.getBoundingClientRect().top + 10 : undefined;
      if (overview) fitCamera(cam, w, h);
    });
    if (dock) dockObserver.observe(dock);

    const tick = (now: number) => {
      const layout = layoutRef.current;
      const dt = clamp((now - last) / 1000, 0, .05);
      last = now;
      const t = now / 1000;
      const view = stateRef.current;
      const vw = canvas.clientWidth;
      const vh = canvas.clientHeight;
      const cam = camRef.current;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = TOUR_SKY;
      ctx.fillRect(0, 0, vw, vh);

      if (followRef.current) {
        const actor = view.lastMove && hopsRef.current[view.lastMove.playerId]?.path
          ? view.players.find(p => p.id === view.lastMove?.playerId) : view.players[view.turnIndex];
        const me = followRef.current === "me" ? view.players.find((p) => p.id === view.youId) : actor;
        if (me) {
          const hop = hopsRef.current[me.id];
          const freshMove = view.lastMove?.playerId === me.id && view.lastMove.path.length &&
            hop?.lastKey !== moveKeyOf(view);
          const c = { ...layout.tileCenter(freshMove ? view.lastMove!.from : hop?.pending ? hop.from : me.position) };
          if (hop?.path?.length) {
            const step = Math.min(hop.path.length - 1, Math.floor(hop.t));
            const a = layout.tileCenter(step ? hop.path[step - 1]! : hop.from);
            const b = layout.tileCenter(hop.path[step]!);
            c.x = lerp(a.x, b.x, hop.t - step);
            c.y = lerp(a.y, b.y, hop.t - step);
          }
          const target = { ...cam };
          focusWorld(target, c.x, c.y, vw, vh);
          cam.x += (target.x - cam.x) * (1 - Math.exp(-dt * (hop?.path ? 12 : 6)));
          cam.y += (target.y - cam.y) * (1 - Math.exp(-dt * (hop?.path ? 12 : 6)));
        }
      }
      clampCam(cam, vw, vh);
      canvas.dataset.camX = cam.x.toFixed(2);
      canvas.dataset.camY = cam.y.toFixed(2);
      canvas.dataset.camZoom = cam.zoom.toFixed(3);
      const dashboardKey = [cam.overview, vw, vh, layout.rows, cam.safeTop, cam.safeBottom].join(":");
      if (root && dashboardKey !== lastDashboardKey) {
        lastDashboardKey = dashboardKey;
        root.dataset.boardView = cam.overview ? "overview" : "detail";
        if (cam.overview) {
          const p = worldToScreen(cam, layout.inner.x, layout.inner.y, vw, vh);
          root.style.setProperty("--board-inner-left", p.x.toFixed(2) + "px");
          root.style.setProperty("--board-inner-top", p.y.toFixed(2) + "px");
          root.style.setProperty("--board-inner-width", (layout.inner.w * cam.zoom).toFixed(2) + "px");
          root.style.setProperty("--board-inner-height", (layout.inner.h * cam.zoom).toFixed(2) + "px");
          canvas.dataset.plotWidth = (layout.tileRect(layout.ids[0]!).w * cam.zoom).toFixed(2);
          canvas.dataset.plotHeight = (layout.tileRect(layout.ids[0]!).h * cam.zoom).toFixed(2);
        }
      }

      ctx.save();
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const town = townRef.current;
      drawTourTown(ctx, town);
      if (cam.overview) drawOverviewTiles(layout, ctx, view, selectedRef.current, cam.zoom, t);
      else {
        drawBaseTilesLayer(layout, ctx, view, selectedRef.current);
        drawOwnershipLayer(layout, ctx, view);
        drawBuildingLayer(layout, ctx, view);
        drawDynamicTextLayer(layout, ctx, view, cam.zoom);
        drawTrapFocusLayer(layout, cam.zoom, ctx, view, selectedRef.current, t);
      }

      let anyHopBusy = false;
      const cur = view.players[view.turnIndex];
      const mover = view.lastMove ? view.players.find((p) => p.id === view.lastMove!.playerId) : undefined;
      const diceTotal = view.dice ? view.dice[0] + (view.dice[1] || 0) : view.lastMove?.path.length ?? 0;
      const moveTag = mover && diceTotal ? `${mover.name} 掷出 ${diceTotal} 点` : undefined;
      for (const p of view.players) {
        let hopState = hopsRef.current[p.id];
        if (!hopState) {
          hopState = {
            path: null,
            pending: null,
            from: p.position,
            t: 0,
            animPos: p.position,
            hop: 0,
            lastKey: initialMove.current,
            landTile: p.position,
            dust: [],
          };
          hopsRef.current[p.id] = hopState;
        }
        const moveKey = moveKeyOf(view);
        if (view.lastMove && view.lastMove.playerId === p.id && view.lastMove.path.length && hopState.lastKey !== moveKey) {
          hopState.pending = [...view.lastMove.path];
          hopState.from = view.lastMove.from;
          hopState.path = null;
          hopState.t = 0;
          hopState.lastKey = moveKey;
          hopState.animPos = view.lastMove.from;
        } else if (!hopState.path && !hopState.pending) {
          hopState.animPos = p.position;
        }
        if (!holdHopRef.current && hopState.pending) {
          hopState.path = hopState.pending;
          hopState.pending = null;
          hopState.t = 0;
          hopState.from = hopState.from;
          hopState.landTile = hopState.from;
        }
        let hopFrac = 0;
        let hopping = false;
        let drawPos = hopState.path || hopState.pending ? hopState.animPos : p.position;
        let fromTile = drawPos;
        let toTile = drawPos;
        if (hopState.path && hopState.path.length) {
          hopping = true;
          hopState.t += dt / HOP_SEC;
          const idx = clamp(Math.floor(hopState.t), 0, hopState.path.length - 1);
          hopFrac = Math.min(1, hopState.t - idx);
          fromTile = idx === 0 ? hopState.from : hopState.path[idx - 1]!;
          toTile = hopState.path[idx]!;
          hopState.animPos = toTile;
          hopState.hop = hopFrac;
          if (toTile !== hopState.landTile && hopFrac < 0.2) {
            hopState.landTile = toTile;
            sfx.hop();
            const mates = view.players.filter((o) => !o.bankrupt && o.position === toTile);
            const slot = Math.max(0, mates.findIndex((o) => o.id === p.id));
            const land = pawnAnchor(layout, toTile, slot, mates.length);
            spawnDust(hopState, land.x, land.y);
          }
          drawPos = toTile;
          if (hopState.t >= hopState.path.length) {
            hopState.path = null;
            hopState.animPos = p.position;
            hopping = false;
            hopFrac = 0;
            fromTile = p.position;
            toTile = p.position;
            drawPos = p.position;
          }
        }
        for (const puff of hopState.dust) {
          puff.life -= dt;
          puff.x += puff.vx * dt;
          puff.y += puff.vy * dt;
          puff.vy += 40 * dt;
        }
        hopState.dust = hopState.dust.filter((d) => d.life > 0);

        const others = view.players.filter((o) => !o.bankrupt && o.position === drawPos);
        const slot = Math.max(0, others.findIndex((o) => o.id === p.id));
        const count = Math.max(1, others.length);
        const a = cam.overview ? overviewPawnAnchor(layout, fromTile, slot, count) : pawnAnchor(layout, fromTile, slot, count);
        const b = cam.overview ? overviewPawnAnchor(layout, toTile, slot, count) : pawnAnchor(layout, toTile, slot, count);
        const x = hopping ? lerp(a.x, b.x, hopFrac) : b.x;
        const y = hopping ? lerp(a.y, b.y, hopFrac) : b.y;
        const moving = Boolean((hopState.path || hopState.pending) && view.lastMove?.playerId === p.id);
        if (hopState.path || hopState.pending) anyHopBusy = true;
        drawDust(ctx, hopState.dust);
        if (cam.overview) drawOverviewPawn(ctx, p, x, y, count, cur?.id === p.id, hopping, hopFrac);
        else if(cam.zoom < .5) {
          const radius=(count > 1 ? 4 : Math.min(11, 45*cam.zoom))/cam.zoom;
          if (count > 1) {
            const d = pawnStackOffset(slot,count);
            ctx.save();
            ctx.translate(d.x*(.39/cam.zoom-1),d.y*(.39/cam.zoom-1));
          }
          ctx.fillStyle=p.color||playerColorOf(p.seat);
          if(!p.bankrupt){
            ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
            ctx.strokeStyle=cur?.id===p.id?"#ffedaa":"#fff8ee";ctx.lineWidth=2/cam.zoom;ctx.stroke();
            if (count === 1) drawCrispText(ctx,String(p.seat+1),x,y,{size:13/cam.zoom,color:"#47362b"});
          }
          if (count > 1) ctx.restore();
        } else drawPawn(
          ctx,
          p,
          x,
          y,
          hopFrac,
          hopping,
          cur?.id === p.id,
          moving,
          bubblesRef.current[p.id],
          moving ? moveTag : undefined,
          t,
          pawnDrawScale(count),
          count === 1 && cam.zoom >= 1.35 && !moving && !bubblesRef.current[p.id] && view.stockGodId !== p.id,
          view.stockGodId === p.id,
        );
      }
      if (anyHopBusy !== hopBusyRef.current) {
        hopBusyRef.current = anyHopBusy;
        onHopBusyRef.current?.(anyHopBusy);
      }

      const stacked = new Map<number, number>();
      for (const p of view.players) {
        if (p.bankrupt) continue;
        stacked.set(p.position, (stacked.get(p.position) ?? 0) + 1);
      }
      for (const [tileId, count] of stacked) {
        if (cam.overview || count < 2 || cam.zoom < .5 || count > 3) continue;
        const c = layout.tileCenter(tileId);
        px(ctx, c.x + 10, c.y - 22, 18, 12, "#3b2414");
        px(ctx, c.x + 11, c.y - 21, 16, 10, "#fff4c8");
        drawCrispText(ctx, `×${count}`, c.x + 19, c.y - 16, { size: 8, color: "#3b2414", weight: "800" });
      }


      const cashFlows = view.cashFlows ?? [];
      if (!seenCashRef.current) {
        seenCashRef.current = new Set(cashFlows.map((flow) => flow.id));
      } else if (!holdFloatsRef.current) {
        const spawned: typeof floatsRef.current = [];
        for (const flow of cashFlows) {
          if (seenCashRef.current.has(flow.id) || !flow.delta) continue;
          seenCashRef.current.add(flow.id);
          spawned.push({
            id: flow.id,
            playerId: flow.playerId,
            amount: flow.delta,
            born: now,
            tileId: flow.tileId,
            tag: flow.reason || undefined,
          });
        }
        if (spawned.length) floatsRef.current = [...floatsRef.current, ...spawned].slice(-16);
      }
      if (!holdFloatsRef.current && view.lastAction && view.lastAction.id !== lastActionId.current) {
        lastActionId.current = view.lastAction.id;
        const crit = (view.lastAction.text ?? "").includes("夜市暴击");
        if (crit) {
          floatsRef.current = floatsRef.current.map((f) =>
            f.playerId === view.lastAction?.actorId || f.playerId === view.lastAction?.targetId
              ? { ...f, tag: "🎆 夜市暴击 ×2.8！" }
              : f,
          );
        }
        if (!(view.cashFlows ?? []).length) {
          floatsRef.current = view.lastAction.deltas
            .filter((d) => d.amount !== 0)
            .map((d, i) => ({
              id: `${view.lastAction!.id}-${i}`,
              playerId: d.playerId,
              amount: d.amount,
              born: now,
              tileId: d.tileId,
              tag: crit ? "🎆 夜市暴击 ×2.8！" : d.reason,
            }));
        }
      }
      floatsRef.current = floatsRef.current.filter((f) => now - f.born < 2200);
      drawFloatLayer(layout, ctx, view, floatsRef.current, now);

      ctx.restore();

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dockObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const local = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onDown = (e: PointerEvent) => {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* iOS Safari may reject capture */
      }
        const p = local(e);
      pointers.current.set(e.pointerId, p);
      drag.current.active = true;
      drag.current.moved = pointers.current.size > 1;
      drag.current.lx = p.x;
      drag.current.ly = p.y;
      if (pointers.current.size === 2) {
        const pts = [...pointers.current.values()];
        drag.current.pinch = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      if (e.cancelable) e.preventDefault();
      const p = local(e);
      pointers.current.set(e.pointerId, p);
      const cam = camRef.current;
      const vw = canvas.clientWidth;
      const vh = canvas.clientHeight;
      if (pointers.current.size === 2) {
        const pts = [...pointers.current.values()];
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (drag.current.pinch > 0) {
          const midX = (pts[0]!.x + pts[1]!.x) / 2;
          const midY = (pts[0]!.y + pts[1]!.y) / 2;
          const before = screenToWorld(cam, midX, midY, vw, vh);
          cam.overview = false;
          cam.zoom *= dist / drag.current.pinch;
          clampCam(cam, vw, vh);
          const after = screenToWorld(cam, midX, midY, vw, vh);
          cam.x += before.x - after.x;
          cam.y += before.y - after.y;
          clampCam(cam, vw, vh);
        }
        drag.current.pinch = dist;
        drag.current.moved = true;
        followRef.current = false;
        return;
      }
      const dx = p.x - drag.current.lx;
      const dy = p.y - drag.current.ly;
      if (!drag.current.moved && Math.hypot(dx, dy) <= 6) return;
      drag.current.moved = true;
      if (drag.current.moved && !cam.overview) {
        followRef.current = false;
        cam.x -= dx / cam.zoom;
        cam.y -= dy / cam.zoom;
        clampCam(cam, vw, vh);
      }
      drag.current.lx = p.x;
      drag.current.ly = p.y;
    };
    const onUp = (e: PointerEvent) => {
      const p = local(e);
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) drag.current.pinch = 0;
      if (pointers.current.size === 1) {
        const left = [...pointers.current.values()][0]!;
        drag.current.lx = left.x; drag.current.ly = left.y;
      }
      if (e.type === "pointerup" && !drag.current.moved && pointers.current.size === 0) {
        const cam = camRef.current;
        const w = screenToWorld(cam, p.x, p.y, canvas.clientWidth, canvas.clientHeight);
        const tile = layoutRef.current.hitTile(w.x, w.y);
        if (tile !== null) {
          onSelectRef.current?.(tile);
        }
      }
      if (pointers.current.size === 0) drag.current.active = false;
    };
    const onWheel = (e: WheelEvent) => {
        e.preventDefault();
      const cam = camRef.current;
      const vw = canvas.clientWidth;
      const vh = canvas.clientHeight;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = screenToWorld(cam, sx, sy, vw, vh);
      if (cam.overview && e.deltaY > 0) return;
      cam.overview = false;
      cam.zoom *= e.deltaY > 0 ? 0.9 : 1.1;
      clampCam(cam, vw, vh);
      const after = screenToWorld(cam, sx, sy, vw, vh);
      cam.x += before.x - after.x;
      cam.y += before.y - after.y;
      clampCam(cam, vw, vh);
      followRef.current = false;
    };
    const blockNative = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove, { passive: false });
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("touchmove", blockNative, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("touchmove", blockNative);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="pixel-board"
      data-active-tiles={routeKey}
      data-map-phase={state.mapPhase}
      aria-label={`第 ${state.round} 轮，百城物语 · 环游小镇 ${layout.ids.length} 格`}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        touchAction: "none",
        imageRendering: "pixelated",
      }}
    />
  );
}

export { worldToScreen };
