import assert from "node:assert/strict";
import { SPORTS_BET_AMOUNT } from "../shared/constants.ts";
import { SPORTS_TILE_IDS, activeTileIdsForRound } from "../shared/board.ts";
import { policyForAction, requiresManualConfirm } from "../shared/notifications.ts";
import { runAiSportsBet } from "../server/ai.ts";
import {
  actionEndTurn,
  actionRoll,
  actionSportsPick,
  createLobbyState,
  makePlayer,
  startGame,
  timeoutSportsBet,
} from "../server/game.ts";

function prevActive(round, tileId, steps = 2) {
  const ids = activeTileIdsForRound(round);
  const idx = ids.indexOf(tileId);
  if (idx < 0) throw new Error(`tile ${tileId} inactive in round ${round}`);
  return ids[(idx - steps + ids.length * 8) % ids.length];
}

function startTable(code, seats) {
  const s = createLobbyState(code, `${code}-0`);
  seats.forEach((seat, i) => {
    s.players.push(makePlayer(`${code}-${i}`, seat.name, "panda", i, i === 0, Boolean(seat.bot)));
  });
  assert.equal(startGame(s), null, `${code} should start`);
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

function landOnSports(state, player) {
  const sportsId = SPORTS_TILE_IDS[0];
  const err = rollExact(state, player, prevActive(state.round, sportsId, 2), 1, 1);
  assert.equal(err, null, "landing on sports tile must succeed");
  assert.equal(player.position, sportsId, `expected sports tile ${sportsId}, got ${player.position}`);
  assert.equal(state.turnPhase, "awaitSportsBet", `sports landing must open betting, got ${state.turnPhase}`);
  assert.ok(state.sportsBet, "sports bet state must exist after landing");
  assert.equal(state.sportsBet.step, "picking");
  return sportsId;
}

function humans(state) {
  return state.players.filter((p) => !p.isBot && !p.bankrupt);
}

{
  const notice = { fx: "sportsBet", title: "⚽ 体彩竞猜开始", text: "全员强制下注", kind: "event", eventName: "体彩" };
  assert.equal(requiresManualConfirm(notice), false, "sports bet notices must not require a blocking confirm overlay");
  assert.equal(policyForAction(notice).surface, "channel", "sports bet notices must stay in the world channel so the pick modal remains usable");
}

{
  const state = startTable("SPWAIT", [
    { name: "真人甲", bot: false },
    { name: "电脑乙", bot: true },
    { name: "电脑丙", bot: true },
  ]);
  for (const p of state.players) p.cash = 5000;
  landOnSports(state, state.players[0]);
  assert.equal(state.sportsBet.picks[state.players[0].id], null, "human pick must stay empty until the player chooses");
  assert.equal(runAiSportsBet(state), true, "AI players must auto-pick");
  assert.equal(state.sportsBet.step, "picking", "AI auto-picks must not resolve while a human has not chosen");
  assert.equal(state.turnPhase, "awaitSportsBet", "turn must stay blocked until every solvent human picks");
  assert.equal(state.sportsBet.picks[state.players[0].id], null, "AI must not pick for a connected human");
  for (const bot of state.players.filter((p) => p.isBot)) {
    assert.ok(state.sportsBet.picks[bot.id] === "A" || state.sportsBet.picks[bot.id] === "B", `${bot.name} must auto-pick`);
  }
  assert.equal(actionSportsPick(state, state.players[0].id, "A"), null, "human pick must succeed");
  assert.equal(state.sportsBet.step, "result", "betting must resolve only after the last human pick");
}

{
  const state = startTable("SPHUM", [
    { name: "真人甲", bot: false },
    { name: "真人乙", bot: false },
    { name: "电脑丙", bot: true },
  ]);
  for (const p of state.players) p.cash = 8000;
  landOnSports(state, state.players[0]);
  runAiSportsBet(state);
  assert.equal(state.sportsBet.step, "picking", "AI pick must not settle a multi-human table");
  assert.equal(actionSportsPick(state, state.players[0].id, "A"), null);
  assert.equal(state.sportsBet.step, "picking", "first human pick must still wait for the other human");
  assert.equal(state.sportsBet.picks[state.players[1].id], null, "second human must still be unpicked");
  const original = Math.random;
  Math.random = () => 0.1;
  assert.equal(actionSportsPick(state, state.players[1].id, "A"), null);
  Math.random = original;
  assert.equal(state.sportsBet.step, "result", "all humans picking must open the draw");
  assert.equal(state.sportsBet.winner, "A");
  const winners = humans(state).concat(state.players.filter((p) => p.isBot)).filter((p) => state.sportsBet.picks[p.id] === "A");
  assert.ok(winners.length >= 2, "at least the two humans picked A");
  const share = Math.floor(state.sportsBet.pot / winners.length);
  for (const p of winners) {
    assert.ok((state.sportsBet.payouts[p.id] ?? 0) >= share, `${p.name} must receive a pot share`);
  }
}

{
  const state = startTable("SPCASH", [
    { name: "真人甲", bot: false },
    { name: "穷鬼乙", bot: false },
    { name: "电脑丙", bot: true },
  ]);
  state.players[0].cash = 5000;
  state.players[1].cash = 0;
  state.players[2].cash = 80;
  landOnSports(state, state.players[0]);
  assert.ok(state.sportsBet, "cash shortage must still open sports betting");
  assert.equal(state.sportsBet.stakes[state.players[1].id], 0, "zero-cash player contributes 0 without crashing");
  assert.ok((state.sportsBet.stakes[state.players[2].id] ?? 0) <= 80, "poor AI contributes available cash");
  assert.equal(state.players[1].bankrupt, false, "zero-cash player with no assets should stay in the pick if not liquidated into bankruptcy");
  runAiSportsBet(state);
  assert.equal(state.sportsBet.step, "picking", "poor table must still wait for humans");
  assert.equal(actionSportsPick(state, state.players[0].id, "B"), null);
  assert.equal(state.sportsBet.step, "picking", "zero-cash human must still be allowed to pick");
  assert.equal(actionSportsPick(state, state.players[1].id, "A"), null);
  assert.equal(state.sportsBet.step, "result", "zero-cash pick must complete settlement");
}

{
  const state = startTable("SPEND", [
    { name: "真人甲", bot: false },
    { name: "电脑乙", bot: true },
  ]);
  for (const p of state.players) p.cash = 6000;
  landOnSports(state, state.players[0]);
  runAiSportsBet(state);
  assert.equal(actionSportsPick(state, state.players[0].id, "A"), null);
  assert.equal(state.sportsBet.step, "result");
  assert.equal(typeof actionEndTurn(state, state.players[0].id), "string", "cannot end turn while result is showing");
  assert.equal(timeoutSportsBet(state), true, "result display timeout must close sports betting");
  assert.equal(state.sportsBet, null, "sports bet must clear after result");
  assert.equal(state.turnIndex, 1, "next player must receive the turn");
  assert.equal(state.turnPhase, "preRoll", `turn must auto-advance after sports, got ${state.turnPhase}`);
  assert.equal(actionEndTurn(state, state.players[0].id), null, "stale endTurn after sports auto-advance must stay idempotent");
  assert.equal(state.turnIndex, 1, "stale endTurn must not skip another player");
}

{
  const state = startTable("SPREF", [
    { name: "真人甲", bot: false },
    { name: "真人乙", bot: false },
  ]);
  for (const p of state.players) p.cash = 4000;
  landOnSports(state, state.players[0]);
  const cashAfterStake = state.players.map((p) => p.cash);
  const original = Math.random;
  Math.random = () => 0.9;
  assert.equal(actionSportsPick(state, state.players[0].id, "A"), null);
  assert.equal(state.sportsBet.step, "picking", "must wait for the second human");
  assert.equal(actionSportsPick(state, state.players[1].id, "A"), null);
  Math.random = original;
  assert.equal(state.sportsBet.refund, true, "nobody picking the winner must refund");
  assert.equal(state.players[0].cash, cashAfterStake[0] + SPORTS_BET_AMOUNT, "refund restores the first human stake");
  assert.equal(state.players[1].cash, cashAfterStake[1] + SPORTS_BET_AMOUNT, "refund restores the second human stake");
  assert.equal(SPORTS_BET_AMOUNT, 500);
}

console.log("sports betting regression checks passed");
