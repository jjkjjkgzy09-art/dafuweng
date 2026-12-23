import assert from "node:assert/strict";
import { BUILDING_COSTS, LOAN_MAX, MORTGAGE_RATIO } from "../shared/constants.ts";
import { TILES } from "../shared/board.ts";
import { computeCityToll } from "../shared/tolls.ts";
import {
  actionEndTurn,
  actionLoan,
  actionMortgage,
  actionSportsPick,
  actionStockConfirm,
  createLobbyState,
  currentPlayer,
  debugLandOnTile,
  makePlayer,
  openGlobalStockMarket,
  openSportsBet,
  startGame,
  timeoutSportsBet,
} from "../server/game.ts";
import { RoomManager } from "../server/rooms.ts";

process.env.DAFUWENG_TEST = "1";

const TIANJIN = TILES.find((t) => t.name === "天津")?.id;
const BAODING = TILES.find((t) => t.name === "保定")?.id;
assert.ok(TIANJIN !== undefined && BAODING !== undefined, "need 天津 and 保定 tiles");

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

function ownCity(state, owner, tileId, level = 0, propertyType = "residential") {
  const rt = state.tiles[tileId];
  rt.ownerId = owner.id;
  rt.level = level;
  rt.propertyType = level > 0 ? propertyType : null;
  rt.mortgaged = false;
}

function moneyText(n) {
  return `${Math.round(n).toLocaleString("zh-CN")} 元`;
}

function liquidationProceeds(tileId, level) {
  const price = TILES[tileId].price;
  let recovered = 0;
  for (let lv = level; lv > 0; lv--) recovered += Math.round(BUILDING_COSTS[lv] * 0.5);
  recovered += Math.round(price * MORTGAGE_RATIO);
  recovered += Math.round(price * 0.2);
  return recovered;
}

{
  const state = startTable("D02A", [
    { name: "租客" },
    { name: "房东" },
    { name: "路人" },
  ]);
  const [tenant, landlord] = state.players;
  ownCity(state, landlord, TIANJIN, 4, "residential");
  ownCity(state, tenant, BAODING, 4, "residential");
  tenant.cash = 0;
  tenant.loan = 0;
  tenant.cards = [];
  landlord.cash = 20000;
  const owed = computeCityToll(state, TIANJIN, tenant, true).toll;
  const recovered = liquidationProceeds(BAODING, 4);
  assert.ok(owed > recovered, `rent ${owed} must exceed liquidation ${recovered}`);
  const landlordBefore = landlord.cash;
  state.turnIndex = tenant.seat;
  state.turnPhase = "preRoll";
  state.pending = null;
  const logsBefore = state.log.length;
  assert.equal(debugLandOnTile(state, tenant.id, TIANJIN), null, "rent landing should resolve");
  assert.equal(tenant.bankrupt, true, "tenant should go bankrupt after liquidation still cannot cover rent");
  assert.equal(tenant.cash, 0, "bankrupt tenant cash must be 0");
  assert.equal(landlord.cash, landlordBefore + recovered, `landlord must receive liquidated cash ${recovered}, got ${landlord.cash - landlordBefore}`);
  assert.equal(state.tiles[BAODING].ownerId, null, "bankrupt tenant property must be released");
  const newLogs = state.log.slice(logsBefore).map((entry) => entry.text);
  const payoutLog = newLogs.find((text) => text.includes("实付") && text.includes("豁免未付"));
  assert.ok(payoutLog, `bankruptcy log must state actual paid and forgiven amounts, got ${JSON.stringify(newLogs)}`);
  assert.ok(payoutLog.includes(moneyText(recovered)), `log must include actual paid ${moneyText(recovered)}, got ${payoutLog}`);
  assert.ok(payoutLog.includes(moneyText(owed - recovered)), `log must include forgiven ${moneyText(owed - recovered)}, got ${payoutLog}`);
  assert.ok(payoutLog.includes(landlord.name), "payout log must name the creditor");
  assert.ok(
    (state.cashFlows ?? []).some(
      (flow) => flow.playerId === landlord.id && flow.delta === recovered && flow.counterpartyId === tenant.id,
    ),
    "landlord cash flow must record the partial rent payout",
  );
  assert.equal(state.phase, "playing", "rent bankruptcy with survivors must continue");
  assert.equal(currentPlayer(state)?.id, landlord.id, "D-01 turn advancement must still hand off after creditor payout");
  console.log("D-02 (a): rent bankruptcy pays landlord liquidated cash and logs paid/forgiven OK");
}

