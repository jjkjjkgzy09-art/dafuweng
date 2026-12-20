import { runAiStockMarket, runAiTurn } from "../server/ai.ts";
import { openGlobalStockMarket } from "../server/game.ts";
import { RoomManager } from "../server/rooms.ts";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function fillAndStart(rooms, hostName = "暴富小能手", guestName = "收租大户") {
  const created = rooms.createRoom(hostName, "panda");
  const guest = rooms.joinRoom(created.room.code, guestName, "fox");
  assert(!guest.error && guest.session, `guest should join lobby, got ${guest.error}`);
  for (let i = 0; i < 4; i++) {
    assert(rooms.addBot(created.room, created.session.playerId) === null, "add bot should succeed");
  }
  assert(rooms.start(created.room, created.session.playerId) === null, "start should succeed");
  rooms.bindSocket(created.room, created.session.playerId, "sock-host");
  rooms.bindSocket(created.room, guest.session.playerId, "sock-guest");
  return { created, guest, room: created.room };
}

function snapshotSeat(player) {
  return {
    id: player.id,
    name: player.name,
    cash: player.cash,
    position: player.position,
    cards: [...player.cards],
    seat: player.seat,
    properties: null,
  };
}

{
  const rooms = new RoomManager();
  const { created, guest, room } = fillAndStart(rooms);
  const player = room.state.players.find((p) => p.id === guest.session.playerId);
  assert(player, "guest seat must exist");
  player.cash = 4321;
  player.position = 7;
  player.cards = ["roadblock", "stay"];
  room.state.tiles[3].ownerId = player.id;
  room.state.tiles[3].level = 2;
  room.state.tiles[3].propertyType = "residential";

  const unbound = rooms.unbindSocket("sock-guest");
  assert(unbound?.playerId === guest.session.playerId, "disconnect must unbind the guest socket");
  assert(player.connected === false, "disconnect must mark the human offline");
  assert(player.isBot === false, "disconnect must keep original human identity");

  const restored = rooms.reconnect(guest.session.token);
  assert(!restored.error && restored.session, `token reconnect during playing must succeed, got ${restored.error}`);
  assert(player.connected === true, "reconnect must mark the human online");
  assert(player.isBot === false, "reconnect must restore human control");
  assert(player.cash === 4321 && player.position === 7, "reconnect must keep cash and position");
  assert(player.cards.join(",") === "roadblock,stay", "reconnect must keep cards");
  assert(room.state.tiles[3].ownerId === player.id && room.state.tiles[3].level === 2, "reconnect must keep properties");
  rooms.bindSocket(room, guest.session.playerId, "sock-guest-2");
}

{
  const rooms = new RoomManager();
  const { guest, room } = fillAndStart(rooms, "HostPlayer", "LeaveMe");
  const player = room.state.players.find((p) => p.id === guest.session.playerId);
  assert(player, "leaving player seat must exist");
  player.cash = 8888;
  player.position = 11;
  player.cards = ["bomb"];
  room.state.tiles[5].ownerId = player.id;
  room.state.tiles[5].level = 1;
  room.state.tiles[5].propertyType = "resort";
  const before = snapshotSeat(player);

  rooms.leave(room, guest.session.playerId);
  assert(player.connected === false, "leave during playing must mark the human offline");
  assert(player.isBot === false, "leave during playing must not convert the seat into a lobby bot");
  assert(!rooms.tokenIndex.has(guest.session.token), "leave must drop the old session token");

  room.state.turnIndex = player.seat;
  room.state.turnPhase = "preRoll";
  room.state.pending = null;
  assert(runAiTurn(room.state) === true, "AI must take over an offline human turn");
  const afterAi = snapshotSeat(player);
  afterAi.cards = [...player.cards];

  const hijackOnline = rooms.joinRoom(room.code, "HostPlayer", "cat");
  assert(hijackOnline.error === "该昵称正在对局中，无法重复加入", `online seat must not be hijacked, got ${hijackOnline.error}`);

  const unknown = rooms.joinRoom(room.code, "路人甲", "cat");
  assert(
    unknown.error && unknown.error.includes("请用原昵称") && unknown.error.includes("LeaveMe"),
    `unknown nickname must get a helpful reclaim hint, got ${unknown.error}`,
  );

  const bot = room.state.players.find((p) => p.isBot);
  assert(bot, "started room must still have lobby bots");
  const stealBot = rooms.joinRoom(room.code, bot.name, "cat");
  assert(stealBot.error && stealBot.error.includes("LeaveMe"), `lobby bot nickname must not reclaim a human seat, got ${stealBot.error}`);

  const rejoined = rooms.joinRoom(room.code.toLowerCase(), "  leaveme  ", "cat");
  assert(!rejoined.error && rejoined.session, `original nickname must reclaim the seat, got ${rejoined.error}`);
  assert(rejoined.session.playerId === before.id, "rejoin must restore the original player id");
  assert(player.connected === true && player.isBot === false, "rejoin must restore human control");
  assert(player.cash === afterAi.cash, `rejoin must keep cash, got ${player.cash}`);
  assert(player.position === afterAi.position, `rejoin must keep position, got ${player.position}`);
  assert(player.cards.join(",") === afterAi.cards.join(","), "rejoin must keep cards");
  assert(player.seat === before.seat && player.name === "LeaveMe", "rejoin must keep seat and original nickname");
  assert(room.state.tiles[5].ownerId === player.id && room.state.tiles[5].level === 1, "rejoin must keep properties");
  assert(
    room.state.chat.some((m) => m.kind === "system" && m.text === "LeaveMe 重新回到了对局"),
    "rejoin must announce the returning player",
  );

  room.state.turnIndex = player.seat;
  room.state.turnPhase = "preRoll";
  room.state.pending = null;
  assert(runAiTurn(room.state) === false, "AI must stop playing after the human reclaims the seat");
}

{
  const rooms = new RoomManager();
  const { guest, room } = fillAndStart(rooms, "房主甲", "股市民");
  const player = room.state.players.find((p) => p.id === guest.session.playerId);
  assert(player, "stock player must exist");
  rooms.leave(room, guest.session.playerId);
  room.state.round = 51;
  player.cash = 20000;
  openGlobalStockMarket(room.state, room.state.players[0]);
  assert(room.state.stockMarket, "stock market must open");
  assert(!room.state.stockMarket.confirmations[player.id], "offline human starts unconfirmed");
  assert(runAiStockMarket(room.state) === true, "AI must confirm stock market for an offline human");
  assert(room.state.stockMarket?.confirmations[player.id] === true, "offline human must be auto-confirmed");
}

{
  const rooms = new RoomManager();
  const created = rooms.createRoom("独行侠", "panda");
  for (let i = 0; i < 5; i++) {
    assert(rooms.addBot(created.room, created.session.playerId) === null, "solo host can fill bots");
  }
  assert(rooms.start(created.room, created.session.playerId) === null, "solo start should succeed");
  const blocked = rooms.joinRoom(created.room.code, "新来的", "fox");
  assert(blocked.error === "对局已经开始，无法加入", `started game with no reclaimable humans must stay closed, got ${blocked.error}`);
}

console.log("VERIFY REJOIN OK");
