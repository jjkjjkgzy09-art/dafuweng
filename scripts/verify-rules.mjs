import {
  BOARD_SIZE,
  HOSPITAL_TILE,
  JAIL_TILE,
  LOTTERY_DRAW_EVERY,
  LOTTERY_MAX,
  LOTTERY_MIN,
  LOTTERY_WIN_COUNT,
  MAX_ROUNDS,
  PARKING_TILE,
  STARTING_CARDS,
  lotterySalesOpen,
} from "../shared/constants.ts";
import { CORNER_TILES, RAIL_IDS, SIDE_TILES, STOCK_TILE_IDS, TILES, cityTileByName, isCorner, isSpecialEventTile, tileById } from "../shared/board.ts";
import { SIGNATURES, propertyCurrentValue } from "../shared/properties.ts";
import { RAIL_PRICE, chainedRailToll, currentRailToll, railTollRuleText, tileAssetPrice } from "../shared/rails.ts";
import { MARKET_INDEX_BASE, isStockSellHype, marketIndexOf, pickStockGod, playerStockNetPnl } from "../shared/stocks.ts";
import { computeCityToll, nightmarketCritLabel, nightmarketRuleText, NIGHTMARKET_CRIT_MULT } from "../shared/tolls.ts";
import { GLOBAL_EVENT_CARDS } from "../shared/events.ts";
import { tileRuleText } from "../shared/tileInfo.ts";
import {
  actionBuy,
  actionBuyCard,
  actionEndGame,
  actionEndTurn,
  actionLottery,
  actionMortgage,
  actionRailTransfer,
  actionRoll,
  actionSkipBuild,
  actionStock,
  actionStockConfirm,
  actionUpgrade,
  actionUseCard,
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

assert(MAX_ROUNDS === 100, `MAX_ROUNDS expected 100, got ${MAX_ROUNDS}`);
assert(STARTING_CARDS === 0, `STARTING_CARDS expected 0, got ${STARTING_CARDS}`);
assert(BOARD_SIZE === 60, `BOARD_SIZE expected 60, got ${BOARD_SIZE}`);
assert(BOARD_SIZE % 4 === 0, "board size must be a multiple of 4");
assert(SIDE_TILES === 15, `expected 15 tiles per side, got ${SIDE_TILES}`);
assert(TILES.length === BOARD_SIZE, `TILES length ${TILES.length} != BOARD_SIZE`);
assert(JAIL_TILE === 15 && PARKING_TILE === 30 && HOSPITAL_TILE === 45, "corners must stay symmetric");
assert(CORNER_TILES.every((id) => isCorner(id)), "corner helper mismatch");
assert(tileById(0).kind === "start" && tileById(15).kind === "jail" && tileById(30).kind === "rest" && tileById(45).kind === "hospital", "corner tiles misplaced");
assert(LOTTERY_MIN === 1 && LOTTERY_MAX === 10, "lottery range must be 1..10");
assert(LOTTERY_WIN_COUNT === 4, "lottery must draw 4 numbers");
assert(LOTTERY_DRAW_EVERY === 3, "lottery must draw every 3 rounds");
assert(LOTTERY_WIN_COUNT / (LOTTERY_MAX - LOTTERY_MIN + 1) === 0.4, "win rate must be 40%");
assert(lotterySalesOpen(3) && lotterySalesOpen(6) && lotterySalesOpen(99), "rounds 3/6/9 must sell lottery tickets");
assert(!lotterySalesOpen(1) && !lotterySalesOpen(2) && !lotterySalesOpen(4) && !lotterySalesOpen(5), "non-multiple-of-3 rounds must close lottery sales");
assert(GLOBAL_EVENT_CARDS.length === 6, "global event deck must have 6 cards");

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
  北京: 3800, 天津: 2200, 保定: 1700, 上海: 4000, 杭州: 2800, 南京: 2600, 苏州: 2400,
  深圳: 3900, 广州: 3400, 香港: 4200, 澳门: 3000, 成都: 2700, 重庆: 2500, 哈尔滨: 1800,
  沈阳: 1900, 大连: 2100, 牡丹江: 1650, 威海: 2000, 武汉: 2600, 长沙: 2200, 郑州: 2000,
  西安: 2300, 兰州: 1500, 乌鲁木齐: 1700, 厦门: 2400, 青岛: 2300, 台北: 2800, 昆明: 1900,
  三亚: 2600, 桂林: 1900, 拉萨: 1700, 多伦多: 3600, 东京: 4100, 纽约: 4400, 墨尔本: 3500,
};
assert(TILES.filter((t) => t.kind === "city").length === 35, `expected 35 cities, got ${TILES.filter((t) => t.kind === "city").length}`);
for (const [name, price] of Object.entries(CITY_PRICES)) {
  const tile = cityTileByName(name);
  assert(tile, `missing city ${name}`);
  assert(tile.price === price, `${name} price changed: ${tile.price} != ${price}`);
  assert(SIGNATURES[name], `missing signature for ${name}`);
}
assert(TILES.filter((t) => t.kind === "stock").length === 4, `expected 4 stock tiles, got ${TILES.filter((t) => t.kind === "stock").length}`);
assert(STOCK_TILE_IDS.length === 4, "STOCK_TILE_IDS must list 4 tiles");
assert(TILES.filter((t) => t.kind === "rail").length === 3, `expected 3 rail tiles, got ${TILES.filter((t) => t.kind === "rail").length}`);
assert(RAIL_IDS.length === 3, "RAIL_IDS must list 3 tiles");
assert(tileById(RAIL_IDS[0]).name === "北京南站" || TILES.some((t) => t.kind === "rail" && t.name === "北京南站"), "北京南站 missing");
assert(TILES.some((t) => t.kind === "rail" && t.name === "上海虹桥站"), "上海虹桥站 missing");
assert(TILES.some((t) => t.kind === "rail" && t.name === "广州南站"), "广州南站 missing");
assert(!TILES.some((t) => t.name === "成都东站"), "成都东站 must be removed");
assert(TILES.filter((t) => t.kind === "chance").length === 3, `expected 3 chance tiles, got ${TILES.filter((t) => t.kind === "chance").length}`);
assert(TILES.filter((t) => t.kind === "swan").length === 2, `expected 2 event tiles, got ${TILES.filter((t) => t.kind === "swan").length}`);
assert(TILES.filter((t) => t.kind === "lottery").length === 0, `expected 0 lottery board tiles, got ${TILES.filter((t) => t.kind === "lottery").length}`);
assert(TILES.filter((t) => t.kind === "commerce").length === 6, `expected 6 commerce tiles, got ${TILES.filter((t) => t.kind === "commerce").length}`);
assert(TILES.filter((t) => t.kind === "market").length === 2, `expected 2 market tiles, got ${TILES.filter((t) => t.kind === "market").length}`);
assert(TILES.filter((t) => t.kind === "start").length === 1, "start tile count");
assert(TILES.filter((t) => t.kind === "jail").length === 1, "jail tile count");
assert(TILES.filter((t) => t.kind === "rest").length === 1, "parking tile count");
assert(TILES.filter((t) => t.kind === "hospital").length === 1, "hospital tile count");
assert(TILES.filter((t) => t.kind === "tax").length === 1, "tax tile count");
assert(35 + 4 + 3 + 3 + 2 + 0 + 6 + 2 + 5 === 60, "tile count formula must equal 60");
assert(TILES.length === 60, "board must stay 60 tiles");
const commerceRule = tileRuleText(TILES.find((t) => t.kind === "commerce"));
assert(commerceRule.includes("1–3") && commerceRule.includes("4–6"), `commerce rule missing dice split: ${commerceRule}`);
assert(commerceRule.includes("商业危机") && commerceRule.includes("商业机遇"), `commerce rule missing event types: ${commerceRule}`);
for (const rail of TILES.filter((t) => t.kind === "rail")) {
  assert(rail.price === RAIL_PRICE, `${rail.name} price ${rail.price} != ${RAIL_PRICE}`);
  assert(tileAssetPrice(rail.kind, rail.price) === RAIL_PRICE, `${rail.name} asset price mismatch`);
}
assert(chainedRailToll(1) === 400 && chainedRailToll(2) === 1600 && chainedRailToll(3) === 3600, "chained rail toll table mismatch");
assert(chainedRailToll(2, true) === 3200, "travel boost must double chained rail toll");
assert(railTollRuleText().includes("1,600") || railTollRuleText().includes("1600"), `rail toll rule missing chained amounts: ${railTollRuleText()}`);

