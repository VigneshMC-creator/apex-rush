export type Car = "porsche" | "amg";
export type RoadMap = "city" | "highway" | "country";
export type Input = {
  gas: number;
  turn: number;
  drift: boolean;
  boost: boolean;
};
export const buildings = Array.from({ length: 64 }, (_, i) => ({
  x: ((i % 8) - 3.5) * 48,
  z: (Math.floor(i / 8) - 3.5) * 48,
  h: i % 3 === 0 ? 5 + (i % 2) * 2.5 : 8 + ((i * 7) % 19),
  w: 15 + (i % 3) * 2,
}));
// Keep the original 64 block IDs stable, then add the west, east and south districts.
for (let row = -4; row < 6; row++)
  for (let col = -6; col < 6; col++) {
    if (row < 4 && col >= -4 && col < 4) continue;
    const i = buildings.length;
    buildings.push({
      x: col * 48 + 24,
      z: row * 48 + 24,
      h: i % 3 === 0 ? 6 : 10 + ((i * 7) % 19),
      w: 15 + (i % 3) * 2,
    });
  }
const levels = [1, 5, 8, 4, 0, 0, 4, 8, 5, 1, 4];
export function elevation(z: number) {
  const cell = Math.max(0, Math.min(9, Math.floor(z / 48) + 4));
  const t = Math.min(1, Math.max(0, (z - (cell - 4) * 48 - 9) / 30));
  return levels[cell] + (levels[cell + 1] - levels[cell]) * t * t * (3 - 2 * t);
}
export function slope(z: number) {
  return (elevation(z + 1) - elevation(z - 1)) * 0.5;
}
export function exitAt(
  map: RoadMap,
  x: number,
  z: number,
): RoadMap | undefined {
  if (map !== "city") return z < -182 ? "city" : undefined;
  if (Math.abs(z) < 6 && Math.abs(x) > 284)
    return x > 0 ? "highway" : "country";
}
export const isPark = (b: { x: number; z: number }) =>
  (b.x === -24 && b.z === -24) ||
  (b.x === 72 && b.z === 72) ||
  (b.x === -168 && b.z === 120);
export const parking = buildings[35];
export const blockHalfWidth = 17;
export const sidewalkHeight = 0.16;
export const sidewalkStrips = 10;
export const sidewalkStripLength = (2 * blockHalfWidth) / sidewalkStrips;
export const porscheBodyOffset = { height: -0.56, length: -2.29 };
export const porscheAxles = [
  { x: -1.0382, y: 0.1889, width: 0.7784, radius: 0.3362, steering: true },
  { x: -3.4894, y: 0.1936, width: 0.7848, radius: 0.3535, steering: false },
];

export function sidewalkStrip(z: number, strip: number) {
  const start = z - blockHalfWidth + strip * sidewalkStripLength;
  return [elevation(start), elevation(start + sidewalkStripLength)] as const;
}

function cityBlock(x: number, z: number) {
  const col = Math.floor(x / 48);
  const row = Math.floor(z / 48);
  if (col < -6 || col >= 6 || row < -4 || row >= 6) return;
  const centerX = col * 48 + 24;
  const centerZ = row * 48 + 24;
  if (
    Math.abs(x - centerX) > blockHalfWidth ||
    Math.abs(z - centerZ) > blockHalfWidth
  )
    return;
  return { x: centerX, z: centerZ };
}

export function roadSurface(map: RoadMap, x: number, z: number) {
  if (map !== "city")
    return Math.abs(x) <= (map === "highway" ? 9 : 4.5) ? "asphalt" : "grass";
  const block = cityBlock(x, z);
  if (!block || (block.x === parking.x && block.z === parking.z))
    return "asphalt";
  return isPark(block) && Math.abs(x - block.x) > 1.5 ? "grass" : "concrete";
}

