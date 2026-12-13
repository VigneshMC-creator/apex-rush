import * as T from "three";

// The exported car points along +X. These centers and radii are the
// midpoints and half-height of the four tire bounds in model metres.
export const wheelAxles = [
  { x: -1.0382, y: 0.1889, width: 0.7784, radius: 0.3362, steering: true },
  { x: -3.4894, y: 0.1936, width: 0.7848, radius: 0.3535, steering: false },
];
export const wheelCenters = wheelAxles.flatMap((axle) =>
  [-1, 1].map((side) => ({
    ...axle,
    pivot: new T.Vector3(axle.x, axle.y, side * axle.width),
  })),
);

export function splitWheelGeometry(
  source: T.BufferGeometry,
  modelMatrix: T.Matrix4,
  include: (center: T.Vector3, wheel: (typeof wheelCenters)[number]) => boolean,
) {
  const groups = partitionFaces(source, 5, (point) => {
    point.applyMatrix4(modelMatrix);
    const axle = point.x > -2.25 ? 0 : 2;
    const wheel = axle + (point.z > 0 ? 1 : 0);
    return include(point, wheelCenters[wheel]) ? wheel : 4;
  });
  return { wheels: groups.slice(0, 4), body: groups[4] };
}

export function partitionFaces(
  source: T.BufferGeometry,
  groupCount: number,
  classify: (center: T.Vector3) => number,
) {
  const positions = source.getAttribute("position");
  const index = source.getIndex();
  if (!index) throw new Error("Expected indexed Porsche geometry");
  const groups: number[][] = Array.from({ length: groupCount }, () => []);
  const point = new T.Vector3();
  const center = new T.Vector3();

  for (let face = 0; face < index.count; face += 3) {
    const a = index.getX(face),
      b = index.getX(face + 1),
      c = index.getX(face + 2);
    center.fromBufferAttribute(positions, a);
    center.add(point.fromBufferAttribute(positions, b));
    center.add(point.fromBufferAttribute(positions, c));
    center.multiplyScalar(1 / 3);
    groups[classify(center)].push(a, b, c);
  }

  return groups.map((indices) => {
    if (!indices.length) return undefined;
    // Reuse the source attributes, including its normals and UVs.
    const subset = new T.BufferGeometry();
    for (const name in source.attributes)
      subset.setAttribute(name, source.getAttribute(name));
    subset.setIndex(indices);
    return subset;
  });
}