{
  const state = startTable("D02B", [
    { name: "负债人" },
    { name: "旁观甲" },
    { name: "旁观乙" },
  ]);
  const [debtor, otherA, otherB] = state.players;
  ownCity(state, debtor, BAODING, 4, "residential");
  debtor.cash = 0;
  debtor.loan = LOAN_MAX * 2;
  otherA.cash = 18000;
  otherB.cash = 18000;
  const recovered = liquidationProceeds(BAODING, 4);
  const otherABefore = otherA.cash;
  const otherBBefore = otherB.cash;
  state.round = 4;
  state.turnIndex = otherB.seat;
  state.turnPhase = "postRoll";
  state.pending = null;
  const logsBefore = state.log.length;
  assert.equal(actionEndTurn(state, otherB.id), null, "last seat should end the round");
  assert.equal(debtor.bankrupt, true, "loan settlement must still bankrupt a broke debtor");
  assert.equal(debtor.cash, 0, "loan-settlement bankruptcy must still wipe leftover cash");
  assert.equal(otherA.cash, otherABefore, "loan settlement has no creditor, so other players must not receive liquidation cash");
  assert.equal(otherB.cash, otherBBefore, "loan settlement must not transfer liquidation cash to the last actor");
  const newLogs = state.log.slice(logsBefore).map((entry) => entry.text);
  assert.ok(
    newLogs.some((text) => text.includes(`${debtor.name} 破产出局`)),
    "loan settlement bankruptcy log must remain",
  );
  assert.equal(
    newLogs.some((text) => text.includes("实付") && text.includes("豁免未付")),
    false,
    "no-creditor bankruptcy must not emit creditor payout logs",
  );
  assert.ok(recovered > 0, "loan case must actually liquidate property so leftover cash would otherwise be destroyed");
  console.log("D-02 (b): loan-settlement bankruptcy keeps no-creditor cash wipe OK");
}

function giveBankAssets(state, player, tileId = BAODING) {
  ownCity(state, player, tileId, 0);
  player.cash = Math.max(player.cash, 5000);
  player.loan = 0;
}

{
  const state = startTable("D05A", [
    { name: "股民甲" },
    { name: "股民乙" },
    { name: "股民丙" },
  ]);
  const trader = state.players[0];
  giveBankAssets(state, trader);
  state.round = 31;
  openGlobalStockMarket(state, trader);
  assert.ok(state.stockMarket, "stock market must be open");
  const loanErr = actionLoan(state, trader.id, 2000, false);
  assert.equal(typeof loanErr, "string", "loan during stock market must be rejected");
  assert.ok(String(loanErr).includes("全球股市") && String(loanErr).includes("贷款"), `stock loan rejection must be explicit, got ${loanErr}`);
  const mortErr = actionMortgage(state, trader.id, BAODING, true);
  assert.equal(typeof mortErr, "string", "mortgage during stock market must be rejected");
  assert.ok(String(mortErr).includes("全球股市") && String(mortErr).includes("抵押"), `stock mortgage rejection must be explicit, got ${mortErr}`);
  assert.equal(trader.loan, 0, "rejected stock-market loan must not change debt");
  assert.equal(state.tiles[BAODING].mortgaged, false, "rejected stock-market mortgage must not change property");
  assert.equal(actionStockConfirm(state, trader.id), null, "trader can confirm stock trades");
  const loanAfterConfirm = actionLoan(state, trader.id, 2000, false);
  assert.equal(typeof loanAfterConfirm, "string", "loan after confirming but while market is still open must stay rejected");
  for (const p of state.players) {
    if (!p.bankrupt && !state.stockMarket?.confirmations[p.id]) {
      assert.equal(actionStockConfirm(state, p.id), null, `${p.name} confirm stock`);
    }
  }
  assert.equal(state.stockMarket, null, "stock market must close after all confirms");
  console.log("D-05 (a): stock market rejects loan and mortgage with explicit messages OK");
}

{
  const state = startTable("D05B", [
    { name: "彩民甲" },
    { name: "彩民乙" },
    { name: "彩民丙" },
  ]);
  const bettor = state.players[0];
  giveBankAssets(state, bettor);
  for (const p of state.players) p.cash = Math.max(p.cash, 5000);
  openSportsBet(state, bettor);
  assert.ok(state.sportsBet, "sports betting must be open");
  const mortErr = actionMortgage(state, bettor.id, BAODING, true);
  assert.equal(typeof mortErr, "string", "mortgage during sports betting must be rejected");
  assert.ok(String(mortErr).includes("体彩") && String(mortErr).includes("抵押"), `sports mortgage rejection must be explicit, got ${mortErr}`);
  const loanErr = actionLoan(state, bettor.id, 2000, false);
  assert.equal(typeof loanErr, "string", "loan during sports betting must be rejected");
  assert.ok(String(loanErr).includes("体彩") && String(loanErr).includes("贷款"), `sports loan rejection must be explicit, got ${loanErr}`);
  assert.equal(bettor.loan, 0, "rejected sports loan must not change debt");
  assert.equal(state.tiles[BAODING].mortgaged, false, "rejected sports mortgage must not change property");
  console.log("D-05 (b): sports betting rejects mortgage and loan with explicit messages OK");
}

