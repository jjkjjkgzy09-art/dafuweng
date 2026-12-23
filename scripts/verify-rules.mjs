import {
  BOARD_SIZE,
  HOSPITAL_TILE,
  JAIL_TILE,
  LOTTERY_DRAW_EVERY,
  LOTTERY_MAX,
  LOTTERY_MAX_TICKETS_PER_ROUND,
  LOTTERY_MIN,
  LOTTERY_TICKET_PRICE,
  LOTTERY_WIN_COUNT,
  MIN_PLAYERS,
  SPORTS_BET_AMOUNT,
  MAX_ROUNDS,
  LOAN_INTEREST,
  LOAN_MAX,
  loanInterestPercent,
  passStartSalary,
  PARKING_TILE,
  STARTING_CARDS,
  STOCK_MARKET_LOCKED_TRADE_MSG,
  MAP_EXPANSION_ANNOUNCEMENT,
  STAGE_TWO_UNLOCK_ROUND,
  STOCK_MARKET_UNLOCK_ANNOUNCEMENT,
  STOCK_MARKET_UNLOCK_ROUND,
  isStockMarketUnlocked,
  lotterySalesOpen,
  stockMarketLockedHint,
  stockMarketLockedNotice,
} from "../shared/constants.ts";
import {
  ALL_CITY_NAMES,
  CITY_CATALOG,
  CITY_PRICE,
  CORNER_TILES,
  MAP_CITY_NAMES,
  PHASE1_CITY_IDS,
  PHASE1_CITY_NAMES,
  PHASE2_CITY_IDS,
  PHASE2_CITY_NAMES,
  RAIL_IDS,
  REGIONS,
  RESERVED_CITY_NAMES,
  SIDE_TILES,
  SPORTS_TILE_IDS,
  STOCK_TILE_IDS,
  TILES,
  activeTileIdsForRound,
  catalogCityByName,
  cityTileByName,
  isCorner,
  isSpecialEventTile,
  isTileActiveInRound,
  regionTiles,
  tileById,
} from "../shared/board.ts";
import { readFileSync } from "node:fs";
import { SIGNATURES, propertyCurrentValue } from "../shared/properties.ts";
import { RAIL_PRICE, chainedRailToll, currentRailToll, railTicketFee, railTollRuleText, railUpgradeCost, tileAssetPrice } from "../shared/rails.ts";
import { SPORTS_RIVALRIES } from "../shared/sports.ts";
import { MARKET_INDEX_BASE, isStockSellHype, marketIndexOf, pickStockGod, playerStockNetPnl } from "../shared/stocks.ts";
import { computeCityToll, nightmarketCritLabel, nightmarketRuleText, NIGHTMARKET_CRIT_MULT } from "../shared/tolls.ts";
import { GLOBAL_EVENT_CARDS } from "../shared/events.ts";
import { tileRuleText } from "../shared/tileInfo.ts";
import {
  applyCommerceTollAdjustments,
  cashPercentDelta,
  commercePoolOfDie,
  eligibleCommerceEvents,
  forcedSellShares,
} from "../shared/commerce.ts";
import { buildCost } from "../shared/properties.ts";
import { CARDS } from "../shared/cards.ts";
import {
  actionBuy,
  actionBuyCard,
  actionCommerceSelect,
  actionEndGame,
  actionEndTurn,
  actionLoan,
  actionLottery,
  actionMortgage,
  actionRailTransfer,
  actionPayJail,
  actionRoll,
  actionSkipBuild,
  actionSkipUpgrade,
  actionSportsPick,
  actionStock,
  actionStockConfirm,
  actionUpgrade,
  actionUseCard,
  lotteryTicketsBoughtThisRound,
  openSportsBet,
  timeoutSportsBet,
  applyCommerceEventById,
  cityToll,
  moveAlong,
  resolveCommerceLanding,
  canBuyBlackMarketCard,
  canTradeStocks,
  createLobbyState,
  drawLotteryNumbers,
  makePlayer,
  openGlobalStockMarket,
  railToll,
  refreshNetWorth,
  snapshot,
  startGame,
  timeoutStockMarket,
} from "../server/game.ts";
import { runAiStockMarket } from "../server/ai.ts";
import { stockMarketConfirmProgress } from "../shared/stocks.ts";
import {
  BROADCAST_MS,
  CHANCE_CARD_MS,
  TOAST_MS,
  NOTICE_QUEUE_MAX,
  capNoticeQueue,
  cashDeltasAlreadyInText,
  dequeueHead,
  enqueueUnique,
  formatWorldChannelLine,
  isMapExpansionNotice,
  isTrivialBroadcast,
  policyForAction,
  policyForToast,
  queueCountLabel,
  requiresManualConfirm,
  shouldQueueNotice,
} from "../shared/notifications.ts";
import { NICKNAME_POOL, pickRandomNickname, sanitizeNickname } from "../shared/nicknames.ts";
import { RoomManager } from "../server/rooms.ts";
import { formatCashFlowBadge } from "../shared/cashflow.ts";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function tileIdNamed(name) {
  const tile = TILES.find((t) => t.name === name);
  if (!tile) throw new Error(`missing tile ${name}`);
  return tile.id;
}

function tileIdKind(kind, n = 0) {
  const tiles = TILES.filter((t) => t.kind === kind);
  if (!tiles[n]) throw new Error(`missing ${kind} #${n}`);
  return tiles[n].id;
}

function prevActive(round, tileId, steps = 2) {
  const ids = activeTileIdsForRound(round);
  const idx = ids.indexOf(tileId);
  if (idx < 0) throw new Error(`tile ${tileId} inactive in round ${round}`);
  return ids[(idx - steps + ids.length * 8) % ids.length];
}

assert(MAX_ROUNDS === 60, `MAX_ROUNDS expected 60, got ${MAX_ROUNDS}`);
assert(STARTING_CARDS === 0, `STARTING_CARDS expected 0, got ${STARTING_CARDS}`);
assert(BOARD_SIZE === 42, `BOARD_SIZE expected 42, got ${BOARD_SIZE}`);
assert(SIDE_TILES === 10, `expected legacy SIDE_TILES 10, got ${SIDE_TILES}`);
assert(TILES.length === BOARD_SIZE, `TILES length ${TILES.length} != BOARD_SIZE`);
assert(JAIL_TILE === 12 && PARKING_TILE === 18 && HOSPITAL_TILE === 24, "corners must stay on jail/parking/hospital");
assert(CORNER_TILES.every((id) => isCorner(id)), "corner helper mismatch");
assert(tileById(0).kind === "start" && tileById(JAIL_TILE).kind === "jail" && tileById(PARKING_TILE).kind === "rest" && tileById(HOSPITAL_TILE).kind === "hospital", "corner tiles misplaced");
assert(MIN_PLAYERS === 2, "games must be startable with 2 players");
assert(LOTTERY_TICKET_PRICE === 300, `lottery ticket must cost 300, got ${LOTTERY_TICKET_PRICE}`);
assert(LOTTERY_MAX_TICKETS_PER_ROUND === 5, "lottery max tickets per round must be 5");
assert(SPORTS_BET_AMOUNT === 500, "sports bet must be 500");
assert(SPORTS_RIVALRIES.length >= 10 && SPORTS_RIVALRIES.length <= 12, `sports rivalry pool must have 10-12 matchups, got ${SPORTS_RIVALRIES.length}`);
assert(LOTTERY_MIN === 1 && LOTTERY_MAX === 10, "lottery range must be 1..10");
assert(LOTTERY_WIN_COUNT === 4, "lottery must draw 4 numbers");
assert(LOTTERY_DRAW_EVERY === 3, "lottery must draw every 3 rounds");
assert(LOTTERY_WIN_COUNT / (LOTTERY_MAX - LOTTERY_MIN + 1) === 0.4, "win rate must be 40%");
assert(lotterySalesOpen(3) && lotterySalesOpen(6) && lotterySalesOpen(60), "rounds 3/6/9 must sell lottery tickets");
assert(!lotterySalesOpen(1) && !lotterySalesOpen(2) && !lotterySalesOpen(4) && !lotterySalesOpen(5), "non-multiple-of-3 rounds must close lottery sales");
assert(STOCK_MARKET_UNLOCK_ROUND === 31, `stock market must unlock at round 31, got ${STOCK_MARKET_UNLOCK_ROUND}`);
assert(STAGE_TWO_UNLOCK_ROUND === 31, `phase-2 map must unlock at round 31, got ${STAGE_TWO_UNLOCK_ROUND}`);
assert(!isStockMarketUnlocked(1) && !isStockMarketUnlocked(30), "stock market must stay locked through round 30");
assert(isStockMarketUnlocked(31) && isStockMarketUnlocked(60), "stock market must unlock from round 31");
assert(stockMarketLockedNotice(1).includes("第 31 轮") && stockMarketLockedNotice(1).includes("当前第 1/60 轮"), "locked landing notice must name round 31 and current round");
assert(stockMarketLockedHint(30).includes("第 31 轮") && stockMarketLockedHint(30).includes("当前第 30/60 轮"), "locked UI hint must name round 31 and current round");
assert(STOCK_MARKET_LOCKED_TRADE_MSG.includes("第 31 轮"), "locked trade rejection must name round 31");
assert(GLOBAL_EVENT_CARDS.length === 6, "global event deck must have 6 cards");
assert(TOAST_MS === 5000, `normal toast duration must be 5000ms, got ${TOAST_MS}`);
assert(BROADCAST_MS === 6000, `action broadcast duration must be 6000ms, got ${BROADCAST_MS}`);
assert(CHANCE_CARD_MS === 6000, `chance card duration must be 6000ms, got ${CHANCE_CARD_MS}`);
assert(policyForToast().durationMs === 5000 && policyForToast().dismiss === "auto", "toast policy must auto-dismiss at 5000ms");
assert(queueCountLabel(true, 2) === "1/3", "queue count must show 1/3 when two notices wait behind the active one");
assert(queueCountLabel(true, 0) === null, "single notice must hide the queue count");
{
  const seen = new Set();
  let q = enqueueUnique([], [{ id: "a" }, { id: "b" }, { id: "a" }, { id: "c" }], seen);
  assert(q.map((x) => x.id).join(",") === "a,b,c", `FIFO enqueue must keep order and drop duplicates, got ${q.map((x) => x.id)}`);
  q = enqueueUnique(q, [{ id: "b" }, { id: "d" }], seen);
  assert(q.map((x) => x.id).join(",") === "a,b,c,d", `reconnect/sync must not replay seen ids, got ${q.map((x) => x.id)}`);
  const first = dequeueHead(q);
  assert(first.head?.id === "a" && first.rest.map((x) => x.id).join(",") === "b,c,d", "dequeue must advance FIFO");
}
{
  const cardDraw = { fx: "cardDraw", title: "抽中机会卡", text: "查税卡", kind: "card", eventName: null };
  const cardUse = { fx: "cardUse", title: "发动机会卡", text: "查税卡", kind: "card", eventName: null };
  const land = { fx: null, title: "过路费结算", text: "支付过路费", kind: "rent", eventName: null };
  const globalEv = { fx: "globalEvent", title: "全服大事件", text: "楼市暴涨", kind: "event", eventName: "楼市暴涨" };
  const lottery = { fx: "lotteryDraw", title: "超级彩票开奖", text: "开出 1、2、3、4", kind: "lottery", eventName: null };
  const commerce = { fx: "commerceEvent", title: "商业风云 · 商业补贴", text: "获得补贴", kind: "event", eventName: "商业补贴" };
  const sportsBetNotice = { fx: "sportsBet", title: "⚽ 体彩竞猜开始", text: "全员强制下注", kind: "event", eventName: "体彩" };
  const forced = { fx: null, title: "帅哥秘书的谗言 · 强制卖出", text: "强制卖出股票", kind: "event", eventName: null };
  assert(policyForAction(cardDraw).surface === "channel" && policyForAction(cardDraw).dismiss === "auto", "chance card draw must flow into the world channel");
  assert(policyForAction(cardUse).surface === "channel" && policyForAction(cardUse).dismiss === "auto", "chance card use must flow into the world channel");
  assert(policyForAction(land).durationMs === 6000 && policyForAction(land).surface === "channel", "player action broadcast must enter the world channel");
  assert(requiresManualConfirm(globalEv) && policyForAction(globalEv).dismiss === "manual" && policyForAction(globalEv).durationMs === null, "global event must wait for manual confirm");
  assert(requiresManualConfirm(lottery) && policyForAction(lottery).dismiss === "manual", "lottery draw must wait for manual confirm");
  assert(requiresManualConfirm(commerce) && policyForAction(commerce).dismiss === "manual", "commerce event must wait for manual confirm");
  assert(!requiresManualConfirm(sportsBetNotice) && policyForAction(sportsBetNotice).surface === "channel", "sports betting must not open a blocking overlay that hides team picks");
  assert(requiresManualConfirm(forced) && policyForAction(forced).surface === "overlay", "secretary forced-sell notice must wait for manual confirm");
  assert(policyForAction(globalEv).surface === "overlay" && policyForAction(lottery).surface === "overlay" && policyForAction(commerce).surface === "overlay", "major events must keep confirm overlays");
  const emptyLand = { fx: null, title: "踩中空地", text: "柴犬 踩中空地 保定，可以 ¥1,200 买下。", kind: "land", eventName: null, amount: 1200, deltas: [] };
  const rent = { fx: null, title: "过路费结算", text: "支付过路费", kind: "rent", eventName: null, amount: 800, deltas: [] };
  const buy = { fx: null, title: "买下地产", text: "买下保定", kind: "buy", eventName: null, amount: 1200, deltas: [] };
  assert(isTrivialBroadcast(emptyLand) && !shouldQueueNotice(emptyLand), "landing on empty land must stay out of the broadcast queue");
  assert(shouldQueueNotice(rent) && shouldQueueNotice(buy), "rent and property purchase must still queue as broadcasts");
  assert(NOTICE_QUEUE_MAX === 4, `notice queue cap must stay small, got ${NOTICE_QUEUE_MAX}`);
  const capped = capNoticeQueue(
    [
      { id: "b1", surface: "broadcast" },
      { id: "b2", surface: "broadcast" },
      { id: "o1", surface: "overlay" },
      { id: "b3", surface: "broadcast" },
      { id: "b4", surface: "broadcast" },
      { id: "b5", surface: "broadcast" },
    ],
    4,
  );
  assert(capped.length === 4 && capped.some((item) => item.id === "o1"), `queue cap must keep overlays and drop stale broadcasts, got ${capped.map((item) => item.id).join(",")}`);
  assert(
    cashDeltasAlreadyInText("兔斯基 踩中 柴柴总 郑州·顶奢豪宅 (Lv1)，支付过路费 ¥1,240。", [
      { amount: -1240 },
      { amount: 1240 },
    ]),
    "toll sentence that already includes ¥1,240 must hide the repeated cash-delta line",
  );
  assert(
    !cashDeltasAlreadyInText("兔斯基 踩中 柴柴总 的郑州。", [{ amount: -1240 }]),
    "broadcast without the cash amount must still allow a delta summary line",
  );
  assert(
    cashDeltasAlreadyInText("买下保定，花费 ¥1,200。", [{ amount: -1200 }]),
    "buy sentence that already includes the price must hide the repeated cash-delta line",
  );
  assert(
    formatWorldChannelLine(
      { title: "过路费结算", text: "兔斯基 踩中 柴柴总 郑州·顶奢豪宅 (Lv1)，支付过路费 ¥1,240。", deltas: [{ playerId: "a", amount: -1240 }] },
      [{ id: "a", name: "兔斯基" }],
    ) === "过路费结算 · 兔斯基 踩中 柴柴总 郑州·顶奢豪宅 (Lv1)，支付过路费 ¥1,240。",
    "world channel must not repeat ±¥ amounts already named in the sentence",
  );
}

