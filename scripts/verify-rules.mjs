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
import { CORNER_TILES, SIDE_TILES, STOCK_TILE_IDS, TILES, cityTileByName, isCorner, isSpecialEventTile, tileById } from "../shared/board.ts";
import { SIGNATURES, propertyCurrentValue } from "../shared/properties.ts";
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
  actionRoll,
  actionSkipBuild,
  actionStock,
  actionUpgrade,
  actionUseCard,
  canBuyBlackMarketCard,
  createLobbyState,
  drawLotteryNumbers,
  makePlayer,
  refreshNetWorth,
  startGame,
} from "../server/game.ts";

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
assert(TILES.filter((t) => t.kind === "stock").length === 6, `expected 6 stock tiles, got ${TILES.filter((t) => t.kind === "stock").length}`);
assert(STOCK_TILE_IDS.length === 6, "STOCK_TILE_IDS must list 6 tiles");
const stockGaps = STOCK_TILE_IDS.map((id, i) => (STOCK_TILE_IDS[(i + 1) % 6] - id + BOARD_SIZE) % BOARD_SIZE);
assert(stockGaps.every((g) => g === 10), `stock tiles must be evenly spaced by 10, got ${stockGaps}`);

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
assert(typeof blockedStock === "string" && blockedStock.includes("股市"), `stock buy off-tile should fail, got ${blockedStock}`);
me.position = STOCK_TILE_IDS[0];
const cashBefore = me.cash;
const openStock = actionStock(state, me.id, "PANDA", 1, "buy", false);
assert(openStock === null, `stock buy on stock tile should succeed, got ${openStock}`);
assert(me.stocks.PANDA.shares === 1, "stock buy did not add shares");
assert(me.cash < cashBefore, "stock buy did not spend cash");
assert(me.stocks.PANDA.spotAvgCost > 0, "spot average cost missing after buy");
assert(Array.isArray(state.marketHistory) && state.marketHistory[0] === MARKET_INDEX_BASE, "market index should start at 1000");
assert(Math.abs(marketIndexOf(state.stocks) - MARKET_INDEX_BASE) < 0.01, "fresh market index should be 1000");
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
const blockedSell = actionStock(state, me.id, "PANDA", 1, "sell", false);
assert(typeof blockedSell === "string", `stock sell off-tile should fail, got ${blockedSell}`);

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

console.log("VERIFY RULES OK");
