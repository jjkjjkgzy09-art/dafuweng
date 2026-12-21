import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import cors from "cors";
import { RoomManager } from "./rooms";
import type { AvatarId } from "../shared/types";
import { AVATARS } from "../shared/constants";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";

const app = express();
app.use(cors());
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "china-monopoly-pixel" });
});

if (isProd) {
  const dist = path.resolve(__dirname, "../dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(dist, "index.html"));
  });
}

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: true },
});

const rooms = new RoomManager();

function emitRoom(room: ReturnType<RoomManager["rooms"]["get"]> extends infer R ? NonNullable<R> : never) {
  const state = rooms.view(room);
  for (const [socketId, playerId] of room.sockets) {
    io.to(socketId).emit("state", { ...state, youId: playerId });
  }
}

rooms.broadcast = (room) => emitRoom(room);

function validAvatar(a: unknown): AvatarId {
  const id = String(a ?? "");
  return (AVATARS.some((x) => x.id === id) ? id : "panda") as AvatarId;
}

io.on("connection", (socket) => {
  socket.on("createRoom", (payload: { name?: string; avatar?: string }, cb) => {
    const { room, session } = rooms.createRoom(payload?.name ?? "房主", validAvatar(payload?.avatar));
    rooms.bindSocket(room, session.playerId, socket.id);
    socket.join(room.code);
    cb?.({ ok: true, session, state: { ...rooms.view(room), youId: session.playerId } });
    emitRoom(room);
  });

  socket.on("joinRoom", (payload: { code?: string; name?: string; avatar?: string }, cb) => {
    const result = rooms.joinRoom(String(payload?.code ?? ""), payload?.name ?? "玩家", validAvatar(payload?.avatar));
    if (result.error || !result.room || !result.session) {
      cb?.({ ok: false, error: result.error ?? "加入失败" });
      return;
    }
    rooms.bindSocket(result.room, result.session.playerId, socket.id);
    socket.join(result.room.code);
    cb?.({ ok: true, session: result.session, state: { ...rooms.view(result.room), youId: result.session.playerId } });
    emitRoom(result.room);
    rooms.schedule(result.room);
  });

  socket.on("reconnectSession", (payload: { token?: string }, cb) => {
    const result = rooms.reconnect(String(payload?.token ?? ""));
    if (result.error || !result.room || !result.session) {
      cb?.({ ok: false, error: result.error ?? "重连失败" });
      return;
    }
    rooms.bindSocket(result.room, result.session.playerId, socket.id);
    socket.join(result.room.code);
    cb?.({ ok: true, session: result.session, state: { ...rooms.view(result.room), youId: result.session.playerId } });
    emitRoom(result.room);
    rooms.schedule(result.room);
  });

  const withRoom = (cb: ((r: { ok: boolean; error?: string }) => void) | undefined, fn: (room: NonNullable<ReturnType<RoomManager["rooms"]["get"]>>, playerId: string) => string | null) => {
    let found: { room: NonNullable<ReturnType<RoomManager["rooms"]["get"]>>; playerId: string } | null = null;
    for (const room of rooms.rooms.values()) {
      const playerId = room.sockets.get(socket.id);
      if (playerId) {
        found = { room, playerId };
        break;
      }
    }
    if (!found) {
      cb?.({ ok: false, error: "尚未加入房间" });
      return;
    }
    const err = fn(found.room, found.playerId);
    if (err) {
      cb?.({ ok: false, error: err });
      socket.emit("toast", err);
      return;
    }
    cb?.({ ok: true });
    emitRoom(found.room);
    rooms.schedule(found.room);
  };

  socket.on("addBot", (_p, cb) => withRoom(cb, (room, pid) => rooms.addBot(room, pid)));
  socket.on("removeBot", (payload: { botId?: string }, cb) => withRoom(cb, (room, pid) => rooms.removeBot(room, pid, String(payload?.botId ?? ""))));
  socket.on("startGame", (_p, cb) => withRoom(cb, (room, pid) => rooms.start(room, pid)));

  const gameEvents = [
    "roll",
    "buy",
    "skipBuy",
    "railTransfer",
    "commerceSelect",
    "upgrade",
    "skipBuild",
    "skipUpgrade",
    "useCard",
    "buyCard",
    "stock",
    "stockConfirm",
    "sportsPick",
    "debugLandSports",
    "debugPrepareRound",
    "debugLandTile",
    "lottery",
    "lotterySkip",
    "mortgage",
    "loan",
    "payJail",
    "endTurn",
    "endGame",
    "rename",
  ] as const;

  for (const ev of gameEvents) {
    socket.on(ev, (payload: Record<string, unknown> = {}, cb) => {
      withRoom(cb, (room, pid) => rooms.handle(room, pid, ev, payload ?? {}));
    });
  }

  socket.on("leaveRoom", (_payload, cb) => {
    let found: { room: NonNullable<ReturnType<RoomManager["rooms"]["get"]>>; playerId: string } | null = null;
    for (const room of rooms.rooms.values()) {
      const playerId = room.sockets.get(socket.id);
      if (playerId) {
        found = { room, playerId };
        break;
      }
    }
    if (!found) {
      cb?.({ ok: true });
      return;
    }
    rooms.leave(found.room, found.playerId);
    socket.leave(found.room.code);
    cb?.({ ok: true });
    if (rooms.rooms.has(found.room.code)) {
      emitRoom(found.room);
      rooms.schedule(found.room);
    }
  });

  socket.on("disconnect", () => {
    const left = rooms.unbindSocket(socket.id);
    if (left) {
      emitRoom(left.room);
      rooms.schedule(left.room);
    }
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`中国大富翁服务器已启动 http://0.0.0.0:${PORT} (${isProd ? "production" : "development"})`);
});