const newCities = {
  威海: "加收 ¥420 + 每级 ¥160；35% 概率触发 1.5 倍海鲜大餐暴击",
  多伦多: "加收 ¥480 + 每级 ¥180，并额外抽走对手现金的 3%",
  东京: "加收 ¥560 + 每级 ¥220；额外加收对手当前持股市值的 4%",
  纽约: "加收 ¥620 + 每级 ¥240；额外加收房主当前持股市值的 5%",
  墨尔本: "加收 ¥460 + 每级 ¥170；40% 概率触发 1.6 倍庄园品鉴暴击",
};
for (const city of ["保定", "杭州", "大连", "牡丹江", ...Object.keys(newCities)]) {
  assert(TILES.some((t) => t.kind === "city" && t.name === city), `missing city ${city}`);
  assert(SIGNATURES[city], `missing signature for ${city}`);
}
for (const [city, desc] of Object.entries(newCities)) {
  assert(SIGNATURES[city].desc === desc, `${city} signature desc mismatch: ${SIGNATURES[city].desc}`);
}
assert(TILES.some((t) => t.region === "overseas" && t.name === "东京"), "overseas region missing");
const CITY_PRICES = {
  北京: 5000, 天津: 2200, 保定: 1700, 上海: 5400, 杭州: 2800, 南京: 2600, 苏州: 2400,
  深圳: 5200, 广州: 4600, 香港: 5800, 澳门: 4400, 成都: 4000, 重庆: 3600, 哈尔滨: 1800,
  沈阳: 1900, 大连: 2100, 牡丹江: 1650, 威海: 2000, 武汉: 3800, 长沙: 2200, 郑州: 2000,
  西安: 2300, 兰州: 1500, 乌鲁木齐: 1700, 厦门: 2400, 青岛: 2300, 台北: 4200, 昆明: 1900,
  三亚: 3800, 桂林: 1900, 拉萨: 1700, 多伦多: 5200, 东京: 5600, 纽约: 6000, 墨尔本: 5000,
};
assert(ALL_CITY_NAMES.length === 35, `expected 35 catalog cities, got ${ALL_CITY_NAMES.length}`);
assert(CITY_CATALOG.length === 35, `CITY_CATALOG must keep 35 cities, got ${CITY_CATALOG.length}`);
assert(PHASE1_CITY_NAMES.length === 15, `phase 1 must select 15 base cities, got ${PHASE1_CITY_NAMES.length}`);
assert(PHASE2_CITY_NAMES.length === 10, `phase 2 must select 10 high-price cities, got ${PHASE2_CITY_NAMES.length}`);
assert(RESERVED_CITY_NAMES.length === 10, `reserved city pool must keep 10 unused cities, got ${RESERVED_CITY_NAMES.length}`);
assert(TILES.filter((t) => t.kind === "city").length === 25, `test map must have 25 cities, got ${TILES.filter((t) => t.kind === "city").length}`);
for (const [name, price] of Object.entries(CITY_PRICES)) {
  const catalog = catalogCityByName(name);
  assert(catalog, `catalog missing city ${name}`);
  assert(catalog.price === price, `${name} catalog price changed: ${catalog.price} != ${price}`);
  assert(CITY_PRICE[name] === price, `${name} CITY_PRICE changed`);
  assert(SIGNATURES[name], `missing signature for ${name}`);
  if (MAP_CITY_NAMES.includes(name)) {
    const tile = cityTileByName(name);
    assert(tile, `map missing city ${name}`);
    assert(tile.price === price, `${name} price changed: ${tile.price} != ${price}`);
    assert(tile.region === catalog.region, `${name} region mismatch`);
  } else {
    assert(!cityTileByName(name), `reserved city ${name} must stay off the 32/42 test map`);
  }
}
for (const name of ["保定", "杭州", "大连", "牡丹江", "威海"]) {
  assert(PHASE1_CITY_NAMES.includes(name), `${name} must stay on the phase-1 map`);
}
for (const name of ["多伦多", "东京", "纽约", "墨尔本"]) {
  assert(PHASE2_CITY_NAMES.includes(name), `${name} must unlock as a phase-2 high-price city`);
}
assert(TILES.filter((t) => t.kind === "stock").length === 1, `expected 1 stock tile, got ${TILES.filter((t) => t.kind === "stock").length}`);
assert(STOCK_TILE_IDS.length === 1, "STOCK_TILE_IDS must list 1 tile");
assert(TILES.filter((t) => t.kind === "sports").length === 1, `expected 1 sports tile, got ${TILES.filter((t) => t.kind === "sports").length}`);
assert(SPORTS_TILE_IDS.length === 1, "SPORTS_TILE_IDS must list 1 tile");
assert(TILES.filter((t) => t.kind === "rail").length === 2, `expected 2 rail tiles, got ${TILES.filter((t) => t.kind === "rail").length}`);
assert(RAIL_IDS.length === 2, "RAIL_IDS must list 2 tiles");
assert(TILES.some((t) => t.kind === "rail" && t.name === "北京南站"), "北京南站 missing");
assert(TILES.some((t) => t.kind === "rail" && t.name === "上海虹桥站"), "上海虹桥站 missing");
assert(!TILES.some((t) => t.name === "广州南站"), "广州南站 must be removed");
assert(!TILES.some((t) => t.name === "成都东站"), "成都东站 must be removed");
assert(TILES.filter((t) => t.kind === "chance").length === 2, `expected 2 chance tiles, got ${TILES.filter((t) => t.kind === "chance").length}`);
assert(TILES.filter((t) => t.kind === "swan").length === 2, `expected 2 event tiles, got ${TILES.filter((t) => t.kind === "swan").length}`);
assert(TILES.filter((t) => t.kind === "lottery").length === 0, `expected 0 lottery board tiles, got ${TILES.filter((t) => t.kind === "lottery").length}`);
assert(TILES.filter((t) => t.kind === "commerce").length === 2, `expected 2 commerce tiles, got ${TILES.filter((t) => t.kind === "commerce").length}`);
assert(TILES.filter((t) => t.kind === "market").length === 2, `expected 2 market tiles, got ${TILES.filter((t) => t.kind === "market").length}`);
assert(TILES.filter((t) => t.kind === "start").length === 1, "start tile count");
assert(TILES.filter((t) => t.kind === "jail").length === 1, "jail tile count");
assert(TILES.filter((t) => t.kind === "rest").length === 1, "parking tile count");
assert(TILES.filter((t) => t.kind === "hospital").length === 1, "hospital tile count");
assert(TILES.filter((t) => t.kind === "tax").length === 1, "tax tile count");
assert(25 + 17 === 42, "tile count formula must equal 42");
assert(TILES.length === 42, "board must stay 42 tiles");
assert(15 + 17 === 32, "phase 1 formula must equal 32");
assert(!CARDS.roadblock, "roadblock card must be removed");
const stockRule = tileRuleText(TILES.find((t) => t.kind === "stock"));
assert(stockRule.includes("第 31 轮起正式开市"), `stock tile rule must mention round 31 unlock: ${stockRule}`);
const startRule = tileRuleText(TILES.find((t) => t.kind === "start"));
assert(startRule.includes("2,500") && startRule.includes("5,000") && startRule.includes("6,000"), `start tile rule must mention salary tiers: ${startRule}`);
assert(startRule.includes("800"), `start tile rule must keep the landing bonus: ${startRule}`);
assert(passStartSalary(1, 6) === 2500 && passStartSalary(30, 2) === 2500, "rounds 1-30 must keep ¥2,500 salary");
assert(passStartSalary(31, 2) === 5000 && passStartSalary(31, 4) === 5000, "round 31+ with 2-4 starters must pay ¥5,000");
assert(passStartSalary(31, 5) === 6000 && passStartSalary(60, 6) === 6000, "round 31+ with 5-6 starters must pay ¥6,000");
assert(LOAN_INTEREST === 0.1 && loanInterestPercent() === 10, "loan interest must be 10%");
assert(LOAN_MAX === 8000, "loan cap must stay ¥8,000");
const commerceRule = tileRuleText(TILES.find((t) => t.kind === "commerce"));
assert(commerceRule.includes("1–3") && commerceRule.includes("4–6"), `commerce rule missing dice split: ${commerceRule}`);
assert(commerceRule.includes("商业危机") && commerceRule.includes("商业机遇"), `commerce rule missing event types: ${commerceRule}`);
assert(CARDS.scapegoat.needsTarget === true, "scapegoat card must require a designated opponent");
assert(CARDS.scapegoat.desc.includes("住院") && CARDS.scapegoat.desc.includes("金钱损失"), `scapegoat copy mismatch: ${CARDS.scapegoat.desc}`);
assert(commercePoolOfDie(1) === "crisis" && commercePoolOfDie(3) === "crisis", "dice 1-3 must route to crisis pool");
assert(commercePoolOfDie(4) === "opportunity" && commercePoolOfDie(6) === "opportunity", "dice 4-6 must route to opportunity pool");
assert(cashPercentDelta(10000) === 500, "5% of 10000 should be 500");
assert(cashPercentDelta(40000) === 1200, "5% cash events must cap at 1200");
assert(forcedSellShares(1) === 1 && forcedSellShares(20) === 1 && forcedSellShares(21) === 2, "forced sell must ceil 5% with min 1");
for (const rail of TILES.filter((t) => t.kind === "rail")) {
  assert(rail.price === RAIL_PRICE, `${rail.name} price ${rail.price} != ${RAIL_PRICE}`);
  assert(tileAssetPrice(rail.kind, rail.price) === RAIL_PRICE, `${rail.name} asset price mismatch`);
}
assert(railTicketFee(1) === 400 && railTicketFee(2) === 800 && railTicketFee(3) === 1400 && railTicketFee(4) === 2200, "rail ticket fee table mismatch");
assert(railUpgradeCost(0) === 900 && railUpgradeCost(1) === 1500 && railUpgradeCost(2) === 2300 && railUpgradeCost(3) === 3400, "rail upgrade cost table mismatch");
assert(chainedRailToll(1, false, 400) === 400 && chainedRailToll(2, false, 400) === 800, "rail toll must scale with owned stations");
assert(chainedRailToll(2, true, 400) === 1600, "travel boost must double rail toll");
assert(railTollRuleText().includes("Lv1") && railTollRuleText().includes("Lv4"), `rail toll rule missing level fees: ${railTollRuleText()}`);

const specialIds = TILES.filter((t) => isSpecialEventTile(t.id)).map((t) => t.id);
assert(specialIds.length === 13, `expected 13 special event tiles, got ${specialIds.length}`);
function assertNoAdjacentSpecials(ids, label) {
  for (let i = 0; i < ids.length; i++) {
    const a = tileById(ids[i]);
    const b = tileById(ids[(i + 1) % ids.length]);
    if (isSpecialEventTile(a.id) && isSpecialEventTile(b.id)) {
      throw new Error(`${label} adjacent special tiles at ${a.id}:${a.name} and ${b.id}:${b.name}`);
    }
  }
}
assertNoAdjacentSpecials(TILES.map((t) => t.id), "phase 2");
assertNoAdjacentSpecials(activeTileIdsForRound(1), "phase 1");
const cornerIds = [0, JAIL_TILE, PARKING_TILE, HOSPITAL_TILE];
assert(cornerIds.every((id) => isCorner(id)), "four corners must remain start/jail/parking/hospital");
assert(new Set(cornerIds).size === 4, "corner ids must be unique");
{
  const regionsOnMap = [...new Set(TILES.filter((t) => t.region).map((t) => t.region))];
  for (const region of regionsOnMap) {
    const cities = regionTiles(region);
    assert(cities.length >= 2, `${REGIONS[region].name} must have at least 2 cities on the test map, got ${cities.length}`);
  }
  for (const round of [1, 31]) {
    const active = new Set(activeTileIdsForRound(round));
    for (const region of regionsOnMap) {
      const cities = regionTiles(region).filter((t) => active.has(t.id));
      if (!cities.length) continue;
      assert(cities.length >= 2, `round ${round} ${REGIONS[region].name} is a broken monopoly group with ${cities.length} city`);
    }
  }
}

const nightRule = nightmarketRuleText();
assert(nightRule.includes("16.7%"), `nightmarket rule missing 16.7%: ${nightRule}`);
assert(nightRule.includes("×2.8"), `nightmarket rule missing ×2.8: ${nightRule}`);
assert(nightmarketCritLabel() === "🎆 夜市暴击 ×2.8！", "crit label mismatch");
assert(NIGHTMARKET_CRIT_MULT === 2.8, "crit multiplier must stay 2.8");

const cities = Object.keys(SIGNATURES);
assert(cities.length === 35, `expected 35 signatures, got ${cities.length}`);
for (const city of cities) {
  const desc = SIGNATURES[city].desc;
  assert(/\d/.test(desc), `${city} signature desc missing exact numbers: ${desc}`);
}

for (let i = 0; i < 80; i++) {
  const nums = drawLotteryNumbers();
  assert(nums.length === 4, `draw length ${nums.length}`);
  assert(new Set(nums).size === 4, `draw not distinct: ${nums}`);
  assert(
    nums.every((n) => n >= 1 && n <= 10),
    `draw out of range: ${nums}`,
  );
}

const state = createLobbyState("TEST01", "p0");
for (let i = 0; i < 6; i++) {
  state.players.push(makePlayer(`p${i}`, `玩家${i}`, "panda", i, i === 0, i > 0));
}
const startErr = startGame(state);
assert(!startErr, startErr ?? "");
assert(state.players.every((p) => p.cards.length === 0), "players must start with 0 chance cards");
const me = state.players[0];
state.turnIndex = 0;
state.turnPhase = "postRoll";
state.tiles[1].ownerId = me.id;
state.tiles[1].level = 1;
state.tiles[1].propertyType = "signature";
me.position = 0;
const remote = actionUpgrade(state, me.id, 1);
assert(remote && remote.includes("脚下"), `remote upgrade should be rejected, got ${remote}`);
me.position = 1;
state.upgradedThisTurn = false;
const local = actionUpgrade(state, me.id, 1);
assert(local === null, `standing on own tile should upgrade, got ${local}`);

assert(state.round === 1, `new game should start on round 1, got ${state.round}`);
const round1Buy = actionLottery(state, me.id, 7);
assert(typeof round1Buy === "string", `round 1 lottery buy should be rejected, got ${round1Buy}`);
state.round = 2;
const round2Buy = actionLottery(state, me.id, 3);
assert(typeof round2Buy === "string", `round 2 lottery buy should be rejected, got ${round2Buy}`);
state.round = 3;
const round3Buy = actionLottery(state, me.id, 7);
assert(round3Buy === null, `round 3 lottery buy should succeed, got ${round3Buy}`);
assert(state.lottery.tickets.some((t) => t.playerId === me.id && t.number === 7), "round 3 ticket missing");
state.round = 4;
const round4Buy = actionLottery(state, me.id, 4);
assert(typeof round4Buy === "string", `round 4 lottery buy should be rejected, got ${round4Buy}`);
state.round = 5;
const round5Buy = actionLottery(state, me.id, 5);
assert(typeof round5Buy === "string", `round 5 lottery buy should be rejected, got ${round5Buy}`);
state.round = 6;
const round6Buy = actionLottery(state, me.id, 8);
assert(round6Buy === null, `round 6 lottery buy should succeed, got ${round6Buy}`);

me.position = 0;
const lockedBuy = actionStock(state, me.id, "PANDA", 1, "buy", false);
assert(typeof lockedBuy === "string" && lockedBuy.includes("第 31 轮"), `stock buy before round 31 should fail, got ${lockedBuy}`);
assert(typeof actionStock(state, me.id, "PANDA", 1, "sell", false) === "string", "stock sell before round 31 should fail");
assert(typeof actionStock(state, me.id, "PANDA", 1, "buy", true) === "string", "stock leverage before round 31 should fail");
assert(typeof actionStockConfirm(state, me.id) === "string" && String(actionStockConfirm(state, me.id)).includes("第 31 轮"), "stock confirm before round 31 should fail");
state.round = 31;
const blockedStock = actionStock(state, me.id, "PANDA", 1, "buy", false);
assert(typeof blockedStock === "string" && blockedStock.includes("股市"), `stock buy during normal turn should fail, got ${blockedStock}`);
me.position = STOCK_TILE_IDS[0];
const blockedOnTile = actionStock(state, me.id, "PANDA", 1, "buy", false);
assert(typeof blockedOnTile === "string" && blockedOnTile.includes("未开盘"), `standing on stock tile must stay view-only, got ${blockedOnTile}`);
assert(!canTradeStocks(state, me.id), "normal turn must not allow stock trades");
openGlobalStockMarket(state, me);
assert(state.stockMarket?.preOpenCompleted === true, "stock landing must complete the pre-open step");
assert(state.stockMarket?.step === "trading", `expected trading step, got ${state.stockMarket?.step}`);
assert(state.turnPhase === "awaitStockMarket", `stock open must pause the turn, got ${state.turnPhase}`);
const cashBefore = me.cash;
const openStock = actionStock(state, me.id, "PANDA", 1, "buy", false);
assert(openStock === null, `stock buy during global market should succeed, got ${openStock}`);
assert(me.stocks.PANDA.shares === 1, "stock buy did not add shares");
assert(me.cash < cashBefore, "stock buy did not spend cash");
assert(me.stocks.PANDA.spotAvgCost > 0, "spot average cost missing after buy");
assert(Array.isArray(state.marketHistory) && state.marketHistory[0] === MARKET_INDEX_BASE, "market index should start at 1000");
const avgAfterBuy = me.stocks.PANDA.spotAvgCost;
me.cash += 100000;
const secondBuy = actionStock(state, me.id, "PANDA", 1, "buy", false);
assert(secondBuy === null, `second stock buy should succeed, got ${secondBuy}`);
assert(me.stocks.PANDA.shares === 2, "second buy should add shares");
assert(me.stocks.PANDA.spotAvgCost === avgAfterBuy, "same-price add-on should keep average cost");
const sellOne = actionStock(state, me.id, "PANDA", 1, "sell", false);
assert(sellOne === null, `partial sell should succeed, got ${sellOne}`);
assert(me.stocks.PANDA.shares === 1, "partial sell should leave 1 share");
assert(me.stocks.PANDA.spotAvgCost === avgAfterBuy, "partial sell must keep average cost");
assert(String(state.lastAction?.text ?? "").includes("已实现盈亏"), `sell broadcast missing realized PnL: ${state.lastAction?.text}`);
me.position = 1;
const remoteSell = actionStock(state, me.id, "PANDA", 1, "sell", false);
assert(remoteSell === null, `players away from stock tiles must still trade while market is open, got ${remoteSell}`);
assert(me.stocks.PANDA.shares === 0, "remote sell during open market should clear shares");
for (const p of state.players.filter((x) => !x.bankrupt)) {
  assert(actionStockConfirm(state, p.id) === null, `confirm should succeed for ${p.id}`);
}
assert(state.stockMarket === null, "market must close after every eligible player confirms");
assert(state.turnPhase === "preRoll", `market close must auto-advance to the next preRoll, got ${state.turnPhase}`);
const blockedSell = actionStock(state, me.id, "PANDA", 1, "sell", false);
assert(typeof blockedSell === "string", `stock sell after market close should fail, got ${blockedSell}`);

