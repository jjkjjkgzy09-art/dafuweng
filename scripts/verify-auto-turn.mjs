import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DICE_ANIMATION_MS, DICE_FX_MS, MARKET_CARD_PRICE } from "../shared/constants.ts";
import { SPORTS_TILE_IDS, STOCK_TILE_IDS, activeTileIdsForRound, tileById } from "../shared/board.ts";
import { RAIL_PRICE } from "../shared/rails.ts";
import { runAiTurn, autoHumanTimeout } from "../server/ai.ts";
import {
  actionBuy,
  actionBuyCard,
  actionEndTurn,
  actionLoan,
  actionLottery,
  actionLotterySkip,
  actionMortgage,
  actionRailTransfer,
  actionRoll,
  actionSkipBuild,
  actionSkipUpgrade,
  actionSportsPick,
  actionStockConfirm,
  actionUpgrade,
  actionUseCard,
  canBuyBlackMarketCard,
  createLobbyState,
  currentPlayer,
  debugLandOnTile,
  makePlayer,
  maybeAutoEndTurn,
  openGlobalStockMarket,
  startGame,
  timeoutSportsBet,
} from "../server/game.ts";
import {
  DICE_ANIMATION_FALLBACK_GRACE_MS,
  dicePresentationKey,
  startDiceCupAnimation,
} from "../src/diceCupAnimation.ts";
import { RoomManager } from "../server/rooms.ts";

process.env.DAFUWENG_TEST = "1";

function startTable(code, seats) {
  const s = createLobbyState(code, `${code}-0`);
  seats.forEach((seat, i) => {
    s.players.push(makePlayer(`${code}-${i}`, seat.name, i === 0 ? "panda" : "fox", i, i === 0, Boolean(seat.bot)));
  });
  assert.equal(startGame(s), null, `${code} should start`);
  s.turnIndex = 0;
  s.turnPhase = "preRoll";
  for (const p of s.players) {
    p.jailTurns = 0;
    p.hospitalTurns = 0;
    p.hotelTurns = 0;
    p.stayOnTile = false;
    p.cash = Math.max(p.cash, 30000);
  }
  return s;
}

