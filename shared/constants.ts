export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;
export const BOARD_SIZE = 42;
export const PHASE1_BOARD_SIZE = 32;
export const PHASE2_BOARD_SIZE = 42;
export const STARTING_CASH = 18000;
export const PASS_START_SALARY = 2500;
export const PASS_START_SALARY_LATE_SMALL = 5000;
export const PASS_START_SALARY_LATE_LARGE = 6000;
export const PASS_START_SALARY_BOOST_ROUND = 31;
export const START_LANDING_BONUS = 800;

/** Pass-START salary uses the opening seat count, not the remaining live players. */
export function passStartSalary(round: number, startingPlayerCount: number): number {
  if (round < PASS_START_SALARY_BOOST_ROUND) return PASS_START_SALARY;
  return startingPlayerCount >= 5 ? PASS_START_SALARY_LATE_LARGE : PASS_START_SALARY_LATE_SMALL;
}
export const HOSPITAL_TURNS = 2;
export const JAIL_TURNS = 3;
export const JAIL_BAIL = 800;
export const JAIL_TILE = 12;
export const PARKING_TILE = 18;
export const HOSPITAL_TILE = 24;
export const PARKING_FEE = 1000;
export const LOTTERY_TICKET_PRICE = 300;
export const LOTTERY_MAX_TICKETS_PER_ROUND = 5;
export const LOTTERY_DRAW_EVERY = 3;
export const SPORTS_BET_AMOUNT = 500;
export const SPORTS_BET_TIMEOUT_MS = 45000;
export const SPORTS_BET_RESULT_MS = 8000;

export function lotterySalesOpen(round: number): boolean {
  return round % LOTTERY_DRAW_EVERY === 0;
}
export const LOTTERY_BASE_JACKPOT = 3000;
export const LOTTERY_MIN = 1;
export const LOTTERY_MAX = 10;
export const LOTTERY_WIN_COUNT = 4;
export const MAX_ROUNDS = 60;
export const PLAYER_COLORS = ["#ff6b9d", "#845ef7", "#4dabf7", "#fa5252", "#51cf66", "#ff922b"] as const;

export function playerColorOf(seat: number): string {
  return PLAYER_COLORS[seat] ?? PLAYER_COLORS[0];
}

export function contrastInkOf(color: string): string {
  const hex = color.replace("#", "");
  const r = Number.parseInt(hex.slice(0, 2), 16) || 0;
  const g = Number.parseInt(hex.slice(2, 4), 16) || 0;
  const b = Number.parseInt(hex.slice(4, 6), 16) || 0;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.62 ? "#2b180c" : "#fff8ee";
}
export const STOCK_LEVERAGE = 3;
export const STOCK_MARKET_UNLOCK_ROUND = 31;
export const STAGE_TWO_UNLOCK_ROUND = 31;

export function isStockMarketUnlocked(round: number): boolean {
  return round >= STOCK_MARKET_UNLOCK_ROUND;
}

export function stockMarketLockedNotice(round: number): string {
  return `📈 全球股市将于第 ${STOCK_MARKET_UNLOCK_ROUND} 轮开市（当前第 ${round}/${MAX_ROUNDS} 轮），暂未开启交易`;
}

export function stockMarketLockedHint(round: number): string {
  return `🔒 全球股市将于第 ${STOCK_MARKET_UNLOCK_ROUND} 轮开市（当前第 ${round}/${MAX_ROUNDS} 轮）`;
}

export const STOCK_MARKET_LOCKED_TRADE_MSG = `全球股市将于第 ${STOCK_MARKET_UNLOCK_ROUND} 轮正式开市`;
export const STOCK_MARKET_UNLOCK_ANNOUNCEMENT = `第 ${STOCK_MARKET_UNLOCK_ROUND} 轮开启：10 座高价新城市解锁（地图扩展至 42 格）且全球股市正式开市`;
export const MAP_EXPANSION_ANNOUNCEMENT = STOCK_MARKET_UNLOCK_ANNOUNCEMENT;
export const LOAN_MAX = 8000;
export const LOAN_INTEREST = 0.1;

export function loanInterestPercent(): number {
  return Math.round(LOAN_INTEREST * 100);
}
export const MORTGAGE_RATIO = 0.5;
export const UNMORTGAGE_INTEREST = 0.1;
export const TAX_TILE_RATE = 0.1;
export const TAX_TILE_MIN = 800;
export const CARD_TAX_RATE = 0.25;
export const RICH_TAX_RATE = 0.3;
export const MARKET_CARD_PRICE = 600;
export const STARTING_CARDS = 0;
export const MAX_BUILDING_LEVEL = 4;
export const TURN_TIMEOUT_MS = 45000;
export const STOCK_MARKET_TIMEOUT_MS = 60000;
export const AI_DELAY_MS = 850;
export const HOP_MS_PER_TILE = 160;
export const HOP_SETTLE_MS = 150;
/**
 * Shared 2-second dice-cup presentation window.
 * Server still decides the dice immediately; clients must finish this animation
 * (or the fallback timer) before token hops begin. The transparent dice-cup
 * visual plugs into `src/diceCupAnimation.ts`.
 */
export const DICE_ANIMATION_MS = 2000;
/** Overlay duration stays aliased so hops, HUD, and AI scheduling share one clock. */
export const DICE_FX_MS = DICE_ANIMATION_MS;
export const ROOM_CODE_LEN = 6;

export const AVATARS = [
  { id: "panda", name: "熊猫团子", emoji: "🐼", color: "#ff6b9d" },
  { id: "cat", name: "招财猫", emoji: "🐱", color: "#845ef7" },
  { id: "fox", name: "小狐狸", emoji: "🦊", color: "#4dabf7" },
  { id: "shiba", name: "小柴犬", emoji: "🐶", color: "#fa5252" },
  { id: "rabbit", name: "小兔子", emoji: "🐰", color: "#51cf66" },
  { id: "dino", name: "小恐龙", emoji: "🦕", color: "#ff922b" },
] as const;

export function avatarColorOf(avatarId: string): string {
  return AVATARS.find((a) => a.id === avatarId)?.color ?? PLAYER_COLORS[0];
}

export function avatarEmojiOf(avatarId: string): string {
  return AVATARS.find((a) => a.id === avatarId)?.emoji ?? "🙂";
}

export const BUILDING_NAMES = ["地契旗", "可爱小屋", "商铺", "摩天大楼", "发光城市地标"] as const;

export const BUILDING_COSTS = [0, 800, 1400, 2200, 3200] as const;

export const TOLL_MULTIPLIERS = [0.18, 0.45, 0.9, 1.7, 3.1] as const;
