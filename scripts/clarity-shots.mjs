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
  const lotteryText = await lotteryPrompt.innerText();
  if (!lotteryText.includes("1~10") || !lotteryText.includes("40%")) {
    throw new Error(`lottery prompt incomplete: ${lotteryText}`);
  }
  await shot(page, "clarity_mobile_lottery_390x844.png");
  await page.getByTestId("lottery-prompt-skip").click();

  await page.getByTestId("player-rail-toggle").click();
  await page.getByTestId("player-rail").waitFor();

  let sawBroadcast = false;
  let sawRent = false;
  let owned = false;
  for (let step = 0; step < 160; step++) {
    if (await page.getByTestId("lottery-prompt-skip").count()) {
      await page.getByTestId("lottery-prompt-skip").click({ force: true });
      await page.waitForTimeout(150);
      continue;
    }
    if (owned && (await page.getByTestId("live-broadcast").count()) && !(await page.getByTestId("dice-fx").count())) {
      const text = await page.getByTestId("live-broadcast").innerText();
      if (!sawBroadcast) {
        await page.getByTestId("center-me").click({ force: true });
        await page.waitForTimeout(350);
        await shot(page, "clarity_mobile_board_390x844.png");
        sawBroadcast = true;
      }
      if (!sawRent && (text.includes("过路费") || text.includes("查税") || (text.includes("-¥") && text.includes("+¥")))) {
        await shot(page, "clarity_mobile_broadcast_390x844.png");
        sawRent = true;
      }
    }
    if (await page.getByTestId("buy-city").count()) {
      await page.getByTestId("buy-city").click();
      await page.waitForTimeout(250);
      continue;
    }
    if (await page.getByTestId("build-picker").count()) {
      await page.getByTestId("build-type-signature").click();
      await page.getByTestId("confirm-build").click();
      owned = true;
      await page.waitForTimeout(400);
      continue;
    }
    if (await page.getByTestId("skip-upgrade").count()) {
      await page.getByTestId("skip-upgrade").click();
      continue;
    }
    if (await page.getByTestId("skip-buy").count()) {
      await page.getByTestId("skip-buy").click();
      continue;
    }
    if (await page.getByTestId("roll-dice").count()) {
      await page.getByTestId("roll-dice").click();
      await page.waitForTimeout(1400);
      continue;
    }
    if (await page.getByTestId("end-turn").count()) {
      await page.getByTestId("end-turn").click();
      await page.waitForTimeout(450);
      continue;
    }
    if (await page.getByTestId("tile-prompt-dismiss").count()) {
      await page.getByTestId("tile-prompt-dismiss").click();
      continue;
    }
    await page.waitForTimeout(500);
    if (sawBroadcast && sawRent && owned) break;
  }

  if (!fs.existsSync(path.join(ART, "clarity_mobile_board_390x844.png"))) {
    await page.getByTestId("center-me").click();
    await page.waitForTimeout(300);
    await shot(page, "clarity_mobile_board_390x844.png");
  }
  if (!sawRent) {
    for (let step = 0; step < 80 && !sawRent; step++) {
      if (await page.getByTestId("live-broadcast").count()) {
        const text = await page.getByTestId("live-broadcast").innerText();
        if ((text.includes("过路费") || text.includes("查税") || text.includes("-¥")) && !(await page.getByTestId("dice-fx").count())) {
          await shot(page, "clarity_mobile_broadcast_390x844.png");
          sawRent = true;
          break;
        }
      }
      if (await page.getByTestId("lottery-prompt-skip").count()) {
        await page.getByTestId("lottery-prompt-skip").click();
        continue;
      }
      if (await page.getByTestId("skip-upgrade").count()) {
        await page.getByTestId("skip-upgrade").click();
        continue;
      }
      if (await page.getByTestId("roll-dice").count()) {
        await page.getByTestId("roll-dice").click();
        await page.waitForTimeout(1400);
        continue;
      }
      if (await page.getByTestId("end-turn").count()) {
        await page.getByTestId("end-turn").click();
        await page.waitForTimeout(400);
        continue;
      }
      if (await page.getByTestId("buy-city").count()) {
        await page.getByTestId("buy-city").click();
        continue;
      }
      if (await page.getByTestId("confirm-build").count()) {
        await page.getByTestId("confirm-build").click();
        continue;
      }
      await page.waitForTimeout(500);
    }
  }
  if (!fs.existsSync(path.join(ART, "clarity_mobile_broadcast_390x844.png"))) {
    throw new Error("missing rent/card broadcast screenshot");
  }
  if (!fs.existsSync(path.join(ART, "clarity_mobile_lottery_390x844.png"))) {
    throw new Error("missing lottery screenshot");
  }
  console.log("CLARITY SHOTS OK", { sawBroadcast, sawRent, owned });
} finally {
  await browser.close();
}
