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
  };

  const dismissFx = async () => {
    const overlay = page.getByTestId("special-fx-overlay");
    if (await overlay.count()) {
      await overlay.click({ position: { x: 195, y: 420 }, force: true });
      await overlay.waitFor({ state: "hidden", timeout: 2500 });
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
  const eventText = await page.getByTestId("fx-global-revealed").innerText();
  if (!eventText.includes("楼市暴涨") || !eventText.includes("过路费")) {
    throw new Error(`global event reveal incomplete: ${eventText}`);
  }
  await shot(page, "fx_global_event_390x844.png");
  await dismissFx();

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