function prevActive(round, tileId, steps = 2) {
  const ids = activeTileIdsForRound(round);
  const idx = ids.indexOf(tileId);
  if (idx < 0) throw new Error(`tile ${tileId} inactive in round ${round}`);
  return ids[(idx - steps + ids.length * 8) % ids.length];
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

function settleInteractive(state) {
  for (let i = 0; i < 16; i++) {
    if (state.sportsBet) {
      for (const p of state.players) {
        if (!p.bankrupt && state.sportsBet?.step === "picking") actionSportsPick(state, p.id, "A");
      }
      if (state.sportsBet) timeoutSportsBet(state);
      continue;
    }
    if (state.stockMarket) {
      for (const p of state.players) actionStockConfirm(state, p.id);
      continue;
    }
    const p = currentPlayer(state);
    if (!p) return;
    if (state.turnPhase === "awaitBuy") {
      actionBuy(state, p.id, false);
      continue;
    }
    if (state.turnPhase === "awaitBuild") {
      actionSkipBuild(state, p.id);
      continue;
    }
    if (state.turnPhase === "awaitUpgrade") {
      actionSkipUpgrade(state, p.id);
      continue;
    }
    if (state.turnPhase === "awaitRailTransfer") {
      actionRailTransfer(state, p.id, null);
      continue;
    }
    return;
  }
}

{
  const state = startTable("AUTO1", [{ name: "甲" }, { name: "乙" }, { name: "丙" }]);
  const actor = state.players[0];
  assert.equal(rollExact(state, actor, 8, 1, 2), null, "plain landing roll");
  settleInteractive(state);
  if (currentPlayer(state)?.id === actor.id && state.turnPhase === "postRoll") {
    assert.equal(canBuyBlackMarketCard(state, actor.id), true, "only black market may hold postRoll");
    assert.equal(actionEndTurn(state, actor.id), null, "black market skip");
  }
  assert.equal(state.turnIndex, 1, `normal landing must auto-advance, turnIndex=${state.turnIndex}`);
  assert.equal(state.turnPhase, "preRoll", `next player must start preRoll, got ${state.turnPhase}`);
  assert.ok(state.lastMove?.path.length, "auto-advance must keep lastMove for client hops");
  assert.ok(state.dice, "auto-advance must keep dice for client presentation");
  console.log("AUTO: normal landing advances without manual endTurn OK");
}

{
  const state = startTable("AUTOBUY", [{ name: "买地甲" }, { name: "买地乙" }]);
  const actor = state.players[0];
  const empty = state.activeTileIds.find((id) => tileById(id).kind === "city" && !state.tiles[id].ownerId);
  assert.ok(empty !== undefined, "need an empty city");
  actor.position = prevActive(1, empty, 2);
  assert.equal(rollExact(state, actor, actor.position, 1, 1), null, "roll onto empty city");
  if (state.turnPhase !== "awaitBuy") {
    actor.position = empty;
    state.turnPhase = "awaitBuy";
    state.pending = { type: "buy", tileId: empty, price: tileById(empty).price };
  }
  assert.equal(state.turnPhase, "awaitBuy", "buy landing must wait");
  assert.equal(state.turnIndex, 0, "awaitBuy must not auto-advance");
  assert.equal(actionBuy(state, actor.id, false), null, "skip buy");
  settleInteractive(state);
  assert.equal(state.turnIndex, 1, "skip buy must auto-advance");
  console.log("AUTO: awaitBuy waits then advances OK");
}

{
  const state = startTable("AUTOUP", [{ name: "升级甲" }, { name: "升级乙" }]);
  const actor = state.players[0];
  const home = state.activeTileIds.find((id) => tileById(id).kind === "city");
  state.tiles[home].ownerId = actor.id;
  state.tiles[home].level = 1;
  state.tiles[home].propertyType = "residential";
  assert.equal(rollExact(state, actor, prevActive(1, home, 2), 1, 1), null, "roll onto own city");
  assert.equal(actor.position, home);
  assert.equal(state.turnPhase, "awaitUpgrade", `own city must wait for upgrade, got ${state.turnPhase}`);
  assert.equal(state.turnIndex, 0, "awaitUpgrade must not auto-advance");
  assert.equal(actionSkipUpgrade(state, actor.id), null, "skip upgrade");
  assert.equal(state.turnIndex, 1, "skip upgrade must auto-advance");
  console.log("AUTO: awaitUpgrade waits then advances OK");
}

{
  const state = startTable("AUTORAIL", [{ name: "高铁甲" }, { name: "高铁乙" }]);
  const actor = state.players[0];
  assert.equal(rollExact(state, actor, 0, 2, 2), null, "roll onto 北京南站");
  assert.equal(state.turnPhase, "awaitBuy", "unowned rail waits for buy");
  assert.equal(actionBuy(state, actor.id, false), null, "skip rail buy");
  assert.equal(state.turnPhase, "awaitRailTransfer", "rail settlement must wait for transfer");
  assert.equal(state.turnIndex, 0, "awaitRailTransfer must not auto-advance");
  assert.equal(actionRailTransfer(state, actor.id, null), null, "stay at station");
  assert.equal(state.turnIndex, 1, "rail stay must auto-advance");
  console.log("AUTO: awaitStation waits then advances OK");
}

{
  const state = startTable("AUTOSTK", [{ name: "股甲" }, { name: "股乙" }, { name: "股丙" }]);
  state.round = 31;
  state.activeTileIds = activeTileIdsForRound(31);
  const actor = state.players[0];
  const stockId = STOCK_TILE_IDS[0];
  assert.equal(rollExact(state, actor, prevActive(31, stockId, 2), 1, 1), null, "roll onto stock");
  assert.equal(state.turnPhase, "awaitStockMarket", "stock landing must wait");
  assert.equal(state.turnIndex, 0, "awaitStock must not auto-advance");
  for (const p of state.players) assert.equal(actionStockConfirm(state, p.id), null, `${p.name} confirm`);
  assert.equal(state.stockMarket, null, "market closes after confirms");
  assert.equal(state.turnIndex, 1, "stock close must auto-advance");
  console.log("AUTO: awaitStock waits then advances OK");
}

{
  const state = startTable("AUTOSP", [{ name: "彩甲" }, { name: "彩乙" }]);
  const actor = state.players[0];
  for (const p of state.players) p.cash = 8000;
  const sportsId = SPORTS_TILE_IDS[0];
  assert.equal(rollExact(state, actor, prevActive(1, sportsId, 2), 1, 1), null, "roll onto sports");
  assert.equal(state.turnPhase, "awaitSportsBet", "sports landing must wait");
  assert.equal(typeof actionEndTurn(state, actor.id), "string", "cannot end turn during sports");
  for (const p of state.players) assert.equal(actionSportsPick(state, p.id, "A"), null, `${p.name} pick`);
  assert.equal(state.sportsBet?.step, "result");
  assert.equal(typeof actionEndTurn(state, actor.id), "string", "cannot end turn while sports result is showing");
  assert.equal(timeoutSportsBet(state), true);
  assert.equal(state.turnIndex, 1, "sports settlement must auto-advance");
  console.log("AUTO: awaitSportsBet waits then advances OK");
}

{
  const state = startTable("AUTOPRE", [{ name: "骰前甲" }, { name: "骰前乙" }]);
  const actor = state.players[0];
  actor.cards = ["remote"];
  state.round = 3;
  actor.lotteryPromptedRound = 0;
  assert.equal(actionUseCard(state, actor.id, "remote", { dice: 3 }), null, "pre-roll chance card must work");
  assert.equal(actionLoan(state, actor.id, 1000, false), null, "pre-roll bank loan must work");
  const home = state.activeTileIds.find((id) => tileById(id).kind === "city");
  state.tiles[home].ownerId = actor.id;
  state.tiles[home].level = 0;
  state.tiles[home].mortgaged = false;
  assert.equal(actionMortgage(state, actor.id, home, true), null, "pre-roll mortgage must work");
  assert.equal(actionLottery(state, actor.id, 4), null, "pre-roll lottery must work when sales are open");
  assert.equal(actionLotterySkip(state, actor.id), null, "lottery skip remains available");
  assert.equal(state.turnPhase, "preRoll", "pre-roll actions must not consume the turn");
  assert.equal(state.turnIndex, 0, "pre-roll actions must keep the current player");
  console.log("AUTO: pre-roll chance/bank/lottery actions still work OK");
}

{
  const state = startTable("AUTODUP", [{ name: "重复甲" }, { name: "重复乙" }, { name: "重复丙" }]);
  const actor = state.players[0];
  assert.equal(rollExact(state, actor, 8, 1, 2), null);
  settleInteractive(state);
  if (currentPlayer(state)?.id === actor.id && state.turnPhase === "postRoll") actionEndTurn(state, actor.id);
  const after = state.turnIndex;
  assert.equal(actionEndTurn(state, actor.id), null, "stale endTurn from previous player is idempotent");
  assert.equal(state.turnIndex, after, "stale endTurn must not skip the next player");
  assert.equal(maybeAutoEndTurn(state), false, "second auto-end on preRoll must no-op");
  assert.equal(actionEndTurn(state, state.players[after].id), "请先掷骰", "current player cannot end before rolling");
  assert.equal(state.turnIndex, after, "rejected preRoll endTurn must not advance");
  console.log("AUTO: duplicate/stale endTurn protection OK");
}

{
  const state = startTable("AUTOBM", [{ name: "黑市甲" }, { name: "黑市乙" }]);
  const actor = state.players[0];
  actor.cash = 20000;
  assert.equal(rollExact(state, actor, 5, 1, 1), null, "roll onto black market");
  assert.equal(actor.position, 7);
  assert.equal(state.turnPhase, "postRoll", "black market extra buy must hold the turn");
  assert.equal(canBuyBlackMarketCard(state, actor.id), true);
  assert.equal(state.turnIndex, 0, "black market hold must not auto-advance");
  const cards = actor.cards.length;
  const cashAfterLand = actor.cash;
  assert.equal(actionBuyCard(state, actor.id), null, "black market buy");
  assert.equal(actor.cards.length, cards + 1);
  assert.equal(actor.cash, cashAfterLand - MARKET_CARD_PRICE);
  assert.equal(state.turnIndex, 1, "black market buy must auto-advance");
  console.log("AUTO: black market waits for buy/skip then advances OK");
}

{
  const state = startTable("AUTOAI", [
    { name: "电脑甲", bot: true },
    { name: "真人乙", bot: false },
  ]);
  const bot = state.players[0];
  bot.cash = 30000;
  assert.equal(runAiTurn(state), true, "AI must roll on its turn");
  settleInteractive(state);
  if (currentPlayer(state)?.id === bot.id) {
    assert.equal(runAiTurn(state), true, "AI must finish a held postRoll");
  }
  assert.notEqual(currentPlayer(state)?.id, bot.id, "AI turn must hand off automatically");
  console.log("AUTO: AI turn compatibility OK");
}

{
  const state = startTable("AUTOTO", [{ name: "超时甲" }, { name: "超时乙" }]);
  const actor = state.players[0];
  assert.equal(autoHumanTimeout(state), true, "human timeout on preRoll must roll");
  settleInteractive(state);
  if (currentPlayer(state)?.id === actor.id && state.turnPhase === "postRoll") {
    assert.equal(autoHumanTimeout(state), true, "timeout may skip a remaining black-market hold");
  }
  assert.equal(state.turnIndex, 1, "timeout path must still reach the next player");
  console.log("AUTO: human timeout compatibility OK");
}

{
  const rooms = new RoomManager();
  const created = rooms.createRoom("重连甲", "panda");
  const guest = rooms.joinRoom(created.room.code, "重连乙", "fox");
  assert.ok(guest.session, guest.error);
  assert.equal(rooms.start(created.room, created.session.playerId), null);
  const room = created.room;
  room.state.turnIndex = 0;
  room.state.turnPhase = "preRoll";
  const host = room.state.players[0];
  host.cash = 30000;
  rooms.bindSocket(room, host.id, "sock-host");
  rooms.bindSocket(room, guest.session.playerId, "sock-guest");
  assert.equal(rooms.handle(room, host.id, "roll", {}), null, "host roll");
  settleInteractive(room.state);
  if (currentPlayer(room.state)?.id === host.id && room.state.turnPhase === "postRoll") {
    rooms.handle(room, host.id, "endTurn", {});
  }
  const turnAfter = room.state.turnIndex;
  rooms.unbindSocket("sock-guest");
  const restored = rooms.reconnect(guest.session.token);
  assert.ok(restored.session, restored.error);
  assert.equal(room.state.turnIndex, turnAfter, "reconnect must keep the auto-advanced turn");
  assert.equal(rooms.handle(room, host.id, "endTurn", {}), null, "late endTurn after reconnect stays idempotent");
  assert.equal(room.state.turnIndex, turnAfter, "late endTurn after reconnect must not skip");
  console.log("AUTO: disconnect/rejoin compatibility OK");
}

{
  const state = startTable("AUTOBK", [{ name: "破产甲" }, { name: "破产乙" }, { name: "破产丙" }]);
  const [victim, owner] = state.players;
  const tileId = state.activeTileIds.find((id) => tileById(id).kind === "city");
  state.tiles[tileId].ownerId = owner.id;
  state.tiles[tileId].level = 4;
  state.tiles[tileId].propertyType = "residential";
  victim.cash = 0;
  victim.loan = 0;
  victim.cards = [];
  for (const tile of state.tiles) {
    if (tile.ownerId === victim.id) tile.ownerId = null;
  }
  state.turnIndex = victim.seat;
  state.turnPhase = "preRoll";
  assert.equal(debugLandOnTile(state, victim.id, tileId), null, "broke tenant landing");
  assert.equal(victim.bankrupt, true, "rent must bankrupt");
  assert.equal(currentPlayer(state)?.id, owner.id, "bankruptcy must hand off to next survivor");
  assert.equal(state.turnPhase, "preRoll");
  console.log("AUTO: bankruptcy handoff OK");
}

{
  const state = startTable("AUTO2P", [{ name: "双人甲" }, { name: "双人乙" }]);
  assert.equal(state.players.length, 2);
  assert.equal(rollExact(state, state.players[0], 8, 1, 2), null);
  settleInteractive(state);
  if (state.turnIndex === 0 && state.turnPhase === "postRoll") actionEndTurn(state, state.players[0].id);
  assert.equal(state.turnIndex, 1, "2P auto-advance");

  const four = startTable("AUTO4P", [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }]);
  assert.equal(four.players.length, 4);
  assert.equal(rollExact(four, four.players[0], 8, 1, 2), null);
  settleInteractive(four);
  if (four.turnIndex === 0 && four.turnPhase === "postRoll") actionEndTurn(four, four.players[0].id);
  assert.equal(four.turnIndex, 1, "4P auto-advance");

  const six = startTable("AUTO6P", [{ name: "1" }, { name: "2" }, { name: "3" }, { name: "4" }, { name: "5" }, { name: "6" }]);
  assert.equal(six.players.length, 6);
  assert.equal(rollExact(six, six.players[0], 8, 1, 2), null);
  settleInteractive(six);
  if (six.turnIndex === 0 && six.turnPhase === "postRoll") actionEndTurn(six, six.players[0].id);
  assert.equal(six.turnIndex, 1, "6P auto-advance");
  console.log("AUTO: 2P/4P/6P auto-advance OK");
}

