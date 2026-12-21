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
  await page.waitForTimeout(1600);
  await page.getByTestId("fit-board").click();
  await page.waitForTimeout(400);

  const cities = await page.getByTestId("board-city-list").innerText();
  for (const city of ["保定", "杭州", "大连", "牡丹江", "威海", "多伦多", "东京", "纽约", "墨尔本", "三亚", "桂林"]) {
    if (!cities.includes(city)) throw new Error(`board missing ${city}`);
  }
  await shot(page, "ux_board_60_dispersed_390x844.png");

  await page.getByTestId("open-stock").click();
  await page.getByTestId("stock-panel").waitFor();
  const stockText = await page.getByTestId("stock-panel").innerText();
  if (!stockText.includes("股神席位虚位以待") && !stockText.includes("当前股神")) {
    throw new Error(`stock panel missing stock god bar: ${stockText}`);
  }
  if (!(await page.getByTestId("market-index-card").count())) throw new Error("market index chart missing");
  await shot(page, "ux_stock_panel_god_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("stock-panel").waitFor({ state: "hidden" });

  await page.getByTestId("open-assets").click();
  await page.getByTestId("assets-panel").waitFor();
  const assetsText = await page.getByTestId("assets-panel").innerText();
  for (const region of ["京津冀", "长三角", "大湾区", "川渝", "东北", "华中", "西北", "海滨东南", "西南旅游", "海外名城"]) {
    if (assetsText.includes(region)) throw new Error(`assets drawer still shows region legend ${region}`);
  }
  if (!assetsText.includes("名下房产") || !assetsText.includes("持仓股票")) {
    throw new Error(`assets drawer missing property/stock sections: ${assetsText}`);
  }
  await shot(page, "ux_assets_drawer_slim_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("assets-panel").waitFor({ state: "hidden" });

  const canvas = page.getByTestId("pixel-board");
  const tapTile = async (tileId) => {
    const TILE = 64;
    const LAST = 13;
    const BOARD_SIZE = 42;
    const cam = await canvas.evaluate((el) => ({
      x: Number(el.dataset.camX),
      y: Number(el.dataset.camY),
      zoom: Number(el.dataset.camZoom),
    }));
    const i = ((tileId % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
    let col = 0;
    let row = 0;
    if (i <= LAST) {
      col = LAST - i;
      row = LAST;
    } else if (i <= LAST * 2) {
      col = 0;
      row = LAST - (i - LAST);
    } else if (i <= LAST * 3) {
      col = i - LAST * 2;
      row = 0;
    } else {
      col = LAST;
      row = i - LAST * 3;
    }
    const wx = col * TILE + TILE / 2;
    const wy = row * TILE + TILE / 2;
    const boxNow = await canvas.boundingBox();
    if (!boxNow) throw new Error("pixel board missing for tile tap");
    const sx = (wx - cam.x) * cam.zoom + boxNow.width / 2;
    const sy = (wy - cam.y) * cam.zoom + boxNow.height / 2;
    await page.mouse.click(boxNow.x + sx, boxNow.y + sy);
  };
  await tapTile(1);
  await page.getByTestId("tile-inspect").waitFor({ timeout: 4000 });
  const tileCard = await page.getByTestId("tile-inspect").innerText();
  if (!tileCard.includes("16.7%") || !tileCard.includes("×2.8") || !tileCard.includes("夜市暴击")) {
    throw new Error(`nightmarket rule card missing exact crit copy: ${tileCard}`);
  }
  await shot(page, "ux_nightmarket_rule_390x844.png");
  await page.getByTestId("tile-inspect-dismiss").click();

  await page.waitForFunction(() => typeof window.__previewFx === "function");
  await page.evaluate(() => {
    window.__previewFx?.({
      fx: "cardDraw",
      actorName: "暴富小能手",
      cardId: "tax",
      cardName: "查税卡",
      cardIcon: "🧾",
      cardDesc: "举报对手，强制其上交 25% 现金。",
      cardMode: "draw",
    });
  });
  await page.getByTestId("fx-card-draw").waitFor({ timeout: 4000 });
  const drawText = await page.getByTestId("fx-card-draw").innerText();
  if (!drawText.includes("抽中机会卡")) throw new Error(`draw fx missing badge: ${drawText}`);
  await shot(page, "ux_fx_card_draw_390x844.png");
  await page.getByTestId("special-fx-overlay").click({ position: { x: 195, y: 420 }, force: true });
  await page.getByTestId("special-fx-overlay").waitFor({ state: "hidden", timeout: 3000 });

  await page.evaluate(() => {
    window.__previewFx?.({
      fx: "cardUse",
      actorName: "暴富小能手",
      cardId: "tax",
      cardName: "查税卡",
      cardIcon: "🧾",
      cardDesc: "举报对手，强制其上交 25% 现金。",
      cardMode: "use",
      fxText: "目标：喵掌柜 · 扣除 ¥1,200",
    });
  });
  await page.getByTestId("fx-card-use").waitFor({ timeout: 4000 });
  await page.waitForTimeout(450);
  const useText = await page.getByTestId("fx-card-use").innerText();
  if (!useText.includes("发动【查税卡】") || !useText.includes("目标：喵掌柜")) {
    throw new Error(`use fx missing strike copy: ${useText}`);
  }
  await shot(page, "ux_fx_card_use_390x844.png");
  await page.getByTestId("special-fx-overlay").click({ position: { x: 195, y: 420 }, force: true });
  await page.getByTestId("special-fx-overlay").waitFor({ state: "hidden", timeout: 3000 });

  if (await page.getByTestId("roll-dice").count()) {
    await page.getByTestId("roll-dice").click();
    await page.waitForTimeout(240);
    const buyVisibleEarly = await page.getByTestId("buy-prompt").count();
    const fxVisibleEarly = await page.getByTestId("special-fx-overlay").count();
    if (buyVisibleEarly) throw new Error("buy prompt appeared before pawn hop finished");
    if (fxVisibleEarly) {
      const kind = await page.getByTestId("special-fx-overlay").getAttribute("data-fx-kind");
      if (kind && kind !== "cardUse") throw new Error(`landing fx ${kind} appeared before hop finished`);
    }
    await page.waitForTimeout(3200);
    const overlayAfter = page.getByTestId("special-fx-overlay");
    if (await overlayAfter.count()) {
      await overlayAfter.click({ position: { x: 195, y: 420 }, force: true });
    }
  }

  if (errors.length) throw new Error(errors.join("\n"));
  console.log("PLAYTEST UX E2E OK");
} finally {
  await browser.close();
}
