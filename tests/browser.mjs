// node tests/browser.mjs [drive] [menu] [regions] [paint] [mobile]   No names runs every part.
// Run "drive" on its own: it times the game, and a second copy would slow it down.
// GAME_URL picks the server, QA_DIR the folder for screenshots.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const url = process.env.GAME_URL || "http://127.0.0.1:4173/";
const dir = process.env.QA_DIR || "qa-results";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"],
});
const errors = [];

async function open(options) {
  const page = await browser.newPage(options);
  // A laptop on battery needs longer: QA_WAIT=90000.
  page.setDefaultTimeout(Number(process.env.QA_WAIT)||45000);
  page.on("pageerror", (e) => errors.push(e.message));
  // Chrome prints this by itself when a car change throws a shader away while its "is it ready?" is still on the way.
  // No line of the game asks about a deleted program, and nothing in the picture depends on it. Only this one is let pass.
  const harmless = /GL_INVALID_VALUE: glGetProgramiv: Program object expected/;
  page.on("console", (m) => { if (!harmless.test(m.text()) && (m.type() === "error" || /GL_INVALID|too many errors/.test(m.text()))) errors.push(m.text().slice(0, 300)); });
  await page.goto(url);
  await ready(page);
  return page;
}
async function ready(page) {
  await page.waitForSelector("canvas");
  await page.waitForSelector(".loading-drive", { state: "hidden" });
  await page.waitForFunction(() => window.stats?.frame > 10);
}
const shot = (page, name) => page.screenshot({ path: `${dir}/${name}.jpg`, type: "jpeg", quality: 90 });
/** How bright a strip across the middle of a screenshot is, from 0 to 255. */
const brightness = (page, picture) => page.evaluate(async (data) => {
  const image = await createImageBitmap(await (await fetch("data:image/jpeg;base64," + data)).blob()), c = new OffscreenCanvas(100, 30), x = c.getContext("2d");
  x.drawImage(image, image.width * 0.38, image.height * 0.28, image.width * 0.24, image.height * 0.16, 0, 0, 100, 30);
  const p = x.getImageData(0, 0, 100, 30).data; let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += Math.max(p[i], p[i + 1], p[i + 2]);
  return sum / (p.length / 4);
}, picture.toString("base64"));
const speed = async (page) => parseInt(await page.locator(".speed-display").innerText());
const camera = (page) => page.locator(".camera-cycle span").getAttribute("data-view");
const menuOpen = (page) => page.locator(".drive-menu").isVisible();
async function tab(page, name) {
  if (!(await menuOpen(page))) await page.locator(".mobile-menu").click();
  await page.locator("#tab-" + name).click();
}
const closeMenu = async (page) => { if (await menuOpen(page)) await page.locator(".mobile-menu").click(); };
const choice = (page, group, name) => page.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name, exact: typeof name === "string" });
const pick = async (page, group, name) => {
  const radio = choice(page, group, name);
  // The radio itself is drawn by its label.
  if ((await radio.evaluate((e) => e.tagName)) === "INPUT") await radio.locator("xpath=..").click();
  else await radio.click();
};
const chosen = (page, group, name) => choice(page, group, name).evaluate((e) => e.checked ?? e.getAttribute("aria-checked") === "true");

