import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {tunnelAt,type Car,type Drive} from "./physics";
import type { Controls } from "./DriveScene";
import { seededRandom } from "./LookoutCorridor";

type RainProps = { controls: { current: Controls }; sim: { current: Drive } };

export function Rainfall({ controls, sim }: RainProps) {
  const mesh = useRef<T.LineSegments>(null);
  const rain = useMemo(() => {
    const random = seededRandom(940), values: number[] = [], tips: number[] = [];
    for (let i = 0; i < 1600; i++) {
      const x = random() * 62, y = random() * 33, z = random() * 62;
      values.push(x, y, z, x, y, z);
      tips.push(0, 0.42 + random() * 0.25);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(values, 3));
    g.setAttribute("rainTip", new T.Float32BufferAttribute(tips, 1));
    const material = new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, origin: { value: new T.Vector3() } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float time;
        uniform vec3 origin;
        attribute float rainTip;
        varying float opacity;
        void main() {
          vec3 p = position;
          p.xz = mod(p.xz + vec2(time * 1.4, 0.) - origin.xz, 62.) + origin.xz - 31.;
          p.y = mod(p.y - time * 16. - origin.y, 33.) + origin.y - 8.;
          p.xy += vec2(0.087, 1.) * rainTip;
          float dist = distance(p, cameraPosition);
          opacity = smoothstep(2.1, 5., dist) * (1. - smoothstep(19., 38., dist));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        varying float opacity;
        void main() { gl_FragColor = vec4(0.67, 0.79, 0.93, opacity * 0.32); }
      `,
    });
    return { g, material };
  }, []);
  useLayoutEffect(() => () => {
    rain.g.dispose();
    rain.material.dispose();
  }, [rain]);
  useFrame(({ clock, camera }) => {
    if (!mesh.current) return;
    const active = (controls.current.weather === "rain"||controls.current.weather === "rain-4k")&&!tunnelAt(sim.current.map,sim.current.x,sim.current.z);
    mesh.current.visible = active;
    if (!active) return;
    rain.g.setDrawRange(0, (controls.current.weather === "rain-4k" && (controls.current.renderFps ?? 60) > 47 ? 1600 : 850) * 2);
    rain.material.uniforms.time.value = clock.elapsedTime;
    rain.material.uniforms.origin.value.copy(camera.position);
    rain.material.uniforms.origin.value.y = Math.max(camera.position.y, sim.current.map === "city" ? 1 : 0);
  });
  return <lineSegments ref={mesh} args={[rain.g, rain.material]} frustumCulled={false} visible={false} />;
}

export function WindshieldRain({ car, controls, sim }: RainProps & { car: Car }) {
  const glass = useRef<T.Mesh>(null);
  const phase = useRef(0);
  const uniforms = useMemo(() => ({
    time: { value: 0 },
    wet: { value: 0 },
    speed: { value: 0 },
    travel: { value: 0 },
    sweep: { value: 0 },
    coverage: { value: 0 },
    clean: { value: 0 },
  }), []);
  useFrame(({ clock }, dt) => {
    const c = controls.current;
    const cockpit = c.mode === "cockpit" || c.mode === "wide";
    if (glass.current) glass.current.visible = cockpit && ((c.weather === "rain"||c.weather === "rain-4k") || c.wipers || phase.current > 0);
    if (!cockpit) return;
    const rate = c.weather === "rain-4k" ? 1 : 0.78;
    if (c.wipers || phase.current > 0) {
      phase.current += Math.min(dt, 0.05) * rate;
      if (phase.current >= 1) phase.current = c.wipers ? phase.current % 1 : 0;
    }
    uniforms.time.value = clock.elapsedTime;
    uniforms.wet.value = sim.current.wetness;
    uniforms.speed.value = sim.current.speed / 250;
    uniforms.travel.value += Math.min(dt, 0.05) * (0.73 + uniforms.speed.value * 1.3);
    uniforms.sweep.value = Math.sin(Math.PI * phase.current) ** 2;
    if (c.wipers)
      uniforms.coverage.value = Math.max(uniforms.coverage.value, uniforms.sweep.value);
    uniforms.clean.value = c.wipers
      ? 1
      : Math.max(0, uniforms.clean.value - dt * 0.55);
    if (uniforms.clean.value === 0) uniforms.coverage.value = 0;
  });
  const center = car === "porsche" ? 0.46 : car === "bmw-e30" ? 0.54 : 0.32;
  return (
    <mesh ref={glass} name="Windshield rain and wipers" position={[0, center, -0.78]} rotation-x={-0.35} renderOrder={3} visible={false}>
      <planeGeometry args={[1.48, 0.73]} />
      <shaderMaterial
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`
          varying vec2 vGlass;
          void main() {
            vGlass = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }`}
        fragmentShader={`
          uniform float time, wet, speed, travel, sweep, coverage, clean;
          varying vec2 vGlass;
          float random(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float blade(vec2 p, vec2 pivot, float angle, float reach) {
            vec2 along = vec2(cos(angle), sin(angle));
            float t = dot(p - pivot, along);
            float side = abs(dot(p - pivot, vec2(-along.y, along.x)));
            return (1. - smoothstep(0.006, 0.011, side)) * step(0.03, t) * step(t, reach);
          }
          float wipe(vec2 p, vec2 pivot, float reach) {
            vec2 d = p - pivot;
            float a = atan(d.y, d.x);
            float limit = .08 + 1.72 * coverage;
            return smoothstep(0.0, 0.12, a) * (1. - smoothstep(limit - .07, limit, a))
              * (1. - smoothstep(reach - 0.035, reach, length(d)));
          }
          void main() {
            vec2 p = vec2(vGlass.x * 2.03, vGlass.y);
            vec2 a = vec2(.05, .045), b = vec2(.91, .050);
            float angle = .055 + 1.74 * sweep;
            float arms = max(blade(p, a, angle, .96), blade(p, b, angle + .045, .86));
            vec2 grid = p * 29.;
            grid.y += travel;
            vec2 cell = floor(grid);
            float seed = random(cell);
            vec2 drop = fract(grid) - vec2(.19 + .62 * seed, .17 + .67 * random(cell + 14.));
            drop.y *= .59 - .18 * speed;
            float radius = .036 + seed * .095;
            float r = length(drop) / radius;
            float droplet = (1. - smoothstep(.83, 1.12, r)) * step(.27, seed);
            float cleared = max(wipe(p, a, .98), wipe(p, b, .88)) * clean;
            float respawn = smoothstep(.68, .95, random(cell + floor(time * 1.35)));
            droplet *= (1. - cleared * (1. - respawn * .6)) * wet;
            float glint = 1. - smoothstep(.22, .68, length(drop / radius + vec2(.27, .26)));
            vec3 water = mix(vec3(.18, .32, .44), vec3(.91, .98, 1.), glint);
            float edge = smoothstep(0., .035, vGlass.x) * smoothstep(0., .035, 1. - vGlass.x)
              * smoothstep(0., .045, vGlass.y) * smoothstep(0., .042, 1. - vGlass.y);
            float opacity = max(arms * .94, droplet * (.33 + .52 * glint));
            gl_FragColor = vec4(mix(water, vec3(.020, .027, .035), arms), opacity * edge);
          }`}
      />
    </mesh>
  );
}
