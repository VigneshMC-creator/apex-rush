import { useEffect, useMemo, useState } from "react";
import * as T from "three";
import type { Controls } from "./DriveScene";
import { snowX,duneX,passX,valleyLoop, valleyRoute, valleyStops, cityBounds, cityGrid, elevation, linkCenter, parkLinkAt, parkLinks } from "./physics";
export type Point = { x: number; z: number; name?: string };
const streets = [
  "Westgate",
  "Orchard",
  "Lake",
  "Grove",
  "Palm",
  "Market",
  "Central",
  "Garden",
  "Studio",
  "Cedar",
  "Museum",
  "Harbour",
  "Eastgate",
];
const avenues = [
  "Summit",
  "Ridge",
  "Vista",
  "Cinema",
  "Sunset",
  "Station",
  "Marina",
  "Rose",
  "Hill",
  "Maple",
  "Southbank",
  "Foundry",
  "Skyline",
];
const snap = (n: number) => Math.round(n / 48) * 48;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
export const tollywoodLookout = { name: "Tollywood lookout", x: 0, z: -192 };
export const places: Point[] = [
  { name: "Central parking", x: -24, z: 29 },
  tollywoodLookout,
  { name: "Garden Park", x: 48, z: 48 },
  { name: "Lake Park", x: -192, z: 96 },
  { name: "Sunset Park", x: -48, z: 0 },
  { name: "Ridge Road", x: -48, z: -144 },
  { name: "Southbank", x: 96, z: 288 },
  { name: "Foundry District", x: -48, z: 336 },
  { name: "Skyline Park", x: 48, z: 384 },
  ...parkLinks.map(link => ({ name: link.name, x: 72, z: link.z })),
  { name: "Highway exit", x: 288, z: 0 },
  { name: "Country exit", x: -288, z: 0 },
];
const returns = [{ x: 0, z: -183, name: "Return to V City" }];
export function pin(x: number, z: number): Point {
  x = clamp(snap(x), cityBounds.west, cityBounds.east);
  z = clamp(snap(z), cityBounds.north, cityBounds.south);
  return {
    x,
    z,
    name:
      streets[x / 48 - cityGrid.west] +
      " / " +
      avenues[z / 48 - cityGrid.north],
  };
}
const inside = (p: Point) => p.x < -7 && p.x > -41 && p.z > 6 && p.z < 42;
export function route(start: Point, end: Point): Point[] {
  const link = parkLinks.find((candidate) => end.name === candidate.name);
  if (link) {
    const entry = start.x < 72 ? 48 : 96;
    const approach = route(start, { x: entry, z: link.z });
    for (let n = 1; n <= 12; n++) {
      const x = entry + (72 - entry) * n / 12;
      approach.push({ x, z: linkCenter(x, link) });
    }
    return approach;
  }
  const points = [start];
  let x = start.x,
    z = start.z;
  const add = (a: number, b: number) => {
    if (Math.hypot(a - x, b - z) > 0.1) points.push({ x: a, z: b });
    x = a;
    z = b;
  };
  if (inside(start) && inside(end)) {
    add(end.x, z);
    add(end.x, end.z);
    return points;
  }
  if (inside(start) && !inside(end)) {
    add(-24, z);
    add(-24, 0);
  }
  const tx = end.x,
    tz = inside(end) ? 0 : end.z;
  if (Math.abs(x - snap(x)) < Math.abs(z - snap(z))) {
    add(snap(x), z);
    add(x, tz);
  } else {
    add(x, snap(z));
    if (inside(end) && Math.abs(z) > 1) {
      add(snap(x), z);
      add(x, 0);
    }
    add(tx, z);
  }
  add(tx, tz);
  add(tx, end.z);
  return points;
}
function street(p: Point) {
  if (inside(p)) return "Central parking";
  const link = parkLinkAt(p.x, p.z);
  if (link) return link.name;
  return Math.abs(p.x - snap(p.x)) < Math.abs(p.z - snap(p.z))
    ? streets[
        clamp(Math.round(p.x / 48) - cityGrid.west, 0, streets.length - 1)
      ] + " St"
    : avenues[
        clamp(Math.round(p.z / 48) - cityGrid.north, 0, avenues.length - 1)
      ] + " Rd";
}
export function drawMap(
  ctx: CanvasRenderingContext2D,
  c: Controls,
  s: Point & { yaw: number },
) {
  const city = c.map === "city",
    target = c.destination;
  const zoom = target?.name
    ? Math.min(
        2.25,
        193 / (Math.abs(s.x - target.x) + 4),
        98 / (Math.abs(s.z - target.z) + 4),
      )
    : 1.43;
  const X = (v: number) => 240 + (v - s.x) * zoom,
    Z = (v: number) => 147 + (v - s.z) * zoom;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 490, 336);
  ctx.clip();
  ctx.lineWidth = city ? Math.max(3, zoom * 6) : 20;
  ctx.strokeStyle = "#31455a";
  ctx.beginPath();
  if(c.map==="alpine"||c.map==="dunes"||c.map==="snow"){for(let i=s.z-280;i<s.z+280;i+=2)ctx.lineTo(X((c.map==="snow"?snowX:c.map==="dunes"?duneX:passX)(i)),Z(i))} else if(c.map==="valley"){
    ctx.lineWidth=Math.max(3,zoom*10);
    for(const p of valleyLoop) ctx.lineTo(X(p.x),Z(p.z));
    ctx.closePath();
  } else for (let i: number = cityGrid.west; i <= cityGrid.east; i++) {
    if (!city && i !== 0) continue;
    ctx.moveTo(X(i * 48), Z(cityBounds.north));
    ctx.lineTo(X(i * 48), Z(city ? cityBounds.south : 192));
  }
  if (city) {
    for (let i = cityGrid.north; i <= cityGrid.south; i++) {
      ctx.moveTo(X(cityBounds.west), Z(i * 48));
      ctx.lineTo(X(cityBounds.east), Z(i * 48));
    }
    for (const link of parkLinks) {
      ctx.moveTo(X(48), Z(link.z));
      for (let x = 50; x <= 96; x += 2) ctx.lineTo(X(x), Z(linkCenter(x, link)));
    }
  }
  ctx.stroke();
  let text = city
    ? street(s)
    : c.map === "highway"
      ? "Highway"
      : c.map==="snow"?"Frost Summit · "+Math.max(0,30+s.z/1000).toFixed(1)+" km": c.map==="dunes"?"Sand Dunes · "+(12+s.z/1000).toFixed(1)+" km": c.map==="valley" ? "Ember Valley" : c.map==="alpine"?"Alpine Pass · "+Math.max(0,32+s.z/1000).toFixed(1)+" km" : "Country road";
  if (target) {
    const points = c.map==="valley" ? valleyRoute(s,target) : route(s, target);
    ctx.strokeStyle = "#ffbd57";
    ctx.lineWidth = 9;
    ctx.beginPath();
    let distance = 0;
    points.forEach((p, i) => {
      if (i)
        distance += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      ctx.lineTo(X(p.x), Z(p.z));
    });
    ctx.stroke();
    ctx.fillStyle = "#ff6d56";
    ctx.beginPath();
    ctx.arc(X(target.x), Z(target.z), 12, 0, Math.PI * 2);
    ctx.fill();
    const next = points.find((p) => Math.hypot(p.x - s.x, p.z - s.z) > 5);
    const a = next ? Math.atan2(s.x - next.x, s.z - next.z) - s.yaw : 0;
    const turn =
      Math.cos(a) < -0.72
        ? "U-turn"
        : Math.abs(Math.sin(a)) < 0.56
          ? "Ahead"
          : Math.sin(a) > 0
            ? "Left"
            : "Right";
    text = distance < 5 ? "Arrived" : turn + "  " + Math.round(distance) + " m";
    ctx.fillStyle = "#fff";
    ctx.font = "bold 41px Arial";
    ctx.fillText(target.name || "Pin", 54, 53, 410);
  }
  ctx.fillStyle = "#091420";
  ctx.fillRect(0, 246, 490, 90);
  ctx.font = "bold 46px Arial";
  ctx.fillStyle = "#fff";
  ctx.fillText(text, 78, 305, 392);
  ctx.translate(240, 147);
  ctx.rotate(-s.yaw);
  ctx.fillStyle = "#63eeff";
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(22, 24);
  ctx.lineTo(0, 12);
  ctx.lineTo(-22, 24);
  ctx.fill();
  ctx.restore();
}
export function Navigation({
  c,
  close,
  startLookout,
}: {
  c: Controls;
  close: () => void;
  startLookout: () => void;
}) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => refresh((t) => t + 1), 400);
    return () => clearInterval(timer);
  }, []);
  const city = c.map === "city",
    valley = c.map==="valley",
    list = valley ? valleyStops : city ? places : returns,
    here = c.here || places[0];
  const set = (p?: Point) => {
    c.destination = p;
    c.media = false;
    refresh((t) => t + 1);
  };
  if(c.map==="snow")return <section className="routing"><strong>Frost Summit</strong><p>{Math.max(0,30+here.z/1000).toFixed(1)} km to Alpine Pass · Return to Sand Dunes</p><button onClick={()=>set()}>Return to drive</button></section>;
  if(c.map==="dunes")return <section className="routing"><strong>Sand Dunes</strong><p>{(12+here.z/1000).toFixed(1)} km north to Frost Summit · South to V City</p><button onClick={()=>set()}>Return to drive</button></section>;
  if(c.map==="alpine")return <section className="routing"><strong>Alpine Pass</strong>
     <p>{(32+here.z/1000).toFixed(1)} km north to Ember Valley · {Math.abs(here.z/1000).toFixed(1)} km south to City</p>
     <button onClick={()=>set()}>Return to drive</button></section>;
  return (
    <section className="routing">
      <strong>Navigation</strong>
      <small>{city ? street(here) : c.map}</small>
      <svg
        viewBox={
          valley ? "-650 -1120 860 2240" : city
            ? `${cityBounds.west - 23} ${cityBounds.north - 19} ${cityBounds.east - cityBounds.west + 46} ${cityBounds.south - cityBounds.north + 42}`
            : "-100 -211 200 422"
        }
        aria-label="Destination map"
        onClick={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            m.inverse(),
          );
          const hit = list.find((v) => Math.hypot(p.x - v.x, p.y - v.z) < 23);
          if(valley){set(list.reduce((a,b)=>Math.hypot(p.x-a.x,p.y-a.z)<Math.hypot(p.x-b.x,p.y-b.z)?a:b));return}
          set(hit || (city ? pin(p.x, p.y) : returns[0]));
        }}
      >
        {valley ? <polygon points={valleyLoop.map(p=>p.x+","+p.z).join(" ")} stroke="#8eaabb" strokeWidth={22} fill="none"/> : streets.map((_, i) =>
          city || i === -cityGrid.west ? (
            <path
              key={i}
              d={`M${(i + cityGrid.west) * 48} ${cityBounds.north}v${(city ? cityBounds.south : 192) - cityBounds.north}`}
            />
          ) : null,
        )}
        {city &&
          avenues.map((_, i) => (
            <path
              key={i}
              d={`M${cityBounds.west} ${(i + cityGrid.north) * 48}h${cityBounds.east - cityBounds.west}`}
            />
          ))}
        {city && parkLinks.map(link => (
          <path key={link.name} fill="none"
            d={Array.from({ length: 25 }, (_, i) => {
              const x = 48 + 2 * i;
              return `${i ? "L" : "M"}${x} ${linkCenter(x, link)}`;
            }).join("")}
          />
        ))}
        {c.destination && (
          <polyline
            fill="none"
            stroke="#ffbc64"
            strokeWidth="8"
            points={(valley?valleyRoute:route)(here, c.destination)
              .map((p) => p.x + "," + p.z)
              .join(" ")}
          />
        )}
        {list.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.z} fill="#ffbf64" r="10" />
            <text
              x={p.x}
              y={p.z + (i === 1 ? 35 : -14)}
              textAnchor={p.x < -180 ? "start" : p.x > 180 ? "end" : "middle"}
            >
              {p.name}
            </text>
          </g>
        ))}
        <circle
          cx={here.x}
          cy={here.z}
          r="11"
          stroke="#fff"
          strokeWidth="3"
          fill="#19cffe"
        />
        {c.destination && (
          <circle
            cx={c.destination.x}
            cy={c.destination.z}
            r="16"
            fill="none"
            stroke="#ff725d"
            strokeWidth="5"
          />
        )}
      </svg>
      <select
        aria-label="Destination"
        value={c.destination?.name || ""}
        onChange={(e) => set(list.find((v) => v.name === e.target.value))}
      >
        <option value="">Choose a destination</option>
        {list.map((p) => (
          <option key={p.name}>{p.name}</option>
        ))}
        {c.destination && !list.includes(c.destination) && (
          <option>{c.destination.name}</option>
        )}
      </select>
      <button onClick={close}>Show in cockpit</button>
      <button onClick={() => set()}>Clear route</button>
      {city && (
        <button onClick={startLookout}>Sunset drive to Tollywood</button>
      )}
    </section>
  );
}

