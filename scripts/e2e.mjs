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
    const broadcast = page.getByTestId("live-broadcast");
    if (await broadcast.count()) {
      await broadcast.click({ force: true });
      await page.waitForTimeout(180);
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

  await a.goto(BASE, { waitUntil: "networkidle" });
  await a.getByTestId("lobby-home").waitFor();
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
  await b.getByTestId("nickname-input").fill("破产边缘人");
  await b.getByTestId("avatar-fox").click();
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

  await a.evaluate(() => {
    window.__previewBroadcast?.({ id: "e2e-b1", title: "播报一", text: "第一条行动播报" });
    window.__previewBroadcast?.({ id: "e2e-b2", title: "播报二", text: "第二条行动播报" });
    window.__previewFx?.({ fx: "globalEvent", eventId: "boom", eventName: "楼市暴涨", fxText: "楼市暴涨！全服过路费临时翻倍" });
  });
  await a.getByTestId("live-broadcast").waitFor({ timeout: 4000 });
  const firstBroadcast = await a.getByTestId("live-broadcast").innerText();
  if (!firstBroadcast.includes("播报一")) throw new Error(`FIFO must show first broadcast, got ${firstBroadcast}`);
  const queueLabel = await a.getByTestId("notice-queue-count").innerText();
  if (queueLabel.trim() !== "1/3") throw new Error(`queue count expected 1/3, got ${queueLabel}`);
  const broadcastDuration = await a.getByTestId("live-broadcast").getAttribute("data-notice-duration");
  if (broadcastDuration !== "6000") throw new Error(`broadcast duration attr ${broadcastDuration}`);
  await a.getByTestId("live-broadcast").click();
  await a.getByText("播报二", { exact: false }).first().waitFor({ timeout: 3000 });
  const secondBroadcast = await a.getByTestId("live-broadcast").innerText();
  if (!secondBroadcast.includes("播报二")) throw new Error(`FIFO must show second broadcast, got ${secondBroadcast}`);
  await a.getByTestId("live-broadcast").click();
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
  await a.getByTestId("fx-card-draw").waitFor({ timeout: 4000 });
  const cardDuration = await a.getByTestId("special-fx-overlay").getAttribute("data-notice-duration");
  if (cardDuration !== "6000") throw new Error(`chance card duration attr ${cardDuration}`);
  await dismissNotices(a);

  const cities = await a.getByTestId("board-city-list").innerText();
  for (const city of ["保定", "杭州", "大连", "牡丹江", "威海", "多伦多", "东京", "纽约", "墨尔本"]) {
    if (!cities.includes(city)) throw new Error(`3D board missing city ${city}`);
    console.log("found city", city);
  }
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
    const road = a.getByTestId("card-roadblock");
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
          if (id?.includes("roadblock") || id?.includes("bomb") || id?.includes("forcebuy") || id?.includes("demolish")) {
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
    !stockPanelText.includes("全球股市未开盘，当前仅可查看价格、持仓与盈亏") &&
    !stockPanelText.includes("全球股市已开盘")
  ) {
    throw new Error(`stock panel missing trade-state hint: ${stockPanelText}`);
  }
  const buyDisabled = await a.getByTestId("buy-PANDA").isDisabled();
  if (await a.getByTestId("stock-trade-closed").count() && !buyDisabled) {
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

  const serious = errors.filter((e) => !e.includes("SwiftShader") && !e.includes("WebGL") && !e.includes("GPU stall"));
  if (serious.length) {
    console.error(serious.join("\n"));
    throw new Error("console/runtime errors found");
  }
  console.log("E2E OK");
} finally {
  await browser.close();
}
