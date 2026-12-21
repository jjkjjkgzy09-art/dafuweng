import assert from "node:assert/strict";
import { lotterySalesOpen } from "../shared/constants.ts";
import { RAIL_IDS, activeTileIdsForRound } from "../shared/board.ts";
import {
  isMapExpansionNotice,
  policyForAction,
  requiresManualConfirm,
  shouldAutoReleaseBlockingOverlay,
} from "../shared/notifications.ts";
import { runAiTurn } from "../server/ai.ts";
import {
  actionBuy,
  actionCommerceSelect,
  actionEndTurn,
  actionLotterySkip,
  actionRailTransfer,
  actionRoll,
  actionSkipBuild,
  actionSkipUpgrade,
  actionSportsPick,
  actionStockConfirm,
  createLobbyState,
  currentPlayer,
  makePlayer,
  startGame,
  timeoutSportsBet,
  timeoutStockMarket,
} from "../server/game.ts";

function startTable(code, seats) {
  const s = createLobbyState(code, `${code}-0`);
  seats.forEach((seat, i) => {
    s.players.push(makePlayer(`${code}-${i}`, seat.name, i === 0 ? "panda" : "fox", i, i === 0, Boolean(seat.bot)));
  });
  assert.equal(startGame(s), null, `${code} should start`);
  s.turnIndex = 0;
  s.turnPhase = "preRoll";
  return s;
}

