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

async function dismissIfPresent(page) {
  const confirm = page.getByTestId("fx-confirm");
  if (await confirm.count()) {
    await confirm.click({ force: true });
    await page.waitForTimeout(200);
  }
}

async function waitSportsModal(page) {
  await page.getByTestId("sports-bet-modal").waitFor({ timeout: 20000 });
  const overlay = page.getByTestId("special-fx-overlay");
  if (await overlay.count()) {
    const kind = await overlay.getAttribute("data-fx-kind");
    if (kind === "sportsBet") throw new Error("sports betting must not be covered by an empty fx overlay");
  }
}

async function pickTeam(page, side = "a") {
  const btn = page.getByTestId(side === "b" ? "sports-pick-b" : "sports-pick-a");
  await btn.waitFor({ timeout: 15000 });
  await btn.click();
}

async function runViewport(browser, viewport, tag) {
  const ctxA = await browser.newContext({
    viewport,
    isMobile: viewport.width <= 430,
    hasTouch: viewport.width <= 430,
    deviceScaleFactor: viewport.width <= 430 ? 2 : 1,
  });
  const ctxB = await browser.newContext({
    viewport,
    isMobile: viewport.width <= 430,
    hasTouch: viewport.width <= 430,
    deviceScaleFactor: viewport.width <= 430 ? 2 : 1,
  });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  const errors = [];
  a.on("pageerror", (err) => errors.push(`A ${err.message}`));
  b.on("pageerror", (err) => errors.push(`B ${err.message}`));

  await a.goto(`${BASE}/?dafuwengTest=1`, { waitUntil: "networkidle" });
  await a.getByTestId("nickname-input").fill("体彩真人甲");
  await a.getByTestId("create-room").click();
  await a.getByTestId("room-lobby").waitFor();
  const code = (await a.getByTestId("room-code").innerText()).trim();

  await b.goto(`${BASE}/?dafuwengTest=1&room=${code}`, { waitUntil: "networkidle" });
  await b.getByTestId("nickname-input").fill("体彩真人乙");
  const codeInput = b.getByTestId("room-code-input");
  if (await codeInput.count()) await codeInput.fill(code);
  await b.getByTestId("join-room").click();
  await b.getByTestId("room-lobby").waitFor();

  await a.getByTestId("start-game").click();
  await a.getByTestId("game-root").waitFor({ timeout: 15000 });
  await b.getByTestId("game-root").waitFor({ timeout: 15000 });
  await a.waitForTimeout(800);

  const lotteryA = a.getByTestId("lottery-prompt-skip");
  if (await lotteryA.count()) await lotteryA.click();
  const lotteryB = b.getByTestId("lottery-prompt-skip");
  if (await lotteryB.count()) await lotteryB.click();

  await a.getByTestId("roll-dice").waitFor({ timeout: 15000 });
  await a.evaluate(() => window.__dafuwengEmit?.("debugLandSports"));
  await waitSportsModal(a);
  await waitSportsModal(b);
  await a.getByTestId("dice-fx").waitFor({ state: "hidden", timeout: 8000 }).catch(() => {});
  const pickBox = await a.getByTestId("sports-pick-a").boundingBox();
  if (!pickBox) throw new Error(`${tag}: sports pick button has no layout box`);
  const top = await a.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el?.closest("[data-testid]")?.getAttribute("data-testid") ?? el?.className ?? "";
  }, { x: pickBox.x + pickBox.width / 2, y: pickBox.y + pickBox.height / 2 });
  if (!String(top).includes("sports-pick")) {
    throw new Error(`${tag}: sports pick button is covered by ${top}`);
  }
  await shot(a, `sports_${tag}_pick_a.png`);
  await shot(b, `sports_${tag}_pick_b.png`);

  const pickVisibleA = await a.getByTestId("sports-pick-a").isVisible();
  const pickVisibleB = await b.getByTestId("sports-pick-a").isVisible();
  if (!pickVisibleA || !pickVisibleB) throw new Error(`${tag}: both humans must see team pick buttons`);

  await pickTeam(a, "a");
  await a.waitForTimeout(400);
  if (await a.getByTestId("sports-bet-result").count()) {
    throw new Error(`${tag}: betting resolved before the second human picked`);
  }
  await b.getByTestId("sports-bet-modal").waitFor();
  if (!(await b.getByTestId("sports-pick-b").isVisible())) {
    throw new Error(`${tag}: second human lost the pick buttons after the first pick`);
  }

  await pickTeam(b, "b");
  await a.getByTestId("sports-bet-result").waitFor({ timeout: 10000 });
  await b.getByTestId("sports-bet-result").waitFor({ timeout: 10000 });
  await shot(a, `sports_${tag}_result.png`);

  await a.getByTestId("sports-bet-modal").waitFor({ state: "hidden", timeout: 15000 });
  await b.getByTestId("sports-bet-modal").waitFor({ state: "hidden", timeout: 15000 });
  await dismissIfPresent(a);

  const endTurn = a.getByTestId("end-turn");
  await endTurn.waitFor({ timeout: 10000 });
  await endTurn.click();
  await a.waitForTimeout(600);
  const hint = await a.getByTestId("turn-hint").innerText();
  if (hint.includes("体彩竞猜进行中") || hint.includes("开奖结果展示中")) {
    throw new Error(`${tag}: turn did not continue after sports settlement: ${hint}`);
  }
  await shot(a, `sports_${tag}_after_turn.png`);

  if (errors.length) throw new Error(errors.join("\n"));
  await ctxA.close();
  await ctxB.close();
  console.log(`${tag} sports betting playtest passed`);
}

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"],
});

try {
  await runViewport(browser, { width: 390, height: 844 }, "mobile_390x844");
  await runViewport(browser, { width: 1280, height: 800 }, "desktop_1280x800");
} finally {
  await browser.close();
}
