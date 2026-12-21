import {smoothTilt} from "./Steering";
import {RailwayCrossing} from "./RailwayCrossing";
import {railwayState} from "./Railway";
import {Tunnels} from "./Tunnels";
import {Sandstorm} from "./Sandstorm";
import {skyDirection} from "./SkyDirection";
import {WorldGateways} from "./WorldGateways";
import {signalHalfPeriod,signalPhaseMs,signalLit} from "./TurnSignal";
import { RaceWorld } from "./RaceWorld";
import type { Friends } from "./Friends";
import type { Race, Position } from "./Race";
import {projectVideo} from "./DashVideo";
import { Alpine, RoadDetails } from "./Alpine";

import { Valley } from "./Valley";
import { Traffic } from "./Vehicles";
import { Indicators } from "./Indicators";
import { CrashFX } from "./CrashFX";
import { Exterior, outside, type View } from "./Vehicles";
import { cityDetailLayer } from "./LookoutCorridor";
import { DrivingSky } from "./Scenery";
import { useEffect, useRef, memo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as T from "three";
import { engineAudio, clickAudio, impactAudio, railwayBell } from "./audio";
import {
  gatewayAt,gatewayEntry,type GatewayEntry,
  cityBounds,
  MAX_SPEED_KMH,
  chassisContact,
  groundHeight,desertStationNearby,desertStationPump,tunnelAt,tunnelBlend,tunnelSection,tunnelCeiling,
  vehicleSpecs,
  Drive,
  type Car,
  type RoadMap,
} from "./physics";
import { CityLife } from "./CityLife";
import { City } from "./City";
import { PlayerVehicle } from "./PlayerVehicle";

import { TireEffects } from "./TireEffects";
import { FrameBudget } from "./FrameBudget";
import { Porsche } from "../game/Porsche";
import type { Settings,NeonColor, Weather } from "./settings";
import { Rainfall, WindshieldRain } from "./Rain";
export type Controls = {
  friends?:Friends;
  race?:Race;
  spawn?:Position;
  apple: import("./apple").ApplePlayer;
  media?: boolean;
  center?: () => void;
  localTitle?: string;
  openApple?: () => void;
  openAudio?: () => void;
  appleAction?: (command: "previous" | "next" | "toggle") => void;
  travel?: (map: RoadMap, through?:boolean, authoritative?:boolean) => void;
  crossing?:GatewayEntry;
  worldTarget?:RoadMap;
  door?: boolean;
  destination?: import("./Navigation").Point;
  setTemp?: (v: number) => void;
  toggleMusic?: () => void;
  seat: number;
  temp: number;
  music: boolean;
  quality: Settings["quality"];
  renderResolution?:{width:number;height:number};
  renderFps?: number;
  car: Car;
  mode: View;
  paint: Record<Car,string>;
  here?: { x: number; z: number };
  keys: Set<string>;
  steeringSensitivity?:number;
  gyroTurn?:number;
  gyroTarget?:number;
  gyroEnabled?:boolean;
  mobileView?:boolean;
  mobileZoom?:number;
  reset: number;
  youtube?:boolean;
  onEmpty?:()=>void;
  refuel?:boolean;
  stationRefuel?:boolean;
  stationState?:string;
  onStation?:(state:string)=>void;
  onFuelMessage?:(message:string)=>void;
  railwayWait?:number;
  onRailway?:(wait:number)=>void;
  onCrash?: (state: boolean) => void;
  crashed?: boolean;
  left: boolean;
  right: boolean;
  signalStarted?: number;
  signalOn?: boolean;
  wipers: boolean;
  lights: boolean;
  interior: boolean;
  dashNeon: boolean;
  doorNeon: boolean;
  neonColor: NeonColor;
  weather: Weather;
  startUntil?: number;
  engine: boolean;
  map: RoadMap;
  time: "day" | "evening" | "night";
};
function DriveSceneImpl({
  controls,
  hud,
  hudSpeed,
  hudState,
  speedMotion,
  map,
  time,
  weather,
  onReady,
  car,
  loadPorscheExterior,
  loadCabin,
}: {
  map: RoadMap;
  time: Controls["time"];
  weather: Weather;
  car: Car;
  loadPorscheExterior: boolean;
  loadCabin: boolean;
  onReady: () => void;
  controls: { current: Controls };
  hud: { current: HTMLDivElement | null };
  hudSpeed: { current: HTMLElement | null };
  hudState: { current: HTMLSpanElement | null };
  speedMotion: { current: HTMLDivElement | null };
}) {
  const sim = useRef(new Drive(map)),
    cabin = useRef<T.Group>(null),
    rig = useRef<T.Group>(null),
    sun = useRef<T.DirectionalLight>(null),
    ambient = useRef<T.HemisphereLight>(null),
    tunnelLight = useRef<T.PointLight>(null),
    beam = useRef<T.SpotLight>(null),
    beam2 = useRef<T.SpotLight>(null),
    blink = useRef(-1),
    previousSignalStart = useRef(0),
    beamTarget = useRef<T.Object3D>(null),
    ready = useRef(false),
    last = useRef(0),
    timer = useRef(0),
    look = useRef({ x: 0, y: 0 }),
    focus = useRef(0),
    chaseLag = useRef(0),
    seat = useRef(controls.current.seat / 100),
    head = useRef({ x: 0, y: 0 }),
    scratch = useRef({
      q: new T.Quaternion(),
      e: new T.Euler(),
      v: new T.Vector3(),
      contact: { height: 0, pitch: 0, roll: 0 },
    });
  const lastCollision=useRef(0);
  const view = useRef<Controls["mode"]>("cockpit");
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const c = gl.domElement;
    const fingers = new Map<number, { x: number; y: number }>();
    const down = (e: PointerEvent) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      c.setPointerCapture(e.pointerId);
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (last && e.buttons & 1) {
        const dx = e.clientX - last.x,
          dy = e.clientY - last.y;
        last.x = e.clientX;
        last.y = e.clientY;
        const sensitivity = e.pointerType === "touch" ? 0.006 : 0.003;
        head.current.x = T.MathUtils.clamp(
          head.current.x - dx * sensitivity,
          ["orbit","drone","chase"].includes(controls.current.mode) ? -20 : -1.15,
          ["orbit","drone","chase"].includes(controls.current.mode) ? 20 : 1.15,
        );
        head.current.y = T.MathUtils.clamp(
          head.current.y - dy * sensitivity,
          -0.28,
          0.32,
        );
      }
    };
    const reset = () => {
      head.current.x = head.current.y = 0;
    };
    controls.current.center = reset;
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointerup", up);
    c.addEventListener("lostpointercapture", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointermove", move);
    c.addEventListener("dblclick", reset);
    const light = sun.current;
    if (light) scene.add(light.target);
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("lostpointercapture", up);
      c.removeEventListener("pointercancel", up);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("dblclick", reset);
      if (light) scene.remove(light.target);
    };
  }, [gl, scene]);
  useFrame((_, dt) => {
    const c = controls.current,
      s = sim.current,
      k = c.keys;
    if(c.map!==map)return;
    const fps = c.renderFps ?? 60;
    const detailFloor = c.quality === "high" ? 22 : c.quality === "low" ? 47 : 31;
    if (c.quality==="high")camera.layers.enable(cityDetailLayer);
    else if (fps < detailFloor)camera.layers.disable(cityDetailLayer);
    else if (fps >= detailFloor + 12)
      camera.layers.enable(cityDetailLayer);
    if (c.mode !== view.current) {
      view.current = c.mode;
      head.current.x = head.current.y = look.current.x = look.current.y = 0;
      focus.current = 0;
    }
    if (last.current !== c.reset) {
      head.current.x = head.current.y = 0;
      c.door = false;
      c.media = false;
      if(c.crossing){s.crossRegion(c.crossing);c.crossing=undefined}
      else if(s.crashed&&s.map===c.map&&!c.spawn)s.repairAtCrash();
      else s.reset(c.map);
      lastCollision.current=s.collisionSerial;
      if(c.spawn){
        const p=c.spawn;c.spawn=undefined;
        s.x=s.previousX=p.x+Math.sin(p.yaw)*8;
        s.z=s.previousZ=p.z+Math.cos(p.yaw)*8;
        s.yaw=s.previousYaw=p.yaw;
        if(c.engine){s.speed=p.speed;s.vx=-Math.sin(p.yaw)*p.speed/3.6;s.vz=-Math.cos(p.yaw)*p.speed/3.6;}
      }
      if(c.race&&!c.race.result){
        if(!c.race.placed&&c.map==="dunes")c.race.place(s);
        else if(c.race.placed){c.friends?.cancel();c.race.result="cancelled"}
      }

      last.current = c.reset;
    }
    s.map = c.map;
    const race=c.race;
    const net=c.friends;
    const friend=net?.connected&&net.remote?.map===c.map?net.sampleRemote():undefined;
    s.remoteObstacle=net?.host?friend:undefined;
    s.friendContact=friend?{...friend,side:net!.host?1:-1}:undefined;
    s.trafficSync=net?.connected&&!net.host&&net.traffic?.map===c.map&&performance.now()-net.trafficReceived<2500?net.traffic:undefined;
    s.railwayTime=net?.worldNow()??Date.now()/1000;
    s.closedCourse=!!race?.placed&&c.map==="dunes";
    const waiting=s.closedCourse&&!race!.result&&race!.countdown>0;
    const storm=c.map==="dunes"&&c.weather==="sandstorm";
    const gust=Date.now()/1000;
    s.storm=T.MathUtils.damp(s.storm,storm?1:0,2,Math.min(dt,.05));
    const exposed=(c.map==="alpine"||c.map==="snow")?T.MathUtils.clamp(groundHeight(c.map,s.x,s.z)/450,.12,1):c.map==="valley"&&Math.abs(s.z)<145?.35:0;
    const shelter=tunnelBlend(map,s.x,s.z);
    const crosswind=(s.storm+(c.weather==="rain"||c.weather==="rain-4k"?.16:0)+exposed*.18)*(1-shelter);
    s.windX=crosswind*(.65+.42*Math.sin(gust*.72)+.24*Math.sin(gust*2.1+s.z*.006));
    s.windZ=crosswind*.21*Math.sin(gust*.38);
    s.wetness = T.MathUtils.damp(s.wetness, (c.weather === "rain"||c.weather === "rain-4k" ? 1 : 0)*(1-shelter), 1.5, Math.min(dt, 0.05));
    const nitroKey=k.has("ShiftLeft")||k.has("ShiftRight");
    const gas =
        Number(k.has("KeyW") || k.has("ArrowUp") || (nitroKey&&!k.has("KeyS")&&!k.has("ArrowDown"))) -
        Number(k.has("KeyS") || k.has("ArrowDown")),
      turn =
        Number(k.has("KeyA") || k.has("ArrowLeft")) -
        Number(k.has("KeyD") || k.has("ArrowRight"));
    if(c.refuel){s.refuel(c.car);c.refuel=false;}
    if(c.stationRefuel){c.stationRefuel=false;c.onFuelMessage?.(s.stationFuel(c.car))}
    c.gyroTurn=c.gyroEnabled?smoothTilt(c.gyroTurn??0,c.gyroTarget??0,dt,s.speed):0;
    s.step(
      {
        powered:c.engine,
        gas: !waiting && c.engine && performance.now() >= (c.startUntil ?? 0) ? gas : 0,
        turn:waiting?0:turn||(c.gyroEnabled?c.gyroTurn??0:0),
        steeringSensitivity:c.steeringSensitivity,
        drift: k.has("Space"),
        boost: nitroKey,
      },
      c.car,
      dt,
    );
    if(waiting){s.vx=s.vz=0;race!.place(s)}
    race?.advance(Math.min(dt,.05),s);
    const signalElapsed=Math.max(0,performance.now()-(c.signalStarted??0));
    const phaseMs=signalPhaseMs(signalElapsed);
    const signalPhase=(c.left||c.right)?Math.floor(signalElapsed/signalHalfPeriod):-1;
    c.signalOn=signalLit(c.left,c.right,phaseMs);
    if(s.collisionSerial!==lastCollision.current){
      if(s.collisionSerial>0)impactAudio(s.collisionSound,s.collisionScrape);
      lastCollision.current=s.collisionSerial;
    }
    c.friends?.tick({x:s.x,z:s.z,yaw:s.yaw,speed:s.speed,vx:s.vx,vz:s.vz,map:c.map,car:c.car,paint:c.paint[c.car],scratches:s.scratches.slice(),time:c.time,weather:c.weather,
      steer:s.renderSteer,distance:s.wheelDistance,lights:c.lights,braking:s.braking,left:c.left,right:c.right,signalOn:c.signalOn,signalPhaseMs:phaseMs,
      dashNeon:c.dashNeon,doorNeon:c.doorNeon,neonColor:c.neonColor,engine:c.engine,interior:c.interior,temp:c.temp,rpm:s.rpm,gear:s.gear,fuel:s.fuel},race,s);
    if(c.engine && !s.fuel)c.onEmpty?.();
    if (!!c.crashed !== s.crashed) {
      c.crashed = s.crashed;
      c.onCrash?.(s.crashed);
    }
    c.here = s;
    const gateway=gatewayAt(c.map,s.x,s.z);
    if(gateway&&!s.crashed&&!c.friends?.sceneLocked){
      c.crossing=gatewayEntry(gateway,s.speed);
      c.travel?.(c.crossing.map,true);
      return;
    }
    if (!ready.current) {
      ready.current = true;
      onReady();
    }

    if (
      signalPhase !== blink.current ||
      (c.signalStarted ?? 0) !== previousSignalStart.current
    ) {
      blink.current = signalPhase;
      previousSignalStart.current = c.signalStarted ?? 0;
      if (signalPhase >= 0) clickAudio();
    }
    for (const lamp of [beam.current, beam2.current]) {
      if (!lamp || !beamTarget.current) continue;
      lamp.target = beamTarget.current;
      // Changing the light count recompiles every lit material. Keep both slots active.
      lamp.intensity = c.lights ? 4100 : 0;
    }
    if (cabin.current)
      cabin.current.visible = c.mode === "cockpit" || c.mode === "wide";
    const g = rig.current;
    if (g) {
      const a0 = s.alpha;
      const a = scratch.current;
      const x = T.MathUtils.lerp(s.previousX, s.x, a0);
      const z = T.MathUtils.lerp(s.previousZ, s.z, a0);
      const yaw = T.MathUtils.lerp(s.previousYaw, s.yaw, a0);
      chassisContact(map, x, z, yaw, car, a.contact);
      const street = a.contact;
      g.position.set(x, 0.72 + street.height, z);
      g.rotation.set(
        street.pitch + T.MathUtils.lerp(s.previousPitch, s.pitch, a0) * 0.65,
        yaw,
        street.roll + T.MathUtils.lerp(s.previousRoll, s.roll, a0) * 0.65,
        "YXZ",
      );
      look.current.x = T.MathUtils.damp(look.current.x, head.current.x, 16, dt);
      look.current.y = T.MathUtils.damp(look.current.y, head.current.y, 16, dt);
      focus.current = T.MathUtils.damp(
        focus.current,
        c.media && c.mode === "cockpit" && s.speed < 1
          ? 1
          : 0,
        7,
        dt,
      );
      const zoom = focus.current;

      a.v.set(
        c.mode === "cockpit" ? -0.34 : 0,
        c.mode === "cockpit"
          ? car !== "amg"
            ? 0.4
            : 0.333
          : c.mode === "wide"
            ? 0.34
            : vehicleSpecs[car].height * 0.42,
        c.mode === "cockpit" ? (car !== "amg" ? 0.24 : 0.31) : c.mode === "wide" ? 0.64 : -1.65,
      );
      if(car==="amg"&&c.mode==="cockpit")a.v.set(-.35,.425,.155);
      if(car==="amg"&&c.mode==="wide")a.v.set(0,.436,.492);

      seat.current = T.MathUtils.damp(seat.current, c.seat / 100, 12, Math.min(dt, 0.05));
      if (c.mode === "cockpit" || c.mode === "wide")
        a.v.z -= seat.current * (1 - zoom);
      g.updateWorldMatrix(true, false);
      camera.position.copy(g.localToWorld(a.v));
      camera.quaternion
        .copy(g.quaternion)
        .multiply(
          a.q.setFromEuler(
            a.e.set(
              look.current.y * (1 - zoom) -
                0.17 * zoom -
                (car !== "amg" && c.mode === "cockpit"
                  ? car==="bmw-e30"?.164:.092
                  : c.mode === "wide"
                    ? 0.24
                    : car==="amg"&&c.mode==="cockpit"?.14:0),
              look.current.x * (1 - zoom) +
                (car==="amg"?-.53:-.46) * zoom,
              0,
              "YXZ",
            ),
          ),
        );
      if (outside(c.mode)) {
        const pace=T.MathUtils.smoothstep(s.speed,8,145);
        chaseLag.current=T.MathUtils.damp(chaseLag.current,c.mode==="chase"?
          T.MathUtils.clamp(s.yawRate*.125,-.13,.13)*pace:0,7,Math.min(dt,.05));
        const theta =
          g.rotation.y +
          (c.mode === "front"
            ? Math.PI + 0.5
            : c.mode === "side"
              ? Math.PI / 2
              : c.mode === "orbit"
                ? 0.74
                : 0) +
          look.current.x-(c.mode==="chase"?chaseLag.current:0);
        const spec = vehicleSpecs[car];
        const zoom=c.mobileView?c.mobileZoom??1.12:1;
        const radius = c.mode==="drone"?((c.mobileView?9:12)+pace*4)/zoom:
          ((c.mode === "chase" ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow") ? 3.9 : 3.36)+pace*.36 : 3) + spec.halfLength) *
          (c.mobileView?((camera as T.PerspectiveCamera).aspect<1?1.05:.88)/zoom:Math.max(1, 1.25 / ((camera as T.PerspectiveCamera).aspect || 1)));
        camera.position.set(
          g.position.x + radius * Math.sin(theta),
          g.position.y +
            radius *
              (c.mode==="drone"?.84:c.mode === "chase" ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow") ? .345 : .295) : c.mode === "side" ? (s.crashed ? 0.39 : 0.12) : 0.19) +
            look.current.y * 3,
          g.position.z + radius * Math.cos(theta),
        );
        if (map === "city" && (camera.position.x < cityBounds.west - 4 || camera.position.x > cityBounds.east + 4 || camera.position.z < cityBounds.north - 4 || camera.position.z > cityBounds.south + 4)) {
          // Keep the camera on the playable side of the perimeter scenery.
          camera.position.x = g.position.x - radius * Math.sin(theta);
          camera.position.z = g.position.z - radius * Math.cos(theta);
          camera.position.y = g.position.y + radius * 0.48;
        }
        if((map==="alpine"||map==="dunes"||map==="snow") && (c.mode==="chase"||c.mode==="drone")){
          const rise=groundHeight(map,camera.position.x,camera.position.z)-street.height;
          camera.position.y+=rise*(c.mode==="chase"?.82:.5);
        }
        camera.position.y = Math.max(
          camera.position.y,
          groundHeight(map, camera.position.x, camera.position.z) + 0.62,
        );
        const tunnel=tunnelAt(map,s.x,s.z);
        if(tunnel&&camera.position.z>=tunnel.start&&camera.position.z<=tunnel.end){
          const section=tunnelSection(tunnel,camera.position.z);
          camera.position.x=T.MathUtils.clamp(camera.position.x,section.x-section.width+.9,section.x+section.width-.9);
          const lateral=(camera.position.x-section.x)/section.width;
          camera.position.y=Math.min(camera.position.y,section.y+3.5+(tunnelCeiling-3.5)*Math.sqrt(1-lateral*lateral)-.65);
        }
        const lead=c.mode==="drone"?4+pace*3:c.mode==="chase"?pace*1.5:0;
        camera.lookAt(
          g.position.x-lead*Math.sin(yaw),
          g.position.y + spec.height * (c.mode === "chase" ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow") ? .58 : .45) : 0.06)
            - (!c.mobileView && c.mode === "chase" ? .54 + pace * .18 : 0),
          g.position.z-lead*Math.cos(yaw),
        );
        if(c.mode==="chase")camera.rotateZ(chaseLag.current*.14);
      }
    }
    const motion=T.MathUtils.smoothstep(s.speed,65,185)*(s.nitroActive?.86:.42);
    speedMotion.current?.style.setProperty("opacity", motion.toFixed(3));
    hud.current?.style.setProperty("--nitro-fill",Math.round(s.nitro*100)+"%");
    hud.current?.toggleAttribute("data-nitro",s.nitroActive);
    speedMotion.current?.toggleAttribute("data-nitro",s.nitroActive);
    speedMotion.current?.toggleAttribute("data-motion",motion>.01);
    if (camera instanceof T.PerspectiveCamera) {
      const far=(map==="alpine"||map==="valley"||map==="dunes"||map==="snow")?900:540;
      const near = outside(c.mode) ? .32 : .035;
      if(camera.far!==far || camera.near!==near){
        camera.far=far; camera.near=near; camera.updateProjectionMatrix();
      }
      const baseFov = (c.mode === "cockpit"
          ? (car !== "amg" ? 64 : 66) -
            Math.min(39, Math.max(9, camera.aspect * 24)) * focus.current
          : outside(c.mode)
            ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow") && c.mode === "chase" ? (c.mobileView?57:54) : (c.mobileView?50:47))
            : 65) + Math.min(10, s.speed / 25)+(s.nitroActive?5:0)-(c.mobileView&&!outside(c.mode)?((c.mobileZoom??1.12)-1)*22:0);
      // Perspective projection scales with the cotangent of half the FOV.
      // Magnify the desktop exterior car by 40% without changing its dimensions.
      const targetFov = !c.mobileView && outside(c.mode)
        ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(baseFov / 2)) / 1.4))
        : baseFov;
      const fov = T.MathUtils.damp(
        camera.fov,
        targetFov,
        4,
        Math.min(dt, 0.05),
      );
      if (Math.abs(fov - camera.fov) > 0.001) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    if(c.youtube && g)projectVideo(camera,g,car==="amg",c.mode==="cockpit"||c.mode==="wide");
    const tunnelMix=tunnelBlend(map,s.x,s.z);
    const sunLevel=time==="night"?.16:weather!=="clear"?.72:time==="evening"?((map==="alpine"||map==="valley"||map==="dunes"||map==="snow")?3.25:1.85):4.15;
    const ambientLevel=time==="night"?.32:time==="evening"?((map==="alpine"||map==="valley"||map==="dunes"||map==="snow")?1.5:.88):weather==="clear"?1.45:1.1;
    if(ambient.current)ambient.current.intensity=T.MathUtils.damp(ambient.current.intensity,ambientLevel*(1-.78*tunnelMix),5,dt);
    if(tunnelLight.current){
      tunnelLight.current.position.set(s.x,groundHeight(map,s.x,s.z)+6,s.z-3);
      tunnelLight.current.intensity=T.MathUtils.damp(tunnelLight.current.intensity,38*tunnelMix,5,dt);
    }
    if (sun.current) {
      sun.current.intensity=T.MathUtils.damp(sun.current.intensity,sunLevel*(1-.94*tunnelMix),5,dt);
      const [dx,dy,dz]=skyDirection(time);
      sun.current.position.set(s.x+dx*90,groundHeight(map,s.x,s.z)+dy*90,s.z+dz*90);
      sun.current.target.position.set(s.x, groundHeight(map, s.x, s.z), s.z);
      sun.current.target.updateMatrixWorld();
    }
    hud.current?.style.setProperty(
      "--speed-sweep",
      (s.speed / MAX_SPEED_KMH) * 270 + "deg",
    );
    timer.current += dt;
    if (timer.current >= 0.1) {
      timer.current = 0;
      engineAudio(c.engine, s.speed / 3.6, gas, c.car, s.gear, !outside(c.mode),s.rpm,tunnelMix,s.nitroActive);
      const rail=railwayState(map,s.railwayTime),wait=rail?.closed&&Math.abs(s.z-rail.z)<70?rail.wait:0;
      if(c.railwayWait!==wait){c.railwayWait=wait;c.onRailway?.(wait);if(wait>0)railwayBell()}
      const station=c.map==="dunes"&&desertStationNearby(s.x,s.z)?(desertStationPump(s.x,s.z)?(s.speed<=4&&!s.crashed&&!s.closedCourse?"ready":"stop"):"near"):"";
      if(c.stationState!==station){c.stationState=station;c.onStation?.(station)}
      const currentSpeed = String(Math.round(s.speed));
      hud.current?.setAttribute("aria-valuenow", currentSpeed);
      if (hudSpeed.current) hudSpeed.current.textContent = currentSpeed;
      if (hudState.current) {
        const gear = !c.engine ? "P" : s.gear < 0 ? "R" : "D" + s.gear;
        hudState.current.textContent = k.has("Space")
          ? gear + " · BRAKE"
          : s.nitroActive?gear+" · NITRO":gear;
      }
    }
  }, -1); // Advance the rig before the road, wheels and reflections.
  return (
    <>
      <DrivingSky night={time==="night"} sunset={time === "evening"} overcast={weather !== "clear"} dusty={map==="dunes"&&weather==="sandstorm"}/>
      <fog
        attach="fog"
        args={[
          map==="dunes"&&weather==="sandstorm"?(time==="night"?"#251b13":"#b79a70"):weather !== "clear" && time !== "night"
            ? "#a0b1bf"
            : time === "night"
            ? "#000000"
            : time === "evening"
              ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow")?"#f8b48c":"#c79b79")
              : "#b4bec3",
          map==="dunes"&&weather==="sandstorm"?6:map==="snow"?35:map==="alpine"?14:weather === "clear" ? (map==="valley"?90:38) : 32,
          map==="dunes"&&weather==="sandstorm"?67:map==="snow"?(weather==="clear"?425:230):map==="alpine"?(weather==="clear"?275:165):weather === "clear" ? (map==="dunes"?575:map==="valley"?675:315) : 235,
        ]}
      />
      <hemisphereLight ref={ambient}
        args={[
          time === "evening" ? "#c7d6ff" : "#e6f2ff",
          time === "evening" ? "#886177" : "#898278",
          time === "night" ? 0.32 : time === "evening" ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow")?1.5:.88) : weather === "clear" ? 1.45 : 1.1,
        ]}
      />
      <directionalLight
        ref={sun}
        position={[34, 31, -77]}
        intensity={time === "night" ? 0.16 : weather !== "clear" ? 0.72 : time === "evening" ? ((map==="alpine"||map==="valley"||map==="dunes"||map==="snow")?3.25:1.85) : 4.15}
        color={time === "night"?"#b7d3ee":time === "evening" ? "#ffb475" : "#fff0d6"}
      />
      <pointLight ref={tunnelLight} intensity={0} distance={23} decay={2} color="#ffebc5"/>
      <Environment resolution={128}>
        <Lightformer
          intensity={time === "night" ? 0.3 : time === "day" ? 2.3 : 2}
          position={[0, 5, -4]}
          scale={[8, 4, 1]}
        />
        <Lightformer
          intensity={time === "night" ? 0.15 : 0.9}
          color="#dbeaff"
          position={[-5, 1.9, 2]}
          rotation-y={Math.PI / 2}
          scale={[5, 1.6, 1]}
        />
        <Lightformer
          intensity={time === "night" ? 0.12 : 0.6}
          color="#fff0db"
          position={[5, 2.4, -1]}
          rotation-y={-Math.PI / 2}
          scale={[6, 2.5, 1]}
        />
      </Environment>
      <RaceWorld controls={controls}/>
      <WorldGateways map={map}/>
      <Tunnels map={map}/>
      <RoadDetails key={map} map={map} sim={sim} controls={controls}/>
      {(map==="dunes"||map==="snow")&&<RailwayCrossing key={map} map={map} sim={sim}/>}
      {map==="alpine"||map==="dunes"||map==="snow"?<>
        <Alpine key={map} sim={sim} controls={controls}/>
        <Traffic map={map} sim={sim} night={time!=="day"}/>
      </>:map==="valley"?<>
        <Valley sim={sim} controls={controls}/>
        <Traffic map={map} sim={sim} night={time!=="day"}/>
      </>:<>
      <City map={map} night={time !== "day"} sim={sim} controls={controls} />
      <CityLife key={map} sim={sim} map={map} night={time !== "day"} />
      </>}
      <Rainfall controls={controls} sim={sim} />
      {map==="dunes"&&<Sandstorm controls={controls} sim={sim}/> }
      <FrameBudget controls={controls} />
      <TireEffects sim={sim} controls={controls} />
      <group ref={rig}>
        <Indicators controls={controls} />
        <CrashFX sim={sim} controls={controls} />
        {car === "amg" && <WindshieldRain car={car} controls={controls} sim={sim} />}
        {car !== "porsche" && <PlayerVehicle key={car} id={car} controls={controls} sim={sim}/>}
        {car==="porsche" && loadPorscheExterior && <Exterior controls={controls} sim={sim}/>}
        {car!=="amg" && loadCabin && <group ref={cabin}><Porsche key={car} controls={controls} sim={sim}/></group>}
        <object3D ref={beamTarget} position={[0, -1.9, -25]} />
        <spotLight
          ref={beam}
          position={[-0.65, -0.1, -2.1]}
          angle={0.28}
          penumbra={0.65}
          distance={105}
          intensity={0}
          color="#e6f3ff"
        />
        <spotLight
          ref={beam2}
          position={[0.65, -0.1, -2.1]}
          angle={0.28}
          penumbra={0.65}
          distance={105}
          intensity={0}
          color="#e6f3ff"
        />
      </group>
    </>
  );
}

export const DriveScene = memo(DriveSceneImpl);