{
  const stockState = startTable("D05C1", [
    { name: "收盘甲" },
    { name: "收盘乙" },
    { name: "收盘丙" },
  ]);
  const stockPlayer = stockState.players[0];
  giveBankAssets(stockState, stockPlayer);
  stockState.round = 31;
  openGlobalStockMarket(stockState, stockPlayer);
  for (const p of stockState.players) {
    if (!p.bankrupt) assert.equal(actionStockConfirm(stockState, p.id), null, `${p.name} confirm`);
  }
  assert.equal(stockState.stockMarket, null, "stock market finished");
  assert.equal(actionLoan(stockState, stockPlayer.id, 2000, false), null, "loan must work after stock market finishes");
  assert.equal(actionMortgage(stockState, stockPlayer.id, BAODING, true), null, "mortgage must work after stock market finishes");

  const sportsState = startTable("D05C2", [
    { name: "开奖甲" },
    { name: "开奖乙" },
    { name: "开奖丙" },
  ]);
  const sportsPlayer = sportsState.players[0];
  giveBankAssets(sportsState, sportsPlayer);
  for (const p of sportsState.players) p.cash = Math.max(p.cash, 5000);
  openSportsBet(sportsState, sportsPlayer);
  for (const p of sportsState.players) {
    if (!p.bankrupt) assert.equal(actionSportsPick(sportsState, p.id, "A"), null, `${p.name} pick`);
  }
  if (sportsState.sportsBet) timeoutSportsBet(sportsState);
  assert.equal(sportsState.sportsBet, null, "sports betting finished");
  assert.equal(actionLoan(sportsState, sportsPlayer.id, 2000, false), null, "loan must work after sports betting finishes");
  assert.equal(actionMortgage(sportsState, sportsPlayer.id, BAODING, true), null, "mortgage must work after sports betting finishes");
  console.log("D-05 (c): loans and mortgages work again after minigames finish OK");
}

{
  const rooms = new RoomManager();
  const created = rooms.createRoom("银行房主", "panda");
  const guest = rooms.joinRoom(created.room.code, "银行客人", "fox");
  assert.ok(guest.session, `guest join failed: ${guest.error}`);
  assert.equal(rooms.addBot(created.room, created.session.playerId), null, "need a third seat");
  assert.equal(rooms.start(created.room, created.session.playerId), null, "room should start");
  const room = created.room;
  const host = room.state.players.find((p) => p.id === created.session.playerId);
  assert.ok(host, "host seat must exist");
  giveBankAssets(room.state, host);
  room.state.round = 31;
  openGlobalStockMarket(room.state, host);
  const loanErr = rooms.handle(room, host.id, "loan", { amount: 2000, repay: false });
  assert.equal(typeof loanErr, "string", "room loan during stock market must be rejected");
  assert.ok(String(loanErr).includes("全球股市") && String(loanErr).includes("贷款"), `room stock loan rejection must surface, got ${loanErr}`);
  const mortErr = rooms.handle(room, host.id, "mortgage", { tileId: BAODING, on: true });
  assert.equal(typeof mortErr, "string", "room mortgage during stock market must be rejected");
  assert.ok(String(mortErr).includes("全球股市") && String(mortErr).includes("抵押"), `room stock mortgage rejection must surface, got ${mortErr}`);
  for (const p of room.state.players) {
    if (!p.bankrupt) rooms.handle(room, p.id, "stockConfirm", {});
  }
  openSportsBet(room.state, host);
  const sportsLoan = rooms.handle(room, host.id, "loan", { amount: 2000, repay: false });
  assert.ok(String(sportsLoan).includes("体彩") && String(sportsLoan).includes("贷款"), `room sports loan rejection must surface, got ${sportsLoan}`);
  const sportsMort = rooms.handle(room, host.id, "mortgage", { tileId: BAODING, on: true });
  assert.ok(String(sportsMort).includes("体彩") && String(sportsMort).includes("抵押"), `room sports mortgage rejection must surface, got ${sportsMort}`);
  room.state.phase = "ended";
  rooms.schedule(room);
  console.log("D-05 rooms: rejection reasons surface through RoomManager.handle OK");
}

console.log("VERIFY D-02 D-05 OK");
