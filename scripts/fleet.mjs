// Makes light versions of the garage cars for traffic: node --experimental-strip-types scripts/fleet.mjs
// Only what can be seen from outside is kept, so the triangles go where they show.
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { smoothNormals } from "../src/citydrive/PanelSmoothing.ts";
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const part = { paint: 0, glass: 1, black: 2, chrome: 3, lamp: 4, tail: 5, rubber: 6, white: 7, amber: 8 };
const kindOf = (name) =>
  /^(body|roof|hood|tex_livery)$/.test(name) ? part.paint : /^(glass|windows?)$/.test(name) ? part.glass
    : /^(headglass|lampcover|lamp|head|tex_head|tex_headlamp|blinker_front)$/.test(name) ? part.lamp : /^(tail|tailglass|tex_tail|tex_taillamp|blinker_rear|reflector|redglass)$/.test(name) ? part.tail
      : /^(signalglass)$/.test(name) ? part.amber : /^(chrome|mirror|silver|rim|tex_rim|tex_wheel|tex_rimlip|badge|tex_badge|disc)$/.test(name) ? part.chrome : /tyre/.test(name) ? part.rubber : part.black;
const hidden = /^(interior|leather|engine|seat|dash|carpet)/;
/** The most triangles each surface may keep, near and far. */
const budget = { near: [15000, 1700, 6400, 2000, 2400, 1900, 0, 0, 200], far: [1300, 260, 420, 90, 110, 110, 0, 0, 0] };
const cars = ["bmw-m2", "bmw-m4", "mercedes-e", "bmw-x5m", "defender", "raptor", "audi-r8", "challenger", "evo-ix", "huracan"];
const wide = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, array = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, top = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

