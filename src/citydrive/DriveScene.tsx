import {wipers} from "./Wipers";
import {frameBeat} from "./RearView";
import type {HelpLevel} from "./SteerHelp";
import type {Priority} from "./settings";
import {trackHeading,bendPreview,followShot,seatedEye} from "./CameraSpring";
import {createCinema} from "./CinemaCamera";
import {paneFor} from "./Windshield";
import {FrontWindshield} from "./FrontWindshield";
import {desertMask,fuelPumpAt,fuelStationNear,roofAt} from "./OpenWorldMap";
import {beamDip} from "./HeadBeam";
import {HeadCones} from "./HeadCones";
import type {MotionBlur} from "./settings";
import {smoothTilt,steeringInput,type DriveButtons} from "./Steering";
import {RailwayCrossing} from "./RailwayCrossing";
import {railwayState} from "./Railway";
import {Tunnels} from "./Tunnels";
import {Sandstorm} from "./Sandstorm";
import {skyDirection} from "./SkyDirection";
import {WorldGateways} from "./WorldGateways";
import {signalHalfPeriod,signalPhaseMs,signalLit} from "./TurnSignal";
import { RaceWorld } from "./RaceWorld";
import { HomeCars } from "./HomeCars";
import { homeGarage } from "./HomeGarage";
import { homeDoors, homeOffer, type HomeOffer } from "./HomeHill";
import type { Friends } from "./Friends";
import type { Race, Position } from "./Race";
import {projectVideo} from "./DashVideo";
import { Alpine, RoadDetails } from "./Alpine";