const specialIds = TILES.filter((t) => isSpecialEventTile(t.id)).map((t) => t.id);
assert(specialIds.length === 21, `expected 21 special event tiles, got ${specialIds.length}`);
for (let i = 0; i < BOARD_SIZE; i++) {
  const a = TILES[i];
  const b = TILES[(i + 1) % BOARD_SIZE];
  if (isSpecialEventTile(a.id) && isSpecialEventTile(b.id)) {
    throw new Error(`adjacent special tiles at ${a.id}:${a.name} and ${b.id}:${b.name}`);
  }
}
const sideCounts = [0, 0, 0, 0];
for (const id of specialIds) {
  if (id > 0 && id < 15) sideCounts[0]++;
  else if (id > 15 && id < 30) sideCounts[1]++;
  else if (id > 30 && id < 45) sideCounts[2]++;
  else if (id > 45 && id < 60) sideCounts[3]++;
}
assert(sideCounts.every((n) => n >= 5 && n <= 6), `special tiles must spread across 4 sides, got ${sideCounts}`);
assert(TILES.slice(56).every((t) => t.kind === "city" || t.kind === "stock" || t.id === 56), "bottom-right cluster of chance/event tiles must be gone");
assert(tileById(57).kind === "city" && tileById(58).kind === "city" && tileById(59).kind === "city", "tiles 57-59 must be cities, not stacked specials");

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
assert(state.turnPhase === "postRoll", `market close must resume postRoll, got ${state.turnPhase}`);
const blockedSell = actionStock(state, me.id, "PANDA", 1, "sell", false);
assert(typeof blockedSell === "string", `stock sell after market close should fail, got ${blockedSell}`);

