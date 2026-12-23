import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  JAIL_BAIL,
  LOTTERY_DRAW_EVERY,
  LOTTERY_MAX,
  LOTTERY_MAX_TICKETS_PER_ROUND,
  LOTTERY_MIN,
  LOTTERY_TICKET_PRICE,
  LOTTERY_WIN_COUNT,
  MAX_BUILDING_LEVEL,
  MAX_ROUNDS,
  DICE_ANIMATION_MS,
  SPORTS_BET_AMOUNT,
  avatarEmojiOf,
  contrastInkOf,
  isStockMarketUnlocked,
  lotterySalesOpen,
  playerColorOf,
  stockMarketLockedHint,
} from "../../shared/constants";
import {
  isStockMarketTrading,
  playerConfirmedStockMarket,
  stockMarketConfirmProgress,
} from "../../shared/stocks";
import { MarketIndexChart, StockSparkline, formatYuanPnl, pnlPct } from "./StockCharts";
import { PixelAvatar } from "./PixelAvatar";
import { CARDS } from "../../shared/cards";
import { TILES, activeTileIdsOf, isTileIdActive, tileById } from "../../shared/board";
import { PROPERTY_TYPES, buildCost, propertyCurrentValue, propertyLabel, signatureOf } from "../../shared/properties";
import { currentRailToll, railCurrentValue, railTollRuleText, railTransferRuleText, railUpgradeCost, tileAssetPrice } from "../../shared/rails";
import { buildingTypeIcon, explainTile, starLabel } from "../../shared/tileInfo";
import { computeCityToll, nightmarketRuleText } from "../../shared/tolls";
import { applyCommerceTollAdjustments, commerceBuffBadges, discountedUpgradeCost } from "../../shared/commerce";
import { formatCashFlowBadge, formatCashFlowHistoryLine } from "../../shared/cashflow";
import type { ActionEvent, CardId, CashFlowEvent, ClientGameView, PropertyKind, StockSymbol, TileKind } from "../../shared/types";
import { WorldChannel } from "./WorldChannel";
import { CashText } from "./CashText";
type Panel = "none" | "stock" | "bank" | "lottery" | "cards" | "assets" | "history" | "event";

const SPECIAL_PROMPTS: Partial<
  Record<TileKind, { title: string; text: string; cta: string; panel: Panel; hint: string }>
> = {
  stock: {
    title: "全球股市开盘",
    text: "行情已经涨跌一轮。所有未破产玩家都可以同步买卖，确认后才会继续回合。",
    cta: "进入股市交易",
    panel: "stock",
    hint: "全球股市开盘！请买卖或确认本轮交易",
  },
  sports: {
    title: "踩中体彩",
    text: "全场未破产玩家必须下注 ¥500，选定球队后同步开奖。",
    cta: "查看体彩",
    panel: "none",
    hint: "体彩竞猜进行中，请选择球队",
  },
  lottery: {
    title: "踩中超级彩票站",
    text: "逢第 3/6/9… 轮可花 300 元选号，每人每轮最多 5 张，3 轮后开奖。",
    cta: "去买彩票",
    panel: "lottery",
    hint: "踩中彩票站！点「去买彩票」选号",
  },
  market: {
    title: "踩中黑市道具店",
    text: "已经顺手摸到一张机会卡。本回合落地踩中黑市，可再花 600 元买 1 张。",
    cta: "黑市抽卡",
    panel: "cards",
    hint: "踩中黑市！本回合可再买 1 张机会卡",
  },
  tax: {
    title: "刚交完税",
    text: "现金紧的话，可以去银行抵押贷款或借一笔周转。",
    cta: "办理贷款",
    panel: "bank",
    hint: "现金紧？可打开银行办理贷款",
  },
};

function stockHoldValue(state: ClientGameView, playerId: string): number {
  const me = state.players.find((p) => p.id === playerId);
  if (!me) return 0;
  let v = 0;
  for (const s of state.stocks) {
    const h = me.stocks[s.symbol];
    v += (h?.shares ?? 0) * s.price;
    if ((h?.levShares ?? 0) > 0) v += Math.max(0, h.levShares * s.price - h.levDebt);
  }
  return Math.round(v);
}

function stockChangePct(price: number, prev: number): number {
  if (!prev) return 0;
  return Math.round(((price - prev) / prev) * 100);
}

function actionInvolvesPlayer(action: ActionEvent, playerId: string): boolean {
  if (action.actorId === playerId || action.targetId === playerId) return true;
  if (action.deltas.some((d) => d.playerId === playerId)) return true;
  if (action.lotteryWinners?.some((w) => w.id === playerId)) return true;
  return false;
}

