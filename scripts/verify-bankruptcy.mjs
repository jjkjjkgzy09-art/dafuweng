import assert from "node:assert/strict";
import { AI_DELAY_MS, LOAN_MAX, MAX_ROUNDS, PARKING_TILE } from "../shared/constants.ts";
import { TILES } from "../shared/board.ts";
import { autoHumanTimeout, runAiTurn } from "../server/ai.ts";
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
  advanceIfCurrentBankrupt,
  createLobbyState,
  currentPlayer,
  debugLandOnTile,
  makePlayer,
  startGame,
  timeoutSportsBet,
  timeoutStockMarket,
} from "../server/game.ts";
import { RoomManager } from "../server/rooms.ts";

process.env.DAFUWENG_TEST = "1";

const CITY_TILE = TILES.find((t) => t.kind === "city" && t.unlockRound === 1)?.id;
assert.ok(CITY_TILE !== undefined, "need a phase-1 city tile");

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
  }
  return s;
}

function ownCity(state, owner, tileId = CITY_TILE) {
  const rt = state.tiles[tileId];
  rt.ownerId = owner.id;
  rt.level = 4;
  rt.propertyType = "signature";
  rt.mortgaged = false;
}

function stripWealth(player) {
  player.cash = 0;
  player.loan = 0;
  player.cards = [];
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
  assert.equal(p.bankrupt, false, `${p.name} is bankrupt but still current`);
  assert.equal(p.hospitalTurns, 0, `${p.name} should already have been skipped out of hospital`);
  assert.equal(p.hotelTurns, 0, `${p.name} should already have been skipped out of hotel`);
  p.cash = Math.max(p.cash, 80000);
  if (p.lotteryPromptedRound !== state.round) actionLotterySkip(state, p.id);
  if (state.turnPhase === "preRoll") {
    assert.equal(actionRoll(state, p.id), null, `${p.name} roll round ${state.round}`);
  }
  resolvePending(state);
  const now = currentPlayer(state);
  if (now?.id === p.id && (state.turnPhase === "postRoll" || state.turnPhase === "awaitUpgrade")) {
    assert.equal(actionEndTurn(state, p.id), null, `${p.name} end turn round ${state.round}`);
  }
}

function playUntilEnded(state, label) {
  let steps = 0;
  while (state.phase === "playing" && steps++ < MAX_ROUNDS * state.players.length * 4) {
    playTurn(state);
  }
  assert.equal(state.phase, "ended", `${label} should finish, phase=${state.phase} round=${state.round} steps=${steps}`);
  assert.ok(state.winnerId, `${label} should have a winner`);
}

function bankruptByRent(state, victim, owner, tileId = CITY_TILE) {
  ownCity(state, owner, tileId);
  stripWealth(victim);
  state.turnIndex = victim.seat;
  state.turnPhase = "preRoll";
  state.pending = null;
  victim.hospitalTurns = 2;
  const err = debugLandOnTile(state, victim.id, tileId);
  assert.equal(err, null, `${victim.name} rent landing should resolve, got ${err}`);
  assert.equal(victim.bankrupt, true, `${victim.name} should go bankrupt from rent`);
}

{
  const state = startTable("BK1", [
    { name: "甲" },
    { name: "乙" },
    { name: "丙" },
  ]);
  const [a, b, c] = state.players;
  const roundBefore = state.round;
  bankruptByRent(state, a, b);
  assert.equal(state.phase, "playing", "3p rent bankruptcy must not end the match");
  assert.equal(currentPlayer(state)?.id, b.id, `turn must pass to next survivor, current=${currentPlayer(state)?.name}`);
  assert.equal(state.turnPhase, "preRoll", `next survivor must be able to act, phase=${state.turnPhase}`);
  assert.equal(state.round, roundBefore, "mid-round bankruptcy must not change the round");
  assert.equal(actionRoll(state, a.id), "还没轮到你", "bankrupt former current player cannot roll");
  assert.equal(actionRoll(state, b.id), null, "next survivor must be able to roll");
  resolvePending(state);
  if (currentPlayer(state)?.id === b.id && state.turnPhase === "postRoll") {
    assert.equal(actionEndTurn(state, b.id), null, "next survivor must be able to end turn");
  }
  assert.equal(
    state.log.some((entry) => entry.text.includes(`${a.name} 在医院躺平`)),
    false,
    "bankrupt player must not be processed by beginTurn hospital skip",
  );
  playUntilEnded(state, "3p rent bankruptcy");
  console.log("CASE 1 engine: 3p rent bankruptcy advances and plays through OK");
}