assert(Array.isArray(state.lotteryHistory) && state.lotteryHistory.length === 0, "new game lotteryHistory must start empty");

const marketRule = tileRuleText(tileById(8));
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

shopper.position = 8;
marketState.blackMarketLandedThisTurn = false;
marketState.blackMarketBuyLeft = 0;
const standOnlyBuy = actionBuyCard(marketState, shopper.id);
assert(typeof standOnlyBuy === "string" && standOnlyBuy.includes("黑市"), `starting turn on black market should not allow buy, got ${standOnlyBuy}`);

shopper.position = 6;
marketState.turnPhase = "preRoll";
const originalRandomMarket = Math.random;
Math.random = () => 0; // dice 1+1 = 2, from tile 6 onto black market tile 8
const landMarket = actionRoll(marketState, shopper.id);
Math.random = originalRandomMarket;
assert(landMarket === null, `roll onto black market should succeed, got ${landMarket}`);
assert(shopper.position === 8, `expected to land on black market tile 8, got ${shopper.position}`);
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
assert(typeof secondMarketBuy === "string" && secondMarketBuy.includes("1 张"), `second black market buy should fail, got ${secondMarketBuy}`);

assert(actionEndTurn(marketState, shopper.id) === null, "end turn after black market visit should succeed");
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
assert(shopper.position === 8, "shopper should still stand on black market next turn");
assert(marketState.turnPhase === "preRoll", `next turn should start preRoll, got ${marketState.turnPhase}`);
assert(!canBuyBlackMarketCard(marketState, shopper.id), "next turn standing on black market should not allow buy");
const nextTurnBuy = actionBuyCard(marketState, shopper.id);
assert(typeof nextTurnBuy === "string" && nextTurnBuy.includes("黑市"), `next turn buy without landing should fail, got ${nextTurnBuy}`);

