import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const ART = "/opt/cursor/artifacts";
fs.mkdirSync(ART, { recursive: true });

const errors = [];

function attach(page, tag) {
  page.on("pageerror", (err) => errors.push(`${tag} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`${tag} console: ${msg.text()}`);
  });
}

async function shot(page, name) {
  const dest = path.join(ART, name);
  await page.screenshot({ path: dest, fullPage: false, timeout: 60000, animations: "disabled" });
  console.log("saved", dest);
}

async function waitText(page, text, timeout = 20000) {
  await page.getByText(text, { exact: false }).first().waitFor({ timeout });
}

async function dismissNotices(page) {
  for (let i = 0; i < 10; i++) {
    const confirm = page.getByTestId("fx-confirm");
    if (await confirm.count()) {
      await confirm.click({ force: true });
      await page.waitForTimeout(220);
      continue;
    }
    const overlay = page.getByTestId("special-fx-overlay");
    if (await overlay.count()) {
      const mode = await overlay.getAttribute("data-notice-dismiss");
      if (mode === "manual") {
        await page.waitForTimeout(180);
        continue;
      }
      await overlay.click({ position: { x: 40, y: 40 }, force: true });
      await page.waitForTimeout(220);
      continue;
    }
    return;
  }
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
  ],
});

try {
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  attach(a, "A");
  attach(b, "B");

  const ctxLobbyM = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const lobbyM = await ctxLobbyM.newPage();
  attach(lobbyM, "LOBBY-M");
  await lobbyM.goto(BASE, { waitUntil: "networkidle" });
  await lobbyM.getByTestId("lobby-home").waitFor();
  await lobbyM.getByTestId("random-nickname").waitFor();
  const nickBox = await lobbyM.getByTestId("nickname-input").boundingBox();
  const randBox = await lobbyM.getByTestId("random-nickname").boundingBox();
  if (!nickBox || !randBox) throw new Error("mobile lobby missing nickname input or random button");
  if (randBox.x < nickBox.x + nickBox.width - 2) {
    throw new Error(`random nickname button must sit beside the input, input=${JSON.stringify(nickBox)} button=${JSON.stringify(randBox)}`);
  }
  if (randBox.x + randBox.width > 390 + 1) throw new Error("random nickname button overflows mobile viewport");
  const beforeNick = await lobbyM.getByTestId("nickname-input").inputValue();
  await lobbyM.getByTestId("random-nickname").click();
  const afterNick = await lobbyM.getByTestId("nickname-input").inputValue();
  if (!afterNick || afterNick === beforeNick) throw new Error(`random nickname must change, before=${beforeNick} after=${afterNick}`);
  await lobbyM.getByTestId("random-nickname").click();
  const afterNick2 = await lobbyM.getByTestId("nickname-input").inputValue();
  if (afterNick2 === afterNick) throw new Error("random nickname must rotate to a new name");
  await shot(lobbyM, "mobile_lobby_random_nickname_390x844.png");
  await ctxLobbyM.close();

  await a.goto(BASE, { waitUntil: "networkidle" });
  await a.getByTestId("lobby-home").waitFor();
  await a.getByTestId("random-nickname").waitFor();
  const viewport = await a.locator('meta[name="viewport"]').getAttribute("content");
  if (!viewport?.includes("viewport-fit=cover") || !viewport.includes("user-scalable=no")) {
    throw new Error(`viewport meta incomplete: ${viewport}`);
  }
  const ogTitle = await a.locator('meta[property="og:title"]').getAttribute("content");
  const ogDesc = await a.locator('meta[property="og:description"]').getAttribute("content");
  if (!ogTitle || !ogDesc) throw new Error("missing og meta tags");
  await a.getByTestId("copy-wechat-invite").waitFor();
  await shot(a, "lobby_home.png");

  await a.getByTestId("nickname-input").fill("暴富小能手");
  await a.getByTestId("avatar-panda").click();
  await a.getByTestId("create-room").click();
  await a.getByTestId("room-lobby").waitFor();
  const code = (await a.getByTestId("room-code").innerText()).trim();
  console.log("room", code);

  await b.goto(`${BASE}/?room=${code}`, { waitUntil: "networkidle" });
  await b.getByTestId("nickname-input").fill("暴富小能手");
  await b.getByTestId("avatar-fox").click();
  await b.getByTestId("join-room").click();
  await b.getByTestId("lobby-error").waitFor({ timeout: 8000 });
  const dupError = await b.getByTestId("lobby-error").innerText();
  if (!dupError.includes("已被房间内其他玩家使用")) {
    throw new Error(`duplicate nickname must be rejected, got ${dupError}`);
  }
  await b.getByTestId("nickname-input").fill("破产边缘人");
  await b.getByTestId("join-room").click();
  await b.getByTestId("room-lobby").waitFor();

  for (let i = 0; i < 4; i++) {
    await a.getByTestId("add-bot").click();
    await a.waitForTimeout(200);
  }
  await a.getByTestId("start-game").waitFor();
  await a.getByTestId("copy-invite").waitFor();
  const copyLabel = await a.getByTestId("copy-invite").innerText();
  if (!copyLabel.includes("复制微信群邀请")) throw new Error(`room copy button is ${copyLabel}`);
  await shot(a, "room_lobby_six_seats.png");
  await a.getByTestId("start-game").click();
  await a.getByTestId("game-root").waitFor({ timeout: 15000 });
  await b.getByTestId("game-root").waitFor({ timeout: 15000 });
  await a.waitForTimeout(1500);
  await dismissNotices(a);
  await dismissNotices(b);

  const durations = await a.evaluate(() => window.__noticeDurations);
  if (!durations || durations.toast !== 5000 || durations.broadcast !== 6000 || durations.chanceCard !== 6000) {
    throw new Error(`notice durations mismatch: ${JSON.stringify(durations)}`);
  }

  if (await a.getByTestId("live-broadcast").count()) {
    throw new Error("normal broadcasts must not pop a top live-broadcast banner");
  }
  await a.evaluate(() => {
    window.__previewBroadcast?.({ id: "e2e-b1", title: "播报一", text: "第一条行动播报" });
    window.__previewBroadcast?.({ id: "e2e-b2", title: "播报二", text: "第二条行动播报" });
    window.__previewBroadcast?.({ id: "e2e-b3", title: "播报三", text: "第三条行动播报" });
    window.__previewBroadcast?.({ id: "e2e-b4", title: "播报四", text: "第四条行动播报" });
    window.__previewFx?.({ fx: "globalEvent", eventId: "boom", eventName: "楼市暴涨", fxText: "楼市暴涨！全服过路费临时翻倍" });
  });
  await a.getByTestId("world-channel").waitFor({ timeout: 4000 });
  const channelLines = await a.getByTestId("world-channel-line").allInnerTexts();
  if (channelLines.length > 3) throw new Error(`world channel must show at most 3 lines, got ${channelLines.length}`);
  if (!channelLines.at(-1)?.includes("楼市暴涨") && !channelLines.at(-1)?.includes("播报四")) {
    throw new Error(`newest world-channel line must sit at the bottom, got ${channelLines.join(" | ")}`);
  }
  if (channelLines.some((line) => line.includes("播报一"))) {
    throw new Error(`world channel must drop the oldest of 4 preview lines, got ${channelLines.join(" | ")}`);
  }
  if (!channelLines.some((line) => line.includes("播报四"))) {
    throw new Error(`world channel missing newest preview, got ${channelLines.join(" | ")}`);
  }
  await a.getByTestId("fx-global-event").waitFor({ timeout: 4000 });
  await a.getByTestId("fx-global-revealed").waitFor({ timeout: 3000 });
  await a.waitForTimeout(4600);
  if (!(await a.getByTestId("fx-global-event").count())) {
    throw new Error("global event overlay auto-dismissed before manual confirm");
  }
  if (!(await a.getByTestId("fx-confirm").count()) || !(await a.getByTestId("fx-close").count())) {
    throw new Error("global event overlay missing 知道了 / ✕");
  }
  const overlayMode = await a.getByTestId("special-fx-overlay").getAttribute("data-notice-dismiss");
  if (overlayMode !== "manual") throw new Error(`global event must be manual, got ${overlayMode}`);

  const turnBefore = await b.getByTestId("turn-hint").innerText();
  if (await b.getByTestId("roll-dice").count()) {
    await b.getByTestId("roll-dice").click();
    await b.waitForTimeout(900);
  } else if (await a.getByTestId("roll-dice").count()) {
    const hint = await a.getByTestId("turn-hint").innerText();
    if (!hint.includes("等待") && (await a.getByTestId("end-turn").count()) === 0) {
      // current player can still act while another client keeps a reading overlay open
    }
  }
  await a.getByTestId("fx-confirm").click();
  await a.getByTestId("special-fx-overlay").waitFor({ state: "hidden", timeout: 3000 });
  void turnBefore;

  await a.evaluate(() => {
    window.__previewFx?.({
      fx: "lotteryDraw",
      lotteryRound: 3,
      winningNumbers: [1, 3, 5, 7],
      jackpot: 3600,
      lotteryWinners: [],
      fxTitle: "🎟️ 第 3 轮彩票开奖",
      fxText: "无人中奖，奖池滚存",
    });
  });
  await a.getByTestId("fx-lottery-draw").waitFor({ timeout: 4000 });
  await a.waitForTimeout(3800);
  if (!(await a.getByTestId("fx-lottery-draw").count())) throw new Error("lottery draw overlay auto-dismissed");
  await a.getByTestId("fx-close").click();
  await a.getByTestId("special-fx-overlay").waitFor({ state: "hidden", timeout: 3000 });

  await a.evaluate(() => {
    window.__previewFx?.({
      fx: "commerceEvent",
      eventName: "商业补贴",
      fxTitle: "商业风云 · 商业补贴",
      fxText: "立即获得 ¥800。",
    });
  });
  await a.getByTestId("fx-commerce-event").waitFor({ timeout: 4000 });
  await a.waitForTimeout(3800);
  if (!(await a.getByTestId("fx-commerce-event").count())) throw new Error("commerce overlay auto-dismissed");
  await a.getByTestId("fx-confirm").click();
  await a.getByTestId("special-fx-overlay").waitFor({ state: "hidden", timeout: 3000 });

  await a.evaluate(() => {
    window.__previewFx?.({
      fx: "cardDraw",
      cardId: "tax",
      cardName: "查税卡",
      cardIcon: "🧾",
      cardDesc: "举报对手，强制其上交 25% 现金。",
    });
  });
  await a.getByTestId("world-channel").waitFor({ timeout: 4000 });
  const cardChannel = await a.getByTestId("world-channel").innerText();
  if (!cardChannel.includes("查税卡") && !cardChannel.includes("抽中")) {
    throw new Error(`chance card notice must enter the world channel, got ${cardChannel}`);
  }
  if (await a.getByTestId("fx-card-draw").count()) {
    throw new Error("chance card notices must not open a full-screen overlay");
  }
  await dismissNotices(a);

  const cities = await a.getByTestId("board-city-list").innerText();
  for (const city of ["保定", "杭州", "大连", "牡丹江", "威海", "天津", "青岛", "兰州"]) {
    if (!cities.includes(city)) throw new Error(`phase-1 board missing city ${city}`);
    console.log("found city", city);
  }
  for (const city of ["北京", "上海", "深圳", "成都", "纽约", "东京", "多伦多", "墨尔本", "台北", "武汉", "三亚", "昆明"]) {
    if (cities.includes(city)) throw new Error(`phase-1 board must hide locked city ${city}`);
  }
  if (await a.getByTestId("open-chat").count()) throw new Error("chat button must be removed");
  if (await a.getByTestId("chat-input").count()) throw new Error("chat input must be removed");
  await a.getByTestId("world-channel").waitFor();
  await a.getByTestId("open-history-dock").waitFor();
  await a.getByTestId("open-cards").click();
  await a.getByTestId("cards-panel").waitFor();
  const cardSelect = a.getByTestId("card-tile");
  if (await cardSelect.count()) {
    const options = await cardSelect.locator("option").allInnerTexts();
    if (options.some((text) => text.includes("北京") || text.includes("纽约"))) {
      throw new Error(`phase-1 card target picker must hide locked cities: ${options.join(" | ")}`);
    }
  } else {
    const buyCard = a.getByTestId("buy-card");
    if (!(await buyCard.count())) throw new Error("cards panel missing");
  }
  await a.getByTestId("close-panel").click();
  const htmlLabels = await a.locator(".tile-label, .pawn-tag, .sig-tag, .die-face").count();
  if (htmlLabels) throw new Error(`floating DOM labels still present: ${htmlLabels}`);
  await a.getByTestId("copy-wechat-room").waitFor();
  await shot(a, "china_3d_board.png");

  const storage = await ctxA.storageState();
  const ctxM = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    storageState: storage,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49",
  });
  const m = await ctxM.newPage();
  attach(m, "M");
  await m.goto(BASE, { waitUntil: "domcontentloaded" });
  try {
    await m.getByTestId("game-root").waitFor({ timeout: 20000 });
  } catch (err) {
    const body = await m.locator("body").innerText();
    throw new Error(`mobile reconnect failed: ${body.slice(0, 400)}\n${err}`);
  }
  await m.waitForTimeout(1400);
  await dismissNotices(m);
  await shot(m, "mobile_3d_board_390x844.png");
  await m.getByTestId("world-channel").waitFor();
  const mobileLayout = await m.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const overlap = (a, b) => Boolean(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
    const channel = box("[data-testid=world-channel]");
    const camera = box("[data-testid=camera-controls]");
    const dock = box(".action-dock");
    return {
      channel,
      camera,
      dock,
      overlapCamera: overlap(channel, camera),
      overlapDock: overlap(channel, dock),
      cameraBelowDock: Boolean(camera && dock && camera.top >= dock.bottom - 1),
      channelAboveDock: Boolean(channel && dock && channel.bottom <= dock.top + 1),
    };
  });
  if (!mobileLayout.channel) throw new Error("mobile world channel missing");
  if (mobileLayout.overlapCamera) throw new Error(`world channel overlaps zoom buttons: ${JSON.stringify(mobileLayout)}`);
  if (mobileLayout.overlapDock) throw new Error(`world channel overlaps bottom dock: ${JSON.stringify(mobileLayout)}`);
  if (!mobileLayout.cameraBelowDock) throw new Error(`overview camera controls must sit below the action dock: ${JSON.stringify(mobileLayout)}`);
  if (!mobileLayout.channelAboveDock) throw new Error(`world channel must sit above bottom dock: ${JSON.stringify(mobileLayout)}`);
  await m.evaluate(() => {
    window.__previewBroadcast?.({ id: "m-b1", title: "频道一", text: "移动端第一条" });
    window.__previewBroadcast?.({ id: "m-b2", title: "频道二", text: "移动端第二条" });
    window.__previewBroadcast?.({ id: "m-b3", title: "频道三", text: "移动端第三条" });
  });
  const mobileLines = await m.getByTestId("world-channel-line").allInnerTexts();
  if (mobileLines.length !== 3) throw new Error(`mobile world channel must show 3 lines, got ${mobileLines.join(" | ")}`);
  if (!mobileLines[2]?.includes("频道三") && !mobileLines[2]?.includes("移动端第三条")) {
    throw new Error(`mobile newest line must be at the bottom, got ${mobileLines.join(" | ")}`);
  }
  await m.getByTestId("world-channel").click();
  await m.getByTestId("history-panel").waitFor();
  await m.getByTestId("close-panel").click();
  await m.getByTestId("history-panel").waitFor({ state: "hidden" });
  const mobileStockBtn = m.getByTestId("open-stock");
  const mobileStockBtnText = (await mobileStockBtn.innerText()).replace(/\s+/g, "");
  if (mobileStockBtnText.includes("\n") || mobileStockBtnText.length > 6) {
    throw new Error(`mobile stock dock button must stay compact, got ${JSON.stringify(mobileStockBtnText)}`);
  }
  const mobileStockBtnBox = await mobileStockBtn.boundingBox();
  const mobileCardsBtnBox = await m.getByTestId("open-cards").boundingBox();
  if (mobileStockBtnBox && mobileCardsBtnBox && mobileStockBtnBox.height > mobileCardsBtnBox.height + 6) {
    throw new Error(`mobile stock dock button wrapped: stock=${JSON.stringify(mobileStockBtnBox)} cards=${JSON.stringify(mobileCardsBtnBox)}`);
  }
  await mobileStockBtn.click();
  await m.getByTestId("stock-panel").waitFor();
  const mobileStockPanelText = await m.getByTestId("stock-panel").innerText();
  if (
    !mobileStockPanelText.includes("全球股市将于第 31 轮开市") &&
    !mobileStockPanelText.includes("全球股市未开盘，当前仅可查看价格、持仓与盈亏") &&
    !mobileStockPanelText.includes("全球股市已开盘")
  ) {
    throw new Error(`mobile stock panel missing lock/trade-state hint: ${mobileStockPanelText}`);
  }
  if (await m.getByTestId("stock-trade-locked").count()) {
    const lockedBuyDisabled = await m.getByTestId("buy-PANDA").isDisabled();
    if (!lockedBuyDisabled) throw new Error("locked stock modal must keep trade controls inactive");
  }
  const stockClose = await m.getByTestId("close-panel").boundingBox();
  if (stockClose) {
    const top = await m.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.className ?? "";
    }, { x: stockClose.x + stockClose.width / 2, y: stockClose.y + stockClose.height / 2 });
    if (!String(top).includes("close-panel")) throw new Error(`mobile stock modal blocked by ${top}`);
  }
  await shot(m, "mobile_stock_unobstructed_390x844.png");
  await m.getByTestId("close-panel").click();
  await m.getByTestId("stock-panel").waitFor({ state: "hidden" });
  await m.getByTestId("open-cards").click();
  await m.getByTestId("cards-panel").waitFor();
  const mobilePlay = await m.getByTestId("play-card").boundingBox();
  if (mobilePlay) {
    const top = await m.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.className ?? "";
    }, { x: mobilePlay.x + mobilePlay.width / 2, y: mobilePlay.y + mobilePlay.height / 2 });
    if (!String(top).includes("play-card")) throw new Error(`mobile play-card blocked by ${top}`);
  }
  await shot(m, "mobile_cards_sheet_390x844.png");
  await m.getByTestId("close-panel").click();
  await m.getByTestId("cards-panel").waitFor({ state: "hidden" });
  await m.getByTestId("open-bank").click();
  await m.getByTestId("bank-panel").waitFor();
  await m.getByTestId("take-loan").click();
  await m.getByTestId("cash-flow-badge").waitFor({ timeout: 5000 });
  const mobileBadge = await m.getByTestId("cash-flow-badge").first().innerText();
  if (!mobileBadge.includes("银行贷款") && !mobileBadge.includes("+¥")) {
    throw new Error(`mobile cash-flow badge missing loan income: ${mobileBadge}`);
  }
  const mobileFxLayout = await m.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return {
      badge: box("[data-testid=cash-flow-badge]"),
      channel: box("[data-testid=world-channel]"),
    };
  });
  if (mobileFxLayout.badge && mobileFxLayout.channel) {
    const badge = mobileFxLayout.badge;
    const channel = mobileFxLayout.channel;
    if (badge.left < channel.right && badge.right > channel.left && badge.top < channel.bottom && badge.bottom > channel.top) {
      throw new Error(`mobile cash badge overlaps world channel: ${JSON.stringify(mobileFxLayout)}`);
    }
  }
  const bankClose = await m.getByTestId("close-panel").boundingBox();
  if (bankClose) {
    const top = await m.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.className ?? "";
    }, { x: bankClose.x + bankClose.width / 2, y: bankClose.y + bankClose.height / 2 });
    if (!String(top).includes("close-panel")) throw new Error(`mobile cash FX blocked bank close by ${top}`);
  }
  await shot(m, "mobile_cashflow_fx_390x844.png");
  await m.getByTestId("close-panel").click();
  await m.getByTestId("bank-panel").waitFor({ state: "hidden" });
  await ctxM.close();

  // Use a sabotage card on first human pre-roll if possible
  if (await a.getByTestId("lottery-prompt-skip").count()) {
    await a.getByTestId("lottery-prompt-skip").click();
    await a.waitForTimeout(200);
  }
  if (await b.getByTestId("lottery-prompt-skip").count()) {
    await b.getByTestId("lottery-prompt-skip").click();
    await b.waitForTimeout(200);
  }

  const myTurn = await a.getByTestId("roll-dice").count();
  if (myTurn) {
    await a.getByTestId("open-cards").click();
    await a.getByTestId("cards-panel").waitFor();
    await shot(a, "sabotage_card_panel.png");
    const playBox = await a.getByTestId("play-card").boundingBox();
    if (playBox) {
      const top = await a.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.className ?? "";
      }, { x: playBox.x + playBox.width / 2, y: playBox.y + playBox.height / 2 });
      if (!String(top).includes("play-card")) throw new Error(`play-card blocked by ${top}`);
    }
    const road = a.getByTestId("card-bomb");
    const bomb = a.getByTestId("card-bomb");
    const eq = a.getByTestId("card-equalize");
    if (await road.count()) {
      await road.click();
      await a.getByTestId("card-tile").selectOption("3");
      await a.getByTestId("play-card").click();
    } else if (await bomb.count()) {
      await bomb.click();
      await a.getByTestId("card-tile").selectOption("5");
      await a.getByTestId("play-card").click();
    } else if (await eq.count()) {
      await eq.click();
      await a.getByTestId("card-target").selectOption({ index: 1 });
      await a.getByTestId("play-card").click();
    } else {
      const buyCard = a.getByTestId("buy-card");
      if ((await buyCard.count()) && (await buyCard.isEnabled())) {
        await buyCard.click();
        await a.waitForTimeout(300);
        const any = a.locator("[data-testid^=card-]").first();
        if (await any.count()) {
          const id = await any.getAttribute("data-testid");
          await any.click();
          if (id?.includes("bomb") || id?.includes("forcebuy") || id?.includes("demolish")) {
            await a.getByTestId("card-tile").selectOption("3");
          }
          if (id?.includes("equalize") || id?.includes("tax") || id?.includes("stay") || id?.includes("scapegoat")) {
            const target = a.getByTestId("card-target");
            if (await target.count()) await target.selectOption({ index: 1 });
          }
          if (id?.includes("remote")) {
            await a.getByTestId("cards-panel").getByRole("button", { name: "4", exact: true }).click();
          }
          await a.getByTestId("play-card").click();
        }
      } else if (await a.getByTestId("close-panel").count()) {
        await a.getByTestId("close-panel").click();
      }
    }
    await a.waitForTimeout(600);
    await shot(a, "sabotage_or_event.png");
  }

  let built = false;
  for (let step = 0; step < 120 && !built; step++) {
    const page = (await a.getByTestId("roll-dice").count()) || (await a.getByTestId("buy-city").count()) || (await a.getByTestId("build-picker").count()) || (await a.getByTestId("end-turn").count()) || (await a.getByTestId("skip-upgrade").count()) || (await a.getByTestId("rail-transfer-stay").count()) || (await a.getByTestId("commerce-select-prompt").count()) || (await a.getByTestId("stock-market-banner").count()) || (await a.getByTestId("stock-panel").count())
      ? a
      : b;
    await dismissNotices(a);
    await dismissNotices(b);
    if (await page.getByTestId("rail-transfer-stay").count()) {
      await page.getByTestId("rail-transfer-stay").click();
      await page.waitForTimeout(300);
      continue;
    }
    const commercePick = page.locator("[data-testid^=commerce-pick-]").first();
    if (await commercePick.count()) {
      await commercePick.click();
      await page.waitForTimeout(300);
      continue;
    }
    if (await page.getByTestId("buy-city").count()) {
      await shot(page, "buy_city_prompt.png");
      const buyText = await page.getByTestId("buy-prompt").innerText();
      await page.getByTestId("buy-city").click();
      await page.waitForTimeout(400);
      const cashBadge = page.getByTestId("cash-flow-badge");
      if (await cashBadge.count()) {
        const badgeText = await cashBadge.first().innerText();
        if (!badgeText.includes("买地") && !badgeText.includes("-¥") && !badgeText.includes("+¥")) {
          throw new Error(`cash-flow badge missing buy/rent label: ${badgeText}`);
        }
        const badgeBox = await cashBadge.first().boundingBox();
        const channelBox = await page.getByTestId("world-channel").boundingBox();
        if (badgeBox && channelBox && badgeBox.top < channelBox.bottom && badgeBox.bottom > channelBox.top && badgeBox.left < channelBox.right && badgeBox.right > channelBox.left) {
          throw new Error("cash-flow badge overlaps the 3-line world channel");
        }
      }
      if (buyText.includes("站")) {
        await page.waitForTimeout(400);
        if (await page.getByTestId("rail-transfer-stay").count()) {
          await page.getByTestId("rail-transfer-stay").click();
        }
        continue;
      }
      await page.getByTestId("build-picker").waitFor({ timeout: 8000 });
      const pickerText = await page.getByTestId("build-picker").innerText();
      if (!pickerText.includes("城市限定")) throw new Error("build picker missing 城市限定");
      const confirmBox = await page.getByTestId("confirm-build").boundingBox();
      if (confirmBox) {
        const top = await page.evaluate(({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? "";
        }, { x: confirmBox.x + confirmBox.width / 2, y: confirmBox.y + confirmBox.height / 2 });
        if (top !== "confirm-build") throw new Error(`confirm-build blocked by ${top}`);
      }
      await shot(page, "property_type_picker.png");
      await page.getByTestId("build-type-signature").click();
      await page.getByTestId("confirm-build").click();
      await page.waitForTimeout(800);
      built = true;
      if (await page.getByTestId("overview-toggle").innerText() === "跟随视角") {
        await page.getByTestId("overview-toggle").click();
        await page.waitForTimeout(900);
      }
      await shot(page, "signature_building_built.png");
      break;
    }
    if (await page.getByTestId("build-picker").count()) {
      await shot(page, "property_type_picker.png");
      await page.getByTestId("build-type-signature").click();
      await page.getByTestId("confirm-build").click();
      built = true;
      break;
    }
    if (await page.getByTestId("skip-upgrade").count()) {
      await page.getByTestId("skip-upgrade").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (await page.getByTestId("lottery-prompt-skip").count()) {
      await page.getByTestId("lottery-prompt-skip").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (
      (await a.getByTestId("stock-market-banner").count()) ||
      (await b.getByTestId("stock-market-banner").count()) ||
      (await a.getByTestId("stock-panel-confirm-skip").count()) ||
      (await b.getByTestId("stock-panel-confirm-skip").count()) ||
      (await a.getByTestId("stock-confirm-skip").count()) ||
      (await b.getByTestId("stock-confirm-skip").count())
    ) {
      for (const trader of [a, b]) {
        if (await trader.getByTestId("stock-panel-confirm-skip").count()) {
          await trader.getByTestId("stock-panel-confirm-skip").click();
        } else if (await trader.getByTestId("stock-confirm-skip").count()) {
          await trader.getByTestId("stock-confirm-skip").click();
        }
      }
      await a.waitForTimeout(400);
      continue;
    }
    if (await page.getByTestId("stock-panel").count()) {
      await page.getByTestId("close-panel").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (await page.getByTestId("roll-dice").count()) {
      await page.getByTestId("roll-dice").click();
      await page.waitForTimeout(900);
      continue;
    }
    if (await page.getByTestId("end-turn").count()) {
      await page.getByTestId("end-turn").click();
      await page.waitForTimeout(400);
      continue;
    }
    await a.waitForTimeout(700);
  }
  if (!built) throw new Error("did not buy/build a city in time");

  if (await a.getByTestId("cards-panel").count()) {
    await a.getByTestId("open-cards").click();
  }
  await a.getByTestId("open-stock").click();
  await a.getByTestId("stock-panel").waitFor();
  const stockPanelText = await a.getByTestId("stock-panel").innerText();
  if (
    !stockPanelText.includes("全球股市将于第 31 轮开市") &&
    !stockPanelText.includes("全球股市未开盘，当前仅可查看价格、持仓与盈亏") &&
    !stockPanelText.includes("全球股市已开盘")
  ) {
    throw new Error(`stock panel missing trade-state hint: ${stockPanelText}`);
  }
  const buyDisabled = await a.getByTestId("buy-PANDA").isDisabled();
  if ((await a.getByTestId("stock-trade-closed").count() || await a.getByTestId("stock-trade-locked").count()) && !buyDisabled) {
    throw new Error("view-only stock menu must disable buy buttons");
  }
  const stockBox = (await a.getByTestId("buy-PANDA").count())
    ? await a.getByTestId("buy-PANDA").boundingBox()
    : null;
  if (stockBox) {
    const top = await a.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.textContent ?? "";
    }, { x: stockBox.x + stockBox.width / 2, y: stockBox.y + stockBox.height / 2 });
    if (!String(top).includes("buy-PANDA") && !String(top).includes("买入")) {
      throw new Error(`stock button blocked by ${top}`);
    }
  }
  await shot(a, "stock_wealth_panel.png");

  // reconnect check
  await a.reload({ waitUntil: "networkidle" });
  try {
    await a.getByTestId("game-root").waitFor({ timeout: 20000 });
  } catch (err) {
    const body = await a.locator("body").innerText();
    throw new Error(`reconnect failed: ${body.slice(0, 400)}\n${err}`);
  }
  console.log("reconnect ok");
  const citiesAfterReconnect = await a.getByTestId("board-city-list").innerText();
  if (!citiesAfterReconnect.includes("天津") || citiesAfterReconnect.includes("北京") || citiesAfterReconnect.includes("纽约")) {
    throw new Error(`reconnect must keep phase-1 active cities, got ${citiesAfterReconnect}`);
  }

  const serious = errors.filter((e) => !e.includes("SwiftShader") && !e.includes("WebGL") && !e.includes("GPU stall"));
  if (serious.length) {
    console.error(serious.join("\n"));
    throw new Error("console/runtime errors found");
  }
  console.log("E2E OK");
} finally {
  await browser.close();
}
