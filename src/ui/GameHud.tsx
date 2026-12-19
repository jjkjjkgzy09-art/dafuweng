import { useEffect, useMemo, useState } from "react";
import { TAUNTS } from "../../shared/constants";
import { CARDS } from "../../shared/cards";
import { REGIONS, TILES, tileById } from "../../shared/board";
import { PROPERTY_TYPES, buildCost, propertyLabel, signatureOf } from "../../shared/properties";
import type { CardId, ClientGameView, PropertyKind, StockSymbol, TileKind } from "../../shared/types";

type Panel = "none" | "stock" | "bank" | "lottery" | "cards" | "assets" | "chat";

const SPECIAL_PROMPTS: Partial<
  Record<TileKind, { title: string; text: string; cta: string; panel: Panel; hint: string }>
> = {
  stock: {
    title: "踩中 A股交易所",
    text: "现在可以买卖股票，也能试试 3 倍杠杆。",
    cta: "进入股市交易",
    panel: "stock",
    hint: "踩中 A股！可打开股市买卖股票",
  },
  lottery: {
    title: "踩中超级彩票站",
    text: "花 200 元选个号码，下轮开奖有机会抱走奖池。",
    cta: "去买彩票",
    panel: "lottery",
    hint: "踩中彩票站！点「去买彩票」选号",
  },
  market: {
    title: "踩中黑市道具店",
    text: "已经顺手摸到一张机会卡。还可以再花 600 元抽一张。",
    cta: "黑市抽卡",
    panel: "cards",
    hint: "踩中黑市！可打开机会卡继续抽卡",
  },
  tax: {
    title: "刚交完税",
    text: "现金紧的话，可以去银行抵押贷款或借一笔周转。",
    cta: "办理贷款",
    panel: "bank",
    hint: "现金紧？可打开银行办理贷款",
  },
};

function stockHoldValue(state: ClientGameView, youId: string): number {
  const me = state.players.find((p) => p.id === youId);
  if (!me) return 0;
  let v = 0;
  for (const s of state.stocks) {
    const h = me.stocks[s.symbol];
    v += (h?.shares ?? 0) * s.price;
    if ((h?.levShares ?? 0) > 0) v += Math.max(0, h.levShares * s.price - h.levDebt);
  }
  return Math.round(v);
}

function upgradeGate(myTurn: boolean, upgradedThisTurn: boolean): { disabled: boolean; label: string | null } {
  if (!myTurn) return { disabled: true, label: "等待自己回合" };
  if (upgradedThisTurn) return { disabled: true, label: "本回合已升级" };
  return { disabled: false, label: null };
}