function resolvePending(state) {
  for (let i = 0; i < 24; i++) {
    if (state.sportsBet) {
      for (const p of state.players) {
        if (!p.bankrupt && state.sportsBet?.step === "picking") actionSportsPick(state, p.id, "A");
      }
      if (state.sportsBet) timeoutSportsBet(state);
      continue;
    }
    if (state.stockMarket) {
      for (const p of state.players) actionStockConfirm(state, p.id);
      if (state.stockMarket) timeoutStockMarket(state);
      continue;
    }
    const p = currentPlayer(state);
    if (!p) return;
    if (state.turnPhase === "awaitBuy") {
      actionBuy(state, p.id, true);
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
    if (state.turnPhase === "awaitCommerceSelect" && state.pending?.type === "commerceSelect") {
      actionCommerceSelect(state, p.id, state.pending.tileIds[0]);
      continue;
    }
    return;
  }
  throw new Error(`pending loop stuck phase=${state.turnPhase} pending=${state.pending?.type}`);
}

function playTurn(state) {
  const p = currentPlayer(state);
  assert.ok(p, "current player missing");
  if (p.hospitalTurns > 0 || p.hotelTurns > 0) return;
  if (lotterySalesOpen(state.round) && p.lotteryPromptedRound !== state.round) {
    assert.equal(actionLotterySkip(state, p.id), null, `${p.name} lottery skip round ${state.round}`);
  }
  if (p.isBot || !p.connected) {
    assert.equal(runAiTurn(state), true, `AI ${p.name} must act in ${state.turnPhase} round ${state.round}`);
    resolvePending(state);
    const now = currentPlayer(state);
    if (now?.id === p.id && (state.turnPhase === "postRoll" || state.turnPhase === "awaitUpgrade")) {
      assert.equal(actionEndTurn(state, p.id), null, `AI end turn ${p.name}`);
    }
    return;
  }
  assert.equal(state.turnPhase, "preRoll", `${p.name} should start round ${state.round} in preRoll, got ${state.turnPhase}`);
  assert.equal(actionRoll(state, p.id), null, `${p.name} roll round ${state.round}`);
  resolvePending(state);
  const now = currentPlayer(state);
  if (now?.id === p.id && (state.turnPhase === "postRoll" || state.turnPhase === "awaitUpgrade")) {
    assert.equal(actionEndTurn(state, p.id), null, `${p.name} end turn round ${state.round}`);
  }
}

function playUntil(state, targetRound) {
  let steps = 0;
  while (state.phase === "playing" && state.round < targetRound && steps++ < 80) playTurn(state);
  assert.equal(state.round, targetRound, `expected round ${targetRound}, got ${state.round} after ${steps} turns`);
}

function enterRound(state, round) {
  state.round = round;
  state.activeTileIds = activeTileIdsForRound(round);
  state.mapPhase = round >= 31 ? 2 : 1;
  state.turnIndex = 0;
  state.turnPhase = "postRoll";
  state.pending = null;
  for (const p of state.players) {
    p.hospitalTurns = 0;
    p.jailTurns = 0;
    p.hotelTurns = 0;
    p.cash = Math.max(p.cash, 20000);
  }
}

{
  const lottery = { fx: "lotteryDraw", title: "超级彩票开奖", text: "开出 1、3、6、10", kind: "lottery", eventName: null };
  const expand = { fx: "commerceEvent", title: "第 31 轮开启", text: "地图扩展至 42 格", eventName: "地图扩展" };
  assert.equal(requiresManualConfirm(lottery), true, "lottery draw still uses a confirm overlay");
  assert.equal(shouldAutoReleaseBlockingOverlay(lottery), true, "lottery draw overlay must auto-release");
  assert.equal(shouldAutoReleaseBlockingOverlay(expand), true, "map expansion overlay must auto-release");
  assert.equal(isMapExpansionNotice(expand), true);
  assert.equal(policyForAction(lottery).surface, "overlay");
}

function runScenario(label, seats) {
  const state = startTable(label, seats);
  enterRound(state, 29);
  // Finish a synthetic round 29 by ending both opening turns after placing the table at round 29 preRoll.
  state.turnPhase = "preRoll";
  const railId = RAIL_IDS[0];
  const first = state.players[0];
  first.position = railId;
  state.tiles[railId].ownerId = null;
  state.turnIndex = 0;
  state.turnPhase = "awaitBuy";
  state.pending = { type: "buy", tileId: railId, price: 2200 };
  first.cash = Math.max(first.cash, 20000);
  assert.equal(actionBuy(state, first.id, true), null, `${label} buy 北京南站`);
  resolvePending(state);
  if (currentPlayer(state)?.id === first.id && (state.turnPhase === "postRoll" || state.turnPhase === "awaitUpgrade" || state.turnPhase === "awaitRailTransfer")) {
    resolvePending(state);
    if (state.turnPhase === "awaitUpgrade") actionSkipUpgrade(state, first.id);
    resolvePending(state);
    if (currentPlayer(state)?.id === first.id && state.turnPhase === "postRoll") {
      assert.equal(actionEndTurn(state, first.id), null, `${label} end rail-buy turn`);
    }
  }
  playUntil(state, 30);
  assert.equal(state.round, 30, `${label} must enter round 30`);
  assert.equal(state.activeTileIds.length, 32, `${label} round 30 stays on 32 tiles`);
  assert.ok(state.lotteryHistory.some((draw) => draw.round === 30), `${label} round 30 must draw lottery`);
  assert.equal(state.turnPhase, "preRoll", `${label} round 30 must open a playable preRoll, got ${state.turnPhase}`);
  const opener = currentPlayer(state);
  assert.ok(opener && !opener.bankrupt, `${label} round 30 must have a current player`);
  if (lotterySalesOpen(state.round)) {
    assert.notEqual(opener.lotteryPromptedRound, state.round, `${label} current player must still be asked to buy lottery`);
  }
  playUntil(state, 31);
  assert.equal(state.activeTileIds.length, 42, `${label} round 31 must expand to 42 tiles`);
  assert.equal(state.mapPhase, 2, `${label} round 31 mapPhase`);
  assert.ok(
    state.actionFeed.some((a) => String(a.title).includes("第 31 轮开启") || String(a.text).includes("地图扩展至 42 格")),
    `${label} round 31 must announce expansion`,
  );
  assert.equal(state.turnPhase, "preRoll", `${label} round 31 must remain playable`);
  playUntil(state, 32);
  assert.equal(state.round, 32, `${label} must reach round 32`);
  assert.equal(state.turnPhase, "preRoll", `${label} round 32 must remain playable`);
  const roller = currentPlayer(state);
  assert.ok(roller, `${label} round 32 current player`);
  if (!roller.isBot) {
    assert.equal(actionRoll(state, roller.id), null, `${label} round 32 roll must succeed`);
  } else {
    assert.equal(runAiTurn(state), true, `${label} round 32 AI must act`);
  }
  console.log(`${label} passed: round ${state.round} phase ${state.turnPhase} tiles ${state.activeTileIds.length}`);
}

runScenario("HBAI", [
  { name: "小猪猪", bot: false },
  { name: "招财进宝", bot: true },
]);
runScenario("HH", [
  { name: "小猪猪", bot: false },
  { name: "招财进宝", bot: false },
]);
console.log("round 30/31/32 regression passed");