// One atlas and one draw call for the street signs at each crossing.
export function StreetSigns() {
  const { map, g } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 2048;
    const rowHeight = 72;
    const ctx = canvas.getContext("2d")!;
    ctx.font = "bold 52px Arial";
    ctx.textAlign = "center";
    const labels = [
      ...streets.map((s) => s + " St"),
      ...avenues.map((s) => s + " Rd"),
      "HIGHWAY EXIT",
      "COUNTRY EXIT",
    ];
    labels.forEach((label, i) => {
      ctx.fillStyle =
        i >= streets.length + avenues.length ? "#bd5623" : "#135658";
      ctx.fillRect(0, i * rowHeight, 512, rowHeight);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, 256, i * rowHeight + 55, 484);
    });
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const pos: number[] = [],
      uv: number[] = [];
    function sign(
      x: number,
      y: number,
      z: number,
      a: number,
      i: number,
      w = 2.9,
    ) {
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [1, 1],
        [0, 1],
        [0, 0],
      ]) {
        pos.push(
          x + Math.cos(a) * (u - 0.5) * w,
          y + v * w * 0.15,
          z - Math.sin(a) * (u - 0.5) * w,
        );
        uv.push(0.004 + 0.992 * u, 1 - (rowHeight * (i + 1) - 2 - (rowHeight - 4) * v) / canvas.height);
      }
    }
    for (let j = 0; j < avenues.length; j++)
      for (let i = 0; i < streets.length; i++) {
        const x = (i + cityGrid.west) * 48,
          z = (j + cityGrid.north) * 48,
          h = elevation(z) + 2.56;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          sign(
            x + 6 * Math.cos(a) + 8.12 * Math.sin(a),
            h,
            z - 6 * Math.sin(a) + 8.12 * Math.cos(a),
            a,
            k % 2 ? i : streets.length + j,
          );
        }
      }
    sign(282, 4, 0, -Math.PI / 2, streets.length + avenues.length, 8);
    sign(-282, 4, 0, Math.PI / 2, streets.length + avenues.length + 1, 8);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return { map, g };
  }, []);
  useEffect(
    () => () => {
      map.dispose();
      g.dispose();
    },
    [map, g],
  );
  return (
    <mesh geometry={g}>
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}