const parts = {
  async drive() {
    const page = await open({ viewport: { width: 1280, height: 720 } }), key = page.keyboard;
    await shot(page, "start");
    // Timed inside the page, so a busy computer cannot delay the reading.
    const early = await page.evaluate(async () => {
      document.querySelector(".mobile-ignition").click();
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w", bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
      return parseInt(document.querySelector(".speed-display").innerText);
    });
    assert.equal(early, 0, "the engine cranks before the car moves");
    await key.down("w");
    await page.waitForTimeout(3600);
    await key.down("a");
    await page.waitForTimeout(265);
    await shot(page, "drive");
    await key.up("a");
    assert.ok((await speed(page)) > 30, "the car pulls away");
    await key.up("w");
    await key.press("r");
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      let last = performance.now();
      window.longestFrame = 0;
      const tick = (now) => { window.longestFrame = Math.max(window.longestFrame, now - last); last = now; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    for (const view of ["far", "hood", "fpv", "wheel", "wide", "drone", "cinema", "front", "side", "orbit", "cockpit", "chase"]) {
      await key.press("c");
      await page.waitForFunction((v) => document.querySelector(".camera-cycle span")?.getAttribute("data-view") === v, view, { timeout: Math.max(20000, Number(process.env.QA_WAIT) || 0) });
      await page.waitForTimeout(350);
      // The road ahead, seen through the windscreen from inside. It once went black for good.
      const light = await brightness(page, await shot(page, "camera-" + view));
      assert.ok(light > 25, `the world is black in the ${view} view: ${light.toFixed(0)}`);
    }
    assert.equal((await camera(page)).toLowerCase(), "chase");
    const stall = await page.evaluate(() => window.longestFrame); console.log("longest frame", stall.toFixed(0), "ms");
    assert.ok(stall < 2500, `changing camera froze the game for ${stall.toFixed(0)} ms`);
    // Loading the cabin once left the car held in place for good.
    await page.locator(".mobile-ignition").click();
    if (!(await page.locator(".mobile-ignition").innerText()).toLowerCase().includes("stop")) await page.locator(".mobile-ignition").click();
    await page.waitForTimeout(1500);
    await key.down("w");
    await page.waitForFunction(() => parseInt(document.querySelector(".speed-display").innerText) > 15, null, { timeout: 12000 });
    await key.up("w");
    await page.close();
  },
  async menu() {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    for (const name of ["map", "car", "world", "graphics", "controls", "sound", "credits", "cabin"]) {
      await tab(page, name);
      await page.waitForTimeout(250);
      assert.equal(await page.locator("#tab-" + name).getAttribute("aria-selected"), "true");
      await shot(page, "menu-" + name);
    }
    // What was taken out of the menu stays out.
    for (const gone of ["Cabin temperature", "Mobile camera zoom", "Cabin bass", "Road reflections", "Car size in chase view", "Camera tilt in bends"]) assert.equal(await page.getByRole("slider", { name: gone, exact: true }).count(), 0, gone);
    await page.getByRole("slider", { name: "Driver seat", exact: true }).fill("4");
    await tab(page, "car");
    await pick(page, "Vehicle", /BMW E30/);
    await pick(page, "Body paint", "Silver");
    const lights = page.getByRole("switch", { name: /Headlights/ }), before = await lights.getAttribute("aria-checked");
    await lights.click();
    // The new car is still being unpacked, so the switch may take a moment to show its answer.
    await page.waitForFunction((was) => document.querySelector('[role=switch][aria-checked]')?.getAttribute("aria-checked") !== was, before, { timeout: 4000 });
    assert.notEqual(await lights.getAttribute("aria-checked"), before);
    await tab(page, "world");
    await pick(page, "Time", "Sunset");
    await pick(page, "Weather", "Rain");
    await tab(page, "graphics");
    const bar = page.locator(".menu-save"), waiting = () => bar.getAttribute("data-waiting");
    await page.getByRole("button", { name: "Save and apply" }).click();
    assert.equal(await waiting(), null, "nothing waits after saving");
    await pick(page, "Graphics", "Low");
    assert.equal(await waiting(), "true"); assert.ok(await chosen(page, "Graphics", "Low"));
    await page.getByRole("button", { name: "Undo changes" }).click();
    assert.ok(await chosen(page, "Graphics", "Medium"), "undo returns to what is in use");
    await pick(page, "Graphics", "High");
    assert.ok(await chosen(page, "Priority", "Keep the picture"), "High keeps its picture");
    await page.getByRole("button", { name: "Save and apply" }).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("apex.settings.saved") ?? "{}").quality === "high");
    // Leaving the menu saves what is still waiting.
    await tab(page, "world"); await pick(page, "Time", "Night"); await pick(page, "Time", "Sunset");
    await closeMenu(page);
    await page.waitForTimeout(2500);
    await shot(page, "sunset-rain-bmw");
    await page.reload();
    await ready(page);
    await tab(page, "cabin");
    assert.equal(await page.getByRole("slider", { name: "Driver seat", exact: true }).inputValue(), "4", "settings survive a reload");
    await tab(page, "graphics");
    assert.ok(await chosen(page, "Graphics", "High"));
    await tab(page, "car");
    assert.ok(await chosen(page, "Vehicle", /BMW E30/));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    assert.equal(await menuOpen(page), false, "Escape closes the menu");
    await page.close();
  },
  /** Going somewhere, or changing the car, in the first seconds of a drive must never freeze the picture. */
  async early() {
    const picture = async (page) => { const b = (await page.screenshot({ type: "jpeg", quality: 70, clip: { x: 200, y: 60, width: 700, height: 420 } })).toString("base64"); return page.evaluate(async (b) => { const i = await createImageBitmap(await (await fetch("data:image/jpeg;base64," + b)).blob()), c = new OffscreenCanvas(32, 18), x = c.getContext("2d"); x.drawImage(i, 0, 0, 32, 18); return [...x.getImageData(0, 0, 32, 18).data]; }, b); };
    const apart = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 24 ? 1 : 0), 0) / a.length, place = async (page, name) => { await tab(page, "world"); await page.getByRole("group", { name: "Places" }).getByRole("button").filter({ hasText: name }).first().click(); await page.waitForTimeout(400); if (await menuOpen(page)) await page.keyboard.press("Escape"); };
    const page = await open({ viewport: { width: 1280, height: 720 } }), start = await picture(page);
    await place(page, "Skyview House"); await page.waitForTimeout(6000); await shot(page, "early-house"); const house = await picture(page); assert.ok(apart(start, house) > 0.25, "the picture still shows the old place");
    await tab(page, "car"); await pick(page, "Vehicle", /BMW M2/); await page.keyboard.press("Escape"); await page.waitForTimeout(6000); await place(page, "Berlin"); await page.waitForTimeout(6000); await shot(page, "early-berlin"); assert.ok(apart(house, await picture(page)) > 0.25, "the picture froze after the car was changed");
    assert.deepEqual(errors, [], "nothing goes wrong on the way"); await page.close();
  },
  async regions() {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    await tab(page, "world");
    // One world: every region is a place in it, reached without loading another map.
    const cards = page.getByRole("group", { name: "Places" }).getByRole("button"), names = await cards.locator("strong").allTextContents();
    assert.ok(names.length >= 20, "places are listed");
    for (const name of ["Frost Summit", "Red Dunes", "Ember Valley", "Hoshina City", "Shiokaze Coast", "Sunset Beach", "Bog Forest"]) {
      await tab(page, "world");
      await cards.filter({ has: page.locator("strong", { hasText: new RegExp("^" + name + "$") }) }).click();
      await page.waitForTimeout(3200);
      assert.equal(await menuOpen(page), false);
      await shot(page, "region-" + name.toLowerCase().replace(/\W+/g, "-"));
    }
    await page.close();
  },
  /** A car once turned black after changing car or map, because the car before it took the reflections along. */
  async paint() {
    const page = await open({ viewport: { width: 1280, height: 720 } });
    const body = async (name) => {
      const picture = (await page.screenshot({ type: "jpeg", quality: 90, path: `${dir}/paint-${name}.jpg` })).toString("base64");
      return page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch("data:image/jpeg;base64," + data)).blob()), c = new OffscreenCanvas(120, 60), x = c.getContext("2d");
        // The bodywork between the tail lamps, in the middle of the chase view.
        x.drawImage(image, image.width * 0.44, image.height * 0.60, image.width * 0.12, image.height * 0.14, 0, 0, 120, 60);
        const p = x.getImageData(0, 0, 120, 60).data; let most = 0; const all = [];
        for (let i = 0; i < p.length; i += 4) all.push(Math.max(p[i], p[i + 1], p[i + 2]));
        all.sort((a, b) => a - b); most = all[Math.floor(all.length * 0.8)]; return most;
      }, picture);
    };
    // The Raptor is navy blue and its tailgate faces away from the sun, so it is darker than the others but never black.
    const lit = async (name) => { const least = name === "raptor" ? 38 : 70; let v = 0; for (let i = 0; i < 12 && v < least; i++) { await page.waitForTimeout(900); v = await body(name); } assert.ok(v >= least, `${name} is black: ${v}`); };
    for (const [name, car] of [["huracan", /Huracán LP/], ["r8", /Audi R8/], ["raptor", /Raptor/], ["huracan-again", /Huracán LP/]]) {
      await tab(page, "car"); await pick(page, "Vehicle", car); await closeMenu(page);
      await page.waitForTimeout(1500); await page.locator(".camera-status").waitFor({ state: "hidden" });
      for (let i = 0; i < 9 && (await camera(page)).toLowerCase() !== "chase"; i++) { await page.keyboard.press("c"); await page.waitForTimeout(400); }
      // Long enough for the live reflections to take over from the plain sky.
      await page.waitForTimeout(3500); await lit(name);
    }
    await page.getByRole("button", { name: "Race", exact: true }).click();
    // The button only opens the offer. Accepting it is what travels to the desert.
    await page.getByRole("button", { name: /^Accept/ }).click();
    await page.locator(".loading-drive", { hasText: "Sand Dunes" }).waitFor({ state: "visible", timeout: 15000 });
    await page.locator(".loading-drive").waitFor({ state: "hidden" });
    await page.waitForTimeout(6000); await lit("desert-race");
    await page.close();
  },
  async mobile() {
    const page = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await page.locator(".mobile-ignition").tap();
    const pedal = (name) => page.locator(".touch-drive .drive-" + name).boundingBox();
    const gas = await pedal("gas"), session = await page.context().newCDPSession(page);
    const touch = (type, touchPoints = []) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
    await touch("touchStart", [{ x: gas.x + 18, y: gas.y + 18 }]);
    await page.waitForTimeout(3400);
    await shot(page, "mobile");
    assert.ok((await speed(page)) > 0);
    await touch("touchEnd");
    const right = await pedal("right");
    await touch("touchStart", [{ id: 1, x: right.x + 16, y: right.y + 18 }, { id: 2, x: gas.x + 18, y: gas.y + 18 }]);
    await page.waitForTimeout(350);
    assert.equal(await page.locator("[data-held]").count(), 2);
    await touch("touchEnd");
    await page.waitForTimeout(150);
    assert.equal(await page.locator("[data-held]").count(), 0);
    await page.locator(".mobile-menu").tap();
    await page.waitForTimeout(400);
    await shot(page, "mobile-menu");
    await page.close();
  },
  // The screen of an iPhone 15 Plus with its camera cut-out, in the browser and from the home screen. Buttons once lay on
  // top of each other there. And a phone that closes the page for want of memory must not go round in a circle.
  async iphone() {
    const context = await browser.newContext({ viewport: { width: 932, height: 361 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), page = await context.newPage(), wait = Number(process.env.QA_WAIT) || 60000;
    page.on("pageerror", (e) => errors.push(e.message)); const cdp = await context.newCDPSession(page), playing = () => page.waitForFunction(() => document.querySelector(".mobile-menu") && !document.querySelector(".loading-drive"), null, { timeout: wait });
    await page.goto(url); await playing(); await page.waitForTimeout(1200);
    for (const [name, width, height, inset] of [["sideways", 932, 361, [0, 59, 21, 59]], ["sideways-home", 932, 430, [0, 59, 21, 59]], ["upright", 430, 739, [0, 0, 0, 0]], ["upright-home", 430, 932, [59, 0, 34, 0]]]) {
      await page.setViewportSize({ width, height }); await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: inset[0], right: inset[1], bottom: inset[2], left: inset[3] } }); await page.waitForTimeout(900); await shot(page, "iphone-" + name);
      const wrong = await page.evaluate(([top, right, bottom, left]) => {
        const seen = (e) => { const c = getComputedStyle(e), q = e.getBoundingClientRect(); let o = 1; for (let x = e; x; x = x.parentElement) o *= +getComputedStyle(x).opacity; return q.width > 4 && q.height > 4 && c.visibility !== "hidden" && o > 0.05; };
        const list = [...document.querySelectorAll(".game button,.game .mini-map,.game .rev-hud")].filter(seen).map((e) => ({ e, n: e.getAttribute("aria-label") || e.className, q: e.getBoundingClientRect() })), out = [];
        list.forEach((a, i) => { if (a.q.left < left - 1 || a.q.right > innerWidth - right + 1 || a.q.top < top - 1 || a.q.bottom > innerHeight - bottom + 1) out.push(a.n + " is under the cut-out or off the screen"); for (const b of list.slice(i + 1)) if (!a.e.contains(b.e) && !b.e.contains(a.e) && Math.min(a.q.right, b.q.right) - Math.max(a.q.left, b.q.left) > 3 && Math.min(a.q.bottom, b.q.bottom) - Math.max(a.q.top, b.q.top) > 3) out.push(a.n + " lies on " + b.n); });
        return out;
      }, inset);
      assert.deepEqual(wrong, [], name);
    }
    let loads = 0; page.on("load", () => loads++); const fail = (level) => page.evaluate((level) => { dispatchEvent(new Event("pagehide")); localStorage.setItem("apex.boot.v1", JSON.stringify({ level, at: Date.now() - 2e4, open: true, since: Date.now() - 2e4 })); }, level), note = () => page.evaluate(() => JSON.parse(localStorage.getItem("apex.boot.v1")));
    await page.goto(new URL("favicon.svg", url).href); await fail(1); await page.goto(url); await playing(); assert.equal((await note()).level, 2, "lighter after a failed start");
    await page.goto(new URL("favicon.svg", url).href); await fail(2); loads = 0; await page.goto(url); await page.locator(".start-stopped button").waitFor({ timeout: 20000 }); await page.waitForTimeout(3000); assert.equal(loads, 1, "it asks, and does not start again by itself");
    await page.locator(".start-stopped button").tap(); await playing(); assert.equal((await note()).level, 2); await context.close();
  },
};
try {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(parts);
  for (const name of wanted) {
    const began = Date.now();
    await parts[name]();
    console.log("ok", name, ((Date.now() - began) / 1000).toFixed(0) + " s");
  }
  assert.deepEqual([...new Set(errors)], []);
  console.log("PASS");
} finally {
  await browser.close();
}
