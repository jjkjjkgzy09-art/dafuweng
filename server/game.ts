import {
  AI_DELAY_MS,
  BOARD_SIZE,
  BUILDING_COSTS,
  CARD_TAX_RATE,
  HOSPITAL_TILE,
  HOSPITAL_TURNS,
  JAIL_BAIL,
  JAIL_TILE,
  JAIL_TURNS,
  PARKING_FEE,
  LOAN_INTEREST,
  loanInterestPercent,
  LOAN_MAX,
  LOTTERY_BASE_JACKPOT,
  LOTTERY_DRAW_EVERY,
  LOTTERY_MAX,
  LOTTERY_MAX_TICKETS_PER_ROUND,
  LOTTERY_MIN,
  LOTTERY_TICKET_PRICE,
  LOTTERY_WIN_COUNT,
  MIN_PLAYERS,
  MAX_PLAYERS,
  SPORTS_BET_AMOUNT,
  SPORTS_BET_RESULT_MS,
  SPORTS_BET_TIMEOUT_MS,
  isStockMarketUnlocked,
  lotterySalesOpen,
  MARKET_CARD_PRICE,
  MAX_BUILDING_LEVEL,
  MAX_ROUNDS,
  MORTGAGE_RATIO,
  passStartSalary,
  avatarColorOf,
  avatarEmojiOf,
  playerColorOf,
  RICH_TAX_RATE,
  STARTING_CARDS,
  STARTING_CASH,
  STOCK_LEVERAGE,
  STOCK_MARKET_LOCKED_TRADE_MSG,
  STOCK_MARKET_TIMEOUT_MS,
  MAP_EXPANSION_ANNOUNCEMENT,
  STOCK_MARKET_UNLOCK_ANNOUNCEMENT,
  STOCK_MARKET_UNLOCK_ROUND,
  stockMarketLockedNotice,
  TAX_TILE_MIN,
  TAX_TILE_RATE,
  TURN_TIMEOUT_MS,
  UNMORTGAGE_INTEREST,
} from "../shared/constants";
import {
  RAIL_IDS,
  SPORTS_TILE_IDS,
  TILES,
  activeForwardDistance,
  activeTileIdsOf,
  isTileIdActive,
  nextActiveTileId,
  regionTiles,
  activeTileIdsForRound,
  syncMapPhase,
  tileById,
} from "../shared/board";
import { CARDS, cardDescOf, cardIconOf, randomCard } from "../shared/cards";
import {
  COMMERCE_BADREVIEW_MULT,
  COMMERCE_EVENT_BY_ID,
  COMMERCE_INFLUENCER_MULT,
  COMMERCE_LEAK_FEE,
  COMMERCE_PR_FEE,
  COMMERCE_SUBSIDY,
  activeNightmarketsOf,
  activePropertiesOf,
  applyCommerceTollAdjustments,
  cashPercentDelta,
  clearTurnScopedCommerceBuffs,
  commercePoolOfDie,
  discountedUpgradeCost,
  eligibleCommerceEvents,
  emptyCommerceBuffs,
  forcedSellShares,
  listTradableHoldings,
  type CommerceEventDef,
  type CommerceEventId,
} from "../shared/commerce";
import { GLOBAL_EVENT_CARDS } from "../shared/events";
import {
  STOCK_HISTORY_LIMIT,
  emptyHoldings,
  formatStockHypeLine,
  holdingUnrealizedPnl,
  initialMarketHistory,
  initialStocks,
  isStockFloatHype,
  isStockMarketTrading,
  isStockSellHype,
  marketIndexOf,
  pickStockGod,
  playerStockNetPnl,
  stockMarketConfirmProgress,
  stockMarketEligiblePlayers,
  weightedAvg,
} from "../shared/stocks";
import { PROPERTY_TYPES, buildCost, propertyCurrentValue, propertyLabel, signatureOf } from "../shared/properties";
import { computeCityToll } from "../shared/tolls";
import { otherRailIds, railActiveCount, railCurrentValue, railTollForOwner, railUpgradeCost, tileAssetPrice } from "../shared/rails";
import { pickSportsRivalry, sportsEligiblePlayers, sportsMatchScore } from "../shared/sports";
import type {
  ActionEvent,
  ActionKind,
  AvatarId,
  BannerState,
  CardId,
  CashDelta,
  CashFlowEvent,
  GameState,
  LogEntry,
  LotteryDrawRecord,
  LotteryWinnerShare,
  PlayerState,
  PropertyKind,
  SpecialFxKind,
  SportsBetState,
  SportsPick,
  StockMarketState,
  StockSymbol,
  TileRuntime,
  TurnPhase,
} from "../shared/types";

