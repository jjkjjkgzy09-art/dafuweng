import { useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { AvatarId, CardId, ClientGameView, PropertyKind, StockSymbol } from "../shared/types";
import { sfx, setMuted, unlockAudio } from "./audio";
import {
  createRoom,
  createSocket,
  joinRoom,
  leaveRoom,
  loadNickname,
  loadSession,
  reconnectSession,
  roomCodeFromUrl,
  saveNickname,
  saveSession,
  clearSavedSession,
} from "./net";
import { PixelBoard, type CameraCommand } from "./scene/PixelBoard";
import { DICE_ANIMATION_MS, HOP_SETTLE_MS } from "../shared/constants";
import { dicePresentationKey, startDiceCupAnimation, type DiceCupAnimationHandle } from "./diceCupAnimation";
import { TOAST_MS, enqueueUnique } from "../shared/notifications";
import { copyText, wechatInviteText } from "./share";
import { SpecialEffectOverlay } from "./components/SpecialEffectOverlay";
import { GameHud } from "./ui/GameHud";
import { Lobby, RoomLobby } from "./ui/Lobby";

export default function App() {
  const socketRef = useRef<Socket | null>(null);
  const [ready, setReady] = useState(false);
  const [name, setNameState] = useState(() => loadNickname() || "暴富小能手");
  const setName = (value: string) => {
    setNameState(value);
    saveNickname(value);
  };
  const [avatar, setAvatar] = useState<AvatarId>("panda");
  const [code, setCode] = useState(() => roomCodeFromUrl());
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const toastQueueRef = useRef<{ id: string; text: string }[]>([]);
  const toastSeenRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const toastActiveRef = useRef("");
  const [state, setState] = useState<ClientGameView | null>(null);
  const [muted, setMutedState] = useState(false);
  const [cameraCmd, setCameraCmd] = useState<CameraCommand | null>(null);
  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [diceFx, setDiceFx] = useState<{ a: number; b: number; total: number } | null>(null);
  const [blockingUi, setBlockingUi] = useState(false);
  const [holdHop, setHoldHop] = useState(false);
  const [hopBusy, setHopBusy] = useState(false);
  const [settledMoveKey, setSettledMoveKey] = useState("");
  const diceKeyRef = useRef("");
  const diceAnimRef = useRef<DiceCupAnimationHandle | null>(null);
  const ignoreRoomStateRef = useRef(false);
  const hopSeenRef = useRef(false);
  const moveKey = state?.lastMove?.path.length
    ? `${state.lastMove.playerId}-${state.lastMove.from}-${state.lastMove.to}-${state.round}-${state.lastMove.path.join(",")}`
    : "";
  const landingHold = Boolean(moveKey) && settledMoveKey !== moveKey;

  const youId = state?.youId ?? "";

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", unlock);

    const allowScroll = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      return Boolean(
        el?.closest(
          ".panel, .lobby-screen, .lobby-card, .lobby-footer, .chat-log, .type-grid, .card-list, .log-box, .player-rail, .asset-strip, .camera-controls, .action-dock, .fx-lottery-stage, .utility-row, .tile-inspect, .tile-prompt, .history-list, .history-filters, .lottery-history, .world-channel, input, textarea, select, canvas, .board-layer",
        ),
      );
    };
    const blockPageDrag = (event: TouchEvent) => {
      if (allowScroll(event.target)) return;
      if (event.cancelable) event.preventDefault();
    };
    document.addEventListener("touchmove", blockPageDrag, { passive: false });

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("touchmove", blockPageDrag);
    };
  }, []);

  useEffect(() => {
    const socket = createSocket();
    socketRef.current = socket;
    socket.on("connect", () => setReady(true));
    socket.on("state", (s: ClientGameView) => {
      if (ignoreRoomStateRef.current) return;
      setState(s);
      if (s.banner?.tone === "jackpot") sfx.jackpot();
      if (s.banner?.tone === "sabotage") sfx.card();
      if (s.banner?.tone === "bankrupt") sfx.boom();
    });
    socket.on("toast", (msg: string) => {
      enqueueToast(msg);
    });

    const tryReconnect = () => {
      if (ignoreRoomStateRef.current) return;
      const session = loadSession();
      if (!session) return;
      const urlRoom = roomCodeFromUrl();
      if (urlRoom && session.roomCode.toUpperCase() !== urlRoom) {
        clearSavedSession();
        setCode(urlRoom);
        return;
      }
      void reconnectSession(socket, session.token).then((res) => {
        if (ignoreRoomStateRef.current) return;
        if (res.ok && res.state && res.session) {
          saveSession(res.session);
          setState(res.state);
        }
      });
    };
    if (socket.connected) tryReconnect();
    socket.on("connect", tryReconnect);

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      socket.disconnect();
    };
  }, []);

  const armToastTimer = () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      const next = toastQueueRef.current.shift();
      if (next) {
        toastActiveRef.current = next.text;
        setToast(next.text);
        armToastTimer();
        return;
      }
      toastActiveRef.current = "";
      setToast("");
    }, TOAST_MS);
  };

  const enqueueToast = (msg: string) => {
    const text = String(msg ?? "").trim();
    if (!text) return;
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${text}`;
    if (!toastActiveRef.current) {
      toastActiveRef.current = text;
      setToast(text);
      armToastTimer();
      return;
    }
    toastQueueRef.current = enqueueUnique(toastQueueRef.current, [{ id, text }], toastSeenRef.current);
  };

  const showToast = (msg: string) => {
    enqueueToast(msg);
  };

  const emit = (event: string, payload?: unknown) => {
    socketRef.current?.emit(event, payload ?? {}, (res: { ok: boolean; error?: string }) => {
      if (res && !res.ok && res.error) showToast(res.error);
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("dafuwengTest") !== "1") return;
    const w = window as Window & { __dafuwengEmit?: (event: string, payload?: unknown) => void };
    w.__dafuwengEmit = (event, payload) => {
      socketRef.current?.emit(event, payload ?? {}, () => {});
    };
    return () => {
      delete w.__dafuwengEmit;
    };
  }, [state?.roomCode, state?.phase]);

  const onCreate = async () => {
    if (!socketRef.current) return;
    sfx.click();
    const res = await createRoom(socketRef.current, name, avatar);
    if (!res.ok || !res.session || !res.state) {
      setError(res.error ?? "创建失败");
      return;
    }
    ignoreRoomStateRef.current = false;
    saveSession(res.session);
    saveNickname(name);
    setState(res.state);
    setError("");
  };

  const onJoin = async () => {
    if (!socketRef.current) return;
    sfx.click();
    const res = await joinRoom(socketRef.current, code, name, avatar);
    if (!res.ok || !res.session || !res.state) {
      setError(res.error ?? "加入失败");
      return;
    }
    ignoreRoomStateRef.current = false;
    saveSession(res.session);
    saveNickname(name);
    setState(res.state);
    setError("");
  };

  const exitToLobby = async () => {
    ignoreRoomStateRef.current = true;
    saveSession(null);
    setState(null);
    setCode("");
    setSelectedTile(null);
    setCameraCmd(null);
    setDiceFx(null);
    setHoldHop(false);
    setHopBusy(false);
    setSettledMoveKey("");
    setError("");
    if (socketRef.current) {
      try {
        await leaveRoom(socketRef.current);
      } catch {
        /* ignore */
      }
    }
  };

  const copyWechatInvite = async (roomCode?: string) => {
    const text = wechatInviteText(roomCode);
    const ok = await copyText(text);
    if (ok) {
      showToast("微信群邀请已复制，去粘贴吧");
      return;
    }
    window.prompt("请长按复制微信群邀请", text);
    showToast("请手动复制邀请内容");
  };

  const bubblesMemo = useMemo(() => ({} as Record<string, string>), []);

  useEffect(() => {
    if (!state?.dice) return;
    const key = dicePresentationKey({
      playerId: state.lastMove?.playerId,
      dice: state.dice,
      from: state.lastMove?.from,
      to: state.lastMove?.to,
      path: state.lastMove?.path,
    });
    if (!key || diceKeyRef.current === key) return;
    diceKeyRef.current = key;
    const total = state.dice[0] + state.dice[1];
    const presentation = { a: state.dice[0], b: state.dice[1], total, playerId: state.lastMove?.playerId ?? null, key };
    setDiceFx({ a: presentation.a, b: presentation.b, total: presentation.total });
    setHoldHop(true);
    diceAnimRef.current?.cancel();
    diceAnimRef.current = startDiceCupAnimation(presentation, () => {
      setDiceFx(null);
      setHoldHop(false);
    });
  }, [state?.dice, state?.lastMove]);

  useEffect(() => {
    return () => {
      diceAnimRef.current?.cancel();
    };
  }, []);

  useEffect(() => {
    hopSeenRef.current = false;
  }, [moveKey]);

  useEffect(() => {
    if (hopBusy) hopSeenRef.current = true;
  }, [hopBusy]);

  useEffect(() => {
    if (!landingHold) return;
    if (hopBusy || holdHop || !hopSeenRef.current) return;
    const t = window.setTimeout(() => setSettledMoveKey(moveKey), HOP_SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [landingHold, hopBusy, holdHop, moveKey]);

  useEffect(() => {
    if (!landingHold || !state?.lastMove?.path.length) return;
    const ms = DICE_ANIMATION_MS + state.lastMove.path.length * 160 + HOP_SETTLE_MS + 900;
    const t = window.setTimeout(() => setSettledMoveKey(moveKey), ms);
    return () => window.clearTimeout(t);
  }, [landingHold, moveKey, state?.lastMove?.path.length]);

  const lobbyToast = toast ? (
    <div className="toast global-toast" data-testid="toast" data-notice-duration={TOAST_MS} data-notice-dismiss="auto">
      {toast}
    </div>
  ) : null;

  if (!state) {
    return (
      <>
        <Lobby
          name={name}
          setName={setName}
          avatar={avatar}
          setAvatar={setAvatar}
          code={code}
          setCode={setCode}
          onCreate={() => void onCreate()}
          onJoin={() => void onJoin()}
          onCopyWechat={() => void copyWechatInvite()}
          error={error || (!ready ? "正在连接服务器…" : "")}
          connecting={!ready}
        />
        {lobbyToast}
      </>
    );
  }

  if (state.phase === "lobby") {
    return (
      <>
        <RoomLobby
          state={state}
          youId={youId}
          onAddBot={() => emit("addBot")}
          onRemoveBot={(id) => emit("removeBot", { botId: id })}
          onStart={() => emit("startGame")}
          onCopy={() => void copyWechatInvite(state.roomCode)}
          onLeave={() => void exitToLobby()}
          onRename={(next) => {
            setName(next);
            emit("rename", { name: next });
          }}
        />
        {lobbyToast}
      </>
    );
  }

  return (
    <div className="game-root" data-testid="game-root" data-defer-broadcasts={blockingUi ? "true" : "false"}>
      <div className="board-layer">
        <PixelBoard
          state={state}
          selectedTile={selectedTile}
          onSelectTile={(id) => setSelectedTile((cur) => (cur === id ? null : id))}
          bubbles={bubblesMemo}
          holdHop={holdHop}
          holdFloats={landingHold}
          cameraCmd={cameraCmd}
          onHopBusy={setHopBusy}
        />
      </div>
      <SpecialEffectOverlay state={state} holdLandingFx={landingHold} deferBroadcasts={blockingUi} />
      <GameHud
        state={state}
        youId={youId}
        muted={muted}
        selectedTile={selectedTile}
        toast={toast}
        diceFx={diceFx}
        landingHold={landingHold}
        onDiceCupComplete={() => diceAnimRef.current?.complete()}
        onMute={() => {
          const next = !muted;
          setMutedState(next);
          setMuted(next);
        }}
        onCamera={(type) => setCameraCmd({ type, nonce: Date.now() })}
        onRoll={() => emit("roll")}
        onBuy={() => {
          sfx.coin();
          emit("buy");
        }}
        onSkipBuy={() => emit("skipBuy")}
        onRailTransfer={(tileId) => emit("railTransfer", tileId === null ? {} : { tileId })}
        onCommerceSelect={(tileId) => emit("commerceSelect", { tileId })}
        onEndTurn={() => emit("endTurn")}
        onUpgrade={(tileId, propertyType?: PropertyKind) => emit("upgrade", { tileId, propertyType })}
        onSkipBuild={() => emit("skipBuild")}
        onSkipUpgrade={() => emit("skipUpgrade")}
        onUseCard={(card: CardId, opts) => emit("useCard", { card, ...opts })}
        onBuyCard={() => emit("buyCard")}
        onStock={(symbol: StockSymbol, shares, side, leverage) => emit("stock", { symbol, shares, side, leverage })}
        onStockConfirm={() => emit("stockConfirm")}
        onSportsPick={(side) => emit("sportsPick", { side })}
        onLottery={(n) => emit("lottery", n === undefined ? {} : { number: n })}
        onLotterySkip={() => emit("lotterySkip")}
        onMortgage={(tileId, on) => emit("mortgage", { tileId, on })}
        onLoan={(amount, repay) => emit("loan", { amount, repay })}
        onPayJail={() => emit("payJail")}
        onSelectTile={(id) => setSelectedTile(id)}
        onCopyWechat={() => void copyWechatInvite(state.roomCode)}
        onEndGame={() => emit("endGame")}
        onLeaveRoom={() => void exitToLobby()}
        onBlockingUiChange={setBlockingUi}
      />
    </div>
  );
}