assert(Array.isArray(state.lotteryHistory) && state.lotteryHistory.length === 0, "new game lotteryHistory must start empty");

const marketRule = tileRuleText(tileById(7));
assert(marketRule.includes("踩中黑市"), `market rule should mention landing: ${marketRule}`);
assert(marketRule.includes("限购 1 张"), `market rule should mention 1-card limit: ${marketRule}`);

const marketState = createLobbyState("TEST03B", "m0");
for (let i = 0; i < 6; i++) marketState.players.push(makePlayer(`m${i}`, `黑市${i}`, "fox", i, i === 0, i > 0));
assert(!startGame(marketState), "black market test game should start");
const shopper = marketState.players[0];
marketState.turnIndex = 0;
marketState.turnPhase = "preRoll";
shopper.cash = 20000;
shopper.position = 0;
assert(!canBuyBlackMarketCard(marketState, shopper.id), "cannot buy black market card before landing");
const offTileBuy = actionBuyCard(marketState, shopper.id);
assert(typeof offTileBuy === "string" && offTileBuy.includes("黑市"), `buy off black market tile should fail, got ${offTileBuy}`);

shopper.position = 7;
marketState.blackMarketLandedThisTurn = false;
marketState.blackMarketBuyLeft = 0;
const standOnlyBuy = actionBuyCard(marketState, shopper.id);
assert(typeof standOnlyBuy === "string" && standOnlyBuy.includes("黑市"), `starting turn on black market should not allow buy, got ${standOnlyBuy}`);

shopper.position = 5;
marketState.turnPhase = "preRoll";
const originalRandomMarket = Math.random;
Math.random = () => 0; // dice 1+1 = 2, from tile 5 onto black market tile 7
const landMarket = actionRoll(marketState, shopper.id);
Math.random = originalRandomMarket;
assert(landMarket === null, `roll onto black market should succeed, got ${landMarket}`);
assert(shopper.position === 7, `expected to land on black market tile 7, got ${shopper.position}`);
assert(tileById(shopper.position).kind === "market", "landed tile must be black market");
assert(marketState.blackMarketLandedThisTurn === true, "landing on black market should mark this turn");
assert(marketState.blackMarketBuyLeft === 1, `black market buy left should be 1, got ${marketState.blackMarketBuyLeft}`);
assert(canBuyBlackMarketCard(marketState, shopper.id), "landing on black market should allow 1 extra buy");
const cardsAfterLand = shopper.cards.length;
const cashAfterLand = shopper.cash;
const bought = actionBuyCard(marketState, shopper.id);
assert(bought === null, `buy card after landing on black market should succeed, got ${bought}`);
assert(shopper.cards.length === cardsAfterLand + 1, "black market buy should add 1 card");
assert(shopper.cash === cashAfterLand - 600, "black market buy should cost 600");
assert(marketState.blackMarketBuyLeft === 0, "black market buy should consume the visit purchase");
assert(!canBuyBlackMarketCard(marketState, shopper.id), "second buy on the same landing should be closed");
assert(marketState.lastAction?.fx === "cardDraw", `buy card should emit cardDraw fx, got ${marketState.lastAction?.fx}`);
assert(marketState.lastAction?.cardId, "card draw missing cardId");
assert(marketState.lastAction?.cardName, "card draw missing cardName");
assert(marketState.lastAction?.cardIcon, "card draw missing cardIcon");
assert(marketState.lastAction?.cardDesc, "card draw missing cardDesc");
assert(marketState.lastAction?.actorId === shopper.id, "card draw missing player id");
assert(marketState.lastAction?.cardMode === "draw", `card draw missing cardMode, got ${marketState.lastAction?.cardMode}`);
assert(Array.isArray(marketState.actionFeed) && marketState.actionFeed.length >= 1, "card draw should append actionFeed");
const secondMarketBuy = actionBuyCard(marketState, shopper.id);
assert(typeof secondMarketBuy === "string", `second black market buy should fail, got ${secondMarketBuy}`);

assert(marketState.turnIndex !== 0 || marketState.turnPhase === "preRoll", "buying the black market card should auto-advance the turn");
assert(actionEndTurn(marketState, shopper.id) === null, "stale end turn after black market auto-advance must stay idempotent");
assert(marketState.blackMarketLandedThisTurn === false, "ending turn should clear black market landing");
assert(marketState.blackMarketBuyLeft === 0, "ending turn should clear black market buy left");
for (let i = 1; i < 6; i++) {
  marketState.turnIndex = i;
  marketState.turnPhase = "postRoll";
  const other = marketState.players[i];
  const otherBuy = actionBuyCard(marketState, other.id);
  assert(typeof otherBuy === "string", `other player buy without landing should fail, got ${otherBuy}`);
  assert(actionEndTurn(marketState, other.id) === null, `player ${i} should be able to end turn`);
}
assert(marketState.turnIndex === 0, `should return to first player, got ${marketState.turnIndex}`);
assert(shopper.position === 7, "shopper should still stand on black market next turn");
assert(marketState.turnPhase === "preRoll", `next turn should start preRoll, got ${marketState.turnPhase}`);
assert(!canBuyBlackMarketCard(marketState, shopper.id), "next turn standing on black market should not allow buy");
const nextTurnBuy = actionBuyCard(marketState, shopper.id);
assert(typeof nextTurnBuy === "string" && nextTurnBuy.includes("黑市"), `next turn buy without landing should fail, got ${nextTurnBuy}`);

shopper.cash = 1_000_000;
shopper.position = 7;
for (let i = 0; i < 130; i++) {
  marketState.turnIndex = 0;
  marketState.turnPhase = "postRoll";
  marketState.pending = null;
  marketState.blackMarketLandedThisTurn = true;
  marketState.blackMarketBuyLeft = 1;
  const err = actionBuyCard(marketState, shopper.id);
  assert(err === null, `bulk card buy ${i} failed: ${err}`);
}
assert(marketState.actionFeed.length === 120, `actionFeed should retain 120 events, got ${marketState.actionFeed.length}`);

const seizeState = createLobbyState("TEST04", "s0");
for (let i = 0; i < 6; i++) seizeState.players.push(makePlayer(`s${i}`, `征地${i}`, "panda", i, i === 0, i > 0));
assert(!startGame(seizeState), "seize test game should start");
const buyer = seizeState.players[0];
const victim = seizeState.players[1];
seizeState.turnIndex = 0;
seizeState.turnPhase = "preRoll";
buyer.cards = ["forcebuy"];
buyer.cash = 50000;
victim.cash = 1000;
const weihaiId = cityTileByName("威海")?.id;
assert(typeof weihaiId === "number", "威海 tile missing");
seizeState.tiles[weihaiId].ownerId = victim.id;
seizeState.tiles[weihaiId].level = 2;
seizeState.tiles[weihaiId].propertyType = "signature";
const expected = propertyCurrentValue("威海", tileById(weihaiId).price, 2, "signature");
assert(expected > (tileById(weihaiId).price ?? 0), "seize value must include buildings");
const buyerCash = buyer.cash;
const victimCash = victim.cash;
const seized = actionUseCard(seizeState, buyer.id, "forcebuy", { tileId: weihaiId });
assert(seized === null, `seize should succeed, got ${seized}`);
assert(seizeState.lastAction?.fx === "cardUse", `card use should emit cardUse fx, got ${seizeState.lastAction?.fx}`);
assert(String(seizeState.lastAction?.fxText ?? "").includes("目标：威海"), `card use fx missing target: ${seizeState.lastAction?.fxText}`);
assert(seizeState.tiles[weihaiId].ownerId === buyer.id, "seize must transfer ownership");
assert(seizeState.tiles[weihaiId].level === 2 && seizeState.tiles[weihaiId].propertyType === "signature", "seize must keep buildings");
assert(buyer.cash === buyerCash - expected, `seize buyer cash ${buyer.cash} != ${buyerCash - expected}`);
assert(victim.cash === victimCash + expected, `seize victim cash ${victim.cash} != ${victimCash + expected}`);

const buyState = createLobbyState("TEST05", "b0");
for (let i = 0; i < 6; i++) buyState.players.push(makePlayer(`b${i}`, `买地${i}`, "panda", i, i === 0, i > 0));
assert(!startGame(buyState), "buy-build test should start");
const builder = buyState.players[0];
buyState.turnIndex = 0;
buyState.turnPhase = "awaitBuy";
buyState.pending = { type: "buy", tileId: weihaiId, price: tileById(weihaiId).price };
builder.position = weihaiId;
builder.cash = 20000;
const boughtLand = actionBuy(buyState, builder.id, true);
assert(boughtLand === null, `buy city should succeed, got ${boughtLand}`);
assert(buyState.turnPhase === "awaitBuild", `first purchase should offer Lv1 build, got ${buyState.turnPhase}`);
assert(buyState.pending?.type === "build", "first purchase pending build missing");

const multi = createLobbyState("TEST02", "h0");
multi.players.push(makePlayer("h0", "房主", "panda", 0, true, false));
multi.players.push(makePlayer("h1", "客人", "fox", 1, false, false));
for (let i = 2; i < 6; i++) multi.players.push(makePlayer(`b${i}`, `电脑${i}`, "cat", i, false, true));
assert(!startGame(multi), "multi-human room should start");
const denied = actionEndGame(multi, "h1");
assert(typeof denied === "string", `non-host in multi-human room should not end the game, got ${denied}`);
assert(multi.phase === "playing", "denied endGame must leave the match playing");
const doublesState = createLobbyState("TEST03", "d0");
for (let i = 0; i < 6; i++) {
  doublesState.players.push(makePlayer(`d${i}`, `双骰${i}`, "panda", i, i === 0, i > 0));
}
assert(!startGame(doublesState), "doubles test game should start");
const roller = doublesState.players[0];
doublesState.turnIndex = 0;
doublesState.turnPhase = "preRoll";
roller.position = 8;
roller.jailTurns = 0;
roller.hospitalTurns = 0;
const originalRandom = Math.random;
Math.random = () => 0.2; // randInt(1,6) => 2
const rolled = actionRoll(doublesState, roller.id);
Math.random = originalRandom;
assert(rolled === null, `doubles roll should succeed, got ${rolled}`);
assert(doublesState.dice?.[0] === 2 && doublesState.dice?.[1] === 2, `expected doubles 2+2, got ${doublesState.dice}`);
if (doublesState.turnPhase === "awaitBuy") {
  assert(actionBuy(doublesState, roller.id, false) === null, "skip buy after doubles should succeed");
}
if (doublesState.turnPhase === "awaitBuild") {
  assert(actionSkipBuild(doublesState, roller.id) === null, "skip build after doubles should succeed");
}
if (doublesState.turnPhase === "awaitUpgrade") {
  assert(actionSkipUpgrade(doublesState, roller.id) === null, "skip upgrade after doubles should succeed");
}
if (doublesState.players[doublesState.turnIndex]?.id === roller.id && doublesState.turnPhase === "postRoll") {
  assert(actionEndTurn(doublesState, roller.id) === null, "black-market hold after doubles can still be skipped");
}
assert(doublesState.turnIndex !== 0, `doubles must not keep the same player, turnIndex=${doublesState.turnIndex}`);
assert(doublesState.turnPhase === "preRoll", `next player should be ready to roll, got ${doublesState.turnPhase}`);
const secondRoll = actionRoll(doublesState, roller.id);
assert(typeof secondRoll === "string", `same player must not roll twice after doubles, got ${secondRoll}`);

const ended = actionEndGame(state, me.id);
assert(ended === null, `host endGame should settle, got ${ended}`);
assert(state.phase === "ended", `endGame should set phase ended, got ${state.phase}`);
assert(state.turnPhase === "ended", `endGame should set turnPhase ended, got ${state.turnPhase}`);
assert(state.winnerId, "endGame should set winnerId");
const ranked = [...state.players].sort((a, b) => {
  if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
  return b.netWorth - a.netWorth;
});
assert(state.winnerId === ranked[0]?.id, `winner should be net-worth leader, got ${state.winnerId}`);
const again = actionEndGame(state, me.id);
assert(typeof again === "string", "ending an already settled game should fail");

const godState = createLobbyState("TEST06", "g0");
for (let i = 0; i < 6; i++) godState.players.push(makePlayer(`g${i}`, `股神${i}`, "panda", i, i === 0, i > 0));
assert(!startGame(godState), "stock god test should start");
assert(godState.stockGodId === null, "stock god seat should start empty");
assert(pickStockGod(godState.players) === null, "no profit means no stock god");
godState.players[1].stockRealizedPnl = 800;
godState.players[1].stocks.PANDA.shares = 10;
godState.players[1].stocks.PANDA.spotAvgCost = 100;
godState.stocks.find((s) => s.symbol === "PANDA").price = 180;
godState.players[2].stockRealizedPnl = 200;
refreshNetWorth(godState);
const expectedPnl = playerStockNetPnl(800, godState.stocks, godState.players[1].stocks);
assert(godState.players[1].stockNetPnl === expectedPnl, `stock net pnl ${godState.players[1].stockNetPnl} != ${expectedPnl}`);
assert(expectedPnl > 0, "stock god candidate must be profitable");
assert(godState.stockGodId === "g1", `stock god should be g1, got ${godState.stockGodId}`);
assert(godState.actionFeed.some((a) => String(a.text).includes("股神易主")), "stock god change should enter history");

const hypeState = createLobbyState("TEST07", "hype0");
for (let i = 0; i < 6; i++) hypeState.players.push(makePlayer(`hype${i}`, `喜报${i}`, "fox", i, i === 0, i > 0));
assert(!startGame(hypeState), "stock hype test should start");
hypeState.round = 31;
const trader = hypeState.players[0];
hypeState.turnIndex = 0;
trader.position = STOCK_TILE_IDS[0];
trader.cash = 100000;
const panda = hypeState.stocks.find((s) => s.symbol === "PANDA");
panda.price = 100;
panda.prev = 100;
openGlobalStockMarket(hypeState, trader);
panda.price = 100;
panda.prev = 100;
assert(actionStock(hypeState, trader.id, "PANDA", 20, "buy", false) === null, "hype buy should succeed");
panda.price = 200;
assert(isStockSellHype(2000, 2000), "sell hype helper should trigger at +100% / +2000");
assert(actionStock(hypeState, trader.id, "PANDA", 20, "sell", false) === null, "hype sell should succeed");
assert(
  hypeState.actionFeed.some((a) => String(a.title).includes("股市大赚全球喜报") && String(a.text).includes("熊猫科技")),
  `missing stock hype history: ${hypeState.actionFeed.map((a) => a.title).join(" | ")}`,
);

const nightState = createLobbyState("TEST08", "n0");
for (let i = 0; i < 6; i++) nightState.players.push(makePlayer(`n${i}`, `夜市${i}`, "cat", i, i === 0, i > 0));
assert(!startGame(nightState), "nightmarket test should start");
const visitor = nightState.players[0];
const owner = nightState.players[1];
const hangzhou = cityTileByName("杭州");
assert(hangzhou, "杭州 missing");
nightState.tiles[hangzhou.id].ownerId = owner.id;
nightState.tiles[hangzhou.id].level = 2;
nightState.tiles[hangzhou.id].propertyType = "nightmarket";
const originalRandom2 = Math.random;
Math.random = () => 0.99; // lucky = 6
const crit = computeCityToll(nightState, hangzhou.id, visitor, true);
Math.random = originalRandom2;
assert(crit.critMult === 2.8, `nightmarket crit mult expected 2.8, got ${crit.critMult}`);
assert(crit.note.includes("夜市暴击 ×2.8"), `nightmarket note missing multiplier: ${crit.note}`);
Math.random = () => 0.2; // lucky = 2
const normal = computeCityToll(nightState, hangzhou.id, visitor, true);
Math.random = originalRandom2;
assert(normal.critMult === null, "non-crit nightmarket roll should not mark crit");
assert(normal.note.includes("夜市幸运骰"), `normal nightmarket note mismatch: ${normal.note}`);

