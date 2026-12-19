import { io, type Socket } from "socket.io-client";
import type { AvatarId, ClientGameView, SessionPayload } from "../shared/types";

const SESSION_KEY = "china-monopoly-session";

export function loadSession(): SessionPayload | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SessionPayload) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: SessionPayload | null) {
  if (!s) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

export function createSocket(): Socket {
  return io({
    transports: ["websocket", "polling"],
    autoConnect: true,
  });
}

export function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve) => {
    socket.emit(event, payload ?? {}, (res: T) => resolve(res));
  });
}

export type Ack = { ok: boolean; error?: string; session?: SessionPayload; state?: ClientGameView };

export async function createRoom(socket: Socket, name: string, avatar: AvatarId) {
  return emitAck<Ack>(socket, "createRoom", { name, avatar });
}

export async function joinRoom(socket: Socket, code: string, name: string, avatar: AvatarId) {
  return emitAck<Ack>(socket, "joinRoom", { code, name, avatar });
}

export async function reconnectSession(socket: Socket, token: string) {
  return emitAck<Ack>(socket, "reconnectSession", { token });
}
