import { useEffect, useRef } from "react";
import { TILES, isTileIdActive, tileBoardLabel } from "../../shared/board";
import { BOARD_SIZE, HOP_MS_PER_TILE, playerColorOf } from "../../shared/constants";
import { signatureOf } from "../../shared/properties";
import type { ClientGameView, PlayerState, TileRuntime } from "../../shared/types";
import { sfx } from "../audio";
import {
  BOARD,
  INTERIOR,
  TILE,
  hitTile,
  tileCenter,
  tileRect,
} from "./pixel/layout";
import { loadPixelAssets } from "./pixel/assets";
import { getBuildingSprite, getOwnedPlotSprite, getTypeBadgeSprite, makeFlagSprite } from "./pixel/buildings";
import { drawCrispText, drawSprite, drawSpriteFit, ensurePixelFont, px } from "./pixel/pixels";
import { getAvatarPortraitSprite, getAvatarSprite, getIcon, specialIconName } from "./pixel/sprites";
import {
  drawBoardWoodFrame,
  drawCreamTile,
  drawMortgageHatch,
  drawOwnerWash,
  drawRegionBar,
  stoneFillOf,
} from "./pixel/tiles";
import { buildTown, drawCourtyard, drawTownLive, type TownCache } from "./pixel/town";

export type CameraCommand = { type: "fit" | "me" | "in" | "out"; nonce: number };