function startSix(code) {
  return startPlayers(code, 6);
}

function startPlayers(code, n) {
  const s = createLobbyState(code, `${code}-0`);
  for (let i = 0; i < n; i++) s.players.push(makePlayer(`${code}-${i}`, `测试${i}`, "panda", i, i === 0, i > 0));
  assert(!startGame(s), `${code} should start`);
  s.turnIndex = 0;
  s.turnPhase = "preRoll";
  s.players[0].jailTurns = 0;
  s.players[0].hospitalTurns = 0;
  return s;
}

function passStartByMove(state, player) {
  player.cash = Math.max(player.cash, 30000);
  player.position = 41;
  const before = player.cash;
  moveAlong(state, player, 1);
  return player.cash - before;
}

function rollExact(state, player, from, d1, d2) {
  player.position = from;
  player.cash = Math.max(player.cash, 30000);
  state.turnIndex = player.seat;
  state.turnPhase = "preRoll";
  state.pending = null;
  const original = Math.random;
  const seq = [(d1 - 1) / 6 + 0.01, (d2 - 1) / 6 + 0.01];
  let i = 0;
  Math.random = () => seq[Math.min(i++, seq.length - 1)];
  const err = actionRoll(state, player.id);
  Math.random = original;
  return err;
}

const lotteryLoop = startSix("LOT3");
assert(TILES.every((t) => t.kind !== "lottery"), "lottery board tiles must stay removed");
for (let round = 1; round <= 2; round++) {
  for (let i = 0; i < 6; i++) {
    lotteryLoop.turnIndex = i;
    lotteryLoop.turnPhase = "postRoll";
    lotteryLoop.pending = null;
    assert(actionEndTurn(lotteryLoop, lotteryLoop.players[i].id) === null, `end turn round ${round} player ${i}`);
  }
}
assert(lotteryLoop.round === 3, `expected round 3 after two full loops, got ${lotteryLoop.round}`);
assert(lotteryLoop.lotteryHistory.length >= 1, "lottery must still draw on round 3 with 0 board tiles");
assert((lotteryLoop.lottery.lastWinningNumbers ?? []).length === 4, "round 3 lottery draw must produce 4 numbers");
assert(lotteryLoop.lottery.jackpot >= 3000, "jackpot rollover/base must remain after empty draw");
lotteryLoop.round = 3;
lotteryLoop.players[0].lotteryPromptedRound = 0;
assert(actionLottery(lotteryLoop, lotteryLoop.players[0].id, 6) === null, "lottery buy must still work on round 3 without board tiles");

const commerceState = startSix("COM1");
const commercePlayer = commerceState.players[0];
assert(rollExact(commerceState, commercePlayer, 12, 1, 1) === null, "roll onto commerce should succeed");
assert(commercePlayer.position === 14, `expected commerce tile 14, got ${commercePlayer.position}`);
assert(tileById(14).kind === "commerce", "tile 14 must be commerce");
assert(
  commerceState.turnPhase === "awaitCommerceSelect" || commerceState.turnPhase === "preRoll",
  `commerce landing must resolve or wait for 网红探店 selection, got ${commerceState.turnPhase}`,
);
assert(String(commerceState.lastAction?.title ?? "").includes("商业风云") || commerceState.log.some((l) => l.text.includes("商业风云")), "commerce landing must notify");
assert(commerceState.log.some((l) => l.text.includes("个人事件骰")), "commerce landing must roll an independent event die");

const stayState = startSix("RAIL1");
const stayPlayer = stayState.players[0];
assert(rollExact(stayState, stayPlayer, 0, 2, 2) === null, "roll onto 北京南站 should succeed");
assert(stayPlayer.position === 5, `expected rail tile 5, got ${stayPlayer.position}`);
assert(stayState.turnPhase === "awaitBuy", `unowned rail should prompt buy, got ${stayState.turnPhase}`);
assert(stayState.pending?.price === RAIL_PRICE, `rail buy price ${stayState.pending?.price} != ${RAIL_PRICE}`);
assert(actionBuy(stayState, stayPlayer.id, false) === null, "skip rail buy should succeed");
assert(stayState.turnPhase === "awaitRailTransfer", `after rail settlement should offer transfer, got ${stayState.turnPhase}`);
const staySnap = snapshot(stayState);
assert(staySnap.pending?.type === "railTransfer", "reconnect snapshot must keep rail transfer pending");
assert(staySnap.turnPhase === "awaitRailTransfer", "reconnect snapshot must keep awaitRailTransfer");
assert(staySnap.railLandedByMove === true, "reconnect snapshot must keep railLandedByMove");
assert(actionRailTransfer(stayState, stayPlayer.id, null) === null, "stay at current rail should succeed");
assert(stayPlayer.position === 5, "stay must keep current station");
assert(stayState.turnPhase === "preRoll", `stay should auto-advance after settlement, got ${stayState.turnPhase}`);
assert(stayState.pending === null, "stay must clear transfer pending");

const buyDest = startSix("RAIL2");
const buyerRail = buyDest.players[0];
assert(rollExact(buyDest, buyerRail, 0, 2, 2) === null, "roll to rail for transfer-buy");
assert(actionBuy(buyDest, buyerRail.id, false) === null, "skip first rail buy");
assert(actionRailTransfer(buyDest, buyerRail.id, 16) === null, "transfer to unowned 上海虹桥站 should succeed");
assert(buyerRail.position === 16, `transfer should arrive at 16, got ${buyerRail.position}`);
assert(buyDest.turnPhase === "awaitBuy", `unowned destination should prompt buy, got ${buyDest.turnPhase}`);
assert(buyDest.pending?.tileId === 16, "destination buy tile mismatch");
assert(actionBuy(buyDest, buyerRail.id, true) === null, "buy destination rail should succeed");
assert(buyDest.tiles[16].ownerId === buyerRail.id, "destination rail ownership missing");
if (buyDest.turnPhase === "awaitUpgrade") {
  assert(actionSkipUpgrade(buyDest, buyerRail.id) === null, "skip destination rail upgrade");
}
assert(buyDest.turnPhase !== "awaitRailTransfer", "destination arrival must not offer a second transfer");
assert(buyDest.railTransferUsedThisTurn === true || buyDest.turnIndex !== 0, "transfer flag must stay used until the turn advances");
assert(actionRailTransfer(buyDest, buyerRail.id, 5) !== null, "second transfer in the same turn must fail");

const enemyState = startSix("RAIL3");
const rider = enemyState.players[0];
const railOwner = enemyState.players[1];
enemyState.tiles[16].ownerId = railOwner.id;
enemyState.tiles[16].level = 1;
enemyState.tiles[5].level = 1;
assert(rollExact(enemyState, rider, 0, 2, 2) === null, "roll to first rail for enemy transfer");
assert(actionBuy(enemyState, rider.id, false) === null, "skip first rail");
enemyState.tiles[5].ownerId = railOwner.id;
assert(railToll(enemyState, railOwner.id, 16) === 800, `owner with 2 rails should charge 800, got ${railToll(enemyState, railOwner.id, 16)}`);
assert(currentRailToll(enemyState, 16) === 800, "current rail toll helper mismatch");
const riderCash = rider.cash;
const ownerCash = railOwner.cash;
assert(actionRailTransfer(enemyState, rider.id, 16) === null, "transfer to enemy rail should succeed");
assert(rider.cash === riderCash - 800, `enemy rail toll expected 800, cash ${rider.cash} from ${riderCash}`);
assert(railOwner.cash === ownerCash + 800, "owner should receive rail toll");
assert(enemyState.turnPhase !== "awaitRailTransfer", "enemy destination must not reopen transfer");

const selfState = startSix("RAIL4");
const selfRider = selfState.players[0];
selfState.tiles[16].ownerId = selfRider.id;
assert(rollExact(selfState, selfRider, 0, 2, 2) === null, "roll to rail for self transfer");
assert(actionBuy(selfState, selfRider.id, false) === null, "skip first rail before self transfer");
const selfCash = selfRider.cash;
assert(actionRailTransfer(selfState, selfRider.id, 16) === null, "transfer to own rail should succeed");
assert(selfRider.cash === selfCash, "own destination rail must charge ¥0");
if (selfState.turnPhase === "awaitUpgrade") {
  assert(actionSkipUpgrade(selfState, selfRider.id) === null, "skip own rail upgrade after transfer");
}
assert(selfState.turnPhase === "preRoll" || selfState.turnIndex !== 0, "self destination should auto-advance after settlement");

const mortState = startSix("RAIL5");
const mortRider = mortState.players[0];
const mortOwner = mortState.players[1];
mortState.tiles[16].ownerId = mortOwner.id;
mortState.tiles[16].mortgaged = true;
assert(currentRailToll(mortState, 16) === 0, "mortgaged rail current toll must be 0");
assert(rollExact(mortState, mortRider, 0, 2, 2) === null, "roll to rail for mortgaged transfer");
assert(actionBuy(mortState, mortRider.id, false) === null, "skip first rail before mortgaged transfer");
const mortCash = mortRider.cash;
assert(actionRailTransfer(mortState, mortRider.id, 16) === null, "transfer to mortgaged rail should succeed");
assert(mortRider.cash === mortCash, "mortgaged destination must charge ¥0");

const salaryState = startSix("RAIL6");
const salaryPlayer = salaryState.players[0];
salaryState.tiles[16].ownerId = salaryPlayer.id;
assert(rollExact(salaryState, salaryPlayer, 14, 1, 1) === null, "roll onto 上海虹桥站");
assert(salaryPlayer.position === 16, `expected 上海虹桥站, got ${salaryPlayer.position}`);
if (salaryState.turnPhase === "awaitUpgrade") {
  assert(actionSkipUpgrade(salaryState, salaryPlayer.id) === null, "skip own rail upgrade");
}
assert(salaryState.turnPhase === "awaitRailTransfer", "own rail landing should offer transfer");
const salaryCash = salaryPlayer.cash;
salaryState.tiles[10].trap = "bomb";
salaryState.tiles[10].trapOwnerId = salaryState.players[1].id;
assert(actionRailTransfer(salaryState, salaryPlayer.id, 5) === null, "transfer across start should succeed");
assert(salaryPlayer.position === 5, "transfer must land on destination rail");
assert(salaryPlayer.cash === salaryCash, "transfer must not pay passing-start salary or intermediate fees");
assert(salaryPlayer.hospitalTurns === 0, "transfer must not trigger intermediate bomb");
assert(salaryState.tiles[10].trap === "bomb", "intermediate bomb must remain untriggered");
assert(salaryState.turnPhase === "awaitBuy", "unowned destination after transfer should prompt buy");
assert(actionBuy(salaryState, salaryPlayer.id, false) === null, "skip destination buy");
assert(salaryState.turnPhase !== "awaitRailTransfer", "no second transfer after destination settlement");

const valueState = startSix("RAIL7");
const valuePlayer = valueState.players[0];
assert(rollExact(valueState, valuePlayer, 0, 2, 2) === null, "roll to rail for valuation");
const cashBeforeRailBuy = valuePlayer.cash;
assert(actionBuy(valueState, valuePlayer.id, true) === null, "buy rail at listed price");
if (valueState.turnPhase === "awaitUpgrade") {
  assert(actionSkipUpgrade(valueState, valuePlayer.id) === null, "skip rail upgrade after purchase");
}
assert(valueState.turnPhase === "awaitRailTransfer", "after buying rail should offer transfer");
assert(actionRailTransfer(valueState, valuePlayer.id, null) === null, "stay after buying rail");
refreshNetWorth(valueState);
assert(valuePlayer.cash === cashBeforeRailBuy - RAIL_PRICE, `rail purchase cash mismatch: ${valuePlayer.cash}`);
assert(valuePlayer.netWorth === cashBeforeRailBuy, `rail valuation must use purchase price, netWorth=${valuePlayer.netWorth}`);
const cashBeforeMortgage = valuePlayer.cash;
const worthBeforeMortgage = valuePlayer.netWorth;
assert(actionMortgage(valueState, valuePlayer.id, 5, true) === null, "mortgage rail should succeed");
assert(valuePlayer.cash === cashBeforeMortgage + RAIL_PRICE * 0.5, `mortgage payout must be 50% of ${RAIL_PRICE}`);
refreshNetWorth(valueState);
assert(valuePlayer.netWorth === worthBeforeMortgage, `mortgaged rail valuation mismatch, netWorth=${valuePlayer.netWorth}`);
const redeemCost = Math.round(RAIL_PRICE * 0.5 * 1.1);
assert(actionMortgage(valueState, valuePlayer.id, 5, false) === null, "redeem rail should succeed");
assert(valuePlayer.cash === cashBeforeMortgage + RAIL_PRICE * 0.5 - redeemCost, "redeem cost must use rail purchase base");

function confirmAllHumansAndBots(s) {
  runAiStockMarket(s);
  for (const p of s.players.filter((x) => !x.bankrupt)) {
    if (!s.stockMarket) break;
    if (!s.stockMarket.confirmations[p.id]) {
      assert(actionStockConfirm(s, p.id) === null, `manual confirm failed for ${p.id}`);
    }
  }
}

function assertLockedStockLanding(code, round) {
  const locked = startSix(code);
  locked.round = round;
  const lander = locked.players[0];
  const pricesBefore = locked.stocks.map((s) => s.price);
  const historyBefore = locked.marketHistory.length;
  assert(rollExact(locked, lander, prevActive(round, 41, 2), 1, 1) === null, `round ${round} roll onto stock tile should succeed`);
  assert(lander.position === 41, `round ${round} expected stock tile 41, got ${lander.position}`);
  assert(locked.stockMarket == null, `round ${round} stock landing must not open stockSession`);
  assert(locked.turnPhase === "preRoll" || locked.turnIndex !== 0, `round ${round} locked stock landing must not stall the turn, got ${locked.turnPhase}`);
  assert(locked.stocks.every((s, i) => s.price === pricesBefore[i]), `round ${round} locked stock landing must not change prices`);
  assert(locked.marketHistory.length === historyBefore, `round ${round} locked stock landing must not tick market history`);
  const notice = stockMarketLockedNotice(round);
  assert(
    locked.log.some((l) => l.text.includes(notice) || (l.text.includes("第 31 轮") && l.text.includes(`当前第 ${round}/60 轮`))),
    `round ${round} locked landing must log the unlock notice`,
  );
  assert(
    locked.actionFeed.some((a) => String(a.text).includes("第 31 轮") && String(a.text).includes(`当前第 ${round}/60 轮`)),
    `round ${round} locked landing must enter history/world channel`,
  );
  assert(typeof actionStock(locked, lander.id, "PANDA", 1, "buy", false) === "string", `round ${round} buy must be rejected`);
  assert(String(actionStock(locked, lander.id, "PANDA", 1, "buy", false)).includes("第 31 轮"), `round ${round} buy reject must mention round 31`);
  assert(typeof actionStock(locked, lander.id, "HOTPOT", 1, "sell", false) === "string", `round ${round} sell must be rejected`);
  assert(typeof actionStock(locked, lander.id, "PANDA", 1, "buy", true) === "string", `round ${round} leverage must be rejected`);
  assert(typeof actionStockConfirm(locked, lander.id) === "string", `round ${round} confirm must be rejected`);
  lander.stocks.PANDA.shares = 8;
  assert(
    !eligibleCommerceEvents(locked, lander, "crisis").some((e) => e.id === "secretary"),
    `round ${round} 帅哥秘书的谗言 must stay ineligible even with tradable stock`,
  );
  assert(actionEndTurn(locked, lander.id) === null, `round ${round} locked stock landing must allow ending the turn`);
  assert(locked.turnIndex !== 0 || locked.turnPhase === "preRoll", `round ${round} locked stock landing must continue play`);
}

assertLockedStockLanding("STKLOCK1", 1);
assertLockedStockLanding("STKLOCK30", 30);