function ActionHistoryPanel({
  state,
  filterId,
  onFilter,
}: {
  state: ClientGameView;
  filterId: string | "all";
  onFilter: (id: string | "all") => void;
}) {
  const tintOf = (p: { color?: string; seat: number }) => p.color || playerColorOf(p.seat);
  const rows = (state.actionFeed ?? []).filter((action) => filterId === "all" || actionInvolvesPlayer(action, filterId));
  return (
    <div className="action-history" data-testid="action-history">
      <div className="history-filters" data-testid="history-filters">
        <button
          type="button"
          className={filterId === "all" ? "picked" : ""}
          data-testid="history-filter-all"
          onClick={() => onFilter("all")}
        >
          全部
        </button>
        {state.players.map((p) => (
          <button
            type="button"
            key={p.id}
            className={`history-chip ${filterId === p.id ? "picked" : ""}`}
            data-testid={`history-filter-${p.seat}`}
            onClick={() => onFilter(p.id)}
            title={p.name}
          >
            <i className="avatar-badge tiny" style={{ background: tintOf(p), borderColor: tintOf(p) }}>
              <PixelAvatar id={p.avatar} />
            </i>
            {p.name}
          </button>
        ))}
      </div>
      <div className="history-list" data-testid="history-list">
        {rows.length === 0 ? (
          <p className="empty-cards">还没有操作记录</p>
        ) : (
          rows.map((action) => {
            const actor = state.players.find((p) => p.id === action.actorId);
            return (
              <article key={action.id} className="history-row">
                <b>
                  {actor ? (
                    <i className="avatar-badge tiny" style={{ background: tintOf(actor), borderColor: tintOf(actor) }}>
                      <PixelAvatar id={actor.avatar} />
                    </i>
                  ) : null}
                  {action.title}
                </b>
                <span>
                  <CashText text={action.text} />
                </span>
                {action.deltas.length ? (
                  <small className="history-cash-line">
                    {action.deltas.map((d, index) => {
                      const who = state.players.find((p) => p.id === d.playerId);
                      const line = formatCashFlowHistoryLine(d, who?.name ?? "?");
                      return (
                        <span key={`${action.id}-d-${index}`} className={d.amount >= 0 ? "cash-in" : "cash-out"}>
                          {who ? avatarEmojiOf(who.avatar) : ""}
                          {line}
                          {index < action.deltas.length - 1 ? " · " : ""}
                        </span>
                      );
                    })}
                  </small>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

function upgradeGate(myTurn: boolean, upgradedThisTurn: boolean): { disabled: boolean; label: string | null } {
  if (!myTurn) return { disabled: true, label: "等待自己回合" };
  if (upgradedThisTurn) return { disabled: true, label: "本回合已升级" };
  return { disabled: false, label: null };
}

function Sheet({
  title,
  testId,
  wide,
  extraClass,
  onClose,
  closeLabel = "✕ 返回棋盘",
  footer,
  children,
}: {
  title: string;
  testId: string;
  wide?: boolean;
  extraClass?: string;
  onClose: () => void;
  closeLabel?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`panel sheet ${wide ? "wide" : ""} ${extraClass ?? ""}`} data-testid={testId}>
      <div className="sheet-head">
        <h3>{title}</h3>
        <button className="sheet-close" data-testid={testId === "build-picker" ? "close-build" : "close-panel"} onClick={onClose}>
          {closeLabel}
        </button>
      </div>
      <div className="sheet-body">{children}</div>
      {footer ? <div className="sheet-footer">{footer}</div> : null}
    </div>
  );
}

export function GameHud({
  state,
  youId,
  muted,
  selectedTile,
  toast,
  diceFx,
  landingHold = false,
  onDiceCupComplete,
  onMute,
  onCamera,
  onRoll,
  onBuy,
  onSkipBuy,
  onRailTransfer,
  onCommerceSelect,
  onEndTurn,
  onUpgrade,
  onSkipBuild,
  onSkipUpgrade,
  onUseCard,
  onBuyCard,
  onStock,
  onStockConfirm,
  onSportsPick,
  onLottery,
  onLotterySkip,
  onMortgage,
  onLoan,
  onPayJail,
  onSelectTile,
  onCopyWechat,
  onEndGame,
  onLeaveRoom,
  onBlockingUiChange,
}: {
  state: ClientGameView;
  youId: string;
  muted: boolean;
  selectedTile: number | null;
  toast: string;
  diceFx: { a: number; b: number; total: number } | null;
  landingHold?: boolean;
  onDiceCupComplete?: () => void;
  onMute: () => void;
  onCamera: (type: "fit" | "me" | "turn" | "in" | "out") => void;
  onRoll: () => void;
  onBuy: () => void;
  onSkipBuy: () => void;
  onRailTransfer: (tileId: number | null) => void;
  onCommerceSelect: (tileId: number) => void;
  onEndTurn: () => void;
  onUpgrade: (tileId: number, propertyType?: PropertyKind) => void;
  onSkipBuild: () => void;
  onSkipUpgrade: () => void;
  onUseCard: (card: CardId, opts: { targetId?: string; tileId?: number; dice?: number; equalizeAll?: boolean }) => void;
  onBuyCard: () => void;
  onStock: (symbol: StockSymbol, shares: number, side: "buy" | "sell", leverage: boolean) => void;
  onStockConfirm: () => void;
  onSportsPick: (side: "A" | "B") => void;
  onLottery: (n?: number) => void;
  onLotterySkip: () => void;
  onMortgage: (tileId: number, on: boolean) => void;
  onLoan: (amount: number, repay: boolean) => void;
  onPayJail: () => void;
  onSelectTile: (id: number | null) => void;
  onCopyWechat: () => void;
  onEndGame: () => void;
  onLeaveRoom: () => void;
  onBlockingUiChange?: (blocking: boolean) => void;
}) {
  const me = state.players.find((p) => p.id === youId);
  const cur = state.players[state.turnIndex];
  const myTurn = cur?.id === youId && !me?.bankrupt;
  const [panel, setPanel] = useState<Panel>("none");
  const [card, setCard] = useState<CardId | null>(null);
  const [targetId, setTargetId] = useState<string>("");
  const [dicePick, setDicePick] = useState(6);
  const [lotto, setLotto] = useState(7);
  const [shares, setShares] = useState(5);
  const [pickedType, setPickedType] = useState<PropertyKind>("signature");
  const [railOpen, setRailOpen] = useState(true);
  const [promptDismissed, setPromptDismissed] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<string | "all">("all");
  const [inspectId, setInspectId] = useState(youId);
  const [stockAutoKey, setStockAutoKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cashBadges, setCashBadges] = useState<(CashFlowEvent & { born: number })[]>([]);
  const [cashPulse, setCashPulse] = useState<"in" | "out" | null>(null);
  const seenCashRef = useRef<Set<string> | null>(null);
  const cashPulseTimer = useRef<number | null>(null);
  const onDiceCupCompleteRef = useRef(onDiceCupComplete);
  onDiceCupCompleteRef.current = onDiceCupComplete;
  const inspectPlayer = state.players.find((p) => p.id === inspectId) ?? me;
  const viewingSelf = !inspectPlayer || inspectPlayer.id === youId;
  const activeIds = useMemo(() => activeTileIdsOf(state), [state.activeTileIds, state.round]);
  const myCities = useMemo(
    () => TILES.filter((t) => activeIds.includes(t.id) && state.tiles[t.id]?.ownerId === youId),
    [state.tiles, youId, activeIds],
  );
  const inspectCities = useMemo(
    () => TILES.filter((t) => activeIds.includes(t.id) && inspectPlayer && state.tiles[t.id]?.ownerId === inspectPlayer.id),
    [state.tiles, inspectPlayer, activeIds],
  );
  const buildTileId = state.pending?.type === "build" ? state.pending.tileId : null;
  const gate = upgradeGate(myTurn, Boolean(state.upgradedThisTurn));
  const landed = me ? tileById(me.position) : null;
  const promptKey = me && state.lastMove?.playerId === youId ? `${state.lastMove.to}-${state.round}-${state.turnIndex}` : null;
  const stockUnlocked = isStockMarketUnlocked(state.round);
  const special =
    myTurn && landed
      ? landed.kind === "stock" && !stockUnlocked
        ? {
            title: "股市尚未开市",
            text: stockMarketLockedHint(state.round),
            cta: "查看股市",
            panel: "stock" as Panel,
            hint: stockMarketLockedHint(state.round),
          }
        : SPECIAL_PROMPTS[landed.kind]
      : undefined;
  const sportsBet = state.sportsBet;
  const sportsOpen = Boolean(sportsBet);
  const showSpecialPrompt = Boolean(
    special &&
      promptKey &&
      promptDismissed !== promptKey &&
      panel === "none" &&
      !diceFx &&
      !landingHold &&
      !sportsOpen &&
      landed?.kind !== "sports",
  );
  const openDrawer = (next: Panel) => {
    if (promptKey) setPromptDismissed(promptKey);
    setPanel(next);
  };
  const closeDrawer = () => setPanel("none");
  const stockValue = stockHoldValue(state, youId);
  const ownedNames = myCities.map((t) => t.name);
  const standing = me ? state.tiles[me.position] : null;
  const standingDef = me ? tileById(me.position) : null;
  const canUpgradeNow = Boolean(
    myTurn &&
      me &&
      standing &&
      (standingDef?.kind === "city" || standingDef?.kind === "rail") &&
      standing.ownerId === youId &&
      me.position === standing.id &&
      !standing.mortgaged &&
      standing.level < MAX_BUILDING_LEVEL &&
      !state.upgradedThisTurn &&
      (state.turnPhase === "awaitUpgrade" || state.turnPhase === "postRoll" || state.turnPhase === "awaitBuild"),
  );
  const salesOpen = lotterySalesOpen(state.round);
  const showLotteryPrompt = Boolean(
    myTurn &&
      me &&
      salesOpen &&
      me.lotteryPromptedRound !== state.round &&
      !diceFx &&
      !landingHold &&
      panel === "none" &&
      state.turnPhase !== "awaitBuy" &&
      state.turnPhase !== "awaitBuild" &&
      state.turnPhase !== "awaitUpgrade" &&
      state.turnPhase !== "awaitRailTransfer" &&
      state.turnPhase !== "awaitCommerceSelect" &&
      state.turnPhase !== "awaitStockMarket" &&
      state.turnPhase !== "awaitSportsBet",
  );
  const lotteryBought = me ? state.lottery.tickets.filter((t) => t.playerId === me.id).length : 0;
  const lotteryLeft = Math.max(0, LOTTERY_MAX_TICKETS_PER_ROUND - lotteryBought);
  const lotteryQuota = `本轮已购 ${lotteryBought}/${LOTTERY_MAX_TICKETS_PER_ROUND} 张 · ¥${LOTTERY_TICKET_PRICE}/张`;
  const lotteryRule = `逢第 3/6/9… 轮开放购买，3 轮后开奖 · 1~10 选号 · 每${LOTTERY_DRAW_EVERY}轮开${LOTTERY_WIN_COUNT}个号 · 40%中奖率 · ${lotteryQuota}`;
  const stockMarket = state.stockMarket;
  const sportsRemainSec = sportsBet
    ? Math.max(0, Math.ceil((((sportsBet.step === "result" ? sportsBet.resultUntil : sportsBet.timeoutAt) ?? Date.now()) - nowMs) / 1000))
    : 0;
  const mySportsPick = me && sportsBet ? sportsBet.picks[me.id] : null;
  const stockTradingOpen = isStockMarketTrading(stockMarket);
  const stockConfirmed = playerConfirmedStockMarket(stockMarket, me);
  const stockProgress = stockMarketConfirmProgress(stockMarket, state.players);
  const stockRemainSec = stockMarket ? Math.max(0, Math.ceil((stockMarket.timeoutAt - nowMs) / 1000)) : 0;
  const canTradeNow = Boolean(me && !me.bankrupt && stockTradingOpen && !stockConfirmed);
  const canBuyMarketCard = Boolean(
    myTurn &&
      me &&
      tileById(me.position).kind === "market" &&
      state.blackMarketLandedThisTurn &&
      (state.blackMarketBuyLeft ?? 0) > 0 &&
      (state.turnPhase === "preRoll" || state.turnPhase === "postRoll"),
  );
  const tintOf = (p: { color?: string; seat: number }) => p.color || playerColorOf(p.seat);
  const humans = state.players.filter((p) => !p.isBot);
  const canSettle = state.phase === "playing" && (state.hostId === youId || humans.length <= 1);
  const decisionPromptOpen = Boolean(
    showLotteryPrompt ||
      (myTurn &&
        !landingHold &&
        (state.turnPhase === "awaitBuy" ||
          state.turnPhase === "awaitBuild" ||
          state.turnPhase === "awaitUpgrade" ||
          state.turnPhase === "awaitRailTransfer" ||
          state.turnPhase === "awaitCommerceSelect")),
  );
  const modalOpen = panel !== "none" || menuOpen || state.phase === "ended" || Boolean(myTurn && !landingHold && state.turnPhase === "awaitBuild");
  const hideStockBanner = modalOpen || decisionPromptOpen;
  const blockingUi = hideStockBanner || stockTradingOpen || sportsOpen;

  useEffect(() => {
    setPromptDismissed(null);
  }, [state.turnIndex, state.round]);

  useEffect(() => {
    const flows = state.cashFlows ?? [];
    if (!seenCashRef.current) {
      seenCashRef.current = new Set(flows.map((flow) => flow.id));
      return;
    }
    const incoming = flows.filter((flow) => flow.playerId === youId && !seenCashRef.current!.has(flow.id) && flow.delta);
    for (const flow of flows) seenCashRef.current.add(flow.id);
    if (!incoming.length) return;
    const born = Date.now();
    setCashBadges((cur) => [...cur, ...incoming.map((flow) => ({ ...flow, born }))].slice(-6));
    const last = incoming[incoming.length - 1]!;
    setCashPulse(last.delta >= 0 ? "in" : "out");
    if (cashPulseTimer.current) window.clearTimeout(cashPulseTimer.current);
    cashPulseTimer.current = window.setTimeout(() => setCashPulse(null), 720);
  }, [state.cashFlows, youId]);

  useEffect(() => {
    if (!cashBadges.length) return;
    const t = window.setTimeout(() => {
      const now = Date.now();
      setCashBadges((cur) => cur.filter((badge) => now - badge.born < 2600));
    }, 280);
    return () => window.clearTimeout(t);
  }, [cashBadges]);

  useEffect(() => {
    return () => {
      if (cashPulseTimer.current) window.clearTimeout(cashPulseTimer.current);
    };
  }, []);

  useEffect(() => {
    if (state.turnPhase === "awaitBuy" || state.turnPhase === "awaitBuild" || state.turnPhase === "awaitRailTransfer" || state.turnPhase === "awaitCommerceSelect") {
      setPanel("none");
    }
  }, [state.turnPhase]);

  useEffect(() => {
    if (!sportsOpen) return;
    setPanel("none");
    setMenuOpen(false);
    if (promptKey) setPromptDismissed(promptKey);
  }, [sportsOpen, sportsBet?.openedAt, promptKey]);

  useEffect(() => {
    if (!stockTradingOpen && !sportsOpen) return;
    setNowMs(Date.now());
    const t = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [stockTradingOpen, sportsOpen, stockMarket?.openedAt, sportsBet?.openedAt]);

  useEffect(() => {
    if (!youId) return;
    setInspectId((cur) => (state.players.some((p) => p.id === cur) ? cur : youId));
  }, [youId, state.players]);

  useEffect(() => {
    if (!stockTradingOpen || diceFx || landingHold) return;
    const key = `market-${stockMarket?.openedAt ?? 0}-${stockMarket?.triggerPlayerId ?? ""}`;
    if (stockAutoKey === key) return;
    setStockAutoKey(key);
    setPromptDismissed(promptKey);
    if (!me?.bankrupt) setPanel("stock");
  }, [stockTradingOpen, diceFx, landingHold, stockMarket?.openedAt, stockMarket?.triggerPlayerId, stockAutoKey, promptKey, me?.bankrupt]);

  useEffect(() => {
    onBlockingUiChange?.(blockingUi);
  }, [blockingUi, onBlockingUiChange]);

  useEffect(() => {
    if (!diceFx) return;
    const timer = window.setTimeout(() => {
      onDiceCupCompleteRef.current?.();
    }, DICE_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [diceFx]);

  useEffect(() => {
    return () => onBlockingUiChange?.(false);
  }, [onBlockingUiChange]);

  const turnHint = (() => {
    if (state.phase === "ended") return `冠军：${state.players.find((p) => p.id === state.winnerId)?.name ?? "—"}`;
    if (stockTradingOpen) {
      return `全球股市交易中：${stockProgress.confirmed}/${stockProgress.total} 位玩家已确认 · 剩余 ${stockRemainSec}s`;
    }
    if (sportsOpen && sportsBet) {
      const picked = state.players.filter((p) => !p.bankrupt && (sportsBet.picks[p.id] === "A" || sportsBet.picks[p.id] === "B")).length;
      const total = state.players.filter((p) => !p.bankrupt).length;
      return sportsBet.step === "result"
        ? `体彩开奖：${sportsBet.teamA} vs ${sportsBet.teamB} ${sportsBet.score ?? ""}`
        : `体彩竞猜中：${picked}/${total} 位玩家已选定 · 剩余 ${Math.round(sportsRemainSec)}s`;
    }
    if (!myTurn) return `等待 ${cur?.name ?? "对手"} 行动`;
    if (diceFx || landingHold) return "骰子与棋子行动中…";
    if ((me?.jailTurns ?? 0) > 0 && state.turnPhase === "preRoll") return "你在监狱：点「摇骰子出狱」，掷出双数即可出狱";
    if (state.turnPhase === "preRoll") return "轮到你了：可先用机会卡，再点「掷骰子」";
    if (state.turnPhase === "awaitBuy") return "踩中空地！决定买下或放弃";
    if (state.turnPhase === "awaitRailTransfer") return "高铁换乘：可留在当前车站，或前往另一座车站";
    if (state.turnPhase === "awaitCommerceSelect") return "网红探店：请选择 1 处自己未抵押的房产，过路费 +25%";
    if (state.turnPhase === "awaitBuild") return "首次买地可直接盖 1 级建筑，或先留空地";
    if (landed?.kind === "commerce") return "踩中商业风云：个人事件骰 1–3 商业危机 / 4–6 商业机遇";
    if (state.turnPhase === "awaitUpgrade" || (state.turnPhase === "postRoll" && canUpgradeNow))
      return "回到自家地！可以升级这一块，或暂不升级";
    if (special) {
      if (landed?.kind === "market" && !canBuyMarketCard) return "本回合黑市买卡已用完，回合将自动继续";
      if (landed?.kind === "market" && canBuyMarketCard) return "踩中黑市！可再买 1 张机会卡，或点「结束回合」跳过";
      return special.hint;
    }
    if (landed?.kind === "rest") return "收费停车区：已强制缴纳停车费 ¥1,000 放行";
    if (landed?.kind === "jail") return "路过监狱：这里只是参观，入狱后掷出双数即可出狱";
    if ((me?.cash ?? 0) < 2500) return "现金不多，可打开银行办理贷款";
    if (state.turnPhase === "postRoll" && canBuyMarketCard) return "黑市可再买 1 张机会卡，买完或跳过后自动进入下一位";
    if (state.turnPhase === "postRoll" && state.upgradedThisTurn) return "本回合已升级，即将自动进入下一位";
    if (state.turnPhase === "postRoll") return "本回合行动完毕，即将自动进入下一位";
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
    <div
      className={`hud ${railOpen ? "rail-open" : "rail-collapsed"} ${modalOpen ? "modal-open" : ""} ${decisionPromptOpen ? "decision-open" : ""} ${hideStockBanner ? "hide-stock-banner" : ""}`}
      data-testid="game-hud"
      data-modal-open={modalOpen ? "true" : "false"}
      data-blocking-ui={blockingUi ? "true" : "false"}
    >
      <div className="sr-only" data-testid="board-city-list">
        {TILES.filter((t) => t.kind === "city" && isTileIdActive(state, t.id))
          .map((t) => t.name)
          .join(" ")}
      </div>

      <div className="asset-strip" data-testid="asset-strip">
        <span data-testid="round-label">
          第 {state.round}/{MAX_ROUNDS} 轮
        </span>
        <span className="asset-sep">|</span>
        <span data-testid="asset-cash" className={`asset-cash ${cashPulse ? `pulse-${cashPulse}` : ""}`}>
          现金 <b>¥{(me?.cash ?? 0).toLocaleString("zh-CN")}</b>
        </span>
        <span className="asset-sep">|</span>
        <span data-testid="asset-props">
          房产 <b>{myCities.length}</b>
        </span>
        <span className="asset-sep">|</span>
        <span data-testid="asset-worth">
          身家 <b>¥{(me?.netWorth ?? 0).toLocaleString("zh-CN")}</b>
        </span>
        {(me?.loan ?? 0) > 0 ? (
          <>
            <span className="asset-sep">|</span>
            <span className="debt" data-testid="asset-loan">
              负债 <b>¥{me!.loan.toLocaleString("zh-CN")}</b>
            </span>
          </>
        ) : null}
        <span className="sr-only">{ownedNames.join(" ")} 股票 {stockValue}</span>
      </div>
      {cashBadges.length ? (
        <div className="cash-flow-stack" data-testid="cash-flow-stack" aria-live="polite">
          {cashBadges.map((badge, index) => (
            <div
              key={badge.id}
              className={`cash-flow-badge ${badge.delta >= 0 ? "in" : "out"}`}
              data-testid="cash-flow-badge"
              data-cash-tone={badge.delta >= 0 ? "in" : "out"}
              style={{ ["--cash-stack" as string]: String(index) }}
            >
              {formatCashFlowBadge({
                amount: badge.delta,
                reason: badge.reason,
                detail: badge.detail,
                counterpartyName: badge.counterpartyName,
              })}
            </div>
          ))}
        </div>
      ) : null}

      {state.event ? (
        <button
          type="button"
          className="event-status-badge"
          data-testid="event-status-badge"
          onClick={() => openDrawer("event")}
        >
          {state.event.badge || `⚡ ${state.event.name}`}
        </button>
      ) : null}
      {(() => {
        const badges = state.players.flatMap((p) =>
          commerceBuffBadges(p).map((text) => `${p.name} · ${text}`),
        );
        if (!badges.length) return null;
        return (
          <div className="commerce-status-stack" data-testid="commerce-status-badges">
            {badges.map((text) => (
              <span key={text} className="commerce-status-badge">
                {text}
              </span>
            ))}
          </div>
        );
      })()}

      <div className="utility-row" data-testid="utility-row">
        <button
          className="rail-toggle"
          data-testid="player-rail-toggle"
          onClick={() => setRailOpen((v) => !v)}
        >
          {railOpen ? `玩家 ${state.players.length} ▴` : `玩家 ${state.players.length} ▾`}
        </button>
        <button data-testid="mute-toggle" onClick={onMute}>
          {muted ? "🔇" : "🔊"}
        </button>
        <button data-testid="copy-wechat-room" onClick={onCopyWechat}>
          邀请
        </button>
        <button data-testid="open-game-menu" onClick={() => setMenuOpen(true)}>
          菜单
        </button>
        {me ? (
          <div
            className="my-color-badge"
            data-testid="my-color-badge"
            style={{ background: tintOf(me), color: contrastInkOf(tintOf(me)), borderColor: "#3b2414" }}
          >
            <i className="my-color-dot" style={{ background: tintOf(me) }} />
            <span>
              <PixelAvatar id={me.avatar} /> 我的颜色
            </span>
          </div>
        ) : null}
        {state.stockGodId ? (
          <div className="stock-god-chip" data-testid="board-stock-god">
            👑 股神 {state.players.find((p) => p.id === state.stockGodId)?.name ?? ""}
          </div>
        ) : (
          <div className="stock-god-chip is-empty" data-testid="board-stock-god">
            👑 股神待定
          </div>
        )}
        <span className="sr-only" data-testid="jackpot-label">
          奖池 {state.lottery.jackpot.toLocaleString("zh-CN")}
        </span>
      </div>
      <div className="board-dashboard" data-testid="board-dashboard">
      <aside className={`player-rail ${railOpen ? "open" : "collapsed"}`} data-testid="player-rail" data-player-count={state.players.length}>
        {state.players.map((p) => (
          <div
            key={p.id}
            className={`player-chip ${p.id === cur?.id ? "active" : ""} ${p.bankrupt ? "dead" : ""}`}
            data-testid={`player-${p.seat}`}
            style={{ borderColor: tintOf(p) }}
          >
            <button
              type="button"
              className="player-chip-main"
              data-testid={`view-assets-${p.seat}`}
              onClick={() => {
                setInspectId(p.id);
                openDrawer("assets");
              }}
            >
              <b className="player-chip-name">
                <i className="avatar-badge" style={{ background: tintOf(p), borderColor: tintOf(p) }}>
                  <PixelAvatar id={p.avatar} />
                </i>
                <span className="player-name-text" title={p.name}>{p.name}{p.id === youId ? " · 你" : ""}</span>
                {state.stockGodId === p.id ? <i className="stock-god-badge" data-testid={`stock-god-badge-${p.seat}`}>👑 股神</i> : null}
              </b>
              <span className="player-cash">{p.bankrupt ? "破产" : `¥${p.cash.toLocaleString("zh-CN")}`}</span>
              <small>身家 {p.netWorth.toLocaleString("zh-CN")}</small>
              <em>看资产</em>
            </button>
          </div>
        ))}
        <button
          className="rail-menu-btn"
          data-testid="rail-action-history"
          onClick={() => openDrawer("history")}
        >
          操作历史
        </button>
        <button className="rail-menu-btn" data-testid="rail-game-menu" onClick={() => setMenuOpen(true)}>
          🏁 结束 / 返回大厅
        </button>
      </aside>

      <div className="turn-strip" data-testid="turn-strip">
        {state.phase === "ended" ? (
          <b>冠军：{state.players.find((p) => p.id === state.winnerId)?.name ?? "—"}</b>
        ) : (
          <>
            当前回合：<b>{cur?.name}</b>
            {stockTradingOpen ? " · 全球股市交易中" : myTurn ? " · 轮到你啦" : " · 等待中"}
            {state.dice ? ` · 骰子 ${state.dice[0]}${state.dice[1] ? `+${state.dice[1]}` : ""}` : ""}
          </>
        )}
      </div>

      <div className="turn-hint" data-testid="turn-hint">
        {cur ? (
          <i className="avatar-badge tiny" style={{ background: tintOf(cur) }}>
            <PixelAvatar id={cur.avatar} />
          </i>
        ) : null}
        {turnHint}
      </div>
      <div className="tour-controls">
      <div className="camera-controls" data-testid="camera-controls">
        <button data-testid="fit-board" onClick={() => onCamera("fit")}>
          全图
        </button>
        <button data-testid="overview-toggle" className="sr-only" onClick={() => onCamera("fit")}>
          全图
        </button>
        <button data-testid="center-me" onClick={() => onCamera("me")}>
          我
        </button>
        <button data-testid="follow-turn" onClick={() => onCamera("turn")} aria-label="跟随当前行动玩家">
          跟随
        </button>
        <button data-testid="zoom-in" onClick={() => onCamera("in")}>
          +
        </button>
        <button data-testid="zoom-out" onClick={() => onCamera("out")}>
          −
        </button>
      </div>

      <WorldChannel state={state} onOpenHistory={() => openDrawer("history")} />

      <div className="action-dock">
        {myTurn && !landingHold && !diceFx && state.turnPhase === "preRoll" ? (
          <button className="primary big" data-testid="roll-dice" onClick={onRoll}>
            {(me?.jailTurns ?? 0) > 0 ? "摇骰子出狱" : "掷骰子"}
          </button>
        ) : null}
        {myTurn && !landingHold && state.turnPhase === "awaitBuy" && state.pending?.type === "buy" ? (
          <div className="buy-box" data-testid="buy-prompt">
            <span>
              购买 {tileById(state.pending.tileId).name}？{state.pending.price} 元
              {tileById(state.pending.tileId).kind === "rail" ? ` · ${railTollRuleText()}` : ""}
            </span>
            <button className="primary" data-testid="buy-city" onClick={onBuy}>
              买下
            </button>
            <button data-testid="skip-buy" onClick={onSkipBuy}>
              放弃
            </button>
          </div>
        ) : null}
        {myTurn && !landingHold && state.turnPhase === "awaitCommerceSelect" && state.pending?.type === "commerceSelect" ? (
          <div className="buy-box rail-transfer-box" data-testid="commerce-select-prompt">
            <span>网红探店：选择 1 处自己未抵押的房产，过路费 +25%，持续到你的下回合开始前。</span>
            {state.pending.tileIds.map((id) => (
              <button key={id} className="primary" data-testid={`commerce-pick-${id}`} onClick={() => onCommerceSelect(id)}>
                {tileById(id).name}
              </button>
            ))}
          </div>
        ) : null}
        {myTurn && !landingHold && state.turnPhase === "awaitRailTransfer" && state.pending?.type === "railTransfer" ? (
          <div className="buy-box rail-transfer-box" data-testid="rail-transfer-prompt">
            <span>
              高铁换乘：留在 {tileById(state.pending.fromTileId).name}，或前往另一座车站。每回合最多 1 次，直达且不领起点薪水。
            </span>
            <small>{railTransferRuleText()}</small>
            <button className="primary" data-testid="rail-transfer-stay" onClick={() => onRailTransfer(null)}>
              留在当前车站
            </button>
            {state.pending.destinations.map((id) => (
              <button key={id} data-testid={`rail-transfer-${id}`} onClick={() => onRailTransfer(id)}>
                乘坐高铁前往{tileById(id).name}
              </button>
            ))}
          </div>
        ) : null}
        {myTurn && !landingHold && state.turnPhase === "awaitUpgrade" && state.pending?.type === "upgrade" ? (
          <div className="upgrade-home-prompt" data-testid="upgrade-home-prompt">
            <b>
              回到自家 {tileById(state.pending.tileId).name} (Lv{state.pending.fromLevel})！花 ¥
              {state.pending.cost.toLocaleString("zh-CN")} 升级到 Lv{state.pending.toLevel}？
            </b>
            {state.tiles[state.pending.tileId]?.propertyType === "nightmarket" ? (
              <small data-testid="upgrade-nightmarket-rule">{nightmarketRuleText()}</small>
            ) : null}
            <div className="row">
              <button
                className="upgrade-cta"
                data-testid="upgrade-now"
                onClick={() => onUpgrade(me?.position ?? 0)}
              >
                立即升级 (¥{state.pending.cost.toLocaleString("zh-CN")})
              </button>
              <button data-testid="skip-upgrade" onClick={onSkipUpgrade}>
                暂不升级
              </button>
            </div>
          </div>
        ) : null}
        {myTurn && !landingHold && state.turnPhase === "postRoll" && canBuyMarketCard ? (
          <div className="turn-actions">
            <button className="primary big" data-testid="end-turn" onClick={onEndTurn}>
              结束回合
            </button>
          </div>
        ) : null}
        {myTurn && (me?.jailTurns ?? 0) > 0 ? (
          <div className="jail-hint" data-testid="jail-hint">
            监狱（掷出双数即可出狱）· 剩余 {me!.jailTurns} 次
            {state.turnPhase === "preRoll" ? (
              <button data-testid="pay-jail" onClick={onPayJail}>
                交 ¥{JAIL_BAIL} 保释金
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="panel-btns">
          <button data-testid="open-cards" onClick={() => (panel === "cards" ? closeDrawer() : openDrawer("cards"))}>
            机会卡 {me?.cards.length ?? 0}
          </button>
          <button data-testid="open-stock" onClick={() => (panel === "stock" ? closeDrawer() : openDrawer("stock"))}>
            {stockUnlocked ? "股市" : "🔒股市"}
          </button>
          <button data-testid="open-bank" onClick={() => (panel === "bank" ? closeDrawer() : openDrawer("bank"))}>
            银行
          </button>
          <button data-testid="open-lottery" onClick={() => (panel === "lottery" ? closeDrawer() : openDrawer("lottery"))}>
            彩票
          </button>
          <button
            data-testid="open-assets"
            onClick={() => {
              if (panel === "assets") closeDrawer();
              else {
                setInspectId(youId);
                openDrawer("assets");
              }
            }}
          >
            资产
          </button>
          <button data-testid="open-history-dock" onClick={() => (panel === "history" ? closeDrawer() : openDrawer("history"))}>
            操作历史
          </button>
        </div>
      </div>

      </div>
      </div>

      {stockTradingOpen && stockMarket && !hideStockBanner ? (
        <div className="stock-market-banner" data-testid="stock-market-banner">
          <b>📈 全球股市交易中</b>
          <span data-testid="stock-confirm-progress">
            {stockProgress.confirmed}/{stockProgress.total} 位玩家已确认
          </span>
          <span data-testid="stock-market-countdown">剩余 {stockRemainSec}s</span>
          <div className="stock-market-status" data-testid="stock-market-status">
            {state.players.map((p) => (
              <i
                key={p.id}
                className={p.bankrupt ? "dead" : stockMarket.confirmations[p.id] ? "confirmed" : "waiting"}
                data-testid={`stock-confirm-${p.seat}`}
              >
                {p.name}
                {p.bankrupt ? " · 破产" : stockMarket.confirmations[p.id] ? " · 已确认" : " · 等待确认"}
              </i>
            ))}
          </div>
          <div className="row">
            <button data-testid="stock-market-open-panel" onClick={() => openDrawer("stock")}>
              打开股市
            </button>
            {me && !me.bankrupt && !stockConfirmed ? (
              <>
                <button className="primary" data-testid="stock-confirm-done" onClick={onStockConfirm}>
                  完成交易
                </button>
                <button data-testid="stock-confirm-skip" onClick={onStockConfirm}>
                  本轮不交易
                </button>
              </>
            ) : (
              <small>{me?.bankrupt ? "破产玩家无需确认" : "已确认，等待其他玩家"}</small>
            )}
          </div>
        </div>
      ) : null}

      {sportsOpen && sportsBet ? (
        <div className="stock-market-banner sports-bet-banner" data-testid="sports-bet-modal">
          <b>⚽ 体彩竞猜 · {sportsBet.teamA} vs {sportsBet.teamB}</b>
          <span data-testid="sports-bet-pot">
            奖池 ¥{sportsBet.pot.toLocaleString("zh-CN")} · 强制下注 ¥{SPORTS_BET_AMOUNT}
          </span>
          <span data-testid="sports-bet-countdown">
            {sportsBet.step === "result" ? "开奖结果展示中" : `剩余 ${Math.round(sportsRemainSec)}s`}
          </span>
          <div className="stock-market-status" data-testid="sports-bet-status">
            {state.players.map((p) => {
              const pick = sportsBet.picks[p.id];
              const pickLabel = pick === "A" ? sportsBet.teamA : pick === "B" ? sportsBet.teamB : "未选定";
              return (
                <i
                  key={p.id}
                  className={p.bankrupt ? "dead" : pick ? "confirmed" : "waiting"}
                  data-testid={`sports-pick-${p.seat}`}
                >
                  {p.name}
                  {p.bankrupt ? " · 破产" : ` · ${pickLabel}`}
                </i>
              );
            })}
          </div>
          {sportsBet.step === "result" ? (
            <div data-testid="sports-bet-result">
              <b>
                比分 {sportsBet.score} · {sportsBet.winner === "A" ? sportsBet.teamA : sportsBet.teamB} 获胜
              </b>
              <p>
                {sportsBet.refund
                  ? "无人猜中，全员退还本金"
                  : `猜中玩家均分奖池，每人约 ¥${Math.floor(sportsBet.pot / Math.max(1, Object.values(sportsBet.payouts).filter((n) => n > 0).length)).toLocaleString("zh-CN")}`}
              </p>
              <ul className="sports-bet-payouts" data-testid="sports-bet-payouts">
                {state.players
                  .filter((p) => !p.bankrupt)
                  .map((p) => {
                    const payout = sportsBet.payouts[p.id] ?? 0;
                    const stake = sportsBet.stakes[p.id] ?? 0;
                    const pick = sportsBet.picks[p.id];
                    const team = pick === "A" ? sportsBet.teamA : pick === "B" ? sportsBet.teamB : "未选定";
                    const line = sportsBet.refund
                      ? `${p.name} 选 ${team} · 退还 ¥${payout.toLocaleString("zh-CN")}`
                      : payout > 0
                        ? `${p.name} 选 ${team} · 分得 ¥${payout.toLocaleString("zh-CN")}`
                        : `${p.name} 选 ${team} · 未猜中（已扣 ¥${stake.toLocaleString("zh-CN")}）`;
                    return <li key={p.id}>{line}</li>;
                  })}
              </ul>
            </div>
          ) : me && !me.bankrupt && mySportsPick !== "A" && mySportsPick !== "B" ? (
            <div className="row sports-pick-row">
              <button className="primary sports-team-btn" data-testid="sports-pick-a" onClick={() => onSportsPick("A")}>
                选 {sportsBet.teamA}
              </button>
              <button className="primary sports-team-btn" data-testid="sports-pick-b" onClick={() => onSportsPick("B")}>
                选 {sportsBet.teamB}
              </button>
            </div>
          ) : (
            <small>{me?.bankrupt ? "破产玩家无需竞猜" : "已选定，等待其他玩家"}</small>
          )}
        </div>
      ) : null}

      {diceFx && !sportsOpen ? (
        <div className="dice-fx" data-testid="dice-fx">
          <div className="dice-cup" aria-hidden="true">
            <div className="dice-cup-base" />
            <div className="dice-cup-dice">
              {[diceFx.a, diceFx.b].filter(Boolean).map((face, index) => (
                <span key={index} className="cup-die">
                  <span className="cup-die-face" data-face={face}>
                    {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
                  </span>
                </span>
              ))}
            </div>
            <div className="dice-cup-glass" />
          </div>
          <b className="dice-fx-total" aria-label={`骰子点数 ${diceFx.total}`}>{diceFx.total}</b>
        </div>
      ) : null}

      {showLotteryPrompt ? (
        <div className="tile-prompt lottery-prompt" data-testid="lottery-round-prompt">
          <b>🎟️ 本轮要花 ¥{LOTTERY_TICKET_PRICE} 买彩票吗？</b>
          <p>
            {lotteryRule}
            <br />
            当前奖池 ¥{state.lottery.jackpot.toLocaleString("zh-CN")} · 第 {state.lottery.nextDrawRound} 轮开奖
            <br />
            {lotteryQuota}
          </p>
          <div className="lotto-picks">
            {Array.from({ length: LOTTERY_MAX - LOTTERY_MIN + 1 }, (_, i) => LOTTERY_MIN + i).map((n) => (
              <button key={n} className={lotto === n ? "picked" : ""} data-testid={`lottery-pick-${n}`} onClick={() => setLotto(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="row">
            <button
              className="primary"
              data-testid="lottery-prompt-buy"
              disabled={(me?.cash ?? 0) < LOTTERY_TICKET_PRICE || lotteryLeft <= 0}
              onClick={() => onLottery(lotto)}
            >
              买一张 ({lotto} 号 · ¥{LOTTERY_TICKET_PRICE})
            </button>
            <button data-testid="lottery-prompt-skip" onClick={onLotterySkip}>
              {lotteryBought > 0 ? "买好了" : "本轮不买"}
            </button>
          </div>
        </div>
      ) : null}

      {showSpecialPrompt && special && !showLotteryPrompt ? (
        <div className="tile-prompt" data-testid="tile-prompt">
          <b>{special.title}</b>
          <p>{special.text}</p>
          <div className="row">
            <button
              className="primary"
              data-testid="tile-prompt-cta"
              onClick={() => openDrawer(special.panel)}
            >
              {special.cta}
            </button>
            <button data-testid="tile-prompt-dismiss" onClick={() => setPromptDismissed(promptKey)}>
              继续
            </button>
            {myTurn && state.turnPhase === "postRoll" && canBuyMarketCard ? (
              <button
                data-testid="tile-prompt-end"
                onClick={() => {
                  setPromptDismissed(promptKey);
                  onEndTurn();
                }}
              >
                结束回合
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {panel !== "none" ? (
        <button
          type="button"
          className="sheet-backdrop"
          data-testid="sheet-backdrop"
          aria-label="返回棋盘"
          onClick={closeDrawer}
        />
      ) : null}

      {myTurn && !landingHold && state.turnPhase === "awaitBuild" && buildTileId !== null ? (
        <Sheet
          title={`选择 ${tileById(buildTileId).name} 的房产类型`}
          testId="build-picker"
          extraClass="build-sheet"
          onClose={onSkipBuild}
          closeLabel="✕ 返回棋盘"
        >
          <div className="type-grid">
            {PROPERTY_TYPES.map((pt) => {
              const city = tileById(buildTileId).name;
              const sig = signatureOf(city);
              const title = pt.id === "signature" ? sig?.name ?? pt.name : pt.name;
              const icon = pt.id === "signature" ? sig?.icon ?? pt.icon : pt.icon;
              const cost = discountedUpgradeCost(buildCost(1, pt.id, city), Boolean(me?.commerce?.upgradeDiscount));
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
                  {pt.id === "nightmarket" ? <small data-testid="build-nightmarket-rule">{nightmarketRuleText()}</small> : null}
                </button>
              );
            })}
          </div>
          {(() => {
            const city = tileById(buildTileId).name;
            const picked = PROPERTY_TYPES.find((pt) => pt.id === pickedType);
            const sig = signatureOf(city);
            const previewTitle = pickedType === "signature" ? sig?.name ?? picked?.name ?? "城市限定" : picked?.name ?? "";
            const previewDesc =
              pickedType === "signature"
                ? sig?.desc ?? picked?.desc ?? ""
                : pickedType === "nightmarket"
                  ? nightmarketRuleText()
                  : picked?.desc ?? "";
            const previewState = {
              ...state,
              tiles: state.tiles.map((tile) =>
                tile.id === buildTileId ? { ...tile, ownerId: youId, level: 1, propertyType: pickedType, mortgaged: false } : tile,
              ),
            };
            const previewToll = applyCommerceTollAdjustments(
              previewState,
              buildTileId,
              state.players.find((p) => p.id !== youId) ?? null,
              computeCityToll(previewState, buildTileId, state.players.find((p) => p.id !== youId) ?? null, false).toll,
            ).toll;
            return (
              <div className="build-preview" data-testid="build-preview">
                <b>{previewTitle}</b>
                <p>{previewDesc}</p>
                <small data-testid="preview-toll">建成后过路费约 ¥{previewToll.toLocaleString("zh-CN")}</small>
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
              先留空地
            </button>
          </div>
        </Sheet>
      ) : null}

      {panel === "cards" && me ? (
        <Sheet title="机会卡 / 黑市道具店" testId="cards-panel" extraClass="cards-sheet" onClose={closeDrawer}>
          <p className="sheet-hint">掷骰前使用。地雷/征地/强拆请先点棋盘格子。右上角可随时返回棋盘。</p>
          {canBuyMarketCard ? (
            <p className="sheet-hint" data-testid="market-buy-open">
              本回合已踩中黑市，可花 600 元再买 1 张机会卡。
            </p>
          ) : (
            <p className="sheet-hint" data-testid="market-buy-closed">
              黑市买卡只能在本回合踩中黑市道具店时购买，每次落地限购 1 张。
            </p>
          )}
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
                  <b>
                    {CARDS[c].icon} {CARDS[c].name}
                  </b>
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
            <div className="card-tile-targets" data-testid="card-tile-targets">
              {(() => {
                const opponentOnly = card === "forcebuy" || card === "demolish";
                const options = TILES.filter((t) => {
                  if (!isTileIdActive(state, t.id)) return false;
                  if (!opponentOnly) return true;
                  const tileRt = state.tiles[t.id];
                  if (!tileRt?.ownerId || tileRt.ownerId === youId) return false;
                  if (t.kind !== "city" && t.kind !== "rail") return false;
                  if (card === "demolish" && tileRt.level < 1) return false;
                  return true;
                });
                if (opponentOnly && options.length === 0) {
                  return (
                    <p className="sheet-hint" data-testid="card-no-targets">
                      场上暂无可操作的他人地块
                    </p>
                  );
                }
                return (
                  <label>
                    选择格子
                    <select
                      data-testid="card-tile"
                      value={selectedTile ?? ""}
                      onChange={(e) => onSelectTile(Number(e.target.value))}
                    >
                      <option value="">请选择</option>
                      {options.map((t) => {
                        const tileRt = state.tiles[t.id]!;
                        const owner = tileRt.ownerId ? state.players.find((p) => p.id === tileRt.ownerId) : null;
                        const money =
                          card === "forcebuy"
                            ? t.kind === "rail"
                              ? railCurrentValue(tileRt.level)
                              : propertyCurrentValue(t.name, tileAssetPrice(t.kind, t.price), tileRt.level, tileRt.propertyType)
                            : t.kind === "rail"
                              ? railCurrentValue(tileRt.level)
                              : t.price ?? 0;
                        const typeLabel =
                          t.kind === "rail"
                            ? "高铁站"
                            : tileRt.propertyType
                              ? propertyLabel(tileRt.propertyType, t.name, tileRt.level)
                              : "空地";
                        const detail = opponentOnly
                          ? `${t.name} · ${owner?.name ?? "未知"} · Lv.${tileRt.level} ${typeLabel} · ¥${money.toLocaleString("zh-CN")}`
                          : `${t.id} · ${t.name}`;
                        return (
                          <option key={t.id} value={t.id}>
                            {detail}
                          </option>
                        );
                      })}
                    </select>
                    {opponentOnly && selectedTile !== null ? (
                      (() => {
                        const t = tileById(selectedTile);
                        const tileRt = state.tiles[selectedTile];
                        const owner = tileRt?.ownerId ? state.players.find((p) => p.id === tileRt.ownerId) : null;
                        if (!tileRt || !owner) return null;
                        const money =
                          card === "forcebuy"
                            ? t.kind === "rail"
                              ? railCurrentValue(tileRt.level)
                              : propertyCurrentValue(t.name, tileAssetPrice(t.kind, t.price), tileRt.level, tileRt.propertyType)
                            : t.kind === "rail"
                              ? railCurrentValue(tileRt.level)
                              : t.price ?? 0;
                        return (
                          <div className="card-target-detail" data-testid="card-target-detail">
                            <i className="owner-dot" style={{ background: owner.color || playerColorOf(owner.seat) }} />
                            <span>
                              {t.name} · {owner.name} · Lv.{tileRt.level}
                              {t.kind === "city" && tileRt.propertyType ? ` ${propertyLabel(tileRt.propertyType, t.name, tileRt.level)}` : t.kind === "rail" ? " 高铁站" : ""}
                              {" · "}
                              {card === "forcebuy" ? "征地价" : "地价"} ¥{money.toLocaleString("zh-CN")}
                            </span>
                          </div>
                        );
                      })()
                    ) : null}
                  </label>
                );
              })()}
            </div>
          ) : null}
          <div className="row">
            <button
              className="primary"
              data-testid="play-card"
              disabled={
                !card ||
                ((card === "forcebuy" || card === "demolish") &&
                  !TILES.some((t) => {
                    if (!isTileIdActive(state, t.id)) return false;
                    const tileRt = state.tiles[t.id];
                    if (!tileRt?.ownerId || tileRt.ownerId === youId) return false;
                    if (t.kind !== "city" && t.kind !== "rail") return false;
                    if (card === "demolish" && tileRt.level < 1) return false;
                    return selectedTile === t.id;
                  }))
              }
              onClick={playCard}
            >
              使用卡牌
            </button>
            <button data-testid="buy-card" disabled={!canBuyMarketCard} onClick={onBuyCard}>
              {canBuyMarketCard ? "黑市买卡 600" : "黑市买卡（需踩中黑市）"}
            </button>
          </div>
        </Sheet>
      ) : null}

      {panel === "event" && state.event ? (
        <Sheet title={`⚡ ${state.event.name}`} testId="event-detail-panel" onClose={closeDrawer}>
          <p>{state.event.text}</p>
          <p className="sheet-hint">{state.event.badge}</p>
          <ul className="event-effect-list" data-testid="event-effect-list">
            {(state.event.effects ?? []).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Sheet>
      ) : null}

      {panel === "stock" ? (
        <Sheet
          title={
            canTradeNow
              ? "📈 全球股市交易 · 可 3 倍杠杆"
              : stockUnlocked
                ? "📈 股市行情 · 只读"
                : "📈 股市行情 · 未开市"
          }
          testId="stock-panel"
          extraClass="stock-sheet"
          wide
          onClose={closeDrawer}
          footer={
            stockTradingOpen && me && !me.bankrupt ? (
              <div className="row stock-confirm-row">
                {stockConfirmed ? (
                  <p className="sheet-hint" data-testid="stock-already-confirmed">
                    已确认，等待其他玩家（{stockProgress.confirmed}/{stockProgress.total}）
                  </p>
                ) : (
                  <>
                    <button className="primary" data-testid="stock-panel-confirm-done" onClick={onStockConfirm}>
                      完成交易
                    </button>
                    <button data-testid="stock-panel-confirm-skip" onClick={onStockConfirm}>
                      本轮不交易
                    </button>
                  </>
                )}
              </div>
            ) : null
          }
        >
          <div className="stock-god-bar" data-testid="stock-god-bar">
            {state.stockGodId ? (
              <>
                👑 当前股神：{state.players.find((p) => p.id === state.stockGodId)?.name ?? "—"}（股市净赚 +¥
                {Math.round(state.stockGodPnl ?? 0).toLocaleString("zh-CN")}）
              </>
            ) : (
              <>👑 股神席位虚位以待</>
            )}
          </div>
          <MarketIndexChart history={state.marketHistory ?? [1000]} />
          {!stockUnlocked ? (
            <p className="lottery-closed" data-testid="stock-trade-locked">
              {stockMarketLockedHint(state.round)}
            </p>
          ) : stockTradingOpen ? (
            <p className="sheet-hint" data-testid="stock-trade-open">
              全球股市已开盘：所有未破产玩家都可买卖或使用 3 倍杠杆。完成后请确认。
              {stockConfirmed ? " 你已确认本轮交易。" : ""}
            </p>
          ) : (
            <p className="lottery-closed" data-testid="stock-trade-closed">
              全球股市未开盘，当前仅可查看价格、持仓与盈亏。任意玩家踩中「📈股市」格后才会开放买卖。
            </p>
          )}
          {stockTradingOpen ? (
            <div className="stock-market-panel-progress" data-testid="stock-panel-progress">
              {stockProgress.confirmed}/{stockProgress.total} 位玩家已确认 · 剩余 {stockRemainSec}s
            </div>
          ) : null}
          {canTradeNow || stockTradingOpen ? (
            <label>
              手数
              <input
                data-testid="stock-shares"
                type="number"
                min={1}
                value={shares}
                disabled={!canTradeNow}
                onChange={(e) => setShares(Number(e.target.value))}
              />
            </label>
          ) : null}
          {state.stocks.map((s) => {
            const h = me?.stocks[s.symbol];
            const pct = stockChangePct(s.price, s.prev);
            const up = pct >= 0;
            const spotShares = h?.shares ?? 0;
            const levShares = h?.levShares ?? 0;
            const spotCost = (h?.spotAvgCost ?? 0) * spotShares;
            const spotPnl = spotShares ? spotShares * s.price - spotCost : 0;
            const levMargin = (h?.marginAvgCost ?? 0) * levShares;
            const levEquity = levShares ? Math.max(0, levShares * s.price - (h?.levDebt ?? 0)) : 0;
            const levPnl = levShares ? levEquity - levMargin : 0;
            return (
              <div key={s.symbol} className="stock-row" data-testid={`stock-${s.symbol}`}>
                <div>
                  <b>{s.name}</b>
                  <span className={up ? "up" : "down"}>
                    {s.price} {up ? "▲" : "▼"}
                    {pct > 0 ? "+" : ""}
                    {pct}%
                    {s.halted ? " 熔断" : ""}
                  </span>
                  <StockSparkline history={s.history} up={s.price >= (s.history[0] ?? s.price)} />
                  {spotShares > 0 ? (
                    <small className={spotPnl >= 0 ? "up" : "down"} data-testid={`spot-pnl-${s.symbol}`}>
                      现货 {spotShares} 股 · 成本 ¥{(h?.spotAvgCost ?? 0).toFixed(1)} · {spotPnl >= 0 ? "浮盈" : "浮亏"}{" "}
                      {formatYuanPnl(spotPnl)} ({spotPnl >= 0 ? "+" : ""}
                      {pnlPct(spotPnl, spotCost).toFixed(1)}%)
                    </small>
                  ) : (
                    <small>现货 0 股</small>
                  )}
                  {levShares > 0 ? (
                    <small className={levPnl >= 0 ? "up" : "down"} data-testid={`lev-pnl-${s.symbol}`}>
                      杠杆 {levShares} 股 · 成本 ¥{(h?.marginAvgCost ?? 0).toFixed(1)} · {levPnl >= 0 ? "浮盈" : "浮亏"}{" "}
                      {formatYuanPnl(levPnl)} ({levPnl >= 0 ? "+" : ""}
                      {pnlPct(levPnl, levMargin).toFixed(1)}%)
                    </small>
                  ) : (
                    <small>杠杆 0 股</small>
                  )}
                </div>
                <div className="row">
                  <button
                    data-testid={`buy-${s.symbol}`}
                    disabled={!canTradeNow}
                    onClick={() => onStock(s.symbol, shares, "buy", false)}
                  >
                    买入
                  </button>
                  <button
                    data-testid={`lev-${s.symbol}`}
                    disabled={!canTradeNow}
                    onClick={() => onStock(s.symbol, shares, "buy", true)}
                  >
                    3x买
                  </button>
                  <button
                    data-testid={`sell-${s.symbol}`}
                    disabled={!canTradeNow}
                    onClick={() => onStock(s.symbol, shares, "sell", false)}
                  >
                    卖出
                  </button>
                  <button
                    data-testid={`cover-${s.symbol}`}
                    disabled={!canTradeNow}
                    onClick={() => onStock(s.symbol, shares, "sell", true)}
                  >
                    平杠杆
                  </button>
                </div>
              </div>
            );
          })}
        </Sheet>
      ) : null}

      {panel === "bank" && me ? (
        <Sheet title="银行抵押 & 高利贷" testId="bank-panel" onClose={closeDrawer}>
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
        </Sheet>
      ) : null}

      {panel === "lottery" ? (
        <Sheet title="超级滚动彩票" testId="lottery-panel" onClose={closeDrawer}>
          <p data-testid="lottery-rule">{lotteryRule}</p>
          {!salesOpen ? (
            <p className="lottery-closed" data-testid="lottery-closed">
              逢第 3/6/9… 轮开放购买，3 轮后开奖 · 40%中奖率
            </p>
          ) : (
            <p>本轮是彩票轮：先开上期奖，再询问买不买。每人每轮最多 {LOTTERY_MAX_TICKETS_PER_ROUND} 张。</p>
          )}
          <p>
            奖池 {state.lottery.jackpot} · 第 {state.lottery.nextDrawRound} 轮开奖 · {lotteryQuota}
            {state.lottery.lastWinningNumbers?.length
              ? ` · 上期 ${state.lottery.lastWinningNumbers.join("、")}`
              : ""}
          </p>
          <div className="lotto-picks">
            {Array.from({ length: LOTTERY_MAX - LOTTERY_MIN + 1 }, (_, i) => LOTTERY_MIN + i).map((n) => (
              <button
                key={n}
                className={lotto === n ? "picked" : ""}
                disabled={!salesOpen}
                onClick={() => setLotto(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <input
            data-testid="lottery-number"
            type="number"
            min={LOTTERY_MIN}
            max={LOTTERY_MAX}
            value={lotto}
            disabled={!salesOpen}
            onChange={(e) => setLotto(Number(e.target.value))}
          />
          <button
            className="primary"
            data-testid="buy-lottery"
            disabled={!salesOpen || lotteryLeft <= 0 || (me?.cash ?? 0) < LOTTERY_TICKET_PRICE}
            onClick={() => onLottery(lotto)}
          >
            {!salesOpen ? "非彩票轮暂停售票" : lotteryLeft <= 0 ? "本轮已购满 5 张" : `买一张 · ¥${LOTTERY_TICKET_PRICE}`}
          </button>
          <section className="lottery-history" data-testid="lottery-history">
            <h4>开奖历史</h4>
            {(state.lotteryHistory ?? []).length === 0 ? (
              <p className="empty-cards">还没有开奖记录，第 3/6/9… 轮开奖后会出现在这里。</p>
            ) : (
              [...(state.lotteryHistory ?? [])].reverse().map((draw) => (
                <article key={`${draw.round}-${draw.winningNumbers.join("-")}`} className="lottery-history-row">
                  <b>
                    第 {draw.round} 轮 · {draw.winningNumbers.join("、")}
                  </b>
                  <span>奖池 ¥{draw.jackpot.toLocaleString("zh-CN")}</span>
                  {draw.winners.length ? (
                    <small>
                      {draw.winners
                        .map((w) => `${w.name} +¥${w.amount.toLocaleString("zh-CN")}`)
                        .join(" · ")}
                    </small>
                  ) : (
                    <small>无人中奖，奖池滚存至 ¥{draw.jackpot.toLocaleString("zh-CN")}</small>
                  )}
                </article>
              ))
            )}
          </section>
        </Sheet>
      ) : null}

      {panel === "assets" && inspectPlayer ? (
        <Sheet
          title={viewingSelf ? "我的资产" : `${inspectPlayer.name} 的资产`}
          testId="assets-panel"
          onClose={closeDrawer}
        >
          <div className="asset-switcher" data-testid="asset-player-switch">
            {state.players.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`asset-pill ${inspectPlayer.id === p.id ? "picked" : ""}`}
                data-testid={`inspect-player-${p.seat}`}
                onClick={() => setInspectId(p.id)}
              >
                <i className="avatar-badge tiny" style={{ background: tintOf(p), borderColor: tintOf(p) }}>
                  <PixelAvatar id={p.avatar} />
                </i>
                {p.id === youId ? "我" : p.name}
                {state.stockGodId === p.id ? <i className="stock-god-badge">👑 股神</i> : null}
              </button>
            ))}
          </div>
          <div className="asset-summary" data-testid="inspect-asset-summary">
            <span>
              现金 <b>¥{inspectPlayer.cash.toLocaleString("zh-CN")}</b>
            </span>
            <span>
              总身家 <b>¥{inspectPlayer.netWorth.toLocaleString("zh-CN")}</b>
            </span>
            <span>
              银行贷款 <b>¥{inspectPlayer.loan.toLocaleString("zh-CN")}</b>
            </span>
            <span>
              机会卡 <b>{inspectPlayer.cards.length}</b> 张
            </span>
          </div>
          <b>名下房产</b>
          {inspectCities.length === 0 ? <p className="empty-cards">暂无房产</p> : null}
          {inspectCities.map((t) => {
            const rt = state.tiles[t.id]!;
            const sig = signatureOf(t.name);
            const visitor = me && me.id !== inspectPlayer.id ? me : null;
            const toll =
              t.kind === "city"
                ? applyCommerceTollAdjustments(state, t.id, visitor, computeCityToll(state, t.id, visitor, false).toll).toll
                : t.kind === "rail"
                  ? currentRailToll(state, t.id)
                  : 0;
            return (
              <div key={t.id} className="asset-block" data-testid={`inspect-prop-${t.id}`}>
                <span>
                  {t.name} · {t.kind === "rail" ? "高铁枢纽" : propertyLabel(rt.propertyType, t.name, rt.level)} Lv{rt.level}
                  {` · 过路费 ¥${toll.toLocaleString("zh-CN")}`}
                  {rt.mortgaged ? " · 已抵押" : ""}
                </span>
                {viewingSelf && t.kind === "city" && me?.position === t.id && rt.level <= 0 ? (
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
                {viewingSelf && t.kind === "city" && me?.position === t.id && rt.level > 0 && rt.level < 4 ? (
                  <button data-testid={`upgrade-${t.id}`} disabled={gate.disabled} onClick={() => onUpgrade(t.id)}>
                    {gate.label ?? `升级 ${rt.propertyType ? discountedUpgradeCost(buildCost(rt.level + 1, rt.propertyType, t.name), Boolean(me?.commerce?.upgradeDiscount)) : ""}`}
                  </button>
                ) : viewingSelf && t.kind === "city" && rt.level < 4 ? (
                  <small>首次买地可直接盖 1 级；之后要回到这块地才能升级</small>
                ) : null}
              </div>
            );
          })}
          <b>持仓股票</b>
          <div className="asset-block" data-testid="inspect-stocks">
            {state.stocks.map((s) => {
              const h = inspectPlayer.stocks[s.symbol];
              const sharesHeld = (h?.shares ?? 0) + (h?.levShares ?? 0);
              const value = (h?.shares ?? 0) * s.price + Math.max(0, (h?.levShares ?? 0) * s.price - (h?.levDebt ?? 0));
              return (
                <span key={s.symbol}>
                  {s.name} {sharesHeld} 股 · 市值 ¥{Math.round(value).toLocaleString("zh-CN")}
                </span>
              );
            })}
            <small>持股合计 ¥{stockHoldValue(state, inspectPlayer.id).toLocaleString("zh-CN")}</small>
          </div>
        </Sheet>
      ) : null}

      {panel === "history" ? (
        <Sheet title="操作历史" testId="history-panel" onClose={closeDrawer}>
          <ActionHistoryPanel state={state} filterId={historyFilter} onFilter={setHistoryFilter} />
        </Sheet>
      ) : null}

      <div className="log-box" data-testid="game-log">
        {state.log.slice(-6).map((l) => (
          <div key={l.id}>{l.text}</div>
        ))}
      </div>

      {toast && !modalOpen ? (
        <div className="toast" data-testid="toast" data-notice-duration="5000" data-notice-dismiss="auto">
          {toast}
        </div>
      ) : null}

      {state.phase === "ended" ? (
        <div className="settle-modal" data-testid="settle-modal">
          <div className="settle-hero"><span aria-hidden="true">🏆</span><b>百城富豪榜</b></div>
          <p>
            冠军：{state.players.find((p) => p.id === state.winnerId)?.name ?? "—"} · 第 {Math.min(state.round, MAX_ROUNDS)}/
            {MAX_ROUNDS} 轮
          </p>
          <ol>
            {[...state.players]
              .sort((a, b) => {
                if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
                return b.netWorth - a.netWorth;
              })
              .map((p, i) => {
                const props = TILES.filter((t) => state.tiles[t.id]?.ownerId === p.id).length;
                return (
                  <li key={p.id}>
                    <i className="avatar-badge" style={{ background: tintOf(p) }}>
                      <PixelAvatar id={p.avatar} />
                    </i>
                    #{i + 1} {p.name} · 身家 ¥{p.netWorth.toLocaleString("zh-CN")} · 现金 ¥
                    {p.cash.toLocaleString("zh-CN")} · 房产 {props}
                    {p.bankrupt ? " · 破产" : ""}
                  </li>
                );
              })}
          </ol>
          <div className="row">
            <button className="primary" data-testid="play-again" onClick={onLeaveRoom}>
              再来一局
            </button>
            <button data-testid="settle-lobby" onClick={onLeaveRoom}>
              返回大厅
            </button>
          </div>
        </div>
      ) : null}

      {menuOpen ? (
        <div className="panel sheet confirm-sheet" data-testid="game-menu-sheet">
          <div className="sheet-head">
            <h3>对局菜单</h3>
            <button className="sheet-close" data-testid="close-game-menu" onClick={() => setMenuOpen(false)}>
              ✕ 返回棋盘
            </button>
          </div>
          <div className="sheet-body">
            <p>可以提前按当前身家结算，或退出回到大厅。</p>
            {canSettle ? (
              <button
                className="primary"
                data-testid="confirm-end-game"
                onClick={() => {
                  setMenuOpen(false);
                  onEndGame();
                }}
              >
                结束本局并结算
              </button>
            ) : (
              <small>提前结算仅房主或单人局可用。</small>
            )}
            <button data-testid="confirm-leave-room" onClick={onLeaveRoom}>
              退出回到大厅
            </button>
            <button data-testid="cancel-game-menu" onClick={() => setMenuOpen(false)}>
              取消
            </button>
          </div>
        </div>
      ) : null}

      {selectedTile !== null && isTileIdActive(state, selectedTile) ? (
        <div className="tile-inspect tile-card" data-testid="tile-inspect">
          {(() => {
            const info = explainTile(selectedTile);
            const rt = state.tiles[selectedTile]!;
            const owner = rt.ownerId ? state.players.find((p) => p.id === rt.ownerId) : null;
            const ownerColor = owner ? tintOf(owner) : undefined;
            const visitor = me && me.id !== rt.ownerId ? me : null;
            const toll =
              info.def.kind === "city" && rt.ownerId
                ? applyCommerceTollAdjustments(state, selectedTile, visitor, computeCityToll(state, selectedTile, visitor, false).toll).toll
                : info.def.kind === "rail" && rt.ownerId
                  ? currentRailToll(state, selectedTile)
                  : 0;
            const canUpgradeHere =
              myTurn &&
              !state.upgradedThisTurn &&
              (info.def.kind === "city" || info.def.kind === "rail") &&
              rt.ownerId === youId &&
              me?.position === selectedTile &&
              !rt.mortgaged &&
              rt.level < MAX_BUILDING_LEVEL &&
              (state.turnPhase === "postRoll" || state.turnPhase === "awaitUpgrade" || state.turnPhase === "awaitBuild");
            const nextCost =
              info.def.kind === "rail"
                ? railUpgradeCost(rt.level)
                : rt.level <= 0
                  ? null
                  : rt.propertyType
                    ? discountedUpgradeCost(buildCost(rt.level + 1, rt.propertyType, info.def.name), Boolean(me?.commerce?.upgradeDiscount))
                    : null;
            return (
              <>
                <div className="tile-card-head">
                  <b>
                    {info.icon} {info.def.name}
                  </b>
                  <button data-testid="tile-inspect-dismiss" onClick={() => onSelectTile(null)}>
                    关闭
                  </button>
                </div>
                <small>
                  {info.category}
                  {info.def.price ? ` · 地价 ¥${info.def.price.toLocaleString("zh-CN")}` : ""}
                </small>
                {owner ? (
                  <div className="tile-card-owner" style={{ borderColor: ownerColor }}>
                    <i className="avatar-badge" style={{ background: ownerColor }}>
                      <PixelAvatar id={owner.avatar} />
                    </i>
                    <span>
                      主人 {owner.name}
                      {rt.level > 0
                        ? ` · ${buildingTypeIcon(rt.propertyType)}${propertyLabel(rt.propertyType, info.def.name, rt.level)} ${starLabel(rt.level)} Lv${rt.level}`
                        : " · 空地地契"}
                      {toll ? ` · 当前过路费：¥${toll.toLocaleString("zh-CN")}` : ""}
                    </span>
                  </div>
                ) : info.def.kind === "city" || info.def.kind === "rail" ? (
                  <small>尚未有人买下</small>
                ) : null}
                {canUpgradeHere && (rt.level > 0 || info.def.kind === "rail") && nextCost ? (
                  <button
                    className="primary"
                    data-testid="tile-upgrade"
                    disabled={gate.disabled || (me?.cash ?? 0) < nextCost}
                    onClick={() => onUpgrade(selectedTile)}
                  >
                    升级 (¥{nextCost.toLocaleString("zh-CN")})
                  </button>
                ) : null}
                {canUpgradeHere && rt.level <= 0 ? (
                  <div className="type-grid compact">
                    {PROPERTY_TYPES.map((pt) => (
                      <button
                        key={pt.id}
                        data-testid={`tile-build-${pt.id}`}
                        disabled={gate.disabled}
                        onClick={() => onUpgrade(selectedTile, pt.id)}
                      >
                        {pt.id === "signature"
                          ? `${signatureOf(info.def.name)?.icon ?? "⭐"} ${signatureOf(info.def.name)?.name}`
                          : `${pt.icon} ${pt.name}`}
                      </button>
                    ))}
                  </div>
                ) : null}
                <details className="tile-rules" key={selectedTile}>
                  <summary>查看地块规则</summary>
                <p>{info.rule}</p>
                {info.def.kind === "city" ? (
                  <p data-testid="tile-nightmarket-rule">🎡 夜市游乐场：{nightmarketRuleText()}</p>
                ) : null}
                {rt.propertyType === "nightmarket" ? (
                  <p data-testid="tile-nightmarket-built">当前建筑夜市游乐场 · {nightmarketRuleText()}</p>
                ) : null}
                {info.def.kind === "city" && signatureOf(info.def.name) ? (
                  <p data-testid="tile-signature-desc">
                    {signatureOf(info.def.name)!.icon}
                    {signatureOf(info.def.name)!.name}：{signatureOf(info.def.name)!.desc}
                  </p>
                ) : null}
                </details>
              </>
            );
          })()}
        </div>
      ) : null}
    </div>
  );
}
