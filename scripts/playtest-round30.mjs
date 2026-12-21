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

async function info(page) {
  return page.evaluate(() => {
    const overlay = document.querySelector("[data-testid=special-fx-overlay]");
    const prompt = document.querySelector("[data-testid=lottery-round-prompt]");
    const promptStyle = prompt ? getComputedStyle(prompt) : null;
    const promptBox = prompt?.getBoundingClientRect();
    return {
      round: document.querySelector("[data-testid=round-label]")?.textContent ?? "",
      hint: document.querySelector("[data-testid=turn-hint]")?.textContent ?? "",
      overlay: overlay?.getAttribute("data-fx-kind") ?? null,
      confirm: Boolean(document.querySelector("[data-testid=fx-confirm]")),
      lotteryVisible: Boolean(
        prompt && promptStyle && promptStyle.visibility !== "hidden" && promptStyle.display !== "none" && promptBox && promptBox.width > 0,
      ),
      roll: Boolean(document.querySelector("[data-testid=roll-dice]")),
      end: Boolean(document.querySelector("[data-testid=end-turn]")),
      buy: Boolean(document.querySelector("[data-testid=buy-city]")),
      skipBuy: Boolean(document.querySelector("[data-testid=skip-buy]")),
      upgrade: Boolean(document.querySelector("[data-testid=skip-upgrade]")),
      build: Boolean(document.querySelector("[data-testid=build-picker]")),
      rail: Boolean(document.querySelector("[data-testid=rail-transfer-stay]")),
      sports: Boolean(document.querySelector("[data-testid=sports-pick-a]")),
      stock: Boolean(document.querySelector("[data-testid=stock-confirm]")),
      tiles: document.querySelector("[data-testid=pixel-board]")?.getAttribute("data-active-tiles")?.split(",").length ?? 0,
    };
  });
}

async function visible(page, id) {
  const loc = page.getByTestId(id);
  return (await loc.count()) > 0 && (await loc.first().isVisible().catch(() => false));
}

async function clickIf(page, id) {
  if (!(await visible(page, id))) return false;
  await page.getByTestId(id).first().click({ force: true, timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(120);
  return true;
}

async function clickPoint(page, testId) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} has no layout box`);
  const top = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.className ?? "";
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  return { box, top };
}

async function act(page) {
  if (await clickIf(page, "fx-confirm")) return "confirm";
  if (await visible(page, "dice-fx")) {
    await page.waitForTimeout(350);
    return "dice";
  }
  if (await clickIf(page, "lottery-prompt-skip")) return "lottery";
  if (await clickIf(page, "sports-pick-a")) return "sports";
  if (await clickIf(page, "stock-confirm")) return "stock";
  if (await visible(page, "buy-city")) {
    const text = await page.getByTestId("buy-prompt").innerText().catch(() => "");
    if (/北京南站|上海虹桥|高铁/.test(text)) {
      await page.getByTestId("buy-city").click({ force: true, timeout: 4000 }).catch(() => {});
      return "buy-rail";
    }
    await clickIf(page, "skip-buy");
    return "skip-buy";
  }
  if (await clickIf(page, "skip-upgrade")) return "skip-upgrade";
  if (await clickIf(page, "skip-build")) return "skip-build";
  if (await clickIf(page, "rail-transfer-stay")) return "rail";
  const commerce = page.locator("[data-testid^=commerce-pick-]").first();
  if ((await commerce.count()) && (await commerce.isVisible().catch(() => false))) {
    await commerce.click({ force: true, timeout: 4000 }).catch(() => {});
    return "commerce";
  }
  if (await clickIf(page, "roll-dice")) {
    await page.waitForTimeout(700);
    return "roll";
  }
  if (await clickIf(page, "end-turn")) return "end";
  return "wait";
}

async function driveUntil(pages, predicate, timeoutMs, label) {
  const start = Date.now();
  let stuck = 0;
  while (Date.now() - start < timeoutMs) {
    const snaps = [];
    for (const page of pages) snaps.push(await info(page));
    if (predicate(snaps)) return snaps;
    let acted = false;
    for (const page of pages) {
      const result = await act(page);
      if (result !== "wait") acted = true;
    }
    if (!acted) {
      stuck += 1;
      if (stuck > 40) throw new Error(`${label} stuck: ${JSON.stringify(snaps)}`);
      await pages[0].waitForTimeout(300);
    } else stuck = 0;
  }
  throw new Error(`${label} timed out`);
}

async function openTwoHuman(browser) {
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  await a.goto(`${BASE}/?dafuwengTest=1`, { waitUntil: "networkidle" });
  await a.getByTestId("nickname-input").fill("小猪猪");
  await a.getByTestId("create-room").click();
  await a.getByTestId("room-lobby").waitFor();
  const code = (await a.getByTestId("room-code").innerText()).trim();
  await b.goto(`${BASE}/?dafuwengTest=1&room=${code}`, { waitUntil: "networkidle" });
  await b.getByTestId("nickname-input").fill("招财进宝");
  if (await b.getByTestId("room-code-input").count()) await b.getByTestId("room-code-input").fill(code);
  await b.getByTestId("join-room").click();
  await b.getByTestId("room-lobby").waitFor();
  await a.getByTestId("start-game").click();
  await a.getByTestId("game-root").waitFor({ timeout: 15000 });
  await b.getByTestId("game-root").waitFor({ timeout: 15000 });
  return { pages: [a, b], close: async () => { await ctxA.close(); await ctxB.close(); } };
}

async function openHumanBot(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?dafuwengTest=1`, { waitUntil: "networkidle" });
  await page.getByTestId("nickname-input").fill("小猪猪");
  await page.getByTestId("create-room").click();
  await page.getByTestId("room-lobby").waitFor();
  await page.getByTestId("add-bot").click();
  await page.getByTestId("start-game").click();
  await page.getByTestId("game-root").waitFor({ timeout: 15000 });
  return { pages: [page], close: async () => { await ctx.close(); } };
}

