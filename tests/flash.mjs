import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4180, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1050, height: 610 },
    deviceScaleFactor: 1.5,
  });
  page.on("pageerror", (e) => console.error(e.message));
  await page.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window);
    window.probe = { frames: 0, cleared: 0, changes: 0 };
    let resized = false,
      drawn = false;
    for (const attr of ["width", "height"]) {
      const p = HTMLCanvasElement.prototype,
        d = Object.getOwnPropertyDescriptor(p, attr);
      Object.defineProperty(p, attr, {
        ...d,
        set(n) {
          if (this.closest(".game") && window.stats) {
            resized = true;
            drawn = false;
          }
          d.set.call(this, n);
        },
      });
    }
    for (const key of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
    ]) {
      const p = WebGL2RenderingContext.prototype,
        fn = p[key];
      p[key] = function (...args) {
        if (
          resized &&
          this.canvas.closest?.(".game") &&
          !this.getParameter(this.FRAMEBUFFER_BINDING)
        )
          drawn = true;
        return fn.apply(this, args);
      };
    }
    function check() {
      if (window.stats) {
        probe.frames++;
        if (resized) {
          probe.changes++;
          if (!drawn) probe.cleared++;
        }
      }
      resized = false;
    }
    window.requestAnimationFrame = (fn) =>
      raf((t) => {
        fn(t);
        check();
      });
  });
  await page.goto("http://127.0.0.1:4180/");
  await page.waitForFunction(() => window.stats?.frame > 0, null, {
    timeout: 90000,
  });
  await page.waitForTimeout(9000);
  const result = await page.evaluate(() => window.probe);
  console.log(result);
  assert.equal(result.cleared, 0);
} finally {
  await browser.close();
  server.httpServer.close();
}
