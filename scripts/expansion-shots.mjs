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

async function dismissNoise(page) {
  if (await page.getByTestId("lottery-prompt-skip").count()) {
    await page.getByTestId("lottery-prompt-skip").click();
    await page.waitForTimeout(150);
  }
  if (await page.getByTestId("tile-prompt-dismiss").count()) {
    await page.getByTestId("tile-prompt-dismiss").click();
    await page.waitForTimeout(150);
  }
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
  for (const city of ["威海", "多伦多", "东京", "纽约", "墨尔本", "保定", "杭州", "大连", "牡丹江"]) {
    if (!cities.includes(city)) throw new Error(`board missing ${city}`);
  }
  await shot(page, "expansion_board_390x844.png");

  await page.getByTestId("open-assets").click();
  await page.getByTestId("assets-panel").waitFor();
  await page.getByTestId("inspect-player-1").click();
  await page.waitForTimeout(250);
  const assetsText = await page.getByTestId("assets-panel").innerText();
  if (!assetsText.includes("现金") || !assetsText.includes("总身家") || !assetsText.includes("银行贷款")) {
    throw new Error(`other player assets incomplete: ${assetsText}`);
  }
  if (!assetsText.includes("持仓股票") || !assetsText.includes("机会卡")) {
    throw new Error(`other player assets missing stocks/cards: ${assetsText}`);
  }
  await shot(page, "expansion_other_assets_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("assets-panel").waitFor({ state: "hidden" });

  let landedStock = false;
  for (let step = 0; step < 280 && !landedStock; step++) {
    await dismissNoise(page);
    if (step % 20 === 0) {
      const hint = await page.getByTestId("turn-hint").innerText().catch(() => "");
      console.log("stock hunt", step, hint.slice(0, 40));
    }
    if (await page.getByTestId("stock-panel").count()) {
      const text = await page.getByTestId("stock-panel").innerText();
      if (!text.includes("%") && !text.includes("▲") && !text.includes("▼")) {
        throw new Error(`stock drawer missing live percent arrows: ${text}`);
      }
      await shot(page, "expansion_stock_tile_390x844.png");
      landedStock = true;
      break;
    }
    if (await page.getByTestId("buy-city").count()) {
      await page.getByTestId("skip-buy").click({ force: true });
      await page.waitForTimeout(250);
      continue;
    }
    if (await page.getByTestId("skip-build").count()) {
      await page.getByTestId("skip-build").click({ force: true });
      continue;
    }
    if (await page.getByTestId("skip-upgrade").count()) {
      await page.getByTestId("skip-upgrade").click({ force: true });
      continue;
    }
    if (await page.getByTestId("roll-dice").count()) {
      await page.getByTestId("roll-dice").click({ force: true });
      await page.getByTestId("dice-fx").waitFor({ timeout: 4000 }).catch(() => {});
      await page.getByTestId("dice-fx").waitFor({ state: "hidden", timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(1800);
      continue;
    }
    if (await page.getByTestId("end-turn").count()) {
      await page.getByTestId("end-turn").click({ force: true });
      await page.waitForTimeout(450);
      continue;
    }
    await page.waitForTimeout(500);
  }
  if (!landedStock) throw new Error("did not land on a stock tile in time");
  console.log("EXPANSION SHOTS OK");
} finally {
  await browser.close();
}