const unlockAnnounce = startSix("STK51A");
unlockAnnounce.round = 30;
for (let i = 0; i < 6; i++) {
  unlockAnnounce.turnIndex = i;
  unlockAnnounce.turnPhase = "postRoll";
  unlockAnnounce.pending = null;
  unlockAnnounce.players[i].hospitalTurns = 0;
  unlockAnnounce.players[i].jailTurns = 0;
  assert(actionEndTurn(unlockAnnounce, unlockAnnounce.players[i].id) === null, `end round 30 turn for player ${i}`);
}
assert(unlockAnnounce.round === 31, `round 30 wrap must enter round 31, got ${unlockAnnounce.round}`);
assert(unlockAnnounce.log.some((l) => l.text.includes(STOCK_MARKET_UNLOCK_ANNOUNCEMENT) || l.text.includes(MAP_EXPANSION_ANNOUNCEMENT)), "entering round 31 must announce stock market unlock in log");
assert(
  unlockAnnounce.actionFeed.some((a) => String(a.text).includes(STOCK_MARKET_UNLOCK_ANNOUNCEMENT) || String(a.title).includes("第 31 轮开启") || String(a.title).includes("全球股市正式开市")),
  "entering round 31 must announce stock market unlock in history",
);
assert(unlockAnnounce.activeTileIds.length === 42, `round 31 must expand to 42 tiles, got ${unlockAnnounce.activeTileIds.length}`);

const viewOnly = startSix("STK0");
viewOnly.round = 31;
const viewer = viewOnly.players[0];
viewer.position = STOCK_TILE_IDS[0];
viewOnly.turnPhase = "postRoll";
assert(typeof actionStock(viewOnly, viewer.id, "PANDA", 1, "buy", false) === "string", "normal-turn buy must be rejected even on a stock tile");
assert(typeof actionStock(viewOnly, viewer.id, "HOTPOT", 1, "sell", false) === "string", "normal-turn sell must be rejected");

const landState = startSix("STK1");
landState.round = 31;
const lander = landState.players[0];
const other = landState.players[1];
other.isBot = false;
other.connected = true;
other.position = 0;
lander.cash = 50000;
other.cash = 50000;
const pricesBefore = landState.stocks.map((s) => s.price);
const historyBefore = landState.marketHistory.length;
assert(rollExact(landState, lander, prevActive(31, 41, 2), 1, 1) === null, "roll onto stock tile should succeed");
assert(lander.position === 41, `expected stock tile 41, got ${lander.position}`);
assert(tileById(41).kind === "stock", "tile 41 must be stock");
assert(landState.stockMarket?.preOpenCompleted === true, "landing must run the pre-open step");
assert(landState.stockMarket?.step === "trading", "landing must open free trading after pre-open");
assert(landState.turnPhase === "awaitStockMarket", `landing must pause into awaitStockMarket, got ${landState.turnPhase}`);
assert(landState.marketHistory.length === historyBefore + 1, "landing must tick market history once");
assert(landState.stocks.every((s, i) => s.prev === pricesBefore[i]), "landing must snapshot previous quotes once");
assert(typeof actionRoll(landState, lander.id) === "string", "dice roll must be blocked while global market is open");
assert(typeof actionEndTurn(landState, lander.id) === "string", "end turn must be blocked while global market is open");
assert(actionStock(landState, other.id, "PANDA", 2, "buy", false) === null, "off-tile player must buy during open market");
assert(actionStock(landState, other.id, "PANDA", 1, "buy", true) === null, "off-tile player must use leverage during open market");
assert(actionStock(landState, other.id, "PANDA", 1, "sell", false) === null, "off-tile player must sell during open market");
assert(other.stocks.PANDA.shares === 1, "multiple remote trades should leave remaining spot shares");
assert(other.stocks.PANDA.levShares === 1, "leverage buy should remain after partial spot sell");
const midProgress = stockMarketConfirmProgress(landState.stockMarket, landState.players);
assert(midProgress.confirmed === 0 && midProgress.total === 6, `fresh market progress mismatch: ${midProgress.confirmed}/${midProgress.total}`);
assert(actionStockConfirm(landState, other.id) === null, "first confirm should succeed");
const afterOne = stockMarketConfirmProgress(landState.stockMarket, landState.players);
assert(afterOne.confirmed === 1, `progress should be 1 after one confirm, got ${afterOne.confirmed}`);
assert(landState.stockMarket !== null, "market must stay open until every eligible player confirms");
assert(typeof actionStock(landState, other.id, "HOTPOT", 1, "buy", false) === "string", "confirmed player cannot keep trading");
const landSnap = snapshot(landState);
assert(landSnap.stockMarket?.step === "trading", "reconnect snapshot must keep trading step");
assert(landSnap.stockMarket?.confirmations[other.id] === true, "reconnect snapshot must keep confirmation progress");
assert(landSnap.turnPhase === "awaitStockMarket", "reconnect snapshot must keep paused turn");
assert(typeof landSnap.stockMarket?.timeoutAt === "number", "reconnect snapshot must keep countdown deadline");
confirmAllHumansAndBots(landState);
assert(landState.stockMarket === null, "market must close after all eligible confirms");
assert(landState.turnIndex === 1, `closing the market must auto-advance once, got ${landState.turnIndex}`);
assert(landState.turnPhase === "preRoll", `after close next player should be preRoll, got ${landState.turnPhase}`);
assert(actionEndTurn(landState, lander.id) === null, "stale endTurn after market auto-advance must stay idempotent");
assert(landState.turnIndex === 1, `stale endTurn must not skip another player, got ${landState.turnIndex}`);

const bankruptState = startSix("STK2");
bankruptState.round = 31;
const live = bankruptState.players[0];
const dead = bankruptState.players[5];
dead.bankrupt = true;
live.cash = 40000;
openGlobalStockMarket(bankruptState, live);
const bankruptProgress = stockMarketConfirmProgress(bankruptState.stockMarket, bankruptState.players);
assert(bankruptProgress.total === 5, `bankrupt players must be excluded, total=${bankruptProgress.total}`);
assert(typeof actionStock(bankruptState, dead.id, "PANDA", 1, "buy", false) === "string", "bankrupt players cannot trade");
assert(typeof actionStockConfirm(bankruptState, dead.id) === "string", "bankrupt players are not required to confirm");
runAiStockMarket(bankruptState);
assert(bankruptState.players.filter((p) => p.isBot && !p.bankrupt).every((p) => bankruptState.stockMarket?.confirmations[p.id]), "AI players must confirm automatically");
assert(bankruptState.stockMarket !== null, "human player must still confirm after AI auto-confirm");
assert(actionStockConfirm(bankruptState, live.id) === null, "remaining human confirm should close market");
assert(bankruptState.stockMarket === null, "AI + remaining human confirms must close the market");

const timeoutState = startSix("STK3");
timeoutState.round = 31;
const timeoutPlayer = timeoutState.players[0];
timeoutPlayer.cash = 40000;
for (const p of timeoutState.players) p.isBot = false;
openGlobalStockMarket(timeoutState, timeoutPlayer);
assert(timeoutState.stockMarket?.timeoutMs > 0, "market timeout must be configured");
assert(actionStockConfirm(timeoutState, timeoutPlayer.id) === null, "one player can confirm before timeout");
assert(timeoutState.stockMarket !== null, "market stays open with unconfirmed players");
assert(timeoutStockMarket(timeoutState) === true, "timeout must auto-confirm remaining players");
assert(timeoutState.stockMarket === null, "timeout must close the market");
assert(timeoutState.turnPhase === "preRoll", "timeout must auto-advance after the paused turn settles");
assert(actionEndTurn(timeoutState, timeoutPlayer.id) === null, "stale endTurn after timeout resume must stay idempotent");

function giveCity(state, player, tileId, level = 1, propertyType = "residential") {
  state.tiles[tileId].ownerId = player.id;
  state.tiles[tileId].level = level;
  state.tiles[tileId].propertyType = propertyType;
  state.tiles[tileId].mortgaged = false;
}

function adjustedToll(state, tileId, visitor) {
  const base = computeCityToll(state, tileId, visitor, false).toll;
  return applyCommerceTollAdjustments(state, tileId, visitor, base).toll;
}

function cycleToPlayer(state, player) {
  const current = state.players[state.turnIndex];
  state.turnPhase = "postRoll";
  state.pending = null;
  assert(actionEndTurn(state, current.id) === null, `end current turn before cycling to ${player.name}`);
  let guard = 0;
  while (state.players[state.turnIndex]?.id !== player.id && guard < 12) {
    const cur = state.players[state.turnIndex];
    state.turnPhase = "postRoll";
    state.pending = null;
    state.players[cur.seat].hospitalTurns = 0;
    state.players[cur.seat].hotelTurns = 0;
    state.players[cur.seat].jailTurns = 0;
    assert(actionEndTurn(state, cur.id) === null, `end turn to reach ${player.name}`);
    guard += 1;
  }
  assert(state.players[state.turnIndex]?.id === player.id, `failed to cycle to ${player.name}`);
}

const dieRoute = startSix("COM2");
const diePlayer = dieRoute.players[0];
diePlayer.position = 14;
assert(resolveCommerceLanding(dieRoute, diePlayer, 2) === "done" || dieRoute.turnPhase === "awaitCommerceSelect", "crisis die should resolve");
assert(dieRoute.log.some((l) => l.text.includes("事件骰 2") && l.text.includes("商业危机")), "die 2 must enter crisis pool");
const dieOpp = startSix("COM3");
dieOpp.players[0].position = 14;
resolveCommerceLanding(dieOpp, dieOpp.players[0], 5);
assert(dieOpp.log.some((l) => l.text.includes("事件骰 5") && l.text.includes("商业机遇")), "die 5 must enter opportunity pool");

const eligEmpty = startSix("COM4");
const emptyP = eligEmpty.players[0];
const oppEmpty = eligibleCommerceEvents(eligEmpty, emptyP, "opportunity").map((e) => e.id);
const criEmpty = eligibleCommerceEvents(eligEmpty, emptyP, "crisis").map((e) => e.id);
assert(!oppEmpty.includes("influencer") && !oppEmpty.includes("celebrity"), "no-property player must exclude 网红探店/明星代言");
assert(!criEmpty.includes("secretary") && !criEmpty.includes("badreview"), "no-stock/property player must exclude 秘书/差评");
assert(oppEmpty.includes("subsidy") && criEmpty.includes("leak"), "unconditional commerce events must stay eligible");
giveCity(eligEmpty, emptyP, 4, 1, "residential");
assert(eligibleCommerceEvents(eligEmpty, emptyP, "opportunity").some((e) => e.id === "influencer"), "active property unlocks 网红探店");
assert(!eligibleCommerceEvents(eligEmpty, emptyP, "opportunity").some((e) => e.id === "celebrity"), "residential must not unlock 明星代言");
giveCity(eligEmpty, emptyP, 1, 1, "nightmarket");
assert(eligibleCommerceEvents(eligEmpty, emptyP, "opportunity").some((e) => e.id === "celebrity"), "nightmarket unlocks 明星代言");
emptyP.stocks.PANDA.shares = 8;
assert(!eligibleCommerceEvents(eligEmpty, emptyP, "crisis").some((e) => e.id === "secretary"), "round 1 must keep 帅哥秘书的谗言 ineligible even with tradable stock");
eligEmpty.round = 30;
assert(!eligibleCommerceEvents(eligEmpty, emptyP, "crisis").some((e) => e.id === "secretary"), "round 30 must keep 帅哥秘书的谗言 ineligible even with tradable stock");
eligEmpty.round = 31;
assert(eligibleCommerceEvents(eligEmpty, emptyP, "crisis").some((e) => e.id === "secretary"), "tradable stock unlocks 帅哥秘书的谗言 from round 31");
eligEmpty.tiles[4].mortgaged = true;
eligEmpty.tiles[1].mortgaged = true;
assert(!eligibleCommerceEvents(eligEmpty, emptyP, "opportunity").some((e) => e.id === "influencer"), "mortgaged property must not count as active");

const redrawState = startSix("COM5");
const redrawPlayer = redrawState.players[0];
redrawPlayer.position = 14;
const redrawOutcome = resolveCommerceLanding(redrawState, redrawPlayer, 1, "secretary");
assert(redrawOutcome === "done", "forced ineligible secretary should redraw to an eligible crisis event");
assert(!redrawPlayer.commerce.pendingForcedSell, "ineligible secretary must not register forced sell");
assert(redrawState.log.some((l) => l.text.includes("商业危机")), "redraw must stay inside the crisis pool");

const subsidyState = startSix("COM6");
const subsidyP = subsidyState.players[0];
const subsidyCash = subsidyP.cash;
assert(applyCommerceEventById(subsidyState, subsidyP.id, "subsidy", 6) === "done", "商业补贴 should apply");
assert(subsidyP.cash === subsidyCash + 800, `商业补贴 must grant 800, cash ${subsidyP.cash}`);

const refundState = startSix("COM7");
const refundP = refundState.players[0];
refundP.cash = 40000;
assert(applyCommerceEventById(refundState, refundP.id, "taxrefund", 6) === "done", "意外退税 should apply");
assert(refundP.cash === 41200, `意外退税 cap expected 41200, got ${refundP.cash}`);

const leakState = startSix("COM8");
const leakP = leakState.players[0];
const leakCash = leakP.cash;
assert(applyCommerceEventById(leakState, leakP.id, "leak", 1) === "done", "商铺漏水 should apply");
assert(leakP.cash === leakCash - 600, "商铺漏水 must charge 600");

const prState = startSix("COM9");
const prP = prState.players[0];
const prCash = prP.cash;
assert(applyCommerceEventById(prState, prP.id, "prcrisis", 1) === "done", "公关危机 should apply");
assert(prP.cash === prCash - 800, "公关危机 must charge 800");

const accState = startSix("COM10");
const accP = accState.players[0];
accP.cash = 10000;
assert(applyCommerceEventById(accState, accP.id, "accounting", 1) === "done", "财务核算失误 should apply");
assert(accP.cash === 9500, `财务核算失误 expected 9500, got ${accP.cash}`);

const renoState = startSix("COM11");
const renoP = renoState.players[0];
renoState.round = 31;
giveCity(renoState, renoP, 2, 1, "signature");
renoP.position = 2;
renoP.cash = 30000;
renoState.turnPhase = "postRoll";
assert(applyCommerceEventById(renoState, renoP.id, "renovation", 6) === "done", "装修优惠 should apply");
assert(renoP.commerce.upgradeDiscount === true, "装修优惠 must set upgrade discount");
const renoBase = buildCost(2, "signature", "北京");
const renoCash = renoP.cash;
assert(actionUpgrade(renoState, renoP.id, 2) === null, "discounted upgrade should succeed");
assert(renoP.cash === renoCash - Math.round(renoBase * 0.5), `装修优惠 must half upgrade cost, paid ${renoCash - renoP.cash} vs ${Math.round(renoBase * 0.5)}`);
assert(renoP.commerce.upgradeDiscount === false, "装修优惠 must consume after successful upgrade");
renoState.upgradedThisTurn = false;
renoState.tiles[2].level = 2;
const renoCash2 = renoP.cash;
const renoBase2 = buildCost(3, "signature", "北京");
assert(actionUpgrade(renoState, renoP.id, 2) === null, "second upgrade should succeed at full price");
assert(renoP.cash === renoCash2 - renoBase2, "second upgrade must not stay discounted");

const infState = startSix("COM12");
const infP = infState.players[0];
const infVisitor = infState.players[1];
infState.round = 31;
giveCity(infState, infP, 1, 2, "residential");
infP.position = 14;
infState.turnIndex = 0;
assert(applyCommerceEventById(infState, infP.id, "influencer", 6) === "pending", "网红探店 must wait for property selection");
assert(infState.turnPhase === "awaitCommerceSelect", "网红探店 must enter awaitCommerceSelect");
const infSnap = snapshot(infState);
assert(infSnap.pending?.type === "commerceSelect" && infSnap.pending.tileIds.includes(1), "reconnect snapshot must keep 网红探店 pending selection");
assert(actionCommerceSelect(infState, infP.id, 1) === null, "selecting own property should succeed");
assert(infP.commerce.propertyTollMods.some((m) => m.tileId === 1 && m.eventId === "influencer"), "网红探店 buff missing");
const infBase = computeCityToll(infState, 1, infVisitor, false).toll;
assert(adjustedToll(infState, 1, infVisitor) === Math.round(infBase * 1.25), "网红探店 must raise toll by 25%");
assert(cityToll(infState, 1) === Math.round(infBase * 1.25), "cityToll helper must include 网红探店");
cycleToPlayer(infState, infP);
assert(infP.commerce.propertyTollMods.length === 0, "网红探店 must expire right before the player's next turn");
assert(adjustedToll(infState, 1, infVisitor) === computeCityToll(infState, 1, infVisitor, false).toll, "expired 网红探店 must restore toll");

