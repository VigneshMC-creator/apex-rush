import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const url = process.env.GAME_URL || "http://127.0.0.1:4173/";
const dir = process.env.QA_DIR || "qa-results";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.setDefaultTimeout(45000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.error(m.text().slice(0, 170));
    }
  });
  let loaded = false;
  page.on("response", (r) => {
    if (r.url().endsWith(".glb") && r.ok()) loaded = true;
  });
  const ready = async () => {
    await page.waitForSelector("canvas");
    await page.waitForSelector(".loading-drive", { state: "hidden" });
    await page.waitForFunction(() => window.stats?.frame > 10);
    await page.waitForTimeout(900);
  };
  const shot = (name) =>
    page.screenshot({ path: dir + "/" + name + ".jpg", quality: 94 });
  const key = page.keyboard,
    menu = () => page.locator(".mobile-menu").click();
  const select = (label, v) =>
    page.getByLabel(label, { exact: true }).selectOption(v);
  const sample = async (label) =>
    console.log(
      label,
      await page.evaluate(async () => {
        if (document.hidden) throw Error("Background benchmark");
        const frames = [],
          snapshots = [];
        let last = performance.now(),
          start = last;
        while (last - start < 10000) {
          await new Promise(requestAnimationFrame);
          const t = performance.now();
          frames.push(t - last);
          last = t;
          if (window.stats && snapshots.at(-1)?.frame !== window.stats.frame)
            snapshots.push(window.stats);
        }
        frames.sort((a, b) => a - b);
        return {
          fps: (frames.length * 1000) / (last - start),
          p95: frames[Math.floor(0.95 * frames.length)],
          max: frames.at(-1),
          heapMB: performance.memory?.usedJSHeapSize / 1e6,
          last: snapshots.at(-1),
          calls: snapshots.map((s) => s.calls),
        };
      }),
    );
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer)
        window.startAudio = {
          duration: this.buffer.duration,
          state: this.context.state,
          signal: this.buffer.getChannelData(0).some((v) => Math.abs(v) > 0.08),
        };
      return start.apply(this, args);
    };
  });
  await page.addInitScript(() => {
    window.loadingProgressValues = [];
    const record = () => {
      const progress = document.querySelector(
        '[role="progressbar"][aria-label="Loading game"]',
      );
      if (!progress) return;
      const value = Number(progress.getAttribute("aria-valuenow"));
      if (
        Number.isInteger(value) &&
        window.loadingProgressValues.at(-1) !== value
      )
        window.loadingProgressValues.push(value);
    };
    new MutationObserver(record).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-valuenow"],
    });
    record();
  });
  await page.goto(url);
  await page.waitForSelector("canvas");
  await page.waitForSelector(".loading-drive", { state: "hidden" });
  const progressValues = await page.evaluate(
    () => window.loadingProgressValues,
  );
  const initialProgress = progressValues[0];
  assert.ok(Number.isInteger(initialProgress) && initialProgress >= 0 && initialProgress <= 100);
  assert.ok(
    progressValues.every((value, i) => i === 0 || value >= progressValues[i - 1]),
    `Loading progress moved backwards: ${progressValues.join(", ")}`,
  );
  await ready();
  assert.ok(loaded);
  await shot("cockpit");
  await key.press("j");
  await page.waitForTimeout(500);
  await shot("cockpit-wipers");
  await menu();
  const wipers = page.getByRole("button", { name: "Wipers on (J)" });
  await wipers.waitFor({ state: "visible" });
  assert.equal(await wipers.getAttribute("aria-pressed"), "true");
  await menu();
  await key.press("j");
  await page.mouse.click(926, 466);
  await page.waitForTimeout(1450);
  await shot("apple");
  const library = "https://music.apple.com/in/library/songs";
  const linked = page
    .context()
    .waitForEvent("request", (r) => r.url() === library, { timeout: 6000 });
  const popup = page.context().waitForEvent("page");
  await page.mouse.click(640, 365);
  await linked;
  await (await popup).close();
  await page.bringToFront();
  await page.waitForFunction(() => document.visibilityState === "visible");

  await key.press("m");
  await page.waitForTimeout(1000);
  await page.locator(".mobile-ignition").click();
  const audio = await page.evaluate(() => window.startAudio);
  assert.ok(audio.signal && audio.duration > 2);
  await key.down("w");
  await page.waitForTimeout(300);
  assert.equal(parseInt(await page.locator(".speed-display").innerText()), 0);
  await page.waitForTimeout(2160);
  await key.down("a");
  await page.waitForTimeout(265);
  await shot("drive");
  await key.up("a");
  await key.up("w");
  const speed = parseInt(await page.locator(".speed-display").innerText());
  console.log("drive km/h", speed);
  assert.ok(speed > 5);
  await key.press("r");
  await page.waitForTimeout(500);
  await key.down("w");
  const cycle = async (quality) => {
    const timer = setInterval(() => void key.press("r"), 2900);
    try {
      await sample(quality);
    } finally {
      clearInterval(timer);
    }
  };
  await cycle("medium");
  await key.up("w");
  await key.press("r");
  for (const view of [
    "chase",
    "front",
    "side",
    "orbit",
    "fpv",
    "wide",
    "cockpit",
  ]) {
    await key.press("c");
    await page.waitForTimeout(780);
    assert.equal(
      await page.getByLabel("Camera", { exact: true }).inputValue(),
      view,
    );
    await shot(view === "cockpit" ? "parked" : view);
  }
  await menu();
  await select("Body paint", "#b4bec9");
  await select("Destination", "Tollywood lookout");
  await shot("navigation");
  await page.getByText("Show in cockpit", { exact: true }).click();
  await page.waitForTimeout(700);
  await shot("route");
  await menu();
  await select("Time", "evening");
  await menu();
  await page.waitForTimeout(1400);
  await shot("sunset");
  await menu();
  await select("Time", "day");
  await menu();
  await page.waitForTimeout(800);

  await page.mouse.move(250, 300);
  await page.mouse.down();
  await page.mouse.move(630, 300, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(450);
  await shot("passenger");
  await page.mouse.dblclick(500, 200);
  await menu();
  assert.deepEqual(
    await page.locator('[aria-label="Vehicle"] option').allTextContents(),
    ["Porsche 911", "BMW E30", "Mercedes-AMG C 63 Coupé"],
  );
  await select("Cabin temperature", "24");
  await select("Graphics", "high");
  const saveGraphics = page.getByRole("button", { name: "Save graphics" });
  assert.equal(await saveGraphics.isEnabled(), true);
  await saveGraphics.click();
  assert.equal(await saveGraphics.isDisabled(), true);
  await menu();
  await page.reload();
  await ready();
  assert.equal(
    await page.getByLabel("Cabin temperature", { exact: true }).inputValue(),
    "24",
  );
  assert.equal(
    await page.getByLabel("Graphics", { exact: true }).inputValue(),
    "high",
  );
  await key.press("b");
  await key.down("w");
  await cycle("high");
  await key.up("w");
  await menu();
  await select("Map", "highway");
  await select("Time", "night");
  await page.waitForTimeout(1300);
  await menu();
  await key.press("l");
  await shot("night");
  await menu();
  await select("Vehicle", "bmw-e30");
  await page.waitForTimeout(1100);
  await select("Map", "country");
  await select("Vehicle", "porsche");
  await select("Graphics", "low");
  await page.getByRole("button", { name: "Save graphics" }).click();
  await select("Map", "city");
  await select("Time", "day");
  await menu();
  await page.waitForTimeout(1500);
  const mobile = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  mobile.on("pageerror", (e) => errors.push(e.message));
  await mobile.goto(url);
  await mobile.waitForSelector("canvas");
  await mobile.waitForSelector(".loading-drive", { state: "hidden" });
  await mobile.locator(".mobile-ignition").tap();
  const gas = await mobile.getByText("Gas", { exact: true }).boundingBox();
  const session = await mobile.context().newCDPSession(mobile);
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: gas.x + 18, y: gas.y + 18 }],
  });
  await mobile.waitForTimeout(1400);
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await mobile.screenshot({ path: dir + "/mobile.jpg", quality: 92 });
  assert.ok(parseInt(await mobile.locator(".speed-display").innerText()) > 0);
  const right = await mobile.getByText("→", { exact: true }).boundingBox();
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { id: 1, x: right.x + 16, y: right.y + 18 },
      { id: 2, x: gas.x + 18, y: gas.y + 18 },
    ],
  });
  await mobile.waitForTimeout(350);
  assert.equal(await mobile.locator("[data-held]").count(), 2);
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await mobile.waitForTimeout(150);
  assert.equal(await mobile.locator("[data-held]").count(), 0);
  await mobile.locator(".mobile-menu").tap();
  await mobile.waitForTimeout(400);
  await mobile.screenshot({ path: dir + "/settings.jpg", quality: 92 });
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  await browser.close();
}