async function runScenario(browser, opener, tag) {
  const session = await opener(browser);
  const { pages } = session;
  const lead = pages[0];
  await lead.waitForTimeout(600);
  await lead.evaluate(() => window.__dafuwengEmit?.("debugPrepareRound", { round: 29 }));
  await lead.waitForTimeout(400);
  const roundOf = (snap) => Number((snap.round.match(/\d+/) || ["0"])[0]);

  await driveUntil(pages, (snaps) => roundOf(snaps[0]) >= 30, 90000, `${tag} reach round 30`);
  let snaps = await Promise.all(pages.map(info));
  console.log(`${tag} round30`, JSON.stringify(snaps));
  await shot(lead, `round30_${tag}_enter.png`);

  // Leave the lottery overlay up and confirm it auto-releases, then the current player can act.
  const current = snaps.find((s) => s.roll || s.lotteryVisible || s.confirm || s.hint.includes("轮到你了")) ?? snaps[0];
  if (snaps.some((s) => s.overlay === "lotteryDraw")) {
    await lead.waitForTimeout(8500);
    snaps = await Promise.all(pages.map(info));
    if (snaps.some((s) => s.overlay === "lotteryDraw")) {
      throw new Error(`${tag}: lottery overlay stayed blocking after auto-release`);
    }
  }
  const actor = pages[snaps.findIndex((s) => s.hint.includes("轮到你了") || s.roll || s.lotteryVisible)] ?? lead;
  const actorSnap = await info(actor);
  if (!(actorSnap.lotteryVisible || actorSnap.roll || actorSnap.confirm)) {
    throw new Error(`${tag}: round 30 current player has no lottery/roll UI: ${JSON.stringify(actorSnap)}`);
  }
  if (actorSnap.lotteryVisible) {
    const hit = await clickPoint(actor, "lottery-prompt-skip");
    if (!String(hit.top).includes("lottery-prompt-skip")) {
      throw new Error(`${tag}: lottery skip covered by ${hit.top}`);
    }
    await actor.getByTestId("lottery-prompt-skip").click();
    await actor.getByTestId("lottery-round-prompt").waitFor({ state: "hidden", timeout: 8000 });
  }
  await actor.getByTestId("roll-dice").waitFor({ timeout: 8000 });
  const rollHit = await clickPoint(actor, "roll-dice");
  if (!String(rollHit.top).includes("roll-dice")) throw new Error(`${tag}: roll button covered by ${rollHit.top}`);
  await shot(actor, `round30_${tag}_action.png`);

  // Buy 北京南站 if the current player can be forced onto it.
  await actor.evaluate(() => window.__dafuwengEmit?.("debugLandTile", { tileId: 5 }));
  await actor.waitForTimeout(1200);
  await driveUntil(pages, (now) => now.some((s) => s.buy || s.upgrade || s.end || s.rail), 15000, `${tag} rail landing`);
  await shot(actor, `round30_${tag}_rail.png`);

  await driveUntil(pages, (now) => roundOf(now[0]) >= 31, 90000, `${tag} reach round 31`);
  snaps = await Promise.all(pages.map(info));
  if (snaps[0].tiles !== 42) throw new Error(`${tag}: round 31 must expand to 42 tiles, got ${snaps[0].tiles}`);
  await shot(lead, `round31_${tag}_expand.png`);
  if (snaps.some((s) => s.overlay === "commerceEvent")) {
    await lead.waitForTimeout(8500);
    snaps = await Promise.all(pages.map(info));
    if (snaps.some((s) => s.overlay === "commerceEvent" && s.confirm)) {
      // Expansion overlay must auto-release so round 31 remains playable.
      throw new Error(`${tag}: map expansion overlay stayed blocking after auto-release`);
    }
  }
  await driveUntil(
    pages,
    (now) => now.some((s) => s.roll || s.lotteryVisible || s.end || s.buy),
    20000,
    `${tag} round 31 action UI`,
  );
  await shot(lead, `round31_${tag}_action.png`);

  await driveUntil(pages, (now) => roundOf(now[0]) >= 32, 90000, `${tag} reach round 32`);
  snaps = await Promise.all(pages.map(info));
  if (snaps[0].tiles !== 42) throw new Error(`${tag}: round 32 must keep 42 tiles`);
  await driveUntil(pages, (now) => now.some((s) => s.roll || s.end || s.buy), 20000, `${tag} round 32 action UI`);
  await shot(lead, `round32_${tag}_action.png`);
  await session.close();
  console.log(`${tag} playtest passed`);
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"],
});

try {
  await runScenario(browser, openTwoHuman, "hh_390x844");
  await runScenario(browser, openHumanBot, "hb_390x844");
} finally {
  await browser.close();
}
