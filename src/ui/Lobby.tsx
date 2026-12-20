import { useEffect, useState } from "react";
import { AVATARS, MAX_PLAYERS, MIN_PLAYERS, avatarColorOf, contrastInkOf, playerColorOf } from "../../shared/constants";
import { pickRandomNickname } from "../../shared/nicknames";
import type { AvatarId, ClientGameView } from "../../shared/types";
import { PixelAvatar } from "./PixelAvatar";

function NicknameField({
  name,
  setName,
  takenNames = [],
  onCommit,
}: {
  name: string;
  setName: (v: string) => void;
  takenNames?: string[];
  onCommit?: (v: string) => void;
}) {
  return (
    <label>
      你的昵称
      <div className="nickname-row">
        <input
          data-testid="nickname-input"
          value={name}
          maxLength={12}
          onChange={(e) => setName(e.target.value)}
          placeholder="例如：暴富小能手"
        />
        <button
          type="button"
          className="random-nick-btn"
          data-testid="random-nickname"
          onClick={() => {
            const next = pickRandomNickname(name, takenNames);
            setName(next);
            onCommit?.(next);
          }}
        >
          🎲 随机
        </button>
      </div>
    </label>
  );
}

export function Lobby({
  name,
  setName,
  avatar,
  setAvatar,
  code,
  setCode,
  onCreate,
  onJoin,
  onCopyWechat,
  error,
  connecting,
}: {
  name: string;
  setName: (v: string) => void;
  avatar: AvatarId;
  setAvatar: (v: AvatarId) => void;
  code: string;
  setCode: (v: string) => void;
  onCreate: () => void;
  onJoin: () => void;
  onCopyWechat: () => void;
  error: string;
  connecting: boolean;
}) {
  return (
    <div className="lobby-screen" data-testid="lobby-home">
      <div className="lobby-card">
        <div className="logo-row">
          <PixelAvatar id="panda" className="logo-avatar" title="熊猫团子" />
          <div>
            <h1>暴富还是破产</h1>
            <p>星露风像素小镇 · 2–6 人实时联机</p>
          </div>
        </div>
        <NicknameField name={name} setName={setName} />
        <div className="avatar-pick">
          {AVATARS.map((item) => {
            const color = avatarColorOf(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`avatar-${item.id}`}
                className={avatar === item.id ? "picked" : ""}
                style={{ background: color, color: contrastInkOf(color), borderColor: avatar === item.id ? "#3b2414" : color }}
                onClick={() => setAvatar(item.id)}
              >
                <PixelAvatar id={item.id} title={item.name} />
                {item.name}
              </button>
            );
          })}
        </div>
        <button className="primary" data-testid="create-room" disabled={connecting} onClick={onCreate}>
          创建房间
        </button>
        <div className="join-row">
          <input
            data-testid="room-code-input"
            value={code}
            maxLength={6}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="房间码"
          />
          <button data-testid="join-room" disabled={connecting} onClick={onJoin}>
            加入房间
          </button>
        </div>
        <button data-testid="copy-wechat-invite" onClick={onCopyWechat}>
          复制微信群邀请
        </button>
        {error ? <div className="error" data-testid="lobby-error">{error}</div> : null}
      </div>
    </div>
  );
}

function RoomNicknameEditor({
  current,
  takenNames,
  onRename,
}: {
  current: string;
  takenNames: string[];
  onRename: (name: string) => void;
}) {
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);
  return (
    <div className="room-nickname-edit">
      <NicknameField name={draft} takenNames={takenNames} setName={setDraft} onCommit={onRename} />
      <button
        type="button"
        data-testid="rename-nickname"
        disabled={!draft.trim() || draft.trim() === current}
        onClick={() => onRename(draft)}
      >
        确认昵称
      </button>
    </div>
  );
}

export function RoomLobby({
  state,
  youId,
  onAddBot,
  onRemoveBot,
  onStart,
  onCopy,
  onLeave,
  onRename,
}: {
  state: ClientGameView;
  youId: string;
  onAddBot: () => void;
  onRemoveBot: (id: string) => void;
  onStart: () => void;
  onCopy: () => void;
  onLeave: () => void;
  onRename?: (name: string) => void;
}) {
  const me = state.players.find((p) => p.id === youId);
  const isHost = state.hostId === youId;
  const invite = `${location.origin}${location.pathname}?room=${state.roomCode}`;
  const takenNames = state.players.filter((p) => p.id !== youId).map((p) => p.name);
  return (
    <div className="lobby-screen" data-testid="room-lobby">
      <div className="lobby-card wide">
        <h1>房间大厅</h1>
        {me && onRename ? <RoomNicknameEditor current={me.name} takenNames={takenNames} onRename={onRename} /> : null}
        <div className="room-code-box">
          <div>
            房间码
            <strong data-testid="room-code">{state.roomCode}</strong>
          </div>
          <button data-testid="copy-invite" onClick={onCopy}>
            复制微信群邀请
          </button>
        </div>
        <p className="invite-url" data-testid="invite-url">
          {invite}
        </p>
        <div className="seat-grid">
          {Array.from({ length: MAX_PLAYERS }).map((_, i) => {
            const p = state.players.find((x) => x.seat === i);
            return (
              <div key={i} className={`seat ${p ? "filled" : ""}`} data-testid={`seat-${i}`}>
                {p ? (
                  <>
                    <div className="seat-avatar avatar-badge" style={{ background: p.color || playerColorOf(p.seat) }}>
                      <PixelAvatar id={p.avatar} />
                    </div>
                    <div>
                      <b>
                        {p.name}
                        {p.isHost ? " · 房主" : ""}
                        {p.isBot ? " · 电脑" : ""}
                      </b>
                      <div>{AVATARS.find((a) => a.id === p.avatar)?.name}</div>
                    </div>
                    {isHost && p.isBot ? (
                      <button className="tiny" data-testid={`remove-bot-${p.id}`} onClick={() => onRemoveBot(p.id)}>
                        移除
                      </button>
                    ) : null}
                  </>
                ) : (
                  <span>空座位</span>
                )}
              </div>
            );
          })}
        </div>
        <div className="lobby-footer">
          {isHost ? (
            <div className="lobby-actions">
              <button data-testid="add-bot" onClick={onAddBot} disabled={state.players.length >= MAX_PLAYERS}>
                添加电脑玩家
              </button>
              <button
                className="primary"
                data-testid="start-game"
                onClick={onStart}
                disabled={state.players.length < MIN_PLAYERS}
              >
                开始对局
              </button>
              {state.players.length < MIN_PLAYERS ? (
                <small data-testid="start-need-players">至少 2 名玩家即可开始，无需补满 6 席</small>
              ) : (
                <small data-testid="start-ready-players">当前 {state.players.length} 人，可直接开始</small>
              )}
            </div>
          ) : (
            <p>等待房主开始… 你是 {me?.name}</p>
          )}
          <button data-testid="leave-room" onClick={onLeave}>
            退出回到大厅
          </button>
        </div>
      </div>
    </div>
  );
}