import { Valley } from "./Valley";
import { OpenWorld } from "./OpenWorld";
import { atmosphere, openAir, trafficLamps } from "./Atmosphere";
import { Traffic } from "./Traffic";
import { Indicators } from "./Indicators";
import { CrashFX } from "./CrashFX";
import { Exterior, outside, type View } from "./Vehicles";
import { cityDetailLayer } from "./LookoutCorridor";
import { DrivingSky } from "./Scenery";
import { Suspense, useCallback, useEffect, useRef, memo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { DrivingEnvironment } from "./DrivingEnvironment";
import * as T from "three";
import { engineAudio, clickAudio, impactAudio, railwayBell } from "./audio";
import {
  gatewayAt,gatewayEntry,type GatewayEntry,
  cityBounds,
  chassisContact,
  roadSurface, groundHeight,desertStationNearby,desertStationPump,tunnelAt,tunnelBlend,tunnelSection,tunnelCeiling,
  vehicleSpecs,
  Drive,
  redline,
  type Car,
  type RoadMap,
} from "./physics";
import {readPad,rumble} from "./Gamepad";
import {dialSpan} from "./DriveHud";
import {Roadside} from "./Roadside";
import {shadersWarming} from "./ShaderWarmup";
import { CityLife } from "./CityLife";
import { City } from "./City";
import type {WheelSet} from "./WheelSets";
import {Wilds} from "./Wilds";
import {Storm} from "./Storm";
import {lightning} from "./Scenery";
import {OwnCabin,hasOwnCabin,ownCabins,type Seat} from "./OwnCabin";
import { PlayerVehicle } from "./PlayerVehicle";

import { TireEffects } from "./TireEffects";
import { AirFlow } from "./AirFlow";
import { BodyMotion, springsOf } from "./BodyMotion";
import { ExhaustFlames } from "./ExhaustFlames";
import { FrameBudget } from "./FrameBudget";
import { Porsche } from "../game/Porsche";
import type { Settings,NeonColor, Weather } from "./settings";
import { Rainfall } from "./Rain";
export type Controls = {
  friends?:Friends;
  race?:Race;
  phoneWheel?:import("./PhoneWheel").PhoneWheel;
  /** Time of the last flash from the exhaust, in ms. */
  spawn?:Pick<Position,"x"|"z"|"yaw"|"speed">&{y?:number};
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
  /** Draw 2560 by 1440 pixels whatever the screen. */
  twoK?: boolean;
  /** Size of the car in the chase view, 1 as standard. */
  chaseSize?: number;
  /** How far the chase camera leans into a bend, in degrees. */
  chaseTilt?: number;
  motionBlur?: MotionBlur;
  /** Development only: the picture without gathering several frames. */
  plain?: boolean;
  /** True while the graphics chip is at its limit. */
  tight?: boolean;
  /** How much is left out because the graphics chip cannot keep up: 0 nothing, 1 the traced shade, 2 also some grass. */
  strain?: number;
  /** The car is in the desert, where sand can fly. */
  sandy?: boolean;
  /** What gives way when the graphics chip cannot keep up: detail, or the frame rate. */
  priority?: Priority;
  steerHelp?: HelpLevel;
  /** How much the road mirrors when it is dry, 0 to 1, and the look of the finished picture. */
  roadShine?:number;
  look?:"cinematic"|"natural";
  /** 0 in the open, 1 below a bridge or in a tunnel. The picture adapts to it like an eye. */
  sheltered?:number;
  /** True while nitro flames are visible. */
  nitroGlow?: boolean;
  car: Car;
  mode: View;
  paint: Record<Car,string>;
  /** The driver changes gear, instead of the car. */
  manual?: boolean;
  shift?: number;
  /** Alloys, tyres and brakes fitted in the garage. */
  wheels?: Partial<Record<Car,WheelSet>>;
  here?: { x: number; z: number };
  keys: DriveButtons;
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
  homeState?:string;
  onHome?:(offer:HomeOffer|undefined)=>void;
  onTakeCar?:(slot:number)=>void;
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
const cabinLift = (car: Car) => vehicleSpecs[car].height > 1.7 ? .30 : 0;
function DriveSceneImpl({
  controls,
  hud,
  hudSpeed,
  hudState,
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
}) {
  const sim = useRef(new Drive(map)),
    cabin = useRef<T.Group>(null),
    rig = useRef<T.Group>(null),
    sun = useRef<T.DirectionalLight>(null),
    ambient = useRef<T.HemisphereLight>(null),
    tunnelLight = useRef<T.PointLight>(null),
    beam = useRef<T.SpotLight>(null),
    blink = useRef(-1),
    previousSignalStart = useRef(0),
    beamTarget = useRef<T.Object3D>(null),
    alive = useRef({motion:new BodyMotion(),beat:0,rough:.1}),
    ready = useRef(false),
    last = useRef(0),
    timer = useRef(0),
    look = useRef({ x: 0, y: 0 }),
    focus = useRef(0),
    // Heading of the chase camera, how fast it turns, and its smoothed pull.
    trail = useRef({yaw:0,rate:0,pull:0,heading:0,turning:0,bank:0,bankRate:0,look:0}),
    seat = useRef(controls.current.seat / 100),
    head = useRef({ x: 0, y: 0 }),
    scratch = useRef({
      q: new T.Quaternion(),
      level: new T.Quaternion(),
      e: new T.Euler(),
      v: new T.Vector3(),
      contact: { height: 0, pitch: 0, roll: 0 },
    });
  const lastCollision=useRef(0);
  const cameraMount=useRef({road:0,rise:0,mode:"",fresh:true,y:0,pitch:0,roll:0,yaw:0});
  const cast=useRef({x:1e9,z:1e9,dirty:true,right:new T.Vector3(),up:new T.Vector3(),at:new T.Vector3(),sun:new T.Vector3()});
  const lens=useRef({rise:0,ahead:0,fresh:true,shake:0,rough:0,turn:0,exhaust:0,surge:0,sway:0});
  const air=atmosphere(map,time,weather);
  const view = useRef<Controls["mode"]>("cockpit");
  const cinema = useRef<ReturnType<typeof createCinema> | null>(null);
  cinema.current ??= createCinema(() => sim.current.map === "kaido");
  // Trees near the car changed, so the shadow map is out of date.
  const onKnock = useCallback((amount: number) => { lens.current.shake = Math.max(lens.current.shake, amount); }, []);
  const onScenery = useCallback(() => { cast.current.dirty = true; }, []);
  // Lets the browser checks inspect the scene. Removed from production builds.
  useEffect(()=>{if(import.meta.env.DEV||import.meta.env.VITE_QA)Object.assign(window,{apex:{scene,gl,camera,sim:sim.current,controls:controls.current,wipers,frameBeat}})});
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
          ["orbit","drone","chase","far"].includes(controls.current.mode) ? -20 : -1.15,
          ["orbit","drone","chase","far"].includes(controls.current.mode) ? 20 : 1.15,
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
      view.current = c.mode;cinema.current!.cut();
      cameraMount.current.fresh=lens.current.fresh=true;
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
        s.yaw=s.previousYaw=p.yaw;s.land(p.y);
        if(c.engine){s.speed=p.speed;s.vx=-Math.sin(p.yaw)*p.speed/3.6;s.vz=-Math.cos(p.yaw)*p.speed/3.6;}
      }
      if(c.race&&!c.race.result){
        if(!c.race.placed&&c.map==="dunes")c.race.place(s);
        else if(c.race.placed){c.friends?.cancel();c.race.result="cancelled"}
      }

      last.current = c.reset;
      cast.current.dirty=lens.current.fresh=cameraMount.current.fresh=true;
    }
    s.map = c.map;
    if (c.shift) { s.shiftGear(c.shift, c.car); c.shift = 0; }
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
    const exposed=(c.map==="alpine"||c.map==="snow")?T.MathUtils.clamp(groundHeight(c.map,s.x,s.z)/450,.12,1):c.map==="valley"&&Math.abs(s.z)<145?.35:c.map==="kaido"&&s.z>1640&&s.rideHeight>9?.55:0;
    const shelter=tunnelBlend(map,s.x,s.z);
    const crosswind=(s.storm+(c.weather==="rain"||c.weather==="rain-4k"?.16:0)+exposed*.18)*(1-shelter);
    s.windX=crosswind*(.65+.42*Math.sin(gust*.72)+.24*Math.sin(gust*2.1+s.z*.006));
    s.windZ=crosswind*.21*Math.sin(gust*.38);
    s.wetness = T.MathUtils.damp(s.wetness, (c.weather === "rain"||c.weather === "rain-4k" ? 1 : 0)*(1-shelter), 1.5, Math.min(dt, 0.05));
    const pad=readPad();
    const nitroKey=k.has("ShiftLeft")||k.has("ShiftRight")||pad.boost;
    // A phone on a real wheel steers. Its pedals only count while they are used.
    const wheel=c.phoneWheel?.read(),pedals=wheel?wheel.gas-wheel.brake:0;
    const gas = pedals || pad.gas ||
        Number(k.has("KeyW") || k.has("ArrowUp") || (nitroKey&&!k.has("KeyS")&&!k.has("ArrowDown"))) -
        Number(k.has("KeyS") || k.has("ArrowDown"));
    if(c.refuel){s.refuel(c.car);c.refuel=false;}
    if(c.stationRefuel){c.stationRefuel=false;const offer=c.map==="kaido"?homeOffer(s.x,s.z,s.speed,homeDoors.want,homeGarage.get()):undefined;
      if(offer?.id.startsWith("door"))homeDoors.toggle(+offer.id.slice(4));else if(offer)c.onTakeCar?.(+offer.id.slice(3));else c.onFuelMessage?.(s.stationFuel(c.car))}
    c.gyroTurn=c.gyroEnabled?smoothTilt(c.gyroTurn??0,c.gyroTarget??0,dt,s.speed):0;
    const elapsed=shadersWarming()?0:dt;
    const digital=k.steering(waiting||s.alpha+elapsed*120>=1);
    const {turn,direct}=steeringInput(digital,wheel?.turn,pad.steer,c.gyroTurn);
    s.step(
      {
        powered:c.engine,
        gas: !waiting && c.engine && performance.now() >= (c.startUntil ?? 0) ? gas : 0,
        turn:waiting?0:turn,
        steeringSensitivity:c.steeringSensitivity,
        direct,
        drift: k.has("Space")||pad.drift||!!wheel?.drift,
        boost: nitroKey||!!wheel?.boost,
        tyre: c.wheels?.[c.car]?.tyre,
        manual: !!c.manual,
        help: c.steerHelp,
        signal: !!c.left || !!c.right,
      },
      c.car,
      // Nothing is drawn while a region is prepared, so the car waits too.
      elapsed,
    );
    if(waiting){s.vx=s.vz=0;race!.place(s)}
    race?.advance(Math.min(dt,.05),s);
    const signalElapsed=Math.max(0,performance.now()-(c.signalStarted??0));
    const phaseMs=signalPhaseMs(signalElapsed);
    const signalPhase=(c.left||c.right)?Math.floor(signalElapsed/signalHalfPeriod):-1;
    c.signalOn=signalLit(c.left,c.right,phaseMs);
    if(s.collisionSerial!==lastCollision.current){
      if(s.collisionSerial>0&&s.collisionSerial>lastCollision.current){
        impactAudio(s.collisionSound,s.collisionScrape,s.hitX);
        lens.current.shake=Math.min(1,lens.current.shake+(s.collisionScrape?.2:.25+s.collisionSound*.8));
      }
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
    for (const lamp of [beam.current]) {
      if (!lamp || !beamTarget.current) continue;
      // An unlit lamp still costs every pixel on screen, so take it out entirely.
      lamp.visible=c.lights;
      lamp.target = beamTarget.current;
      // In daylight a headlamp hardly shows on the road.
      lamp.intensity = c.lights ? 6200 * (c.time === "night" ? 1 : c.time === "evening" ? .42 : c.weather === "clear" ? .05 : .16) : 0;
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
      chassisContact(map, x, z, yaw, car, a.contact, s.rideHeight);
      const street = a.contact;
      // The body rides on its own springs. The road only pushes at the wheels.
      g.position.set(x, 0.72 + T.MathUtils.lerp(s.previousRideHeight, s.rideHeight, a0), z);
      g.rotation.set(T.MathUtils.lerp(s.previousPitch, s.pitch, a0), yaw, T.MathUtils.lerp(s.previousRoll, s.roll, a0), "YXZ");
      // On top of that the body lives on its springs. Every wheel finds the road again by itself.
      const live=alive.current,sprung=springsOf(vehicleSpecs[car].height,car);
      if(s.crashed)live.motion.reset();
      else{
        if(live.beat++%8===0){const ground=roadSurface(map,x,z,s.rideHeight);c.sandy=map==="kaido"&&desertMask(x,z)>.3;live.rough=ground==="asphalt"?.10:ground==="concrete"?.15:.85}
        const along=-(s.vx*Math.sin(yaw)+s.vz*Math.cos(yaw)),revs=Math.min(1,s.rpm/7500);
        live.motion.step(Math.min(dt,.1),sprung,{speed:along,sway:s.sway,ride:g.position.y,rough:live.rough,revs,gas:s.throttle,engine:c.engine});
        g.rotation.x+=live.motion.pitch;g.rotation.z+=live.motion.roll+live.motion.tremble(sprung,revs,s.throttle,along,c.engine);g.position.y+=live.motion.heave;
      }
      if(s.crashed&&(s.tumble.busy||Math.abs(s.tumble.roll)>.01)){
        // Turned about the middle of the body, which rides on whichever corner is lowest.
        const own=vehicleSpecs[car],roll=s.tumble.roll,mid=s.tumble.raised({half:own.halfWidth,tall:own.height,mass:1})+own.height/2,arm=.72-own.height/2;
        g.position.x-=arm*Math.sin(roll)*Math.cos(yaw);g.position.z+=arm*Math.sin(roll)*Math.sin(yaw);g.position.y+=mid+arm*Math.cos(roll)-.72;
        g.rotation.z+=roll;g.rotation.x+=s.tumble.pitch;
      }
      const force = lens.current, ease = 1 - Math.exp(-7 * Math.min(dt, .05));
      force.surge += (T.MathUtils.clamp(s.surge, -14, 12) - force.surge) * ease;
      force.sway += (T.MathUtils.clamp(s.sway, -16, 16) - force.sway) * ease;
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
      const preview=s.crashed?0:bendPreview(s.renderSteer,s.yawRate,s.speed,vehicleSpecs[car].wheelbase,s.drift);

      a.v.set(
        c.mode === "cockpit" ? -0.34 : 0,
        c.mode === "cockpit"
          ? car !== "amg"
            ? 0.392
            : 0.333
          : c.mode === "wide"
            ? 0.34
            : vehicleSpecs[car].height * 0.42,
        c.mode === "cockpit" ? (car !== "amg" ? 0.235 : 0.31) : c.mode === "wide" ? 0.64 : -1.65,
      );
      if(car==="amg"&&c.mode==="cockpit")a.v.set(-.35,.425,.155);
      if(car==="amg"&&c.mode==="wide")a.v.set(0,.436,.492);
      // On the bonnet, just ahead of the glass, and low beside the rear wheel.
      const pane=paneFor(car);
      if(c.mode==="hood")a.v.set(0,pane.bottomY+.235,pane.bottomZ-.02);
      if(c.mode==="wheel")a.v.set(-vehicleSpecs[car].halfWidth-.40,-.30,vehicleSpecs[car].halfLength+.42);

      // Cars with a cabin of their own seat the driver where the real car does.
      const own: Seat | null = hasOwnCabin(car) && (c.mode === "cockpit" || c.mode === "wide") ? ownCabins[car] : null;
      if (own) { const at = c.mode === "cockpit" ? own.eye : own.wide; a.v.set(at[0], at[1] - .72, at[2]); }
      // SUVs seat the driver well above a sports car.
      const lift = !own && (c.mode === "cockpit" || c.mode === "wide") ? cabinLift(car) : 0;
      a.v.y += lift; if (cabin.current) cabin.current.position.y = lift;
      seat.current = T.MathUtils.damp(seat.current, c.seat / 100, 12, Math.min(dt, 0.05));
      if (c.mode === "cockpit" || c.mode === "wide") {
        a.v.z -= seat.current * (1 - zoom);
        // Belts give a little: braking carries the head forward, power presses
        // it back, and a corner pushes it towards the outside.
        a.v.z += force.surge * .0012 * (1 - zoom);
        a.v.x += force.sway * .0008 * (1 - zoom);
        a.v.y -= Math.abs(force.sway) * .0002 * (1 - zoom);
      }
      g.updateWorldMatrix(true, false);
      camera.position.copy(g.localToWorld(a.v));
      // Seated views keep the horizon: the eyes take up most of the body's roll and
      // pitch, so the cabin leans around the driver instead of the world tipping over.
      const mounted=c.mode==="hood"||c.mode==="wheel",seated=c.mode==="cockpit"||c.mode==="wide"||c.mode==="fpv"||mounted;
      const mount=cameraMount.current,frame=Math.min(dt,.1),roadY=street.height+.72;
      if(mount.mode!==c.mode || mount.fresh){
        mount.mode=c.mode;
        mount.fresh=lens.current.fresh=true;
        lens.current.turn=0;
      }
      if(mount.fresh){mount.y=mount.road=roadY;mount.rise=0;mount.pitch=g.rotation.x;mount.roll=g.rotation.z;mount.yaw=yaw;mount.fresh=false;}
      const settle=seatedEye(mount,roadY,g.position.y,g.rotation.x,g.rotation.z,frame);
      mount.yaw+=Math.atan2(Math.sin(yaw-mount.yaw),Math.cos(yaw-mount.yaw))*(1-Math.exp(-10*frame));
      if(seated){
        camera.position.y+=(mounted?.25:1)*settle;
        // A camera bolted to the body moves with it. The driver's eyes stay level.
        a.level.setFromEuler(a.e.set(mounted?g.rotation.x*.75:mount.pitch*.92,g.rotation.y,mounted?g.rotation.z*.6:s.crashed?g.rotation.z:mount.roll*.30,"YXZ"));
      }
      camera.quaternion
        .copy(seated?a.level:g.quaternion)
        .multiply(
          a.q.setFromEuler(
            a.e.set(
              look.current.y * (1 - zoom) -
                0.17 * zoom -
                (own ? (c.mode === "cockpit" ? own.pitch : own.widePitch) : car !== "amg" && c.mode === "cockpit"
                  ? car==="bmw-e30"?.164:.092
                  : c.mode === "wide"
                    ? 0.24
                    : car==="amg"&&c.mode==="cockpit"?.14:c.mode==="hood"?.075:c.mode==="wheel"?-.02:0),
              look.current.x * (1 - zoom) +
                (car==="amg"?-.53:-.46) * zoom,
              0,
              "YXZ",
            ),
          ),
        );
      if(c.mode==="cinema"){
        const lensCamera=camera as T.PerspectiveCamera,shot=cinema.current!.update({x:g.position.x,y:mount.y-.72,z:g.position.z,yaw,vx:s.vx,vz:s.vz},lensCamera.aspect,dt);
        camera.position.set(shot.spot.x,shot.spot.y,shot.spot.z);a.v.set(shot.aim.x,shot.aim.y,shot.aim.z);camera.lookAt(a.v);
        if(Math.abs(lensCamera.fov-shot.fov)>.001){lensCamera.fov=shot.fov;lensCamera.updateProjectionMatrix()}
      }else if (outside(c.mode)&&!mounted) {
        const pace=T.MathUtils.smoothstep(s.speed,8,190),far=c.mode==="far",chasing=c.mode==="chase"||far,swing=trail.current,step=Math.min(dt,.05);
        const turnTo=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
        // The camera follows the way the car is travelling, not the way it
        // points, and swings round late. So the car turns within the picture.
        const forward=-(s.vx*Math.sin(yaw)+s.vz*Math.cos(yaw));
        const slipping=forward>3.5?T.MathUtils.clamp(turnTo(Math.atan2(-s.vx,-s.vz)-yaw),-1.1,1.1):0;
        if(lens.current.fresh){swing.yaw=swing.heading=yaw;swing.rate=swing.pull=swing.turning=swing.bank=swing.bankRate=swing.look=0}
        // How fast the car is turning, freed of the small steps between two pictures.
        const spin=dt>0?T.MathUtils.clamp(turnTo(yaw-swing.heading)/Math.max(dt,1/240),-2.4,2.4):0;swing.heading=yaw;
        swing.turning=T.MathUtils.damp(swing.turning,s.crashed?0:spin,5.5,step);
        trackHeading(swing,yaw,slipping,s.drift,pace,step);
        const free=Math.max(0,1-Math.abs(look.current.x)*.9);
        const tracking=chasing?1:c.mode==="drone"?.65:.24;
        // It drops back under power and closes in under braking.
        const accel=T.MathUtils.clamp(s.surge,-13,11);
        swing.pull=T.MathUtils.damp(swing.pull,s.crashed?0:accel*(accel<0?.046:.050)+(s.nitroActive?.34:0),s.nitroActive?3.2:1.9,step);
        const theta =
          mount.yaw + turnTo(swing.yaw-mount.yaw)*tracking*free +
          (c.mode === "front"
            ? Math.PI + 0.5
            : c.mode === "side"
              ? Math.PI / 2
              : c.mode === "orbit"
                ? 0.74
                : 0) +
          look.current.x;
        const spec = vehicleSpecs[car],follow=followShot(pace,swing.pull,spec.height,far);
        const zoom=c.mobileView?c.mobileZoom??1.12:1;
        const baseRadius = c.mode==="drone"?((c.mobileView?9:12)+pace*4)/zoom:
          ((chasing ? follow.radius/(c.chaseSize??1) : 3) + spec.halfLength) *
          (c.mobileView?((camera as T.PerspectiveCamera).aspect<1?1.05:.88)/zoom:Math.max(1, 1.25 / ((camera as T.PerspectiveCamera).aspect || 1)));
        const radius=baseRadius*(c.mode==="side"||c.mode==="orbit"?1.09:1)+(chasing?0:tracking*free*(.46*pace+.55*swing.pull));
        camera.position.set(
          g.position.x + radius * Math.sin(theta),
          mount.y +
            (chasing ? follow.height - .72 : radius *
              (c.mode==="drone"?.72:c.mode === "side" ? (s.crashed ? 0.39 : 0.12) : 0.19)) +
            look.current.y * 3,
          g.position.z + radius * Math.cos(theta),
        );
        if (map === "city" && (camera.position.x < cityBounds.west - 4 || camera.position.x > cityBounds.east + 4 || camera.position.z < cityBounds.north - 4 || camera.position.z > cityBounds.south + 4)) {
          // Keep the camera on the playable side of the perimeter scenery.
          camera.position.x = g.position.x - radius * Math.sin(theta);
          camera.position.z = g.position.z - radius * Math.cos(theta);
          camera.position.y = g.position.y + radius * 0.48;
        }
        const view=lens.current;
        if(chasing||c.mode==="drone"||c.mode==="front"){
          // Follow the road's slope with a little lag so kerbs and bumps never jolt the view.
          const behind=T.MathUtils.clamp(groundHeight(map,camera.position.x,camera.position.z,true,s.rideHeight)-street.height,-4,4);
          const front=T.MathUtils.clamp(groundHeight(map,x-20*Math.sin(yaw),z-20*Math.cos(yaw),true,s.rideHeight)-street.height,-4,4);
          const settle=view.fresh?1:1-Math.exp(-5*Math.min(dt,.05));view.fresh=false;
          view.rise+=(behind-view.rise)*settle;view.ahead+=(front-view.ahead)*settle;
          camera.position.y+=view.rise*(chasing?.86:.5);
        }
        camera.position.y = Math.max(
          camera.position.y,
          groundHeight(map, camera.position.x, camera.position.z, true, s.rideHeight) + 0.62,
        );
        const tunnel=tunnelAt(map,s.x,s.z);
        if(tunnel&&camera.position.z>=tunnel.start&&camera.position.z<=tunnel.end){
          const section=tunnelSection(tunnel,camera.position.z);
          camera.position.x=T.MathUtils.clamp(camera.position.x,section.x-section.width+.9,section.x+section.width-.9);
          const lateral=(camera.position.x-section.x)/section.width;
          camera.position.y=Math.min(camera.position.y,section.y+3.5+(tunnelCeiling-3.5)*Math.sqrt(1-lateral*lateral)-.65);
        }
        // Looking just ahead of the car's nose moves the car off centre in bends.
        // It tracks the road the car is about to take: further ahead with speed, and into the bend.
        const lead=(c.mode==="drone"?3+3*pace:chasing?follow.lead:0)*free;
        swing.look=T.MathUtils.damp(swing.look,(chasing||c.mode==="drone")?preview*free:0,6.5,step);
        const towards=theta-look.current.x+turnTo(yaw-(theta-look.current.x))*.48+swing.look;
        a.v.set(g.position.x-lead*Math.sin(towards),mount.y+spec.height*.06,g.position.z-lead*Math.cos(towards));
        if(chasing){
          const reach=Math.hypot(a.v.x-camera.position.x,a.v.z-camera.position.z);
          const dip=follow.dip,slope=(view.ahead-view.rise)/(20+radius);
          a.v.y=camera.position.y-reach*(dip-slope*.8)-look.current.y*2;
        }
        camera.lookAt(a.v);
        if(chasing){
          // It leans into the bend like a camera on a flying crane: more with the pull of the
          // corner, never past the angle set in the menu, and in one soft movement either way.
          const most=T.MathUtils.degToRad(c.chaseTilt??0),pull=swing.turning*s.speed/3.6,aim=s.crashed?0:most*Math.tanh(pull/6.5)*free;
          for(let k=0;k<4;k++){const q=step/4;swing.bankRate+=((aim-swing.bank)*2.6*2.6-swing.bankRate*2*2.6)*q;swing.bank+=swing.bankRate*q}
          camera.rotateZ(swing.bank);
        }
      }
      const view=lens.current,now=performance.now()/1000;
      // The driver's eyes lead into a corner and the head leans against it.
      view.turn=T.MathUtils.damp(view.turn,preview*.72,7,Math.min(dt,.05));
      if(seated && !s.crashed){
        const assist=(1-zoom)*T.MathUtils.smoothstep(s.speed,5,42)*
          Math.max(0,1-2*Math.abs(look.current.x));
        camera.rotateY(view.turn*assist*(c.mode==="fpv"?.82:c.mode==="hood"?.42:c.mode==="wheel"?0:.6));
        camera.rotateX(T.MathUtils.clamp(force.surge*.00085,-.012,.01)*assist);
      }
      const surface=roadSurface(map,s.x,s.z,s.rideHeight);
      view.rough=T.MathUtils.damp(view.rough,surface==="grass"?1:0,9,Math.min(dt,.05));
      view.shake*=Math.exp(-Math.min(dt,.05)*4.6);
      c.phoneWheel?.buzz(view.shake*.9+view.rough*Math.min(1,s.speed/60)*.22);
      rumble(performance.now(),view.shake*.9+view.rough*Math.min(1,s.speed/60)*.35,Math.max(0,s.tireSlip-.12)*.7+s.wheelspin*.03);
      // Only a crash shakes the picture. At speed the shot stays as steady as a camera car.
      const kick=seated||c.mode==="drone"?0:Math.min(.025,view.shake*.018);
      if(kick>.0004){
        const wave=(a:number,b:number)=>Math.sin(now*a)+.6*Math.sin(now*b+1.7);
        camera.position.x+=wave(12,19)*kick*.6;camera.position.y+=wave(15,23)*kick;
        camera.rotateZ(wave(11,17)*kick*.22);camera.rotateX(wave(14,21)*kick*.16);
      }
    }
    hud.current?.style.setProperty("--nitro-fill",String(Math.round(s.nitro*100)));
    hud.current?.toggleAttribute("data-nitro",s.nitroActive);
    if (camera instanceof T.PerspectiveCamera) {
      const far=air.view;
      const near = c.mode==="hood" ? .06 : c.mode==="wheel" ? .09 : outside(c.mode) ? .32 : .035;
      if(camera.far!==far || camera.near!==near){
        camera.far=far; camera.near=near; camera.updateProjectionMatrix();
      }
      const baseFov = (c.mode === "cockpit"
          ? (car !== "amg" ? 64 : 66) -
            Math.min(39, Math.max(9, camera.aspect * 24)) * focus.current
          : outside(c.mode)
            ? (c.mode === "hood" ? 66 : c.mode === "wheel" ? 64 : c.mode === "chase" || c.mode === "far" ? followShot(0,0,1.4,c.mode==="far").fov+(c.mobileView?5:1) : (c.mobileView?50:47))
            : 65) -(c.mobileView&&!outside(c.mode)?((c.mobileZoom??1.12)-1)*22:0);
      // Perspective projection scales with the cotangent of half the FOV.
      // Magnify the close-up exterior views without changing the car's dimensions.
      const targetFov = !c.mobileView && (c.mode==="front"||c.mode==="side"||c.mode==="orbit")
        ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(baseFov / 2)) / 1.4))
        : baseFov;
      // The lens opens with speed: most from behind, a little from the seat.
      const widen=c.mode==="chase"?14:c.mode==="far"?11:c.mode==="hood"||c.mode==="fpv"?9:c.mode==="drone"?5:outside(c.mode)?3:5;
      const flow=T.MathUtils.smoothstep(s.speed,14,235)**1.15;
      const boost=s.nitroActive && !s.crashed ? 3.4 : 0;
      const fov = T.MathUtils.damp(
        camera.fov,
        targetFov+(widen*flow+boost)*(1-focus.current),
        4,
        Math.min(dt, 0.05),
      );
      if (c.mode !== "cinema" && Math.abs(fov - camera.fov) > 0.001) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    if(c.youtube && g)projectVideo(camera,g,car==="amg",c.mode==="cockpit"||c.mode==="wide");
    const tunnelMix=tunnelBlend(map,s.x,s.z);
    c.sheltered=Math.max(tunnelMix,map==="kaido"&&roofAt(s.x,s.z,s.rideHeight)?.6:0);
    const sunLevel=air.sunLevel,ambientLevel=air.ambient;
    if(ambient.current)ambient.current.intensity=T.MathUtils.damp(ambient.current.intensity,ambientLevel*(1-(map==="kaido"?.42:.78)*tunnelMix)+lightning.value*2.6,lightning.value>.02?40:5,dt);
    if(tunnelLight.current){
      tunnelLight.current.position.set(s.x,groundHeight(map,s.x,s.z)+6,s.z-3);
      tunnelLight.current.intensity=T.MathUtils.damp(tunnelLight.current.intensity,38*tunnelMix,5,dt);
    }
    if (sun.current) {
      sun.current.intensity=T.MathUtils.damp(sun.current.intensity,sunLevel*(1-.94*tunnelMix)+lightning.value*3.2,lightning.value>.02?40:5,dt);
      const [dx,dy,dz]=skyDirection(time);
      const shade=cast.current,span=openAir(map)?160:130;
      const shadows=c.quality!=="low";
      if(sun.current.castShadow!==shadows)sun.current.castShadow=shadows;
      // Twice as fine for anyone who wants the whole picture.
      const fineness=c.quality==="high"&&c.priority==="picture"?3072:2048,plan=sun.current.shadow;
      if(plan.mapSize.x!==fineness){plan.mapSize.set(fineness,fineness);plan.radius=fineness/2048*3;plan.map?.dispose();plan.map=null;shade.dirty=true}
      // Scenery is static: redraw its shadow map only after the car has moved on. In the open
      // world the trees ask for it whenever new ones join, which is a little sooner than this.
      if(shade.dirty||Math.hypot(s.x-shade.x,s.z-shade.z)>(map==="kaido"?11+s.speed*.12:7+s.speed*.075)||shade.sun.x!==dx||shade.sun.y!==dy){
        shade.dirty=false;shade.x=s.x;shade.z=s.z;shade.sun.set(dx,dy,dz);
        const light=sun.current,toward=scratch.current.v.set(dx,dy,dz).normalize(),texel=span/light.shadow.mapSize.x;
        shade.right.set(0,1,0).cross(toward).normalize();shade.up.crossVectors(toward,shade.right);
        shade.at.set(s.x-Math.sin(s.yaw)*span*.2,groundHeight(map,s.x,s.z,true,s.rideHeight),s.z-Math.cos(s.yaw)*span*.2);
        // Whole-texel steps keep shadow edges from crawling while driving.
        for(const axis of [shade.right,shade.up]){const along=shade.at.dot(axis);shade.at.addScaledVector(axis,Math.round(along/texel)*texel-along)}
        light.target.position.copy(shade.at);light.position.copy(shade.at).addScaledVector(toward,430);
        light.target.updateMatrixWorld();
        const box=light.shadow.camera;
        if(box.right!==span/2){box.left=box.bottom=-span/2;box.right=box.top=span/2;box.near=1;box.far=860;box.updateProjectionMatrix()}
        // Moving cars use their own contact shadow, so keep them out of the static map.
        rig.current?.traverse(o=>{o.castShadow=false});
        gl.shadowMap.needsUpdate=shadows;
      }
    }
    engineAudio({on:c.engine&&!s.crashed,speed:s.speed/3.6,gas:waiting?0:gas,car:c.car,gear:s.gear,inside:!outside(c.mode),rpm:s.rpm,tunnel:Math.max(tunnelMix,(c.sheltered??0)*.8),nitro:s.nitroActive,
      slip:s.speed>6?s.tireSlip:0,rough:lens.current.rough,wet:s.wetness,damage:s.scratches[2]});
    hud.current?.style.setProperty("--turn",(s.rpm*.24/dialSpan(c.car)).toFixed(1));
    hud.current?.toggleAttribute("data-redline",s.rpm>redline[c.car]-150);
    timer.current += dt;
    if (timer.current >= 0.1) {
      timer.current = 0;
      const rail=railwayState(map,s.railwayTime),wait=rail?.closed&&Math.abs(s.z-rail.z)<70?rail.wait:0;
      if(c.railwayWait!==wait){c.railwayWait=wait;c.onRailway?.(wait);if(wait>0)railwayBell()}
      const station=(c.map==="dunes"&&desertStationNearby(s.x,s.z)||c.map==="kaido"&&!!fuelStationNear(s.x,s.z))?((c.map==="dunes"?desertStationPump(s.x,s.z):fuelPumpAt(s.x,s.z))?(s.speed<=4&&!s.crashed&&!s.closedCourse?"ready":"stop"):"near"):"";
      if(c.stationState!==station){c.stationState=station;c.onStation?.(station)}
      // In front of the house: a garage door to open, or one of the cars to get into.
      const offer=map==="kaido"&&!s.crashed&&!s.closedCourse?homeOffer(s.x,s.z,s.speed,homeDoors.want,homeGarage.get()):undefined,said=offer?offer.id+offer.title+offer.text:"";
      if(c.homeState!==said){c.homeState=said;c.onHome?.(offer)}
      const currentSpeed = String(Math.round(s.speed));
      hud.current?.setAttribute("aria-valuenow", currentSpeed);
      if (hudSpeed.current) hudSpeed.current.textContent = currentSpeed;
      hud.current?.style.setProperty("--pad",'"'+"0".repeat(Math.max(0,3-currentSpeed.length))+'"');
      hud.current?.toggleAttribute("data-slip",s.tireSlip>.3);
      if (hudState.current) {
        hudState.current.textContent = !c.engine ? "P" : s.gear < 0 ? "R" : String(s.gear);
        hud.current?.setAttribute("data-box", c.manual ? "Manual" : "Auto");
        hud.current?.toggleAttribute("data-brake",k.has("Space"));
      }
    }
  }, -1); // Advance the rig before the road, wheels and reflections.
  return (
    <>
      <DrivingSky night={time==="night"} sunset={time === "evening"} overcast={weather !== "clear"} dusty={map==="dunes"&&weather==="sandstorm"}/>
      <fog
        attach="fog"
        args={[
          air.fog,
          air.near,
          air.far,
        ]}
      />
      <hemisphereLight ref={ambient}
        args={[
          air.sky,
          air.ground,
          air.ambient,
        ]}
      />
      <directionalLight
        ref={sun}
        position={[34, 31, -77]}
        intensity={air.sunLevel}
        color={air.sun}
        shadow-mapSize={[2048,2048]}
        shadow-bias={-.0005}
        shadow-normalBias={.045}
        shadow-radius={3}
      />
      {map!=="kaido"&&<pointLight ref={tunnelLight} intensity={0} distance={23} decay={2} color="#ffebc5"/>}
      <DrivingEnvironment map={map} time={time} weather={weather}/>
      <RaceWorld controls={controls}/>
      <WorldGateways map={map}/>
      <Tunnels map={map}/>
      <RoadDetails key={map} map={map} sim={sim} controls={controls}/>
      {(map==="dunes"||map==="snow")&&<RailwayCrossing key={map+" railway"} map={map} sim={sim}/>}
      {map==="alpine"||map==="dunes"||map==="snow"?<>
        <Alpine key={map} sim={sim} controls={controls} onScenery={onScenery}/>
        <Traffic map={map} sim={sim} night={trafficLamps(time,weather)} controls={controls}/>
      </>:map==="kaido"?<>
        <OpenWorld sim={sim} controls={controls} onScenery={onScenery}/>
        <Suspense fallback={null}><Wilds sim={sim} controls={controls} onScenery={onScenery}/></Suspense>
        <HomeCars sim={sim} controls={controls}/>
        <Roadside sim={sim} controls={controls} shake={onKnock}/>
        <Traffic map={map} sim={sim} night={trafficLamps(time,weather)} controls={controls}/>
      </>:map==="valley"?<>
        <Valley sim={sim} controls={controls} onScenery={onScenery}/>
        <Traffic map={map} sim={sim} night={trafficLamps(time,weather)} controls={controls}/>
      </>:<>
      <City map={map} night={time !== "day"} sim={sim} controls={controls} onScenery={onScenery} />
      <CityLife key={map} sim={sim} map={map} night={time !== "day"} lamps={trafficLamps(time,weather)} />
      </>}
      <Rainfall controls={controls} sim={sim} />
      <Storm controls={controls} sim={sim} />
      {map==="dunes"&&<Sandstorm controls={controls} sim={sim}/> }
      <FrameBudget controls={controls} />
      <TireEffects sim={sim} controls={controls} />
      <AirFlow sim={sim} controls={controls} />
      <group ref={rig} name="Rig">
        <FrontWindshield car={car} controls={controls}/>
        <Indicators controls={controls} />
        <CrashFX sim={sim} controls={controls} />
        <ExhaustFlames sim={sim} controls={controls} />
        <HeadCones key={car+"-cones"} car={car} controls={controls} sim={sim}/>

        {car !== "porsche" && <PlayerVehicle key={car} id={car} controls={controls} sim={sim}/>}
        {car==="porsche" && loadPorscheExterior && <Exterior controls={controls} sim={sim}/>}
        {car!=="amg" && loadCabin && <group ref={cabin} name="Cabin">{hasOwnCabin(car)?<OwnCabin key={car} id={car} controls={controls} sim={sim}/>:<Porsche key={car} controls={controls} sim={sim}/>}</group>}
        <object3D ref={beamTarget} position={[0, -0.1 - 22.9 * beamDip, -25]} />
        <spotLight
          ref={beam}
          name="Headlamp"
          position={[0, -0.1, -2.1]}
          angle={1.2}
          penumbra={1}
          distance={170}
          decay={1}
          intensity={0}
          color="#fff0d9"
        />
      </group>
    </>
  );
}

export const DriveScene = memo(DriveSceneImpl);
