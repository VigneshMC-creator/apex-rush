import { useFrame } from "@react-three/fiber";
import {skyDirection} from "./SkyDirection";
import {naturalGround} from "./NaturalGround";
import {natureScans,useScans} from "./Scans";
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
  const scans = useScans(natureScans);
  const ground = useMemo(() => naturalGround("valley", scans), [scans]);
  useEffect(() => () => ground.dispose(), [ground]);
  useEffect(() => () => map.dispose(), [map]);
  useEffect(() => () => terrain.dispose(), [terrain]);
  return (
    <group position={[-18, 0, -266]}>
      <mesh geometry={terrain} material={ground} />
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
/** How far the pink evening glow of the open beach has taken over the sky, 0 to 1. */
export const skyGlow={value:0};
/** Brightness of a lightning flash at this moment, 0 to 1. */
export const lightning={value:0};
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
      noiseMap: { value: clouds },glow:skyGlow,flash:lightning,hour:{value:0},
    }),
    [clouds,moonMap],
  );
  useEffect(() => {
    uniforms.night.value=night; uniforms.evening.value = sunset;
    uniforms.overcast.value = overcast;uniforms.dusty.value=dusty;
    uniforms.lightDirection.value.set(...skyDirection(night?"night":sunset?"evening":"day")).normalize();
  }, [uniforms, night, sunset, overcast,dusty]);
  useFrame(({clock})=>{uniforms.hour.value=clock.elapsedTime%7200});
  return (
    <mesh renderOrder={900} frustumCulled={false}>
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
          uniform float glow,flash;
          uniform sampler2D moonMap;
          uniform sampler2D noiseMap;
          uniform bool overcast,dusty;
          uniform vec3 lightDirection;
          uniform float hour;
          // Five sizes of noise, each turned against the last, so that no grid shows.
          float puffs(vec2 p){
            float sum=0.,part=.5;mat2 turn=mat2(.80,.60,-.60,.80);
            for(int i=0;i<5;i++){sum+=texture2D(noiseMap,p).r*part;p=turn*p*2.13+.37;part*=.5;}
            return sum/.96875;
          }
          // The sky of a clear evening: red at the horizon, then orange, yellow and a pale green up to
          // blue. Across from the sun lies the grey shadow of the earth with a band of pink above it.
          vec3 dusk(vec3 d,vec3 sun,float dist,out float cover){
            float y=max(d.y,0.),side=dot(normalize(d.xz+1e-4),normalize(sun.xz))*.5+.5,near_=smoothstep(.25,1.,side);
            vec3 warm=mix(vec3(1.18,.37,.15),vec3(1.26,.62,.25),smoothstep(.0,.055,y));warm=mix(warm,vec3(.98,.72,.42),smoothstep(.04,.15,y));
            warm=mix(warm,vec3(.50,.57,.54),smoothstep(.12,.30,y));warm=mix(warm,vec3(.17,.29,.52),smoothstep(.24,.52,y));
            vec3 cold=mix(vec3(.25,.27,.40),vec3(.64,.41,.48),smoothstep(.015,.10,y));cold=mix(cold,vec3(.40,.38,.56),smoothstep(.10,.25,y));cold=mix(cold,vec3(.15,.23,.47),smoothstep(.20,.50,y));
            vec3 col=mix(mix(cold,warm,near_),vec3(.055,.12,.32),smoothstep(.45,1.,y));
            col=mix(col,col*vec3(1.02,.80,.62),exp(-dist*1.4)*.9);col+=vec3(.90,.36,.10)*exp(-dist*3.2)*.40+vec3(1.2,.58,.20)*exp(-dist*11.);
            vec2 flat_=d.xz/(y+.13),toSun=normalize(sun.xz);float fire=exp(-dist*1.55);
            // High up, thin ice clouds combed by the wind. They catch the last light first.
            vec2 comb=vec2(dot(flat_,vec2(.86,.51)),dot(flat_,vec2(-.51,.86)));comb.y+=.55*texture2D(noiseMap,comb*.016+.2).r;
            float feather=puffs(comb*vec2(.011,.030)+vec2(hour*.00035,.3)),veil=smoothstep(.47,.74,feather)*smoothstep(.05,.24,y)*(1.-.45*smoothstep(.6,1.,y));
            col=mix(col,mix(vec3(.60,.38,.50),vec3(1.15,.52,.30),clamp(fire*1.5,0.,1.)),veil*.50);
            // Lower, a field of small heaps. The side towards the sun glows, the other is mauve and grey.
            vec2 deck=flat_*.026+vec2(hour*.0006,.11);float heap=puffs(deck),lee=puffs(deck+toSun*.016),body=smoothstep(.515,.625,heap+.10*(texture2D(noiseMap,deck*.45).r-.5))*smoothstep(.035,.13,y)*(1.-smoothstep(.70,1.,y));
            float lit=clamp(.42+(heap-lee)*6.5,0.,1.),thin=1.-smoothstep(.0,.9,body);
            vec3 shade=mix(vec3(.24,.24,.35),vec3(.38,.23,.25),clamp(fire*1.4,0.,1.)),glow_=mix(vec3(.78,.42,.44),vec3(1.30,.55,.20),clamp(fire*1.6,0.,1.));
            col=mix(col,mix(shade,glow_,lit)+glow_*thin*fire*.55,body*.90);
            // Long dark bars lie on the horizon, with a burning lower edge.
            float turn_=atan(d.x,-d.z),bar=puffs(vec2(turn_*.10+hour*.0002,y*1.9+.63)),bars=smoothstep(.50,.60,bar)*smoothstep(.006,.03,y)*(1.-smoothstep(.09,.17,y));
            float edge=smoothstep(.50,.53,bar)*(1.-smoothstep(.53,.58,bar));col=mix(col,mix(vec3(.30,.27,.40),vec3(.46,.24,.24),near_),bars*.72);col+=vec3(1.1,.48,.18)*edge*bars*near_*near_*.7;
            cover=max(body,bars*.8);
            // Wide, soft beams through the gaps, hardly there.
            vec3 across=normalize(cross(sun,vec3(0.,1.,0.)));vec2 fan=normalize(vec2(dot(d,across),dot(d,cross(across,sun)))+1e-4);
            col+=vec3(.90,.50,.24)*smoothstep(.42,.72,texture2D(noiseMap,fan*.05+.32).r*.7+texture2D(noiseMap,fan*.13+.71).r*.3)*exp(-dist*3.2)*smoothstep(.04,.2,dist)*.16*(1.-cover);
            // The sun itself, with a soft rim instead of a cut edge.
            col+=vec3(15.,8.6,3.2)*(1.-smoothstep(.021,.031,dist))*(1.-.72*cover)+vec3(2.2,1.1,.42)*exp(-dist*26.)*(1.-.5*cover);
            return col;
          }
          void main() {
            vec3 d = normalize(direction);
            float y = max(d.y, 0.0);
            if(night){
              vec3 center=lightDirection;
              vec3 right=normalize(cross(center,vec3(0.,1.,0.)));
              vec2 uv=vec2(dot(d,right),dot(d,cross(right,center)))/.052;
              float r=length(uv);
              vec3 disc=texture2D(moonMap,vec2(.5,.515)+uv*vec2(.387,.421)).rgb;
              vec3 halo_=vec3(.10,.12,.16)*exp(-2.2*abs(r-1.))+vec3(.030,.040,.062)*exp(-.32*max(0.,r-1.));
              // A city glows along the horizon. Above it the sky is a deep, clear blue.
              vec3 dark=mix(vec3(.060,.072,.105),vec3(.010,.018,.044),pow(y,.42))+vec3(.050,.034,.022)*exp(-y*13.);
              if(!overcast){
                vec3 grid=d*170.,id=floor(grid);
                float pick=fract(sin(dot(id,vec3(12.99,78.23,37.72)))*43758.55);
                dark+=vec3(.75,.82,1.)*step(.9965,pick)*fract(pick*7919.)*1.5*(1.-smoothstep(.08,.30,length(fract(grid)-.5)))*smoothstep(.02,.22,y);
                // The Milky Way, a faint band across the sky.
                float band=exp(-pow(dot(d,normalize(vec3(.62,.50,.60)))*3.4,2.)),dust=texture2D(noiseMap,d.xz/(d.y+.55)*.11).r*.6+texture2D(noiseMap,d.zx/(d.y+.55)*.31).r*.4;
                dark+=vec3(.040,.044,.066)*band*smoothstep(.30,.80,dust)*smoothstep(.05,.30,y);
                // Moonlit cloud, thin and silver towards the moon.
                vec2 drift=d.xz/(y+.20)*.034+vec2(.21,.63);float wisp=texture2D(noiseMap,drift).r*.58+texture2D(noiseMap,drift*2.4+.3).r*.27+texture2D(noiseMap,drift*6.1).r*.15;
                float veil=smoothstep(.50,.74,wisp)*smoothstep(.03,.18,y),toMoon=exp(-length(uv)*.055);
                dark=mix(dark,vec3(.040,.050,.074)+vec3(.26,.30,.40)*toMoon,veil*.72);
              }
              float face=(1.-smoothstep(.994,1.012,r))*step(0.,dot(d,center));
              float bank=texture2D(noiseMap,d.xz/(y+.3)*.09).r*.7+texture2D(noiseMap,d.xz/(y+.3)*.31).r*.3;
              gl_FragColor=vec4(mix(dark,max(disc,dark),face)+halo_*step(0.,dot(d,center))+vec3(.62,.70,1.05)*flash*(.35+1.1*bank),1.);
              return;
            }
            vec3 sun = lightDirection;
            float dist = distance(d, sun);
            float cover = 0.;
            vec3 col = evening ? dusk(d, sun, dist, cover)
              : mix(vec3(.42, .60, .82), vec3(.055, .185, .53), 1. - pow(max(0., 1. - y), 2.6));
            vec2 uv = d.xz / (y + .38) * .037 + vec2(.19, .54);
            float cloud = texture2D(noiseMap, uv).r * .57
              + texture2D(noiseMap, uv * 2.71 + .17).r * .27
              + texture2D(noiseMap, uv * 7.38).r * .12
              + texture2D(noiseMap, uv * 16.7).r * .04;
            if (!evening) {
              // Thin wind-drawn cirrus and one old contrail on a clean blue sky.
              float veil = texture2D(noiseMap, uv * vec2(.55, 2.1) + .31).r * .62 + texture2D(noiseMap, uv * vec2(1.9, 8.6)).r * .26 + texture2D(noiseMap, uv * vec2(5.2, 21.)).r * .12;
              cover = smoothstep(.52, .88, veil) * smoothstep(.03, .3, y) * .34;
              vec2 trail = d.xz / (y + .12);
              float across = trail.x * .43 - trail.y * .9 - .74;
              cover = max(cover, .42 * exp(-across * across * 2600.) * smoothstep(.10, .24, y) * smoothstep(.2, .55, texture2D(noiseMap, trail * .12).r));
              col = mix(col, vec3(.90, .94, .98), cover);
              // Fair-weather cumulus: bright where it faces the sun, grey-blue below.
              vec2 deck = d.xz / (y + .16) * .030 + vec2(.43, .07), toSun = normalize(sun.xz) * .012;
              float heap = texture2D(noiseMap, deck).r * .56 + texture2D(noiseMap, deck * 2.3 + .31).r * .26 + texture2D(noiseMap, deck * 5.7 + .6).r * .12 + texture2D(noiseMap, deck * 13.).r * .06;
              float lee = texture2D(noiseMap, deck + toSun).r * .56 + texture2D(noiseMap, (deck + toSun) * 2.3 + .31).r * .26 + .09;
              float body = smoothstep(.555, .70, heap) * smoothstep(.035, .16, y) * (1. - smoothstep(.62, .95, y));
              float lit = clamp(.55 + (heap - lee) * 3.2 - (heap - .56) * .9, 0., 1.);
              col = mix(col, mix(vec3(.50, .58, .69), vec3(1.34, 1.30, 1.22), lit), body * .94);
              cover = max(cover, body);
            }
            if (!evening) {
              col += vec3(.63, .55, .36) * exp(-dist * 8.);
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
              col += vec3(1.,.84,.57) * (glow + shafts * .55) * (1. - cover * .72);
              col += vec3(38.,33.,25.) * (1. - smoothstep(.009,.014,dist)) * (1.-cover*.94);
            }
            if (glow > .001) {
              // Beach sky: rose at the horizon through coral to violet, with lit clouds.
              vec3 rose = evening
                ? mix(mix(vec3(1.55, .52, .42), vec3(1.05, .30, .50), smoothstep(.0, .17, y)), vec3(.23, .13, .40), smoothstep(.12, .62, y))
                : mix(mix(vec3(1.05, .60, .62), vec3(.80, .42, .62), smoothstep(.0, .22, y)), vec3(.24, .29, .62), smoothstep(.16, .75, y));
              rose += (evening ? vec3(1.1, .36, .34) : vec3(.42, .26, .28)) * cover * (1. - .45 * y);
              rose += vec3(1.5, .70, .38) * exp(-dist * 5.) + (evening ? vec3(8., 4.6, 2.) * (1. - smoothstep(.033, .035, dist)) : vec3(5., 3.8, 3.) * (1. - smoothstep(.018, .022, dist)));
              col = mix(col, rose, glow);
            }
            if (overcast) {
              vec3 low = mix(vec3(.32, .42, .52), vec3(.67, .76, .82), 1. - y);
              // Storm cloud: heavy, uneven and darker overhead, lit from within by a flash.
              float bank = texture2D(noiseMap, d.xz / (y + .30) * .075 + .4).r * .62 + texture2D(noiseMap, d.xz / (y + .30) * .23).r * .27 + texture2D(noiseMap, d.xz / (y + .30) * .71).r * .11;
              low *= mix(1., .42 + .62 * smoothstep(.30, .72, bank), smoothstep(.0, .22, y));
              col = low * (.70 + .30 * smoothstep(.22, .73, cloud)) * (evening ? vec3(.92, .74, .68) : vec3(1.));
              col += vec3(.95, 1.02, 1.3) * flash * (.35 + 1.25 * bank * bank);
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