export function groundHeight(map: RoadMap, x: number, z: number) {
  if (map !== "city")
    return roadSurface(map, x, z) === "asphalt" ? 0.021 : 0.015;
  const block = cityBlock(x, z);
  if (!block) return elevation(z);
  if (block.x === parking.x && block.z === parking.z) {
    // The line and arrow paint are flat. The yellow rails and outer curbs
    // sit above the asphalt and carry the wheel if driven over.
    const dx = Math.abs(x - parking.x);
    const rail = Math.abs(z - 7.1) <= 0.15 && Math.abs(dx - 9.5) <= 7.5;
    return (
      elevation(z) + (rail || dx >= blockHalfWidth - 0.15 ? sidewalkHeight : 0)
    );
  }
  const fraction = (z - block.z + blockHalfWidth) / sidewalkStripLength;
  const strip = Math.min(sidewalkStrips - 1, Math.floor(fraction));
  const [low, high] = sidewalkStrip(block.z, strip);
  const extra = isPark(block) && Math.abs(x - block.x) <= 1.5 ? 0.0125 : 0;
  return low + (high - low) * (fraction - strip) + sidewalkHeight + extra;
}

export function benchParts(x: number, z: number, width = 1.7) {
  const footWidth = 0.1;
  const footDepth = 0.4;
  const supports = [-1, 1].map((side) => {
    const footX = x + side * (width / 2 - 0.2);
    const low = groundHeight("city", footX, z - footDepth / 2);
    const high = groundHeight("city", footX, z + footDepth / 2);
    return {
      x: footX,
      bottom: Math.min(low, high) - 0.015,
      top: Math.max(low, high),
    };
  });
  const seatBottom = Math.max(...supports.map((support) => support.top)) + 0.38;
  const seat = {
    x,
    y: seatBottom + 0.045,
    z,
    width,
    height: 0.09,
    depth: 0.48,
  };
  const back = {
    x,
    y: seatBottom + 0.255,
    z: z + 0.2,
    width,
    height: 0.34,
    depth: 0.08,
  };
  const feet = supports.map((support) => ({
    x: support.x,
    y: (seatBottom + support.bottom) / 2,
    z,
    width: footWidth,
    height: seatBottom - support.bottom,
    depth: footDepth,
  }));
  return { seat, back, feet };
}

export function tireContactHeight(
  map: RoadMap,
  x: number,
  z: number,
  yaw: number,
) {
  // Sample across the loaded tread so the edge of a curb can support a tire.
  const dx = Math.cos(yaw) * 0.105;
  const dz = -Math.sin(yaw) * 0.105;
  return Math.max(
    groundHeight(map, x, z),
    groundHeight(map, x + dx, z + dz),
    groundHeight(map, x - dx, z - dz),
  );
}

export function chassisContact(
  map: RoadMap,
  x: number,
  z: number,
  yaw: number,
  car: Car,
  result: { height: number; pitch: number; roll: number },
) {
  const [front, rear] = porscheAxles;
  const frontZ = car === "porsche" ? porscheBodyOffset.length - front.x : -1.31;
  const rearZ = car === "porsche" ? porscheBodyOffset.length - rear.x : 1.31;
  const frontWidth = car === "porsche" ? front.width : 0.83;
  const rearWidth = car === "porsche" ? rear.width : 0.85;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const fl = tireContactHeight(
    map,
    x + frontZ * sin - frontWidth * cos,
    z + frontZ * cos + frontWidth * sin,
    yaw,
  );
  const fr = tireContactHeight(
    map,
    x + frontZ * sin + frontWidth * cos,
    z + frontZ * cos - frontWidth * sin,
    yaw,
  );
  const rl = tireContactHeight(
    map,
    x + rearZ * sin - rearWidth * cos,
    z + rearZ * cos + rearWidth * sin,
    yaw,
  );
  const rr = tireContactHeight(
    map,
    x + rearZ * sin + rearWidth * cos,
    z + rearZ * cos - rearWidth * sin,
    yaw,
  );
  const frontHeight = (fl + fr) / 2;
  const rearHeight = (rl + rr) / 2;
  const forwardSlope = (frontHeight - rearHeight) / (rearZ - frontZ);
  result.pitch = Math.atan(forwardSlope);
  result.roll = Math.atan((fr + rr - fl - rl) / (2 * (frontWidth + rearWidth)));
  result.height = Math.max(
    groundHeight(map, x, z) - 0.045,
    frontHeight + frontZ * forwardSlope,
  );
}

