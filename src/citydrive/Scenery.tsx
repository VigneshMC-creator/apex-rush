import {skyDirection} from "./SkyDirection";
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
      58 +
      (r() + r() - 1) * 21 +
      (r() < 0.025 ? 18 : 0) +
      3 *
        Math.cos((u * 2 * Math.PI) / size) *
        Math.sin((v * 6 * Math.PI) / size) +
      2 * Math.sin(((u + v) * 14 * Math.PI) / size);

    const k = i * 4;
    image.data[k] = n;
    image.data[k + 1] = n + 1;
    image.data[k + 2] = n + 2;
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
  map.repeat.set(44, 36);
  return map;
}
export function concreteTexture() {
  const size = 256;
  const ctx = surface(size);
  const random = rng(214);
  const pixels = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const soot =
        Math.cos((x * Math.PI) / 64) * Math.sin((y * Math.PI) / 64) * 6;
      const grain = (random() + random() - 1) * 18;
      const joint = Math.min(x, y, size - 1 - x, size - 1 - y);
      const base = 173 + soot + grain + (joint < 2 ? -52 : joint < 4 ? 11 : 0);
      const i = (y * size + x) * 4;
      pixels.data[i] = base + 3;
      pixels.data[i + 1] = base + 1;
      pixels.data[i + 2] = base - 2;
      pixels.data[i + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  const texture = finish(ctx);
  texture.repeat.set(20, 2);
  return texture;
}

export function rockTexture() {
  const size=512,ctx=surface(size),random=rng(32791),data=ctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*Math.PI*2,v=y/size*Math.PI*2;
    const layer=Math.sin(u*9+v*4+1.5*Math.sin(v*3-u*2));
    const fracture=Math.pow(Math.max(0,Math.cos(u*6-v*11+.75*Math.sin(u*5))),18);
    const mineral=Math.sin(u*38+v*21)*Math.cos(v*45-u*13);
    const value=209+layer*17+mineral*12-fracture*38+(random()-.5)*24;
    const i=(y*size+x)*4;data.data[i]=value;data.data[i+1]=value*.985;data.data[i+2]=value*.95;data.data[i+3]=255;
  }
  ctx.putImageData(data,0,0);
  return finish(ctx);
}

export function radiatorTexture() {
  const size = 128;
  const ctx = surface(size);
  ctx.fillStyle = "#282a2b";
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = "#121416";
    ctx.fillRect(x, 0, 1, size);
  }
  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = "#45474a";
    ctx.fillRect(0, y, size, 1);
    ctx.fillStyle = "#18191c";
    ctx.fillRect(0, y + 1, size, 2);
  }
  const texture = finish(ctx);
  texture.repeat.set(4, 1);
  return texture;
}

