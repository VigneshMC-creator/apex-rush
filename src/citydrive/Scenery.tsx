import * as T from "three";
import { useEffect, useMemo } from "react";

function surface(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c.getContext("2d")!;
}
function finish(x: CanvasRenderingContext2D) {
  const t = new T.CanvasTexture(x.canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function rng(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function asphaltTexture() {
  const size = 1024,
    x = surface(size),
    r = rng(31),
    image = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const u = i % size,
      v = i >> 10;
    const n =
      64 +
      (r() + r() - 1) * 48 +
      (r() < 0.035 ? 42 : 0) +
      3 * Math.cos(u * 0.02454) * Math.sin(v * 0.01227);
    const k = i * 4;
    image.data[k] = n;
    image.data[k + 1] = n + 2;
    image.data[k + 2] = n + 6;
    image.data[k + 3] = 255;
  }
  x.putImageData(image, 0, 0);
  for (let i = 0; i < 95; i++) {
    x.strokeStyle = i % 2 ? "#18192065" : "#87848745";
    x.lineWidth = 1 + r() * 2;
    x.beginPath();
    let a = r() * size,
      b = r() * size;
    x.moveTo(a, b);
    for (let j = 0; j < 9; j++)
      x.lineTo((a += r() * 7 - 2), (b += r() * 10 - 3));
    x.stroke();
  }
  const map = finish(x);
  map.repeat.set(32, 32);
  return map;
}
export function facade(emission = false) {
  const x = surface(512),
    r = rng(73);
  x.fillStyle = emission ? "black" : "#abaaa5";
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 6; j++) {
      const a = i * 102.4 + 10,
        b = j * 85.33 + 9;
      const light = r(),
        shade = r();
      if (emission && light < 0.51) continue;
      const g = x.createLinearGradient(a, b, a, b + 60);
      g.addColorStop(
        0,
        emission ? (shade > 0.35 ? "#ffe1a1" : "#bcdff9") : "#637888",
      );
      g.addColorStop(1, emission ? "#99562f" : "#233846");
      x.fillStyle = g;
      x.fillRect(a, b, 82, 60);
      x.fillStyle = emission ? "#180f12" : "#252c32";
      x.fillRect(a + 39, b, 3, 60);
      x.fillRect(a, b + 12, 82, 2);
      if (shade > 0.6) x.fillRect(a, b, 82, 24);
      if (!emission) {
        x.fillStyle = "#d4d2cb";
        x.fillRect(a - 4, b + 60, 90, 4);
      }
    }
  return finish(x);
}
function wood() {
  const x = surface(256),
    r = rng(109);
  x.fillStyle = "#ffebc5";
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    x.fillStyle = "rgba(109,57,22," + r() * 0.23 + ")";
    x.fillRect(r() * 256, r() * 256, 1 + r() * 2, 15 + r() * 120);
  }
  for (let i = 0; i < 256; i += 32) {
    x.fillStyle = "#865432";
    x.fillRect(i, 0, 1.7, 256);
  }
  return x.canvas;
}
function letters() {
  const c = surface(128).canvas;
  c.width = 2304;
  c.height = 320;
  const x = c.getContext("2d")!;
  x.textAlign = "center";
  x.font = "900 300px Arial";
  x.fillStyle = x.createPattern(wood(), "repeat")!;
  for (let i = 0; i < 9; i++) {
    const a = 128 + i * 256;
    x.shadowOffsetX = 9;
    x.shadowOffsetY = 10;
    x.shadowColor = "#402e26";
    x.fillText("TOLLYWOOD"[i], a, 265, 242);
  }
  return finish(x);
}
export function Ridge({ dusk }: { dusk: boolean }) {
  const map = useMemo(letters, []);
  const terrain = useMemo(() => {
    const g = new T.PlaneGeometry(600, 134, 150, 32);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position,
      colors = [],
      color = new T.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      const crest =
        64 +
        6 * Math.sin(x * 0.043) +
        4 * Math.sin(x * 0.11) +
        2 * Math.sin(x * 0.25);
      const erosion =
        3 * Math.sin(x * 0.35 + z * 0.2) + 1.2 * Math.cos(x * 1.72 - z * 0.17);
      const h = crest * (1 - Math.abs(z) / 67) + erosion - 5;
      p.setY(i, h);
      color
        .set(dusk ? "#524056" : "#60735a")
        .lerp(
          new T.Color(dusk ? "#ad6e58" : "#afa182"),
          Math.max(0, erosion / 6),
        );
      colors.push(color.r, color.g, color.b);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [dusk]);
  useEffect(() => () => map.dispose(), [map]);
  useEffect(() => () => terrain.dispose(), [terrain]);
  return (
    <group position={[-18, 0, -266]}>
      <mesh geometry={terrain}>
        <meshStandardMaterial vertexColors flatShading side={T.DoubleSide} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[(i - 4) * 10, 44, 20]}>
          <boxGeometry args={[0.75, 24, 0.6]} />
          <meshStandardMaterial color="#493329" />
        </mesh>
      ))}
      <mesh position={[0, 51, 21]}>
        <planeGeometry args={[90, 12.5]} />
        <meshBasicMaterial
          map={map}
          toneMapped={false}
          fog={false}
          alphaTest={0.45}
        />
      </mesh>
    </group>
  );
}
export function Sunset() {
  return (
    <mesh renderOrder={-1000} scale={450} frustumCulled={false}>
      <sphereGeometry args={[1, 40, 24]} />
      <shaderMaterial
        side={T.BackSide}
        depthWrite={false}
        vertexShader={`varying vec3 v; void main(){v=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.0)).xyww;}`}
        fragmentShader={`varying vec3 v;
 void main(){
 vec3 d=normalize(v);float y=max(d.y,0.);
 float r=distance(d,normalize(vec3(-.24,.189,-1.)));
 vec3 col=mix(vec3(1.,.46,.19),vec3(.24,.16,.31),smoothstep(.09,.32,y));
 col=mix(col,vec3(.043,.075,.20),smoothstep(.20,.56,y));
 float wisps=sin(65.*d.y+3.*sin(8.*d.x)+d.z*5.)+.45*sin(142.*d.y+6.*d.x);
 col+=vec3(.11,.054,.036)*smoothstep(.43,1.55,wisps)*smoothstep(.05,.20,y)*(1.-smoothstep(.3,.58,y));
 col+=vec3(1.,.59,.19)*exp(-r*12.)+vec3(1.,1.,.76)*(1.-smoothstep(.026,.029,r));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`}
      />
    </mesh>
  );
}
