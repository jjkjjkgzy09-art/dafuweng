import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const ART = "/opt/cursor/artifacts";
fs.mkdirSync(ART, { recursive: true });

async function shot(page, name) {
  const dest = path.join(ART, name);
  await page.screenshot({ path: dest, fullPage: false, timeout: 60000 });
  console.log("saved", dest);
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"],
});

try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByTestId("nickname-input").fill("暴富小能手");
  await page.getByTestId("create-room").click();
  await page.getByTestId("room-lobby").waitFor();
  for (let i = 0; i < 5; i++) {
    await page.getByTestId("add-bot").click();
    await page.waitForTimeout(120);
  }
  await page.getByTestId("start-game").click();
  await page.getByTestId("game-root").waitFor({ timeout: 15000 });
  const lotteryPrompt = page.getByTestId("lottery-round-prompt");
  await lotteryPrompt.waitFor({ timeout: 8000 });
  await page.getByTestId("lottery-prompt-skip").click();
  await lotteryPrompt.waitFor({ state: "hidden" });

  const preview = async (payload) => {
    await page.waitForFunction(() => typeof window.__previewFx === "function");
    await page.evaluate((detail) => {
      window.__previewFx?.(detail);
    }, payload);
    await page.locator(`[data-testid="special-fx-overlay"][data-fx-kind="${payload.fx}"]`).waitFor({ timeout: 6000 });
    if (payload.fx === "jail") await page.getByTestId("fx-jail-bars").waitFor({ timeout: 4000 });
    if (payload.fx === "cardDraw") await page.getByTestId("fx-card-draw").waitFor({ timeout: 4000 });
    if (payload.fx === "blackmarket") await page.getByTestId("fx-blackmarket").waitFor({ timeout: 4000 });
    if (payload.fx === "globalEvent") await page.getByTestId("fx-global-event").waitFor({ timeout: 4000 });
    if (payload.fx === "lotteryDraw") await page.getByTestId("fx-lottery-draw").waitFor({ timeout: 4000 });
  };

  const dismissFx = async () => {
    for (let i = 0; i < 10; i++) {
      const confirm = page.getByTestId("fx-confirm");
      if (await confirm.count()) {
        await confirm.click({ force: true });
        try {
          await page.getByTestId("special-fx-overlay").waitFor({ state: "hidden", timeout: 1800 });
          return;
        } catch {
          await page.waitForTimeout(180);
          continue;
        }
      }
      const overlay = page.getByTestId("special-fx-overlay");
      if (!(await overlay.count())) {
        const broadcast = page.getByTestId("live-broadcast");
        if (await broadcast.count()) {
          await broadcast.click({ force: true });
          await page.waitForTimeout(180);
          continue;
        }
        return;
      }
      const mode = await overlay.getAttribute("data-notice-dismiss");
      if (mode === "manual") {
        await page.waitForTimeout(200);
        continue;
      }
      await overlay.click({ position: { x: 195, y: 420 }, force: true });
      try {
        await overlay.waitFor({ state: "hidden", timeout: 1800 });
        return;
      } catch {
        await page.waitForTimeout(180);
      }
    }
    if (await page.getByTestId("special-fx-overlay").count()) {
      throw new Error("special FX overlay did not dismiss");
    }
  };

  await preview({
    fx: "cardDraw",
    cardId: "tax",
    cardName: "查税卡",
    cardIcon: "🧾",
    cardDesc: "举报对手，强制其上交 25% 现金。",
  });
  await page.waitForTimeout(900);
  const cardText = await page.getByTestId("fx-card-draw").innerText();
  if (!cardText.includes("查税卡") || !cardText.includes("25%")) {
    throw new Error(`card draw overlay incomplete: ${cardText}`);
  }
  const cardWho = await page.getByTestId("fx-card-who").innerText();
  if (!cardWho.includes("暴富小能手") || !cardWho.includes("抽中了机会卡")) {
    throw new Error(`card draw missing player header: ${cardWho}`);
  }
  const overlayZ = await page.getByTestId("special-fx-overlay").evaluate((el) => Number(getComputedStyle(el).zIndex));
  if (overlayZ < 90) throw new Error(`fx overlay z-index too low: ${overlayZ}`);
  if (await page.getByTestId("live-broadcast").count()) {
    const hidden = await page.getByTestId("live-broadcast").evaluate((el) => getComputedStyle(el).display === "none");
    if (!hidden) throw new Error("live-broadcast still visible over special FX overlay");
  }
  await shot(page, "fx_card_draw_390x844.png");
  await dismissFx();

  await preview({ fx: "jail", actorName: "暴富小能手" });
  await page.waitForTimeout(700);
  const jailText = await page.getByTestId("fx-jail-bars").innerText();
  if (!jailText.includes("锒铛入狱") || !jailText.includes("双数")) {
    throw new Error(`jail overlay incomplete: ${jailText}`);
  }
  await shot(page, "fx_jail_bars_390x844.png");
  await dismissFx();

  await preview({ fx: "blackmarket", actorName: "暴富小能手" });
  await page.waitForTimeout(500);
  const marketText = await page.getByTestId("fx-blackmarket").innerText();
  if (!marketText.includes("地下黑市") || !marketText.includes("暗影交易开启")) {
    throw new Error(`black market overlay incomplete: ${marketText}`);
  }
  await shot(page, "fx_blackmarket_390x844.png");
  await dismissFx();

  await page.getByTestId("open-cards").click();
  await page.getByTestId("cards-panel").waitFor();
  const closeBox = await page.getByTestId("close-panel").boundingBox();
  if (!closeBox || closeBox.height < 28) throw new Error(`black market close not tappable: ${JSON.stringify(closeBox)}`);
  await shot(page, "fx_blackmarket_drawer_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("cards-panel").waitFor({ state: "hidden" });

  await preview({
    fx: "globalEvent",
    eventId: "boom",
    eventName: "楼市暴涨",
    fxText: "楼市暴涨！全服过路费临时翻倍",
  });
  await page.getByTestId("fx-global-shuffle").waitFor({ timeout: 2000 });
  await page.getByTestId("fx-global-revealed").waitFor({ timeout: 2500 });
  // Capture at least 1.0s after reveal so the 0.45s burst flash has fully ended.
  await page.waitForTimeout(1100);
  const eventText = await page.getByTestId("fx-global-revealed").innerText();
  if (!eventText.includes("楼市暴涨") || !eventText.includes("过路费")) {
    throw new Error(`global event reveal incomplete: ${eventText}`);
  }
  const burstState = await page.locator(".fx-burst").evaluate((el) => {
    const style = getComputedStyle(el);
    return { opacity: Number(style.opacity), animationFillMode: style.animationFillMode };
  });
  if (burstState.opacity > 0.02) {
    throw new Error(`fx-burst still visible after flash: ${JSON.stringify(burstState)}`);
  }
  await shot(page, "fx_global_event_390x844.png");
  await dismissFx();

  await preview({
    fx: "lotteryDraw",
    actorName: "暴富小能手",
    lotteryRound: 2,
    winningNumbers: [2, 4, 7, 9],
    jackpot: 3600,
    lotteryWinners: [{ id: "preview", name: "暴富小能手", amount: 3600 }],
    fxTitle: "🎟️ 第 2 轮彩票开奖",
    fxText: "暴富小能手 中奖，各得 ¥3,600。",
  });
  await page.waitForTimeout(700);
  const lotteryFxText = await page.getByTestId("fx-lottery-draw").innerText();
  if (!lotteryFxText.includes("第 2 轮彩票开奖") || !lotteryFxText.includes("暴富小能手")) {
    throw new Error(`lottery draw overlay incomplete: ${lotteryFxText}`);
  }
  await shot(page, "fx_lottery_draw_390x844.png");
  await dismissFx();

  await page.getByTestId("open-lottery").click();
  await page.getByTestId("lottery-panel").waitFor();
  await page.getByTestId("lottery-number").fill("7");
  await page.getByTestId("buy-lottery").click();
  await page.getByTestId("lottery-history").waitFor();
  await shot(page, "fx_lottery_history_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("lottery-panel").waitFor({ state: "hidden" });

  await page.getByTestId("open-history-dock").click();
  await page.getByTestId("history-panel").waitFor();
  const historyText = await page.getByTestId("action-history").innerText();
  if (!historyText.includes("全部") || !historyText.includes("购买彩票")) {
    throw new Error(`action history incomplete: ${historyText}`);
  }
  await page.getByTestId("history-filter-0").click();
  await shot(page, "fx_action_history_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("history-panel").waitFor({ state: "hidden" });

  let ownedCity = false;
  for (let step = 0; step < 40; step++) {
    await dismissFx();
    if (await page.getByTestId("lottery-prompt-skip").count()) {
      await page.getByTestId("lottery-prompt-skip").click({ force: true });
      await page.waitForTimeout(120);
    }
    if (await page.getByTestId("buy-city").count()) {
      await page.getByTestId("buy-city").click();
      await page.waitForTimeout(240);
    }
    if (await page.getByTestId("build-picker").count()) {
      await page.getByTestId("build-type-residential").click();
      await page.getByTestId("confirm-build").click();
      await page.waitForTimeout(240);
    }
    if (await page.getByTestId("skip-upgrade").count()) {
      await page.getByTestId("skip-upgrade").click();
      await page.waitForTimeout(160);
    }
    const propsText = await page.getByTestId("asset-props").innerText();
    if (/房产\s*[1-9]/.test(propsText.replace(/\s+/g, " "))) {
      ownedCity = true;
      break;
    }
    if (await page.getByTestId("roll-dice").count()) {
      await page.getByTestId("roll-dice").click();
      await page.waitForTimeout(1100);
      continue;
    }
    if (await page.getByTestId("end-turn").count()) {
      await page.getByTestId("end-turn").click();
      await page.waitForTimeout(900);
    } else {
      await page.waitForTimeout(400);
    }
  }
  if (!ownedCity) throw new Error("failed to buy a city for owned-tile screenshot");
  await dismissFx();
  await page.getByTestId("center-me").click();
  await page.waitForTimeout(300);
  await shot(page, "fx_owned_tiles_390x844.png");

  await page.getByTestId("open-game-menu").click();
  await page.getByTestId("game-menu-sheet").waitFor();
  await shot(page, "fx_end_game_menu_390x844.png");
  await page.getByTestId("confirm-leave-room").click();
  await page.getByTestId("lobby-home").waitFor({ timeout: 8000 });
  const leftover = await page.evaluate(() => ({
    session: localStorage.getItem("china-monopoly-session"),
    search: location.search,
  }));
  if (leftover.session) throw new Error(`leave did not clear localStorage session: ${leftover.session}`);
  if (leftover.search.includes("room=")) throw new Error(`leave did not strip ?room=: ${leftover.search}`);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("lobby-home").waitFor({ timeout: 8000 });
  if (await page.getByTestId("game-root").count()) throw new Error("refresh after leave reconnected into the old game");

  if (errors.length) throw new Error(errors.join("\n"));
  console.log("FX SHOTS OK");
} finally {
  await browser.close();
}
