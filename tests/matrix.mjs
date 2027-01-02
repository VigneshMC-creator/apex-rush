// Every car, in every view, in every light and weather. Looks for flicker, black pictures, errors,
// lost graphics and anything that is out of step with the rest of the scene.
//   VITE_QA=1 npx vite build --outDir qa-dist && npx vite preview --outDir qa-dist --port 4180
//   node tests/matrix.mjs [car,car|all] [quality]
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { cars } from "../src/citydrive/physics.ts";
const [, , which = "all", quality = "medium"] = process.argv, url = process.env.QA_URL ?? "http://127.0.0.1:4180/", dir = process.env.QA_DIR ?? "qa-results";
const scenes = [["day", "clear"], ["evening", "clear"], ["night", "clear"], ["day", "rain"], ["night", "rain"]], list = which === "all" ? cars : which.split(",");
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] }), rows = [], faults = [];
/** What a pair of pictures taken without any time passing in between differ by. Light that jumps is flicker. */
const compare = (page, shots) => page.evaluate(async (list) => {
  const data = []; for (const b of list) { const i = await createImageBitmap(await (await fetch("data:image/jpeg;base64," + b)).blob()), c = new OffscreenCanvas(160, 90), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(i, 0, 0, 160, 90); data.push(x.getImageData(0, 0, 160, 90).data); }
  let sum = 0, dark = 0, white = 0; const a = data[0]; for (let k = 0; k < a.length; k += 4) { const v = Math.max(a[k], a[k + 1], a[k + 2]); sum += v; if (v < 6) dark++; if (v > 250) white++; }
  const n = a.length / 4; let most = 0, moved = 0; for (let q = 1; q < data.length; q++) { let m = 0; for (let k = 0; k < a.length; k += 4) { const d = Math.abs(data[q][k] - data[q - 1][k]) + Math.abs(data[q][k + 1] - data[q - 1][k + 1]) + Math.abs(data[q][k + 2] - data[q - 1][k + 2]); if (d > 60) m++; most = Math.max(most, d); } moved = Math.max(moved, m / n); }
  const where = []; if (moved > 0.004) { const c = new OffscreenCanvas(160, 90), x = c.getContext("2d"), o = x.createImageData(160, 90); for (let k = 0; k < a.length; k += 4) { let d = 0; for (let q = 1; q < data.length; q++) d = Math.max(d, Math.abs(data[q][k] - data[q - 1][k]) + Math.abs(data[q][k + 1] - data[q - 1][k + 1]) + Math.abs(data[q][k + 2] - data[q - 1][k + 2])); if (d > 60) { where.push([(k / 4) % 160, Math.floor(k / 4 / 160)]); } } }
  return { where: where.length ? [Math.min(...where.map((p) => p[0])), Math.min(...where.map((p) => p[1])), Math.max(...where.map((p) => p[0])), Math.max(...where.map((p) => p[1]))].map((v) => v * 6) : null, light: sum / n, dark: dark / n, white: white / n, moved, most };
}, shots);
for (const car of list) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  const fault = (where, text) => { faults.push(`${car} ${where}: ${text}`); console.log("  FAULT", car, where, text); };
  await page.addInitScript(([car, quality]) => {
    sessionStorage.setItem("apex.settings.v12", JSON.stringify({ car, quality }));
    // A clock that can be stopped. Pictures of a stopped world must all be the same.
    const raf = requestAnimationFrame.bind(window), now = performance.now.bind(performance); let on = false, t = 0, q = [], id = 1e6;
    window.requestAnimationFrame = (cb) => { if (!on) return raf(cb); q.push(cb); return ++id; }; performance.now = () => (on ? t : now());
    window.__hold = () => { t = now(); on = true; }; window.__step = (ms) => { t += ms; const r = q; q = []; for (const cb of r) cb(t); }; window.__free = () => { on = false; const r = q; q = []; for (const cb of r) raf(cb); };
  }, [car, quality]);
  const began = Date.now(); await page.goto(url); await page.addStyleTag({ content: ".region-banner,.camera-status,[role=status]:not(.menu-save p){visibility:hidden!important}" }); await page.waitForFunction(() => window.stats?.frame > 10 && window.apex, null, { timeout: 120000 }); await page.waitForTimeout(2500);
  const view = () => page.locator(".camera-cycle span").getAttribute("data-view"), views = [];
  // The cockpit arrives a little later than the rest, so go round until nothing new turns up.
  for (let k = 0, old = 0; k < 40 && old < 14; k++) { const v = await view(); if (views.includes(v)) old++; else { views.push(v); old = 0; } await page.keyboard.press("c"); await page.waitForTimeout(k < 14 ? 420 : 200); }
  for (const [time, weather] of scenes) {
    await page.keyboard.press("Escape"); await page.locator("#tab-world").click();
    for (const [group, name] of [["Time", { day: "Day", evening: "Sunset", night: "Night" }[time]], ["Weather", weather === "rain" ? "Rain" : "Clear"]]) await page.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name, exact: true }).locator("xpath=..").click();
    const bar = page.getByRole("button", { name: "Save and apply" }); await bar.click(); await page.keyboard.press("Escape");
    await page.waitForFunction(([t, w]) => { const c = window.apex.controls; return c.time === t && c.weather === w; }, [time, weather], { timeout: 8000 }); await page.waitForTimeout(weather === "rain" ? 2600 : 1500);
    for (const v of views) {
      const where = `${v} ${time} ${weather}`; for (let k = 0; k < 30 && (await view()) !== v; k++) { await page.keyboard.press("c"); await page.waitForTimeout(200); }
      if ((await view()) !== v) { fault(where, "view cannot be reached"); continue; }
      await page.waitForTimeout(420);
      const state = await page.evaluate(() => {
        const { scene, controls: c, sim: s, wipers, frameBeat, camera, gl } = window.apex, rig = scene.getObjectByName("Rig"), p = camera.position.clone(); rig.worldToLocal(p); let visible = 0, lamps = 0;
        scene.traverse((o) => { if (o.isLight && o.intensity > 0) lamps++; }); rig.traverse((o) => { if (o.isMesh) { let on = true; for (let q = o; q; q = q.parent) if (!q.visible) on = false; if (on) visible++; } });
        const rain = scene.getObjectByName("Rain"); let wet = !!rain; for (let q = rain; q; q = q.parent) if (!q.visible) wet = false;
        return { eye: p.toArray(), visible, lamps, rain: wet, wiping: wipers.moving, wantWipe: c.wipers, mirror: frameBeat.value - frameBeat.mirror, lights: c.lights, wetness: s.wetness, lost: gl.getContext().isContextLost(), finite: p.toArray().every(Number.isFinite), car: c.car };
      });
      const inside = v === "cockpit" || v === "wide";
      if (state.lost) fault(where, "graphics lost"); if (!state.finite) fault(where, "camera is nowhere"); if (state.visible < 4 && v !== "fpv") fault(where, "car is missing"); if (state.car !== car) fault(where, "wrong car " + state.car);
      if (state.rain !== (weather === "rain")) fault(where, "rain " + state.rain); if (state.wantWipe !== (weather === "rain")) fault(where, "wipers " + state.wantWipe); if (weather === "rain" && !state.wiping) fault(where, "wipers stand still");
      if (state.lights !== (time === "night")) fault(where, "headlights " + state.lights); if (weather === "rain" && state.wetness < 0.5) fault(where, "road is dry in the rain");
      if (inside && car !== "mustang" && state.mirror > 3) fault(where, "mirrors have stopped"); if (inside && (Math.abs(state.eye[0]) > 0.8 || state.eye[1] < 0 || state.eye[1] > 1.3)) fault(where, "eyes at " + state.eye.map((n) => n.toFixed(2)));
      // Stop the clock and take three pictures, one drawn frame apart.
      await page.evaluate(() => window.__hold()); const shots = []; // Mirrors and the wet road are drawn in turn. Let each catch up with the moment the clock was stopped.
      await page.evaluate(() => { for (let k = 0; k < 14; k++) window.__step(0); });
      for (let k = 0; k < 3; k++) { shots.push((await page.screenshot({ type: "jpeg", quality: 80 })).toString("base64")); await page.evaluate(() => window.__step(0)); }
      await page.evaluate(() => window.__free()); const look = await compare(page, shots);
      // A flash of lightning brightens one picture in a hundred. A second one a moment later tells.
      if (weather === "rain" && (v === "chase" || v === "far")) { await page.waitForTimeout(700); look.light = Math.min(look.light, (await compare(page, [(await page.screenshot({ type: "jpeg", quality: 80 })).toString("base64")])).light); } rows.push({ car, view: v, time, weather, ...look });
      if (look.moved > 0.004) fault(where, `flickers: ${(look.moved * 100).toFixed(1)}% of the picture changes while time stands still, within ${look.where}`);
      if (look.light < (time === "night" ? 7 : inside ? 24 : 40) || look.dark > (time === "night" ? 0.8 : 0.45)) fault(where, `too dark: ${look.light.toFixed(0)}, ${(look.dark * 100).toFixed(0)}% black`);
      if (look.white > 0.3) fault(where, `burnt out: ${(look.white * 100).toFixed(0)}% white`);
      if (v === views[0] || inside || look.moved > 0.004) writeFileSync(`${dir}/m-${car}-${v}-${time}-${weather}.jpg`, Buffer.from(shots[0], "base64"));
    }
  }
  if (errors.length) fault("all", [...new Set(errors)].slice(0, 3).join(" | "));
  console.log(`${car}: ${views.length} views x ${scenes.length} scenes in ${((Date.now() - began) / 1000).toFixed(0)} s, ${faults.filter((f) => f.startsWith(car + " ")).length} faults`); await page.close();
}
// The same scene must be as bright from one car to the next, or the cars are not in one world.
for (const [time, weather] of scenes) for (const v of ["chase", "far"]) { const l = rows.filter((r) => r.view === v && r.time === time && r.weather === weather); if (l.length < 4) continue; const mid = l.map((r) => r.light).sort((a, b) => a - b)[l.length >> 1]; for (const r of l) if (Math.abs(r.light - mid) > mid * 0.3 + 4) faults.push(`${r.car} ${v} ${time} ${weather}: ${r.light.toFixed(0)} bright where other cars have ${mid.toFixed(0)}`); }
writeFileSync(`${dir}/matrix-${list.length > 2 ? "all" : list.join("-")}.json`, JSON.stringify({ rows, faults }));
console.log(rows.length, "pictures,", faults.length, "faults"); for (const f of faults) console.log(" ", f); await browser.close(); assert.equal(faults.length, 0);