{
  const state = startTable("BK1P", [
    { name: "丁" },
    { name: "戊" },
    { name: "己" },
  ]);
  const [a, b] = state.players;
  stripWealth(a);
  a.hospitalTurns = 2;
  state.turnIndex = 0;
  state.turnPhase = "preRoll";
  assert.equal(debugLandOnTile(state, a.id, PARKING_TILE), null, "parking landing should resolve");
  assert.equal(a.bankrupt, true, "parking fee should bankrupt a broke current player");
  assert.equal(state.phase, "playing", "parking bankruptcy with 2 survivors must continue");
  assert.equal(currentPlayer(state)?.id, b.id, "parking bankruptcy must hand off the turn");
  assert.equal(state.turnPhase, "preRoll", "next player after parking bankruptcy must be in preRoll");
  console.log("CASE 1 engine: parking-fee bankruptcy advances OK");
}

{
  const state = startTable("BK2", [
    { name: "庚" },
    { name: "辛" },
    { name: "壬" },
  ]);
  const [a, b, c] = state.players;
  state.round = 4;
  state.turnIndex = c.seat;
  state.turnPhase = "postRoll";
  state.pending = null;
  stripWealth(a);
  a.loan = LOAN_MAX * 2;
  a.hospitalTurns = 2;
  b.cash = 50000;
  c.cash = 50000;
  const logsBefore = state.log.length;
  assert.equal(actionEndTurn(state, c.id), null, "last seat should be able to end the round");
  assert.equal(a.bankrupt, true, "round-rollover loan settlement must bankrupt the broke upcoming player");
  assert.equal(state.phase, "playing", "loan bankruptcy with 2 survivors must continue");
  assert.equal(state.round, 5, `round should advance once, got ${state.round}`);
  assert.equal(currentPlayer(state)?.id, b.id, `loan bankruptcy must skip to next survivor, current=${currentPlayer(state)?.name}`);
  assert.equal(state.turnPhase, "preRoll", `survivor after loan skip must be in preRoll, got ${state.turnPhase}`);
  const newLogs = state.log.slice(logsBefore).map((entry) => entry.text);
  assert.equal(
    newLogs.some((text) => text.includes(`${a.name} 在医院躺平`)),
    false,
    "loan-bankrupt upcoming player must not emit hospital beginTurn logs",
  );
  assert.equal(actionRoll(state, b.id), null, "survivor after loan bankruptcy must be able to roll");
  console.log("CASE 2 engine: round-rollover loan bankruptcy advances OK");
}

{
  const state = startTable("BK2E", [
    { name: "癸" },
    { name: "子" },
    { name: "丑" },
  ]);
  const [a, b, c] = state.players;
  state.round = 7;
  state.turnIndex = c.seat;
  state.turnPhase = "postRoll";
  stripWealth(a);
  stripWealth(b);
  a.loan = LOAN_MAX * 2;
  b.loan = LOAN_MAX * 2;
  a.hospitalTurns = 2;
  b.hospitalTurns = 2;
  c.cash = 50000;
  const logsBefore = state.log.length;
  assert.equal(actionEndTurn(state, c.id), null, "wrap into double loan bankruptcy");
  assert.equal(a.bankrupt, true, "first loan settlement should bankrupt player A");
  assert.equal(b.bankrupt, true, "second loan settlement should bankrupt player B");
  assert.equal(state.phase, "ended", "loan settlement leaving one survivor must end the match");
  assert.equal(state.winnerId, c.id, `last survivor must win, winner=${state.winnerId}`);
  assert.equal(state.round, 8, `ended loan wrap should keep the round that started settlement, got ${state.round}`);
  const newLogs = state.log.slice(logsBefore).map((entry) => entry.text);
  assert.equal(
    newLogs.some((text) => text.includes("—— 第 8 轮 ——")),
    false,
    "ended match must not append a new-round log after loan settlement",
  );
  assert.equal(
    newLogs.some((text) => text.includes("在医院躺平")),
    false,
    "ended match must not run beginTurn hospital logs for bankrupt players",
  );
  const roundAfter = state.round;
  advanceIfCurrentBankrupt(state);
  assert.equal(state.round, roundAfter, "ended match must not increment the round again");
  console.log("CASE 2/3 engine: loan settlement last-survivor end keeps round/logs OK");
}