function load(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), views = new Map();
  const view = (i) => {
    if (views.has(i)) return views.get(i); const v = j.bufferViews[i], e = v.extensions?.EXT_meshopt_compression; let out;
    if (e) { out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter); }
    else out = Uint8Array.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    views.set(i, { data: out, stride: (e ?? v).byteStride }); return views.get(i);
  };
  const read = (i) => {
    const a = j.accessors[i], size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], { data, stride } = view(a.bufferView), step = stride || size * wide[a.componentType], out = new Float64Array(a.count * size), d = new DataView(data.buffer, data.byteOffset);
    const get = { 5120: "getInt8", 5121: "getUint8", 5122: "getInt16", 5123: "getUint16", 5125: "getUint32", 5126: "getFloat32" }[a.componentType], w = wide[a.componentType], k = a.normalized ? 1 / top[a.componentType] : 1;
    for (let q = 0; q < a.count; q++) for (let c = 0; c < size; c++) out[q * size + c] = d[get]((a.byteOffset ?? 0) + q * step + c * w, true) * k; return out;
  };
  const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const local = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], [p, q, r] = n.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, p, q, r, 1]; };
  const parts = [], axles = [];
  const visit = (i, up, path) => {
    const node = j.nodes[i], m = mul(up, local(node)), here = [...path, node.name ?? ""];
    if (/^axle_\d$/.test(node.name ?? "")) axles[+node.name.slice(5)] = { x: m[12], y: m[13], z: m[14], radius: node.extras?.radius };
    if (node.mesh !== undefined) for (const p of j.meshes[node.mesh].primitives) {
      const name = j.materials?.[p.material]?.name ?? "black", pos = read(p.attributes.POSITION), nor = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null, idx = p.indices !== undefined ? Uint32Array.from(read(p.indices)) : Uint32Array.from({ length: pos.length / 3 }, (_, k) => k);
      const P = new Float32Array(pos.length), N = new Float32Array(pos.length);
      for (let k = 0; k < pos.length; k += 3) {
        const [x, y, z] = [pos[k], pos[k + 1], pos[k + 2]]; for (let r = 0; r < 3; r++) P[k + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
        if (nor) { const q = [0, 1, 2].map((r) => m[r] * nor[k] + m[4 + r] * nor[k + 1] + m[8 + r] * nor[k + 2]), l = Math.hypot(...q) || 1; for (let r = 0; r < 3; r++) N[k + r] = q[r] / l; }
      }
      const wheel = here.map((s) => /^(?:axle|spin)_(\d)$/.exec(s)?.[1]).find((s) => s !== undefined);
      parts.push({ name, P, N, idx, wheel: wheel === undefined ? -1 : +wheel });
    }
    for (const c of node.children ?? []) visit(c, m, here);
  };
  for (const r of j.scenes[j.scene ?? 0].nodes) visit(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], []);
  return { parts, axles };
}
/** Marks the triangles that show from any side, with a small picture drawn from each. */
function seen(P, idx, shots = 37) {
  const keep = new Uint8Array(idx.length / 3), W = 620, H = 360, depth = new Float32Array(W * H), id = new Int32Array(W * H), sx = new Float32Array(P.length / 3), sy = new Float32Array(P.length / 3), sd = new Float32Array(P.length / 3);
  const views = [[0, 1.45]]; for (const tilt of [-0.14, 0.22, 0.75]) for (let k = 0; k < (shots - 1) / 3; k++) views.push([(k + (tilt > 0.5 ? 0.5 : 0)) / ((shots - 1) / 3) * Math.PI * 2, tilt]);
  for (const [turn, tilt] of views) {
    depth.fill(1e9); id.fill(-1); const s = Math.sin(turn), c = Math.cos(turn), a = Math.sin(tilt), b = Math.cos(tilt);
    for (let k = 0; k < sx.length; k++) { const x = P[k * 3], y = P[k * 3 + 1] - 0.75, z = P[k * 3 + 2], u = x * c - z * s, v = x * s + z * c; sx[k] = W / 2 + u * 104; sy[k] = H / 2 - (y * b - v * a) * 104; sd[k] = -(y * a + v * b); }
    for (let t = 0; t < idx.length; t += 3) {
      const [i, q, r] = [idx[t], idx[t + 1], idx[t + 2]], x0 = Math.max(0, Math.floor(Math.min(sx[i], sx[q], sx[r]))), x1 = Math.min(W - 1, Math.ceil(Math.max(sx[i], sx[q], sx[r]))), y0 = Math.max(0, Math.floor(Math.min(sy[i], sy[q], sy[r]))), y1 = Math.min(H - 1, Math.ceil(Math.max(sy[i], sy[q], sy[r])));
      const area = (sx[q] - sx[i]) * (sy[r] - sy[i]) - (sx[r] - sx[i]) * (sy[q] - sy[i]); if (Math.abs(area) < 1e-6) continue; let hit = false;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, w1 = ((px - sx[i]) * (sy[r] - sy[i]) - (sx[r] - sx[i]) * (py - sy[i])) / area, w2 = ((sx[q] - sx[i]) * (py - sy[i]) - (px - sx[i]) * (sy[q] - sy[i])) / area; if (w1 < -0.01 || w2 < -0.01 || w1 + w2 > 1.01) continue;
        hit = true; const d = sd[i] + w1 * (sd[q] - sd[i]) + w2 * (sd[r] - sd[i]), o = y * W + x; if (d < depth[o] - 1e-4) { depth[o] = d; id[o] = t / 3; }
      }
      if (!hit) { const x = Math.round((sx[i] + sx[q] + sx[r]) / 3), y = Math.round((sy[i] + sy[q] + sy[r]) / 3), d = (sd[i] + sd[q] + sd[r]) / 3; if (x >= 0 && y >= 0 && x < W && y < H && d < depth[y * W + x] + 0.004) { keep[t / 3] = 1; } }
    }
    for (const t of id) if (t >= 0) keep[t] = 1;
  }
  return keep;
}
const merge = (list) => { let v = 0, t = 0; for (const p of list) { v += p.P.length; t += p.idx.length; } const P = new Float32Array(v), N = new Float32Array(v), idx = new Uint32Array(t); let a = 0, b = 0; for (const p of list) { P.set(p.P, a); N.set(p.N, a); for (let k = 0; k < p.idx.length; k++) idx[b + k] = p.idx[k] + a / 3; a += p.P.length; b += p.idx.length; } return { P, N, idx }; };
/** Joins all corners that lie together into one skin without seams, and remembers every way each one faced. */
function weld({ P, N, idx }, grid = 0.0009) {
  const map = new Map(), out = [], faces = [], re = new Uint32Array(P.length / 3);
  for (let k = 0; k < re.length; k++) {
    const i = k * 3, key = Math.round(P[i] / grid) + "," + Math.round(P[i + 1] / grid) + "," + Math.round(P[i + 2] / grid); let q = map.get(key);
    if (q === undefined) { q = out.length / 3; map.set(key, q); out.push(P[i], P[i + 1], P[i + 2]); faces.push([]); }
    re[k] = q; const n = [N[i], N[i + 1], N[i + 2]]; if (!faces[q].some((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.94)) faces[q].push(n);
  }
  const t = [], had = new Set(); for (let k = 0; k < idx.length; k += 3) { const a = re[idx[k]], b = re[idx[k + 1]], c = re[idx[k + 2]]; if (a === b || b === c || a === c) continue; const key = [a, b, c].sort((x, y) => x - y).join(); if (had.has(key)) continue; had.add(key); t.push(a, b, c); }
  return { P: Float32Array.from(out), faces, idx: Uint32Array.from(t) };
}
/** Sorts a skin into the pieces that hang together, with the size of each. */
function pieces({ P, idx }) {
  const up = Int32Array.from({ length: P.length / 3 }, (_, k) => k), root = (k) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; };
  for (let k = 0; k < idx.length; k += 3) { const a = root(idx[k]); up[root(idx[k + 1])] = a; up[root(idx[k + 2])] = a; }
  const all = new Map(); for (let k = 0; k < idx.length; k += 3) { const r = root(idx[k]); let p = all.get(r); if (!p) all.set(r, (p = { lo: [9, 9, 9], hi: [-9, -9, -9], t: [] })); p.t.push(k); for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) { const v = P[idx[k + c] * 3 + q]; p.lo[q] = Math.min(p.lo[q], v); p.hi[q] = Math.max(p.hi[q], v); } }
  return [...all.values()].map((p) => ({ ...p, size: Math.hypot(...p.hi.map((h, q) => h - p.lo[q])) })).sort((a, b) => b.size - a.size);
}
/** Fewer triangles for the same shape. Panels stay whole. What will not fit is left out piece by piece, smallest first. */
function thin(mesh, most, error, whole = 0.3) {
  if (!most || !mesh.idx.length) return null;
  // Panes, doors and bumpers are never left out, only small things are.
  let best = mesh.idx; const list = pieces(mesh), large = list.filter((p) => p.size > whole).length;
  for (let share = 1; share > 0.02 && best.length / 3 > most; share *= 0.72) {
    const keep = list.slice(0, Math.max(1, large, Math.ceil(list.length * share))), idx = Uint32Array.from(keep.flatMap((p) => p.t.flatMap((t) => [mesh.idx[t], mesh.idx[t + 1], mesh.idx[t + 2]])));
    for (const e of share < 0.05 ? [error, error * 2, error * 5] : [error * 0.25, error * 0.5, error]) { [best] = MeshoptSimplifier.simplify(idx, mesh.P, 3, most * 3, e); if (best.length / 3 <= most * 1.05) break; }
  }
  return { ...mesh, idx: best };
}
/** For the view from far away: all corners within a small cube become one. The cube grows until little enough is left. */
function coarse(mesh, most) {
  for (let size = 0.02; ; size *= 1.22) {
    const map = new Map(), sum = [], faces = [], re = new Uint32Array(mesh.P.length / 3);
    for (const k of new Set(mesh.idx)) {
      const i = k * 3, key = Math.round(mesh.P[i] / size) + "," + Math.round(mesh.P[i + 1] / size) + "," + Math.round(mesh.P[i + 2] / size); let q = map.get(key); if (q === undefined) { q = sum.length; map.set(key, q); sum.push([0, 0, 0, 0]); faces.push([]); }
      for (let c = 0; c < 3; c++) sum[q][c] += mesh.P[i + c]; sum[q][3]++; re[k] = q; for (const n of mesh.faces[k]) if (!faces[q].some((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.8)) faces[q].push(n);
    }
    const t = [], had = new Set(); for (let k = 0; k < mesh.idx.length; k += 3) { const a = re[mesh.idx[k]], b = re[mesh.idx[k + 1]], c = re[mesh.idx[k + 2]]; if (a === b || b === c || a === c) continue; const key = [a, b, c].sort((x, y) => x - y).join(); if (!had.has(key)) { had.add(key); t.push(a, b, c); } }
    if (t.length / 3 <= most || size > 0.5) return { P: Float32Array.from(sum.flatMap((v) => [v[0] / v[3], v[1] / v[3], v[2] / v[3]])), faces, idx: Uint32Array.from(t) };
  }
}
/** Every corner faces the way the original did on this side of a crease. */
function dress({ P, faces, idx }) {
  const map = new Map(), pos = [], nor = [], out = new Uint32Array(idx.length);
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3], u = [0, 1, 2].map((r) => P[b + r] - P[a + r]), v = [0, 1, 2].map((r) => P[c + r] - P[a + r]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (let q = 0; q < 3; q++) {
      const i = idx[k + q], list = faces[i]; let at = 0, far = -2; list.forEach((m, j) => { const d = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) / l; if (d > far) { far = d; at = j; } });
      // A model whose triangles are wound the other way round still faces the way its normals say.
      if (far < 0) { far = 2; list.forEach((m, j) => { const d = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) / l; if (d < far) { far = d; at = j; } }); }
      const key = i * 64 + at; let w = map.get(key); if (w === undefined) { w = pos.length / 3; map.set(key, w); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nor.push(...list[at]); } out[k + q] = w;
    }
  }
  return { P: Float32Array.from(pos), N: Float32Array.from(nor), idx: out };
}
/** Packs one body: whole positions in half millimetres, facing in two bytes each, and the surface. */
function pack(list) {
  const map = new Map(), v = [], t = [];
  for (const { mesh, kind } of list) for (const i of mesh.idx) { const key = kind + ":" + i; let q = map.get(key); if (q === undefined) { q = v.length; map.set(key, q); v.push([mesh.P[i * 3], mesh.P[i * 3 + 1], mesh.P[i * 3 + 2], mesh.N[i * 3], mesh.N[i * 3 + 1], mesh.N[i * 3 + 2], kind]); } t.push(q); }
  const [re, count] = MeshoptEncoder.reorderMesh(Uint32Array.from(t), true, true), index = Uint32Array.from(t), b = new ArrayBuffer(count * 16), d = new DataView(b), moved = Array(count); v.forEach((q, k) => { if (re[k] < count) moved[re[k]] = q; }); for (let k = 0; k < index.length; k++) index[k] = re[t[k]];
  moved.forEach((q, k) => { for (let r = 0; r < 3; r++) { d.setInt16(k * 16 + r * 2, Math.round(q[r] * 2000), true); d.setInt16(k * 16 + 6 + r * 2, Math.round(q[3 + r] * 32767), true); } d.setUint8(k * 16 + 12, q[6]); });
  const ev = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(b), count, 16), ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4); return { ev, ei, count, indices: index.length };
}
/** Lacquer shows every facet, so painted panels are evened out the same way as on the car you drive. */
const dressed = ({ kind, mesh }) => { const m = dress(mesh); if (kind === part.paint && m.idx.length) m.N = smoothNormals(m.P, m.N, m.idx, 0.07); return { kind, mesh: m }; };
const head = [], blobs = []; let offset = 0; const add = (p) => { const h = { v: p.count, i: p.indices, at: offset, vb: p.ev.length, ib: p.ei.length }; blobs.push(p.ev, p.ei); offset += p.ev.length + p.ei.length; return h; };
const only = process.argv[2]?.split(",");
for (const car of cars) { if (only && !only.includes(car)) continue;
  const { parts, axles } = load("public/garage/" + car + ".glb"), body = parts.filter((p) => p.wheel < 0 && !hidden.test(p.name));
  // Traffic looks along +z, the garage along -z.
  for (const p of parts) for (let k = 0; k < p.P.length; k += 3) { p.P[k] *= -1; p.P[k + 2] *= -1; p.N[k] *= -1; p.N[k + 2] *= -1; }
  // The middle of the car is the middle of its length, as everywhere in traffic.
  let back = 9, front = -9; for (const p of body) for (let k = 2; k < p.P.length; k += 3) { back = Math.min(back, p.P[k]); front = Math.max(front, p.P[k]); }
  const mid = (back + front) / 2; for (const p of parts) for (let k = 2; k < p.P.length; k += 3) p.P[k] -= mid; for (const a of axles) a.z += mid;
  const all = merge(body), kinds = new Uint8Array(all.idx.length / 3); { let t = 0; for (const p of body) { kinds.fill(kindOf(p.name), t, t + p.idx.length / 3); t += p.idx.length / 3; } }
  const show = seen(all.P, all.idx), spot = new Map(), cell = (i) => Math.round(all.P[i * 3] / 0.001) + "," + Math.round(all.P[i * 3 + 1] / 0.001) + "," + Math.round(all.P[i * 3 + 2] / 0.001);
  for (let t = 0; t < show.length; t++) if (show[t]) for (let c = 0; c < 3; c++) spot.set(cell(all.idx[t * 3 + c]), 1);
  for (let t = 0; t < show.length; t++) if (!show[t]) for (let c = 0; c < 3; c++) if (spot.has(cell(all.idx[t * 3 + c]))) { show[t] = 1; break; }
  const by = new Map(); for (let t = 0; t < kinds.length; t++) if (show[t]) { const l = by.get(kinds[t]) ?? []; l.push(all.idx[t * 3], all.idx[t * 3 + 1], all.idx[t * 3 + 2]); by.set(kinds[t], l); }
  const skins = [...by].map(([kind, idx]) => ({ kind, mesh: weld({ P: all.P, N: all.N, idx: Uint32Array.from(idx) }) }));
  // The wheel of the front left corner, turned upright round its own middle, serves all four.
  const a0 = axles[0], mine = parts.filter((p) => p.wheel === 0 && !/caliper|brembo|metal/.test(p.name)), side = Math.sign(-a0.x) || 1, wheel = merge(mine), wk = new Uint8Array(wheel.idx.length / 3); { let t = 0; for (const p of mine) { const k = /tyre/.test(p.name) ? part.rubber : /black|disc/.test(p.name) ? part.black : part.chrome; wk.fill(k, t, t + p.idx.length / 3); t += p.idx.length / 3; } }
  for (let k = 0; k < wheel.P.length; k += 3) { wheel.P[k] = (wheel.P[k] + a0.x) * side; wheel.P[k + 1] -= a0.y; wheel.P[k + 2] = (wheel.P[k + 2] + a0.z) * side; wheel.N[k] *= side; wheel.N[k + 2] *= side; }
  { let t = 0, most = 0; for (let k = 0; k < wheel.P.length; k += 3) most = Math.max(most, Math.hypot(wheel.P[k + 1], wheel.P[k + 2]));
    for (const p of mine) { for (let q = 0; q < p.idx.length / 3; q++, t++) if (p.name === "tex_wheel") { let far = 0; for (let c = 0; c < 3; c++) { const i = wheel.idx[t * 3 + c] * 3; far += Math.hypot(wheel.P[i + 1], wheel.P[i + 2]) / 3; } if (far > most * 0.77) wk[t] = part.rubber; } } }
  const wl = new Map(); for (let t = 0; t < wk.length; t++) { const l = wl.get(wk[t]) ?? []; l.push(wheel.idx[t * 3], wheel.idx[t * 3 + 1], wheel.idx[t * 3 + 2]); wl.set(wk[t], l); }
  let half = 0, r = 0; for (let k = 0; k < wheel.P.length; k += 3) { half = Math.max(half, Math.abs(wheel.P[k])); r = Math.max(r, Math.hypot(wheel.P[k + 1], wheel.P[k + 2])); }
  const rolls = [...wl].map(([kind, idx]) => ({ kind, mesh: thin(weld({ P: wheel.P, N: wheel.N, idx: Uint32Array.from(idx) }), kind === part.rubber ? 520 : 1400, 0.03, 9) })).filter((q) => q.mesh);
  const level = (which, error, whole) => skins.map(({ kind, mesh }) => ({ kind, mesh: thin(mesh, budget[which][kind], error, kind === part.glass ? 0.16 : whole) })).filter((q) => q.mesh);
  const near = level("near", 0.004, 0.3).map(({ kind, mesh }) => ({ kind, mesh: mesh.idx.length / 3 > budget.near[kind] * 1.5 ? coarse(mesh, budget.near[kind] * 1.5) : mesh })), far = skins.filter((q) => budget.far[q.kind]).map(({ kind, mesh }) => ({ kind, mesh: coarse(thin(mesh, budget.far[kind] * 6, 0.01, 0.5), budget.far[kind]) })), lo = [9, 9, 9], hi = [-9, -9, -9]; for (const { mesh } of near) for (const i of mesh.idx) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], mesh.P[i * 3 + q]); hi[q] = Math.max(hi[q], mesh.P[i * 3 + q]); }
  // Far away the wheels are part of the body.
  const wheelsFar = [];
  for (const ax of axles) for (const { kind, mesh } of rolls) { const s = Math.sign(-ax.x), slim = dress(coarse(mesh, kind === part.rubber ? 64 : 44)), P = Float32Array.from(slim.P); for (let k = 0; k < P.length; k += 3) { P[k] = P[k] * s - ax.x; P[k + 1] += ax.y; P[k + 2] = P[k + 2] * s - ax.z; } const N = Float32Array.from(slim.N); for (let k = 0; k < N.length; k += 3) { N[k] *= s; N[k + 2] *= s; } wheelsFar.push({ kind, mesh: { P, N, idx: slim.idx } }); }
  const tri = (l) => l.reduce((s, q) => s + q.mesh.idx.length / 3, 0);
  head.push({ id: car, lo, hi, wheel: r, tyre: half * 2, axles: axles.map((a) => [+(-a.x).toFixed(3), +a.y.toFixed(3), +(-a.z).toFixed(3)]), near: add(pack(near.map(dressed))), far: add(pack([...far.map(dressed), ...wheelsFar])), roll: add(pack(rolls.map(dressed))) });
  console.log(car.padEnd(12), "seen", show.reduce((s, v) => s + v, 0), "of", show.length, "near", tri(near), "far", tri(far), "wheel", tri(rolls), "size", hi.map((h, q) => (h - lo[q]).toFixed(2)).join(" x "), "wheel r", r.toFixed(3));
}
// Sizes also drive the collisions, so the game needs them before the models arrive.
writeFileSync("src/citydrive/FleetCars.ts", "/** Written by scripts/fleet.mjs: the real size and the wheels of every model in public/fleet.bin. */\nexport const fleetCars = " + JSON.stringify(Object.fromEntries(head.map((h) => [h.id, { halfLength: +((h.hi[2] - h.lo[2]) / 2).toFixed(3), halfWidth: +(h.hi[0] * 0.93).toFixed(3), height: +h.hi[1].toFixed(3), wheel: +h.wheel.toFixed(3), tyre: +h.tyre.toFixed(3), wheels: h.axles }])), null, 1).replace(/\n\s{3,}/g, " ").replace(/\n  /g, "\n  ") + " as const;\nexport type FleetModel = keyof typeof fleetCars;\n");
const json = Buffer.from(JSON.stringify(head)), lead = Buffer.alloc(8); lead.writeUInt32LE(0x46454c47, 0); lead.writeUInt32LE(json.length, 4);
writeFileSync("public/fleet.bin", Buffer.concat([lead, json, ...blobs])); console.log("public/fleet.bin", ((8 + json.length + offset) / 1e3).toFixed(0) + " kB");