const celebState = startSix("COM13");
const celebP = celebState.players[0];
const celebVisitor = celebState.players[1];
celebState.round = 31;
giveCity(celebState, celebP, 1, 2, "nightmarket");
giveCity(celebState, celebP, 4, 1, "residential");
assert(applyCommerceEventById(celebState, celebP.id, "celebrity", 6) === "done", "明星代言 should apply");
assert(celebP.commerce.nightmarketBoost === true, "明星代言 buff missing");
const nightBase = computeCityToll(celebState, 1, celebVisitor, false).toll;
const homeBase = computeCityToll(celebState, 4, celebVisitor, false).toll;
assert(adjustedToll(celebState, 1, celebVisitor) === Math.round(nightBase * 1.2), "明星代言 must raise nightmarket toll 20%");
assert(adjustedToll(celebState, 4, celebVisitor) === homeBase, "明星代言 must not change non-nightmarket toll");
cycleToPlayer(celebState, celebP);
assert(celebP.commerce.nightmarketBoost === false, "明星代言 must expire before next turn");

const reviewState = startSix("COM14");
const reviewP = reviewState.players[0];
const reviewVisitor = reviewState.players[1];
reviewState.round = 31;
giveCity(reviewState, reviewP, 1, 2, "residential");
assert(applyCommerceEventById(reviewState, reviewP.id, "badreview", 1) === "done", "网络差评风波 should apply");
assert(reviewP.commerce.propertyTollMods.some((m) => m.eventId === "badreview"), "差评 buff missing");
const reviewTile = reviewP.commerce.propertyTollMods[0].tileId;
const reviewBase = computeCityToll(reviewState, reviewTile, reviewVisitor, false).toll;
assert(adjustedToll(reviewState, reviewTile, reviewVisitor) === Math.round(reviewBase * 0.75), "差评 must cut toll 25%");
cycleToPlayer(reviewState, reviewP);
assert(reviewP.commerce.propertyTollMods.length === 0, "网络差评风波 must expire before next turn");

const regularState = startSix("COM15");
const regularOwner = regularState.players[1];
const regularVisitor = regularState.players[0];
regularState.round = 31;
giveCity(regularState, regularOwner, 1, 1, "residential");
assert(applyCommerceEventById(regularState, regularOwner.id, "regulars", 6) === "done", "老客户回馈 should apply");
regularVisitor.cards = ["remote"];
regularVisitor.position = 0;
regularVisitor.cash = 30000;
regularOwner.cash = 30000;
regularState.turnIndex = 0;
regularState.turnPhase = "preRoll";
assert(actionUseCard(regularState, regularVisitor.id, "remote", { dice: 1 }) === null, "remote dice to land on Beijing");
const regularBase = computeCityToll(regularState, 1, regularVisitor, false).toll;
const regularOwnerCash = regularOwner.cash;
assert(actionRoll(regularState, regularVisitor.id) === null, "visitor should land on owner property");
assert(regularVisitor.position === 1, `expected 天津 tile 1, got ${regularVisitor.position}`);
assert(regularOwner.cash === regularOwnerCash + Math.round(regularBase * 1.3), `老客户回馈 should boost first received toll, owner cash ${regularOwner.cash}`);
assert(regularOwner.commerce.nextRentReceiveBonus === false, "老客户回馈 must consume after first received toll");

const suckerState = startSix("COM16");
const suckerOwner = suckerState.players[1];
const suckerVisitor = suckerState.players[0];
suckerState.round = 31;
giveCity(suckerState, suckerOwner, 1, 1, "residential");
assert(applyCommerceEventById(suckerState, suckerVisitor.id, "sucker", 1) === "done", "冤大头客户 should apply");
suckerVisitor.cards = ["remote"];
suckerVisitor.cash = 30000;
suckerOwner.cash = 30000;
suckerVisitor.position = 0;
suckerState.turnIndex = 0;
suckerState.turnPhase = "preRoll";
assert(actionUseCard(suckerState, suckerVisitor.id, "remote", { dice: 1 }) === null, "remote dice for sucker landing");
const suckerBase = computeCityToll(suckerState, 1, suckerVisitor, false).toll;
const suckerCash = suckerVisitor.cash;
assert(actionRoll(suckerState, suckerVisitor.id) === null, "sucker visitor should land on property");
assert(suckerVisitor.position === 1, `sucker should land on 天津, got ${suckerVisitor.position}`);
assert(suckerVisitor.commerce.nextRentPayPenalty === false, "冤大头客户 must consume after first paid toll");
assert(suckerVisitor.cash === suckerCash - Math.round(suckerBase * 1.2), `冤大头客户 should increase paid toll, cash ${suckerVisitor.cash}`);

const secLocked = startSix("COM17L");
const secLockedP = secLocked.players[0];
secLockedP.stocks.PANDA.shares = 10;
assert(applyCommerceEventById(secLocked, secLockedP.id, "secretary", 1) === "done", "pre-unlock secretary apply should resolve without registering");
assert(!secLockedP.commerce.pendingForcedSell, "secretary must not register forced sell before round 31");

const secState = startSix("COM17");
secState.round = 31;
const secP = secState.players[0];
const secTrigger = secState.players[1];
secP.stocks.PANDA.shares = 10;
secP.stocks.PANDA.spotAvgCost = 50;
secP.stocks.HOTPOT.shares = 40;
secP.stocks.HOTPOT.spotAvgCost = 20;
for (const s of secState.stocks) {
  s.halted = true;
  if (s.symbol === "PANDA") s.price = 100;
  if (s.symbol === "HOTPOT") s.price = 30;
}
assert(10 * 100 === 1000 && 40 * 30 === 1200, "fixture market values");
assert(applyCommerceEventById(secState, secP.id, "secretary", 1) === "done", "帅哥秘书的谗言 should register");
assert(secP.commerce.pendingForcedSell === true, "secretary pending flag missing");
secTrigger.cash = 40000;
openGlobalStockMarket(secState, secTrigger);
assert(secP.commerce.pendingForcedSell === false, "forced sell must consume once");
assert(secP.stocks.HOTPOT.shares === 38, `highest total-value holding must sell ceil(5%) min 1: expected 38, got ${secP.stocks.HOTPOT.shares}`);
assert(secP.stocks.PANDA.shares === 10, "forced sell must not pick higher unit price over higher total value");
assert(secState.stockMarket?.step === "trading", "forced sell must finish before free trading");
assert(secState.log.some((l) => l.text.includes("帅哥秘书的谗言") && l.text.includes("强制卖出")), "forced sell must broadcast");

const secGone = startSix("COM18");
secGone.round = 31;
const goneP = secGone.players[0];
goneP.stocks.PANDA.shares = 5;
assert(applyCommerceEventById(secGone, goneP.id, "secretary", 1) === "done", "secretary pending for no-op test");
goneP.stocks.PANDA.shares = 0;
openGlobalStockMarket(secGone, secGone.players[1]);
assert(secGone.stockMarket?.step === "trading", "missing holdings must not stall stock trading");
assert(goneP.commerce.pendingForcedSell === false, "no-op forced sell must still clear");
assert(secGone.log.some((l) => l.text.includes("无可交易股票持仓")), "no-op forced sell must explain why");

const goatState = startSix("COM19");
const goat = goatState.players[0];
const goatTarget = goatState.players[1];
goat.cards = ["scapegoat"];
goatState.turnPhase = "preRoll";
assert(typeof actionUseCard(goatState, goat.id, "scapegoat", {}) === "string", "scapegoat must require a designated opponent");
assert(actionUseCard(goatState, goat.id, "scapegoat", { targetId: goatTarget.id }) === null, "scapegoat with target should succeed");
assert(goat.scapegoatTargetId === goatTarget.id, "scapegoat must store designated opponent");
goat.cash = 30000;
goatTarget.cash = 30000;
goatState.tiles[3].trap = "bomb";
goatState.tiles[3].trapOwnerId = goatTarget.id;
const goatCash = goat.cash;
assert(rollExact(goatState, goat, 0, 1, 1) === null, "caster should land on bomb");
assert(goat.hospitalTurns === 0, "scapegoat caster must not be hospitalized");
assert(goatTarget.hospitalTurns > 0, "designated opponent must receive hospitalization");
assert(goatState.log.some((l) => l.text.includes(goatTarget.name) && l.text.includes("医院")), "scapegoat hospitalization must be logged for the designated opponent");
assert(goat.cash < goatCash, "monetary bomb loss must stay on the caster");
assert(goat.scapegoatTargetId === null, "scapegoat must consume after one hospitalization");
goat.hospitalTurns = 0;
goatTarget.hospitalTurns = 0;
goat.position = 0;
goatState.turnIndex = 0;
goatState.turnPhase = "preRoll";
goatState.tiles[3].trap = "bomb";
goatState.tiles[3].trapOwnerId = goatTarget.id;
assert(rollExact(goatState, goat, 0, 1, 1) === null, "second bomb after consume");
assert(goat.hospitalTurns === 2, "after scapegoat is consumed, caster must hospitalize normally");

const couponState = startSix("COM20");
const couponP = couponState.players[0];
couponP.cash = 30000;
couponP.position = 0;
couponP.cards = ["remote"];
couponState.turnIndex = 0;
couponState.turnPhase = "preRoll";
assert(actionUseCard(couponState, couponP.id, "remote", { dice: 2 }) === null, "remote dice onto chance");
const originalCouponRandom = Math.random;
Math.random = () => 0.9;
assert(actionRoll(couponState, couponP.id) === null, "roll onto chance for coupon");
Math.random = originalCouponRandom;
assert(couponP.position === 3, `expected chance tile 3, got ${couponP.position}`);
assert(couponP.cash === 30500, `装修优惠券 must grant +500, cash ${couponP.cash}`);
assert(couponP.commerce.upgradeDiscount === true, "装修优惠券 must apply next-upgrade half price");
couponState.round = 31;
giveCity(couponState, couponP, 2, 1, "signature");
couponP.position = 2;
couponState.turnIndex = 0;
couponState.turnPhase = "postRoll";
couponState.upgradedThisTurn = false;
const couponBase = buildCost(2, "signature", "北京");
const couponCash = couponP.cash;
assert(actionUpgrade(couponState, couponP.id, 2) === null, "coupon discounted upgrade should succeed");
assert(couponP.cash === couponCash - Math.round(couponBase * 0.5), "命运奇遇装修优惠券 must half the next upgrade");
assert(couponP.commerce.upgradeDiscount === false, "coupon discount must consume after upgrade");

const noticeState = startSix("NTC1");
const noticePlayer = noticeState.players[0];
assert(rollExact(noticeState, noticePlayer, 8, 1, 1) === null, "roll onto global event tile should succeed");
assert(noticePlayer.position === 10, `expected swan tile 10, got ${noticePlayer.position}`);
assert(noticeState.event, "landing on swan must apply a global event");
assert(noticeState.actionFeed.some((a) => a.fx === "globalEvent"), "global event must enter operation history");
assert(noticeState.turnPhase !== "awaitNotice" && noticeState.pending?.type !== "notice", "reading a global event must not create a server wait state");
assert(["preRoll", "awaitBuy", "awaitBuild", "awaitUpgrade", "awaitRailTransfer", "awaitStockMarket", "awaitSportsBet", "awaitCommerceSelect"].includes(noticeState.turnPhase), `global event must leave a normal turn/decision phase, got ${noticeState.turnPhase}`);
const noticeTurnBefore = noticeState.turnIndex;
if (noticeState.players[noticeState.turnIndex]?.id === noticePlayer.id && ["awaitBuy", "awaitBuild", "awaitUpgrade", "awaitRailTransfer", "awaitStockMarket", "awaitSportsBet", "awaitCommerceSelect"].includes(noticeState.turnPhase)) {
  assert(noticeState.turnPhase !== "preRoll", "global event landing must resolve immediately on the server");
} else {
  assert(noticeState.turnIndex !== 0 || noticeTurnBefore !== 0 || noticeState.turnPhase === "preRoll", "turn must continue without any client confirm of the global event overlay");
}

const lotNotice = startSix("NTC2");
for (let i = 0; i < 12; i++) {
  lotNotice.turnIndex = i % 6;
  lotNotice.turnPhase = "postRoll";
  lotNotice.pending = null;
  lotNotice.stockMarket = null;
  assert(actionEndTurn(lotNotice, lotNotice.players[i % 6].id) === null, `lottery notice loop end turn ${i}`);
}
assert(lotNotice.round === 3, `expected round 3, got ${lotNotice.round}`);
assert(lotNotice.actionFeed.some((a) => a.fx === "lotteryDraw"), "lottery draw must enter operation history");
assert(lotNotice.pending === null || lotNotice.pending.type !== "notice", "lottery draw reading must not block the server");
assert(lotNotice.turnPhase === "preRoll" || lotNotice.stockMarket, `after lottery draw the next turn must start, got ${lotNotice.turnPhase}`);

const comNotice = startSix("NTC3");
const comNoticeP = comNotice.players[0];
assert(applyCommerceEventById(comNotice, comNoticeP.id, "subsidy", 6) === "done", "commerce subsidy should apply");
assert(comNotice.actionFeed.some((a) => a.fx === "commerceEvent" && String(a.title).includes("商业补贴")), "commerce event must enter history with commerce fx");
assert(comNotice.turnPhase === "preRoll", "commerce reading notice must not change server turn phase by itself");

const forceNotice = startSix("NTC4");
forceNotice.round = 31;
const forceP = forceNotice.players[0];
forceP.stocks.PANDA.shares = 20;
forceP.stocks.PANDA.spotAvgCost = 40;
assert(applyCommerceEventById(forceNotice, forceP.id, "secretary", 1) === "done", "secretary pending should register");
assert(forceNotice.actionFeed.some((a) => String(a.title).includes("帅哥秘书的谗言")), "secretary reveal must enter history");
openGlobalStockMarket(forceNotice, forceNotice.players[1]);
assert(forceNotice.actionFeed.some((a) => String(a.title).includes("强制卖出") && a.fx === "commerceEvent"), "forced sell must enter history as a commerce notice");
assert(forceNotice.stockMarket?.step === "trading", "forced sell notice must not stall stock trading");
assert(forceNotice.turnPhase === "awaitStockMarket", "stock market must still wait for player trading decisions");

const railNotice = startSix("NTC5");
const railNoticeP = railNotice.players[0];
railNotice.tiles[5].ownerId = railNoticeP.id;
assert(rollExact(railNotice, railNoticeP, 0, 2, 2) === null, "roll onto owned rail");
if (railNotice.turnPhase === "awaitUpgrade") {
  assert(actionSkipUpgrade(railNotice, railNoticeP.id) === null, "skip owned rail upgrade");
}
assert(railNotice.turnPhase === "awaitRailTransfer", "owned rail must wait for transfer decision");
assert(actionRailTransfer(railNotice, railNoticeP.id, null) === null, "stay transfer should succeed");
assert(railNotice.actionFeed.some((a) => String(a.title).includes("留在当前车站") || String(a.text).includes("留在")), "rail stay must enter history");

const stockNotice = startSix("NTC6");
stockNotice.round = 31;
const stockTile = TILES.find((t) => t.kind === "stock");
assert(stockTile, "board must include a stock tile");
const stockFrom = prevActive(31, 41, 2);
assert(rollExact(stockNotice, stockNotice.players[0], stockFrom, 1, 1) === null, "roll onto stock tile");
assert(stockNotice.players[0].position === stockTile.id, `expected stock tile ${stockTile.id}, got ${stockNotice.players[0].position}`);
assert(stockNotice.actionFeed.some((a) => String(a.title).includes("全球股市开盘")), "stock market session open must enter history");
assert(stockNotice.turnPhase === "awaitStockMarket", "stock session must wait for trading decisions");
for (const p of stockNotice.players) {
  if (!p.bankrupt) assert(actionStockConfirm(stockNotice, p.id) === null, `${p.name} confirm stock`);
}
assert(stockNotice.stockMarket === null, "stock session must close after confirms");
assert(stockNotice.actionFeed.some((a) => String(a.title).includes("全球股市收盘")), "stock market session close must enter history");

const cashNotice = startSix("NTC7");
const cashP = cashNotice.players[0];
cashNotice.round = 31;
giveCity(cashNotice, cashP, 2, 0, "residential");
assert(actionMortgage(cashNotice, cashP.id, 2, true) === null, "mortgage should succeed");
assert(cashNotice.actionFeed.some((a) => String(a.title).includes("抵押房产")), "mortgage cash transfer must enter history");
assert(actionLoan(cashNotice, cashP.id, 1000, false) === null, "loan should succeed");
assert(cashNotice.actionFeed.some((a) => String(a.title).includes("借入高利贷")), "loan cash transfer must enter history");
assert(
  cashNotice.actionFeed.some((a) => String(a.text).includes("每轮利息 10%")),
  `loan history must read interest from LOAN_INTEREST, got ${JSON.stringify(cashNotice.actionFeed.filter((a) => String(a.title).includes("借入高利贷")))}`,
);
assert(
  cashNotice.log.some((entry) => String(entry.text).includes("每轮利息 10%")),
  "loan log must read interest from LOAN_INTEREST",
);
cashP.cards = ["tax"];
cashNotice.turnIndex = 0;
cashNotice.turnPhase = "preRoll";
cashNotice.players[1].cash = 20000;
assert(actionUseCard(cashNotice, cashP.id, "tax", { targetId: cashNotice.players[1].id }) === null, "tax card should succeed");
assert(cashNotice.actionFeed.some((a) => a.fx === "cardUse" || String(a.title).includes("查税")), "card play must enter history");

