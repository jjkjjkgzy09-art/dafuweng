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

  const lotteryPrompt = page.getByTestId("lottery-round-prompt");
  if (await lotteryPrompt.count()) throw new Error("round 1 should not prompt lottery buys");
  await page.getByTestId("open-lottery").click();
  await page.getByTestId("lottery-panel").waitFor();
  const lotteryText = await page.getByTestId("lottery-panel").innerText();
  if (!lotteryText.includes("逢第 3/6/9") || !lotteryText.includes("40%")) {
    throw new Error(`lottery drawer missing 3/6/9 / 40% copy: ${lotteryText}`);
  }
  await shot(page, "garden_mobile_lottery_prompt_390x844.png");
  await page.getByTestId("close-panel").click();
  await page.getByTestId("lottery-panel").waitFor({ state: "hidden" });

  const cities = await page.getByTestId("board-city-list").innerText();
  for (const city of ["保定", "杭州", "大连", "牡丹江", "桂林", "威海", "多伦多", "东京", "纽约", "墨尔本"]) {
    if (!cities.includes(city)) throw new Error(`missing city ${city}`);
  }
  if (cities.includes("丽江")) throw new Error("丽江 still on board");

  await page.getByTestId("asset-strip").waitFor();
  const assets = await page.getByTestId("asset-strip").innerText();
  if (!assets.includes("现金") || !assets.includes("房产")) throw new Error(`asset strip incomplete: ${assets}`);
  if (!assets.includes("第") || !assets.includes("轮")) throw new Error(`round missing from asset strip: ${assets}`);
  if (await page.locator(".topbar").count()) {
    const topbarVisible = await page.locator(".topbar").evaluate((el) => getComputedStyle(el).display !== "none");
    if (topbarVisible) throw new Error("bulky topbar still visible");
  }
  const zoomBox = await page.getByTestId("camera-controls").boundingBox();
  const inspectCount = await page.getByTestId("tile-inspect").count();
  if (inspectCount) throw new Error("tile inspect should stay hidden until a tile is tapped");
  if (!zoomBox || zoomBox.x > 24) throw new Error(`zoom controls not on bottom-left: ${JSON.stringify(zoomBox)}`);
  await shot(page, "mobile_board_asset_strip_390x844.png");
  await shot(page, "polish_mobile_fullboard_390x844.png");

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
  await tapTile(17);
  await page.getByTestId("tile-inspect").waitFor({ timeout: 4000 });
  const tileCard = await page.getByTestId("tile-inspect").innerText();
  if (!tileCard.includes("上海虹桥站") && !tileCard.includes("高铁")) {
    throw new Error(`tile info card incomplete: ${tileCard}`);
  }
  await shot(page, "garden_mobile_tile_info_390x844.png");
  await page.getByTestId("tile-inspect-dismiss").click();

  const readCam = async () =>
    canvas.evaluate((el) => ({
      x: Number(el.dataset.camX),
      y: Number(el.dataset.camY),
      zoom: Number(el.dataset.camZoom),
    }));
  const box = await canvas.boundingBox();
  if (!box) throw new Error("pixel board missing box");
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const beforePan = await readCam();
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 90, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  const afterUp = await readCam();
  if (!(afterUp.y > beforePan.y + 8)) {
    throw new Error(`vertical pan up did not change offsetY: ${JSON.stringify({ beforePan, afterUp })}`);
  }
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy + 90, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  const afterDown = await readCam();
  if (!(afterDown.y < afterUp.y - 8)) {
    throw new Error(`vertical pan down did not change offsetY: ${JSON.stringify({ afterUp, afterDown })}`);
  }
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 80, cy, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  const afterLeft = await readCam();
  if (!(Math.abs(afterLeft.x - afterDown.x) > 8)) {
    throw new Error(`horizontal pan did not change offsetX: ${JSON.stringify({ afterDown, afterLeft })}`);
  }
  await page.getByTestId("fit-board").click();
  await page.waitForTimeout(200);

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
  const cardsClose = await page.getByTestId("close-panel").boundingBox();
  if (!cardsClose || cardsClose.y < 0 || cardsClose.y > 820) {
    throw new Error(`cards close button off-screen: ${JSON.stringify(cardsClose)}`);
  }
  await page.getByTestId("close-panel").click();
  await page.getByTestId("cards-panel").waitFor({ state: "hidden" });
  if (await page.getByTestId("sheet-backdrop").count()) throw new Error("cards backdrop stuck after close");

  await page.getByTestId("open-assets").click();
  await page.getByTestId("assets-panel").waitFor();
  const assetsClose = await page.getByTestId("close-panel").boundingBox();
  if (!assetsClose || assetsClose.height < 28) throw new Error(`assets close not tappable: ${JSON.stringify(assetsClose)}`);
  await page.getByTestId("close-panel").click();
  await page.getByTestId("assets-panel").waitFor({ state: "hidden" });
  if (await page.getByTestId("sheet-backdrop").count()) throw new Error("assets backdrop stuck after close");
  if (await page.getByTestId("assets-panel").count()) throw new Error("assets drawer stuck open");

  await page.getByTestId("open-cards").click();
  await page.getByTestId("cards-panel").waitFor();
  await page.getByTestId("sheet-backdrop").click({ position: { x: 20, y: 120 } });
  await page.getByTestId("cards-panel").waitFor({ state: "hidden" });
  if (await page.getByTestId("open-assets").count() === 0) throw new Error("board controls missing after 黑市/机会卡 close");
  if (await page.getByTestId("pixel-board").count() === 0) throw new Error("board missing after drawer close");

  let built = false;
  for (let step = 0; step < 110 && !built; step++) {
    if (await page.getByTestId("dice-fx").count()) {
      await shot(page, "mobile_dice_fx_390x844.png");
    }
    if (await page.getByTestId("buy-city").count()) {
      const buyText = await page.getByTestId("buy-prompt").innerText();
      await page.getByTestId("buy-city").click();
      if (buyText.includes("站")) {
        await page.waitForTimeout(400);
        continue;
      }
      await page.getByTestId("build-picker").waitFor({ timeout: 8000 });
      const picker = await page.getByTestId("build-picker").innerText();
      if (!picker.includes("建造")) throw new Error(`picker missing cost: ${picker}`);
      if (picker.includes("过路费最稳且最高")) throw new Error("picker still using long descriptions");
      await shot(page, "mobile_property_picker_390x844.png");
      await shot(page, "polish_mobile_picker_390x844.png");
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
    if (await page.getByTestId("skip-upgrade").count()) {
      await page.getByTestId("skip-upgrade").click();
      continue;
    }
    if (await page.getByTestId("lottery-prompt-skip").count()) {
      await page.getByTestId("lottery-prompt-skip").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (await page.getByTestId("stock-panel").count()) {
      await page.getByTestId("close-panel").click();
      await page.waitForTimeout(200);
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
    if (await page.getByTestId("tile-prompt").count()) {
      const prompt = await page.getByTestId("tile-prompt").innerText();
      if (prompt.includes("黑市")) {
        await page.getByTestId("open-assets").click();
        await page.getByTestId("assets-panel").waitFor();
        await page.getByTestId("close-panel").click();
        await page.getByTestId("assets-panel").waitFor({ state: "hidden" });
        if (await page.getByTestId("sheet-backdrop").count()) throw new Error("stuck overlay after 黑市 -> 资产 -> close");
        if (await page.getByTestId("tile-prompt").count()) {
          await page.getByTestId("tile-prompt-dismiss").click();
        }
        if (await page.getByTestId("end-turn").count() === 0 && await page.getByTestId("roll-dice").count() === 0) {
          throw new Error("could not return to board actions after 黑市/资产");
        }
        continue;
      }
      await page.getByTestId("tile-prompt-dismiss").click();
      continue;
    }
    await page.waitForTimeout(700);
  }
  if (!built) throw new Error("did not reach property picker");

  let upgradeShot = false;
  for (let step = 0; step < 120 && !upgradeShot; step++) {
    if (await page.getByTestId("lottery-prompt-skip").count()) {
      await page.getByTestId("lottery-prompt-skip").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (await page.getByTestId("stock-panel").count()) {
      await page.getByTestId("close-panel").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (await page.getByTestId("upgrade-property").count()) {
      throw new Error("remote 升级房产 button should not appear unless standing on own tile");
    }
    if (await page.getByTestId("upgrade-home-prompt").count() || (await page.getByTestId("end-turn").count())) {
      if (await page.getByTestId("upgrade-home-prompt").count()) {
        const hint = await page.getByTestId("turn-hint").innerText();
        if (!hint.includes("升级") && !(await page.getByTestId("upgrade-home-prompt").innerText()).includes("升级")) {
          throw new Error(`upgrade hint missing: ${hint}`);
        }
      }
      await page.getByTestId("fit-board").click();
      await page.waitForTimeout(300);
      await shot(page, "garden_mobile_fullboard_390x844.png");
      upgradeShot = true;
      break;
    }
    if (await page.getByTestId("buy-city").count()) {
      await page.getByTestId("buy-city").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (await page.getByTestId("build-picker").count()) {
      await page.getByTestId("skip-build").click({ timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(300);
      continue;
    }
    if (await page.getByTestId("roll-dice").count()) {
      await page.getByTestId("roll-dice").click();
      await page.waitForTimeout(1600);
      continue;
    }
    if (await page.getByTestId("skip-upgrade").count()) {
      await page.getByTestId("skip-upgrade").click();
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
    await page.waitForTimeout(600);
  }
  if (!upgradeShot) throw new Error("did not reach a post-build turn after buying property");
  if (!fs.existsSync(path.join(ART, "mobile_dice_fx_390x844.png"))) {
    throw new Error("dice fx screenshot missing");
  }

  await page.getByTestId("center-me").click();
  await page.waitForTimeout(400);
  await page.getByTestId("zoom-in").click();
  await page.waitForTimeout(250);
  const zoomedBefore = await readCam();
  const zbox = await canvas.boundingBox();
  if (!zbox) throw new Error("pixel board missing after zoom");
  await page.mouse.move(zbox.x + zbox.width / 2, zbox.y + zbox.height / 2);
  await page.mouse.down();
  await page.mouse.move(zbox.x + zbox.width / 2, zbox.y + zbox.height / 2 - 70, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  const zoomedAfter = await readCam();
  if (!(Math.abs(zoomedAfter.y - zoomedBefore.y) > 6)) {
    throw new Error(`zoomed vertical pan did not change offsetY: ${JSON.stringify({ zoomedBefore, zoomedAfter })}`);
  }
  await shot(page, "polish_mobile_zoomed_hop_390x844.png");

  if (errors.length) throw new Error(errors.join("\n"));
  console.log("PLAYTEST SHOTS OK");
} finally {
  await browser.close();
}