export function facade(emission = false) {
  const x = surface(1024),
    r = rng(73);
  x.scale(2,2);
  x.fillStyle = emission ? "black" : "#abaaa5";
  x.fillRect(0, 0, 512, 512);
  if (!emission) {
    // Fine aggregate and recessed seams in the precast facade panels.
    const grain = rng(611);
    for (let i = 0; i < 26000; i++) {
      x.fillStyle = i % 2 ? "#ffffff16" : "#39372c15";
      x.fillRect(grain() * 512, grain() * 512, 2, 2);
    }
    x.fillStyle = "#292d321c";
    for (let row = 0; row < 512; row += 85.33) x.fillRect(0, row, 512, 1.5);
    for (let column = 0; column < 512; column += 102.4)
      x.fillRect(column, 0, 1, 512);
  }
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
        // Layered glass, frames and slatted blinds are legible under grazing light.
        x.fillStyle = "#19242b";
        x.fillRect(a, b, 82, 2);x.fillRect(a, b, 2, 60);x.fillRect(a+80,b,2,60);
        x.fillStyle = "#b6cbd42e";
        x.fillRect(a+4,b+4,33,5);x.fillRect(a+44,b+7,32,4);
        if((i*7+j*3)%4===0){
          x.fillStyle="#cabfac8c";
          for(let blind=0;blind<6;blind++)x.fillRect(a+43,b+17+blind*4,35,1.5);
        }
        x.fillStyle = "#d4d2cb";
        x.fillRect(a - 4, b + 60, 90, 4);
        x.fillStyle = "#4c4d4688";
        x.fillRect(a-3,b+64,89,2);
      } else {
        x.fillStyle="#0007";
        x.fillRect(a+7,b+33,13,27);
        x.fillRect(a+52,b+47,26,13);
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
      color = new T.Color(),
      stone = new T.Color(dusk ? "#ad6e58" : "#a99e87"),
      forest = new T.Color(dusk ? "#463841" : "#4a6148"),
      scrub = new T.Color(dusk ? "#685063" : "#687653");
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
      const gullies =
        Math.sin(x * 0.18 + z * 0.21) * Math.cos(x * 0.31 - z * 0.11);
      const h = crest * (1 - Math.abs(z) / 67) + erosion + gullies * 2 - 5;
      p.setY(i, h);
      const cover = T.MathUtils.smoothstep(
        Math.sin(x * 0.075) + gullies,
        -0.7,
        1,
      );
      const exposed = T.MathUtils.smoothstep(
        erosion - gullies * 2 + h * 0.037,
        1.4,
        5.4,
      );
      color
        .copy(forest)
        .lerp(scrub, cover)
        .lerp(stone, exposed * 0.64)
        .multiplyScalar(
          0.91 + 0.1 * Math.sin(x * 1.23 + z * 0.74) * Math.cos(z * 0.89),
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
        <meshStandardMaterial
          vertexColors
          roughness={0.96}
          side={T.DoubleSide}
        />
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
export function DrivingSky({ night, sunset, overcast = false,dusty=false }: { night:boolean; sunset: boolean; overcast?: boolean;dusty?:boolean }) {
  const clouds = useMemo(() => {
    const size = 128;
    const random = rng(492);
    const pixels = new Uint8Array(size * size * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(random() * 255);
      pixels[i + 3] = 255;
    }
    const texture = new T.DataTexture(pixels, size, size);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.minFilter = texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(() => () => clouds.dispose(), [clouds]);
  const moonMap=useMemo(()=>new T.TextureLoader().load(import.meta.env.BASE_URL+"moon.png"),[]);
  useEffect(()=>()=>moonMap.dispose(),[moonMap]);
  const uniforms = useMemo(
    () => ({
      moonMap:{value:moonMap},
      night: {value:false}, evening: { value: false },
      overcast: { value: false },dusty:{value:false},lightDirection:{value:new T.Vector3()},
      noiseMap: { value: clouds },
    }),
    [clouds,moonMap],
  );
  useEffect(() => {
    uniforms.night.value=night; uniforms.evening.value = sunset;
    uniforms.overcast.value = overcast;uniforms.dusty.value=dusty;
    uniforms.lightDirection.value.set(...skyDirection(night?"night":sunset?"evening":"day")).normalize();
  }, [uniforms, night, sunset, overcast,dusty]);
  return (
    <mesh renderOrder={-1000} frustumCulled={false}>
      <sphereGeometry args={[1, 40, 24]} />
      <shaderMaterial
        side={T.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`varying vec3 direction;
          void main() {
            direction = position;
            gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
          }`}
        fragmentShader={`
          varying vec3 direction;
          uniform bool night, evening;
          uniform sampler2D moonMap;
          uniform sampler2D noiseMap;
          uniform bool overcast,dusty;
          uniform vec3 lightDirection;
          void main() {
            vec3 d = normalize(direction);
            float y = max(d.y, 0.0);
            if(night){
              vec3 center=lightDirection;
              vec3 right=normalize(cross(center,vec3(0.,1.,0.)));
              vec2 uv=vec2(dot(d,right),dot(d,cross(right,center)))/.052;
              float r=length(uv);
              vec3 disc=texture2D(moonMap,vec2(.5,.515)+uv*vec2(.387,.421)).rgb;
              vec3 glow=vec3(.055,.065,.085)*exp(-3.*abs(r-1.));
              gl_FragColor=vec4((disc*(1.-smoothstep(.994,1.012,r))+glow)*step(0.,dot(d,center)),1.);
              return;
            }
            vec3 sun = lightDirection;
            float dist = distance(d, sun);
            vec3 col = evening
              ? mix(vec3(1.38, .45, .17), vec3(.084, .092, .25), smoothstep(.08, .48, y))
              : mix(vec3(.72, .81, .87), vec3(.20, .425, .78), smoothstep(0.0, .92, y));
            vec2 uv = d.xz / (y + .38) * .037 + vec2(.19, .54);
            float cloud = texture2D(noiseMap, uv).r * .57
              + texture2D(noiseMap, uv * 2.71 + .17).r * .27
              + texture2D(noiseMap, uv * 7.38).r * .12
              + texture2D(noiseMap, uv * 16.7).r * .04;
            float cover = smoothstep(.48, .67, cloud) * smoothstep(.023, .19, y);
            vec3 cloudTint = evening
              ? mix(vec3(.34, .23, .32), vec3(.95, .49, .29), exp(-dist * 2.9))
              : mix(vec3(.47, .56, .66), vec3(.91, .94, .96), smoothstep(.46, .73, cloud));
            col = mix(col, cloudTint, cover * (evening ? .69 : .95));
            col += (evening ? vec3(.95, .51, .21) : vec3(.63, .55, .36))
              * exp(-dist * (evening ? 11. : 8.));
            if(evening){
              float cirrus=texture2D(noiseMap,uv*vec2(1.6,9.)).r;
              col+=vec3(.64,.22,.1)*smoothstep(.52,.77,cirrus)*smoothstep(.04,.18,y);
              col+=vec3(1.9,.79,.17)*exp(-dist*13.);
              col+=vec3(8.,5.,1.8)*(1.-smoothstep(.033,.035,dist));
            }
            if (!evening) {
              // Angular streaks in the sky shader avoid a separate full-screen lighting pass.
              vec3 tangent = normalize(cross(sun, vec3(0., 1., 0.)));
              vec3 up = cross(tangent, sun);
              vec2 lens = vec2(dot(d, tangent), dot(d, up));
              float azimuth = atan(lens.y, lens.x);
              // Vary shaft width and brightness with the cloud field. The sky
              // renders at far depth so buildings and foliage occlude it.
              vec2 radial = vec2(cos(azimuth), sin(azimuth));
              float gaps = texture2D(noiseMap, radial * .065 + .32).r * .68
                + texture2D(noiseMap, radial * .18 + .71).r * .32;
              float shafts = smoothstep(.31,.76,gaps) * exp(-dist * 4.8)
                * smoothstep(.016,.085,dist) * smoothstep(.01,.22,y);
              float glow = 1.4 * exp(-dist * 12.) + .23 * exp(-dist * 3.6);
              col += vec3(1.,.84,.57) * (glow + shafts * 1.48) * (1. - cover * .72);
              col += vec3(5.,4.3,3.1) * (1. - smoothstep(.018,.022,dist));
            }
            if (overcast) {
              vec3 low = mix(vec3(.32, .42, .52), vec3(.67, .76, .82), 1. - y);
              col = low * (.76 + .36 * smoothstep(.22, .73, cloud));
            }
            if(dusty)col=mix(vec3(.38,.24,.11),vec3(.83,.66,.44),(.42+.5*y)*(.8+.2*cloud));
            gl_FragColor = vec4(col, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`}
      />
    </mesh>
  );
}

export function SignLabel({
  children,
  position,
  rotation,
  height,
  color = "#fff",
  glow = false,
}: {
  children: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  height: number;
  color?: string;
  glow?: boolean;
}) {
  const art = useMemo(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = "600 52px Arial, sans-serif";
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(children).width) + 16;
    canvas.width = width;
    canvas.height = 72;
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow ? 14 : 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(children, width / 2, 37);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return { texture, aspect: width / 72 };
  }, [children, color, glow]);
  useEffect(() => () => art.texture.dispose(), [art]);
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[height * art.aspect, height]} />
      <meshBasicMaterial
        map={art.texture}
        transparent
        alphaTest={0.04}
        depthWrite={false}
      />
    </mesh>
  );
}
