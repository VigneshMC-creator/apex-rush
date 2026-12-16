import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { tireContactHeight, porscheAxles } from "../src/citydrive/physics.ts";

const gameUrl = "https://vigneshmc-creator.github.io/apex-rush/";
const appleUrl = "https://music.apple.com/in/library/songs";
const extension = resolve("public/apple-music-companion");
const profile = mkdtempSync(join(tmpdir(), "apex-companion-test-"));
const live = process.env.APEX_LIVE === "1";
let browser;
try {
  browser = await chromium.launchPersistentContext(profile, {
    ...(process.env.APEX_BROWSER
      ? { executablePath: process.env.APEX_BROWSER }
      : { channel: "chromium" }),
    viewport: { width: 1280, height: 720 },
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      "--enable-unsafe-swiftshader",
    ],
    serviceWorkers: "allow",
  });
  if (!live) {
    const dist = resolve("dist");
    const contentTypes = {
      ".js": "text/javascript",
      ".css": "text/css",
      ".html": "text/html",
    };
    await browser.route(gameUrl + "**", async (route) => {
      const path = new URL(route.request().url()).pathname.slice(
        "/apex-rush/".length,
      );
      const file = resolve(dist, path || "index.html");
      if (!file.startsWith(dist + sep)) return route.abort();
      await route.fulfill({
        path: file,
        contentType: contentTypes[extname(file)],
      });
    });
  }
  await browser.route(appleUrl, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>Apple Music test fixture</title>",
    }),
  );
  const game = browser.pages()[0];
  const errors = [];
  game.on("requestfailed", (request) =>
    console.log(request.url(), request.failure()),
  );
  game.on("pageerror", (error) => {
    console.error(error.message);
    errors.push(error.message);
  });
  game.on("console", (message) => {
    if (message.type() === "error") console.error(message.text());
  });
  await game.addInitScript(() => {
    const roots = new Map();
    let rendererId = 0;
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => ++rendererId,
      onCommitFiberRoot: (renderer, root) => roots.set(renderer, root),
      onCommitFiberUnmount: () => {},
      onPostCommitFiberRoot: () => {},
    };
    window.findDrivingObject = (name) => {
      const queue = [...roots.values()].map((root) => root.current);
      while (queue.length) {
        const node = queue.pop();
        const object = node.stateNode?.object;
        const match = object?.isObject3D && object.getObjectByName(name);
        if (match) return match;
        if (node.child) queue.push(node.child);
        if (node.sibling) queue.push(node.sibling);
      }
    };
    window.screenText = {};
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (
      text,
      x,
      y,
      ...args
    ) {
      if (this.canvas.width === 1024 && this.canvas.height === 512) {
        window.screenText[x + "," + y] = text;
      }
      return fillText.call(this, text, x, y, ...args);
    };
  });
  const screen = (x, y, expected) =>
    game.waitForFunction(
      ({ key, expected }) => window.screenText[key] === expected,
      {
        key: x + "," + y,
        expected,
      },
    );
  await game.goto(gameUrl);
  console.log(
    "game loaded",
    browser.serviceWorkers().map((worker) => worker.url()),
  );
  await game.waitForSelector(".loading-drive", {
    state: "hidden",
    timeout: 60000,
  });
  await game.keyboard.press("m");
  await screen(78, 144, "Your songs");

  const apple = await browser.newPage();
  await apple.goto(appleUrl);
  const track = (title, artist, state) =>
    apple.evaluate(
      ({ title, artist, state }) => {
        navigator.mediaSession.metadata = new MediaMetadata({ title, artist });
        navigator.mediaSession.playbackState = state;
      },
      { title, artist, state },
    );

  await track("Night Drive", "Static Skyline", "playing");
  await game.bringToFront();
  await screen(78, 144, "Night Drive");
  await screen(78, 189, "Static Skyline · Playing");
  if (process.env.QA_DIR) {
    await game.waitForTimeout(800);
    await game.screenshot({
      path: join(process.env.QA_DIR, "now-playing.jpg"),
      quality: 94,
    });
  }
  await track("Sunset Road", "Blue Hour", "paused");
  await screen(78, 144, "Sunset Road");
  await screen(78, 189, "Blue Hour · Paused");
  await game.keyboard.press("m");
  await screen(530, 207, "Sunset Road");
  await apple.close();
  await game.keyboard.press("m");
  await screen(78, 144, "Your songs");
  const signature = await game.evaluate(async () => {
    const archive = await fetch("./apple-music-companion.zip");
    if (!archive.ok) throw Error("Companion ZIP unavailable");
    return new TextDecoder().decode((await archive.arrayBuffer()).slice(0, 2));
  });
  assert.equal(signature, "PK");
  if (process.env.APEX_WHEELS === "1") {
    const key = game.keyboard;
    await game.evaluate(() => {
      const wheel = window.findDrivingObject("Porsche cockpit steering wheel");
      if (!wheel) throw Error("Cockpit wheel not found");
      let last = 0;
      window.cockpitSteeringTurns = 0;
      const record = () => {
        const q = wheel.quaternion;
        const angle =
          2 * Math.atan2((-q.x + 0.29 * q.y) / Math.hypot(1, 0.29), q.w);
        const delta = angle - last;
        const unwrappedDelta = Math.atan2(Math.sin(delta), Math.cos(delta));
        window.cockpitSteeringTurns += unwrappedDelta / (2 * Math.PI);
        last = angle;
        requestAnimationFrame(record);
      };
      requestAnimationFrame(record);
    });
    const lockTurns = (0.59 * 5) / (2 * Math.PI);
    for (const [direction, turns] of [
      ["a", lockTurns],
      ["d", -lockTurns],
    ]) {
      await key.down(direction);
      await game.waitForFunction(
        (expected) => Math.abs(window.cockpitSteeringTurns - expected) < 0.015,
        turns,
      );
      await key.up(direction);
      await game.waitForFunction(
        () => Math.abs(window.cockpitSteeringTurns) < 0.015,
      );
    }
    console.log(
      "PASS: the Porsche steering wheel reaches its original lock and centers again.",
    );
    await key.press("c");
    await game.waitForFunction(
      () => window.findDrivingObject("Porsche exterior")?.visible,
    );
    const initialWheel = await game.evaluate(
      () => window.findDrivingObject("Porsche wheel 0").rotation.z,
    );
    assert.ok(Math.abs(initialWheel) < 0.001);
    assert.ok(
      await game.evaluate(
        () =>
          window.findDrivingObject("Porsche front grille backing")?.geometry
            .attributes.position.count > 100,
      ),
    );
    await key.press("l");
    await game.waitForFunction(
      () =>
        window
          .findDrivingObject("Porsche exterior")
          .getObjectByName("headlights_flash_lights_0").material
          .emissiveIntensity >= 8,
    );
    await key.press("q");
    await game.waitForFunction(
      () =>
        window.findDrivingObject("Porsche signal 0").material
          .emissiveIntensity > 1,
    );
    assert.equal(
      await game.evaluate(
        () =>
          window.findDrivingObject("Porsche signal 1").material
            .emissiveIntensity,
      ),
      0,
    );
    await game.waitForFunction(
      () =>
        window.findDrivingObject("Porsche signal 0").material
          .emissiveIntensity === 0,
    );
    await key.press("e");
    await game.waitForFunction(
      () =>
        window.findDrivingObject("Porsche signal 1").material
          .emissiveIntensity > 1,
    );
    await key.press("e");
    await key.press("b");
    await key.down("w");
    await game.waitForFunction(
      () =>
        Math.abs(window.findDrivingObject("Porsche wheel 0").rotation.z) > 0.4,
    );
    await key.press("c");
    await key.press("c");
    const sideWheel = await game.evaluate(
      () => window.findDrivingObject("Porsche wheel 0").rotation.z,
    );
    await game.waitForFunction(
      (angle) =>
        Math.abs(
          window.findDrivingObject("Porsche wheel 0").rotation.z - angle,
        ) > 0.2,
      sideWheel,
    );
    await key.down("Space");
    await game.waitForFunction(
      () =>
        window.findDrivingObject("Tire marks")?.visible &&
        window.findDrivingObject("Tire smoke")?.visible,
    );
    if (process.env.QA_DIR) {
      await game.screenshot({
        path: join(process.env.QA_DIR, "side-drift.jpg"),
        quality: 94,
      });
    }
    await key.up("Space");
    await key.up("w");
    await key.down("s");
    await game.waitForFunction(
      () =>
        window
          .findDrivingObject("Porsche exterior")
          .getObjectByName("red_light_back_red_light_main_0").material
          .emissiveIntensity === 9,
    );
    await key.up("s");
    await key.press("r");
    await game.waitForFunction(
      () => !window.findDrivingObject("Tire marks")?.visible,
    );
    await key.down("w");
    await game.waitForFunction(
      () => window.findDrivingObject("Porsche exterior").parent.position.z < -9,
      null,
      { timeout: 22000 },
    );
    await key.up("w");
    await key.down("s");
    await game.waitForFunction(
      () => parseInt(document.querySelector(".speed-display").textContent) < 4,
    );
    await key.up("s");
    const curb = await game.evaluate(() => {
      const body = window.findDrivingObject("Porsche exterior");
      const yaw = body.parent.rotation.y;
      return {
        yaw,
        wheels: [0, 1, 2, 3].map((i) => {
          const wheel = window.findDrivingObject("Porsche wheel " + i);
          const { x, y, z } = wheel.getWorldPosition(wheel.position.clone());
          return { x, y, z };
        }),
      };
    });
    for (const [i, wheel] of curb.wheels.entries()) {
      const ground = tireContactHeight("city", wheel.x, wheel.z, curb.yaw);
      const gap = wheel.y - porscheAxles[i >> 1].radius - ground;
      assert.ok(Math.abs(gap) < 0.018, `wheel ${i} clearance ${gap} m`);
    }
    if (process.env.QA_DIR) {
      await game.screenshot({
        path: join(process.env.QA_DIR, "curb-clearance.jpg"),
        quality: 94,
      });
    }
    console.log(
      "PASS: all four tires stay on the raised pavement and the original intake backing is present.",
    );
    await game.getByRole("button", { name: "Scene settings" }).click();
    await game
      .getByRole("button", { name: "Sunset drive to Tollywood" })
      .click();
    await game
      .getByLabel("Camera", { exact: true })
      .inputValue()
      .then((view) => assert.equal(view, "cockpit"));
    assert.equal(
      await game.getByLabel("Time", { exact: true }).inputValue(),
      "evening",
    );
    await screen(54, 53, "Tollywood lookout");
    console.log(
      "PASS: lookout shortcut sets sunset and loads the route onto the cockpit map.",
    );
    console.log(
      "PASS: wheel roll across camera changes, lamp switch, individual blinkers, brake lamps, smoke, and resettable tire marks.",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: companion connected, song and artist rendered, pause and track changes reflected, dashboard title and tab closure verified, ZIP served.",
  );
} finally {
  await browser?.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