const startNotice = startSix("NTC8");
const startP = startNotice.players[0];
assert(rollExact(startNotice, startP, 36, 2, 2) === null, "roll past start");
assert(startNotice.actionFeed.some((a) => String(a.title).includes("经过起点")), "passing start salary must enter history");
assert(
  (startNotice.cashFlows ?? []).some((flow) => flow.playerId === startP.id && flow.delta === 2500 && flow.reason === "起点工资"),
  `passing start must emit structured salary cash flow, got ${JSON.stringify(startNotice.cashFlows?.slice(-4))}`,
);

assert(NICKNAME_POOL.length >= 40, `nickname pool must have 40+ names, got ${NICKNAME_POOL.length}`);
assert(new Set(NICKNAME_POOL).size === NICKNAME_POOL.length, "nickname pool must be distinct");
{
  const first = pickRandomNickname("暴富小能手", ["招财进宝"]);
  assert(first !== "暴富小能手", "random nickname must differ from current input");
  assert(first !== "招财进宝", "random nickname must avoid taken names");
  const rooms = new RoomManager();
  const created = rooms.createRoom("暴富小能手", "panda");
  const dup = rooms.joinRoom(created.room.code, "  暴富小能手  ", "fox");
  assert(dup.error && dup.error.includes("已被房间内其他玩家使用"), `duplicate nickname must be rejected, got ${dup.error}`);
  const dupCase = rooms.joinRoom(created.room.code, "暴富小能手".toUpperCase(), "fox");
  assert(dupCase.error && dupCase.error.includes("已被房间内其他玩家使用"), `case-insensitive duplicate must be rejected, got ${dupCase.error}`);
  const joined = rooms.joinRoom(created.room.code, "收租大户", "fox");
  assert(!joined.error && joined.session, `unique nickname should join, got ${joined.error}`);
  const renameDup = rooms.rename(created.room, joined.session.playerId, "暴富小能手");
  assert(renameDup && renameDup.includes("已被房间内其他玩家使用"), `rename to taken nickname must fail, got ${renameDup}`);
  created.room.state.players[0].name = "团子酱";
  assert(rooms.addBot(created.room, created.session.playerId) === null, "add bot should succeed");
  const bot = created.room.state.players.find((p) => p.isBot);
  assert(bot && bot.name !== "团子酱", `AI must not duplicate human nickname, got ${bot?.name}`);
  const names = created.room.state.players.map((p) => sanitizeNickname(p.name).toLocaleLowerCase("zh-CN"));
  assert(new Set(names).size === names.length, `room nicknames must stay unique, got ${names.join(",")}`);
}

const cashBuy = startSix("CASH1");
const cashBuyer = cashBuy.players[0];
cashBuy.round = 31;
cashBuyer.position = 2;
cashBuy.tiles[2].ownerId = null;
cashBuy.turnPhase = "awaitBuy";
cashBuy.pending = { type: "buy", tileId: 2, price: tileById(2).price };
assert(actionBuy(cashBuy, cashBuyer.id, true) === null, "buy city should succeed");
assert(
  (cashBuy.cashFlows ?? []).some((flow) => flow.playerId === cashBuyer.id && flow.delta < 0 && flow.reason === "买地"),
  `buy must emit 买地 cash flow, got ${JSON.stringify(cashBuy.cashFlows?.slice(-3))}`,
);

const cashRent = startSix("CASH2");
cashRent.round = 31;
const cashLandlord = cashRent.players[1];
const cashTenant = cashRent.players[0];
cashRent.tiles[2].ownerId = cashLandlord.id;
cashRent.tiles[2].level = 1;
cashRent.tiles[2].propertyType = "residential";
cashTenant.cash = Math.max(cashTenant.cash, 30000);
cashLandlord.cash = Math.max(cashLandlord.cash, 30000);
cashTenant.cards = ["remote"];
cashTenant.position = 1;
cashRent.turnIndex = 0;
cashRent.turnPhase = "preRoll";
assert(actionUseCard(cashRent, cashTenant.id, "remote", { dice: 1 }) === null, "remote dice onto owned 北京");
assert(actionRoll(cashRent, cashTenant.id) === null, "tenant rolls onto owned city");
assert(cashTenant.position === 2, `expected Beijing tile 2, got ${cashTenant.position}`);
assert(
  (cashRent.cashFlows ?? []).some((flow) => flow.playerId === cashTenant.id && flow.delta < 0 && flow.reason === "过路费" && flow.counterpartyName === cashLandlord.name),
  `rent payer must emit 过路费 cash flow, got ${JSON.stringify((cashRent.cashFlows ?? []).slice(-6))}`,
);
assert(
  (cashRent.cashFlows ?? []).some((flow) => flow.playerId === cashLandlord.id && flow.delta > 0 && flow.reason === "收租" && flow.counterpartyName === cashTenant.name),
  `rent receiver must emit 收租 cash flow, got ${JSON.stringify((cashRent.cashFlows ?? []).slice(-6))}`,
);
const cashStock = startSix("CASH3");
cashStock.round = 31;
const cashTrader = cashStock.players[0];
openGlobalStockMarket(cashStock, cashTrader);
cashStock.stockMarket.step = "trading";
cashStock.stockMarket.preOpenCompleted = true;
cashTrader.cash = 30000;
assert(actionStock(cashStock, cashTrader.id, "PANDA", 1, "buy", false) === null, "stock buy should succeed");
assert(
  (cashStock.cashFlows ?? []).some((flow) => flow.playerId === cashTrader.id && flow.delta < 0 && flow.reason === "购股"),
  `stock buy must emit 购股 cash flow, got ${JSON.stringify(cashStock.cashFlows?.slice(-3))}`,
);
assert(actionStock(cashStock, cashTrader.id, "PANDA", 1, "sell", false) === null, "stock sell should succeed");
assert(
  (cashStock.cashFlows ?? []).some((flow) => flow.playerId === cashTrader.id && flow.delta > 0 && flow.reason === "卖股"),
  `stock sell must emit 卖股 cash flow, got ${JSON.stringify(cashStock.cashFlows?.slice(-3))}`,
);

const cashCom = startSix("CASH4");
const comP = cashCom.players[0];
assert(applyCommerceEventById(cashCom, comP.id, "subsidy", 6) === "done", "commerce subsidy should apply");
assert(
  (cashCom.cashFlows ?? []).some((flow) => flow.playerId === comP.id && flow.delta > 0 && flow.reason === "商业补贴"),
  `commerce subsidy must emit cash flow, got ${JSON.stringify(cashCom.cashFlows?.slice(-3))}`,
);
assert(formatCashFlowBadge({ amount: 1240, reason: "收租", counterpartyName: "兔斯基" }).includes("来自兔斯基"), "income badge must name counterparty");
assert(formatCashFlowBadge({ amount: -1240, reason: "过路费", counterpartyName: "柴柴总" }).includes("柴柴总"), "expense badge must name counterparty");

assert(TILES.length === 42, "board must keep 42 fixed tiles");
assert(TILES.every((t, i) => t.id === i), "tile IDs must stay 0..41 in order");
assert(PHASE1_CITY_IDS.length === 15, `expected 15 phase-1 cities, got ${PHASE1_CITY_IDS.length}`);
assert(PHASE2_CITY_IDS.length === 10, `expected 10 phase-2 cities, got ${PHASE2_CITY_IDS.length}`);
assert(TILES.filter((t) => t.kind !== "city").length === 17, "expected 17 non-city tiles");
assert(Object.keys(SIGNATURES).length === 35, `expected 35 signature buildings, got ${Object.keys(SIGNATURES).length}`);
for (const name of PHASE2_CITY_NAMES) {
  const tile = cityTileByName(name);
  assert(tile, `phase-2 city ${name} missing`);
  assert(tile.kind === "city" && tile.price === CITY_PRICE[name], `phase-2 city ${name} price ${tile.price} != ${CITY_PRICE[name]}`);
  assert((tile.unlockRound ?? 1) === 31, `${tile.name} must unlock at round 31`);
  assert(PHASE2_CITY_IDS.includes(tile.id), `${tile.name} must be a phase-2 city`);
}
const phase1Ids = activeTileIdsForRound(1);
const phase2Ids = activeTileIdsForRound(31);
assert(phase1Ids.length === 32, `phase 1 must have 32 active tiles, got ${phase1Ids.length}`);
assert(phase2Ids.length === 42, `phase 2 must have 42 active tiles, got ${phase2Ids.length}`);
assert(phase1Ids.every((id, i) => i === 0 || id > phase1Ids[i - 1]), "phase 1 activeTileIds must be sorted");
assert(PHASE2_CITY_IDS.every((id) => !phase1Ids.includes(id)), "phase 1 must exclude all 10 phase-2 cities");
assert(PHASE1_CITY_IDS.every((id) => phase1Ids.includes(id)), "phase 1 must include all 15 base cities");
assert(TILES.filter((t) => t.kind !== "city").every((t) => phase1Ids.includes(t.id)), "phase 1 must include all 17 non-city tiles");
assert(phase2Ids.join(",") === Array.from({ length: 42 }, (_, i) => i).join(","), "phase 2 must activate tiles 0..41");
assert(isTileActiveInRound(cityTileByName("北京"), 30) === false && isTileActiveInRound(cityTileByName("北京"), 31) === true, "北京 unlocks at round 31");
assert(isTileActiveInRound(cityTileByName("天津"), 1) === true, "天津 stays active in phase 1");

const mapStart = startSix("MAP1");
assert(mapStart.activeTileIds.length === 32, `new game activeTileIds length ${mapStart.activeTileIds.length}`);
assert(mapStart.mapPhase === 1, `new game mapPhase ${mapStart.mapPhase}`);
assert(mapStart.activeTileIds.join(",") === phase1Ids.join(","), "new game activeTileIds must match phase 1 list");
const mapSnap = snapshot(mapStart);
assert(mapSnap.activeTileIds.join(",") === phase1Ids.join(","), "reconnect snapshot must keep phase 1 activeTileIds");

const skipMove = startSix("MAP2");
const skipP = skipMove.players[0];
assert(rollExact(skipMove, skipP, 0, 1, 1) === null, "phase 1 two-step roll should succeed");
assert(skipMove.lastMove?.path.join(",") === "1,3", `phase 1 path from 0 by 2 must skip 北京, got ${skipMove.lastMove?.path}`);
assert(skipP.position === 3, `phase 1 two steps from start must land on 命运奇遇, got ${skipP.position}`);
assert(!skipMove.lastMove.path.includes(2), "hidden 北京 must not appear in lastMove.path");

const salaryLoop = startSix("MAP3");
const salaryWalker = salaryLoop.players[0];
const salaryCashBefore = salaryWalker.cash;
assert(rollExact(salaryLoop, salaryWalker, 41, 1, 1) === null, "phase 1 roll across start should succeed");
assert(salaryLoop.lastMove?.path[0] === 0, `phase 1 path from 41 must visit start first, got ${salaryLoop.lastMove?.path}`);
assert(!salaryLoop.lastMove.path.includes(37), "hidden 多伦多 must not count as a step");
assert(salaryWalker.cash >= salaryCashBefore + 2500, "passing start on the active loop must pay salary");

{
  const earlySix = startSix("SAL30");
  assert(passStartByMove(earlySix, earlySix.players[0]) === 2500, "round 1 six-player pass-start must pay ¥2,500");
}
{
  const lateSix = startSix("SAL31A");
  lateSix.round = 30;
  assert(passStartByMove(lateSix, lateSix.players[0]) === 2500, "round 30 must still pay ¥2,500");
  lateSix.round = 31;
  assert(lateSix.startingPlayerCount === 6, "six-player start must lock opening count at 6");
  assert(passStartByMove(lateSix, lateSix.players[0]) === 6000, "round 31 six-player pass-start must pay ¥6,000");
  lateSix.players[5].bankrupt = true;
  lateSix.players[4].bankrupt = true;
  assert(lateSix.players.filter((p) => !p.bankrupt).length === 4, "bankruptcy fixture must leave 4 live players");
  assert(passStartByMove(lateSix, lateSix.players[0]) === 6000, "mid-game bankruptcy must not drop the 5-6 player salary tier");
}
{
  const lateFour = startPlayers("SAL31B", 4);
  lateFour.round = 31;
  assert(lateFour.startingPlayerCount === 4, "four-player start must lock opening count at 4");
  assert(passStartByMove(lateFour, lateFour.players[0]) === 5000, "round 31 four-player pass-start must pay ¥5,000");
}
{
  const lateTwo = startPlayers("SAL31C", 2);
  lateTwo.round = 31;
  assert(passStartByMove(lateTwo, lateTwo.players[0]) === 5000, "round 31 two-player pass-start must pay ¥5,000");
}
{
  const lateFive = startPlayers("SAL31D", 5);
  lateFive.round = 31;
  assert(passStartByMove(lateFive, lateFive.players[0]) === 6000, "round 31 five-player pass-start must pay ¥6,000");
}
{
  const chanceSalary = startSix("SALCH");
  chanceSalary.round = 31;
  const chanceP = chanceSalary.players[0];
  chanceP.cash = 30000;
  chanceP.position = 1;
  chanceP.cards = ["remote"];
  chanceSalary.turnIndex = 0;
  chanceSalary.turnPhase = "preRoll";
  assert(actionUseCard(chanceSalary, chanceP.id, "remote", { dice: 2 }) === null, "remote dice onto round-31 chance");
  const originalChanceRandom = Math.random;
  Math.random = () => 0.7;
  assert(actionRoll(chanceSalary, chanceP.id) === null, "chance send-back roll must succeed");
  Math.random = originalChanceRandom;
  assert(chanceP.position === 0, `chance send-back must land on start, got ${chanceP.position}`);
  assert(chanceP.cash === 36000, `chance send-back must pay the same round-31 salary, cash ${chanceP.cash}`);
}
{
  const landStart = startSix("SALND");
  landStart.round = 31;
  const landP = landStart.players[0];
  landP.cash = 30000;
  landP.position = 41;
  landP.cards = ["remote"];
  landStart.turnIndex = 0;
  landStart.turnPhase = "preRoll";
  assert(actionUseCard(landStart, landP.id, "remote", { dice: 1 }) === null, "remote dice onto start");
  assert(actionRoll(landStart, landP.id) === null, "landing on start must succeed");
  assert(landP.position === 0, `landing must stop on start, got ${landP.position}`);
  assert(landP.cash === 36800, `landing on start must pay pass salary plus ¥800, cash ${landP.cash}`);
}
{
  const loanTick = startPlayers("LOAN10", 3);
  const borrower = loanTick.players[0];
  borrower.loan = 2000;
  loanTick.turnIndex = 2;
  loanTick.turnPhase = "postRoll";
  loanTick.pending = null;
  assert(actionEndTurn(loanTick, loanTick.players[2].id) === null, "round wrap should apply loan interest");
  assert(borrower.loan === 2200, `10% interest on ¥2,000 must raise loan to ¥2,200, got ${borrower.loan}`);
  assert(LOAN_MAX * 1.8 === 14400, "liquidation line must stay at cap × 1.8");
}

const backMove = startSix("MAP4");
const backP = backMove.players[0];
backP.position = 1;
const back = moveAlong(backMove, backP, -1);
assert(back.path.join(",") === "0", `backward path from 天津 must be 0 got ${back.path}`);
assert(backP.position === 0, `backward move must land on start, got ${backP.position}`);

const rejectHidden = startSix("MAP5");
const rejectP = rejectHidden.players[0];
rejectP.cards = ["bomb", "forcebuy", "demolish"];
rejectHidden.turnPhase = "preRoll";
rejectHidden.tiles[2].ownerId = rejectHidden.players[1].id;
rejectHidden.tiles[2].level = 2;
rejectHidden.tiles[2].propertyType = "residential";
assert(typeof actionUseCard(rejectHidden, rejectP.id, "bomb", { tileId: 2 }) === "string", "bomb on hidden 北京 must fail");
assert(typeof actionUseCard(rejectHidden, rejectP.id, "forcebuy", { tileId: 2 }) === "string", "forcebuy on hidden 北京 must fail");
assert(typeof actionUseCard(rejectHidden, rejectP.id, "demolish", { tileId: 2 }) === "string", "demolish on hidden 北京 must fail");
rejectP.cards = ["bomb"];
assert(actionUseCard(rejectHidden, rejectP.id, "bomb", { tileId: 1 }) === null, "bomb on active 天津 should succeed");

