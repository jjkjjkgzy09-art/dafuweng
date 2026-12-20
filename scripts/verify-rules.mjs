import {
  MAX_ROUNDS,
  LOTTERY_MIN,
  LOTTERY_MAX,
  LOTTERY_WIN_COUNT,
  LOTTERY_DRAW_EVERY,
  lotterySalesOpen,
} from "../shared/constants.ts";
import { SIGNATURES } from "../shared/properties.ts";
import { GLOBAL_EVENT_CARDS } from "../shared/events.ts";
import {
  actionBuyCard,
  actionEndGame,
  actionLottery,
  actionUpgrade,
  createLobbyState,
  drawLotteryNumbers,
  makePlayer,
  startGame,
} from "../server/game.ts";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

assert(MAX_ROUNDS === 100, `MAX_ROUNDS expected 100, got ${MAX_ROUNDS}`);
assert(LOTTERY_MIN === 1 && LOTTERY_MAX === 10, "lottery range must be 1..10");
assert(LOTTERY_WIN_COUNT === 4, "lottery must draw 4 numbers");
assert(LOTTERY_DRAW_EVERY === 2, "lottery must draw every 2 rounds");
assert(LOTTERY_WIN_COUNT / (LOTTERY_MAX - LOTTERY_MIN + 1) === 0.4, "win rate must be 40%");
assert(lotterySalesOpen(1) && lotterySalesOpen(3) && lotterySalesOpen(99), "odd rounds must sell lottery tickets");
assert(!lotterySalesOpen(2) && !lotterySalesOpen(4) && !lotterySalesOpen(100), "even rounds must close lottery sales");
assert(GLOBAL_EVENT_CARDS.length === 6, "global event deck must have 6 cards");

const cities = Object.keys(SIGNATURES);
assert(cities.length === 30, `expected 30 signatures, got ${cities.length}`);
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

assert(state.round === 1, `new game should start on odd round 1, got ${state.round}`);
const oddBuy = actionLottery(state, me.id, 7);
assert(oddBuy === null, `odd-round lottery buy should succeed, got ${oddBuy}`);
assert(state.lottery.tickets.some((t) => t.playerId === me.id && t.number === 7), "odd-round ticket missing");

state.round = 2;
const evenBuy = actionLottery(state, me.id, 3);
assert(
  typeof evenBuy === "string" && evenBuy.includes("暂停售票"),
  `even-round lottery buy should be rejected, got ${evenBuy}`,
);

state.round = 1;
state.turnPhase = "preRoll";
me.cash = Math.max(me.cash, 2000);
const bought = actionBuyCard(state, me.id);
assert(bought === null, `buy card should succeed, got ${bought}`);
assert(state.lastAction?.fx === "cardDraw", `buy card should emit cardDraw fx, got ${state.lastAction?.fx}`);
assert(state.lastAction?.cardId, "card draw missing cardId");
assert(state.lastAction?.cardName, "card draw missing cardName");
assert(state.lastAction?.cardIcon, "card draw missing cardIcon");
assert(state.lastAction?.cardDesc, "card draw missing cardDesc");
assert(state.lastAction?.actorId === me.id, "card draw missing player id");

const multi = createLobbyState("TEST02", "h0");
multi.players.push(makePlayer("h0", "房主", "panda", 0, true, false));
multi.players.push(makePlayer("h1", "客人", "fox", 1, false, false));
for (let i = 2; i < 6; i++) multi.players.push(makePlayer(`b${i}`, `电脑${i}`, "cat", i, false, true));
assert(!startGame(multi), "multi-human room should start");
const denied = actionEndGame(multi, "h1");
assert(typeof denied === "string", `non-host in multi-human room should not end the game, got ${denied}`);
assert(multi.phase === "playing", "denied endGame must leave the match playing");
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

console.log("VERIFY RULES OK");
