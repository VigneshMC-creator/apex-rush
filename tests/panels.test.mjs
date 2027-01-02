// Bodywork without dents: shading is evened out inside a panel and kept at the edges.
import test from "node:test";
import assert from "node:assert/strict";
import { smoothNormals, unevenness } from "../src/citydrive/PanelSmoothing.ts";

/** A curved panel of 41 by 41 points, with faults of a few degrees in its shading, and a fold in the middle. */
function panel(fault, fold = 0) {
  const n = 41, p = [], w = [], index = []; let seed = 7; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const put = (x, z, side) => { const a = x * 0.5 + side * fold, d = [Math.sin(a) + random() * fault, Math.cos(a), random() * fault], l = Math.hypot(...d); p.push(x, Math.cos(x * 0.5) * 2 - Math.abs(x) * Math.tan(fold), z); w.push(...d.map((v) => v / l)); };
  const half = (from, to, side) => { const base = p.length / 3, wide = to - from + 1; for (let j = 0; j < n; j++) for (let i = from; i <= to; i++) put((i - 20) / 20, (j - 20) / 20, side); for (let j = 0; j < n - 1; j++) for (let i = 0; i < wide - 1; i++) { const k = base + j * wide + i; index.push(k, k + wide, k + 1, k + 1, k + wide, k + wide + 1); } };
  half(0, 20, -1); half(20, 40, 1); return { p: new Float32Array(p), w: new Float32Array(w), index };
}
const clean = (q) => { let worst = 0, sum = 0; for (let i = 0; i < q.n.length; i += 3) { const a = q.p[i] * 0.5 + (q.side?.(i / 3) ?? 0), d = Math.min(1, q.n[i] * Math.sin(a) + q.n[i + 1] * Math.cos(a)), e = (Math.acos(d) * 180) / Math.PI; worst = Math.max(worst, e); sum += e; } return { worst, mean: sum / (q.n.length / 3) }; };

test("dents of a few degrees disappear from a curved panel", () => {
  const { p, w, index } = panel(0.07), n = smoothNormals(p, w, index, 0.16), before = clean({ p, n: w }), after = clean({ p, n });
  assert.ok(before.mean > 2, "the panel is dented"); assert.ok(after.mean < before.mean * 0.4, `${before.mean.toFixed(2)} to ${after.mean.toFixed(2)} degrees`); assert.ok(unevenness(n, index) < unevenness(w, index) * 0.3);
});
test("an edge the designer drew stays sharp", () => {
  const fold = 0.35, { p, w, index } = panel(0.03, fold), n = smoothNormals(p, w, index, 0.16), rows = 21 * 41;
  // Both halves keep their own direction right up to the fold, forty degrees apart.
  for (let j = 0; j < 41; j++) { const a = (j * 21 + 20) * 3, b = (rows + j * 21) * 3, d = n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2]; assert.ok(Math.acos(Math.min(1, d)) > 2 * fold * 0.8, "row " + j); }
});
test("a panel that is already perfect is left as it is, and every direction has length one", () => {
  const { p, w, index } = panel(0), n = smoothNormals(p, w, index, 0.16); const q = clean({ p, n }); assert.ok(q.mean < 0.4 && q.worst < 3.5, `moved by ${q.mean.toFixed(2)}, at most ${q.worst.toFixed(2)} degrees`);
  for (let i = 0; i < n.length; i += 3) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-4); assert.equal(smoothNormals(new Float32Array(0), new Float32Array(0), [], 1).length, 0);
});
