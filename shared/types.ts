import type { AVATARS } from "./constants";
import type { PlayerCommerceBuffs } from "./commerce";

export type AvatarId = (typeof AVATARS)[number]["id"];

export type RegionId =
  | "jingjinji"
  | "yangtze"
  | "gba"
  | "chuanyu"
  | "dongbei"
  | "huazhong"
  | "xibei"
  | "haibin"
  | "xinan"
  | "overseas";

export type TileKind =
  | "start"
  | "city"
  | "rail"
  | "chance"
  | "swan"
  | "stock"
  | "sports"
  | "lottery"
  | "commerce"
  | "market"
  | "tax"
  | "hospital"
  | "jail"
  | "rest";

export type CardId =
  | "bomb"
  | "equalize"
  | "forcebuy"
  | "demolish"
  | "tax"
  | "remote"
  | "stay"
  | "scapegoat";

export type StockSymbol = "PANDA" | "HOTPOT" | "MILKTEA" | "SPACE" | "GOLD";

export type GamePhase = "lobby" | "playing" | "ended";

export type TurnPhase =
  | "preRoll"
  | "awaitBuy"
  | "awaitBuild"
  | "awaitUpgrade"
  | "awaitPay"
  | "awaitRailTransfer"
  | "awaitStockMarket"
  | "awaitSportsBet"
  | "awaitCommerceSelect"
  | "postRoll"
  | "ended";

export type StockMarketStep = "preOpen" | "trading";

export type PropertyKind =
  | "residential"
  | "resort"
  | "nightmarket"
  | "signature";

export type SignatureVisual =
  | "duck"
  | "baozi"
  | "shaobing"
  | "finance"
  | "tea"
  | "boat"
  | "garden"
  | "tech"
  | "dimsum"
  | "mall"
  | "casino"
  | "hotpot"
  | "ice"
  | "bbq"
  | "seafood"
  | "hotspring"
  | "noodles"
  | "milktea"
  | "lantern"
  | "bazaar"
  | "homestay"
  | "beer"
  | "nightfood"
  | "flowers"
  | "dutyfree"
  | "tavern"
  | "inn";

export interface TileDef {
  id: number;
  name: string;
  short: string;
  kind: TileKind;
  region?: RegionId;
  price?: number;
  color?: string;
  /** Round when this tile becomes active. Phase-2 cities use 51; others default to 1. */
  unlockRound?: number;
}

export interface TileRuntime {
  id: number;
  ownerId: string | null;
  level: number;
  mortgaged: boolean;
  trap: "bomb" | null;
  trapOwnerId: string | null;
  propertyType: PropertyKind | null;
}

export interface StockHolding {
  shares: number;
  levShares: number;
  levDebt: number;
  levEntry: number;
  spotAvgCost: number;
  marginAvgCost: number;
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: AvatarId;
  cash: number;
  position: number;
  cards: CardId[];
  hospitalTurns: number;
  jailTurns: number;
  bankrupt: boolean;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
  stocks: Record<StockSymbol, StockHolding>;
  loan: number;
  scapegoat: boolean;
  scapegoatTargetId: string | null;
  commerce: PlayerCommerceBuffs;
  stayOnTile: boolean;
  hotelTurns: number;
  doublesCount: number;
  netWorth: number;
  seat: number;
  color: string;
  lotteryPromptedRound: number;
  stockRealizedPnl: number;
  stockNetPnl: number;
}

export interface StockState {
  symbol: StockSymbol;
  name: string;
  price: number;
  prev: number;
  history: number[];
  halted: boolean;
}

export interface LotteryTicket {
  playerId: string;
  number: number;
}

export interface LotteryState {
  jackpot: number;
  tickets: LotteryTicket[];
  nextDrawRound: number;
  lastWinnerId: string | null;
  lastWinnerIds: string[];
  lastNumber: number | null;
  lastWinningNumbers: number[];
  lastPrize: number;
}

export interface CashDelta {
  playerId: string;
  amount: number;
  tileId?: number;
  reason?: string;
  detail?: string | null;
  counterpartyId?: string | null;
  counterpartyName?: string | null;
}

export interface CashFlowEvent {
  id: string;
  playerId: string;
  delta: number;
  amount: number;
  reason: string;
  detail: string | null;
  counterpartyId: string | null;
  counterpartyName: string | null;
  tileId?: number;
  at: number;
}

export type ActionKind = "land" | "rent" | "fee" | "card" | "lottery" | "event" | "upgrade" | "buy" | "build";

export type SpecialFxKind =
  | "cardDraw"
  | "cardUse"
  | "blackmarket"
  | "jail"
  | "globalEvent"
  | "lotteryDraw"
  | "stockHype"
  | "commerceEvent"
  | "sportsBet";

export interface LotteryWinnerShare {
  id: string;
  name: string;
  amount: number;
}

export interface LotteryDrawRecord {
  round: number;
  winningNumbers: number[];
  jackpot: number;
  winners: LotteryWinnerShare[];
}

