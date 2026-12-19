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

async function startGame(page) {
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
  await page.getByTestId("pixel-board").waitFor();
  await page.waitForTimeout(900);
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox"],
});

try {
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  const m = await mobile.newPage();
  const errors = [];
  m.on("pageerror", (err) => errors.push(err.message));
  await startGame(m);
  if (await m.getByTestId("lottery-prompt-skip").count()) {
    await m.getByTestId("lottery-prompt-skip").click();
  }

  const cities = await m.getByTestId("board-city-list").innerText();
  for (const city of ["保定", "杭州", "大连", "牡丹江"]) {
    if (!cities.includes(city)) throw new Error(`missing city ${city}`);
  }
  const assets = await m.getByTestId("asset-strip").innerText();
  if (!assets.includes("现金") || !assets.includes("房产")) throw new Error(`asset strip incomplete: ${assets}`);

  await m.waitForTimeout(3000);
  await m.getByTestId("fit-board").click();
  await m.waitForTimeout(400);
  await shot(m, "stardew_mobile_fullboard_390x844.png");

  let pickerShot = false;
  let diceShot = false;
  for (let step = 0; step < 80 && !(pickerShot && diceShot); step++) {
    if (await m.getByTestId("dice-fx").count()) {
      await m.waitForTimeout(120);
      await shot(m, "stardew_mobile_dice_fx_390x844.png");
      diceShot = true;
      await m.waitForTimeout(1400);
      continue;
    }
    if (await m.getByTestId("buy-city").count()) {
      await m.getByTestId("buy-city").click();
      await m.getByTestId("build-picker").waitFor({ timeout: 8000 });
      const picker = await m.getByTestId("build-picker").innerText();
      if (!picker.includes("建造")) throw new Error(`picker missing cost: ${picker}`);
      if (!(await m.getByTestId("build-preview").count())) throw new Error("missing build preview");
      const preview = await m.getByTestId("build-preview").innerText();
      if (preview.length < 8) throw new Error(`preview too short: ${preview}`);
      await m.getByTestId("build-type-resort").click();
      const resortPreview = await m.getByTestId("build-preview").innerText();
      if (!resortPreview.includes("留宿") && !resortPreview.includes("跳过")) {
        throw new Error(`resort preview missing effect: ${resortPreview}`);
      }
      await m.getByTestId("build-type-signature").click();
      await shot(m, "stardew_mobile_property_picker_390x844.png");
      pickerShot = true;
      await m.getByTestId("confirm-build").click();
      await m.waitForTimeout(400);
      await m.getByTestId("center-me").click();
      await m.waitForTimeout(900);
      await m.getByTestId("zoom-in").click();
      await m.waitForTimeout(500);
      await shot(m, "stardew_mobile_zoomed_390x844.png");
      continue;
    }
    if (await m.getByTestId("skip-buy").count()) {
      await m.getByTestId("skip-buy").click();
      await m.waitForTimeout(250);
      continue;
    }
    if (await m.getByTestId("skip-build").count()) {
      await m.getByTestId("skip-build").click();
      continue;
    }
    if (await m.getByTestId("lottery-prompt-skip").count()) {
      await m.getByTestId("lottery-prompt-skip").click();
      continue;
    }
    if (await m.getByTestId("roll-dice").count()) {
      await m.getByTestId("roll-dice").click();
      try {
        await m.getByTestId("dice-fx").waitFor({ timeout: 4000 });
      } catch {
        // bot turns may delay our next roll
      }
      continue;
    }
    if (await m.getByTestId("end-turn").count()) {
      await m.getByTestId("end-turn").click();
      await m.waitForTimeout(400);
      continue;
    }
    if (await m.getByTestId("tile-prompt-dismiss").count()) {
      await m.getByTestId("tile-prompt-dismiss").click();
      continue;
    }
    await m.waitForTimeout(600);
  }
  if (!pickerShot) throw new Error("did not reach property picker");
  if (!diceShot) throw new Error("did not capture dice fx");
  if (!fs.existsSync(path.join(ART, "stardew_mobile_zoomed_390x844.png"))) {
    throw new Error("zoomed screenshot missing");
  }

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const d = await desktop.newPage();
  d.on("pageerror", (err) => errors.push(err.message));
  await startGame(d);
  if (await d.getByTestId("lottery-prompt-skip").count()) {
    await d.getByTestId("lottery-prompt-skip").click();
  }
  await d.waitForTimeout(3000);
  await d.getByTestId("fit-board").click();
  await d.waitForTimeout(500);
  await shot(d, "stardew_desktop_board_1280x800.png");

  if (errors.length) throw new Error(errors.join("\n"));
  console.log("STARDEW SHOTS OK");
} finally {
  await browser.close();
}
