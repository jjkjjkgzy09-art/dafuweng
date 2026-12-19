import { useEffect, useRef } from "react";
import { TILES } from "../../shared/board";
import { signatureOf } from "../../shared/properties";
import type { ClientGameView, PlayerState } from "../../shared/types";
import { sfx } from "../audio";
import { getBuildingSprite, makeFlagSprite } from "./pixel/buildings";
import {
  BOARD,
  INTERIOR,
  PLAYER_COLORS,
  TILE,
  hitTile,
  pawnSlotOffset,
  tileCenter,
  tileRect,
} from "./pixel/layout";
import { drawCrispText, drawSprite, ensurePixelFont, px } from "./pixel/pixels";
import { getAvatarSprite, getIcon, specialIconName, tintFlag } from "./pixel/sprites";
import { buildTown, drawTownLive, type TownCache } from "./pixel/town";

export type CameraCommand = { type: "fit" | "me" | "in" | "out"; nonce: number };

interface Cam {
  x: number;
  y: number;
  zoom: number;
}

interface HopState {
  path: number[] | null;
  pending: number[] | null;
  t: number;
  animPos: number;
  hop: number;
  lastKey: string;
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function viewInsets(vw: number, vh: number) {
  const mobile = vw < 720 || vh > vw * 1.15;
  return mobile
    ? { top: 188, bottom: 292, left: 4, right: 4 }
    : { top: 168, bottom: 196, left: 188, right: 78 };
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
  if (cam.zoom <= minZ + 0.001) {
    fitCamera(cam, vw, vh);
    return;
  }
  const visW = vw / cam.zoom;
  const visH = vh / cam.zoom;
  const margin = 24;
  const c = visibleCenter(vw, vh);
  const minCamX = -((c.x - vw / 2) / cam.zoom) - margin;
  const maxCamX = BOARD - ((c.x - vw / 2) / cam.zoom) + margin;
  const minCamY = -((c.y - vh / 2) / cam.zoom) - margin;
  const maxCamY = BOARD - ((c.y - vh / 2) / cam.zoom) + margin;
  if (minCamX > maxCamX) cam.x = BOARD / 2 - (c.x - vw / 2) / cam.zoom;
  else cam.x = clamp(cam.x, minCamX, maxCamX);
  if (minCamY > maxCamY) cam.y = BOARD / 2 - (c.y - vh / 2) / cam.zoom;
  else cam.y = clamp(cam.y, minCamY, maxCamY);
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

function tileTitle(kind: string, name: string, short: string) {
  if (kind === "jail") return "监狱";
  if (kind === "rest") return "停车区";
  if (kind === "city") return name;
  return short;
}

function drawBoardFrame(ctx: CanvasRenderingContext2D) {
  px(ctx, -8, -8, BOARD + 16, BOARD + 16, "#6b3e26");
  px(ctx, -4, -4, BOARD + 8, BOARD + 8, "#8d5524");
  px(ctx, 0, 0, BOARD, BOARD, "#5aaa45");
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  index: number,
  state: ClientGameView,
  selected: boolean,
  zoom: number,
) {
  const def = TILES[index]!;
  const rt = state.tiles[index]!;
  const r = tileRect(index);
  const owner = rt.ownerId ? state.players.find((p) => p.id === rt.ownerId) : null;
  const ownerColor = owner ? PLAYER_COLORS[owner.seat] ?? "#ff6b6b" : undefined;

  px(ctx, r.x, r.y, r.w, r.h, selected ? "#e6b86a" : "#6b3e26");
  px(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, "#fdf3dc");

  const banner = def.color ?? "#c9a06a";
  if (r.side === 0) px(ctx, r.x + 3, r.y + r.h - 11, r.w - 6, 8, banner);
  else if (r.side === 2) px(ctx, r.x + 3, r.y + 3, r.w - 6, 8, banner);
  else if (r.side === 1) px(ctx, r.x + 3, r.y + 3, 8, r.h - 6, banner);
  else px(ctx, r.x + r.w - 11, r.y + 3, 8, r.h - 6, banner);

  if (ownerColor) {
    if (r.side === 0) px(ctx, r.x + 3, r.y + 3, r.w - 6, 4, ownerColor);
    else if (r.side === 2) px(ctx, r.x + 3, r.y + r.h - 7, r.w - 6, 4, ownerColor);
    else if (r.side === 1) px(ctx, r.x + r.w - 7, r.y + 3, 4, r.h - 6, ownerColor);
    else px(ctx, r.x + 3, r.y + 3, 4, r.h - 6, ownerColor);
  }

  const title = tileTitle(def.kind, def.name, def.short);
  const nameX = r.side === 1 ? r.x + 28 : r.side === 3 ? r.x + 30 : r.x + r.w / 2;
  const nameY = r.side === 0 ? r.y + 42 : r.side === 2 ? r.y + 22 : r.y + 22;
  if (zoom >= 0.72) {
    drawCrispText(ctx, title, nameX, nameY, { size: title.length > 3 ? 10 : 12, maxWidth: r.side === 1 || r.side === 3 ? 36 : r.w - 10 });
    if (def.price) {
      drawCrispText(ctx, `¥${def.price}`, nameX, nameY + 12, { size: 10, color: "#8d5524", weight: "700" });
    }
  }
  if (def.kind !== "city" && (zoom >= 0.72 || !def.price)) {
    const icon = getIcon(specialIconName(def.kind));
    const ix = r.side === 1 ? r.x + 28 : r.side === 3 ? r.x + 18 : r.x + (r.w - 16) / 2;
    const iy = r.side === 0 ? r.y + 8 : r.side === 2 ? r.y + 36 : r.y + 36;
    drawSprite(ctx, icon, ix, iy, 1);
  }

  const bx = r.side === 1 ? r.x + 28 : r.side === 3 ? r.x + 4 : r.x + 16;
  const by = r.side === 0 ? r.y + 4 : r.side === 2 ? r.y + 28 : r.y + 28;
  if (def.kind === "city" && rt.ownerId && rt.level > 0 && rt.propertyType) {
    const visual = rt.propertyType === "signature" ? signatureOf(def.name)?.visual : undefined;
    const bld = getBuildingSprite(rt.propertyType, rt.level, ownerColor ?? "#ff6b6b", visual);
    drawSprite(ctx, bld, bx, by, 1);
  } else if (def.kind === "city" && rt.ownerId) {
    const flag = makeFlagSprite(rt.level, ownerColor ?? "#ff6b6b");
    drawSprite(ctx, flag, bx + 8, by + 4, 1);
  }

  if (rt.mortgaged) {
    drawCrispText(ctx, "抵押", r.x + r.w / 2, r.y + 50, { size: 9, color: "#8a2a22" });
  }
  if (rt.trap === "roadblock") drawSprite(ctx, getIcon("roadblock"), r.x + 4, r.y + 44, 1);
  if (rt.trap === "bomb") drawSprite(ctx, getIcon("bomb"), r.x + 42, r.y + 44, 1);
}

function drawPawn(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  posIndex: number,
  others: PlayerState[],
  hop: number,
  active: boolean,
  bubble: string | undefined,
  t: number,
) {
  if (player.bankrupt) return;
  const slot = Math.max(0, others.findIndex((p) => p.id === player.id));
  const off = pawnSlotOffset(slot);
  const c = tileCenter(posIndex);
  const bounce = Math.sin((1 - hop) * Math.PI) * hop * 10;
  const idle = Math.sin(t * 3 + player.seat) * 1.2;
  const rect = tileRect(posIndex);
  const outward =
    rect.side === 0 ? { x: 0, y: 10 } : rect.side === 2 ? { x: 0, y: -10 } : rect.side === 1 ? { x: -10, y: 0 } : { x: 10, y: 0 };
  const x = c.x + off.x + outward.x;
  const y = c.y + off.y + outward.y - bounce + idle;
  if (active) {
    ctx.strokeStyle = "#f6d36a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y + 10, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sprite = getAvatarSprite(player.avatar);
  drawSprite(ctx, sprite, x - sprite.width / 2, y - sprite.height + 8, 1);
  const label = player.name.slice(0, 4);
  const tw = Math.max(28, label.length * 10 + 8);
  px(ctx, x - tw / 2, y + 10, tw, 12, "#3b2414");
  px(ctx, x - tw / 2 + 1, y + 11, tw - 2, 10, PLAYER_COLORS[player.seat] ?? "#ff6b6b");
  drawCrispText(ctx, label, x, y + 16, { size: 9, color: "#fff8ee" });
  if (bubble) {
    const bw = Math.min(90, bubble.length * 10 + 10);
    px(ctx, x - bw / 2, y - 28, bw, 14, "#3b2414");
    px(ctx, x - bw / 2 + 1, y - 27, bw - 2, 12, "#fff3bf");
    drawCrispText(ctx, bubble.slice(0, 8), x, y - 21, { size: 9 });
  }
}

export function PixelBoard({
  state,
  selectedTile,
  onSelectTile,
  bubbles,
  holdHop = false,
  cameraCmd,
}: {
  state: ClientGameView;
  selectedTile: number | null;
  onSelectTile?: (id: number) => void;
  bubbles: Record<string, string>;
  holdHop?: boolean;
  cameraCmd?: CameraCommand | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef<Cam>({ x: BOARD / 2, y: BOARD / 2, zoom: 0.5 });
  const townRef = useRef<TownCache | null>(null);
  const hopsRef = useRef<Record<string, HopState>>({});
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ active: false, moved: false, lx: 0, ly: 0, pinch: 0 });
  const followRef = useRef(false);
  const lastCmd = useRef(0);
  const stateRef = useRef(state);
  const selectedRef = useRef(selectedTile);
  const bubblesRef = useRef(bubbles);
  const holdHopRef = useRef(holdHop);
  const onSelectRef = useRef(onSelectTile);
  stateRef.current = state;
  selectedRef.current = selectedTile;
  bubblesRef.current = bubbles;
  holdHopRef.current = holdHop;
  onSelectRef.current = onSelectTile;

  useEffect(() => {
    void ensurePixelFont();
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
      ctx.fillStyle = "#4f8f3e";
      ctx.fillRect(0, 0, vw, vh);

      if (followRef.current) {
        const me = view.players.find((p) => p.id === view.youId) ?? view.players[view.turnIndex];
        if (me) {
          const c = tileCenter(me.position);
          const target = { x: cam.x, y: cam.y, zoom: cam.zoom };
          focusWorld(target, c.x, c.y, vw, vh);
          cam.x += (target.x - cam.x) * (1 - Math.exp(-dt * 4));
          cam.y += (target.y - cam.y) * (1 - Math.exp(-dt * 4));
        }
      }
      clampCam(cam, vw, vh);

      ctx.save();
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      drawBoardFrame(ctx);
      const town = townRef.current;
      if (town) {
        ctx.save();
        ctx.translate(TILE, TILE);
        drawTownLive(ctx, town, t);
        ctx.restore();
      } else {
        px(ctx, TILE, TILE, INTERIOR, INTERIOR, "#6fbf55");
      }

      for (let i = 0; i < 48; i++) drawTile(ctx, i, view, selectedRef.current === i, cam.zoom);

      const cur = view.players[view.turnIndex];
      for (const p of view.players) {
        let hopState = hopsRef.current[p.id];
        if (!hopState) {
          hopState = { path: null, pending: null, t: 0, animPos: p.position, hop: 0, lastKey: "" };
          hopsRef.current[p.id] = hopState;
        }
        const moveKey = view.lastMove
          ? `${view.lastMove.playerId}-${view.lastMove.from}-${view.lastMove.to}-${view.round}-${view.turnIndex}`
          : "";
        if (view.lastMove && view.lastMove.playerId === p.id && view.lastMove.path.length && hopState.lastKey !== moveKey) {
          hopState.pending = [...view.lastMove.path];
          hopState.path = null;
          hopState.t = 0;
          hopState.lastKey = moveKey;
        } else if (!hopState.path && !hopState.pending) {
          hopState.animPos = p.position;
        }
        if (!holdHopRef.current && hopState.pending) {
          hopState.path = hopState.pending;
          hopState.pending = null;
          hopState.t = 0;
        }
        if (hopState.path && hopState.path.length) {
          hopState.t += dt * 3.2;
          const idx = Math.min(hopState.path.length - 1, Math.floor(hopState.t));
          const next = hopState.path[idx]!;
          if (next !== hopState.animPos) {
            hopState.animPos = next;
            hopState.hop = 1;
            sfx.hop();
          }
          if (hopState.t >= hopState.path.length) {
            hopState.path = null;
            hopState.animPos = p.position;
          }
        }
        hopState.hop = Math.max(0, hopState.hop - dt * 3);
        const others = view.players.filter((o) => !o.bankrupt && o.position === (hopState!.path || hopState!.pending ? hopState!.animPos : p.position));
        drawPawn(
          ctx,
          p,
          hopState.path || hopState.pending ? hopState.animPos : p.position,
          others,
          hopState.hop,
          cur?.id === p.id,
          bubblesRef.current[p.id],
          t,
        );
      }

      ctx.restore();

      if (cam.zoom < 0.72) {
        for (let i = 0; i < 48; i++) {
          const def = TILES[i]!;
          const r = tileRect(i);
          const screen = worldToScreen(cam, r.x + r.w / 2, r.y + r.h / 2, vw, vh);
          const title = tileTitle(def.kind, def.name, def.short);
          const size = Math.max(9, Math.min(12, Math.round(TILE * cam.zoom * 0.34)));
          ctx.fillStyle = "rgba(253,243,220,0.92)";
          ctx.fillRect(Math.round(screen.x - TILE * cam.zoom * 0.42), Math.round(screen.y - 8), Math.round(TILE * cam.zoom * 0.84), 16);
          drawCrispText(ctx, title, screen.x, screen.y - (def.price ? 3 : 0), { size, maxWidth: TILE * cam.zoom - 4 });
          if (def.price) {
            drawCrispText(ctx, `¥${def.price}`, screen.x, screen.y + 8, {
              size: Math.max(8, size - 1),
              color: "#8d5524",
              weight: "700",
            });
          }
        }
      }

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
      canvas.setPointerCapture(e.pointerId);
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
        if (tile !== null) onSelectRef.current?.(tile);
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

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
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