shopper.cash = 1_000_000;
shopper.position = 8;
marketState.turnPhase = "postRoll";
marketState.blackMarketLandedThisTurn = true;
for (let i = 0; i < 130; i++) {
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
assert(
  doublesState.turnPhase === "postRoll" || doublesState.turnPhase === "awaitUpgrade",
  `after doubles landing expected post-roll phase, got ${doublesState.turnPhase}`,
);
const endedTurn = actionEndTurn(doublesState, roller.id);
assert(endedTurn === null, `ending turn after doubles should succeed, got ${endedTurn}`);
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
  const s = createLobbyState(code, `${code}-0`);
  for (let i = 0; i < 6; i++) s.players.push(makePlayer(`${code}-${i}`, `测试${i}`, "panda", i, i === 0, i > 0));
  assert(!startGame(s), `${code} should start`);
  s.turnIndex = 0;
  s.turnPhase = "preRoll";
  s.players[0].jailTurns = 0;
  s.players[0].hospitalTurns = 0;
  return s;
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
assert(rollExact(commerceState, commercePlayer, 14, 1, 1) === null, "roll onto commerce should succeed");
assert(commercePlayer.position === 16, `expected commerce tile 16, got ${commercePlayer.position}`);
assert(tileById(16).kind === "commerce", "tile 16 must be commerce");
assert(commerceState.turnPhase === "postRoll", `commerce landing must not stall, got ${commerceState.turnPhase}`);
assert(String(commerceState.lastAction?.title ?? "").includes("商业风云") || commerceState.log.some((l) => l.text.includes("商业风云")), "commerce landing must notify");

const stayState = startSix("RAIL1");
const stayPlayer = stayState.players[0];
assert(rollExact(stayState, stayPlayer, 0, 2, 2) === null, "roll onto 北京南站 should succeed");
assert(stayPlayer.position === 4, `expected rail tile 4, got ${stayPlayer.position}`);
assert(stayState.turnPhase === "awaitBuy", `unowned rail should prompt buy, got ${stayState.turnPhase}`);
assert(stayState.pending?.price === RAIL_PRICE, `rail buy price ${stayState.pending?.price} != ${RAIL_PRICE}`);
assert(actionBuy(stayState, stayPlayer.id, false) === null, "skip rail buy should succeed");
assert(stayState.turnPhase === "awaitRailTransfer", `after rail settlement should offer transfer, got ${stayState.turnPhase}`);
const staySnap = snapshot(stayState);
assert(staySnap.pending?.type === "railTransfer", "reconnect snapshot must keep rail transfer pending");
assert(staySnap.turnPhase === "awaitRailTransfer", "reconnect snapshot must keep awaitRailTransfer");
assert(staySnap.railLandedByMove === true, "reconnect snapshot must keep railLandedByMove");
assert(actionRailTransfer(stayState, stayPlayer.id, null) === null, "stay at current rail should succeed");
assert(stayPlayer.position === 4, "stay must keep current station");
assert(stayState.turnPhase === "postRoll", `stay should finish into postRoll, got ${stayState.turnPhase}`);
assert(stayState.pending === null, "stay must clear transfer pending");

const buyDest = startSix("RAIL2");
const buyerRail = buyDest.players[0];
assert(rollExact(buyDest, buyerRail, 0, 2, 2) === null, "roll to rail for transfer-buy");
assert(actionBuy(buyDest, buyerRail.id, false) === null, "skip first rail buy");
assert(actionRailTransfer(buyDest, buyerRail.id, 18) === null, "transfer to unowned 上海虹桥站 should succeed");
assert(buyerRail.position === 18, `transfer should arrive at 18, got ${buyerRail.position}`);
assert(buyDest.turnPhase === "awaitBuy", `unowned destination should prompt buy, got ${buyDest.turnPhase}`);
assert(buyDest.pending?.tileId === 18, "destination buy tile mismatch");
assert(actionBuy(buyDest, buyerRail.id, true) === null, "buy destination rail should succeed");
assert(buyDest.tiles[18].ownerId === buyerRail.id, "destination rail ownership missing");
assert(buyDest.turnPhase !== "awaitRailTransfer", "destination arrival must not offer a second transfer");
assert(buyDest.railTransferUsedThisTurn === true, "transfer flag must stay used after destination buy");
assert(actionRailTransfer(buyDest, buyerRail.id, 32) !== null, "second transfer in the same turn must fail");

const enemyState = startSix("RAIL3");
const rider = enemyState.players[0];
const railOwner = enemyState.players[1];
enemyState.tiles[18].ownerId = railOwner.id;
enemyState.tiles[32].ownerId = railOwner.id;
assert(railToll(enemyState, railOwner.id) === 1600, `owner with 2 rails should charge 1600, got ${railToll(enemyState, railOwner.id)}`);
assert(currentRailToll(enemyState, 18) === 1600, "current rail toll helper mismatch");
assert(rollExact(enemyState, rider, 0, 2, 2) === null, "roll to first rail for enemy transfer");
assert(actionBuy(enemyState, rider.id, false) === null, "skip first rail");
const riderCash = rider.cash;
const ownerCash = railOwner.cash;
assert(actionRailTransfer(enemyState, rider.id, 18) === null, "transfer to enemy rail should succeed");
assert(rider.cash === riderCash - 1600, `enemy chained toll expected 1600, cash ${rider.cash} from ${riderCash}`);
assert(railOwner.cash === ownerCash + 1600, "owner should receive chained rail toll");
assert(enemyState.turnPhase !== "awaitRailTransfer", "enemy destination must not reopen transfer");

const selfState = startSix("RAIL4");
const selfRider = selfState.players[0];
selfState.tiles[18].ownerId = selfRider.id;
assert(rollExact(selfState, selfRider, 0, 2, 2) === null, "roll to rail for self transfer");
assert(actionBuy(selfState, selfRider.id, false) === null, "skip first rail before self transfer");
const selfCash = selfRider.cash;
assert(actionRailTransfer(selfState, selfRider.id, 18) === null, "transfer to own rail should succeed");
assert(selfRider.cash === selfCash, "own destination rail must charge ¥0");
assert(selfState.turnPhase === "postRoll", "self destination should end in postRoll");

const mortState = startSix("RAIL5");
const mortRider = mortState.players[0];
const mortOwner = mortState.players[1];
mortState.tiles[18].ownerId = mortOwner.id;
mortState.tiles[18].mortgaged = true;
assert(currentRailToll(mortState, 18) === 0, "mortgaged rail current toll must be 0");
assert(rollExact(mortState, mortRider, 0, 2, 2) === null, "roll to rail for mortgaged transfer");
assert(actionBuy(mortState, mortRider.id, false) === null, "skip first rail before mortgaged transfer");
const mortCash = mortRider.cash;
assert(actionRailTransfer(mortState, mortRider.id, 18) === null, "transfer to mortgaged rail should succeed");
assert(mortRider.cash === mortCash, "mortgaged destination must charge ¥0");

const salaryState = startSix("RAIL6");
const salaryPlayer = salaryState.players[0];
salaryState.tiles[32].ownerId = salaryPlayer.id;
assert(rollExact(salaryState, salaryPlayer, 28, 2, 2) === null, "roll onto 广州南站");
assert(salaryPlayer.position === 32, `expected 广州南站, got ${salaryPlayer.position}`);
assert(salaryState.turnPhase === "awaitRailTransfer", "own rail landing should offer transfer");
const salaryCash = salaryPlayer.cash;
salaryState.tiles[10].trap = "bomb";
salaryState.tiles[10].trapOwnerId = salaryState.players[1].id;
assert(actionRailTransfer(salaryState, salaryPlayer.id, 4) === null, "transfer across start should succeed");
assert(salaryPlayer.position === 4, "transfer must land on destination rail");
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
assert(valueState.turnPhase === "awaitRailTransfer", "after buying rail should offer transfer");
assert(actionRailTransfer(valueState, valuePlayer.id, null) === null, "stay after buying rail");
refreshNetWorth(valueState);
assert(valuePlayer.cash === cashBeforeRailBuy - RAIL_PRICE, `rail purchase cash mismatch: ${valuePlayer.cash}`);
assert(valuePlayer.netWorth === cashBeforeRailBuy, `rail valuation must use purchase price, netWorth=${valuePlayer.netWorth}`);
const cashBeforeMortgage = valuePlayer.cash;
const worthBeforeMortgage = valuePlayer.netWorth;
assert(actionMortgage(valueState, valuePlayer.id, 4, true) === null, "mortgage rail should succeed");
assert(valuePlayer.cash === cashBeforeMortgage + RAIL_PRICE * 0.5, `mortgage payout must be 50% of ${RAIL_PRICE}`);
refreshNetWorth(valueState);
assert(valuePlayer.netWorth === worthBeforeMortgage, `mortgaged rail valuation mismatch, netWorth=${valuePlayer.netWorth}`);
const redeemCost = Math.round(RAIL_PRICE * 0.5 * 1.1);
assert(actionMortgage(valueState, valuePlayer.id, 4, false) === null, "redeem rail should succeed");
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

const viewOnly = startSix("STK0");
const viewer = viewOnly.players[0];
viewer.position = STOCK_TILE_IDS[0];
viewOnly.turnPhase = "postRoll";
assert(typeof actionStock(viewOnly, viewer.id, "PANDA", 1, "buy", false) === "string", "normal-turn buy must be rejected even on a stock tile");
assert(typeof actionStock(viewOnly, viewer.id, "HOTPOT", 1, "sell", false) === "string", "normal-turn sell must be rejected");

const landState = startSix("STK1");
const lander = landState.players[0];
const other = landState.players[1];
other.isBot = false;
other.connected = true;
other.position = 0;
lander.cash = 50000;
other.cash = 50000;
const pricesBefore = landState.stocks.map((s) => s.price);
const historyBefore = landState.marketHistory.length;
assert(rollExact(landState, lander, 0, 3, 3) === null, "roll onto stock tile should succeed");
assert(lander.position === 6, `expected stock tile 6, got ${lander.position}`);
assert(tileById(6).kind === "stock", "tile 6 must be stock");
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
assert(landState.turnPhase === "postRoll", `after close turn should resume postRoll, got ${landState.turnPhase}`);
assert(landState.turnIndex === 0, "closing the market must not advance or duplicate the turn");
assert(actionEndTurn(landState, lander.id) === null, "triggering player must be able to end turn after market close");
assert(landState.turnIndex === 1, `turn should advance once after resume, got ${landState.turnIndex}`);

const bankruptState = startSix("STK2");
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
const timeoutPlayer = timeoutState.players[0];
timeoutPlayer.cash = 40000;
for (const p of timeoutState.players) p.isBot = false;
openGlobalStockMarket(timeoutState, timeoutPlayer);
assert(timeoutState.stockMarket?.timeoutMs > 0, "market timeout must be configured");
assert(actionStockConfirm(timeoutState, timeoutPlayer.id) === null, "one player can confirm before timeout");
assert(timeoutState.stockMarket !== null, "market stays open with unconfirmed players");
assert(timeoutStockMarket(timeoutState) === true, "timeout must auto-confirm remaining players");
assert(timeoutState.stockMarket === null, "timeout must close the market");
assert(timeoutState.turnPhase === "postRoll", "timeout must resume the paused turn");
assert(actionEndTurn(timeoutState, timeoutPlayer.id) === null, "game must continue after timeout resume");

console.log("VERIFY RULES OK");