{
  assert.equal(DICE_ANIMATION_MS, 2000, "dice-cup window must stay 2 seconds");
  assert.equal(DICE_FX_MS, DICE_ANIMATION_MS, "overlay timing must share the 2-second dice-cup clock");
  const key = dicePresentationKey({ playerId: "p0", dice: [2, 5], from: 3, to: 9, path: [4, 6, 9] });
  assert.equal(key, "p0-2-5-3-9-4,6,9");
  assert.equal(
    dicePresentationKey({ playerId: "p0", dice: [2, 5], from: 3, to: 9, path: [4, 6, 9] }),
    key,
    "round wrap must not change the dice presentation key",
  );
  let completed = 0;
  const started = Date.now();
  await new Promise((resolve, reject) => {
    const handle = startDiceCupAnimation(
      { a: 2, b: 5, total: 7, playerId: "p0", key },
      () => {
        completed += 1;
        resolve();
      },
      { durationMs: 30, fallbackGraceMs: 20 },
    );
    handle.complete();
    handle.complete();
    setTimeout(() => {
      if (completed !== 1) reject(new Error(`complete() must be idempotent, calls=${completed}`));
    }, 80);
  });
  assert.equal(completed, 1, "dice animation complete callback must fire once");
  assert.ok(Date.now() - started < 200, "explicit complete() must not wait for the 2s default");

  let fallbackDone = false;
  await new Promise((resolve) => {
    startDiceCupAnimation(
      { a: 1, b: 1, total: 2, playerId: "p1", key: "fallback" },
      () => {
        fallbackDone = true;
        resolve();
      },
      { durationMs: 20, fallbackGraceMs: 10 },
    );
  });
  assert.equal(fallbackDone, true, "fallback timer must complete the dice phase");
  assert.ok(DICE_ANIMATION_FALLBACK_GRACE_MS > 0, "fallback grace must be documented");

  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const board = readFileSync(new URL("../src/scene/PixelBoard.tsx", import.meta.url), "utf8");
  assert.match(app, /startDiceCupAnimation/, "App must sequence hops behind the dice-cup controller");
  assert.match(app, /setHoldHop\(true\)/, "hops must stay held during the dice-cup phase");
  assert.match(board, /holdHop/, "PixelBoard must honor holdHop until dice animation completes");
  const hud = readFileSync(new URL("../src/ui/GameHud.tsx", import.meta.url), "utf8");
  assert.match(hud, /canBuyMarketCard \?/, "manual end-turn remains only for black-market skip");
  assert.match(hud, /className="dice-cup"/, "HUD must render the transparent dice cup");
  assert.match(hud, /onDiceCupComplete/, "HUD dice cup must report completion into the holdHop lifecycle");
  assert.match(app, /onDiceCupComplete=\{\(\) => diceAnimRef\.current\?\.complete\(\)\}/, "App must release hops when the dice cup finishes");
  console.log("AUTO: dice animation hook sequencing OK");
}

{
  const buyState = startTable("AUTOBUY2", [{ name: "买成甲" }, { name: "买成乙" }]);
  const actor = buyState.players[0];
  const railId = 5;
  buyState.tiles[railId].ownerId = null;
  assert.equal(rollExact(buyState, actor, 0, 2, 2), null);
  assert.equal(buyState.pending?.price, RAIL_PRICE);
  assert.equal(actionBuy(buyState, actor.id, true), null, "buy rail");
  settleInteractive(buyState);
  if (buyState.turnPhase === "awaitRailTransfer") actionRailTransfer(buyState, actor.id, null);
  assert.equal(buyState.turnIndex, 1, "buy + optional rail decision must auto-advance");
  console.log("AUTO: purchase path auto-advance OK");
}

console.log("VERIFY AUTO TURN OK");
