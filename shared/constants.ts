export const MAX_PLAYERS = 6;
export const BOARD_SIZE = 48;
export const STARTING_CASH = 18000;
export const PASS_START_SALARY = 2500;
export const HOSPITAL_TURNS = 2;
export const JAIL_TURNS = 3;
export const JAIL_BAIL = 800;
export const JAIL_TILE = 12;
export const PARKING_TILE = 24;
export const PARKING_FEE = 1000;
export const LOTTERY_TICKET_PRICE = 200;
export const LOTTERY_DRAW_EVERY = 2;

export function lotterySalesOpen(round: number): boolean {
  return round % 2 === 1;
}
export const LOTTERY_BASE_JACKPOT = 3000;
export const LOTTERY_MIN = 1;
export const LOTTERY_MAX = 10;
export const LOTTERY_WIN_COUNT = 4;
export const MAX_ROUNDS = 100;
export const PLAYER_COLORS = ["#ff6b9d", "#845ef7", "#4dabf7", "#fa5252", "#51cf66", "#ff922b"] as const;

export function playerColorOf(seat: number): string {
  return PLAYER_COLORS[seat] ?? PLAYER_COLORS[0];
}

export function avatarEmojiOf(avatarId: string): string {
  return AVATARS.find((a) => a.id === avatarId)?.emoji ?? "🙂";
}
export const STOCK_LEVERAGE = 3;
export const LOAN_MAX = 8000;
export const LOAN_INTEREST = 0.2;
export const MORTGAGE_RATIO = 0.5;
export const UNMORTGAGE_INTEREST = 0.1;
export const TAX_TILE_RATE = 0.1;
export const TAX_TILE_MIN = 800;
export const CARD_TAX_RATE = 0.25;
export const RICH_TAX_RATE = 0.3;
export const MARKET_CARD_PRICE = 600;
export const STARTING_CARDS = 3;
export const MAX_BUILDING_LEVEL = 4;
export const TURN_TIMEOUT_MS = 45000;
export const AI_DELAY_MS = 850;
export const HOP_MS_PER_TILE = 160;
export const DICE_FX_MS = 780;
export const ROOM_CODE_LEN = 6;
export const GLOBAL_EVENT_EVERY = 4;

export const AVATARS = [
  { id: "panda", name: "熊猫团子", emoji: "🐼" },
  { id: "cat", name: "招财猫", emoji: "🐱" },
  { id: "fox", name: "小狐狸", emoji: "🦊" },
  { id: "shiba", name: "小柴犬", emoji: "🐶" },
  { id: "rabbit", name: "小兔子", emoji: "🐰" },
  { id: "dino", name: "小恐龙", emoji: "🦕" },
] as const;

export const TAUNTS = ["坏笑😏", "破防😭", "暴富🤑", "别踩我地!", "还我血汗钱!"] as const;

export const BUILDING_NAMES = ["地契旗", "可爱小屋", "商铺", "摩天大楼", "发光城市地标"] as const;

export const BUILDING_COSTS = [0, 800, 1400, 2200, 3200] as const;

export const TOLL_MULTIPLIERS = [0.18, 0.45, 0.9, 1.7, 3.1] as const;
