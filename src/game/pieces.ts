import * as T from "three";

/** Where the Porsche's folded-down sun visors and their clips sit, on both sides. */
export const visorSpace = (p: T.Vector3) =>
  p.x > -2.3 && p.x < -2.11 && p.y > 0.998 && p.y < 1.065 && Math.abs(p.z) > 0.12 && Math.abs(p.z) < 0.51;

/** The triangles of a model without the loose pieces that lie wholly inside a
 * space. A larger piece that only reaches into it, like the roof lining, stays whole. */
export function withoutPieces(geo: T.BufferGeometry, matrix: T.Matrix4, inside: (p: T.Vector3) => boolean) {
  const at = geo.attributes.position, index = geo.index!, p = new T.Vector3();
  // Corners at one place belong together even where the surface is split there.
  const within = new Uint8Array(at.count), same = new Map<string, number>(), root = new Int32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    root[i] = i;
    p.fromBufferAttribute(at, i).applyMatrix4(matrix);
    if (!inside(p)) continue;
    within[i] = 1;
    const key = p.toArray().map((n) => Math.round(n * 2000)).join();
    const first = same.get(key);
    if (first === undefined) same.set(key, i);
    else root[i] = first;
  }
  const find = (i: number) => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  const attached: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)].filter((v) => within[v]);
    for (const v of corners) root[find(v)] = find(corners[0]);
    if (corners.length && corners.length < 3) attached.push(corners[0]);
  }
  const stays = new Set(attached.map(find)), keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    if (!within[a] || !within[b] || !within[c] || stays.has(find(a))) keep.push(a, b, c);
  }
  return keep;
}
