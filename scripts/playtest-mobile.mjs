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
    await page.waitForTimeout(150);
  }
  await page.getByTestId("start-game").click();
  await page.getByTestId("game-root").waitFor({ timeout: 15000 });
  await page.waitForTimeout(1800);

  const cities = await page.getByTestId("board-city-list").innerText();
  for (const city of ["保定", "杭州", "大连", "牡丹江", "桂林"]) {
    if (!cities.includes(city)) throw new Error(`missing city ${city}`);
  }
  if (cities.includes("丽江")) throw new Error("丽江 still on board");

  await page.getByTestId("asset-strip").waitFor();
  const assets = await page.getByTestId("asset-strip").innerText();
  if (!assets.includes("现金") || !assets.includes("房产")) throw new Error(`asset strip incomplete: ${assets}`);
  await shot(page, "mobile_board_asset_strip_390x844.png");

  const toggle = page.getByTestId("overview-toggle");
  if ((await toggle.innerText()) === "跟随视角") {
    await toggle.click();
    await page.waitForTimeout(2200);
  }
  await shot(page, "mobile_follow_camera_390x844.png");

  await page.getByTestId("open-cards").click();
  await page.getByTestId("cards-panel").waitFor();
  const cardsTitle = await page.getByTestId("cards-panel").innerText();
  if (!cardsTitle.includes("机会卡")) throw new Error("cards drawer not renamed");
  if (cardsTitle.includes("阴人坏卡")) throw new Error("old card name still present");
  await shot(page, "mobile_chance_cards_390x844.png");
  await page.getByTestId("close-panel").click();

  let built = false;
  for (let step = 0; step < 70 && !built; step++) {
    if (await page.getByTestId("dice-fx").count()) {
      await shot(page, "mobile_dice_fx_390x844.png");
    }
    if (await page.getByTestId("buy-city").count()) {
      await page.getByTestId("buy-city").click();
      await page.getByTestId("build-picker").waitFor({ timeout: 8000 });
      const picker = await page.getByTestId("build-picker").innerText();
      if (!picker.includes("建造")) throw new Error(`picker missing cost: ${picker}`);
      if (picker.includes("过路费最稳且最高")) throw new Error("picker still using long descriptions");
      await shot(page, "mobile_property_picker_390x844.png");
      await page.getByTestId("build-type-signature").click();
      await page.getByTestId("confirm-build").click();
      built = true;
      break;
    }
    if (await page.getByTestId("skip-buy").count()) {
      await page.getByTestId("skip-buy").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (await page.getByTestId("skip-build").count()) {
      await page.getByTestId("skip-build").click();
      continue;
    }
    if (await page.getByTestId("roll-dice").count()) {
      await page.getByTestId("roll-dice").click();
      const fx = page.getByTestId("dice-fx");
      await fx.waitFor({ timeout: 4000 });
      await page.waitForTimeout(180);
      const box = await fx.boundingBox();
      if (!box || box.width < 80 || box.y < 80) throw new Error(`dice fx not framed: ${JSON.stringify(box)}`);
      await shot(page, "mobile_dice_fx_390x844.png");
      await page.waitForTimeout(1500);
      continue;
    }
    if (await page.getByTestId("end-turn").count()) {
      await page.getByTestId("end-turn").click();
      await page.waitForTimeout(500);
      continue;
    }
    if (await page.getByTestId("tile-prompt-dismiss").count()) {
      await page.getByTestId("tile-prompt-dismiss").click();
      continue;
    }
    await page.waitForTimeout(700);
  }
  if (!built) throw new Error("did not reach property picker");
  if (!fs.existsSync(path.join(ART, "mobile_dice_fx_390x844.png"))) {
    throw new Error("dice fx screenshot missing");
  }

  if (errors.length) throw new Error(errors.join("\n"));
  console.log("PLAYTEST SHOTS OK");
} finally {
  await browser.close();
}