export function GameHud({
  state,
  youId,
  muted,
  selectedTile,
  toast,
  diceFx,
  onMute,
  onCamera,
  onRoll,
  onBuy,
  onSkipBuy,
  onEndTurn,
  onUpgrade,
  onSkipBuild,
  onUseCard,
  onBuyCard,
  onStock,
  onLottery,
  onMortgage,
  onLoan,
  onPayJail,
  onChat,
  onTaunt,
  onSelectTile,
  onCopyWechat,
}: {
  state: ClientGameView;
  youId: string;
  muted: boolean;
  selectedTile: number | null;
  toast: string;
  diceFx: { a: number; b: number; total: number } | null;
  onMute: () => void;
  onCamera: (type: "fit" | "me" | "in" | "out") => void;
  onRoll: () => void;
  onBuy: () => void;
  onSkipBuy: () => void;
  onEndTurn: () => void;
  onUpgrade: (tileId: number, propertyType?: PropertyKind) => void;
  onSkipBuild: () => void;
  onUseCard: (card: CardId, opts: { targetId?: string; tileId?: number; dice?: number; equalizeAll?: boolean }) => void;
  onBuyCard: () => void;
  onStock: (symbol: StockSymbol, shares: number, side: "buy" | "sell", leverage: boolean) => void;
  onLottery: (n?: number) => void;
  onMortgage: (tileId: number, on: boolean) => void;
  onLoan: (amount: number, repay: boolean) => void;
  onPayJail: () => void;
  onChat: (text: string) => void;
  onTaunt: (text: string) => void;
  onSelectTile: (id: number) => void;
  onCopyWechat: () => void;
}) {
  const me = state.players.find((p) => p.id === youId);
  const cur = state.players[state.turnIndex];
  const myTurn = cur?.id === youId && !me?.bankrupt;
  const [panel, setPanel] = useState<Panel>("none");
  const [chat, setChat] = useState("");
  const [card, setCard] = useState<CardId | null>(null);
  const [targetId, setTargetId] = useState<string>("");
  const [dicePick, setDicePick] = useState(6);
  const [lotto, setLotto] = useState(8);
  const [shares, setShares] = useState(5);
  const [pickedType, setPickedType] = useState<PropertyKind>("signature");
  const [railOpen, setRailOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 720);
  const [promptDismissed, setPromptDismissed] = useState<string | null>(null);
  const [bannerHidden, setBannerHidden] = useState(false);
  const myCities = useMemo(
    () => TILES.filter((t) => state.tiles[t.id]?.ownerId === youId),
    [state.tiles, youId],
  );
  const buildTileId = state.pending?.type === "build" ? state.pending.tileId : null;
  const gate = upgradeGate(myTurn, Boolean(state.upgradedThisTurn));
  const landed = me ? tileById(me.position) : null;
  const promptKey = me && state.lastMove?.playerId === youId ? `${state.lastMove.to}-${state.round}-${state.turnIndex}` : null;
  const special = myTurn && landed ? SPECIAL_PROMPTS[landed.kind] : undefined;
  const showSpecialPrompt = Boolean(special && promptKey && promptDismissed !== promptKey && panel === "none" && !diceFx);
  const stockValue = stockHoldValue(state, youId);
  const ownedNames = myCities.map((t) => t.name);

  useEffect(() => {
    setPromptDismissed(null);
  }, [state.turnIndex, state.round]);

  useEffect(() => {
    setBannerHidden(false);
    if (!state.banner) return;
    const t = window.setTimeout(() => setBannerHidden(true), 2800);
    return () => window.clearTimeout(t);
  }, [state.banner?.id]);

  const turnHint = (() => {
    if (state.phase === "ended") return `冠军：${state.players.find((p) => p.id === state.winnerId)?.name ?? "—"}`;
    if (!myTurn) return `等待 ${cur?.name ?? "对手"} 行动`;
    if ((me?.jailTurns ?? 0) > 0 && state.turnPhase === "preRoll") return "你在监狱：点「摇骰子出狱」，掷出双倍即可离开";
    if (state.turnPhase === "preRoll") return "轮到你了：可先用机会卡，再点「掷骰子」";
    if (state.turnPhase === "awaitBuy") return "踩中空地！决定买下或放弃";
    if (state.turnPhase === "awaitBuild") return "选一种房产类型开工，或先拿地不盖";
    if (special) return special.hint;
    if (landed?.kind === "rest") return "收费停车区：已强制缴纳停车费 ¥1,000 放行";
    if (landed?.kind === "jail") return "路过监狱：这里只是参观，入狱后需摇骰子出狱";
    if ((me?.cash ?? 0) < 2500) return "现金不多，可打开银行办理贷款";
    if (state.turnPhase === "postRoll") return "可以升级 1 处房产，或点「结束回合」";
    return "轮到你了";
  })();

  const playCard = () => {
    if (!card) return;
    const def = CARDS[card];
    onUseCard(card, {
      targetId: def.needsTarget ? targetId : undefined,
      tileId: def.needsTile ? selectedTile ?? undefined : undefined,
      dice: def.needsDice ? dicePick : undefined,
      equalizeAll: card === "equalize" && targetId === "ALL",
    });
    setCard(null);
  };

  return (
    <div className={`hud ${railOpen ? "rail-open" : "rail-collapsed"}`} data-testid="game-hud">
      <div className="sr-only" data-testid="board-city-list">
        {TILES.filter((t) => t.kind === "city")
          .map((t) => t.name)
          .join(" ")}
      </div>

      <div className="asset-strip" data-testid="asset-strip">
        <span data-testid="asset-cash">
          现金 <b>¥{(me?.cash ?? 0).toLocaleString("zh-CN")}</b>
        </span>
        <span data-testid="asset-props">
          房产 <b>{myCities.length}</b>
          {ownedNames.length ? <small>{ownedNames.slice(0, 3).join("·")}{ownedNames.length > 3 ? "…" : ""}</small> : <small>尚未买地</small>}
        </span>
        <span data-testid="asset-worth">
          股票/总资产 <b>¥{stockValue.toLocaleString("zh-CN")}</b>
          <small>身家 ¥{(me?.netWorth ?? 0).toLocaleString("zh-CN")}</small>
        </span>
        {(me?.loan ?? 0) > 0 ? (
          <span className="debt" data-testid="asset-loan">
            负债 <b>¥{me!.loan.toLocaleString("zh-CN")}</b>
          </span>
        ) : null}
      </div>

      {state.banner && !bannerHidden ? (
        <div className={`banner tone-${state.banner.tone}`} data-testid="event-banner">
          <b>{state.banner.title}</b>
          <span>{state.banner.text}</span>
        </div>
      ) : null}

      <header className="topbar">
        <div className="brand">
          <b>中国大富翁</b>
          <span data-testid="round-label">第 {state.round} 轮</span>
        </div>
        <div className="top-stats">
          <span data-testid="jackpot-label">奖池 {state.lottery.jackpot.toLocaleString("zh-CN")}</span>
          {state.event ? <span className="event-chip">{state.event.name}</span> : null}
        </div>
        <div className="top-actions">
          <button data-testid="overview-toggle" onClick={() => onCamera("fit")}>
            全图
          </button>
          <button data-testid="mute-toggle" onClick={onMute}>
            {muted ? "音效关" : "音效开"}
          </button>
          <button data-testid="copy-wechat-room" onClick={onCopyWechat}>
            复制微信群邀请
          </button>
        </div>
      </header>

      <button
        className="rail-toggle"
        data-testid="player-rail-toggle"
        onClick={() => setRailOpen((v) => !v)}
      >
        {railOpen ? "收起玩家" : `玩家 ${state.players.length}`}
      </button>
      <aside className={`player-rail ${railOpen ? "open" : "collapsed"}`} data-testid="player-rail">
        {state.players.map((p) => (
          <div
            key={p.id}
            className={`player-chip ${p.id === cur?.id ? "active" : ""} ${p.bankrupt ? "dead" : ""}`}
            data-testid={`player-${p.seat}`}
          >
            <b>
              {p.name}
              {p.id === youId ? "（你）" : ""}
            </b>
            <span>{p.bankrupt ? "破产" : `${p.cash.toLocaleString("zh-CN")} 元`}</span>
            <small>身家 {p.netWorth.toLocaleString("zh-CN")}</small>
          </div>
        ))}
      </aside>

      <div className="turn-strip" data-testid="turn-strip">
        {state.phase === "ended" ? (
          <b>冠军：{state.players.find((p) => p.id === state.winnerId)?.name ?? "—"}</b>
        ) : (
          <>
            当前回合：<b>{cur?.name}</b>
            {myTurn ? " · 轮到你啦" : " · 等待中"}
            {state.dice ? ` · 骰子 ${state.dice[0]}${state.dice[1] ? `+${state.dice[1]}` : ""}` : ""}
          </>
        )}
      </div>

      <div className="turn-hint" data-testid="turn-hint">
        {turnHint}
      </div>

      <div className="camera-controls" data-testid="camera-controls">
        <button data-testid="fit-board" onClick={() => onCamera("fit")}>
          全图
        </button>
        <button data-testid="center-me" onClick={() => onCamera("me")}>
          居中到我
        </button>
        <button data-testid="zoom-in" onClick={() => onCamera("in")}>
          +
        </button>
        <button data-testid="zoom-out" onClick={() => onCamera("out")}>
          −
        </button>
      </div>

      {diceFx ? (
        <div className="dice-fx" data-testid="dice-fx">
          <div className="dice-fx-dice">
            <span className="dice-cube">{diceFx.a}</span>
            {diceFx.b ? <span className="dice-cube delay">{diceFx.b}</span> : null}
          </div>
          <b className="dice-fx-total">{diceFx.total}</b>
          <small>点！</small>
        </div>
      ) : null}

      {showSpecialPrompt && special ? (
        <div className="tile-prompt" data-testid="tile-prompt">
          <b>{special.title}</b>
          <p>{special.text}</p>
          <div className="row">
            <button
              className="primary"
              data-testid="tile-prompt-cta"
              onClick={() => {
                setPanel(special.panel);
                setPromptDismissed(promptKey);
              }}
            >
              {special.cta}
            </button>
            <button data-testid="tile-prompt-dismiss" onClick={() => setPromptDismissed(promptKey)}>
              先看看棋盘
            </button>
          </div>
        </div>
      ) : null}

      <div className="action-dock">
        {myTurn && state.turnPhase === "preRoll" ? (
          <button className="primary big" data-testid="roll-dice" onClick={onRoll}>
            {(me?.jailTurns ?? 0) > 0 ? "摇骰子出狱" : "掷骰子"}
          </button>
        ) : null}
        {myTurn && state.turnPhase === "awaitBuy" && state.pending?.type === "buy" ? (
          <div className="buy-box" data-testid="buy-prompt">
            <span>
              购买 {tileById(state.pending.tileId).name}？{state.pending.price} 元
            </span>
            <button className="primary" data-testid="buy-city" onClick={onBuy}>
              买下
            </button>
            <button data-testid="skip-buy" onClick={onSkipBuy}>
              放弃
            </button>
          </div>
        ) : null}
        {myTurn && state.turnPhase === "postRoll" ? (
          <button className="primary big" data-testid="end-turn" onClick={onEndTurn}>
            结束回合
          </button>
        ) : null}
        {myTurn && (me?.jailTurns ?? 0) > 0 ? (
          <div className="jail-hint" data-testid="jail-hint">
            监狱（摇骰子出狱）· 剩余 {me!.jailTurns} 次
          </div>
        ) : null}
        <div className="panel-btns">
          <button data-testid="open-cards" onClick={() => setPanel(panel === "cards" ? "none" : "cards")}>
            机会卡 {me?.cards.length ?? 0}
          </button>
          <button data-testid="open-stock" onClick={() => setPanel(panel === "stock" ? "none" : "stock")}>
            股市
          </button>
          <button data-testid="open-bank" onClick={() => setPanel(panel === "bank" ? "none" : "bank")}>
            银行
          </button>
          <button data-testid="open-lottery" onClick={() => setPanel(panel === "lottery" ? "none" : "lottery")}>
            彩票
          </button>
          <button data-testid="open-assets" onClick={() => setPanel(panel === "assets" ? "none" : "assets")}>
            资产
          </button>
          <button data-testid="open-chat" onClick={() => setPanel(panel === "chat" ? "none" : "chat")}>
            聊天
          </button>
        </div>
      </div>

      <div className="taunt-bar">
        {TAUNTS.map((t) => (
          <button key={t} data-testid={`taunt-${t}`} onClick={() => onTaunt(t)}>
            {t}
          </button>
        ))}
      </div>

      {myTurn && state.turnPhase === "awaitBuild" && buildTileId !== null ? (
        <div className="panel sheet build-sheet" data-testid="build-picker">
          <div className="sheet-head">
            <h3>选择 {tileById(buildTileId).name} 的房产类型</h3>
          </div>
          <div className="type-grid">
            {PROPERTY_TYPES.map((pt) => {
              const city = tileById(buildTileId).name;
              const sig = signatureOf(city);
              const title = pt.id === "signature" ? sig?.name ?? pt.name : pt.name;
              const icon = pt.id === "signature" ? sig?.icon ?? pt.icon : pt.icon;
              const cost = buildCost(1, pt.id, city);
              const signature = pt.id === "signature";
              return (
                <button
                  key={pt.id}
                  type="button"
                  className={`${pickedType === pt.id ? "picked" : ""} ${signature ? "signature-card" : ""}`}
                  data-testid={`build-type-${pt.id}`}
                  onClick={() => setPickedType(pt.id)}
                >
                  <span className="type-title">
                    <i>{icon}</i>
                    {title}
                  </span>
                  <em>建造 ¥{cost.toLocaleString("zh-CN")}</em>
                  <small className="type-tag">{signature ? "城市限定" : pt.tag}</small>
                </button>
              );
            })}
          </div>
          {(() => {
            const city = tileById(buildTileId).name;
            const picked = PROPERTY_TYPES.find((pt) => pt.id === pickedType);
            const sig = signatureOf(city);
            const previewTitle = pickedType === "signature" ? sig?.name ?? picked?.name ?? "城市限定" : picked?.name ?? "";
            const previewDesc = pickedType === "signature" ? sig?.desc ?? picked?.desc ?? "" : picked?.desc ?? "";
            return (
              <div className="build-preview" data-testid="build-preview">
                <b>{previewTitle}</b>
                <p>{previewDesc}</p>
              </div>
            );
          })()}
          <div className="row">
            <button
              className="primary"
              data-testid="confirm-build"
              disabled={gate.disabled}
              onClick={() => onUpgrade(buildTileId, pickedType)}
            >
              {gate.label ?? "开工建造"}
            </button>
            <button data-testid="skip-build" onClick={onSkipBuild}>
              先拿地不盖
            </button>
          </div>
        </div>
      ) : null}

      {panel === "cards" && me ? (
        <div className="panel sheet cards-sheet" data-testid="cards-panel">
          <div className="sheet-head">
            <h3>机会卡</h3>
            <button className="sheet-close" data-testid="close-panel" onClick={() => setPanel("none")}>
              收起
            </button>
          </div>
          <p className="sheet-hint">掷骰前使用。路障/地雷/强买/拆迁请先点棋盘格子。</p>
          <div className="card-list">
            {me.cards.length === 0 ? (
              <div className="empty-cards" data-testid="empty-cards">
                暂无机会卡
              </div>
            ) : (
              me.cards.map((c, i) => (
                <button
                  key={`${c}-${i}`}
                  className={card === c ? "picked" : ""}
                  data-testid={`card-${c}`}
                  onClick={() => setCard(c)}
                  disabled={!myTurn || state.turnPhase !== "preRoll"}
                >
                  <b>{CARDS[c].name}</b>
                  <span>{CARDS[c].desc}</span>
                </button>
              ))
            )}
          </div>
          {card && CARDS[card].needsTarget ? (
            <select data-testid="card-target" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">选择对手</option>
              {card === "equalize" ? <option value="ALL">全场平分</option> : null}
              {state.players
                .filter((p) => p.id !== youId && !p.bankrupt)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          ) : null}
          {card && CARDS[card].needsDice ? (
            <div className="dice-pick">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button key={n} className={dicePick === n ? "picked" : ""} onClick={() => setDicePick(n)}>
                  {n}
                </button>
              ))}
            </div>
          ) : null}
          {card && CARDS[card].needsTile ? (
            <label>
              选择格子
              <select
                data-testid="card-tile"
                value={selectedTile ?? ""}
                onChange={(e) => onSelectTile(Number(e.target.value))}
              >
                <option value="">请选择</option>
                {TILES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} · {t.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="row">
            <button className="primary" data-testid="play-card" disabled={!card} onClick={playCard}>
              使用卡牌
            </button>
            <button data-testid="buy-card" onClick={onBuyCard}>
              黑市买卡 600
            </button>
          </div>
        </div>
      ) : null}

      {panel === "stock" ? (
        <div className="panel wide sheet" data-testid="stock-panel">
          <div className="sheet-head">
            <h3>迷你股市 · 可 3 倍杠杆</h3>
            <button className="sheet-close" data-testid="close-panel" onClick={() => setPanel("none")}>
              收起
            </button>
          </div>
          <label>
            手数
            <input
              data-testid="stock-shares"
              type="number"
              min={1}
              value={shares}
              onChange={(e) => setShares(Number(e.target.value))}
            />
          </label>
          {state.stocks.map((s) => {
            const h = me?.stocks[s.symbol];
            const up = s.price >= s.prev;
            return (
              <div key={s.symbol} className="stock-row" data-testid={`stock-${s.symbol}`}>
                <div>
                  <b>{s.name}</b>
                  <span className={up ? "up" : "down"}>
                    {s.price} {up ? "▲" : "▼"}
                    {s.halted ? " 熔断" : ""}
                  </span>
                  <small>
                    现货 {h?.shares ?? 0} · 杠杆 {h?.levShares ?? 0}
                  </small>
                </div>
                <div className="row">
                  <button data-testid={`buy-${s.symbol}`} onClick={() => onStock(s.symbol, shares, "buy", false)}>
                    买入
                  </button>
                  <button data-testid={`lev-${s.symbol}`} onClick={() => onStock(s.symbol, shares, "buy", true)}>
                    3x买
                  </button>
                  <button onClick={() => onStock(s.symbol, shares, "sell", false)}>卖出</button>
                  <button onClick={() => onStock(s.symbol, shares, "sell", true)}>平杠杆</button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {panel === "bank" && me ? (
        <div className="panel sheet" data-testid="bank-panel">
          <div className="sheet-head">
            <h3>银行抵押 & 高利贷</h3>
            <button className="sheet-close" data-testid="close-panel" onClick={() => setPanel("none")}>
              收起
            </button>
          </div>
          <p>
            现金 {me.cash} · 负债 {me.loan}
          </p>
          <div className="row">
            <button data-testid="take-loan" onClick={() => onLoan(2000, false)}>
              借 2000
            </button>
            <button data-testid="repay-loan" onClick={() => onLoan(2000, true)}>
              还 2000
            </button>
          </div>
          {myCities.map((t) => {
            const rt = state.tiles[t.id]!;
            return (
              <div key={t.id} className="row">
                <span>
                  {t.name} {rt.mortgaged ? "（已抵押）" : ""}
                </span>
                <button onClick={() => onMortgage(t.id, !rt.mortgaged)}>{rt.mortgaged ? "赎回" : "抵押"}</button>
              </div>
            );
          })}
        </div>
      ) : null}

      {panel === "lottery" ? (
        <div className="panel sheet" data-testid="lottery-panel">
          <div className="sheet-head">
            <h3>超级滚动彩票</h3>
            <button className="sheet-close" data-testid="close-panel" onClick={() => setPanel("none")}>
              收起
            </button>
          </div>
          <p>
            奖池 {state.lottery.jackpot} · 第 {state.lottery.nextDrawRound} 轮开奖 · 票价 200
          </p>
          <input
            data-testid="lottery-number"
            type="number"
            min={0}
            max={99}
            value={lotto}
            onChange={(e) => setLotto(Number(e.target.value))}
          />
          <button className="primary" data-testid="buy-lottery" onClick={() => onLottery(lotto)}>
            买号
          </button>
        </div>
      ) : null}

      {panel === "assets" ? (
        <div className="panel sheet" data-testid="assets-panel">
          <div className="sheet-head">
            <h3>我的地产</h3>
            <button className="sheet-close" data-testid="close-panel" onClick={() => setPanel("none")}>
              收起
            </button>
          </div>
          {Object.values(REGIONS).map((r) => (
            <div key={r.name} className="region-line">
              <i style={{ background: r.color }} />
              {r.name}
            </div>
          ))}
          {myCities.map((t) => {
            const rt = state.tiles[t.id]!;
            const sig = signatureOf(t.name);
            return (
              <div key={t.id} className="asset-block">
                <span>
                  {t.name} · {propertyLabel(rt.propertyType, t.name, rt.level)} Lv{rt.level}
                </span>
                {t.kind === "city" && rt.level <= 0 ? (
                  <div className="type-grid compact">
                    {PROPERTY_TYPES.map((pt) => (
                      <button
                        key={pt.id}
                        data-testid={`asset-build-${t.id}-${pt.id}`}
                        disabled={gate.disabled}
                        onClick={() => onUpgrade(t.id, pt.id)}
                      >
                        {gate.label ??
                          (pt.id === "signature" ? `${sig?.icon ?? "⭐"} ${sig?.name}` : `${pt.icon} ${pt.name}`)}
                      </button>
                    ))}
                  </div>
                ) : null}
                {t.kind === "city" && rt.level > 0 && rt.level < 4 ? (
                  <button data-testid={`upgrade-${t.id}`} disabled={gate.disabled} onClick={() => onUpgrade(t.id)}>
                    {gate.label ?? `升级 ${rt.propertyType ? buildCost(rt.level + 1, rt.propertyType, t.name) : ""}`}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {panel === "chat" ? (
        <div className="panel chat-panel sheet" data-testid="chat-panel">
          <div className="sheet-head">
            <h3>房间聊天</h3>
            <button className="sheet-close" data-testid="close-panel" onClick={() => setPanel("none")}>
              收起
            </button>
          </div>
          <div className="chat-log">
            {state.chat.map((m) => (
              <div key={m.id} className={`chat-line ${m.kind}`}>
                <b>{m.name}</b> {m.text}
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onChat(chat);
              setChat("");
            }}
          >
            <input data-testid="chat-input" value={chat} onChange={(e) => setChat(e.target.value)} placeholder="说点什么…" />
            <button data-testid="chat-send" type="submit">
              发送
            </button>
          </form>
        </div>
      ) : null}

      <div className="log-box" data-testid="game-log">
        {state.log.slice(-6).map((l) => (
          <div key={l.id}>{l.text}</div>
        ))}
      </div>

      {toast ? (
        <div className="toast" data-testid="toast">
          {toast}
        </div>
      ) : null}

      {selectedTile !== null ? (
        <div className="tile-inspect" data-testid="tile-inspect">
          {tileById(selectedTile).kind === "jail"
            ? "监狱（摇骰子出狱）"
            : tileById(selectedTile).kind === "rest"
              ? "停车区（强制交费放行）"
              : tileById(selectedTile).name}
          <button onClick={() => onSelectTile(selectedTile)}>已选</button>
        </div>
      ) : null}
    </div>
  );
}