const monoState = startSix("MAP6");
const monoOwner = monoState.players[0];
const monoVisitor = monoState.players[1];
monoState.tiles[1].ownerId = monoOwner.id;
monoState.tiles[4].ownerId = monoOwner.id;
monoState.tiles[1].mortgaged = false;
monoState.tiles[4].mortgaged = false;
const tjToll = computeCityToll(monoState, 1, monoVisitor, false);
assert(tjToll.note.includes("区域垄断翻倍"), `owning 天津+保定 must grant 京津冀 monopoly in phase 1, note=${tjToll.note}`);
monoState.tiles[4].mortgaged = true;
const tjNoMono = computeCityToll(monoState, 1, monoVisitor, false);
assert(!tjNoMono.note.includes("区域垄断翻倍"), "mortgaged 保定 must break phase 1 京津冀 monopoly");
monoState.tiles[4].mortgaged = false;
monoState.round = 31;
const tjAfterUnlock = computeCityToll(monoState, 1, monoVisitor, false);
assert(!tjAfterUnlock.note.includes("区域垄断翻倍"), "after round 31 京津冀 monopoly must also require 北京");
monoState.tiles[2].ownerId = monoOwner.id;
const tjFullMono = computeCityToll(monoState, 1, monoVisitor, false);
assert(tjFullMono.note.includes("区域垄断翻倍"), "owning 北京+天津+保定 must restore 京津冀 monopoly in phase 2");

const expand = startSix("MAP7");
expand.round = 30;
const preserved = expand.players.map((p) => ({
  id: p.id,
  position: p.position,
  cash: p.cash,
  cards: [...p.cards],
  jailTurns: p.jailTurns,
  hospitalTurns: p.hospitalTurns,
}));
expand.tiles[1].ownerId = expand.players[0].id;
expand.tiles[1].level = 2;
expand.tiles[1].propertyType = "signature";
expand.players[2].jailTurns = 1;
expand.players[3].hospitalTurns = 1;
preserved[2].jailTurns = 1;
preserved[3].hospitalTurns = 1;
for (let i = 0; i < 6; i++) {
  expand.turnIndex = i;
  expand.turnPhase = "postRoll";
  expand.pending = null;
  expand.players[i].hospitalTurns = i === 3 ? 1 : 0;
  if (i !== 2) expand.players[i].jailTurns = 0;
  assert(actionEndTurn(expand, expand.players[i].id) === null, `end round 30 turn for player ${i}`);
}
assert(expand.round === 31, `round 30 wrap must enter 31, got ${expand.round}`);
assert(expand.activeTileIds.length === 42, `round 31 must expand activeTileIds to 42, got ${expand.activeTileIds.length}`);
assert(expand.mapPhase === 2, `round 31 mapPhase must be 2, got ${expand.mapPhase}`);
assert(isStockMarketUnlocked(expand.round), "round 31 must unlock the stock market together with the map");
for (const before of preserved) {
  const now = expand.players.find((p) => p.id === before.id);
  assert(now.position === before.position, `${before.id} position changed ${before.position} -> ${now.position}`);
  assert(now.cash === before.cash, `${before.id} cash changed`);
}
assert(expand.tiles[1].ownerId === expand.players[0].id && expand.tiles[1].level === 2, "owned phase-1 city must keep owner and level");
assert(expand.players[2].jailTurns === 1, "jail status must survive map expansion");
assert(expand.players[3].hospitalTurns === 1, "hospital status must survive map expansion");
const expandNotice = expand.actionFeed.find((a) => String(a.title).includes("第 31 轮开启") || String(a.text).includes("地图扩展至 42 格"));
assert(expandNotice, "round 31 must emit the map expansion announcement");
assert(requiresManualConfirm(expandNotice), "map expansion announcement must wait for manual confirm");
assert(isMapExpansionNotice(expandNotice), "map expansion announcement helper must match");
assert(policyForAction(expandNotice).dismiss === "manual" && policyForAction(expandNotice).surface === "overlay", "map expansion must use a manual overlay");
assert(expand.log.some((l) => l.text.includes("10 座高价新城市解锁") && l.text.includes("全球股市正式开市")), "world log must announce map expansion and stock unlock");
const expandSnap = snapshot(expand);
assert(expandSnap.activeTileIds.length === 42 && expandSnap.mapPhase === 2, "reconnect after round 31 must keep the expanded map");

assert(RAIL_IDS.every((id) => phase1Ids.includes(id) && phase2Ids.includes(id)), "both rail stations must stay active in both phases");

const twoPlayer = createLobbyState("TWO1", "t0");
twoPlayer.players.push(makePlayer("t0", "房主", "panda", 0, true, false));
twoPlayer.players.push(makePlayer("t1", "客人", "fox", 1, false, false));
assert(startGame(twoPlayer) === null, "2-player room must start without filling bots");
assert(twoPlayer.players.length === 2, "2-player start must keep exactly 2 seats");
assert(twoPlayer.phase === "playing", "2-player game must enter playing");
twoPlayer.turnIndex = 0;
twoPlayer.turnPhase = "preRoll";
assert(rollExact(twoPlayer, twoPlayer.players[0], 0, 1, 1) === null, "2-player first roll must succeed");
if (twoPlayer.turnPhase === "awaitBuy") assert(actionBuy(twoPlayer, twoPlayer.players[0].id, false) === null, "2-player skip buy");
if (twoPlayer.turnPhase === "awaitBuild") assert(actionSkipBuild(twoPlayer, twoPlayer.players[0].id) === null, "2-player skip build");
if (twoPlayer.turnPhase === "awaitUpgrade") assert(actionSkipUpgrade(twoPlayer, twoPlayer.players[0].id) === null, "2-player skip upgrade");
if (twoPlayer.turnPhase === "awaitRailTransfer") assert(actionRailTransfer(twoPlayer, twoPlayer.players[0].id, null) === null, "2-player skip rail");
if (twoPlayer.sportsBet) {
  for (const p of twoPlayer.players) {
    if (!p.bankrupt && twoPlayer.sportsBet?.step === "picking") actionSportsPick(twoPlayer, p.id, "A");
  }
  if (twoPlayer.sportsBet) timeoutSportsBet(twoPlayer);
}
if (twoPlayer.stockMarket) {
  for (const p of twoPlayer.players) actionStockConfirm(twoPlayer, p.id);
}
if (twoPlayer.turnIndex === 0 && twoPlayer.turnPhase === "postRoll") {
  assert(actionEndTurn(twoPlayer, twoPlayer.players[0].id) === null, "2-player black-market hold can still end turn");
}
assert(actionEndTurn(twoPlayer, twoPlayer.players[0].id) === null, "2-player stale end turn must stay idempotent");
assert(twoPlayer.turnIndex === 1, `2-player turn must pass to seat 1, got ${twoPlayer.turnIndex}`);

const onePlayer = createLobbyState("ONE1", "o0");
onePlayer.players.push(makePlayer("o0", "独行", "panda", 0, true, false));
assert(typeof startGame(onePlayer) === "string", "1-player room must not start");

const noAutoEvent = startSix("EVT0");
noAutoEvent.round = 3;
noAutoEvent.event = null;
for (let i = 0; i < 6; i++) {
  noAutoEvent.turnIndex = i;
  noAutoEvent.turnPhase = "postRoll";
  noAutoEvent.pending = null;
  noAutoEvent.players[i].hospitalTurns = 0;
  noAutoEvent.players[i].jailTurns = 0;
  assert(actionEndTurn(noAutoEvent, noAutoEvent.players[i].id) === null, `end turn into round 4 player ${i}`);
}
assert(noAutoEvent.round === 4, `expected round 4, got ${noAutoEvent.round}`);
assert(noAutoEvent.event == null, "round 4 must not auto-trigger a global event");

const railUp = startSix("RAILUP");
const railOwnerUp = railUp.players[0];
railUp.tiles[5].ownerId = railOwnerUp.id;
railUp.tiles[5].level = 1;
railOwnerUp.cash = 20000;
railOwnerUp.position = 5;
railUp.turnIndex = 0;
railUp.turnPhase = "postRoll";
railUp.upgradedThisTurn = false;
assert(actionUpgrade(railUp, railOwnerUp.id, 5) === null, "owner must upgrade own rail station");
assert(railUp.tiles[5].level === 2, `rail upgrade must reach Lv2, got ${railUp.tiles[5].level}`);

const lotCap = startSix("LOT5");
lotCap.round = 3;
const lotP = lotCap.players[0];
lotP.cash = 20000;
lotP.lotteryPromptedRound = 0;
for (let i = 0; i < 5; i++) {
  assert(actionLottery(lotCap, lotP.id, (i % 10) + 1) === null, `lottery ticket ${i + 1} should succeed`);
}
assert(lotteryTicketsBoughtThisRound(lotCap, lotP.id) === 5, "player must hold 5 tickets this round");
assert(typeof actionLottery(lotCap, lotP.id, 6) === "string", "6th lottery ticket in the same round must fail");

const jailEven = startSix("JAIL1");
const jailP = jailEven.players[0];
jailP.jailTurns = 3;
jailP.position = JAIL_TILE;
jailEven.turnIndex = 0;
jailEven.turnPhase = "preRoll";
assert(rollExact(jailEven, jailP, JAIL_TILE, 1, 1) === null, "even jail roll should succeed");
assert(jailP.jailTurns === 0, "even roll must free the player from jail");
assert(jailP.position !== JAIL_TILE, "even jail roll must move the player");

const jailOdd = startSix("JAIL2");
const jailOddP = jailOdd.players[0];
jailOddP.jailTurns = 3;
jailOddP.position = JAIL_TILE;
assert(rollExact(jailOdd, jailOddP, JAIL_TILE, 1, 2) === null, "odd jail roll should succeed");
assert(jailOddP.jailTurns === 2, `odd jail roll must keep the player jailed, got ${jailOddP.jailTurns}`);
assert(jailOddP.position === JAIL_TILE, "odd jail roll must not move the player");

const jailBail = startSix("JAIL3");
const jailBailP = jailBail.players[0];
jailBailP.jailTurns = 2;
jailBailP.cash = 5000;
jailBail.turnIndex = 0;
jailBail.turnPhase = "preRoll";
assert(actionPayJail(jailBail, jailBailP.id) === null, "paying jail bail should succeed");
assert(jailBailP.jailTurns === 0, "bail must clear jail turns");
assert(jailBailP.cash === 4200, `bail must cost 800, cash ${jailBailP.cash}`);

const cardOwn = startSix("CARD1");
const cardActor = cardOwn.players[0];
cardActor.cards = ["forcebuy", "demolish"];
cardOwn.turnPhase = "preRoll";
cardOwn.tiles[1].ownerId = cardActor.id;
cardOwn.tiles[1].level = 2;
cardOwn.tiles[1].propertyType = "residential";
assert(typeof actionUseCard(cardOwn, cardActor.id, "forcebuy", { tileId: 1 }) === "string", "forcebuy on own tile must fail");
assert(typeof actionUseCard(cardOwn, cardActor.id, "demolish", { tileId: 1 }) === "string", "demolish on own tile must fail");
assert(typeof actionUseCard(cardOwn, cardActor.id, "forcebuy", { tileId: 0 }) === "string", "forcebuy on start must fail");
cardOwn.tiles[4].ownerId = null;
assert(typeof actionUseCard(cardOwn, cardActor.id, "demolish", { tileId: 4 }) === "string", "demolish on empty tile must fail");
cardOwn.tiles[4].ownerId = cardOwn.players[1].id;
cardOwn.tiles[4].level = 0;
assert(typeof actionUseCard(cardOwn, cardActor.id, "demolish", { tileId: 4 }) === "string", "demolish on unbuilt opponent land must fail");

const sportsState = startSix("SPT1");
const sportsP = sportsState.players[0];
for (const p of sportsState.players) p.cash = 5000;
assert(rollExact(sportsState, sportsP, prevActive(1, 25, 2), 1, 1) === null, "roll onto sports tile");
assert(sportsP.position === 25, `expected sports tile 25, got ${sportsP.position}`);
assert(sportsState.turnPhase === "awaitSportsBet", `sports landing must open betting, got ${sportsState.turnPhase}`);
assert(sportsState.sportsBet?.pot === 3000, `6 players must create a 3000 pot, got ${sportsState.sportsBet?.pot}`);
assert(sportsState.players.every((p) => (sportsState.sportsBet?.stakes[p.id] ?? 0) === 500), "every player must pay the 500 sports stake");
const sportsRandom = Math.random;
Math.random = () => 0.9; // winner B
for (const p of sportsState.players) {
  assert(actionSportsPick(sportsState, p.id, "A") === null, `${p.name} sports pick A`);
}
Math.random = sportsRandom;
assert(sportsState.sportsBet?.step === "result", "sports bet must resolve after all picks");
assert(sportsState.sportsBet?.winner === "B", `forced winner must be B, got ${sportsState.sportsBet?.winner}`);
assert(sportsState.sportsBet?.refund === true, "nobody picked the winner, so stakes must refund");
assert(sportsState.players.every((p) => p.id === sportsP.id ? p.cash === 30000 : p.cash === 5000), "refund must restore every 500 stake");
assert(sportsState.log.some((l) => l.text.includes("无人猜中，全员退还")), "refund must announce 无人猜中");

const sportsWin = startSix("SPT2");
const sportsWinP = sportsWin.players[0];
for (const p of sportsWin.players) p.cash = 5000;
assert(rollExact(sportsWin, sportsWinP, prevActive(1, 25, 2), 1, 1) === null, "second sports landing");
Math.random = () => 0.1; // winner A
assert(actionSportsPick(sportsWin, sportsWin.players[0].id, "A") === null, "winner pick A");
assert(actionSportsPick(sportsWin, sportsWin.players[1].id, "A") === null, "second winner pick A");
for (const p of sportsWin.players.slice(2)) {
  assert(actionSportsPick(sportsWin, p.id, "B") === null, `${p.name} pick B`);
}
Math.random = sportsRandom;
assert(sportsWin.sportsBet?.refund === false, "winning picks must not refund");
assert(sportsWin.sportsBet?.winner === "A", "forced winner must be A");
assert(sportsWin.players[0].cash === 31000 && sportsWin.players[1].cash === 6000, `winners must split 3000 pot, cash ${sportsWin.players[0].cash}/${sportsWin.players[1].cash}`);
assert(sportsWin.players[2].cash === 4500, "losing picker keeps the stake deducted");

const sportsPoor = startSix("SPT3");
sportsPoor.players[1].cash = 120;
assert(rollExact(sportsPoor, sportsPoor.players[0], prevActive(1, 25, 2), 1, 1) === null, "poor player sports landing");
assert(sportsPoor.sportsBet, "sports phase must still open when a player has less than 500");
assert((sportsPoor.sportsBet?.stakes[sportsPoor.players[1].id] ?? 0) <= 120, "poor player must contribute available cash without crashing");

const finale = startSix("END60");
finale.round = 60;
finale.players[0].cash = 50000;
finale.players[1].cash = 12000;
finale.tiles[1].ownerId = finale.players[0].id;
finale.tiles[1].level = 2;
finale.tiles[1].propertyType = "residential";
for (let i = 0; i < 6; i++) {
  finale.turnIndex = i;
  finale.turnPhase = "postRoll";
  finale.pending = null;
  finale.players[i].hospitalTurns = 0;
  finale.players[i].jailTurns = 0;
  assert(actionEndTurn(finale, finale.players[i].id) === null, `end round 60 turn for player ${i}`);
}
assert(finale.phase === "ended", `round 60 wrap must force settlement, phase=${finale.phase}`);
assert(finale.winnerId === finale.players[0].id, `richest player must win round-60 settlement, winner=${finale.winnerId}`);
assert(finale.log.some((l) => l.text.includes("第 60 轮强制结算")), "round 60 must log forced settlement");
refreshNetWorth(finale);
assert(finale.players[0].netWorth > finale.players[1].netWorth, "round 60 ranking must use net worth");

{
  const files = [
    "server/index.ts",
    "server/rooms.ts",
    "server/game.ts",
    "shared/types.ts",
    "shared/constants.ts",
    "src/App.tsx",
    "src/ui/GameHud.tsx",
  ];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert(!/\baddChat\b|\bTAUNTS\b|case \"chat\"|case \"taunt\"|data-testid=\"open-chat\"|data-testid=\"chat-input\"|data-testid=\"chat-send\"|emit\(\"chat\"|emit\(\"taunt\"/.test(text), `${file} must not keep player chat APIs or UI`);
  }
  const hud = readFileSync(new URL("../src/ui/GameHud.tsx", import.meta.url), "utf8");
  assert(hud.includes("WorldChannel"), "world channel must remain");
  assert(hud.includes("操作历史"), "operation history must remain");
  assert(hud.includes("open-history-dock"), "history dock button must remain");
}

console.log("VERIFY RULES OK");