export const parked = [
  [-33, 29],
  [-30, 29],
  [-18, 29],
  [-15, 29],
  [-33, 14],
  [-15, 14],
];
export const vehicles = 16 + parked.length;
const steeringWheelLock = 2.5 * 2 * Math.PI;
const steeringWheelSpeed = 3.5 * 2 * Math.PI;

export class Drive {
  previousX = 0;
  previousZ = 0;
  previousYaw = 0;
  previousPitch = 0;
  previousRoll = 0;
  trafficTime = 0;
  impact = 0;
  traffic = Array.from({ length: vehicles }, () => ({
    x: 0,
    z: 0,
    yaw: 0,
    vx: 0,
    vz: 0,
  }));
  x = 0;
  z = 0;
  yaw = 0;
  yawRate = 0;
  private handbrake = 0;
  vx = 0;
  vz = 0;
  steer = 0;
  private steeringWheel = 0;
  private previousSteeringWheel = 0;
  previousWheelDistance = 0;
  wheelDistance = 0;
  braking = false;
  tireSlip = 0;
  pitch = 0;
  roll = 0;
  speed = 0;
  score = 0;
  acc = 0;
  gear = 1;
  map: RoadMap = "city";
  constructor(map: RoadMap = "city") {
    this.map = map;
    if (map === "city") {
      this.previousX = this.x = parking.x;
      this.previousZ = this.z = parking.z + 5;
    }
  }
  reset(map = this.map) {
    Object.assign(this, new Drive(map));
  }
  step(input: Input, car: Car, delta: number) {
    this.acc += Math.min(delta, 0.05);
    while (this.acc >= 1 / 120) {
      this.previousX = this.x;
      this.previousZ = this.z;
      this.previousYaw = this.yaw;
      this.previousPitch = this.pitch;
      this.previousRoll = this.roll;
      this.previousWheelDistance = this.wheelDistance;
      this.previousSteeringWheel = this.steeringWheel;
      this.trafficTime += 1 / 120;
      this.tick(input, car, 1 / 120);
      this.acc -= 1 / 120;
    }
  }
  get alpha() {
    return Math.max(0, Math.min(1, this.acc * 120));
  }
  get renderSteeringWheel() {
    return (
      this.previousSteeringWheel +
      (this.steeringWheel - this.previousSteeringWheel) * this.alpha
    );
  }
  get renderTime() {
    return Math.max(0, this.trafficTime - (1 - this.alpha) / 120);
  }
  tick(k: Input, car: Car, dt: number) {
    const p = car === "porsche",
      sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    let f = -sin * this.vx - cos * this.vz,
      l = cos * this.vx - sin * this.vz;
    const old = f;
    const surface = roadSurface(this.map, this.x, this.z);
    const grip = surface === "concrete" ? 0.86 : surface === "grass" ? 0.42 : 1;
    const rollingResistance =
      surface === "concrete" ? 0.18 : surface === "grass" ? 0.62 : 0.12;
    const roadWheelLock = p ? 0.59 : 0.52;
    const target =
      ((k.turn - (k.drift ? Math.max(-0.22, Math.min(0.22, l * 0.035)) : 0)) *
        roadWheelLock) /
      (1 + Math.abs(f) * 0.065);
    this.steer += (target - this.steer) * (1 - Math.exp(-9 * dt));
    const wheelTarget = (this.steer / roadWheelLock) * steeringWheelLock;
    const wheelTravel = steeringWheelSpeed * dt;
    this.steeringWheel += Math.max(
      -wheelTravel,
      Math.min(wheelTravel, wheelTarget - this.steeringWheel),
    );
    const braking = k.gas * f < -0.5;
    this.braking = braking;
    const traction = (p ? 11.7 : 11.2) * grip;
    const engine =
      (p ? 8.4 : 7.6) *
      (k.boost ? 1.45 : 1) *
      Math.max(0.12, 1 - Math.abs(f) / 85) *
      grip;
    const driveForce = Math.min(traction, braking ? 13 * grip : engine) * k.gas;
    f += (driveForce - 0.0045 * f * Math.abs(f) - rollingResistance * f) * dt;
    if (this.map === "city" && Math.abs(f) > 0.2)
      f += 9.81 * slope(this.z) * cos * dt;
    f = Math.max(-12, Math.min(83, f));

    // Braking and cornering draw on the same available tire force. The
    // geometric steering angle still governs parking and other low speeds.
    const requestedYaw = (f * Math.tan(this.steer)) / (p ? 2.46 : 2.63);
    this.handbrake +=
      (Number(k.drift) - this.handbrake) *
      (1 - Math.exp(-(k.drift ? 12 : 5) * dt));
    const forceShare = driveForce / traction;
    const lateralLimit =
      traction * Math.sqrt(Math.max(0.16, 1 - forceShare ** 2));
    const yawLimit = lateralLimit / Math.max(Math.abs(f), 1);
    const desiredYaw = Math.max(-yawLimit, Math.min(yawLimit, requestedYaw));
    const drift =
      this.handbrake * Math.min(1, Math.max(0, (Math.abs(f) - 3) / 5));
    const targetYaw = desiredYaw * (1 + 0.22 * drift);
    this.yawRate += (targetYaw - this.yawRate) * (1 - Math.exp(-11 * dt));
    const rate = Math.abs(f) < 0.12 ? 0 : this.yawRate;
    this.yaw += rate * dt;
    l += rate * f * dt;
    l *= Math.exp(-(p ? 9 : 7) * (1 - 0.8 * drift) * grip * dt);
    const overload = Math.max(0, Math.abs(requestedYaw * f) - lateralLimit);
    this.tireSlip = Math.max(
      drift * Math.min(1, Math.abs(f) / 30 + Math.abs(l) / 4),
      Math.min(0.65, overload / (traction * 1.7)),
      braking && Math.abs(f) > 17 ? Math.min(0.38, Math.abs(f) / 120) : 0,
    );
    f *= Math.exp(-0.56 * drift * dt);
    if (Math.abs(f) > 8) this.score += drift * Math.abs(l) * dt * 10;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    this.vx = -s * f + c * l;
    this.vz = -c * f - s * l;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (this.map === "city")
      for (const b of buildings) {
        if (b === parking || isPark(b)) continue;
        const r = b.w / 2 + 1.2,
          dx = this.x - b.x,
          dz = this.z - b.z;
        if (Math.abs(dx) < r && Math.abs(dz) < r) {
          if (r - Math.abs(dx) < r - Math.abs(dz)) {
            this.x = b.x + Math.sign(dx || 1) * r;
            if (this.vx * dx < 0) this.vx *= -0.15;
          } else {
            this.z = b.z + Math.sign(dz || 1) * r;
            if (this.vz * dz < 0) this.vz *= -0.15;
          }
        }
      }
    const edge = this.map === "city" ? 293 : this.map === "highway" ? 8 : 4;
    if (Math.abs(this.x) > edge) {
      this.x = Math.sign(this.x) * edge;
      if (this.x * this.vx > 0) this.vx *= -0.2;
    }
    const end = this.map === "city" ? (this.z > 0 ? 293 : 197) : 191;
    if (Math.abs(this.z) > end) {
      this.z = Math.sign(this.z) * end;
      if (this.z * this.vz > 0) this.vz *= -0.2;
    }
    this.impact *= Math.exp(-5 * dt);
    for (let i = 0; i < (this.map === "city" ? vehicles : 6); i++) {
      const t = this.traffic[i];
      trafficPose(this.map, i, this.trafficTime, t);
      const dx = this.x - t.x,
        dz = this.z - t.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const a = Math.cos(this.yaw),
        b = Math.sin(this.yaw),
        c = Math.cos(t.yaw),
        d = Math.sin(t.yaw);
      let depth = Infinity,
        nx = 0,
        nz = 0;
      for (let j = 0; j < 4; j++) {
        const x = j === 0 ? a : j === 1 ? b : j === 2 ? c : d,
          z = j === 0 ? -b : j === 1 ? a : j === 2 ? -d : c;
        const dist = dx * x + dz * z;
        const overlap =
          0.94 * Math.abs(x * a - z * b) +
          2.25 * Math.abs(x * b + z * a) +
          0.92 * Math.abs(x * c - z * d) +
          2.05 * Math.abs(x * d + z * c) -
          Math.abs(dist);
        if (overlap <= 0) {
          depth = 0;
          break;
        }
        if (overlap < depth) {
          depth = overlap;
          nx = x * (dist < 0 ? -1 : 1);
          nz = z * (dist < 0 ? -1 : 1);
        }
      }
      if (depth > 0) {
        this.x += nx * (depth + 0.015);
        this.z += nz * (depth + 0.015);
        const vn = (this.vx - t.vx) * nx + (this.vz - t.vz) * nz;
        if (vn < 0) {
          this.vx -= 1.12 * vn * nx;
          this.vz -= 1.12 * vn * nz;

          this.impact = Math.max(this.impact, Math.min(1, -vn / 15));
        }
      }
    }
    this.wheelDistance -= (s * this.vx + c * this.vz) * dt;
    this.speed = Math.hypot(this.vx, this.vz) * 3.6;
    this.gear = f < -0.3 ? -1 : Math.min(6, 1 + Math.floor(this.speed / 35));
    this.pitch +=
      (-Math.max(-0.06, Math.min(0.06, ((f - old) / dt) * 0.006)) -
        this.pitch) *
      dt *
      7;
    this.roll +=
      (Math.max(-0.09, Math.min(0.09, rate * f * 0.009)) - this.roll) * dt * 7;
    this.pitch -= this.impact * 0.0004;
  }
}

