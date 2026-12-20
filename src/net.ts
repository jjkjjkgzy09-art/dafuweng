import { io, type Socket } from "socket.io-client";
import type { AvatarId, ClientGameView, SessionPayload } from "../shared/types";

const SESSION_KEY = "china-monopoly-session";
const NICKNAME_KEY = "china-monopoly-nickname";

export function roomCodeFromUrl(): string {
  return new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "";
}

export function stripRoomFromUrl() {
  const url = new URL(location.href);
  if (!url.searchParams.has("room")) return;
  url.searchParams.delete("room");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState({}, "", next || "/");
}

export function clearSavedSession() {
  localStorage.removeItem(SESSION_KEY);
  const stale: string[] = [];
  for (let i = 0; i < sessionStorage.length; i++) {
    const key = sessionStorage.key(i);
    if (key && (key.startsWith("dafuweng-fx-") || key === SESSION_KEY)) stale.push(key);
  }
  for (const key of stale) sessionStorage.removeItem(key);
  sessionStorage.removeItem(SESSION_KEY);
}

export function clearClientSession() {
  clearSavedSession();
  stripRoomFromUrl();
}

export function loadSession(): SessionPayload | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SessionPayload) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: SessionPayload | null) {
  if (!s) clearClientSession();
  else localStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveNickname(name: string) {
  const clean = String(name ?? "").trim();
  if (!clean) return;
  try {
    localStorage.setItem(NICKNAME_KEY, clean);
  } catch {
    /* ignore quota / private mode */
  }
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

export async function leaveRoom(socket: Socket) {
  return emitAck<Ack>(socket, "leaveRoom", {});
}