export interface ActionEvent {
  id: string;
  kind: ActionKind;
  actorId: string;
  actorName: string;
  targetId: string | null;
  targetName: string | null;
  tileId: number | null;
  tileName: string | null;
  cardId: CardId | null;
  cardName: string | null;
  cardIcon: string | null;
  cardDesc: string | null;
  amount: number;
  title: string;
  text: string;
  deltas: CashDelta[];
  at: number;
  fx: SpecialFxKind | null;
  fxTitle: string | null;
  fxText: string | null;
  eventId: string | null;
  eventName: string | null;
  winningNumbers: number[] | null;
  jackpot: number | null;
  lotteryWinners: LotteryWinnerShare[] | null;
  lotteryRound: number | null;
  cardMode: "draw" | "use" | null;
  effects: string[] | null;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  kind: "chat" | "taunt" | "system";
  at: number;
}

export interface LogEntry {
  id: string;
  text: string;
  at: number;
}

export interface BannerState {
  id: string;
  title: string;
  text: string;
  tone: "sabotage" | "jackpot" | "bankrupt" | "event" | "info";
}

export interface PendingBuy {
  type: "buy";
  tileId: number;
  price: number;
}

export interface PendingBuild {
  type: "build";
  tileId: number;
}

export interface PendingUpgrade {
  type: "upgrade";
  tileId: number;
  cost: number;
  fromLevel: number;
  toLevel: number;
}

export interface PendingPay {
  type: "pay";
  amount: number;
  reason: string;
  creditorId: string | null;
}

export interface PendingRailTransfer {
  type: "railTransfer";
  fromTileId: number;
  destinations: number[];
}

export interface PendingCommerceSelect {
  type: "commerceSelect";
  eventId: "influencer";
  tileIds: number[];
}

export type PendingAction =
  | PendingBuy
  | PendingBuild
  | PendingUpgrade
  | PendingPay
  | PendingRailTransfer
  | PendingCommerceSelect
  | null;

export type SportsBetStep = "picking" | "result";
export type SportsPick = "A" | "B";

export interface SportsBetState {
  step: SportsBetStep;
  triggerPlayerId: string;
  triggerTileId: number;
  teamA: string;
  teamB: string;
  sport: "football" | "basketball";
  rivalryId: string;
  pot: number;
  picks: Record<string, SportsPick | null>;
  stakes: Record<string, number>;
  openedAt: number;
  timeoutAt: number;
  timeoutMs: number;
  resultUntil: number | null;
  resumeTurnPhase: TurnPhase;
  winner: SportsPick | null;
  score: string | null;
  refund: boolean;
  payouts: Record<string, number>;
}

export interface StockMarketState {
  step: StockMarketStep;
  triggerPlayerId: string;
  triggerTileId: number;
  openedAt: number;
  timeoutAt: number;
  timeoutMs: number;
  confirmations: Record<string, boolean>;
  resumeTurnPhase: TurnPhase;
  preOpenCompleted: boolean;
}

export interface GlobalEventState {
  id: string;
  name: string;
  text: string;
  roundsLeft: number;
  effects: string[];
  badge: string;
}

export interface PublicRoom {
  code: string;
  phase: GamePhase;
  hostId: string;
  players: PlayerState[];
  invitePath: string;
}

export interface GameState {
  roomCode: string;
  phase: GamePhase;
  hostId: string;
  round: number;
  turnIndex: number;
  turnPhase: TurnPhase;
  dice: [number, number] | null;
  lastMove: { playerId: string; from: number; to: number; path: number[] } | null;
  /** Server-authoritative active tile IDs, sorted ascending. 37 tiles in rounds 1–50, 52 tiles from round 51. */
  activeTileIds: number[];
  mapPhase: 1 | 2;
  tiles: TileRuntime[];
  players: PlayerState[];
  stocks: StockState[];
  marketHistory: number[];
  lottery: LotteryState;
  event: GlobalEventState | null;
  landmarkTollMult: number;
  log: LogEntry[];
  banner: BannerState | null;
  pending: PendingAction;
  lastAction: ActionEvent | null;
  actionFeed: ActionEvent[];
  cashFlows: CashFlowEvent[];
  lotteryHistory: LotteryDrawRecord[];
  winnerId: string | null;
  chat: ChatMessage[];
  remoteDice: number | null;
  consumeRemote: boolean;
  upgradedThisTurn: boolean;
  blackMarketLandedThisTurn: boolean;
  blackMarketBuyLeft: number;
  railTransferUsedThisTurn: boolean;
  railLandedByMove: boolean;
  focusTileId: number | null;
  focusTileAt: number;
  stockGodId: string | null;
  stockGodPnl: number;
  stockTickSeq: number;
  stockHypeAt: Record<string, number>;
  stockMarket: StockMarketState | null;
  sportsBet: SportsBetState | null;
}

export interface SessionPayload {
  token: string;
  playerId: string;
  roomCode: string;
}

export interface ClientGameView extends GameState {
  youId: string | null;
}