export function trafficPose(
  map: RoadMap,
  i: number,
  time: number,
  out: { x: number; z: number; yaw: number; vx: number; vz: number },
) {
  if (map === "city" && i >= 16) {
    const [x, z] = parked[i - 16];
    out.x = x;
    out.z = z;
    out.yaw = z === 29 ? Math.PI : 0;
    out.vx = out.vz = 0;
    return;
  }
  const horizontal = map === "city" && i % 2 === 0;
  const sign = i % 4 < 2 ? 1 : -1;
  let speed = 7 + (i % 3),
    v = ((time * speed + i * 57) % 376) - 188;
  let lane = sign * (map === "country" ? 2.2 : 2.65);
  if (map === "city") {
    // One block per cycle. Each car stops 12 m before the next intersection.
    const local = time + (horizontal ? 0 : 8),
      t = local % 16;
    const u = Math.min(1, t / 7);
    speed = (48 * 6 * u * (1 - u)) / 7;
    v =
      ((Math.floor(local / 16) + i * 3 + u * u * (3 - 2 * u) + 0.75) %
        (horizontal ? 12 : 10)) *
        48 -
      (horizontal ? 288 : 192);
    lane += ((Math.floor(i / 2) % 5) - 2) * 48;
  }
  v *= sign;
  if (map === "city" && !horizontal && sign < 0) v += 96;
  speed *= sign;
  out.x = horizontal ? v : lane;
  out.z = horizontal ? lane : v;
  out.yaw = (horizontal ? Math.PI / 2 : 0) + (sign < 0 ? Math.PI : 0);
  out.vx = horizontal ? speed : 0;
  out.vz = horizontal ? 0 : speed;
}
export function green(time: number, horizontal: boolean) {
  return (time + (horizontal ? 0 : 8)) % 16 < 7;
}