export function stockMarketTimeoutMs(): number {
  const raw = Number(process.env.STOCK_MARKET_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  return STOCK_MARKET_TIMEOUT_MS;
}

function blankTile(id: number): TileRuntime {
  return {
    id,
    ownerId: null,
    level: 0,
    mortgaged: false,
    trap: null,
    trapOwnerId: null,
    propertyType: null,
  };
}

let seq = 1;
const uid = (p: string) => `${p}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

function clone<T>(v: T): T {
  return structuredClone(v);
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function money(n: number): string {
  return `${Math.round(n).toLocaleString("zh-CN")} 元`;
}

export function createLobbyState(roomCode: string, hostId: string): GameState {
  return {
    roomCode,
    phase: "lobby",
    hostId,
    round: 1,
    startingPlayerCount: 0,
    turnIndex: 0,
    turnPhase: "preRoll",
    dice: null,
    lastMove: null,
    activeTileIds: activeTileIdsForRound(1),
    mapPhase: 1,
    tiles: TILES.map((t) => blankTile(t.id)),
    players: [],
    stocks: initialStocks(),
    marketHistory: initialMarketHistory(),
    lottery: {
      jackpot: LOTTERY_BASE_JACKPOT,
      tickets: [],
      nextDrawRound: LOTTERY_DRAW_EVERY,
      lastWinnerId: null,
      lastWinnerIds: [],
      lastNumber: null,
      lastWinningNumbers: [],
      lastPrize: 0,
    },
    event: null,
    landmarkTollMult: 1,
    log: [],
    banner: null,
    pending: null,
    lastAction: null,
    actionFeed: [],
    cashFlows: [],
    lotteryHistory: [],
    winnerId: null,
    remoteDice: null,
    consumeRemote: false,
    upgradedThisTurn: false,
    blackMarketLandedThisTurn: false,
    blackMarketBuyLeft: 0,
    railTransferUsedThisTurn: false,
    railLandedByMove: false,
    focusTileId: null,
    focusTileAt: 0,
    stockGodId: null,
    stockGodPnl: 0,
    stockTickSeq: 0,
    stockHypeAt: {},
    stockMarket: null,
    sportsBet: null,
  };
}

export function makePlayer(
  id: string,
  name: string,
  avatar: AvatarId,
  seat: number,
  isHost: boolean,
  isBot: boolean,
): PlayerState {
  return {
    id,
    name,
    avatar,
    cash: STARTING_CASH,
    position: 0,
    cards: [],
    hospitalTurns: 0,
    jailTurns: 0,
    bankrupt: false,
    isBot,
    connected: !isBot,
    isHost,
    stocks: emptyHoldings(),
    loan: 0,
    scapegoat: false,
    scapegoatTargetId: null,
    commerce: emptyCommerceBuffs(),
    stayOnTile: false,
    hotelTurns: 0,
    doublesCount: 0,
    netWorth: STARTING_CASH,
    seat,
    color: avatarColorOf(avatar) || playerColorOf(seat),
    lotteryPromptedRound: 0,
    stockRealizedPnl: 0,
    stockNetPnl: 0,
  };
}

const deltaBags = new WeakMap<GameState, CashDelta[]>();

interface CashMeta {
  reason?: string;
  detail?: string | null;
  tileId?: number;
  counterpartyId?: string | null;
  counterpartyName?: string | null;
}

function resetDeltas(state: GameState) {
  deltaBags.set(state, []);
}

function recordCashFlow(state: GameState, delta: CashDelta) {
  if (!delta.amount) return;
  const event: CashFlowEvent = {
    id: uid("cf"),
    playerId: delta.playerId,
    delta: Math.round(delta.amount),
    amount: Math.round(delta.amount),
    reason: delta.reason || "资金变动",
    detail: delta.detail ?? null,
    counterpartyId: delta.counterpartyId ?? null,
    counterpartyName: delta.counterpartyName ?? null,
    tileId: delta.tileId,
    at: Date.now(),
  };
  state.cashFlows = [...(state.cashFlows ?? []).slice(-159), event];
}

function pushDelta(
  state: GameState,
  playerId: string,
  amount: number,
  tileIdOrMeta?: number | CashMeta,
  maybeMeta?: CashMeta,
  recordFlow = true,
) {
  if (!amount) return;
  const meta: CashMeta = typeof tileIdOrMeta === "number" ? { ...(maybeMeta ?? {}), tileId: tileIdOrMeta } : (tileIdOrMeta ?? {});
  const delta: CashDelta = {
    playerId,
    amount: Math.round(amount),
    tileId: meta.tileId,
    reason: meta.reason,
    detail: meta.detail ?? null,
    counterpartyId: meta.counterpartyId ?? null,
    counterpartyName: meta.counterpartyName ?? null,
  };
  const bag = deltaBags.get(state) ?? [];
  bag.push(delta);
  deltaBags.set(state, bag);
  if (recordFlow) recordCashFlow(state, delta);
}

function takeDeltas(state: GameState): CashDelta[] {
  const bag = deltaBags.get(state) ?? [];
  deltaBags.set(state, []);
  return bag;
}

function cashLabelForCharge(reason: string, creditor: PlayerState | null, paying: boolean): string {
  if (creditor) return paying ? "过路费" : "收租";
  if (reason.includes("地雷")) return "地雷";
  if (reason.includes("税") || reason.includes("查账") || reason.includes("查税")) return "税费";
  if (reason.includes("停车")) return "停车费";
  if (reason.includes("奇遇")) return "命运奇遇";
  if (reason.includes("漏水")) return "商业风云";
  if (reason.includes("公关")) return "商业风云";
  if (reason.includes("核算")) return "商业风云";
  if (reason.includes("高利贷")) return "银行还款";
  return "支出";
}

function noteAction(
  state: GameState,
  partial: Omit<
    ActionEvent,
    | "id"
    | "at"
    | "deltas"
    | "cardIcon"
    | "cardDesc"
    | "fx"
    | "fxTitle"
    | "fxText"
    | "eventId"
    | "eventName"
    | "winningNumbers"
    | "jackpot"
    | "lotteryWinners"
    | "lotteryRound"
    | "cardMode"
    | "effects"
  > & {
    effects?: string[] | null;
    deltas?: CashDelta[];
    cardIcon?: string | null;
    cardDesc?: string | null;
    fx?: SpecialFxKind | null;
    fxTitle?: string | null;
    fxText?: string | null;
    eventId?: string | null;
    eventName?: string | null;
    winningNumbers?: number[] | null;
    jackpot?: number | null;
    lotteryWinners?: LotteryWinnerShare[] | null;
    lotteryRound?: number | null;
    cardMode?: "draw" | "use" | null;
  },
) {
  const cardId = partial.cardId ?? null;
  const event: ActionEvent = {
    ...partial,
    cardId,
    cardName: partial.cardName ?? (cardId ? CARDS[cardId].name : null),
    cardIcon: partial.cardIcon ?? cardIconOf(cardId),
    cardDesc: partial.cardDesc ?? cardDescOf(cardId),
    fx: partial.fx ?? null,
    fxTitle: partial.fxTitle ?? null,
    fxText: partial.fxText ?? null,
    eventId: partial.eventId ?? null,
    eventName: partial.eventName ?? null,
    winningNumbers: partial.winningNumbers ?? null,
    jackpot: partial.jackpot ?? null,
    lotteryWinners: partial.lotteryWinners ?? null,
    lotteryRound: partial.lotteryRound ?? null,
    cardMode: partial.cardMode ?? null,
    effects: partial.effects ?? null,
    id: uid("act"),
    at: Date.now(),
    deltas: partial.deltas ?? takeDeltas(state),
  };
  state.lastAction = event;
  state.actionFeed = [...state.actionFeed.slice(-119), event];
}

function noteCardDraw(state: GameState, p: PlayerState, cardId: CardId, source: string) {
  const def = CARDS[cardId];
  noteAction(state, {
    kind: "card",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: p.position,
    tileName: tileById(p.position).name,
    cardId,
    cardName: def.name,
    cardIcon: def.icon,
    cardDesc: def.desc,
    amount: 0,
    title: `${p.name} 抽中机会卡`,
    text: `${actorLabel(p)} ${source}「${def.icon}${def.name}」：${def.desc}`,
    fx: "cardDraw",
    fxTitle: `${p.name} 抽中了机会卡`,
    fxText: def.desc,
    cardMode: "draw",
    deltas: [],
  });
}

function cardUseFx(p: PlayerState, cardName: string, text: string) {
  return {
    fx: "cardUse" as const,
    fxTitle: `⚔️ ${p.name} 发动【${cardName}】`,
    fxText: text,
    cardMode: "use" as const,
  };
}

function cardUseResultLine(target: string, result: string): string {
  return `目标：${target} · ${result}`;
}

function noteBlackMarket(state: GameState, p: PlayerState) {
  noteAction(state, {
    kind: "land",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: p.position,
    tileName: tileById(p.position).name,
    cardId: null,
    cardName: null,
    amount: 0,
    title: "地下黑市",
    text: `${actorLabel(p)} 踏入黑市道具店，暗影交易开启。`,
    fx: "blackmarket",
    fxTitle: "🕶️ 地下黑市 · 暗影交易开启",
    fxText: `${p.name} 踏入黑市，本回合可再花 600 元买 1 张卡。`,
    deltas: [],
  });
}

function noteJail(state: GameState, p: PlayerState, reason: string) {
  noteAction(state, {
    kind: "event",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: JAIL_TILE,
    tileName: "监狱",
    cardId: null,
    cardName: null,
    amount: 0,
    title: "锒铛入狱",
    text: `${actorLabel(p)} ${reason}，需掷出双数出狱。`,
    fx: "jail",
    fxTitle: "⛓️ 锒铛入狱！",
    fxText: `${p.name} ${reason}。需掷出双数出狱。`,
    deltas: [],
  });
}

function noteGlobalEvent(
  state: GameState,
  p: PlayerState | null,
  title: string,
  text: string,
  tileId: number | null,
  eventId: string,
  eventName: string,
) {
  noteAction(state, {
    kind: "event",
    actorId: p?.id ?? "system",
    actorName: p?.name ?? "系统",
    targetId: null,
    targetName: null,
    tileId,
    tileName: tileId !== null ? tileById(tileId).name : "全服大事件",
    cardId: null,
    cardName: null,
    amount: 0,
    title,
    text,
    fx: "globalEvent",
    fxTitle: title,
    fxText: text,
    eventId,
    eventName,
    effects: state.event?.effects ?? null,
  });
}

function ownedRailSummary(state: GameState): string {
  const owned = RAIL_IDS.map((id) => {
    const def = tileById(id);
    const rt = state.tiles[id]!;
    if (!rt.ownerId) return null;
    const owner = playerById(state, rt.ownerId);
    return `${def.name}(${owner?.name ?? "?"})`;
  }).filter(Boolean);
  if (!owned.length) return "本轮内生效 · 当前尚无已购高铁，若有人购入后踩中将触发 ×2";
  return `本轮内生效 · 当前已购高铁：${owned.join("、")}`;
}

function landmarkSummary(state: GameState): string {
  const marks = TILES.filter((t) => t.kind === "city" && (state.tiles[t.id]?.level ?? 0) >= 4 && state.tiles[t.id]?.ownerId).map((t) => {
    const owner = playerById(state, state.tiles[t.id]!.ownerId!);
    return `${t.name}(${owner?.name ?? "?"})`;
  });
  if (!marks.length) return "持续生效 · 当前尚无满级地标，建成后过路费将翻倍";
  return `持续生效 · 当前满级地标：${marks.join("、")}`;
}

function eventBadgeOf(evId: string, name: string, roundsLeft: number): string {
  if (evId === "travel") return `⚡ ${name} · 高铁过路费×2（本轮有效）`;
  if (evId === "boom") return `⚡ ${name} · 地标过路费×2（剩余 ${Math.max(1, roundsLeft)} 轮）`;
  if (evId === "crash") return `⚡ ${name} · 股市熔断停牌（本轮有效）`;
  return `⚡ ${name} · 本轮已结算`;
}

function actorLabel(p: PlayerState): string {
  return `${avatarEmojiOf(p.avatar)}${p.name}`;
}

function yuan(n: number): string {
  return `¥${Math.round(n).toLocaleString("zh-CN")}`;
}

function log(state: GameState, text: string) {
  const entry: LogEntry = { id: uid("log"), text, at: Date.now() };
  state.log = [...state.log.slice(-80), entry];
}

function banner(state: GameState, b: Omit<BannerState, "id">) {
  state.banner = { ...b, id: uid("ban") };
}

function focusTile(state: GameState, tileId: number) {
  state.focusTileId = tileId;
  state.focusTileAt = Date.now();
}

function markLotteryPrompted(p: PlayerState, round: number) {
  p.lotteryPromptedRound = round;
}

function maybeAutoSkipLottery(state: GameState, p: PlayerState) {
  if (p.lotteryPromptedRound === state.round) return;
  if (!lotterySalesOpen(state.round)) markLotteryPrompted(p, state.round);
}

export function currentPlayer(state: GameState): PlayerState | undefined {
  return state.players[state.turnIndex];
}

export function playerById(state: GameState, id: string): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

function alive(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

function openingPlayerCount(state: GameState): number {
  return state.startingPlayerCount > 0 ? state.startingPlayerCount : state.players.length;
}

function currentPassStartSalary(state: GameState): number {
  return passStartSalary(state.round, openingPlayerCount(state));
}

function nextAliveIndex(state: GameState, fromIndex: number): number | null {
  const n = state.players.length;
  if (!n) return null;
  for (let i = 1; i <= n; i++) {
    const idx = (fromIndex + i) % n;
    if (!state.players[idx]!.bankrupt) return idx;
  }
  return null;
}

const advanceTurnDepth = new WeakMap<GameState, number>();

/** If the current seat is bankrupt and the match is still going, hand the turn to the next survivor. */
export function advanceIfCurrentBankrupt(state: GameState): boolean {
  if (state.phase !== "playing") return false;
  const cur = currentPlayer(state);
  if (cur && !cur.bankrupt) return false;
  if (alive(state).length <= 1) return false;
  advanceTurn(state);
  return state.phase !== "playing" || Boolean(currentPlayer(state) && !currentPlayer(state)!.bankrupt);
}

function railCount(state: GameState, ownerId: string): number {
  return railActiveCount(state, ownerId);
}

export function cityToll(state: GameState, tileId: number): number {
  const base = computeCityToll(state, tileId, null, false).toll;
  return applyCommerceTollAdjustments(state, tileId, null, base).toll;
}

export function railToll(state: GameState, ownerId: string, tileId?: number): number {
  return railTollForOwner(state, ownerId, tileId);
}

export function lotteryTicketsBoughtThisRound(state: GameState, playerId: string): number {
  return state.lottery.tickets.filter((t) => t.playerId === playerId).length;
}

export function lotteryTicketsLeft(state: GameState, playerId: string): number {
  return Math.max(0, LOTTERY_MAX_TICKETS_PER_ROUND - lotteryTicketsBoughtThisRound(state, playerId));
}

function sportsBetTimeoutMs(): number {
  const raw = Number(process.env.SPORTS_BET_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  return SPORTS_BET_TIMEOUT_MS;
}

export function isSportsBetOpen(state: GameState): boolean {
  return state.phase === "playing" && Boolean(state.sportsBet);
}

function sportsBetTurnBlockMessage(state: GameState): string | null {
  if (!isSportsBetOpen(state)) return null;
  if (state.sportsBet?.step === "result") return "体彩开奖结果展示中，请稍候";
  return "体彩竞猜进行中，请等待全员选定后再继续回合";
}

function assetBasePrice(tileId: number): number {
  const def = tileById(tileId);
  return tileAssetPrice(def.kind, def.price);
}

function resetRailTransferFlags(state: GameState) {
  state.railTransferUsedThisTurn = false;
  state.railLandedByMove = false;
}

function playerCanTakeRailTransfer(p: PlayerState): boolean {
  return !p.bankrupt && p.jailTurns <= 0 && p.hospitalTurns <= 0;
}

function maybeOfferRailTransfer(state: GameState, p: PlayerState): boolean {
  if (state.phase !== "playing") return false;
  if (state.railTransferUsedThisTurn || !state.railLandedByMove) return false;
  if (!playerCanTakeRailTransfer(p)) return false;
  if (tileById(p.position).kind !== "rail") return false;
  const destinations = otherRailIds(p.position);
  if (destinations.length === 0) return false;
  state.pending = { type: "railTransfer", fromTileId: p.position, destinations };
  state.turnPhase = "awaitRailTransfer";
  log(state, `${p.name} 可选择留在 ${tileById(p.position).name}，或换乘前往另一座高铁站。`);
  return true;
}

function finishTurnAfterLanding(state: GameState, p: PlayerState) {
  if (state.phase !== "playing" || p.bankrupt) {
    refreshNetWorth(state);
    return;
  }
  if (maybeOfferRailTransfer(state, p)) {
    refreshNetWorth(state);
    return;
  }
  state.pending = null;
  state.turnPhase = "postRoll";
  refreshNetWorth(state);
  maybeAutoEndTurn(state);
}

function stockValue(state: GameState, p: PlayerState): number {
  let v = 0;
  for (const s of state.stocks) {
    const h = p.stocks[s.symbol];
    v += h.shares * s.price;
    if (h.levShares > 0) {
      const equity = h.levShares * s.price - h.levDebt;
      v += Math.max(0, equity);
    }
  }
  return v;
}

function propertyValue(state: GameState, p: PlayerState): number {
  let v = 0;
  for (const def of TILES) {
    const rt = state.tiles[def.id]!;
    if (rt.ownerId !== p.id) continue;
    const base = tileAssetPrice(def.kind, def.price);
    if (rt.mortgaged) v += Math.round(base * MORTGAGE_RATIO);
    else if (def.kind === "rail") v += railCurrentValue(rt.level);
    else v += base + rt.level * 900;
  }
  return v;
}

export function refreshStockStandings(state: GameState, announce = true) {
  for (const p of state.players) {
    p.stockNetPnl = p.bankrupt ? 0 : playerStockNetPnl(p.stockRealizedPnl ?? 0, state.stocks, p.stocks);
  }
  const prevGod = state.stockGodId;
  const god = pickStockGod(state.players);
  state.stockGodId = god?.id ?? null;
  state.stockGodPnl = god?.pnl ?? 0;
  if (announce && god && god.id !== prevGod) {
    const champ = state.players.find((p) => p.id === god.id);
    if (champ) {
      const pnlText = `+¥${Math.round(god.pnl).toLocaleString("zh-CN")}`;
      const line = `👑 股神易主！${champ.name} 以股市净赚 ${pnlText} 登顶股神！`;
      log(state, line);
      banner(state, { title: "👑 股神易主！", text: `${champ.name} 以股市净赚 ${pnlText} 登顶股神！`, tone: "jackpot" });
      noteAction(state, {
        kind: "event",
        actorId: champ.id,
        actorName: champ.name,
        targetId: null,
        targetName: null,
        tileId: null,
        tileName: null,
        cardId: null,
        cardName: null,
        amount: god.pnl,
        title: "👑 股神易主！",
        text: line,
        deltas: [],
      });
    }
  }
}

export function refreshNetWorth(state: GameState) {
  for (const p of state.players) {
    p.netWorth = p.bankrupt ? 0 : Math.round(p.cash + propertyValue(state, p) + stockValue(state, p) - p.loan);
  }
  refreshStockStandings(state);
}

function noteStockHype(
  state: GameState,
  p: PlayerState,
  stockName: string,
  pnl: number,
  rate: number,
  verb: string,
) {
  const line = formatStockHypeLine(p.name, stockName, pnl, rate, verb);
  log(state, `📈 股市大赚全球喜报：${line}`);
  banner(state, { title: "📈 股市大赚全球喜报", text: line, tone: "jackpot" });
  noteAction(state, {
    kind: "event",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: p.position,
    tileName: tileById(p.position).name,
    cardId: null,
    cardName: null,
    amount: Math.round(pnl),
    title: "📈 股市大赚全球喜报",
    text: line,
    fx: "stockHype",
    fxTitle: "📈 股市大赚全球喜报",
    fxText: line,
    deltas: [],
  });
}

function celebrateFloatHype(state: GameState) {
  state.stockTickSeq = (state.stockTickSeq ?? 0) + 1;
  const seq = state.stockTickSeq;
  for (const p of state.players) {
    if (p.bankrupt) continue;
    for (const s of state.stocks) {
      const h = p.stocks[s.symbol];
      const rate = s.prev ? (s.price - s.prev) / s.prev : 0;
      if (h.shares > 0) {
        const key = `${p.id}:${s.symbol}:spot`;
        const before = holdingUnrealizedPnl({ ...h, levShares: 0, levDebt: 0 }, s.prev);
        const after = holdingUnrealizedPnl({ ...h, levShares: 0, levDebt: 0 }, s.price);
        const jump = after - before;
        const last = state.stockHypeAt[key] ?? -99;
        if (isStockFloatHype(jump, rate) && last !== seq - 1) {
          state.stockHypeAt[key] = seq;
          const cost = h.shares * (h.spotAvgCost || s.prev);
          const unrealRate = cost > 0 ? after / cost : rate;
          noteStockHype(state, p, s.name, after, unrealRate > 0 ? unrealRate : rate, "持仓");
        }
      }
      if (h.levShares > 0) {
        const key = `${p.id}:${s.symbol}:lev`;
        const before = holdingUnrealizedPnl({ ...h, shares: 0, spotAvgCost: 0 }, s.prev);
        const after = holdingUnrealizedPnl({ ...h, shares: 0, spotAvgCost: 0 }, s.price);
        const jump = after - before;
        const last = state.stockHypeAt[key] ?? -99;
        if (isStockFloatHype(jump, rate) && last !== seq - 1) {
          state.stockHypeAt[key] = seq;
          const cost = h.levShares * (h.marginAvgCost || 0);
          const unrealRate = cost > 0 ? after / cost : rate;
          noteStockHype(state, p, s.name, after, unrealRate > 0 ? unrealRate : rate, "杠杆持仓");
        }
      }
    }
  }
}

function credit(p: PlayerState, amount: number, state?: GameState, meta?: CashMeta) {
  const n = Math.round(amount);
  p.cash += n;
  if (state && n) pushDelta(state, p.id, n, meta);
}

function debit(state: GameState, p: PlayerState, amount: number, meta?: CashMeta) {
  const n = Math.round(amount);
  if (!n) return;
  p.cash -= n;
  pushDelta(state, p.id, -n, meta);
}

function noteLiquidation(
  state: GameState,
  p: PlayerState,
  tileId: number,
  tileName: string,
  amount: number,
  title: string,
  text: string,
) {
  resetDeltas(state);
  pushDelta(state, p.id, amount, { tileId, reason: title.includes("抵押") ? "抵押" : title.includes("变卖") ? "变卖建筑" : "甩卖地产", detail: tileName }, undefined, false);
  noteAction(state, {
    kind: "fee",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId,
    tileName,
    cardId: null,
    cardName: null,
    amount,
    title,
    text,
  });
  banner(state, { title, text, tone: "event" });
}

function tryLiquidate(state: GameState, p: PlayerState, need: number): boolean {
  if (p.cash >= need) return true;
  // sell buildings
  const owned = TILES.filter((t) => state.tiles[t.id]!.ownerId === p.id);
  owned.sort((a, b) => state.tiles[b.id]!.level - state.tiles[a.id]!.level);
  for (const t of owned) {
    const rt = state.tiles[t.id]!;
    while (rt.level > 0 && p.cash < need) {
      rt.level -= 1;
      const recovered = Math.round(BUILDING_COSTS[rt.level + 1]! * 0.5);
      credit(p, recovered, state, { reason: "变卖建筑", detail: t.name, tileId: t.id });
      if (rt.level <= 0) rt.propertyType = null;
      const text = `资金不足，自动变卖了 ${t.name} 的建筑回笼 ${yuan(recovered)}`;
      log(state, `${p.name} ${text}。`);
      noteLiquidation(state, p, t.id, t.name, recovered, "资金不足自动变卖", text);
    }
  }
  for (const t of owned) {
    const rt = state.tiles[t.id]!;
    if (p.cash >= need) break;
    if (!rt.mortgaged && (t.price || t.kind === "rail")) {
      rt.mortgaged = true;
      const base = tileAssetPrice(t.kind, t.price);
      const recovered = Math.round(base * MORTGAGE_RATIO);
      credit(p, recovered, state, { reason: "抵押", detail: t.name, tileId: t.id });
      const text = `资金不足，自动抵押了 ${t.name} 回笼 ${yuan(recovered)}`;
      log(state, `${p.name} ${text}。`);
      noteLiquidation(state, p, t.id, t.name, recovered, "资金不足自动抵押", text);
    }
  }
  // dump stocks
  for (const s of state.stocks) {
    const h = p.stocks[s.symbol];
    if (p.cash >= need) break;
    if (h.shares > 0) {
      credit(p, h.shares * s.price, state, { reason: "卖股", detail: s.name });
      log(state, `${p.name} 抛售 ${s.name} ${h.shares} 股。`);
      h.shares = 0;
      h.spotAvgCost = 0;
    }
    if (h.levShares > 0) {
      const equity = h.levShares * s.price - h.levDebt;
      credit(p, Math.max(0, equity), state, { reason: "卖股", detail: `${s.name}杠杆` });
      h.levShares = 0;
      h.levDebt = 0;
      h.levEntry = 0;
      h.marginAvgCost = 0;
      log(state, `${p.name} 平掉 ${s.name} 杠杆仓。`);
    }
  }
  // sell land at 60%
  for (const t of owned) {
    const rt = state.tiles[t.id]!;
    if (p.cash >= need) break;
    if (rt.ownerId === p.id) {
      const base = tileAssetPrice(t.kind, t.price);
      const recovered = Math.round(base * (rt.mortgaged ? 0.2 : 0.6));
      credit(p, recovered, state, { reason: "甩卖地产", detail: t.name, tileId: t.id });
      rt.ownerId = null;
      rt.level = 0;
      rt.mortgaged = false;
      rt.propertyType = null;
      const text = `资金不足，自动甩卖了 ${t.name} 回笼 ${yuan(recovered)}`;
      log(state, `${p.name} ${text}。`);
      noteLiquidation(state, p, t.id, t.name, recovered, "资金不足自动甩卖", text);
    }
  }
  return p.cash >= need;
}

function bankrupt(state: GameState, p: PlayerState, reason: string) {
  const leftover = Math.round(p.cash);
  p.bankrupt = true;
  p.cash = 0;
  if (leftover) pushDelta(state, p.id, -leftover, { reason: "破产清算" });
  p.cards = [];
  p.loan = 0;
  for (const t of state.tiles) {
    if (t.ownerId === p.id) {
      t.ownerId = null;
      t.level = 0;
      t.mortgaged = false;
      t.propertyType = null;
    }
    if (t.trapOwnerId === p.id) {
      t.trap = null;
      t.trapOwnerId = null;
    }
  }
  p.stocks = emptyHoldings();
  p.commerce = emptyCommerceBuffs();
  clearScapegoat(p);
  pruneStockMarketConfirmations(state);
  pruneSportsBetPicks(state);
  log(state, `${p.name} 破产出局！${reason}`);
  banner(state, { title: "破产清算", text: `${p.name} 资产清零，含泪离场！`, tone: "bankrupt" });
  const left = alive(state);
  if (left.length === 1) {
    state.phase = "ended";
    state.turnPhase = "ended";
    state.winnerId = left[0]!.id;
    banner(state, { title: "最终大富翁", text: `${left[0]!.name} 笑到了最后！`, tone: "jackpot" });
    log(state, `${left[0]!.name} 成为最终大富翁！`);
  }
}

function settleCreditorOnBankruptcy(
  state: GameState,
  p: PlayerState,
  amountOwed: number,
  reason: string,
  creditor: PlayerState | null,
) {
  if (!creditor || creditor.bankrupt) return;
  const owed = Math.round(amountOwed);
  const actualPaid = Math.min(Math.max(0, Math.round(p.cash)), owed);
  const forgiven = owed - actualPaid;
  if (actualPaid > 0) {
    p.cash -= actualPaid;
    pushDelta(state, p.id, -actualPaid, {
      reason: cashLabelForCharge(reason, creditor, true),
      counterpartyId: creditor.id,
      counterpartyName: creditor.name,
    });
    creditor.cash += actualPaid;
    pushDelta(state, creditor.id, actualPaid, {
      reason: cashLabelForCharge(reason, creditor, false),
      counterpartyId: p.id,
      counterpartyName: p.name,
    });
  }
  log(
    state,
    `${p.name} ${reason}，破产清算后实付 ${money(actualPaid)} 给 ${creditor.name}，豁免未付 ${money(forgiven)}。`,
  );
}

function charge(state: GameState, p: PlayerState, amount: number, reason: string, creditor: PlayerState | null): boolean {
  const pay = Math.round(amount);
  if (pay <= 0) return true;
  if (p.cash < pay) tryLiquidate(state, p, pay);
  if (p.cash < pay) {
    settleCreditorOnBankruptcy(state, p, pay, reason, creditor);
    bankrupt(state, p, reason);
    return false;
  }
  p.cash -= pay;
  pushDelta(state, p.id, -pay, {
    reason: cashLabelForCharge(reason, creditor, true),
    counterpartyId: creditor?.id ?? null,
    counterpartyName: creditor?.name ?? null,
  });
  if (creditor && !creditor.bankrupt) {
    creditor.cash += pay;
    pushDelta(state, creditor.id, pay, {
      reason: cashLabelForCharge(reason, creditor, false),
      counterpartyId: p.id,
      counterpartyName: p.name,
    });
  }
  log(state, `${p.name} ${reason}，支付 ${money(pay)}${creditor ? ` 给 ${creditor.name}` : ""}。`);
  return true;
}

export function drawLotteryNumbers(): number[] {
  const pool: number[] = [];
  for (let n = LOTTERY_MIN; n <= LOTTERY_MAX; n++) pool.push(n);
  const picked: number[] = [];
  while (picked.length < LOTTERY_WIN_COUNT && pool.length) {
    const i = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(i, 1)[0]!);
  }
  return picked.sort((a, b) => a - b);
}

function finishByNetWorth(state: GameState, reason: string, title = `第 ${MAX_ROUNDS} 轮强制结算`) {
  refreshNetWorth(state);
  const ranked = [...state.players].sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    return b.netWorth - a.netWorth;
  });
  const winner = ranked.find((p) => !p.bankrupt) ?? ranked[0];
  state.phase = "ended";
  state.turnPhase = "ended";
  state.pending = null;
  state.winnerId = winner?.id ?? null;
  const board = ranked
    .map((p, i) => `${i + 1}. ${p.name} 身家 ${yuan(p.netWorth)}`)
    .join(" · ");
  banner(state, { title, text: `${reason} 冠军 ${winner?.name ?? "—"}！${board}`, tone: "jackpot" });
  log(state, `${title}，按身家结算：${board}`);
  noteAction(state, {
    kind: "event",
    actorId: winner?.id ?? "system",
    actorName: winner?.name ?? "系统",
    targetId: null,
    targetName: null,
    tileId: null,
    tileName: null,
    cardId: null,
    cardName: null,
    amount: winner?.netWorth ?? 0,
    title,
    text: board,
  });
}

export function canEndGame(state: GameState, playerId: string): boolean {
  if (state.phase !== "playing") return false;
  const player = playerById(state, playerId);
  if (!player || player.isBot) return false;
  if (playerId === state.hostId) return true;
  const humans = state.players.filter((p) => !p.isBot);
  return humans.length <= 1;
}

export function actionEndGame(state: GameState, playerId: string): string | null {
  if (state.phase === "ended") return "对局已经结束";
  if (state.phase !== "playing") return "对局尚未开始";
  if (!canEndGame(state, playerId)) return "只有房主或单人局可以提前结算";
  const actor = playerById(state, playerId);
  finishByNetWorth(state, `${actor?.name ?? "玩家"} 提前结束本局。`, "提前结算");
  return null;
}

function clearScapegoat(p: PlayerState) {
  p.scapegoat = false;
  p.scapegoatTargetId = null;
}

function sendHospital(state: GameState, p: PlayerState, why: string) {
  if (p.scapegoat && p.scapegoatTargetId) {
    const victim = playerById(state, p.scapegoatTargetId);
    clearScapegoat(p);
    if (victim && !victim.bankrupt && victim.id !== p.id) {
      log(state, `${p.name} 发动嫁祸，${why} 的住院转到了 ${victim.name} 身上！金钱损失仍由 ${p.name} 承担。`);
      banner(state, {
        title: "嫁祸成功",
        text: `${p.name} 把住院转给了 ${victim.name}！金钱损失仍由 ${p.name} 承担。`,
        tone: "sabotage",
      });
      victim.hospitalTurns = HOSPITAL_TURNS;
      victim.position = HOSPITAL_TILE;
      return;
    }
    log(state, `${p.name} 的嫁祸卡失效：指定对手已无法住院，住院仍由自己承担。`);
  } else if (p.scapegoat) {
    clearScapegoat(p);
  }
  p.hospitalTurns = HOSPITAL_TURNS;
  p.position = HOSPITAL_TILE;
  log(state, `${p.name} ${why}，住院 ${HOSPITAL_TURNS} 回合。`);
}

function giveCard(p: PlayerState, n = 1): CardId[] {
  const drawn: CardId[] = [];
  for (let i = 0; i < n; i++) {
    const card = randomCard();
    p.cards.push(card);
    drawn.push(card);
  }
  return drawn;
}

function tickStocks(state: GameState, crash = false) {
  for (const s of state.stocks) {
    s.prev = s.price;
    if (s.halted && !crash) {
      s.halted = false;
      s.history = [...s.history.slice(-(STOCK_HISTORY_LIMIT - 1)), s.price];
      continue;
    }
    let change = (Math.random() - 0.48) * 0.18;
    if (Math.random() < 0.08) change = 0.1 + Math.random() * 0.12; // 涨停附近
    if (Math.random() < 0.08) change = -(0.1 + Math.random() * 0.14);
    if (crash) change = -(0.18 + Math.random() * 0.22);
    s.price = Math.max(8, Math.round(s.price * (1 + change)));
    if (crash) s.halted = true;
    s.history = [...s.history.slice(-(STOCK_HISTORY_LIMIT - 1)), s.price];
  }
  state.marketHistory = [...(state.marketHistory ?? initialMarketHistory()).slice(-(STOCK_HISTORY_LIMIT - 1)), marketIndexOf(state.stocks)];
  // margin call
  for (const p of alive(state)) {
    for (const s of state.stocks) {
      const h = p.stocks[s.symbol];
      if (h.levShares <= 0) continue;
      const equity = h.levShares * s.price - h.levDebt;
      const maint = h.levShares * s.price * 0.2;
      if (equity < maint) {
        const leftover = Math.max(0, equity);
        credit(p, leftover, state, { reason: "杠杆爆仓", detail: s.name });
        log(state, `${p.name} 的 ${s.name} 杠杆爆仓！`);
        banner(state, { title: "杠杆爆仓", text: `${p.name} 的 ${s.name} 3倍杠杆被强制平仓！`, tone: "event" });
        h.levShares = 0;
        h.levDebt = 0;
        h.levEntry = 0;
        h.marginAvgCost = 0;
      }
    }
  }
  const movers = stockWaveText(state);
  log(state, `股市收盘：${movers}`);
}

function stockWaveText(state: GameState): string {
  return state.stocks
    .map((s) => {
      const pct = s.prev ? Math.round(((s.price - s.prev) / s.prev) * 100) : 0;
      const arrow = pct > 0 ? "↑" : pct < 0 ? "↓" : "→";
      const sign = pct > 0 ? "+" : "";
      return `${s.name}${arrow}${s.price}(${sign}${pct}%)`;
    })
    .join("  ");
}

export function isStockMarketOpen(state: GameState): boolean {
  return state.phase === "playing" && Boolean(state.stockMarket);
}

export function stockMarketBlocksTurn(state: GameState): boolean {
  return isStockMarketOpen(state);
}

export function canTradeStocks(state: GameState, playerId: string): boolean {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt || state.phase !== "playing") return false;
  if (!isStockMarketTrading(state.stockMarket)) return false;
  if (state.stockMarket?.confirmations[playerId]) return false;
  return true;
}

function stockMarketTurnBlockMessage(state: GameState): string | null {
  if (stockMarketBlocksTurn(state)) return "全球股市交易进行中，请等待全员确认后再继续回合";
  return sportsBetTurnBlockMessage(state);
}

function announceStockMarketUnlock(state: GameState) {
  const text = MAP_EXPANSION_ANNOUNCEMENT || STOCK_MARKET_UNLOCK_ANNOUNCEMENT;
  log(state, text);
  banner(state, { title: `第 ${STOCK_MARKET_UNLOCK_ROUND} 轮开启`, text, tone: "jackpot" });
  noteAction(state, {
    kind: "event",
    actorId: "system",
    actorName: "系统",
    targetId: null,
    targetName: null,
    tileId: null,
    tileName: "地图扩展",
    cardId: null,
    cardName: null,
    amount: 0,
    title: `第 ${STOCK_MARKET_UNLOCK_ROUND} 轮开启`,
    text,
    fx: "commerceEvent",
    fxTitle: `第 ${STOCK_MARKET_UNLOCK_ROUND} 轮开启`,
    fxText: text,
    eventName: "地图扩展",
  });
}

function eligibleStockConfirmations(state: GameState): Record<string, boolean> {
  const confirmations: Record<string, boolean> = {};
  for (const p of stockMarketEligiblePlayers(state.players)) confirmations[p.id] = false;
  return confirmations;
}

function allEligibleConfirmed(state: GameState): boolean {
  const market = state.stockMarket;
  if (!market) return true;
  return stockMarketEligiblePlayers(state.players).every((p) => market.confirmations[p.id]);
}

function settleSpotSell(state: GameState, p: PlayerState, symbol: StockSymbol, qty: number): { realized: number; proceeds: number; sellCost: number } | null {
  const stock = state.stocks.find((s) => s.symbol === symbol);
  const h = p.stocks[symbol];
  if (!stock || !h || h.shares < qty || qty <= 0) return null;
  const realized = Math.round(qty * (stock.price - (h.spotAvgCost || stock.price)));
  const sellCost = qty * (h.spotAvgCost || stock.price);
  const proceeds = qty * stock.price;
  p.stockRealizedPnl = (p.stockRealizedPnl ?? 0) + realized;
  h.shares -= qty;
  p.cash += proceeds;
  if (h.shares === 0) h.spotAvgCost = 0;
  pushDelta(state, p.id, proceeds, { reason: "卖股", detail: stock.name });
  return { realized, proceeds, sellCost };
}

function settleLeverageSell(state: GameState, p: PlayerState, symbol: StockSymbol, qty: number): { realized: number; proceeds: number; sellCost: number } | null {
  const stock = state.stocks.find((s) => s.symbol === symbol);
  const h = p.stocks[symbol];
  if (!stock || !h || h.levShares < qty || qty <= 0) return null;
  const proceedsGross = qty * stock.price;
  const debtPart = Math.round(h.levDebt * (qty / h.levShares));
  const equity = Math.max(0, proceedsGross - debtPart);
  const marginCost = qty * (h.marginAvgCost || 0);
  const realized = Math.round(equity - marginCost);
  p.stockRealizedPnl = (p.stockRealizedPnl ?? 0) + realized;
  p.cash += equity;
  h.levShares -= qty;
  h.levDebt -= debtPart;
  if (h.levShares === 0) {
    h.levDebt = 0;
    h.levEntry = 0;
    h.marginAvgCost = 0;
  }
  pushDelta(state, p.id, equity, { reason: "卖股", detail: `${stock.name}杠杆` });
  return { realized, proceeds: equity, sellCost: marginCost };
}

function executePendingForcedSells(state: GameState) {
  for (const p of state.players) {
    if (!p.commerce?.pendingForcedSell) continue;
    p.commerce.pendingForcedSell = false;
    if (p.bankrupt) {
      const text = `${p.name} 的「帅哥秘书的谗言」取消：该玩家已破产。`;
      log(state, text);
      noteAction(state, {
        kind: "event",
        actorId: p.id,
        actorName: p.name,
        targetId: null,
        targetName: null,
        tileId: state.stockMarket?.triggerTileId ?? p.position,
        tileName: "股市",
        cardId: null,
        cardName: null,
        amount: 0,
        title: "帅哥秘书的谗言 · 取消",
        text,
        fx: "commerceEvent",
        fxTitle: "帅哥秘书的谗言",
        fxText: text,
        eventName: "帅哥秘书的谗言",
      });
      continue;
    }
    const ranked = listTradableHoldings(state, p);
    const top = ranked[0];
    if (!top) {
      const text = `${p.name} 的「帅哥秘书的谗言」到期，但已无可交易股票持仓，强制卖出取消。`;
      log(state, text);
      banner(state, { title: "帅哥秘书的谗言", text, tone: "event" });
      noteAction(state, {
        kind: "event",
        actorId: p.id,
        actorName: p.name,
        targetId: null,
        targetName: null,
        tileId: state.stockMarket?.triggerTileId ?? p.position,
        tileName: "股市",
        cardId: null,
        cardName: null,
        amount: 0,
        title: "帅哥秘书的谗言 · 取消",
        text,
        fx: "commerceEvent",
        fxTitle: "帅哥秘书的谗言",
        fxText: text,
        eventName: "帅哥秘书的谗言",
      });
      continue;
    }
    const qty = forcedSellShares(top.shares);
    resetDeltas(state);
    const settled = top.leverage
      ? settleLeverageSell(state, p, top.symbol, qty)
      : settleSpotSell(state, p, top.symbol, qty);
    if (!settled) {
      const text = `${p.name} 的「帅哥秘书的谗言」未能卖出 ${top.name}，效果结束。`;
      log(state, text);
      banner(state, { title: "帅哥秘书的谗言", text, tone: "event" });
      noteAction(state, {
        kind: "event",
        actorId: p.id,
        actorName: p.name,
        targetId: null,
        targetName: null,
        tileId: state.stockMarket?.triggerTileId ?? p.position,
        tileName: "股市",
        cardId: null,
        cardName: null,
        amount: 0,
        title: "帅哥秘书的谗言 · 取消",
        text,
        fx: "commerceEvent",
        fxTitle: "帅哥秘书的谗言",
        fxText: text,
        eventName: "帅哥秘书的谗言",
      });
      continue;
    }
    const kindLabel = top.leverage ? "杠杆" : "现货";
    const text = `${p.name} 因「帅哥秘书的谗言」被强制卖出市值最高的 ${top.name}${kindLabel} ${qty} 股（持仓 ${top.shares} 股 × ¥${top.price} = ${yuan(top.marketValue)}），到账 ${yuan(settled.proceeds)}。`;
    log(state, text);
    banner(state, { title: "帅哥秘书的谗言", text, tone: "event" });
    noteAction(state, {
      kind: "event",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId: state.stockMarket?.triggerTileId ?? p.position,
      tileName: "股市",
      cardId: null,
      cardName: null,
      amount: settled.proceeds,
      title: "帅哥秘书的谗言 · 强制卖出",
      text,
      fx: "commerceEvent",
      fxTitle: "帅哥秘书的谗言 · 强制卖出",
      fxText: text,
      eventName: "帅哥秘书的谗言",
    });
  }
}

/**
 * Stage 3 hook: runs after the room-wide price tick and before free trading opens.
 * Forced-sell / crash events should plug in here and may keep `step` at `preOpen`.
 */
export function runStockMarketPreOpen(state: GameState): void {
  const market = state.stockMarket;
  if (!market) return;
  market.step = "preOpen";
  executePendingForcedSells(state);
  market.preOpenCompleted = true;
}

function beginStockMarketTrading(state: GameState) {
  const market = state.stockMarket;
  if (!market) return;
  market.step = "trading";
  market.confirmations = eligibleStockConfirmations(state);
  const progress = stockMarketConfirmProgress(market, state.players);
  log(state, `📈 全球股市开盘！所有未破产玩家可同步买卖，确认进度 ${progress.confirmed}/${progress.total}。`);
}

function closeStockMarket(state: GameState, reason: string) {
  const market = state.stockMarket;
  if (!market) return;
  const resume: TurnPhase = market.resumeTurnPhase === "ended" ? "postRoll" : market.resumeTurnPhase;
  state.stockMarket = null;
  state.pending = null;
  if (state.phase === "playing") {
    state.turnPhase = resume === "awaitStockMarket" ? "postRoll" : resume;
  }
  log(state, `📈 全球股市收盘：${reason}`);
  banner(state, { title: "📈 全球股市收盘", text: reason, tone: "info" });
  noteAction(state, {
    kind: "event",
    actorId: market.triggerPlayerId,
    actorName: playerById(state, market.triggerPlayerId)?.name ?? "股市",
    targetId: null,
    targetName: null,
    tileId: market.triggerTileId,
    tileName: tileById(market.triggerTileId).name,
    cardId: null,
    cardName: null,
    amount: 0,
    title: "全球股市收盘",
    text: reason,
  });
  refreshNetWorth(state);
  maybeAutoEndTurn(state);
}

export function openGlobalStockMarket(state: GameState, trigger: PlayerState): void {
  if (state.phase !== "playing") return;
  if (!isStockMarketUnlocked(state.round)) return;
  tickStocks(state, false);
  celebrateFloatHype(state);
  const timeoutMs = stockMarketTimeoutMs();
  const openedAt = Date.now();
  const resumeTurnPhase: TurnPhase =
    state.turnPhase === "awaitStockMarket" ? "postRoll" : state.turnPhase === "preRoll" ? "postRoll" : state.turnPhase;
  const market: StockMarketState = {
    step: "preOpen",
    triggerPlayerId: trigger.id,
    triggerTileId: trigger.position,
    openedAt,
    timeoutAt: openedAt + timeoutMs,
    timeoutMs,
    confirmations: {},
    resumeTurnPhase: resumeTurnPhase === "awaitBuy" || resumeTurnPhase === "awaitBuild" || resumeTurnPhase === "awaitUpgrade" || resumeTurnPhase === "awaitPay" || resumeTurnPhase === "awaitRailTransfer"
      ? "postRoll"
      : resumeTurnPhase,
    preOpenCompleted: false,
  };
  state.stockMarket = market;
  state.pending = null;
  state.turnPhase = "awaitStockMarket";
  const wave = stockWaveText(state);
  log(state, `📈 股市开盘波动！${trigger.name} 踩中股市格。${wave}`);
  banner(state, { title: "📈 全球股市开盘！", text: `${trigger.name} 踩中股市，全员同步交易。${wave}`, tone: "event" });
  runStockMarketPreOpen(state);
  if (state.stockMarket?.step === "preOpen") beginStockMarketTrading(state);
  refreshNetWorth(state);
}

export function actionStockConfirm(state: GameState, playerId: string): string | null {
  const p = playerById(state, playerId);
  if (!p) return "无法确认";
  if (p.bankrupt) return "破产玩家无需确认股市交易";
  if (state.phase !== "playing") return "对局未开始";
  if (!isStockMarketUnlocked(state.round)) return STOCK_MARKET_LOCKED_TRADE_MSG;
  const market = state.stockMarket;
  if (!market || market.step !== "trading") return "当前没有进行中的全球股市交易";
  if (market.confirmations[playerId]) return "你已确认本轮交易";
  market.confirmations[playerId] = true;
  const progress = stockMarketConfirmProgress(market, state.players);
  log(state, `${p.name} 确认本轮股市交易（${progress.confirmed}/${progress.total}）。`);
  if (allEligibleConfirmed(state)) {
    closeStockMarket(state, `全员已确认（${progress.total}/${progress.total}），继续当前回合。`);
  }
  return null;
}

export function timeoutStockMarket(state: GameState): boolean {
  const market = state.stockMarket;
  if (!market || state.phase !== "playing") return false;
  if (market.step === "preOpen") {
    beginStockMarketTrading(state);
  }
  const live = state.stockMarket;
  if (!live || live.step !== "trading") return false;
  const waiting = stockMarketEligiblePlayers(state.players).filter((p) => !live.confirmations[p.id]);
  for (const p of waiting) live.confirmations[p.id] = true;
  const names = waiting.map((p) => p.name).join("、");
  closeStockMarket(
    state,
    waiting.length ? `交易超时，已自动确认：${names}。继续当前回合。` : "交易超时，继续当前回合。",
  );
  return true;
}

export function pruneStockMarketConfirmations(state: GameState) {
  const market = state.stockMarket;
  if (!market || market.step !== "trading") return;
  market.confirmations = {
    ...eligibleStockConfirmations(state),
    ...Object.fromEntries(
      Object.entries(market.confirmations).filter(([id]) => {
        const p = playerById(state, id);
        return Boolean(p && !p.bankrupt);
      }),
    ),
  };
  for (const p of stockMarketEligiblePlayers(state.players)) {
    if (market.confirmations[p.id] === undefined) market.confirmations[p.id] = false;
  }
  if (allEligibleConfirmed(state)) {
    closeStockMarket(state, "剩余未破产玩家均已确认，继续当前回合。");
  }
}

function resetBlackMarketBuy(state: GameState) {
  state.blackMarketLandedThisTurn = false;
  state.blackMarketBuyLeft = 0;
}

export function canBuyBlackMarketCard(state: GameState, playerId: string): boolean {
  const p = currentPlayer(state);
  if (!p || p.id !== playerId || p.bankrupt || state.phase !== "playing") return false;
  if (state.turnPhase !== "preRoll" && state.turnPhase !== "postRoll") return false;
  if (tileById(p.position).kind !== "market") return false;
  return Boolean(state.blackMarketLandedThisTurn) && state.blackMarketBuyLeft > 0;
}

function collectSportsStake(state: GameState, p: PlayerState): number {
  if (p.cash < SPORTS_BET_AMOUNT) tryLiquidate(state, p, SPORTS_BET_AMOUNT);
  const stake = Math.min(SPORTS_BET_AMOUNT, Math.max(0, Math.round(p.cash)));
  if (stake > 0) {
    debit(state, p, stake, { reason: "体彩下注", detail: stake < SPORTS_BET_AMOUNT ? `实缴 ${stake}` : "强制下注" });
  }
  if (stake < SPORTS_BET_AMOUNT) {
    log(state, `${p.name} 现金不足 ¥${SPORTS_BET_AMOUNT}，体彩实缴 ${money(stake)}。`);
  }
  return stake;
}

function allSportsPicked(state: GameState): boolean {
  const bet = state.sportsBet;
  if (!bet) return true;
  return sportsEligiblePlayers(state.players).every((p) => bet.picks[p.id] === "A" || bet.picks[p.id] === "B");
}

function closeSportsBet(state: GameState, reason: string) {
  const bet = state.sportsBet;
  if (!bet) return;
  const resume: TurnPhase = bet.resumeTurnPhase === "ended" ? "postRoll" : bet.resumeTurnPhase;
  state.sportsBet = null;
  state.pending = null;
  if (state.phase === "playing") {
    state.turnPhase = resume === "awaitSportsBet" || resume === "awaitStockMarket" ? "postRoll" : resume;
  }
  log(state, `⚽ 体彩竞猜结束：${reason}`);
  refreshNetWorth(state);
  maybeAutoEndTurn(state);
}

function resolveSportsBet(state: GameState) {
  const bet = state.sportsBet;
  if (!bet || bet.step !== "picking") return;
  const winner: SportsPick = Math.random() < 0.5 ? "A" : "B";
  const score = sportsMatchScore(bet.sport, winner);
  const winnerName = winner === "A" ? bet.teamA : bet.teamB;
  const eligible = sportsEligiblePlayers(state.players);
  const winningPlayers = eligible.filter((p) => bet.picks[p.id] === winner);
  resetDeltas(state);
  bet.winner = winner;
  bet.score = score;
  bet.payouts = {};
  if (!winningPlayers.length) {
    bet.refund = true;
    for (const p of eligible) {
      const stake = bet.stakes[p.id] ?? 0;
      if (stake > 0) credit(p, stake, state, { reason: "体彩退还", detail: "无人猜中" });
      bet.payouts[p.id] = stake;
    }
    const text = `无人猜中，全员退还本金。本场 ${bet.teamA} vs ${bet.teamB}，比分 ${score}，胜者 ${winnerName}。`;
    log(state, text);
    banner(state, { title: "⚽ 体彩开奖 · 无人猜中", text, tone: "info" });
    noteAction(state, {
      kind: "event",
      actorId: bet.triggerPlayerId,
      actorName: playerById(state, bet.triggerPlayerId)?.name ?? "体彩",
      targetId: null,
      targetName: null,
      tileId: bet.triggerTileId,
      tileName: "体彩",
      cardId: null,
      cardName: null,
      amount: bet.pot,
      title: "⚽ 体彩开奖",
      text,
      fx: "sportsBet",
      fxTitle: "⚽ 体彩开奖",
      fxText: text,
      eventName: "体彩",
    });
  } else {
    bet.refund = false;
    const share = Math.floor(bet.pot / winningPlayers.length);
    let remainder = bet.pot - share * winningPlayers.length;
    for (const p of winningPlayers) {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      const payout = share + extra;
      credit(p, payout, state, { reason: "体彩中奖", detail: winnerName });
      bet.payouts[p.id] = payout;
    }
    const names = winningPlayers.map((p) => p.name).join("、");
    const text = `${bet.teamA} vs ${bet.teamB} 比分 ${score}，${winnerName} 获胜。奖池 ${yuan(bet.pot)} 由 ${names} 均分，每人 ${yuan(share)}。`;
    log(state, text);
    banner(state, { title: "⚽ 体彩开奖", text, tone: "jackpot" });
    noteAction(state, {
      kind: "event",
      actorId: bet.triggerPlayerId,
      actorName: playerById(state, bet.triggerPlayerId)?.name ?? "体彩",
      targetId: null,
      targetName: winnerName,
      tileId: bet.triggerTileId,
      tileName: "体彩",
      cardId: null,
      cardName: null,
      amount: share,
      title: "⚽ 体彩开奖",
      text,
      fx: "sportsBet",
      fxTitle: "⚽ 体彩开奖",
      fxText: text,
      eventName: "体彩",
    });
  }
  bet.step = "result";
  bet.resultUntil = Date.now() + SPORTS_BET_RESULT_MS;
  refreshNetWorth(state);
}

export function openSportsBet(state: GameState, trigger: PlayerState): void {
  if (state.phase !== "playing") return;
  const rivalry = pickSportsRivalry();
  const timeoutMs = sportsBetTimeoutMs();
  const openedAt = Date.now();
  const resumeTurnPhase: TurnPhase =
    state.turnPhase === "awaitSportsBet" || state.turnPhase === "awaitStockMarket"
      ? "postRoll"
      : state.turnPhase === "preRoll"
        ? "postRoll"
        : state.turnPhase;
  resetDeltas(state);
  const picks: Record<string, SportsPick | null> = {};
  const stakes: Record<string, number> = {};
  let pot = 0;
  for (const p of sportsEligiblePlayers(state.players)) {
    picks[p.id] = null;
    const stake = collectSportsStake(state, p);
    stakes[p.id] = stake;
    pot += stake;
  }
  const bet: SportsBetState = {
    step: "picking",
    triggerPlayerId: trigger.id,
    triggerTileId: trigger.position,
    teamA: rivalry.teamA,
    teamB: rivalry.teamB,
    sport: rivalry.sport,
    rivalryId: rivalry.id,
    pot,
    picks,
    stakes,
    openedAt,
    timeoutAt: openedAt + timeoutMs,
    timeoutMs,
    resultUntil: null,
    resumeTurnPhase:
      resumeTurnPhase === "awaitBuy" ||
      resumeTurnPhase === "awaitBuild" ||
      resumeTurnPhase === "awaitUpgrade" ||
      resumeTurnPhase === "awaitPay" ||
      resumeTurnPhase === "awaitRailTransfer"
        ? "postRoll"
        : resumeTurnPhase,
    winner: null,
    score: null,
    refund: false,
    payouts: {},
  };
  state.sportsBet = bet;
  state.pending = null;
  state.turnPhase = "awaitSportsBet";
  const text = `${trigger.name} 踩中⚽体彩！${rivalry.teamA} vs ${rivalry.teamB}，奖池 ${yuan(pot)}（未破产玩家强制下注）。`;
  log(state, text);
  banner(state, { title: "⚽ 体彩竞猜开始", text, tone: "event" });
  noteAction(state, {
    kind: "event",
    actorId: trigger.id,
    actorName: trigger.name,
    targetId: null,
    targetName: null,
    tileId: trigger.position,
    tileName: "体彩",
    cardId: null,
    cardName: null,
    amount: pot,
    title: "⚽ 体彩竞猜开始",
    text,
    fx: "sportsBet",
    fxTitle: "⚽ 体彩竞猜",
    fxText: text,
    eventName: "体彩",
  });
  refreshNetWorth(state);
}

export function actionSportsPick(state: GameState, playerId: string, side: SportsPick): string | null {
  const p = playerById(state, playerId);
  if (!p) return "无法下注";
  if (p.bankrupt) return "破产玩家无需竞猜";
  if (state.phase !== "playing") return "对局未开始";
  const bet = state.sportsBet;
  if (!bet || bet.step !== "picking") return "当前没有进行中的体彩竞猜";
  if (side !== "A" && side !== "B") return "请选择一支球队";
  if (bet.picks[playerId] === "A" || bet.picks[playerId] === "B") return "你已选定球队";
  bet.picks[playerId] = side;
  const team = side === "A" ? bet.teamA : bet.teamB;
  log(state, `${p.name} 选择了 ${team}。`);
  if (allSportsPicked(state)) resolveSportsBet(state);
  return null;
}

export function timeoutSportsBet(state: GameState): boolean {
  const bet = state.sportsBet;
  if (!bet || state.phase !== "playing") return false;
  if (bet.step === "result") {
    closeSportsBet(state, "开奖结果已展示，继续当前回合。");
    return true;
  }
  const waiting = sportsEligiblePlayers(state.players).filter((p) => bet.picks[p.id] !== "A" && bet.picks[p.id] !== "B");
  for (const p of waiting) {
    bet.picks[p.id] = Math.random() < 0.5 ? "A" : "B";
    log(state, `${p.name} 超时未选，系统代选 ${bet.picks[p.id] === "A" ? bet.teamA : bet.teamB}。`);
  }
  resolveSportsBet(state);
  return true;
}

export function pruneSportsBetPicks(state: GameState) {
  const bet = state.sportsBet;
  if (!bet || bet.step !== "picking") return;
  for (const id of Object.keys(bet.picks)) {
    const p = playerById(state, id);
    if (!p || p.bankrupt) {
      delete bet.picks[id];
    }
  }
  for (const p of sportsEligiblePlayers(state.players)) {
    if (bet.picks[p.id] === undefined) bet.picks[p.id] = null;
  }
  if (allSportsPicked(state)) resolveSportsBet(state);
}

export function autoPickSportsBet(state: GameState, playerId: string): boolean {
  const bet = state.sportsBet;
  const p = playerById(state, playerId);
  if (!bet || bet.step !== "picking" || !p || p.bankrupt) return false;
  if (bet.picks[playerId] === "A" || bet.picks[playerId] === "B") return false;
  return actionSportsPick(state, playerId, Math.random() < 0.5 ? "A" : "B") === null;
}

function drawLottery(state: GameState) {
  resetDeltas(state);
  const nums = drawLotteryNumbers();
  state.lottery.lastWinningNumbers = nums;
  state.lottery.lastNumber = nums[0] ?? null;
  const winSet = new Set(nums);
  const winners = state.lottery.tickets.filter((t) => winSet.has(t.number));
  const drawn = nums.join("、");
    const pool = state.lottery.jackpot;
    if (winners.length) {
    const prize = Math.floor(pool / winners.length);
    const winnerIds: string[] = [];
    const winnerShares: LotteryWinnerShare[] = [];
    for (const w of winners) {
      const p = playerById(state, w.playerId);
      if (p && !p.bankrupt) {
        credit(p, prize, state, { reason: "彩票中奖" });
        winnerIds.push(p.id);
        winnerShares.push({ id: p.id, name: p.name, amount: prize });
        log(state, `${p.name} 彩票 ${w.number} 中奖 ${money(prize)}！`);
      }
    }
    const names = winners
      .map((w) => playerById(state, w.playerId)?.name ?? "?")
      .join("、");
    banner(state, { title: "超级彩票开奖", text: `中奖号 ${drawn}！${names} 抱走 ${money(prize)}！`, tone: "jackpot" });
    state.lottery.lastWinnerId = winnerIds[0] ?? winners[0]!.playerId;
    state.lottery.lastWinnerIds = winnerIds;
    state.lottery.lastPrize = prize;
    state.lottery.jackpot = LOTTERY_BASE_JACKPOT;
    const record: LotteryDrawRecord = {
      round: state.round,
      winningNumbers: nums,
      jackpot: pool,
      winners: winnerShares,
    };
    state.lotteryHistory = [...state.lotteryHistory, record];
    noteAction(state, {
      kind: "lottery",
      actorId: winnerIds[0] ?? "system",
      actorName: names,
      targetId: null,
      targetName: null,
      tileId: null,
      tileName: null,
      cardId: null,
      cardName: null,
      amount: prize,
      title: "超级彩票开奖",
      text: `开出 ${drawn}（1~10 选4 · 40%中奖率）。${names} 中奖，各得 ${yuan(prize)}。`,
      fx: "lotteryDraw",
      fxTitle: `🎟️ 第 ${state.round} 轮彩票开奖`,
      fxText: `${names} 中奖，各得 ${yuan(prize)}。`,
      winningNumbers: nums,
      jackpot: pool,
      lotteryWinners: winnerShares,
      lotteryRound: state.round,
    });
  } else {
    log(state, `彩票开出 ${drawn}，无人中奖，奖池滚雪球。`);
    state.lottery.jackpot += 800 + state.lottery.tickets.length * 80;
    state.lottery.lastWinnerId = null;
    state.lottery.lastWinnerIds = [];
    state.lottery.lastPrize = 0;
    banner(state, {
      title: "彩票滚池",
      text: `本期中奖号 ${drawn}，无人中奖，奖池涨到 ${money(state.lottery.jackpot)}！`,
      tone: "info",
    });
    const rolloverText = `无人中奖，奖池滚存至 ${yuan(state.lottery.jackpot)}`;
    state.lotteryHistory = [
      ...state.lotteryHistory,
      { round: state.round, winningNumbers: nums, jackpot: state.lottery.jackpot, winners: [] },
    ];
    noteAction(state, {
      kind: "lottery",
      actorId: "system",
      actorName: "系统",
      targetId: null,
      targetName: null,
      tileId: null,
      tileName: null,
      cardId: null,
      cardName: null,
      amount: 0,
      title: "彩票开奖 · 无人中奖",
      text: `开出 ${drawn}（1~10 选4 · 40%中奖率）。${rolloverText}。`,
      fx: "lotteryDraw",
      fxTitle: `🎟️ 第 ${state.round} 轮彩票开奖`,
      fxText: rolloverText,
      winningNumbers: nums,
      jackpot: state.lottery.jackpot,
      lotteryWinners: [],
      lotteryRound: state.round,
    });
  }
  state.lottery.tickets = [];
  state.lottery.nextDrawRound = state.round + LOTTERY_DRAW_EVERY;
}

function applyGlobalEvent(state: GameState, actor?: PlayerState | null, tileId: number | null = null) {
  const ev = pick(GLOBAL_EVENT_CARDS);
  const effects: string[] = [];
  banner(state, { title: `全服头条 · ${ev.name}`, text: ev.text, tone: "event" });
  log(state, `全服大事件：${ev.name} — ${ev.text}`);
  resetDeltas(state);
  if (ev.id === "boom") {
    state.landmarkTollMult = 2;
    effects.push(`持续 ${ev.rounds} 轮 · 满级地标过路费翻倍`);
    effects.push(landmarkSummary(state));
  }
  if (ev.id === "richtax") {
    const rich = [...alive(state)].sort((a, b) => b.cash - a.cash)[0];
    if (rich) {
      const tax = Math.round(rich.cash * RICH_TAX_RATE);
      charge(state, rich, tax, "被严查豪门补税", null);
      effects.push(`即时生效 · 首富 ${rich.name} 补税 ${yuan(tax)}（现金 30%）`);
    }
  }
  if (ev.id === "crash") {
    tickStocks(state, true);
    effects.push("即时生效 · 全市场暴跌并熔断停牌");
    for (const s of state.stocks) {
      const pct = s.prev ? Math.round(((s.price - s.prev) / s.prev) * 100) : 0;
      effects.push(`${s.name} ${s.prev} → ${s.price}（${pct > 0 ? "+" : ""}${pct}%）`);
    }
  }
  if (ev.id === "coupon") {
    for (const p of alive(state)) {
      credit(p, 1200, state, { reason: "消费券" });
      effects.push(`${p.name} 领取消费券 +${yuan(1200)}`);
    }
  }
  if (ev.id === "policy") {
    for (const p of alive(state)) {
      const drawn = giveCard(p, 1);
      effects.push(`${p.name} 获得「${CARDS[drawn[0]!].name}」`);
    }
  }
  if (ev.id === "travel") {
    effects.push("本轮内生效 · 高铁枢纽过路费翻倍");
    effects.push(ownedRailSummary(state));
  }
  state.event = {
    id: ev.id,
    name: ev.name,
    text: ev.text,
    roundsLeft: ev.rounds,
    effects,
    badge: eventBadgeOf(ev.id, ev.name, ev.rounds),
  };
  noteGlobalEvent(
    state,
    actor ?? currentPlayer(state) ?? null,
    `⚠️ 全服大事件触发！${ev.name}`,
    `${ev.impact}${effects.length ? ` · ${effects[0]}` : ""}`,
    tileId,
    ev.id,
    ev.name,
  );
}

function advanceTurn(state: GameState) {
  if (state.phase !== "playing") return;
  const depth = (advanceTurnDepth.get(state) ?? 0) + 1;
  if (depth > state.players.length * 2 + 4) return;
  advanceTurnDepth.set(state, depth);
  try {
    const start = state.turnIndex;
    const next = nextAliveIndex(state, start);
    if (next === null) return;
    const wrapped = next <= start;
    state.turnIndex = next;
    // Keep dice + lastMove so every client can finish the dice-cup animation
    // and tile-by-tile hops after the server has already advanced the turn.
    state.pending = null;
    state.turnPhase = "preRoll";
    state.upgradedThisTurn = false;
    resetBlackMarketBuy(state);
    resetRailTransferFlags(state);
    if (wrapped) {
      if (state.round >= MAX_ROUNDS) {
        finishByNetWorth(state, `第 ${MAX_ROUNDS} 轮全部行动完毕。`);
        return;
      }
      state.round += 1;
      syncMapPhase(state);
      tickStocks(state, false);
      for (const p of alive(state)) {
        if (p.loan > 0) {
          const interest = Math.round(p.loan * LOAN_INTEREST);
          p.loan += interest;
          log(state, `${p.name} 高利贷利息 ${money(interest)}，负债 ${money(p.loan)}。`);
          if (p.loan > LOAN_MAX * 1.8) {
            charge(state, p, p.loan, "高利贷到期强制清算", null);
            p.loan = 0;
          }
        }
      }
      if (state.phase !== "playing") return;
      if (currentPlayer(state)?.bankrupt) {
        const skipped = nextAliveIndex(state, state.turnIndex);
        if (skipped === null) return;
        state.turnIndex = skipped;
      }
      if (lotterySalesOpen(state.round)) drawLottery(state);
      if (state.event) {
        state.event.roundsLeft -= 1;
        if (state.event.roundsLeft <= 0) {
          if (state.event.id === "boom") state.landmarkTollMult = 1;
          state.event = null;
        }
      }
      log(state, `—— 第 ${state.round} 轮 ——`);
      if (state.round === STOCK_MARKET_UNLOCK_ROUND) announceStockMarketUnlock(state);
    }
    beginTurn(state);
  } finally {
    const nextDepth = (advanceTurnDepth.get(state) ?? 1) - 1;
    if (nextDepth <= 0) advanceTurnDepth.delete(state);
    else advanceTurnDepth.set(state, nextDepth);
  }
}

function beginTurn(state: GameState) {
  const p = currentPlayer(state);
  if (!p || state.phase !== "playing") return;
  if (p.bankrupt) {
    advanceTurn(state);
    return;
  }
  state.upgradedThisTurn = false;
  resetBlackMarketBuy(state);
  resetRailTransferFlags(state);
  const expired = clearTurnScopedCommerceBuffs(p);
  if (expired.length) {
    log(state, `${p.name} 的商业风云时效结束：${expired.join("、")}。`);
  }
  maybeAutoSkipLottery(state, p);
  if (p.hospitalTurns > 0) {
    p.hospitalTurns -= 1;
    log(state, `${p.name} 在医院躺平，剩余 ${p.hospitalTurns} 回合。`);
    advanceTurn(state);
    return;
  }
  if (p.hotelTurns > 0) {
    p.hotelTurns -= 1;
    log(state, `${p.name} 还在酒店/客栈留宿，本回合跳过。`);
    advanceTurn(state);
    return;
  }
  maybeAutoSkipLottery(state, p);
  if (p.jailTurns > 0) {
    log(state, `${p.name} 在监狱，本回合摇骰子出狱（剩余 ${p.jailTurns} 次机会）。掷出双数即可出狱，也可交 ¥${JAIL_BAIL} 保释金。`);
    state.turnPhase = "preRoll";
    return;
  }
  if (p.stayOnTile) {
    p.stayOnTile = false;
    log(state, `${p.name} 被停留卡钉在原地，再次触发当前格！`);
    resolveLanding(state, p, false);
    return;
  }
  state.turnPhase = "preRoll";
}

export function moveAlong(state: GameState, p: PlayerState, steps: number): { path: number[]; stoppedByBlock: boolean } {
  syncMapPhase(state);
  const ids = activeTileIdsOf(state);
  const path: number[] = [];
  let stoppedByBlock = false;
  let pos = p.position;
  const dir: 1 | -1 = steps >= 0 ? 1 : -1;
  const total = Math.abs(steps);
  for (let i = 0; i < total; i++) {
    pos = nextActiveTileId(ids, pos, dir);
    path.push(pos);
    if (dir > 0 && pos === 0) {
      const salary = currentPassStartSalary(state);
      credit(p, salary, state, { reason: "起点工资", tileId: 0 });
      log(state, `${p.name} 经过起点，领取薪水 ${money(salary)}。`);
      noteAction(state, {
        kind: "fee",
        actorId: p.id,
        actorName: p.name,
        targetId: null,
        targetName: null,
        tileId: 0,
        tileName: tileById(0).name,
        cardId: null,
        cardName: null,
        amount: salary,
        title: "经过起点",
        text: `${actorLabel(p)} 经过起点，领取薪水 ${yuan(salary)}。`,
        deltas: [{ playerId: p.id, amount: salary, tileId: 0, reason: "起点工资" }],
      });
    }
  }
  p.position = pos;
  return { path, stoppedByBlock };
}

function rejectInactiveTile(state: GameState, tileId: number): string | null {
  if (!Number.isInteger(tileId) || tileId < 0 || tileId >= BOARD_SIZE) return "无效格子";
  if (!isTileIdActive(state, tileId)) return "该城市尚未解锁，不能作为目标";
  return null;
}

function resolveChance(state: GameState, p: PlayerState): CardId[] {
  const roll = Math.random();
  if (roll < 0.28) {
    const drawn = giveCard(p, 1);
    log(state, `${p.name} 奇遇摸到一张道具卡：${CARDS[drawn[0]!].name}。`);
    return drawn;
  }
  if (roll < 0.48) {
    const gain = randInt(600, 1800);
    credit(p, gain, state, { reason: "命运奇遇", detail: "红包" });
    log(state, `${p.name} 捡到红包 ${money(gain)}。`);
    return [];
  }
  if (roll < 0.62) {
    charge(state, p, randInt(400, 1200), "奇遇破财", null);
    return [];
  }
  if (roll < 0.74) {
    p.position = 0;
    const salary = currentPassStartSalary(state);
    credit(p, salary, state, { reason: "起点工资", detail: "奇遇送回起点" });
    log(state, `${p.name} 被奇遇送回起点并领薪 ${money(salary)}。`);
    return [];
  }
  if (roll < 0.86) {
    const drawn = giveCard(p, 2);
    log(state, `${p.name} 奇遇连抽两张道具卡！`);
    return drawn;
  }
  p.commerce.upgradeDiscount = true;
  log(state, `${p.name} 抽到装修优惠券，立即获得 500 元，且下次升级房产半价。`);
  credit(p, 500, state, { reason: "命运奇遇", detail: "装修优惠券" });
  return [];
}

function noteCommerceAction(
  state: GameState,
  p: PlayerState,
  title: string,
  text: string,
  amount = 0,
  tileId: number | null = p.position,
) {
  noteAction(state, {
    kind: "event",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId,
    tileName: tileId !== null ? tileById(tileId).name : "商业风云",
    cardId: null,
    cardName: null,
    amount,
    title,
    text,
    fx: "commerceEvent",
    fxTitle: title,
    fxText: text,
    eventName: title.replace(/^商业风云 · /, ""),
  });
}

function applyCommerceEvent(state: GameState, p: PlayerState, ev: CommerceEventDef, die: number): "pending" | "done" | "bankrupt" {
  const poolName = ev.pool === "crisis" ? "商业危机" : "商业机遇";
  const header = `${p.name} 商业风云事件骰 ${die} → ${poolName}池，抽中「${ev.name}」。`;
  log(state, header);
  banner(state, { title: `商业风云 · ${ev.name}`, text: `${header}${ev.desc}`, tone: "event" });

  if (ev.id === "influencer") {
    const props = activePropertiesOf(state, p.id);
    if (!props.length) {
      const text = `${header}但当前没有未抵押房产，事件取消。`;
      log(state, text);
      noteCommerceAction(state, p, `商业风云 · ${ev.name}`, text);
      return "done";
    }
    state.pending = { type: "commerceSelect", eventId: "influencer", tileIds: props.map((rt) => rt.id) };
    state.turnPhase = "awaitCommerceSelect";
    const text = `${actorLabel(p)} 抽中「网红探店」，请选择 1 处自己未抵押的房产，使其过路费 +25% 直到下回合开始前。`;
    noteCommerceAction(state, p, "商业风云 · 网红探店", text);
    return "pending";
  }

  if (ev.id === "subsidy") {
    credit(p, COMMERCE_SUBSIDY, state, { reason: "商业补贴" });
    const text = `${actorLabel(p)} 抽中「商业补贴」，立即获得 ${yuan(COMMERCE_SUBSIDY)}。`;
    log(state, `${p.name} 获得商业补贴 ${money(COMMERCE_SUBSIDY)}。`);
    noteCommerceAction(state, p, "商业风云 · 商业补贴", text, COMMERCE_SUBSIDY);
    return "done";
  }

  if (ev.id === "celebrity") {
    const nights = activeNightmarketsOf(state, p.id);
    if (!nights.length) {
      const text = `${header}但当前没有未抵押的夜市游乐场，事件取消。`;
      log(state, text);
      noteCommerceAction(state, p, `商业风云 · ${ev.name}`, text);
      return "done";
    }
    p.commerce.nightmarketBoost = true;
    const names = nights.map((rt) => tileById(rt.id).name).join("、");
    const text = `${actorLabel(p)} 抽中「明星代言」，${names} 过路费 +20%，持续到 ${p.name} 下回合开始前。`;
    noteCommerceAction(state, p, "商业风云 · 明星代言", text);
    return "done";
  }

  if (ev.id === "renovation") {
    p.commerce.upgradeDiscount = true;
    const text = `${actorLabel(p)} 抽中「装修优惠」，下一次成功升级房产半价。`;
    noteCommerceAction(state, p, "商业风云 · 装修优惠", text);
    return "done";
  }

  if (ev.id === "taxrefund") {
    const gain = cashPercentDelta(p.cash);
    credit(p, gain, state, { reason: "商业风云", detail: "意外退税" });
    const text = `${actorLabel(p)} 抽中「意外退税」，获得当前现金 5%（上限 ${yuan(1200)}）= ${yuan(gain)}。`;
    noteCommerceAction(state, p, "商业风云 · 意外退税", text, gain);
    return "done";
  }

  if (ev.id === "regulars") {
    p.commerce.nextRentReceiveBonus = true;
    const text = `${actorLabel(p)} 抽中「老客户回馈」，下一次实际收到的房产过路费 +30%。`;
    noteCommerceAction(state, p, "商业风云 · 老客户回馈", text);
    return "done";
  }

  if (ev.id === "secretary") {
    if (!isStockMarketUnlocked(state.round)) {
      const text = `${header}但全球股市尚未开市，事件取消。`;
      log(state, text);
      noteCommerceAction(state, p, `商业风云 · ${ev.name}`, text);
      return "done";
    }
    p.commerce.pendingForcedSell = true;
    const text = `${actorLabel(p)} 抽中「帅哥秘书的谗言」。下一次任意玩家踩中股市、行情更新后且自由交易开始前，将强制卖出其市值最高可交易持仓的 5%（至少 1 股）。`;
    noteCommerceAction(state, p, "商业风云 · 帅哥秘书的谗言", text);
    return "done";
  }

  if (ev.id === "badreview") {
    const props = activePropertiesOf(state, p.id);
    if (!props.length) {
      const text = `${header}但当前没有未抵押房产，事件取消。`;
      log(state, text);
      noteCommerceAction(state, p, `商业风云 · ${ev.name}`, text);
      return "done";
    }
    const chosen = pick(props);
    p.commerce.propertyTollMods = [
      ...p.commerce.propertyTollMods.filter((mod) => mod.tileId !== chosen.id),
      { tileId: chosen.id, mult: COMMERCE_BADREVIEW_MULT, eventId: "badreview", name: "网络差评风波" },
    ];
    const text = `${actorLabel(p)} 抽中「网络差评风波」，${tileById(chosen.id).name} 过路费 -25%，持续到 ${p.name} 下回合开始前。`;
    noteCommerceAction(state, p, "商业风云 · 网络差评风波", text, 0, chosen.id);
    return "done";
  }

  if (ev.id === "leak" || ev.id === "prcrisis") {
    const fee = ev.id === "leak" ? COMMERCE_LEAK_FEE : COMMERCE_PR_FEE;
    const reason = ev.id === "leak" ? "商铺漏水维修费" : "公关危机公关费";
    const paid = charge(state, p, fee, reason, null);
    const text = `${actorLabel(p)} 抽中「${ev.name}」，支付 ${yuan(fee)}。`;
    noteCommerceAction(state, p, `商业风云 · ${ev.name}`, paid ? text : `${text}现金不足，破产。`, fee);
    return paid ? "done" : "bankrupt";
  }

  if (ev.id === "accounting") {
    const loss = cashPercentDelta(p.cash);
    const paid = charge(state, p, loss, "财务核算失误", null);
    const text = `${actorLabel(p)} 抽中「财务核算失误」，损失当前现金 5%（上限 ${yuan(1200)}）= ${yuan(loss)}。`;
    noteCommerceAction(state, p, "商业风云 · 财务核算失误", paid ? text : `${text}现金不足，破产。`, loss);
    return paid ? "done" : "bankrupt";
  }

  if (ev.id === "sucker") {
    p.commerce.nextRentPayPenalty = true;
    const text = `${actorLabel(p)} 抽中「冤大头客户」，下一次实际支付的房产过路费 +20%。`;
    noteCommerceAction(state, p, "商业风云 · 冤大头客户", text);
    return "done";
  }

  noteCommerceAction(state, p, `商业风云 · ${ev.name}`, `${actorLabel(p)} 抽中「${ev.name}」。`);
  return "done";
}

export function resolveCommerceLanding(state: GameState, p: PlayerState, forcedDie?: number, forcedEventId?: CommerceEventId): "pending" | "done" | "bankrupt" {
  const die = forcedDie && forcedDie >= 1 && forcedDie <= 6 ? forcedDie : randInt(1, 6);
  const pool = commercePoolOfDie(die);
  const eligible = eligibleCommerceEvents(state, p, pool);
  const poolName = pool === "crisis" ? "商业危机" : "商业机遇";
  log(state, `${p.name} 踩中商业风云，个人事件骰 ${die}（仅用于抽事件，不移动棋子）→ ${poolName}池。`);
  if (!eligible.length) {
    const text = `${p.name} 的${poolName}池当前没有可触发事件。`;
    log(state, text);
    banner(state, { title: "商业风云", text, tone: "event" });
    noteCommerceAction(state, p, "商业风云", text);
    return "done";
  }
  const forced = forcedEventId ? eligible.find((ev) => ev.id === forcedEventId) : undefined;
  const drawn = forced ?? pick(eligible);
  return applyCommerceEvent(state, p, drawn, die);
}

export function applyCommerceEventById(state: GameState, playerId: string, eventId: CommerceEventId, die = 4): "pending" | "done" | "bankrupt" | string {
  const p = playerById(state, playerId);
  if (!p) return "玩家不存在";
  const ev = COMMERCE_EVENT_BY_ID[eventId];
  if (!ev) return "未知商业风云事件";
  return applyCommerceEvent(state, p, ev, die);
}

function canUpgradeHere(state: GameState, p: PlayerState, tileId: number): boolean {
  const def = tileById(tileId);
  const rt = state.tiles[tileId];
  return Boolean(
    (def.kind === "city" || def.kind === "rail") &&
      rt &&
      p.position === tileId &&
      rt.ownerId === p.id &&
      !rt.mortgaged &&
      rt.level < MAX_BUILDING_LEVEL &&
      !state.upgradedThisTurn,
  );
}

function offerHomeUpgrade(state: GameState, p: PlayerState, tileId: number) {
  const def = tileById(tileId);
  const rt = state.tiles[tileId]!;
  if (def.kind === "rail") {
    const cost = railUpgradeCost(rt.level);
    state.pending = { type: "upgrade", tileId, cost, fromLevel: rt.level, toLevel: rt.level + 1 };
    state.turnPhase = "awaitUpgrade";
    log(state, `${p.name} 回到自家 ${def.name}（Lv${rt.level}），可花 ${money(cost)} 升级到 Lv${rt.level + 1}。`);
    return;
  }
  if (rt.level <= 0) {
    state.pending = { type: "build", tileId };
    state.turnPhase = "awaitBuild";
    log(state, `${p.name} 回到自家 ${def.name}，可以选择房产类型开工。`);
    return;
  }
  const baseCost = buildCost(rt.level + 1, rt.propertyType ?? "signature", def.name);
  const cost = discountedUpgradeCost(baseCost, Boolean(p.commerce?.upgradeDiscount));
  state.pending = { type: "upgrade", tileId, cost, fromLevel: rt.level, toLevel: rt.level + 1 };
  state.turnPhase = "awaitUpgrade";
  const discountNote = cost !== baseCost ? `（装修优惠半价，原价 ${money(baseCost)}）` : "";
  log(state, `${p.name} 回到自家 ${def.name}（Lv${rt.level}），可花 ${money(cost)} 升级到 Lv${rt.level + 1}${discountNote}。`);
}

function resolveLanding(state: GameState, p: PlayerState, fromMove: boolean) {
  resolveLandingOnTile(state, p, fromMove);
  advanceIfCurrentBankrupt(state);
}

function resolveLandingOnTile(state: GameState, p: PlayerState, fromMove: boolean) {
  if (p.bankrupt || state.phase !== "playing") return;
  resetDeltas(state);
  const pos = p.position;
  const def = tileById(pos);
  const rt = state.tiles[pos]!;
  if (fromMove && def.kind === "rail") state.railLandedByMove = true;
  focusTile(state, pos);
  let kind: ActionKind = "land";
  let title = `${actorLabel(p)} 踩中 ${def.name}`;
  let text = `${actorLabel(p)} 来到 ${def.name}。`;
  let targetId: string | null = null;
  let targetName: string | null = null;
  let amount = 0;
  let drawnCards: CardId[] = [];
  let landedSwan = false;
  let landedMarket = false;
  let landedCommerce = false;

  if (rt.trap === "bomb") {
    rt.trap = null;
    const owner = rt.trapOwnerId ? playerById(state, rt.trapOwnerId) : null;
    rt.trapOwnerId = null;
    const boom = randInt(800, 1800);
    charge(state, p, boom, "踩中地雷爆金币", owner && !owner.bankrupt ? owner : null);
    banner(state, { title: "地雷引爆", text: `${p.name} 踩雷，炸进医院还爆了 ${money(boom)}！`, tone: "sabotage" });
    sendHospital(state, p, "踩中地雷");
    noteAction(state, {
      kind: "fee",
      actorId: p.id,
      actorName: p.name,
      targetId: owner?.id ?? null,
      targetName: owner?.name ?? null,
      tileId: pos,
      tileName: def.name,
      cardId: "bomb",
      cardName: "地雷卡",
      amount: boom,
      title: "地雷引爆",
      text: `${actorLabel(p)} 踩中 ${def.name} 的地雷，-${yuan(boom)}${owner ? `，${actorLabel(owner)} +${yuan(boom)}` : ""}，并送进医院。`,
    });
    state.turnPhase = "postRoll";
    refreshNetWorth(state);
    maybeAutoEndTurn(state);
    return;
  }

  switch (def.kind) {
    case "start":
      credit(p, 800, state, { reason: "起点工资", detail: "停在起点", tileId: 0 });
      log(state, `${p.name} 停在起点，额外领取 ${money(800)}。`);
      title = "停在起点";
      text = `${actorLabel(p)} 停在起点，额外领取 ${yuan(800)}。`;
      amount = 800;
      break;
    case "city": {
      if (!rt.ownerId) {
        state.pending = { type: "buy", tileId: pos, price: def.price! };
        state.turnPhase = "awaitBuy";
        log(state, `${p.name} 抵达 ${def.name}，可以 ${money(def.price!)} 买下。`);
        noteAction(state, {
          kind: "land",
          actorId: p.id,
          actorName: p.name,
          targetId: null,
          targetName: null,
          tileId: pos,
          tileName: def.name,
          cardId: null,
          cardName: null,
          amount: def.price ?? 0,
          title: "踩中空地",
          text: `${actorLabel(p)} 踩中空地 ${def.name}，可以 ${yuan(def.price ?? 0)} 买下。`,
        });
        refreshNetWorth(state);
        return;
      }
      if (rt.ownerId !== p.id) {
        const owner = playerById(state, rt.ownerId);
        const result = computeCityToll(state, pos, p, true);
        const adjusted = applyCommerceTollAdjustments(state, pos, p, result.toll);
        const toll = adjusted.toll;
        const tollNote = [result.note, ...adjusted.notes].filter(Boolean).join(" · ");
        if (owner && toll > 0) {
          const label = propertyLabel(rt.propertyType, def.name, rt.level);
          const ok = charge(
            state,
            p,
            toll,
            `踩中 ${owner.name} 的 ${def.name}·${label}（Lv${rt.level}${tollNote ? "，" + tollNote : ""}）`,
            owner,
          );
          if (ok) {
            if (adjusted.consumeReceiveBonus) owner.commerce.nextRentReceiveBonus = false;
            if (adjusted.consumePayPenalty) p.commerce.nextRentPayPenalty = false;
          }
          kind = "rent";
          targetId = owner.id;
          targetName = owner.name;
          amount = toll;
          title = result.critMult ? `过路费结算 · 夜市暴击 ×${result.critMult.toFixed(1)}` : "过路费结算";
          text = `${actorLabel(p)} 踩中 ${actorLabel(owner)} ${def.name}·${label} (Lv${rt.level})，支付过路费 ${yuan(toll)}${result.critMult ? `（夜市暴击 ×${result.critMult.toFixed(1)}）` : ""}${tollNote ? `（${tollNote}）` : ""}${result.skipTurn ? "，并留宿跳过 1 回合" : ""}。`;
          if (!ok) {
            noteAction(state, {
              kind,
              actorId: p.id,
              actorName: p.name,
              targetId,
              targetName,
              tileId: pos,
              tileName: def.name,
              cardId: null,
              cardName: null,
              amount,
              title: "过路费不足 · 破产",
              text: `${actorLabel(p)} 踩中 ${actorLabel(owner)} 的 ${def.name}，应付 ${yuan(toll)}，现金不足破产。`,
            });
            refreshNetWorth(state);
            return;
          }
          if (result.skipTurn) {
            p.hotelTurns = Math.max(p.hotelTurns, 1);
            log(state, `${p.name} 被留宿，下回合跳过。`);
            banner(state, { title: "留宿通知", text: `${p.name} 在 ${def.name} 被留下住一晚！`, tone: "event" });
          }
          if (toll >= 6000) {
            banner(state, { title: "天价过路费", text: `${p.name} 在 ${def.name} 被收走 ${money(toll)}！`, tone: "event" });
          }
        }
      } else {
        log(state, `${p.name} 回到自己的 ${def.name}。`);
        title = "回到自家地";
        text = `${actorLabel(p)} 回到自己的 ${def.name}${rt.level > 0 ? ` (Lv${rt.level})` : "（空地地契）"}。`;
      }
      break;
    }
    case "rail": {
      const price = assetBasePrice(pos);
      if (!rt.ownerId) {
        state.pending = { type: "buy", tileId: pos, price };
        state.turnPhase = "awaitBuy";
        log(state, `${p.name} 抵达 ${def.name}，可以 ${money(price)} 买下高铁枢纽。`);
        noteAction(state, {
          kind: "land",
          actorId: p.id,
          actorName: p.name,
          targetId: null,
          targetName: null,
          tileId: pos,
          tileName: def.name,
          cardId: null,
          cardName: null,
          amount: price,
          title: "踩中空枢纽",
          text: `${actorLabel(p)} 抵达 ${def.name}，可以 ${yuan(price)} 买下高铁枢纽。`,
        });
        refreshNetWorth(state);
        return;
      }
      if (rt.ownerId !== p.id) {
        const owner = playerById(state, rt.ownerId)!;
        if (rt.mortgaged) {
          text = `${actorLabel(p)} 抵达 ${actorLabel(owner)} 已抵押的 ${def.name}，无需支付过路费。`;
          log(state, `${p.name} 抵达已抵押的 ${def.name}，过路费 ¥0。`);
        } else {
          const toll = railToll(state, owner.id, pos);
          const travelNote = state.event?.id === "travel" ? "（含黄金周出行潮 ×2）" : "";
          const paid = charge(state, p, toll, `乘坐 ${owner.name} 的 ${def.name} Lv${rt.level}（拥有 ${railCount(state, owner.id)} 座枢纽）${travelNote}`, owner);
          kind = "rent";
          targetId = owner.id;
          targetName = owner.name;
          amount = toll;
          title = travelNote ? "高铁过路费 · 黄金周×2" : "高铁过路费";
          text = `${actorLabel(p)} 乘坐 ${actorLabel(owner)} 的 ${def.name} Lv${rt.level}（${railCount(state, owner.id)} 座枢纽），支付过路费 ${yuan(toll)}${travelNote}。`;
          if (!paid) {
            noteAction(state, {
              kind,
              actorId: p.id,
              actorName: p.name,
              targetId,
              targetName,
              tileId: pos,
              tileName: def.name,
              cardId: null,
              cardName: null,
              amount,
              title: "高铁过路费不足 · 破产",
              text: `${actorLabel(p)} 踩中 ${actorLabel(owner)} 的 ${def.name}，应付 ${yuan(toll)}，现金不足破产。`,
            });
            refreshNetWorth(state);
            return;
          }
        }
      } else {
        text = `${actorLabel(p)} 回到自己的 ${def.name}（Lv${rt.level}）。`;
      }
      break;
    }
    case "chance":
      drawnCards = resolveChance(state, p);
      title = "命运奇遇";
      text = drawnCards.length
        ? `${actorLabel(p)} 踩中命运奇遇，抽中 ${drawnCards.map((id) => CARDS[id].name).join("、")}。`
        : `${actorLabel(p)} 踩中命运奇遇，效果已结算。`;
      break;
    case "swan":
      applyGlobalEvent(state, p, pos);
      landedSwan = true;
      kind = "event";
      title = state.event?.name ?? "全服大事件";
      text = state.event?.text ?? `${actorLabel(p)} 踩中⚡全服大事件格。`;
      break;
    case "stock": {
      if (!isStockMarketUnlocked(state.round)) {
        title = "📈 股市尚未开市";
        text = stockMarketLockedNotice(state.round);
        log(state, text);
        break;
      }
      title = "📈 全球股市开盘！";
      text = `${actorLabel(p)} 踩中📈股市，全场行情即将刷新，所有未破产玩家进入同步交易。`;
      break;
    }
    case "sports":
      title = "⚽ 体彩竞猜";
      text = `${actorLabel(p)} 踩中⚽体彩，全场未破产玩家即将同步下注竞猜。`;
      break;
    case "lottery":
      log(state, `${p.name} 来到超级彩票站，奖池 ${money(state.lottery.jackpot)}。`);
      text = lotterySalesOpen(state.round)
        ? `${actorLabel(p)} 来到超级彩票站。逢第 3/6/9… 轮开放购买 · 1~10 选号 · 3 轮后开4个号 · 40%中奖率。当前奖池 ${yuan(state.lottery.jackpot)}。`
        : `${actorLabel(p)} 来到超级彩票站。逢第 3/6/9… 轮开放购买，3 轮后开奖 · 40%中奖率。当前奖池 ${yuan(state.lottery.jackpot)}。`;
      break;
    case "commerce": {
      landedCommerce = true;
      const outcome = resolveCommerceLanding(state, p);
      title = state.lastAction?.title ?? "商业风云";
      text = state.lastAction?.text ?? `${actorLabel(p)} 踩中商业风云。`;
      if (outcome === "pending" || outcome === "bankrupt") {
        refreshNetWorth(state);
        return;
      }
      break;
    }
    case "market":
      drawnCards = giveCard(p, 1);
      landedMarket = true;
      log(state, `${p.name} 逛黑市，顺手摸到 ${CARDS[drawnCards[0]!].name}。`);
      title = "黑市道具店";
      text = `${actorLabel(p)} 逛黑市，摸到「${CARDS[drawnCards[0]!].name}」。`;
      break;
    case "tax": {
      const tax = Math.max(TAX_TILE_MIN, Math.round(p.cash * TAX_TILE_RATE));
      charge(state, p, tax, "税务局查账", null);
      kind = "fee";
      amount = tax;
      title = "税务局";
      text = `税务局：按现金 10% 缴税（最少 ${yuan(TAX_TILE_MIN)}），${p.name} -${yuan(tax)}。`;
      break;
    }
    case "hospital":
      log(state, `${p.name} 路过医院，进去看了看热闹。`);
      text = `${actorLabel(p)} 路过医院，只是看看热闹。`;
      break;
    case "jail":
      log(state, `${p.name} 路过监狱，只是参观。入狱后掷出双数即可出狱。`);
      text = `${actorLabel(p)} 路过监狱，只是参观。入狱后掷出双数即可出狱。`;
      break;
    case "rest": {
      const paid = charge(state, p, PARKING_FEE, "收费停车区强制停车费", null);
      banner(state, {
        title: "收费停车区",
        text: "进入收费停车区！强制缴纳停车费 ¥1,000 放行",
        tone: "event",
      });
      log(state, `${p.name} 进入收费停车区！强制缴纳停车费 ¥1,000 放行。`);
      kind = "fee";
      amount = PARKING_FEE;
      title = "收费停车区";
      text = `收费停车区：强制缴纳停车费 -${yuan(PARKING_FEE)}，${p.name} 已放行。`;
      if (!paid) {
        noteAction(state, {
          kind,
          actorId: p.id,
          actorName: p.name,
          targetId: null,
          targetName: null,
          tileId: pos,
          tileName: def.name,
          cardId: null,
          cardName: null,
          amount,
          title,
          text: `收费停车区：停车费 ${yuan(PARKING_FEE)} 不足，${p.name} 破产。`,
        });
        refreshNetWorth(state);
        return;
      }
      break;
    }
  }
  void fromMove;
  if (landedMarket) {
    state.blackMarketLandedThisTurn = true;
    state.blackMarketBuyLeft = 1;
    noteBlackMarket(state, p);
  } else if (!landedSwan && !landedCommerce) {
    noteAction(state, {
      kind,
      actorId: p.id,
      actorName: p.name,
      targetId,
      targetName,
      tileId: pos,
      tileName: def.name,
      cardId: drawnCards[0] ?? null,
      cardName: drawnCards[0] ? CARDS[drawnCards[0]].name : null,
      amount,
      title,
      text,
    });
  }
  for (const cardId of drawnCards) {
    noteCardDraw(state, p, cardId, landedMarket ? "在黑市摸到" : "抽中");
  }
  if (def.kind === "sports") {
    openSportsBet(state, p);
    refreshNetWorth(state);
    return;
  }
  if (def.kind === "stock") {
    if (!isStockMarketUnlocked(state.round)) {
      finishTurnAfterLanding(state, p);
      return;
    }
    openGlobalStockMarket(state, p);
    const wave = stockWaveText(state);
    noteAction(state, {
      kind: "event",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId: pos,
      tileName: def.name,
      cardId: null,
      cardName: null,
      amount: 0,
      title: "📈 全球股市开盘！",
      text: `${actorLabel(p)} 踩中📈股市，行情立刻涨跌：${wave}。全员进入同步交易。`,
    });
    refreshNetWorth(state);
    return;
  }
  if ((def.kind === "city" || def.kind === "rail") && canUpgradeHere(state, p, pos)) {
    offerHomeUpgrade(state, p, pos);
    refreshNetWorth(state);
    return;
  }
  finishTurnAfterLanding(state, p);
}

export function startGame(state: GameState): string | null {
  if (state.phase !== "lobby") return "对局已开始";
  if (state.players.length < MIN_PLAYERS) return `至少需要 ${MIN_PLAYERS} 名玩家才能开始`;
  if (state.players.length > MAX_PLAYERS) return `最多 ${MAX_PLAYERS} 名玩家`;
  state.phase = "playing";
  state.round = 1;
  state.startingPlayerCount = state.players.length;
  syncMapPhase(state);
  state.turnIndex = 0;
  state.winnerId = null;
  state.upgradedThisTurn = false;
  resetBlackMarketBuy(state);
  resetRailTransferFlags(state);
  state.cashFlows = [];
  for (const p of state.players) {
    p.cash = STARTING_CASH;
    p.position = 0;
    p.cards = [];
    giveCard(p, STARTING_CARDS);
    p.hospitalTurns = 0;
    p.jailTurns = 0;
    p.bankrupt = false;
    p.stocks = emptyHoldings();
    p.loan = 0;
    p.scapegoat = false;
    p.scapegoatTargetId = null;
    p.commerce = emptyCommerceBuffs();
    p.stayOnTile = false;
    p.hotelTurns = 0;
    p.doublesCount = 0;
    p.lotteryPromptedRound = 0;
    p.stockRealizedPnl = 0;
    p.stockNetPnl = 0;
    p.color = avatarColorOf(p.avatar) || p.color || playerColorOf(p.seat);
  }
  state.stockGodId = null;
  state.stockGodPnl = 0;
  state.stockTickSeq = 0;
  state.stockHypeAt = {};
  state.stockMarket = null;
  state.tiles = TILES.map((t) => blankTile(t.id));
  state.stocks = initialStocks();
  state.marketHistory = initialMarketHistory();
  state.lottery = {
    jackpot: LOTTERY_BASE_JACKPOT,
    tickets: [],
    nextDrawRound: LOTTERY_DRAW_EVERY,
    lastWinnerId: null,
    lastWinnerIds: [],
    lastNumber: null,
    lastWinningNumbers: [],
    lastPrize: 0,
  };
  state.lastAction = null;
  state.actionFeed = [];
  state.lotteryHistory = [];
  log(state, "对局开始！暴富还是破产，一夜之间见分晓。");
  banner(state, { title: "开局大吉", text: `${state.players.length} 位玩家就位，骰子已经饥渴难耐！`, tone: "info" });
  state.sportsBet = null;
  state.focusTileId = 0;
  state.focusTileAt = Date.now();
  refreshNetWorth(state);
  beginTurn(state);
  return null;
}

function requireTurn(state: GameState, playerId: string): PlayerState | string {
  if (state.phase !== "playing") return "对局未开始";
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const p = currentPlayer(state);
  if (!p || p.id !== playerId) return "还没轮到你";
  if (p.bankrupt) return "你已破产";
  return p;
}

export function actionRoll(state: GameState, playerId: string): string | null {
  syncMapPhase(state);
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "preRoll") return "现在不能掷骰";
  markLotteryPrompted(p, state.round);
  let d1 = randInt(1, 6);
  let d2 = randInt(1, 6);
  if (state.remoteDice) {
    d1 = state.remoteDice;
    d2 = 0;
    state.remoteDice = null;
    log(state, `${p.name} 使用遥控骰子，掷出 ${d1} 点！`);
  }
  state.dice = [d1, d2];
  const steps = d1 + d2;
  const doubles = d2 !== 0 && d1 === d2;

  if (p.jailTurns > 0) {
    const evenRoll = steps % 2 === 0;
    if (evenRoll) {
      p.jailTurns = 0;
      log(state, `${p.name} 掷出双数 ${d1}${d2 ? `+${d2}` : ""} = ${steps}，摇骰子出狱成功！`);
      banner(state, { title: "摇骰子出狱", text: `${p.name} 掷出双数，离开监狱！`, tone: "info" });
    } else {
      p.jailTurns -= 1;
      if (p.jailTurns > 0) {
        log(state, `${p.name} 未掷出双数，继续留在监狱，还剩 ${p.jailTurns} 次摇骰机会。`);
        banner(state, { title: "监狱", text: `${p.name} 摇骰子出狱失败，继续服刑。掷出双数即可出狱。`, tone: "event" });
        state.turnPhase = "postRoll";
        refreshNetWorth(state);
        maybeAutoEndTurn(state);
        return null;
      }
      p.jailTurns = 0;
      log(state, `${p.name} 服刑期满，按本次点数 ${steps} 离开监狱。`);
      banner(state, { title: "服刑期满", text: `${p.name} 满 ${JAIL_TURNS} 轮自动出狱，按点数前进。`, tone: "info" });
    }
  }

  const from = p.position;
  const { path } = moveAlong(state, p, steps);
  state.lastMove = { playerId: p.id, from, to: p.position, path };
  log(state, `${p.name} 掷出 ${d1}${d2 ? `+${d2}` : ""} = ${steps} 点，来到 ${tileById(p.position).name}。`);
  resolveLanding(state, p, true);
  return null;
}

export function debugLandOnSports(state: GameState, playerId: string): string | null {
  if (process.env.DAFUWENG_TEST !== "1") return "未知操作";
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "preRoll") return "现在不能落地体彩";
  const sportsId = SPORTS_TILE_IDS.find((id) => isTileIdActive(state, id));
  if (sportsId === undefined) return "本局没有体彩格";
  markLotteryPrompted(p, state.round);
  const from = p.position;
  p.position = sportsId;
  state.dice = [1, 1];
  state.lastMove = { playerId: p.id, from, to: sportsId, path: [sportsId] };
  log(state, `${p.name} 测试落地⚽体彩。`);
  resolveLanding(state, p, true);
  return null;
}

export function debugPrepareRound(state: GameState, round: number): string | null {
  if (process.env.DAFUWENG_TEST !== "1") return "未知操作";
  if (state.phase !== "playing") return "对局未开始";
  const next = Math.max(1, Math.min(MAX_ROUNDS, Math.floor(Number(round) || 1)));
  state.round = next;
  syncMapPhase(state);
  state.turnIndex = 0;
  state.pending = null;
  state.dice = null;
  state.lastMove = null;
  state.sportsBet = null;
  state.stockMarket = null;
  state.upgradedThisTurn = false;
  for (const p of state.players) {
    p.hospitalTurns = 0;
    p.jailTurns = 0;
    p.hotelTurns = 0;
    p.stayOnTile = false;
    p.lotteryPromptedRound = lotterySalesOpen(state.round) ? 0 : state.round;
  }
  if (lotterySalesOpen(state.round) && !state.lotteryHistory.some((draw) => draw.round === state.round)) {
    drawLottery(state);
  }
  if (state.round === STOCK_MARKET_UNLOCK_ROUND) announceStockMarketUnlock(state);
  beginTurn(state);
  refreshNetWorth(state);
  return null;
}

export function debugLandOnTile(state: GameState, playerId: string, tileId: number): string | null {
  if (process.env.DAFUWENG_TEST !== "1") return "未知操作";
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "preRoll") return "现在不能指定落点";
  if (!Number.isInteger(tileId) || !isTileIdActive(state, tileId)) return "该格子当前不可用";
  markLotteryPrompted(p, state.round);
  const from = p.position;
  p.position = tileId;
  state.dice = [1, 1];
  state.lastMove = { playerId: p.id, from, to: tileId, path: [tileId] };
  log(state, `${p.name} 测试落地 ${tileById(tileId).name}。`);
  resolveLanding(state, p, true);
  return null;
}

export function actionBuy(state: GameState, playerId: string, accept: boolean): string | null {
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "awaitBuy" || !state.pending || state.pending.type !== "buy") return "现在不能购买";
  const { tileId, price } = state.pending;
  const inactive = rejectInactiveTile(state, tileId);
  if (inactive) return inactive;
  const def = tileById(tileId);
  if (accept) {
    if (p.cash < price) return "现金不足";
    resetDeltas(state);
    debit(state, p, price, { reason: "买地", detail: def.name, tileId });
    state.tiles[tileId]!.ownerId = p.id;
    state.tiles[tileId]!.level = 0;
    state.tiles[tileId]!.propertyType = null;
    log(state, `${p.name} 买下了 ${def.name}，花费 ${money(price)}。`);
    focusTile(state, tileId);
    noteAction(state, {
      kind: "buy",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId,
      tileName: def.name,
      cardId: null,
      cardName: null,
      amount: price,
      title: "买下地产",
      text: `${actorLabel(p)} 买下 ${def.name}，花费 ${yuan(price)}。`,
    });
    if (def.kind === "city") {
      const cheapest = Math.min(
        ...PROPERTY_TYPES.map((pt) => discountedUpgradeCost(buildCost(1, pt.id, def.name), Boolean(p.commerce?.upgradeDiscount))),
      );
      if (p.cash >= cheapest) {
        state.pending = { type: "build", tileId };
        state.turnPhase = "awaitBuild";
        log(state, `${p.name} 首次买下 ${def.name}，可立刻选择盖 1 级建筑，或先留空地。`);
        refreshNetWorth(state);
        return null;
      }
      log(state, `${p.name} 现金不够盖 1 级建筑，先留下 ${def.name} 空地地契。`);
    }
    if (def.kind === "rail" && canUpgradeHere(state, p, tileId)) {
      offerHomeUpgrade(state, p, tileId);
      refreshNetWorth(state);
      return null;
    }
  } else {
    log(state, `${p.name} 放弃购买 ${def.name}。`);
    noteAction(state, {
      kind: "buy",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId,
      tileName: def.name,
      cardId: null,
      cardName: null,
      amount: 0,
      title: "放弃购买",
      text: `${actorLabel(p)} 放弃购买 ${def.name}。`,
      deltas: [],
    });
  }
  finishTurnAfterLanding(state, p);
  return null;
}

export function actionSkipBuild(state: GameState, playerId: string): string | null {
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "awaitBuild") return "现在不用选择建筑";
  log(state, `${p.name} 先拿地，暂不盖楼。`);
  const skipTileId = state.pending?.type === "build" ? state.pending.tileId : p.position;
  noteAction(state, {
    kind: "build",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: skipTileId,
    tileName: tileById(skipTileId).name,
    cardId: null,
    cardName: null,
    amount: 0,
    title: "暂不盖楼",
    text: `${actorLabel(p)} 先拿下 ${tileById(skipTileId).name}，暂不盖楼。`,
    deltas: [],
  });
  state.pending = null;
  state.turnPhase = "postRoll";
  maybeAutoEndTurn(state);
  return null;
}

export function actionUpgrade(state: GameState, playerId: string, tileId: number, propertyType?: PropertyKind): string | null {
  if (state.phase !== "playing") return "对局未开始";
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const actor = playerById(state, playerId);
  if (!actor || actor.bankrupt) return "你已破产";
  const current = currentPlayer(state);
  if (!current || current.id !== playerId) return "只能在自己的回合升级房产";
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.upgradedThisTurn) return "本回合已经升级过 1 次，下回合再升哦";
  if (state.turnPhase === "awaitBuy" || state.turnPhase === "awaitPay" || state.turnPhase === "awaitRailTransfer" || state.turnPhase === "awaitCommerceSelect") {
    return "请先完成当前决定";
  }
  const def = tileById(tileId);
  const rt = state.tiles[tileId];
  if (!rt || (def.kind !== "city" && def.kind !== "rail")) return "只能升级城市或高铁站";
  if (p.position !== tileId) return "只能升级当前脚下的自家地产";
  if (rt.ownerId !== p.id) return "这不是你的地";
  if (rt.mortgaged) return "抵押中无法升级";
  if (rt.level >= MAX_BUILDING_LEVEL) return "已经是地标了";
  let kind = rt.propertyType;
  if (def.kind === "city" && rt.level <= 0) {
    if (!propertyType) return "请选择房产类型";
    if (!PROPERTY_TYPES.some((pt) => pt.id === propertyType)) return "请选择房产类型";
    if (propertyType === "signature" && !signatureOf(def.name)) return "该城没有限定建筑";
    kind = propertyType;
  }
  if (def.kind === "city" && !kind) return "请选择房产类型";
  const baseCost = def.kind === "rail" ? railUpgradeCost(rt.level) : buildCost(rt.level + 1, kind!, def.name);
  const usedDiscount = def.kind === "city" && Boolean(p.commerce?.upgradeDiscount);
  const cost = discountedUpgradeCost(baseCost, usedDiscount);
  if (p.cash < cost) return "现金不足";
  resetDeltas(state);
  debit(state, p, cost, { reason: rt.level <= 0 ? "升级" : "升级", detail: def.name, tileId });
  if (def.kind === "city") rt.propertyType = kind;
  rt.level += 1;
  state.upgradedThisTurn = true;
  if (usedDiscount) p.commerce.upgradeDiscount = false;
  const discountNote = usedDiscount ? `（装修优惠半价，原价 ${money(baseCost)}）` : "";
  const builtLabel = def.kind === "rail" ? `${def.name} Lv${rt.level}` : `${propertyLabel(kind, def.name, rt.level)}（Lv${rt.level}）`;
  log(state, `${p.name} 在 ${def.name} ${def.kind === "rail" ? "升级高铁站" : "建成"} ${builtLabel}，花费 ${money(cost)}${discountNote}。`);
  focusTile(state, tileId);
  noteAction(state, {
    kind: rt.level === 1 && def.kind === "city" ? "build" : "upgrade",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId,
    tileName: def.name,
    cardId: null,
    cardName: null,
    amount: cost,
    title: def.kind === "rail" ? "升级高铁站" : rt.level === 1 ? "开工建造" : "升级房产",
    text: `${actorLabel(p)} 在 ${def.name} ${def.kind === "rail" ? "升级" : rt.level === 1 ? "建成" : "升级"} ${builtLabel}，花费 ${yuan(cost)}${usedDiscount ? "（装修优惠半价）" : ""}。`,
  });
  if (state.turnPhase === "awaitBuild" || state.turnPhase === "awaitUpgrade") {
    state.pending = null;
    if (def.kind === "rail") {
      finishTurnAfterLanding(state, p);
    } else {
      state.turnPhase = "postRoll";
      maybeAutoEndTurn(state);
    }
  }
  refreshNetWorth(state);
  return null;
}

export function actionSkipUpgrade(state: GameState, playerId: string): string | null {
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "awaitUpgrade") return "现在不用决定升级";
  const skipTileId = state.pending?.type === "upgrade" ? state.pending.tileId : p.position;
  log(state, `${p.name} 暂不升级 ${tileById(skipTileId).name}。`);
  noteAction(state, {
    kind: "upgrade",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: skipTileId,
    tileName: tileById(skipTileId).name,
    cardId: null,
    cardName: null,
    amount: 0,
    title: "暂不升级",
    text: `${actorLabel(p)} 暂不升级 ${tileById(skipTileId).name}。`,
    deltas: [],
  });
  state.pending = null;
  if (tileById(skipTileId).kind === "rail") {
    finishTurnAfterLanding(state, p);
  } else {
    state.turnPhase = "postRoll";
    maybeAutoEndTurn(state);
  }
  return null;
}

export function actionRailTransfer(state: GameState, playerId: string, destTileId: number | null): string | null {
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "awaitRailTransfer" || !state.pending || state.pending.type !== "railTransfer") {
    return "现在不能换乘";
  }
  if (state.railTransferUsedThisTurn) return "本回合已经换乘过";
  const fromTileId = state.pending.fromTileId;
  if (p.position !== fromTileId) return "只能从当前高铁站换乘";
  if (destTileId === null || destTileId === fromTileId) {
    log(state, `${p.name} 留在 ${tileById(fromTileId).name}。`);
    noteAction(state, {
      kind: "land",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId: fromTileId,
      tileName: tileById(fromTileId).name,
      cardId: null,
      cardName: null,
      amount: 0,
      title: "留在当前车站",
      text: `${actorLabel(p)} 选择留在 ${tileById(fromTileId).name}。`,
    });
    state.pending = null;
    state.turnPhase = "postRoll";
    refreshNetWorth(state);
    maybeAutoEndTurn(state);
    return null;
  }
  if (!state.pending.destinations.includes(destTileId) || tileById(destTileId).kind !== "rail") {
    return "只能换乘到另一座高铁站";
  }
  state.railTransferUsedThisTurn = true;
  state.railLandedByMove = false;
  const from = p.position;
  p.position = destTileId;
  state.lastMove = { playerId: p.id, from, to: destTileId, path: [destTileId] };
  log(state, `${p.name} 乘坐高铁从 ${tileById(from).name} 直达 ${tileById(destTileId).name}，不经过中间格，也不领取起点薪水。`);
  noteAction(state, {
    kind: "land",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: destTileId,
    tileName: tileById(destTileId).name,
    cardId: null,
    cardName: null,
    amount: 0,
    title: "高铁换乘",
    text: `${actorLabel(p)} 从 ${tileById(from).name} 换乘直达 ${tileById(destTileId).name}。`,
  });
  resolveLanding(state, p, false);
  return null;
}

export function actionCommerceSelect(state: GameState, playerId: string, tileId: number): string | null {
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "awaitCommerceSelect" || !state.pending || state.pending.type !== "commerceSelect") {
    return "现在不用选择商业风云房产";
  }
  if (!state.pending.tileIds.includes(tileId)) return "请选择自己未抵押的房产";
  const inactiveCommerce = rejectInactiveTile(state, tileId);
  if (inactiveCommerce) return inactiveCommerce;
  const rt = state.tiles[tileId];
  if (!rt || rt.ownerId !== p.id || rt.mortgaged || tileById(tileId).kind !== "city") {
    return "请选择自己未抵押的房产";
  }
  p.commerce.propertyTollMods = [
    ...p.commerce.propertyTollMods.filter((mod) => mod.tileId !== tileId),
    { tileId, mult: COMMERCE_INFLUENCER_MULT, eventId: "influencer", name: "网红探店" },
  ];
  const text = `${actorLabel(p)} 选择 ${tileById(tileId).name} 接受「网红探店」，过路费 +25%，持续到 ${p.name} 下回合开始前。`;
  log(state, text);
  banner(state, { title: "网红探店", text, tone: "event" });
  noteCommerceAction(state, p, "商业风云 · 网红探店", text, 0, tileId);
  state.pending = null;
  finishTurnAfterLanding(state, p);
  return null;
}

export function actionUseCard(
  state: GameState,
  playerId: string,
  card: CardId,
  opts: { targetId?: string; tileId?: number; dice?: number; equalizeAll?: boolean },
): string | null {
  syncMapPhase(state);
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "preRoll") return "只能在掷骰前使用道具";
  const idx = p.cards.indexOf(card);
  if (idx < 0) return "你没有这张卡";
  const def = CARDS[card];
  const consume = () => {
    p.cards.splice(idx, 1);
  };

  if (card === "bomb") {
    const tileId = opts.tileId;
    if (tileId === undefined) return "请选择格子";
    const inactive = rejectInactiveTile(state, tileId);
    if (inactive) return inactive;
    const dist = activeForwardDistance(activeTileIdsOf(state), p.position, tileId);
    if (dist < 1 || dist > 8) return "只能放在前方 1–8 格";
    const rt = state.tiles[tileId]!;
    if (rt.trap) return "该格已有陷阱";
    rt.trap = "bomb";
    rt.trapOwnerId = p.id;
    consume();
    const name = tileById(tileId).name;
    log(state, `${p.name} 在 ${name} 放置了地雷！`);
    banner(state, {
      title: "地雷卡发动",
      text: `${p.name} 在 ${name} 埋下了阴招！`,
      tone: "sabotage",
    });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId,
      tileName: name,
      cardId: card,
      cardName: def.name,
      amount: 0,
      title: `${def.name}发动`,
      text: `${actorLabel(p)} 使用了「${def.name}」→ 在 ${name} 放置地雷。`,
      deltas: [],
      ...cardUseFx(p, def.name, cardUseResultLine(name, "已放置地雷")),
    });
    refreshNetWorth(state);
    return null;
  }

  if (card === "equalize") {
    consume();
    if (opts.equalizeAll) {
      const group = alive(state);
      const sum = group.reduce((s, x) => s + x.cash, 0);
      const each = Math.floor(sum / group.length);
      resetDeltas(state);
      for (const x of group) {
        const before = x.cash;
        x.cash = each;
        const delta = each - before;
        if (delta) {
          pushDelta(state, x.id, delta, {
            reason: "均贫卡",
            detail: "全场平分",
            counterpartyId: p.id,
            counterpartyName: p.name,
          });
        }
      }
      log(state, `${p.name} 打出均贫卡，全场现金平分成 ${money(each)}！`);
      banner(state, { title: "均贫卡 · 全场", text: `${p.name} 把所有人现金强行拉平！`, tone: "sabotage" });
      noteAction(state, {
        kind: "card",
        actorId: p.id,
        actorName: p.name,
        targetId: null,
        targetName: "全场",
        tileId: null,
        tileName: null,
        cardId: card,
        cardName: def.name,
        amount: each,
        title: "均贫卡 · 全场",
        text: `${actorLabel(p)} 使用了「均贫卡」→ 全场现金平分成 ${yuan(each)}。`,
        ...cardUseFx(p, def.name, cardUseResultLine("全场", `现金平分成 ${yuan(each)}`)),
      });
    } else {
      const t = opts.targetId ? playerById(state, opts.targetId) : undefined;
      if (!t || t.bankrupt || t.id === p.id) {
        p.cards.splice(idx, 0, card);
        return "请选择对手";
      }
      const beforeP = p.cash;
      const beforeT = t.cash;
      const avg = Math.floor((p.cash + t.cash) / 2);
      p.cash = avg;
      t.cash = avg;
      resetDeltas(state);
      if (avg !== beforeP) {
        pushDelta(state, p.id, avg - beforeP, {
          reason: "均贫卡",
          counterpartyId: t.id,
          counterpartyName: t.name,
        });
      }
      if (avg !== beforeT) {
        pushDelta(state, t.id, avg - beforeT, {
          reason: "均贫卡",
          counterpartyId: p.id,
          counterpartyName: p.name,
        });
      }
      log(state, `${p.name} 对 ${t.name} 使用均贫卡，双方现金变为 ${money(avg)}！`);
      banner(state, { title: "均贫卡", text: `${p.name} 拉着 ${t.name} 一起变穷/变富！`, tone: "sabotage" });
      noteAction(state, {
        kind: "card",
        actorId: p.id,
        actorName: p.name,
        targetId: t.id,
        targetName: t.name,
        tileId: null,
        tileName: null,
        cardId: card,
        cardName: def.name,
        amount: avg,
        title: "均贫卡",
        text: `${actorLabel(p)} 使用了「均贫卡」→ 对 ${actorLabel(t)}，双方现金变为 ${yuan(avg)}。`,
        ...cardUseFx(p, def.name, cardUseResultLine(t.name, `双方现金变为 ${yuan(avg)}`)),
      });
    }
    refreshNetWorth(state);
    return null;
  }

  if (card === "forcebuy") {
    const tileId = opts.tileId;
    if (tileId === undefined) return "请选择地产";
    const inactive = rejectInactiveTile(state, tileId);
    if (inactive) return inactive;
    const td = tileById(tileId);
    const rt = state.tiles[tileId]!;
    if (td.kind !== "city" && td.kind !== "rail") return "只能征收他人地产";
    if (!rt.ownerId) return "请选择对手的地产";
    if (rt.ownerId === p.id) return "不能征收自己的地产";
    const price =
      td.kind === "rail"
        ? railCurrentValue(rt.level)
        : propertyCurrentValue(td.name, tileAssetPrice(td.kind, td.price), rt.level, rt.propertyType);
    if (p.cash < price) return "现金不足，无法征地";
    const owner = playerById(state, rt.ownerId)!;
    consume();
    resetDeltas(state);
    debit(state, p, price, {
      reason: "征地",
      detail: td.name,
      tileId,
      counterpartyId: owner.id,
      counterpartyName: owner.name,
    });
    credit(owner, price, state, {
      reason: "被征地",
      detail: td.name,
      tileId,
      counterpartyId: p.id,
      counterpartyName: p.name,
    });
    rt.ownerId = p.id;
    rt.mortgaged = false;
    log(state, `${p.name} 征地收下了 ${owner.name} 的 ${td.name}，支付当前总价值 ${money(price)}！`);
    banner(state, { title: "征地卡", text: `${p.name} 按当前总价值 ${money(price)} 收购 ${td.name}，建筑原样过户！`, tone: "sabotage" });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: owner.id,
      targetName: owner.name,
      tileId,
      tileName: td.name,
      cardId: card,
      cardName: def.name,
      amount: price,
      title: "征地卡",
      text: `${actorLabel(p)} 使用了「征地卡」→ 按当前总价值 ${yuan(price)} 收购 ${actorLabel(owner)} 的 ${td.name}，建筑原样过户。${p.name} -${yuan(price)} · ${owner.name} +${yuan(price)}`,
      deltas: [
        { playerId: p.id, amount: -price, tileId, reason: "征地", detail: td.name, counterpartyId: owner.id, counterpartyName: owner.name },
        { playerId: owner.id, amount: price, tileId, reason: "被征地", detail: td.name, counterpartyId: p.id, counterpartyName: p.name },
      ],
      ...cardUseFx(p, def.name, cardUseResultLine(td.name, `已按 ${yuan(price)} 强制收购，建筑原样过户`)),
    });
    refreshNetWorth(state);
    return null;
  }

  if (card === "demolish") {
    const tileId = opts.tileId;
    if (tileId === undefined) return "请选择建筑";
    const inactive = rejectInactiveTile(state, tileId);
    if (inactive) return inactive;
    const td = tileById(tileId);
    const rt = state.tiles[tileId]!;
    if (td.kind !== "city" && td.kind !== "rail") return "只能强拆他人地产";
    if (!rt.ownerId) return "请选择对手的地产";
    if (rt.ownerId === p.id) return "不能强拆自己的地产";
    if (rt.level < 1) return "对方这里没有建筑";
    consume();
    rt.level -= 1;
    if (rt.level <= 0) rt.propertyType = null;
    log(state, `${p.name} 拆迁了 ${playerById(state, rt.ownerId)?.name} 的 ${td.name}，建筑降级！`);
    banner(state, { title: "拆迁卡", text: `${td.name} 的高楼被炸矮一截！`, tone: "sabotage" });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: rt.ownerId,
      targetName: playerById(state, rt.ownerId)?.name ?? null,
      tileId,
      tileName: td.name,
      cardId: card,
      cardName: def.name,
      amount: 0,
      title: "拆迁卡",
      text: `${actorLabel(p)} 使用了「拆迁卡」→ ${td.name} 建筑降为 Lv${rt.level}。`,
      deltas: [],
      ...cardUseFx(p, def.name, cardUseResultLine(td.name, `建筑降为 Lv${rt.level}`)),
    });
    refreshNetWorth(state);
    return null;
  }

  if (card === "tax") {
    const t = opts.targetId ? playerById(state, opts.targetId) : undefined;
    if (!t || t.bankrupt || t.id === p.id) return "请选择对手";
    consume();
    const rate = CARD_TAX_RATE;
    const tax = Math.round(t.cash * rate);
    resetDeltas(state);
    charge(state, t, tax, `被 ${p.name} 查税`, null);
    banner(state, { title: "查税卡", text: `${t.name} 被举报，上交 ${Math.round(rate * 100)}% 现金！`, tone: "sabotage" });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: t.id,
      targetName: t.name,
      tileId: null,
      tileName: null,
      cardId: card,
      cardName: def.name,
      amount: tax,
      title: "查税卡",
      text: `${actorLabel(p)} 使用了「查税卡」→ 对 ${actorLabel(t)} 征收 25% 现金税（${t.name} -${yuan(tax)}）`,
      ...cardUseFx(p, def.name, cardUseResultLine(t.name, `扣除 ${yuan(tax)}`)),
    });
    refreshNetWorth(state);
    return null;
  }

  if (card === "remote") {
    const dice = opts.dice;
    if (!dice || dice < 1 || dice > 6) return "请选择 1–6 点";
    consume();
    state.remoteDice = dice;
    log(state, `${p.name} 掏出遥控骰子，锁定 ${dice} 点。`);
    banner(state, { title: "遥控骰子", text: `${p.name} 要精准落点了！`, tone: "sabotage" });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId: null,
      tileName: null,
      cardId: card,
      cardName: def.name,
      amount: dice,
      title: "遥控骰子",
      text: `${actorLabel(p)} 使用了「遥控骰子」→ 锁定 ${dice} 点。`,
      deltas: [],
      ...cardUseFx(p, def.name, cardUseResultLine("下次掷骰", `已锁定 ${dice} 点`)),
    });
    return null;
  }

  if (card === "stay") {
    const t = opts.targetId ? playerById(state, opts.targetId) : undefined;
    if (!t || t.bankrupt || t.id === p.id) return "请选择对手";
    consume();
    t.stayOnTile = true;
    log(state, `${p.name} 对 ${t.name} 使用停留卡！`);
    banner(state, { title: "停留卡", text: `${t.name} 下回合将被钉在原地再收一次过路费！`, tone: "sabotage" });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: t.id,
      targetName: t.name,
      tileId: t.position,
      tileName: tileById(t.position).name,
      cardId: card,
      cardName: def.name,
      amount: 0,
      title: "停留卡",
      text: `${actorLabel(p)} 使用了「停留卡」→ ${actorLabel(t)} 下回合原地再触发当前格。`,
      deltas: [],
      ...cardUseFx(p, def.name, cardUseResultLine(t.name, "下回合原地再触发当前格")),
    });
    return null;
  }

  if (card === "scapegoat") {
    const t = opts.targetId ? playerById(state, opts.targetId) : undefined;
    if (!t || t.bankrupt || t.id === p.id) return "请选择对手";
    consume();
    p.scapegoat = true;
    p.scapegoatTargetId = t.id;
    log(state, `${p.name} 对 ${t.name} 使用嫁祸卡：下一次住院将转给 ${t.name}，金钱损失仍由自己承担。`);
    banner(state, { title: "嫁祸卡", text: `${p.name} 的下一次住院将转给 ${t.name}！金钱损失仍由自己承担。`, tone: "sabotage" });
    noteAction(state, {
      kind: "card",
      actorId: p.id,
      actorName: p.name,
      targetId: t.id,
      targetName: t.name,
      tileId: null,
      tileName: null,
      cardId: card,
      cardName: def.name,
      amount: 0,
      title: "嫁祸卡",
      text: `${actorLabel(p)} 使用了「嫁祸卡」→ 指定 ${actorLabel(t)}。下一次住院转给该对手，金钱损失仍由自己承担。`,
      deltas: [],
      ...cardUseFx(p, def.name, cardUseResultLine(t.name, "下一次住院转给该对手，金钱损失仍由自己承担")),
    });
    return null;
  }

  void def;
  return "未知卡牌";
}

export function actionBuyCard(state: GameState, playerId: string): string | null {
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (state.turnPhase !== "preRoll" && state.turnPhase !== "postRoll") return "现在不能逛黑市";
  if (tileById(p.position).kind !== "market" || !state.blackMarketLandedThisTurn) {
    return "只有本回合踩中黑市道具店才能买卡";
  }
  if (state.blackMarketBuyLeft <= 0) return "本次黑市落地只能买 1 张卡";
  if (p.cash < MARKET_CARD_PRICE) return "现金不足";
  resetDeltas(state);
  debit(state, p, MARKET_CARD_PRICE, { reason: "黑市买卡" });
  state.blackMarketBuyLeft = 0;
  const drawn = giveCard(p, 1);
  const cardId = drawn[0]!;
  log(state, `${p.name} 在黑市购入 ${CARDS[cardId].name}。`);
  noteCardDraw(state, p, cardId, "在黑市购入");
  if (state.lastAction) {
    state.lastAction = { ...state.lastAction, deltas: takeDeltas(state), amount: MARKET_CARD_PRICE };
    state.actionFeed = [...state.actionFeed.slice(0, -1), state.lastAction];
  }
  refreshNetWorth(state);
  maybeAutoEndTurn(state);
  return null;
}

export function actionStock(
  state: GameState,
  playerId: string,
  symbol: StockSymbol,
  shares: number,
  side: "buy" | "sell",
  leverage: boolean,
): string | null {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt) return "无法交易";
  if (state.phase !== "playing") return "对局未开始";
  if (!isStockMarketUnlocked(state.round)) return STOCK_MARKET_LOCKED_TRADE_MSG;
  if (state.stockMarket?.step === "preOpen") return "股市开盘准备中，暂不能交易";
  if (state.stockMarket?.confirmations[playerId]) return "你已确认本轮交易，不能再买卖";
  if (!canTradeStocks(state, playerId)) {
    return "全球股市未开盘，当前仅可查看行情。任意玩家踩中「📈股市」格后，全员同步交易";
  }
  const stock = state.stocks.find((s) => s.symbol === symbol);
  if (!stock) return "未知股票";
  if (stock.halted) return "该股熔断停牌";
  const qty = Math.floor(shares);
  if (qty <= 0) return "数量无效";
  const h = p.stocks[symbol];
  let realized: number | null = null;
  let sellCost = 0;
  let title = "股票交易";
  let text = "";
  resetDeltas(state);
  if (side === "buy") {
    if (leverage) {
      const cost = qty * stock.price;
      const margin = Math.ceil(cost / STOCK_LEVERAGE);
      if (p.cash < margin) return "保证金不足";
      debit(state, p, margin, { reason: "购股", detail: `${stock.name}杠杆` });
      h.marginAvgCost = weightedAvg(h.levShares, h.marginAvgCost, qty, margin / qty);
      h.levDebt += cost - margin;
      h.levEntry = stock.price;
      h.levShares += qty;
      title = "杠杆买入";
      text = `${actorLabel(p)} 3倍杠杆买入 ${stock.name} ${qty} 股，保证金 ${yuan(margin)}，成本均价 ¥${h.marginAvgCost.toFixed(1)}。`;
      log(state, `${p.name} 3倍杠杆买入 ${stock.name} ${qty} 股，保证金 ${money(margin)}。`);
    } else {
      const cost = qty * stock.price;
      if (p.cash < cost) return "现金不足";
      debit(state, p, cost, { reason: "购股", detail: stock.name });
      h.spotAvgCost = weightedAvg(h.shares, h.spotAvgCost, qty, stock.price);
      h.shares += qty;
      title = "买入股票";
      text = `${actorLabel(p)} 买入 ${stock.name} ${qty} 股，成本均价 ¥${h.spotAvgCost.toFixed(1)}。`;
      log(state, `${p.name} 买入 ${stock.name} ${qty} 股。`);
    }
  } else {
    if (leverage) {
      if (h.levShares < qty) return "杠杆持仓不足";
      const proceeds = qty * stock.price;
      const debtPart = Math.round(h.levDebt * (qty / h.levShares));
      const equity = Math.max(0, proceeds - debtPart);
      const marginCost = qty * (h.marginAvgCost || 0);
      realized = Math.round(equity - marginCost);
      sellCost = marginCost;
      p.stockRealizedPnl = (p.stockRealizedPnl ?? 0) + realized;
      credit(p, equity, state, { reason: "卖股", detail: `${stock.name}杠杆` });
      h.levShares -= qty;
      h.levDebt -= debtPart;
      if (h.levShares === 0) {
        h.levDebt = 0;
        h.levEntry = 0;
        h.marginAvgCost = 0;
      }
      const pnl = `${realized > 0 ? "+" : realized < 0 ? "-" : ""}¥${Math.abs(realized).toLocaleString("zh-CN")}`;
      title = "平仓杠杆";
      text = `${actorLabel(p)} 平仓 ${stock.name} 杠杆 ${qty} 股，已实现盈亏 ${pnl}。`;
      log(state, `${p.name} 平仓 ${stock.name} 杠杆 ${qty} 股，已实现盈亏 ${pnl}。`);
    } else {
      if (h.shares < qty) return "持仓不足";
      realized = Math.round(qty * (stock.price - (h.spotAvgCost || stock.price)));
      sellCost = qty * (h.spotAvgCost || stock.price);
      p.stockRealizedPnl = (p.stockRealizedPnl ?? 0) + realized;
      h.shares -= qty;
      credit(p, qty * stock.price, state, { reason: "卖股", detail: stock.name });
      if (h.shares === 0) h.spotAvgCost = 0;
      const pnl = `${realized > 0 ? "+" : realized < 0 ? "-" : ""}¥${Math.abs(realized).toLocaleString("zh-CN")}`;
      title = "卖出股票";
      text = `${actorLabel(p)} 卖出 ${stock.name} ${qty} 股，已实现盈亏 ${pnl}。`;
      log(state, `${p.name} 卖出 ${stock.name} ${qty} 股，已实现盈亏 ${pnl}。`);
    }
  }
  noteAction(state, {
    kind: "event",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: p.position,
    tileName: tileById(p.position).name,
    cardId: null,
    cardName: null,
    amount: realized ?? 0,
    title,
    text,
  });
  if (side === "sell" && realized !== null && isStockSellHype(realized, sellCost)) {
    const rate = sellCost > 0 ? realized / sellCost : 0;
    noteStockHype(state, p, stock.name, realized, rate, leverage ? "平仓" : "卖出");
  }
  refreshNetWorth(state);
  return null;
}

export function actionLottery(state: GameState, playerId: string, number?: number): string | null {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt) return "无法购彩";
  if (state.phase !== "playing") return "对局未开始";
  if (!lotterySalesOpen(state.round)) return "逢第 3/6/9… 轮开放购买，3 轮后开奖 · 40%中奖率";
  if (lotteryTicketsBoughtThisRound(state, playerId) >= LOTTERY_MAX_TICKETS_PER_ROUND) {
    return `本轮最多购买 ${LOTTERY_MAX_TICKETS_PER_ROUND} 张彩票`;
  }
  if (p.cash < LOTTERY_TICKET_PRICE) return "现金不足";
  const raw = number === undefined ? randInt(LOTTERY_MIN, LOTTERY_MAX) : Math.floor(number);
  if (raw < LOTTERY_MIN || raw > LOTTERY_MAX) return "请选择 1～10 的号码";
  const num = raw;
  resetDeltas(state);
  debit(state, p, LOTTERY_TICKET_PRICE, { reason: "买彩票", detail: `${num}号` });
  state.lottery.jackpot += Math.round(LOTTERY_TICKET_PRICE * 0.8);
  state.lottery.tickets.push({ playerId, number: num });
  if (lotteryTicketsBoughtThisRound(state, playerId) >= LOTTERY_MAX_TICKETS_PER_ROUND) {
    markLotteryPrompted(p, state.round);
  }
  log(state, `${p.name} 花 ${money(LOTTERY_TICKET_PRICE)} 买了彩票 ${num}，奖池 ${money(state.lottery.jackpot)}。本轮已购 ${lotteryTicketsBoughtThisRound(state, playerId)}/${LOTTERY_MAX_TICKETS_PER_ROUND} 张。`);
  noteAction(state, {
    kind: "lottery",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: null,
    tileName: null,
    cardId: null,
    cardName: null,
    amount: LOTTERY_TICKET_PRICE,
    title: "购买彩票",
    text: `${actorLabel(p)} 花 ${yuan(LOTTERY_TICKET_PRICE)} 买了号码 ${num}（1~10 · 40%中奖率）。`,
  });
  refreshNetWorth(state);
  return null;
}

export function actionLotterySkip(state: GameState, playerId: string): string | null {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt) return "无法操作";
  if (state.phase !== "playing") return "对局未开始";
  markLotteryPrompted(p, state.round);
  return null;
}

function minigameBankCreditBlockMessage(state: GameState, action: "loan" | "mortgage"): string | null {
  const verb = action === "loan" ? "办理贷款" : "抵押房产";
  if (isStockMarketOpen(state)) return `全球股市交易进行中，暂不能${verb}`;
  if (isSportsBetOpen(state)) return `体彩竞猜进行中，暂不能${verb}`;
  return null;
}

export function actionMortgage(state: GameState, playerId: string, tileId: number, on: boolean): string | null {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt) return "无法操作";
  const def = tileById(tileId);
  const rt = state.tiles[tileId];
  if (!rt || rt.ownerId !== p.id) return "这不是你的地";
  const base = tileAssetPrice(def.kind, def.price);
  if (on) {
    const blocked = minigameBankCreditBlockMessage(state, "mortgage");
    if (blocked) return blocked;
    if (rt.mortgaged) return "已经抵押";
    if (rt.level > 0) return "请先卖掉建筑";
    rt.mortgaged = true;
    const gain = Math.round(base * MORTGAGE_RATIO);
    resetDeltas(state);
    credit(p, gain, state, { reason: "抵押", detail: def.name, tileId });
    log(state, `${p.name} 抵押 ${def.name}，获得 ${money(gain)}。`);
    noteAction(state, {
      kind: "fee",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId,
      tileName: def.name,
      cardId: null,
      cardName: null,
      amount: gain,
      title: "抵押房产",
      text: `${actorLabel(p)} 抵押 ${def.name}，获得 ${yuan(gain)}。`,
      deltas: [{ playerId: p.id, amount: gain, tileId, reason: "抵押", detail: def.name }],
    });
  } else {
    if (!rt.mortgaged) return "并未抵押";
    const cost = Math.round(base * MORTGAGE_RATIO * (1 + UNMORTGAGE_INTEREST));
    if (p.cash < cost) return "现金不足";
    resetDeltas(state);
    debit(state, p, cost, { reason: "赎回", detail: def.name, tileId });
    rt.mortgaged = false;
    log(state, `${p.name} 赎回 ${def.name}，花费 ${money(cost)}。`);
    noteAction(state, {
      kind: "fee",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId,
      tileName: def.name,
      cardId: null,
      cardName: null,
      amount: cost,
      title: "赎回房产",
      text: `${actorLabel(p)} 赎回 ${def.name}，花费 ${yuan(cost)}。`,
      deltas: [{ playerId: p.id, amount: -cost, tileId, reason: "赎回", detail: def.name }],
    });
  }
  refreshNetWorth(state);
  return null;
}

export function actionLoan(state: GameState, playerId: string, amount: number, repay: boolean): string | null {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt) return "无法操作";
  const amt = Math.round(amount);
  if (amt <= 0) return "金额无效";
  if (repay) {
    const pay = Math.min(amt, p.loan, p.cash);
    if (pay <= 0) return "无需还款或现金不足";
    resetDeltas(state);
    debit(state, p, pay, { reason: "银行还款" });
    p.loan -= pay;
    log(state, `${p.name} 偿还高利贷 ${money(pay)}，剩余 ${money(p.loan)}。`);
    noteAction(state, {
      kind: "fee",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId: p.position,
      tileName: tileById(p.position).name,
      cardId: null,
      cardName: null,
      amount: pay,
      title: "偿还高利贷",
      text: `${actorLabel(p)} 偿还高利贷 ${yuan(pay)}，剩余 ${yuan(p.loan)}。`,
      deltas: [{ playerId: p.id, amount: -pay, reason: "银行还款" }],
    });
  } else {
    const blocked = minigameBankCreditBlockMessage(state, "loan");
    if (blocked) return blocked;
    if (p.loan + amt > LOAN_MAX) return `最多还能借 ${money(LOAN_MAX - p.loan)}`;
    p.loan += amt;
    resetDeltas(state);
    credit(p, amt, state, { reason: "银行贷款" });
    log(state, `${p.name} 借了高利贷 ${money(amt)}，每轮利息 ${loanInterestPercent()}%！`);
    banner(state, { title: "高利贷", text: `${p.name} 借了 ${money(amt)} 搏命翻盘！`, tone: "event" });
    noteAction(state, {
      kind: "fee",
      actorId: p.id,
      actorName: p.name,
      targetId: null,
      targetName: null,
      tileId: p.position,
      tileName: tileById(p.position).name,
      cardId: null,
      cardName: null,
      amount: amt,
      title: "借入高利贷",
      text: `${actorLabel(p)} 借了高利贷 ${yuan(amt)}，每轮利息 ${loanInterestPercent()}%。`,
      deltas: [{ playerId: p.id, amount: amt, reason: "银行贷款" }],
    });
  }
  refreshNetWorth(state);
  return null;
}

export function actionPayJail(state: GameState, playerId: string): string | null {
  const p = requireTurn(state, playerId);
  if (typeof p === "string") return p;
  if (p.jailTurns <= 0) return "你不在监狱";
  if (state.turnPhase !== "preRoll") return "现在不能交保释金";
  if (p.cash < JAIL_BAIL) {
    tryLiquidate(state, p, JAIL_BAIL);
  }
  if (p.cash < JAIL_BAIL) return "现金不足，无法支付保释金";
  resetDeltas(state);
  debit(state, p, JAIL_BAIL, { reason: "保释金", detail: "出狱" });
  p.jailTurns = 0;
  log(state, `${p.name} 缴纳保释金 ${money(JAIL_BAIL)}，离开监狱。`);
  banner(state, { title: "保释出狱", text: `${p.name} 缴纳 ¥${JAIL_BAIL} 保释金，离开监狱。`, tone: "info" });
  noteAction(state, {
    kind: "fee",
    actorId: p.id,
    actorName: p.name,
    targetId: null,
    targetName: null,
    tileId: JAIL_TILE,
    tileName: "监狱",
    cardId: null,
    cardName: null,
    amount: JAIL_BAIL,
    title: "保释出狱",
    text: `${actorLabel(p)} 缴纳保释金 ${yuan(JAIL_BAIL)}，离开监狱。`,
  });
  refreshNetWorth(state);
  return null;
}

const INTERACTIVE_TURN_PHASES: ReadonlySet<TurnPhase> = new Set([
  "awaitBuy",
  "awaitBuild",
  "awaitUpgrade",
  "awaitPay",
  "awaitRailTransfer",
  "awaitStockMarket",
  "awaitSportsBet",
  "awaitCommerceSelect",
]);

const autoEndTurnLock = new WeakMap<GameState, boolean>();

function shouldHoldTurnForOptionalAction(state: GameState): boolean {
  const p = currentPlayer(state);
  if (!p || p.bankrupt) return false;
  return canBuyBlackMarketCard(state, p.id);
}

/**
 * Server-authoritative auto end-of-turn.
 * Advances only from a fully settled `postRoll` with no interactive decision left.
 * Black-market extra buy is the remaining optional post-roll confirmation.
 */
export function maybeAutoEndTurn(state: GameState): boolean {
  if (state.phase !== "playing") return false;
  if (autoEndTurnLock.get(state)) return false;
  if (isStockMarketOpen(state) || isSportsBetOpen(state)) return false;
  if (INTERACTIVE_TURN_PHASES.has(state.turnPhase)) return false;
  if (state.turnPhase !== "postRoll") return false;
  const p = currentPlayer(state);
  if (!p) return false;
  if (p.bankrupt) return advanceIfCurrentBankrupt(state);
  if (shouldHoldTurnForOptionalAction(state)) return false;
  autoEndTurnLock.set(state, true);
  try {
    markLotteryPrompted(p, state.round);
    advanceTurn(state);
    refreshNetWorth(state);
    return true;
  } finally {
    autoEndTurnLock.delete(state);
  }
}

export function actionEndTurn(state: GameState, playerId: string): string | null {
  const blocked = stockMarketTurnBlockMessage(state);
  if (blocked) return blocked;
  const sportsBlocked = sportsBetTurnBlockMessage(state);
  if (sportsBlocked) return sportsBlocked;
  if (state.phase !== "playing") return "对局未开始";
  const current = currentPlayer(state);
  // Stale / duplicate / late timeout endTurn after auto-advance must not skip anyone.
  if (!current || current.id !== playerId) return null;
  if (current.bankrupt) {
    advanceIfCurrentBankrupt(state);
    return null;
  }
  if (state.turnPhase === "awaitBuy") return "请先决定是否买地";
  if (state.turnPhase === "awaitBuild") return "请先选择房产类型或暂不建造";
  if (state.turnPhase === "awaitRailTransfer") return "请先决定是否换乘高铁";
  if (state.turnPhase === "awaitCommerceSelect") return "请先选择网红探店的房产";
  if (state.turnPhase === "awaitStockMarket") return "请等待全球股市交易结束";
  if (state.turnPhase === "awaitSportsBet") return "请等待体彩竞猜结束";
  if (state.turnPhase === "awaitUpgrade") {
    state.pending = null;
    state.turnPhase = "postRoll";
  }
  if (state.turnPhase === "preRoll") return "请先掷骰";
  markLotteryPrompted(current, state.round);
  advanceTurn(state);
  refreshNetWorth(state);
  return null;
}

export function snapshot(state: GameState): GameState {
  syncMapPhase(state);
  refreshNetWorth(state);
  return clone(state);
}

export { TURN_TIMEOUT_MS, AI_DELAY_MS };
export type { TileRuntime };