{
  const state = startTable("BK3", [
    { name: "寅" },
    { name: "卯" },
    { name: "辰" },
  ]);
  const [a, b, c] = state.players;
  const roundBefore = state.round;
  bankruptByRent(state, a, c, CITY_TILE);
  assert.equal(state.phase, "playing", "first of consecutive bankruptcies must continue");
  assert.equal(currentPlayer(state)?.id, b.id, "after first bankruptcy turn goes to second player");
  bankruptByRent(state, b, c, CITY_TILE);
  assert.equal(state.phase, "ended", "second bankruptcy leaving one survivor must end the match");
  assert.equal(state.winnerId, c.id, `remaining player must win, winner=${state.winnerId}`);
  assert.equal(a.bankrupt && b.bankrupt && !c.bankrupt, true, "ranking: two bankrupt, one survivor");
  assert.equal(state.round, roundBefore, "consecutive mid-round bankruptcies must not bump the round");
  assert.equal(
    state.log.some((entry) => entry.text.includes("在医院躺平")),
    false,
    "consecutive bankruptcies must not emit hospital logs for eliminated players",
  );
  assert.equal(
    state.log.some((entry) => entry.text.includes(`${c.name} 成为最终大富翁`)),
    true,
    "last survivor settlement log must appear",
  );
  console.log("CASE 3 engine: consecutive bankruptcies end with correct winner OK");
}

{
  const state = startTable("BKAI", [
    { name: "人类" },
    { name: "电脑甲", bot: true },
    { name: "电脑乙", bot: true },
  ]);
  const [human, bot] = state.players;
  human.hospitalTurns = 2;
  human.bankrupt = true;
  human.cash = 0;
  state.turnIndex = 0;
  state.turnPhase = "preRoll";
  assert.equal(runAiTurn(state), true, "AI fallback must recover a bankrupt current seat");
  assert.equal(currentPlayer(state)?.id, bot.id, "AI recovery must hand off to the next survivor");
  assert.equal(state.turnPhase, "preRoll", "AI recovery must leave a playable preRoll");
  assert.equal(
    state.log.some((entry) => entry.text.includes(`${human.name} 在医院躺平`)),
    false,
    "AI recovery must not run beginTurn hospital processing for the bankrupt seat",
  );

  const timeoutState = startTable("BKTO", [
    { name: "超时人" },
    { name: "下家" },
    { name: "再下家" },
  ]);
  const stuck = timeoutState.players[0];
  stuck.bankrupt = true;
  stuck.hospitalTurns = 2;
  timeoutState.turnIndex = 0;
  timeoutState.turnPhase = "preRoll";
  assert.equal(autoHumanTimeout(timeoutState), true, "human timeout must recover a bankrupt current seat");
  assert.equal(currentPlayer(timeoutState)?.id, timeoutState.players[1].id, "timeout recovery must advance the turn");
  console.log("CASE 1 AI/timeout: bankrupt current seat recovers OK");
}

{
  const rooms = new RoomManager();
  const created = rooms.createRoom("房主破产", "panda");
  const guest = rooms.joinRoom(created.room.code, "收租客", "fox");
  assert.ok(guest.session, `guest join failed: ${guest.error}`);
  assert.equal(rooms.addBot(created.room, created.session.playerId), null, "need a third seat");
  assert.equal(rooms.start(created.room, created.session.playerId), null, "3p room should start");
  const room = created.room;
  const host = room.state.players.find((p) => p.id === created.session.playerId);
  const landlord = room.state.players.find((p) => p.id === guest.session.playerId);
  assert.ok(host && landlord, "room seats must exist");
  host.hospitalTurns = 2;
  bankruptByRent(room.state, host, landlord);
  assert.equal(room.state.phase, "playing", "room rent bankruptcy must continue");
  assert.equal(currentPlayer(room.state)?.id, landlord.id, "room engine must advance off the bankrupt host");

  host.bankrupt = true;
  room.state.turnIndex = host.seat;
  room.state.turnPhase = "preRoll";
  rooms.schedule(room);
  assert.equal(currentPlayer(room.state)?.id, landlord.id, "scheduler must immediately skip a bankrupt current player");
  assert.equal(room.state.turnPhase, "preRoll", "scheduler recovery must restore preRoll");

  const actor = currentPlayer(room.state);
  if (actor && (actor.isBot || !actor.connected)) {
    await new Promise((resolve) => setTimeout(resolve, AI_DELAY_MS + 80));
  }
  room.state.phase = "ended";
  rooms.schedule(room);
  console.log("CASE 1 room/scheduler: bankrupt current seat is skipped immediately OK");
}

console.log("VERIFY BANKRUPTCY OK");