interface Cam {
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
const COURT_PAD = 96;

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function viewInsets(vw: number, vh: number) {
  const mobile = vw < 720 || vh > vw * 1.15;
  return mobile
    ? { top: 92, bottom: 236, left: 4, right: 4 }
    : { top: 78, bottom: 188, left: 188, right: 78 };
}

function fitZoom(vw: number, vh: number) {
  const ins = viewInsets(vw, vh);
  const availW = Math.max(120, vw - ins.left - ins.right);
  const availH = Math.max(120, vh - ins.top - ins.bottom);
  return Math.max(0.28, Math.min(availW / BOARD, availH / BOARD));
}

function visibleCenter(vw: number, vh: number) {
  const ins = viewInsets(vw, vh);
  return {
    x: ins.left + (vw - ins.left - ins.right) / 2,
    y: ins.top + (vh - ins.top - ins.bottom) / 2,
  };
}

function focusWorld(cam: Cam, wx: number, wy: number, vw: number, vh: number) {
  const c = visibleCenter(vw, vh);
  cam.x = wx - (c.x - vw / 2) / cam.zoom;
  cam.y = wy - (c.y - vh / 2) / cam.zoom;
}

function fitCamera(cam: Cam, vw: number, vh: number) {
  cam.zoom = fitZoom(vw, vh);
  focusWorld(cam, BOARD / 2, BOARD / 2, vw, vh);
}

function clampCam(cam: Cam, vw: number, vh: number) {
  const minZ = fitZoom(vw, vh);
  cam.zoom = clamp(cam.zoom, minZ, 3.2);
  const visW = vw / cam.zoom;
  const visH = vh / cam.zoom;
  const slackX = Math.max(96, visW * 0.42);
  const slackY = Math.max(140, visH * 0.5);
  cam.x = clamp(cam.x, -slackX, BOARD + slackX);
  cam.y = clamp(cam.y, -slackY, BOARD + slackY);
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
  const spread = Math.min(22, 8 + count * 2.4);
  const t = count === 1 ? 0.5 : slot / (count - 1);
  const ang = -Math.PI * 0.92 + t * Math.PI * 0.84;
  return {
    x: Math.cos(ang) * spread,
    y: Math.sin(ang) * (count >= 4 ? 11 : 9) + 2,
  };
}

function pawnDrawScale(count: number) {
  if (count <= 1) return 0.42;
  if (count === 2) return 0.34;
  if (count === 3) return 0.3;
  return 0.26;
}

function pawnAnchor(index: number, slot: number, count: number) {
  const off = pawnStackOffset(slot, count);
  const c = tileCenter(index);
  const rect = tileRect(index);
  const outward =
    count >= 4
      ? { x: 0, y: 0 }
      : rect.side === 0
        ? { x: 0, y: 14 }
        : rect.side === 2
          ? { x: 0, y: -14 }
          : rect.side === 1
            ? { x: -14, y: 0 }
            : { x: 14, y: 0 };
  return { x: c.x + off.x + outward.x, y: c.y + off.y + outward.y };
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

function ownedTileStatus(rt: TileRuntime): string {
  if (rt.mortgaged) return "抵押中";
  if (rt.level <= 0) return "已买";
  if (rt.propertyType === "residential") return `Lv${rt.level} 豪宅`;
  if (rt.propertyType === "resort") return `Lv${rt.level} 酒店`;
  if (rt.propertyType === "nightmarket") return `Lv${rt.level} 夜市`;
  if (rt.propertyType === "signature") return `Lv${rt.level} 限定`;
  return `已买 Lv${rt.level}`;
}

function ownerOf(state: ClientGameView, rt: TileRuntime) {
  return rt.ownerId ? state.players.find((p) => p.id === rt.ownerId) ?? null : null;
}

function ownerColorOf(owner: PlayerState | null) {
  return owner ? owner.color || playerColorOf(owner.seat) : undefined;
}

function drawBackgroundLayer(ctx: CanvasRenderingContext2D, town: TownCache | null, cam: Cam, vw: number, vh: number) {
  ctx.imageSmoothingEnabled = false;
  if (town) {
    const left = cam.x - vw / 2 / cam.zoom - COURT_PAD;
    const top = cam.y - vh / 2 / cam.zoom - COURT_PAD;
    drawCourtyard(ctx, town.courtyard, left, top, vw / cam.zoom + COURT_PAD * 2, vh / cam.zoom + COURT_PAD * 2);
  } else {
    px(ctx, -COURT_PAD, -COURT_PAD, BOARD + COURT_PAD * 2, BOARD + COURT_PAD * 2, "#6d8f52");
  }
  drawBoardWoodFrame(ctx, BOARD);
}

function drawCityLayer(ctx: CanvasRenderingContext2D, town: TownCache | null, t: number) {
  if (town) {
    ctx.save();
    ctx.translate(TILE, TILE);
    drawTownLive(ctx, town, t);
    ctx.restore();
  } else {
    px(ctx, TILE, TILE, INTERIOR, INTERIOR, "#6d8f52");
  }
}

function drawBaseTilesLayer(ctx: CanvasRenderingContext2D, state: ClientGameView, selected: number | null) {
  for (let i = 0; i < BOARD_SIZE; i++) {
    if (!isTileIdActive(state, i)) continue;
    const def = TILES[i]!;
    const r = tileRect(i);
    const fill = stoneFillOf(def, selected === i);
    drawCreamTile(ctx, r.x, r.y, r.w, r.h, fill, selected === i, i + 3);
    const bar = def.color ?? "#c9a06a";
    drawRegionBar(ctx, r.x, r.y, r.w, r.h, r.side, bar);
    if (def.kind !== "city") {
      const icon = getIcon(specialIconName(def.kind));
      const size = icon.width > 24 ? 42 : 16;
      const ix = r.x + (r.w - size) / 2;
      const iy = r.side === 0 ? r.y + 4 : r.side === 2 ? r.y + 18 : r.y + 6;
      drawSpriteFit(ctx, icon, ix, iy, size, size);
    }
  }
}

function drawOwnershipLayer(ctx: CanvasRenderingContext2D, state: ClientGameView) {
  for (let i = 0; i < BOARD_SIZE; i++) {
    if (!isTileIdActive(state, i)) continue;
    const def = TILES[i]!;
    const rt = state.tiles[i]!;
    if (def.kind !== "city" && def.kind !== "rail") continue;
    const owner = ownerOf(state, rt);
    const color = ownerColorOf(owner);
    if (!owner || !color) continue;
    const r = tileRect(i);
    drawOwnerWash(ctx, r.x, r.y, r.w, r.h, color);
    const flag = makeFlagSprite(rt.level, color);
    drawSpriteFit(ctx, flag, r.x + r.w - 22, r.y + r.h - 22, 18, 18);
    const avatar = getAvatarPortraitSprite(owner.avatar);
    drawSpriteFit(ctx, avatar, r.x + 3, r.y + r.h - 19, 16, 16);
    if (rt.mortgaged) drawMortgageHatch(ctx, r.x, r.y, r.w, r.h);
  }
}

function buildingAnchor(index: number) {
  const r = tileRect(index);
  return { x: r.x + 8, y: r.y + 16, size: 46 };
}

function drawBuildingLayer(ctx: CanvasRenderingContext2D, state: ClientGameView) {
  for (let i = 0; i < BOARD_SIZE; i++) {
    if (!isTileIdActive(state, i)) continue;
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
    const pos = buildingAnchor(i);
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

function tileTextLayout(index: number, owned: boolean) {
  const r = tileRect(index);
  const nameX = r.x + r.w / 2;
  if (owned) {
    const nameY = r.y + 11;
    const statusY = r.y + 21;
    return { nameX, nameY, statusY, priceY: statusY };
  }
  const nameY = r.side === 0 ? r.y + 46 : r.side === 2 ? r.y + 16 : r.y + 46;
  return { nameX, nameY, statusY: nameY + 12, priceY: nameY + 12 };
}

function drawDynamicTextLayer(ctx: CanvasRenderingContext2D, state: ClientGameView, zoom: number) {
  if (zoom < 0.72) return;
  for (let i = 0; i < BOARD_SIZE; i++) {
    if (!isTileIdActive(state, i)) continue;
    const def = TILES[i]!;
    const rt = state.tiles[i]!;
    const r = tileRect(i);
    const owner = ownerOf(state, rt);
    const color = ownerColorOf(owner);
    const owned = Boolean(owner && color && (def.kind === "city" || def.kind === "rail"));
    const title = tileBoardLabel(def);
    const layout = tileTextLayout(i, owned);
    if (owned) {
      const plateW = Math.min(r.w - 8, 56);
      px(ctx, layout.nameX - plateW / 2, layout.nameY - 8, plateW, 22, "#fff8ee");
      px(ctx, layout.nameX - plateW / 2, layout.nameY - 8, plateW, 2, color ?? "#6b3e26");
    } else if (def.kind !== "city") {
      const plateW = Math.min(r.w - 8, 56);
      px(ctx, layout.nameX - plateW / 2, layout.nameY - 8, plateW, def.price ? 24 : 14, "rgba(255,248,238,0.92)");
    }
    const ink = "#3b2414";
    drawCrispText(ctx, title, layout.nameX, layout.nameY, {
      size: title.length > 4 ? 10 : 12,
      color: ink,
      weight: "800",
      maxWidth: r.w - 10,
    });
    if (owned && rt.mortgaged) {
      drawCrispText(ctx, "抵押中", layout.nameX, layout.statusY, {
        size: 10,
        color: ink,
        weight: "800",
        maxWidth: r.w - 10,
      });
    } else if (owned) {
      drawCrispText(ctx, ownedTileStatus(rt), layout.nameX, layout.statusY, {
        size: 10,
        color: ink,
        weight: "800",
        maxWidth: r.w - 10,
      });
    } else if (def.price) {
      drawCrispText(ctx, `¥${def.price}`, layout.nameX, layout.priceY, {
        size: 10,
        color: "#8d5524",
        weight: "700",
      });
    }
  }
}

function drawZoomedOutLabels(
  ctx: CanvasRenderingContext2D,
  state: ClientGameView,
  cam: Cam,
  vw: number,
  vh: number,
) {
  for (let i = 0; i < BOARD_SIZE; i++) {
    if (!isTileIdActive(state, i)) continue;
    const def = TILES[i]!;
    const rt = state.tiles[i]!;
    const r = tileRect(i);
    const screen = worldToScreen(cam, r.x + r.w / 2, r.y + r.h / 2, vw, vh);
    const title = tileBoardLabel(def);
    const size = Math.max(8, Math.min(11, Math.round(TILE * cam.zoom * 0.32)));
    const owner = ownerOf(state, rt);
    const color = ownerColorOf(owner);
    const owned = Boolean(owner && color && (def.kind === "city" || def.kind === "rail"));
    const boxW = Math.max(22, Math.round(TILE * cam.zoom * 0.92));
    const special = def.kind !== "city";
    const boxH = special ? Math.max(28, Math.round(TILE * cam.zoom * 0.95)) : owner || def.price ? 20 : 14;
    ctx.fillStyle = owned && color ? color : "rgba(246,234,208,0.94)";
    ctx.fillRect(Math.round(screen.x - boxW / 2), Math.round(screen.y - boxH / 2), boxW, boxH);
    const ink = owned && color ? contrastInk(color) : "#3b2414";
    if (special) {
      const icon = getIcon(specialIconName(def.kind));
      const iconSize = Math.max(14, Math.round(boxH * 0.62));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        icon,
        Math.round(screen.x - iconSize / 2),
        Math.round(screen.y - boxH / 2 + 1),
        iconSize,
        iconSize,
      );
      drawCrispText(ctx, title, screen.x, screen.y + boxH / 2 - 6, {
        size: Math.max(7, size - 2),
        color: ink,
        maxWidth: boxW - 2,
      });
      continue;
    }
    drawCrispText(ctx, title, screen.x, screen.y - (owner || def.price ? 3 : 0), {
      size,
      color: ink,
      maxWidth: boxW - 2,
    });
    if (owned) {
      drawCrispText(ctx, ownedTileStatus(rt), screen.x, screen.y + 6, {
        size: Math.max(8, size - 1),
        color: ink,
        weight: "800",
        maxWidth: boxW - 2,
      });
    } else if (def.price) {
      drawCrispText(ctx, `¥${def.price}`, screen.x, screen.y + 6, {
        size: Math.max(8, size - 1),
        color: "#8d5524",
        weight: "700",
      });
    }
  }
}

function drawTrapFocusLayer(
  ctx: CanvasRenderingContext2D,
  state: ClientGameView,
  selected: number | null,
  t: number,
) {
  for (let i = 0; i < BOARD_SIZE; i++) {
    if (!isTileIdActive(state, i)) continue;
    const rt = state.tiles[i]!;
    const r = tileRect(i);
    if (rt.trap === "roadblock") drawSprite(ctx, getIcon("roadblock"), r.x + 4, r.y + 44, 1);
    if (rt.trap === "bomb") drawSprite(ctx, getIcon("bomb"), r.x + 42, r.y + 44, 1);
  }
  if (selected !== null) {
    const r = tileRect(selected);
    ctx.strokeStyle = "rgba(246, 211, 106, 0.95)";
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  }
  const focusId = state.focusTileId;
  const focusAge = state.focusTileAt ? Date.now() - state.focusTileAt : 99999;
  if (focusId !== null && focusId !== undefined && focusAge < 2500) {
    const fr = tileRect(focusId);
    const pulse = 0.45 + Math.sin(t * 10) * 0.35;
    ctx.strokeStyle = `rgba(246, 211, 106, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(fr.x + 1, fr.y + 1, fr.w - 2, fr.h - 2);
    ctx.fillStyle = `rgba(255, 244, 200, ${0.18 + pulse * 0.18})`;
    ctx.fillRect(fr.x + 2, fr.y + 2, fr.w - 4, fr.h - 4);
    const call = `📍 ${TILES[focusId]!.name}`;
    const cw = Math.max(54, call.length * 11 + 10);
    px(ctx, fr.x + fr.w / 2 - cw / 2, fr.y - 18, cw, 16, "#3b2414");
    px(ctx, fr.x + fr.w / 2 - cw / 2 + 1, fr.y - 17, cw - 2, 14, "#fff4c8");
    drawCrispText(ctx, call, fr.x + fr.w / 2, fr.y - 10, { size: 10 });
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
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(-sw / 2 - 2, -sh + 3, sw + 4, sh + 4);
  ctx.strokeStyle = "#1a100a";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-sw / 2 - 1, -sh + 4, sw + 2, sh + 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(-sw / 2), Math.round(-sh + 6), Math.round(sw), Math.round(sh));
  ctx.restore();

  if (showName) {
    const label = player.name.slice(0, 4);
    const tw = Math.max(28, label.length * 10 + 8);
    px(ctx, x - tw / 2, py + 14, tw, 13, "#3b2414");
    px(ctx, x - tw / 2 + 1, py + 15, tw - 2, 11, color);
    drawCrispText(ctx, label, x, py + 20, { size: 9, color: "#fff8ee" });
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

function drawFloatLayer(
  ctx: CanvasRenderingContext2D,
  state: ClientGameView,
  floats: { id: string; playerId: string; amount: number; born: number; tileId?: number; tag?: string }[],
  now: number,
) {
  for (const f of floats) {
    const owner = state.players.find((pl) => pl.id === f.playerId);
    const tileId = f.tileId ?? owner?.position ?? 0;
    const c = tileCenter(tileId);
    const age = (now - f.born) / 2200;
    const label = `${f.amount > 0 ? "+" : "-"}¥${Math.abs(f.amount).toLocaleString("zh-CN")}`;
    if (f.tag) {
      drawCrispText(ctx, f.tag, c.x, c.y - 48 - age * 26, {
        size: 11,
        color: "#fff8ee",
        weight: "800",
        stroke: "#1a1008",
        strokeWidth: 4,
      });
    }
    drawCrispText(ctx, label, c.x, c.y - 30 - age * 26, {
      size: 15,
      color: f.amount >= 0 ? "#3dff7a" : "#ff6b5a",
      weight: "800",
      stroke: "#1a1008",
      strokeWidth: 4,
    });
  }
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef<Cam>({ x: BOARD / 2, y: BOARD / 2, zoom: 0.5 });
  const townRef = useRef<TownCache | null>(null);
  const hopsRef = useRef<Record<string, HopState>>({});
  const floatsRef = useRef<{ id: string; playerId: string; amount: number; born: number; tileId?: number; tag?: string }[]>([]);
  const lastActionId = useRef("");
  const seenCashRef = useRef<Set<string> | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ active: false, moved: false, lx: 0, ly: 0, pinch: 0 });
  const followRef = useRef(false);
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
    townRef.current = buildTown();
  }, []);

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
    } else if (cameraCmd.type === "me") {
      followRef.current = true;
      const me = state.players.find((p) => p.id === state.youId);
      if (me) {
        const c = tileCenter(me.position);
        cam.zoom = Math.max(fitZoom(vw, vh) * 2.2, vw < 720 ? 1.45 : 1.2);
        focusWorld(cam, c.x, c.y, vw, vh);
      }
    } else if (cameraCmd.type === "in") {
      cam.zoom *= 1.22;
    } else if (cameraCmd.type === "out") {
      cam.zoom /= 1.22;
    }
    clampCam(cam, vw, vh);
  }, [cameraCmd, state.players, state.youId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      if (!followRef.current) fitCamera(camRef.current, w, h);
      else clampCam(camRef.current, w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const view = stateRef.current;
      const vw = canvas.clientWidth;
      const vh = canvas.clientHeight;
      const cam = camRef.current;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#6d8f52";
      ctx.fillRect(0, 0, vw, vh);

      if (followRef.current) {
        const me = view.players.find((p) => p.id === view.youId) ?? view.players[view.turnIndex];
        if (me) {
          const hop = hopsRef.current[me.id];
          const pos = hop?.path || hop?.pending ? hop.animPos : me.position;
          const c = tileCenter(pos);
          const target = { x: cam.x, y: cam.y, zoom: cam.zoom };
          focusWorld(target, c.x, c.y, vw, vh);
          cam.x += (target.x - cam.x) * (1 - Math.exp(-dt * 4));
          cam.y += (target.y - cam.y) * (1 - Math.exp(-dt * 4));
        }
      }
      clampCam(cam, vw, vh);
      canvas.dataset.camX = cam.x.toFixed(2);
      canvas.dataset.camY = cam.y.toFixed(2);
      canvas.dataset.camZoom = cam.zoom.toFixed(3);

      ctx.save();
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const town = townRef.current;
      drawBackgroundLayer(ctx, town, cam, vw, vh);
      drawCityLayer(ctx, town, t);
      drawBaseTilesLayer(ctx, view, selectedRef.current);
      drawOwnershipLayer(ctx, view);
      drawBuildingLayer(ctx, view);
      drawDynamicTextLayer(ctx, view, cam.zoom);
      drawTrapFocusLayer(ctx, view, selectedRef.current, t);

      if (cam.zoom < 0.72) {
        ctx.restore();
        drawZoomedOutLabels(ctx, view, cam, vw, vh);
        ctx.save();
        ctx.translate(vw / 2, vh / 2);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-cam.x, -cam.y);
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
            lastKey: "",
            landTile: p.position,
            dust: [],
          };
          hopsRef.current[p.id] = hopState;
        }
        const moveKey = view.lastMove
          ? `${view.lastMove.playerId}-${view.lastMove.from}-${view.lastMove.to}-${view.round}-${view.lastMove.path.join(",")}`
          : "";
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
          const idx = Math.min(hopState.path.length - 1, Math.floor(hopState.t));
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
            const land = pawnAnchor(toTile, slot, mates.length);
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
        const a = pawnAnchor(fromTile, slot, count);
        const b = pawnAnchor(toTile, slot, count);
        const x = hopping ? lerp(a.x, b.x, hopFrac) : b.x;
        const y = hopping ? lerp(a.y, b.y, hopFrac) : b.y;
        const moving = Boolean((hopState.path || hopState.pending) && view.lastMove?.playerId === p.id);
        if (hopState.path || hopState.pending) anyHopBusy = true;
        drawDust(ctx, hopState.dust);
        drawPawn(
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
          count <= 3,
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
        if (count < 2) continue;
        const c = tileCenter(tileId);
        px(ctx, c.x + 10, c.y - 22, 18, 12, "#3b2414");
        px(ctx, c.x + 11, c.y - 21, 16, 10, "#fff4c8");
        drawCrispText(ctx, `×${count}`, c.x + 19, c.y - 16, { size: 8, color: "#3b2414", weight: "800" });
      }

      if (cam.zoom >= 0.72) drawDynamicTextLayer(ctx, view, cam.zoom);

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
      drawFloatLayer(ctx, view, floatsRef.current, now);

      ctx.restore();

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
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
      drag.current.moved = false;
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
      if (Math.hypot(dx, dy) > 6) drag.current.moved = true;
      if (drag.current.moved) {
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
      if (!drag.current.moved && pointers.current.size === 0) {
        const cam = camRef.current;
        const w = screenToWorld(cam, p.x, p.y, canvas.clientWidth, canvas.clientHeight);
        const tile = hitTile(w.x, w.y);
        if (tile !== null && isTileIdActive(stateRef.current, tile)) onSelectRef.current?.(tile);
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
