import {storedHelp,storeHelp} from "./SteerHelp";
import {LoadingScreen,Travelling} from "./LoadingScreen";
import {applyDraft,choose,emptyDraft,type Draft} from "./Draft";
import {filmExposure,filmGrade} from "./FilmGrade";
import {DriveButtons,steeringPreference,gyroInput,tiltTurn} from "./Steering";
import {partReady,preparedMap,shadersWarming,viewPrepared} from "./ShaderWarmup";
import {prepareStartupAssets,startupSnapshot,markSceneReady} from "./AssetProgress";
import {FullscreenButton} from "./FullscreenButton";
import {touchControls,DrivingIcon} from "./DrivingIcons";
import {renderDpr,screenDpr} from "./GraphicsResolution";
import {Credits} from "./Credits";
import {openPlaces} from "./OpenWorldMap";
import {fastTravel} from "./Navigation";
import { Friends } from "./Friends";
import { Race, type Position } from "./Race";
import { RacePanel } from "./RaceWorld";
import { ApplePanel } from "./ApplePanel";
import { cabinMusic } from "./CabinMusic";
import { MiniMap } from "./MiniMap";
import {openAir} from "./Atmosphere";
import {DriveHud,RegionBanner} from "./DriveHud";
import {caliperColors,originalWheels,rimColors,rimSizes,rims,storedGarage,storeGarage,tyreNotes,tyres,type RimId,type RimSize,type TyreId,type WheelSet} from "./WheelSets";
import {Group,Segment,Slider,Toggle,keyHelp,menuTabs,paints,type MenuTab} from "./MenuControls";
import {mapTitle} from "./Navigation";
import type {RoadMap} from "./physics";
import { Navigation, tollywoodLookout, nextGatewayDestination } from "./Navigation";
import { vehicleCameras,cameraNames, outside, type View } from "./Vehicles";
let audio: AudioContext | undefined;
function horn(level:number) {
  if(level<=0)return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const t = audio.currentTime;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(.001,.09*level), t + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    gain.connect(audio.destination);
    for (const hz of [400, 500]) {
      const o = audio.createOscillator();
      o.type = "triangle";
      o.frequency.value = hz;
      o.connect(gain);
      o.start(t);
      o.stop(t + 0.5);
    }
  } catch {}
}
import { unlockAudio, ignition, applySoundSettings } from "./audio";
import {channelVolume,restoreSound,saveSound,type SoundSettings} from "./SoundSettings";
import { useEffect, useRef, useState, useCallback } from "react";
import { Canvas } from "@react-three/fiber";
import { cabinPath, cockpit, modelReady, prepareCabin, prepareExterior } from "./PorscheFiles";
import { useCabinPreload } from "./CabinPreload";
import * as T from "three";
import { DriveScene, type Controls } from "./DriveScene";
import {PhoneWheel} from "./PhoneWheel";
import {PhoneWheelPanel} from "./PhoneWheelPanel";
import { neonColors, weatherOptions, restore, save, storedChaseSize, storeChaseSize, storedTwoK,storedPriority,storePriority,priorityFor,saveForGood, storeTwoK, type Settings ,storedGearbox,storeGearbox,storedBlur,storeBlur,storedTilt,storeTilt,storedShine,storeShine,storedLook,storeLook} from "./settings";
import { ApplePlayer, libraryUrl } from "./apple";
function ResolutionStatus({controls}:{controls:{current:Controls}}){
  const [resolution,setResolution]=useState(controls.current.renderResolution);
  useEffect(()=>{
    const timer=setInterval(()=>setResolution(controls.current.renderResolution),500);
    return ()=>clearInterval(timer);
  },[controls]);
  return <output className="graphics-resolution" aria-label="Render resolution">
    {resolution?"World drawn at "+resolution.width+" × "+resolution.height+", sharpened to "+Math.round(innerWidth*devicePixelRatio)+" × "+Math.round(innerHeight*devicePixelRatio)+". "+(controls.current.quality==="low"?"Low detail":(controls.current.strain??0)>0||controls.current.tight?"Some effects reduced to stay smooth":"All effects on")+(controls.current.renderFps?", "+Math.round(controls.current.renderFps)+" pictures a second.":"."):"Measuring screen resolution…"}
  </output>;
}
/** Its own component, so that new scenery on the way does not redraw the whole page. */
function Preparing({controls}:{controls:{current:Controls}}){
  const [busy,setBusy]=useState(false);
  useEffect(()=>{const timer=setInterval(()=>setBusy(shadersWarming()||preparedMap()!==controls.current.map),150);return ()=>clearInterval(timer)},[controls]);
  return busy?<div className="camera-status" role="status">Preparing scenery…</div>:null;
}
const carNames:Record<Controls["car"],string>={porsche:"Porsche 911",huracan:"Lamborghini Huracán","huracan-lp":"Huracán LP","audi-r8":"Audi R8",amg:"Mercedes-AMG C 63","bmw-m2":"BMW M2","mercedes-e":"Mercedes E-Class",raptor:"Ford Raptor",defender:"Land Rover Defender","bmw-x5m":"BMW X5 M","bmw-e30":"BMW E30",mustang:"Ford Mustang","bmw-m4":"BMW M4","evo-ix":"Lancer Evolution IX",challenger:"Dodge Challenger"};
const isWet=(weather:string)=>weather==="rain"||weather==="rain-4k";
export function App() {
  const [sound,setSound]=useState(restoreSound);
  const soundRef=useRef(sound);
  const soundtrack=useRef<HTMLAudioElement>(null);
  const activated=useRef(false);
  const [station,setStation]=useState("");
  const [railwayWait,setRailwayWait]=useState(0);
  const [fuelMessage,setFuelMessage]=useState("");
  const fuelTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const [crashed, setCrashed] = useState(false);
  const [showApple,setShowApple]=useState(false);
  const [appleMounted,setAppleMounted]=useState(false);
  function displayApple(open:boolean){
    controls.current.media=open;
    if(open){
      music.current?.pause();
      soundtrack.current?.pause();
      setMenu(false);
      setAppleMounted(true);
    }
    setShowApple(open);
  }
  const [apple] = useState(() => new ApplePlayer());
  useEffect(() => apple.listenForTab(), [apple]);
  const request = useRef(0);
  const [cameraStatus, setCameraStatus] = useState("");

  const [initial] = useState(() =>{
    const settings={
      ...restore(matchMedia("(pointer:coarse)").matches),
    };
    prepareStartupAssets(settings.car,settings.map);
    return settings;
  });
  const [progress,setProgress]=useState(startupSnapshot);
  const [initialDpr]=useState(()=>renderDpr(initial.quality,innerWidth,innerHeight,devicePixelRatio,8192,initial.weather==="rain-4k",storedTwoK()));
  const [twoK,setTwoK]=useState(storedTwoK),[chaseSize,setChaseSize]=useState(storedChaseSize),[blur,setBlur]=useState(storedBlur),[tilt,setTilt]=useState(storedTilt),[shine,setShine]=useState(storedShine),[look,setLook]=useState(storedLook);
  const [seat, setSeat] = useState(() => {
    try {
      const cm = Number(localStorage.getItem("apex.seat.cm"));
      if (Number.isInteger(cm) && Math.abs(cm) <= 12) return cm;
    } catch { /* Private browsing */ }
    return 0;
  });
  function adjustSeat(cm: number) {
    controls.current.seat = cm;
    setSeat(cm);
    try { localStorage.setItem("apex.seat.cm", String(cm)); } catch { /* Session only */ }
  }
  const [temp, setTemp] = useState(initial.temp);
  const [friends]=useState(()=>new Friends()),[phoneWheel]=useState(()=>new PhoneWheel());
  useEffect(()=>()=>phoneWheel.close(),[phoneWheel]);
  const [sceneLocked,setSceneLocked]=useState(false);
  const [steering,setSteering]=useState(steeringPreference);
  const [gyro,setGyro]=useState(false),[gyroStatus,setGyroStatus]=useState("");
  const [invertGyro,setInvertGyro]=useState(()=>{try{return localStorage.getItem("apex.gyro.invert")==="true"}catch{return false}});
  const [mobileZoom,setMobileZoom]=useState(()=>{try{const v=Number(localStorage.getItem("apex.mobile.zoom"));if(v>=90&&v<=140)return v}catch{}return 112});
  const gyroState=useRef<{neutral?:number;last?:number;angle?:number}>({});
  const controls = useRef<Controls>({
      ...initial,
      friends,
      phoneWheel,
      paint:{amg:"#080a10",porsche:"#c9a400","bmw-e30":"#080a10","bmw-x5m":"#134da4",defender:"#e8e9e5",huracan:"#e8590c","audi-r8":"#6b7075","bmw-m2":"#080a10","mercedes-e":"#b4bec9","huracan-lp":"#e0b400","bmw-m4":"#0d3b33","evo-ix":"#e8e9e5",raptor:"#1c4f8f",challenger:"#5b0a10",mustang:"#f2b705",...storedGarage().paint},
      wheels:storedGarage().wheels,
      seat,
      twoK,
      chaseSize:chaseSize/100,
      motionBlur:blur,
      chaseTilt:tilt,
      roadShine:shine/100,
      look,
      apple,
      music: false,
      mode: initial.car === "porsche" && !openAir(initial.map) ? "cockpit" : "chase",
      keys: new DriveButtons(),
      steeringSensitivity:steering/100,
      mobileZoom:mobileZoom/100,
      mobileView:matchMedia("(pointer:coarse),(max-width:700px)").matches,
      reset: 0,
      left: false,
      right: false,
      wipers: isWet(initial.weather),
      priority: priorityFor(initial.quality,storedPriority()),
      steerHelp: storedHelp(),
      lights: initial.time==="night",
      interior: false,
      dashNeon: true,
      doorNeon: false,
      engine: false,
    }),
    hud = useRef<HTMLDivElement>(null),
    hudSpeed = useRef<HTMLElement>(null),
    hudState = useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const media=matchMedia("(pointer:coarse),(max-width:700px)");
    const update=()=>{controls.current.mobileView=media.matches};
    media.addEventListener("change",update);return ()=>media.removeEventListener("change",update);
  },[]);
  useEffect(()=>{
    controls.current.steeringSensitivity=steering/100;
    try{localStorage.setItem("apex.steering",String(steering))}catch{}
  },[steering]);
  useEffect(()=>{
    controls.current.gyroEnabled=gyro;
    controls.current.gyroTurn=controls.current.gyroTarget=0;
    if(!gyro)return;
    const handle=(e:DeviceOrientationEvent)=>{
      if(e.beta===null||e.gamma===null)return;
      const angle=screen.orientation?.angle??(window as Window&{orientation?:number}).orientation??0;
      const value=gyroInput(e.beta,e.gamma,angle),state=gyroState.current;
      if(state.neutral===undefined||state.angle!==angle){state.neutral=value;state.angle=angle;setGyroStatus("Tilt to steer · calibrated")}
      state.last=value;
      const target=tiltTurn(value,state.neutral)*(invertGyro?-1:1);
      controls.current.gyroTarget=target;
    };
    window.addEventListener("deviceorientation",handle);
    return ()=>{window.removeEventListener("deviceorientation",handle);controls.current.gyroTurn=controls.current.gyroTarget=0};
  },[gyro,invertGyro]);
  useEffect(()=>{controls.current.mobileZoom=mobileZoom/100;try{localStorage.setItem("apex.mobile.zoom",String(mobileZoom))}catch{}},[mobileZoom]);
  useEffect(()=>{try{localStorage.setItem("apex.gyro.invert",String(invertGyro))}catch{}},[invertGyro]);
  async function toggleGyro(){
    if(gyro){setGyro(false);setGyroStatus("");return}
    try{
      if(typeof DeviceOrientationEvent==="undefined")throw new Error();
      const orientation=DeviceOrientationEvent as typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<string>};
      if(orientation.requestPermission&&await orientation.requestPermission()!=="granted")throw new Error();
      gyroState.current={};setGyro(true);setGyroStatus("Hold your phone level to calibrate");
    }catch{setGyroStatus("Motion sensor unavailable or permission denied")}
  }
  const [car, setCar] = useState<Controls["car"]>(initial.car);
  const [mode, setMode] = useState<View>(controls.current.mode),
    [quality, setQuality] = useState(initial.quality);
  const [porscheExteriorReady, setPorscheExteriorReady] = useState(openAir(initial.map) && initial.car==="porsche");
  const exteriorLoaded = useRef(porscheExteriorReady);
  // The cockpit that is in the scene, seen or not. Each car has its own.
  const [cabin,setCabin]=useState<string|null>(!openAir(initial.map) && initial.car==="porsche"?cockpit:null);
  const cabinMounted=useRef(cabin);
  const mountCabin=useCallback((path:string)=>{cabinMounted.current=path;setCabin(path)},[]);
  const [map, setMap] = useState<Controls["map"]>(initial.map),
    [time, setTime] = useState<Controls["time"]>(initial.time),
    [running, setRunning] = useState(false),
    [ready, setReady] = useState(false),
    [arrived, setArrived] = useState(map),
    [menu, setMenu] = useState(false),
    [draft, setDraft] = useState<Draft>(emptyDraft),
    [saved, setSaved] = useState(false),
    [priority, setPriority] = useState(storedPriority),
    [steerHelp, setSteerHelp] = useState(storedHelp),
    [tab, setTab] = useState<MenuTab>("map"),
    [paint, setPaint] = useState(controls.current.paint[initial.car]),
    [wheels, setWheels] = useState<WheelSet>(controls.current.wheels?.[initial.car]??originalWheels),
    [lights, setLights] = useState(initial.time==="night"),
    [cabinLight, setCabinLight] = useState(false),
    [mediaError, setMediaError] = useState(""),
    [dashNeon, setDashNeon] = useState(true),
    [doorNeon, setDoorNeon] = useState(false),
    [neonColor, setNeonColor] = useState(initial.neonColor),
    [weather, setWeather] = useState(initial.weather),
    [wipers, setWipers] = useState(isWet(initial.weather));
  useEffect(()=>{
    if(ready)return;
    const timer=window.setInterval(()=>{
      const current=startupSnapshot();
      setProgress(current);
      if(current.complete){setReady(true);clearInterval(timer)}
    },80);
    return ()=>clearInterval(timer);
  },[ready]);
  // A region switch loads new scenery. Cover it instead of showing a frozen road.
  useEffect(()=>{
    if(!ready)return;
    let quiet=0;
    const timer=setInterval(()=>{
      const busy=shadersWarming()||preparedMap()!==controls.current.map;quiet=busy?0:quiet+1;
      if(quiet>=4)setArrived(controls.current.map);
    },120);
    return ()=>clearInterval(timer);
  },[ready,map]);
  useEffect(() => {
    save({ quality, car, temp, map, time, neonColor, weather });
  }, [quality, car, temp, map, time, neonColor, weather]);
  useEffect(() => { controls.current.priority = priorityFor(quality, priority); }, [quality, priority]);
  const keep = useRef({ quality, car, temp, map, time, neonColor, weather });
  keep.current = { quality, car, temp, map, time, neonColor, weather };
  /** Shows a waiting choice, or else what is in use, and lets Save put it into effect. */
  const pending = <V,>(key: string, now: V) => (draft.has(key) ? draft.get(key)!.value : now) as V;
  const hold = <V,>(key: string, now: V, apply: (v: V) => void) => ({
    value: pending(key, now),
    onChange: (v: V) => { setSaved(false); setDraft(d => choose(d, key, now, v, () => apply(v))); },
  });
  function saveAll() {
    applyDraft(draft); setDraft(emptyDraft); setSaved(true);
  }
  // Written once the applied choices have arrived, so that the next visit starts with them.
  useEffect(() => { if (saved) saveForGood(keep.current); }, [saved, quality, car, temp, map, time, neonColor, weather]);
  // Leaving the menu saves as well, so a choice is never lost.
  useEffect(() => { if (menu) return; if (draft.size) saveAll(); else setSaved(false); }, [menu]);
  const [bass,setBass]=useState(()=>{
    try {
      const saved=localStorage.getItem("apex.bass");
      if(saved!==null && Number(saved)>=0 && Number(saved)<=10)return Number(saved);
    } catch {}
    return 6;
  });
  const fx=useRef<ReturnType<typeof cabinMusic>|null>(null);
  const inside=mode==="cockpit" || mode==="wide";
  useEffect(()=>{fx.current?.set(inside,bass)},[inside,bass]);
  function enableMusic(player: HTMLAudioElement) {
    try {
      fx.current??=cabinMusic(player);
      fx.current.set(inside,bass);
      void fx.current.resume().catch(()=>setMediaError("Tap play to enable audio."));
    } catch { /* Keep native playback if Web Audio is unavailable. */ }
  }
  const music = useRef<HTMLAudioElement>(null),
    fileUrl = useRef("");
  function syncBackground(){
    const bg=soundtrack.current,settings=soundRef.current,c=controls.current;
    if(!bg)return;
    bg.volume=channelVolume(settings,"music");
    const allowed=activated.current&&settings.background&&bg.volume>0&&!c.media&&!c.music&&!c.youtube&&!apple.playing&&apple.tabTrack?.state!=="playing";
    if(!allowed){if(!bg.paused)bg.pause();return}
    if(bg.paused)void bg.play().catch(()=>{});
  }
  useEffect(()=>{
    soundRef.current=sound;
    saveSound(sound);applySoundSettings(sound);
    if(music.current)music.current.volume=channelVolume(sound,"music");
    syncBackground();
  },[sound]);
  useEffect(()=>{
    const activate=()=>{activated.current=true;syncBackground()};
    window.addEventListener("pointerdown",activate);
    window.addEventListener("keydown",activate);
    const timer=window.setInterval(syncBackground,800);
    return ()=>{
      clearInterval(timer);
      window.removeEventListener("pointerdown",activate);
      window.removeEventListener("keydown",activate);
      soundtrack.current?.pause();
    };
  },[]);
  function changeSound<K extends keyof SoundSettings>(key:K,value:SoundSettings[K]){
    setSound(previous=>({...previous,[key]:value}));
  }
  useEffect(
    () => () => {
      fx.current?.dispose();
      if (fileUrl.current) URL.revokeObjectURL(fileUrl.current);
    },
    [],
  );
  useEffect(() => {
    const c = controls.current;
    c.openApple = () => displayApple(true);
    c.openAudio = () => {
      displayApple(false);
      setTab("sound");
      setMenu(true);
    };
    c.onStation=setStation;
    c.onRailway=setRailwayWait;
    c.onFuelMessage=message=>{setFuelMessage(message);clearTimeout(fuelTimer.current);fuelTimer.current=setTimeout(()=>setFuelMessage(""),4000)};
    c.onEmpty=()=>{c.engine=false;setRunning(false);setCameraStatus("Empty tank · Refuel in settings")};
    c.onCrash = state => {
      setCrashed(state);
      if (state) {
        c.engine = false;
        setRunning(false);
        c.keys.clear();
        if(!outside(c.mode))cameraView("chase");
      } else {
        ++request.current;
        setCameraStatus("");
      }
    };
    c.appleAction = (action) => void apple.action(action, music.current);
    c.travel = (v,through=false,authoritative=false) => {
      if(c.friends?.sceneLocked&&!authoritative)return;
      if(c.race?.placed&&!c.race.result&&v!=="dunes"){
        c.friends?.cancel();c.race.result="cancelled";
      }
      if(!through){c.crossing=undefined;c.worldTarget=undefined;c.destination=undefined}
      else if(c.worldTarget===v){c.worldTarget=undefined;c.destination=undefined}
      else c.destination=c.worldTarget?nextGatewayDestination(v,c.worldTarget):undefined;
      if(v!=="dunes"&&c.weather==="sandstorm"){c.weather="clear";setWeather("clear")}
      c.map = v;
      c.reset++;
      setMap(v);
    };
    c.setTemp = (v) => {
      c.temp = v;
      setTemp(v);
    };
    c.toggleMusic = () => {
      const player = music.current;
      if (!player?.src) {
        c.openAudio?.();
        return;
      }
      if (player.paused)
        void player.play().catch(() => setMediaError("Playback unavailable."));
      else player.pause();
    };
  }, []);
  const accessory = (key: string) => {
    unlockAudio();
    const c = controls.current;
    if (key === "KeyB" && !c.crashed) {
      c.engine = !c.engine;
      setRunning(c.engine);
      ignition(c.engine);
      c.startUntil = c.engine ? performance.now() + 720 : 0;
      if (c.engine) {
        c.door = false;
        displayApple(false);
      }
    }
    if (key === "KeyQ") {
      c.signalStarted = performance.now();
      c.left = !c.left;
      c.right = false;
    }
    if (key === "KeyE") {
      c.signalStarted = performance.now();
      c.right = !c.right;
      c.left = false;
    }
    if (key === "KeyT") setGearbox(!c.manual);
    if (key === "Period" || key === "Comma") { if (!c.manual) setGearbox(true); c.shift = key === "Period" ? 1 : -1; }
    if (key === "KeyK") c.stationRefuel=true;
    if (key === "KeyL") setLights((c.lights = !c.lights));
    if (key === "KeyJ") {
      c.wipers = !c.wipers;
      setWipers(c.wipers);
    }
    if (key === "KeyO" && c.car === "porsche" && !c.engine) c.door = !c.door;
    if (key === "KeyM") {
      displayApple(!c.media);
    }
    if (key === "KeyI") setCabinLight((c.interior = !c.interior));
    if (key === "KeyX") setDashNeon((c.dashNeon = !c.dashNeon));
    if (key === "KeyU") setDoorNeon((c.doorNeon = !c.doorNeon));
    if (key === "KeyH") horn(channelVolume(soundRef.current,"effects"));
  };
  const [manual,setManual]=useState(storedGearbox);controls.current.manual=manual;
  const setGearbox=(on:boolean)=>{controls.current.manual=on;setManual(on);storeGearbox(on)};
  useEffect(()=>{phoneWheel.onShift=way=>{if(!controls.current.manual)setGearbox(true);controls.current.shift=way};return ()=>{phoneWheel.onShift=undefined}},[phoneWheel]);
  const chosenPaint=useRef(storedGarage().paint);
  const fitWheels=(change:Partial<WheelSet>)=>{
    const c=controls.current,next={...originalWheels,...c.wheels?.[c.car],...change};
    // A new size, tyre or colour needs a wheel of ours to carry it.
    if(change.size&&next.rim==="factory")next.rim="twin";
    c.wheels={...c.wheels,[c.car]:next};setWheels(next);storeGarage({wheels:c.wheels,paint:chosenPaint.current});
  };
  const cameraView = (v: View) => {
    const c = controls.current;
    displayApple(false);
    const token = ++request.current;
    setCameraStatus("");
    const path=cabinPath(c.car);
    if(path && (v==="cockpit"||v==="wide") && cabinMounted.current!==path) {
      setCameraStatus("Loading cockpit…");
      prepareCabin(c.car).then(()=>{
        if(request.current!==token)return;
        mountCabin(path);
        return partReady("Cabin");
      }).then(()=>{
        if(request.current!==token)return;
        setCameraStatus("");
        c.mode=v;
        setMode(v);
      }).catch(()=>{
        if(request.current===token)setCameraStatus("Cockpit unavailable · Press C to retry");
      });
      return;
    }
    // Crossing between cabin and outside needs other shaders the first time.
    if(path && cabinMounted.current===path && outside(v)!==outside(c.mode) && !viewPrepared(!outside(v)) && !(c.car==="porsche"&&!exteriorLoaded.current)) {
      setCameraStatus("Preparing view…");
      void partReady("Cabin").then(()=>{
        if(request.current!==token)return;
        setCameraStatus("");c.mode=v;c.media=c.door=false;setMode(v);
      });
      return;
    }
    if (c.car === "porsche" && outside(v) && !exteriorLoaded.current) {
      setCameraStatus("Loading Porsche exterior…");
      prepareExterior().then(() => {
        if (request.current !== token) return;
        exteriorLoaded.current = true;
        setPorscheExteriorReady(true);
        setCameraStatus("");
        c.mode = v;
        c.media = c.door = false;
        setMode(v);
      }).catch(() => {
        if (request.current === token)
          setCameraStatus("Exterior unavailable · Press C to retry");
      });
      return;
    }
    c.mode = v;
    c.media = false;
    c.door = false;
    setMode(v);
  };
  const wantedView = useRef<View | undefined>(undefined);
  const toggle = () => {
    const c = controls.current;
    const views = vehicleCameras(c.car);
    // Step on from the view still loading, so a second press never repeats it.
    const from = wantedView.current ?? c.mode;
    const next = views[(views.indexOf(from) + 1) % views.length];
    cameraView(next);
    wantedView.current = c.mode === next ? undefined : next;
  };
  useEffect(() => { wantedView.current = undefined; }, [mode]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLAudioElement
      ) {
        if (e.code === "Escape" && e.target.closest(".drive-menu")) setMenu(false);
        return;
      }
      if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          e.code,
        )
      )
        e.preventDefault();
      controls.current.keys.add(e.code);
      if (e.code === "Escape") {
        controls.current.keys.clear();
        setMenu(open => controls.current.media ? false : !open);
        displayApple(false);
        controls.current.center?.();
      }
      if (!e.repeat) accessory(e.code);
      if (!e.repeat && e.code === "KeyC") toggle();
      if (!e.repeat && e.code === "KeyR") {
        const c=controls.current;
        c.friends?.cancel();if(c.race&&!c.race.result)c.race.result="cancelled";
        c.reset++;
      }
    };
    const up = (e: KeyboardEvent) => controls.current.keys.delete(e.code);
    const blur = () => {
      controls.current.keys.clear();
      document
        .querySelectorAll("[data-held]")
        .forEach((el) => el.removeAttribute("data-held"));
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    const hidden=()=>{if(document.hidden)blur()};
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange",hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange",hidden);
    };
  }, []);
  const onReady = useCallback(() => {
    requestAnimationFrame(()=>markSceneReady());
  }, []);
  useCabinPreload(controls,ready,car,cabinMounted,mountCabin);
  function changeTime(v:Controls["time"]){
    if(friends.sceneLocked)return;
    controls.current.time=v;setTime(v);
    // Headlights follow the clock, and L still overrides them.
    setLights(controls.current.lights=v==="night");
  }
  function changeWeather(v:Settings["weather"]){
    if(friends.sceneLocked)return;
    controls.current.weather=v;setWeather(v);
    // A rain sensor starts and stops the wipers, and J still overrides it.
    setWipers(controls.current.wipers=isWet(v));
  }
  function changeCar(next:Controls["car"]){
    const view=controls.current.mode;
    controls.current.car=next;setCar(next);setPaint(controls.current.paint[next]);setWheels(controls.current.wheels?.[next]??originalWheels);
    // Another car has another cockpit. Look on from behind until it is there.
    const path=cabinPath(next);
    if(path&&!outside(view)&&cabinMounted.current!==path){controls.current.mode="chase";setMode("chase")}
    cameraView(vehicleCameras(next).includes(view)?view:"chase");
  }
  function cinematicDrive(rain:boolean){
    if(friends.sceneLocked)return;
    const c=controls.current;
    c.keys.clear();
    changeCar(rain?"bmw-e30":"bmw-m2");changeTime(rain?"night":"day");changeWeather(rain?"rain":"clear");
    c.quality=c.quality==="low"?"medium":c.quality;setQuality(c.quality);
    c.motionBlur="edges";setBlur("edges");storeBlur("edges");
    c.neonColor=rain?"amber":"blue";setNeonColor(c.neonColor);
    if(c.map!=="kaido")c.travel?.("kaido");
    const place=openPlaces.find(p=>p.name===(rain?"Hoshina City":"Shiokaze Coast"));
    if(place)fastTravel(c,place);
    cameraView("cockpit");setMenu(false);
  }
  function startRace(race:Race){
    const c=controls.current;
    c.race=race;
    c.keys.clear();
    c.travel?.("dunes",false,true);
    if(!c.engine){unlockAudio();ignition(true);c.engine=true;setRunning(true)}
    c.startUntil=0;
    cameraView("chase");
    displayApple(false);
  }
  useEffect(()=>{
    friends.onChange=()=>setSceneLocked(friends.sceneLocked);
    friends.onStart=startRace;
    friends.onResult=win=>{if(controls.current.race)controls.current.race.result=win?"win":"loss"};
    friends.onCancel=()=>{if(controls.current.race&&!controls.current.race.result)controls.current.race.result="cancelled"};
    friends.onFollow=(p:Position,relocate=false)=>{
      const c=controls.current;
      if(!friends.sceneLocked)return;
      if(c.race&&!c.race.result&&c.map!==p.map)return;
      if(c.map!==p.map||!c.here||(relocate&&(Math.hypot(c.here.x-p.x,c.here.z-p.z)>120||Math.hypot(c.here.x-p.x,c.here.z-p.z)<4))){
        c.spawn=p;c.travel?.(p.map,false,true);
      }
      if(c.time!==p.time){c.time=p.time;setTime(p.time)}
      if(c.weather!==p.weather){c.weather=p.weather;setWeather(p.weather);setWipers(c.wipers=isWet(p.weather))}
    };
    return ()=>{friends.onChange=undefined;friends.onStart=undefined;friends.onResult=undefined;friends.onCancel=undefined;friends.onFollow=undefined;friends.close()};
  },[friends]);
  return (
    <main className={outside(mode) ? "game exterior" : "game"}>
      <RegionBanner controls={controls}/>
      <RacePanel controls={controls} voiceVolume={channelVolume(sound,"voice")} start={()=>startRace(new Race("ai",true))}/>
      {outside(mode) && <MiniMap controls={controls} />}
      {railwayWait>0&&<div className="railway-hud" role="status"><strong>RAILWAY CROSSING</strong><span>Gate closed · Wait {railwayWait}s</span></div>}
      {(station||fuelMessage)&&<div className="fuel-hud" role="status">
        {station&&<><strong>APEX FUEL · PARK & REST</strong><span>{station==="ready"?"Press K or tap to refuel":station==="stop"?"Stop beside the pump":"Turn into the forecourt and park beside a pump"}</span>{station==="ready"&&<button onClick={()=>controls.current.stationRefuel=true}>Refuel · K</button>}</>}
        {fuelMessage&&<b>{fuelMessage}</b>}
      </div>}
      {crashed && <button className="wreck" onClick={() => controls.current.reset++}>
        Car wrecked · Press R or tap to repair here
      </button>}
      <Canvas
        shadows={{type:T.PCFShadowMap}}
        dpr={screenDpr.value||initialDpr}
        camera={{ near: 0.035, far: 900, fov: 52 }}
        gl={{
          // Edges are smoothed in the off-screen image, so the canvas needs none.
          antialias: false,
          powerPreference: "high-performance",
          toneMapping: filmGrade, toneMappingExposure: filmExposure,
        }}
      >
        <DriveScene
          car={car}
          loadPorscheExterior={porscheExteriorReady}
          loadCabin={cabin!==null && cabin===cabinPath(car) && (cabin===cockpit || modelReady(cabin))}
          controls={controls}
          hud={hud}
          hudSpeed={hudSpeed}
          hudState={hudState}
          map={map}
          time={time}
          weather={weather}
          onReady={onReady}
        />
      </Canvas>
      {appleMounted && <ApplePanel change={v=>{controls.current.youtube=v}} open={showApple} close={()=>displayApple(false)}
        settings={()=>controls.current.openAudio?.()}/>}
      <button
        className="music-switch"
        aria-label="Apple Music and YouTube"
        onClick={() => accessory("KeyM")}
      >
        ♫
      </button>
      <button
        className="recenter"
        aria-label="Center camera"
        onClick={() => controls.current.center?.()}
      >
        ◎
      </button>
      <button
        className="camera-cycle"
        aria-label="Change camera"
        onClick={toggle}
      >
        <svg
          viewBox="0 0 24 24"
          width="21"
          height="21"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
        <span data-view={mode}>{cameraNames[mode]}</span>
      </button>
      <FullscreenButton/>
      <button
        className="mobile-menu"
        aria-label="Scene settings"
        aria-expanded={menu}
        onClick={() => {
          controls.current.keys.clear();
          displayApple(false);
          setMenu((v) => !v);
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={menu?"M6 6l12 12M18 6L6 18":"M4 7h16M4 12h16M4 17h16"}/></svg>
      </button>
      <DriveHud car={car} hud={hud} hudSpeed={hudSpeed} hudState={hudState}/>
      <button
        className="mobile-ignition"
        aria-label={running ? "Stop engine" : "Start engine"}
        aria-pressed={running}
        onClick={() => accessory("KeyB")}
      >
        <i />
        <small>ENGINE</small>
        {running ? "STOP" : "START"}
      </button>
      <audio ref={soundtrack} src="./apex-nightdrive.wav" loop preload="none" hidden aria-label="Background soundtrack"/>
      <aside className="drive-menu" hidden={!menu} aria-label="Drive settings">
        <nav className="menu-rail" role="tablist" aria-label="Settings sections">
          <strong className="menu-brand">APEX <em>RUSH</em></strong>
          {menuTabs.map(([id,name,icon])=><button key={id} role="tab" id={"tab-"+id} aria-selected={tab===id} aria-controls={"panel-"+id} onClick={()=>setTab(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg><span>{name}</span></button>)}
          <button className="menu-resume" onClick={()=>setMenu(false)}>Resume driving</button>
        </nav>
        <div className="menu-page" role="tabpanel" id={"panel-"+tab} aria-labelledby={"tab-"+tab}>
          {sceneLocked&&<p className="menu-note" role="status">The host controls the map, time and weather.</p>}
          {menu&&tab==="map"&&<Navigation c={controls.current}
            startLookout={()=>{controls.current.destination=tollywoodLookout;changeTime("evening");cameraView("cockpit");setMenu(false)}}
            close={()=>setMenu(false)}/>}
          {tab==="car"&&<>
            <Group title="Your car" wide>
              <div className="car-cards" role="radiogroup" aria-label="Vehicle">{([["porsche","Porsche 911","Flat-six coupé","Balanced and sharp"],["huracan","Lamborghini Huracán","V10 supercar","Wild and all-wheel drive"],["audi-r8","Audi R8","V10 sports car","Fast and easy to trust"],["amg","Mercedes-AMG C 63","V8 coupé","Slides on the throttle"],["bmw-m2","BMW M2","Sports coupé","Compact and playful"],["mercedes-e","Mercedes E-Class","Executive saloon","Smooth and quiet"],["bmw-e30","BMW E30","Classic sedan","Light and playful"],["bmw-x5m","BMW X5 M","Performance SUV","Strong and sure-footed"],["defender","Land Rover Defender","Off-road SUV","Made for the grass"],["huracan-lp","Lamborghini Huracán LP 610-4","V10 supercar","Standard road body"],["bmw-m4","BMW M4 Widebody","Tuned coupé","Wide, low and fierce"],["evo-ix","Mitsubishi Lancer Evo IX","Rally saloon","Grip on any surface"],["raptor","Ford F-150 Raptor","Off-road pickup","Long travel, big tyres"],["challenger","Dodge Challenger Hellcat","Muscle car","Huge power, lazy tail"],["mustang","Ford Mustang Boss 302","1970 race car","Loud, light and nervous"]] as const).map(([id,name,type,note])=>
                <button key={id} role="radio" aria-checked={car===id} onClick={()=>changeCar(id)}><strong>{name}</strong><span>{type}</span><small>{note}</small></button>)}</div>
            </Group>
            <Group title="Paint"><div className="swatches" role="radiogroup" aria-label="Body paint">{paints.map(([hex,name])=>
              <button key={hex} role="radio" aria-checked={paint===hex} aria-label={name} title={name} style={{background:hex}} onClick={()=>{controls.current.paint[car]=hex;setPaint(hex);chosenPaint.current[car]=hex;storeGarage({wheels:controls.current.wheels??{},paint:chosenPaint.current})}}/>)}</div>
              <p className="menu-hint">{paints.find(([hex])=>hex===paint)?.[1]}</p></Group>
            <Group title="Alloy wheels" wide>
              <Segment label="Design" value={wheels.rim} options={Object.entries(rims) as [RimId,string][]} onChange={rim=>fitWheels({rim})}/>
              {wheels.rim!=="factory"&&<div className="swatches" role="radiogroup" aria-label="Wheel colour">{rimColors.map(([hex,name])=><button key={hex} role="radio" aria-checked={wheels.color===hex} aria-label={name} title={name} style={{background:hex}} onClick={()=>fitWheels({color:hex})}/>)}</div>}
              <Segment label="Wheel size" value={String(wheels.size)} options={Object.entries(rimSizes)} onChange={v=>fitWheels({size:Number(v) as RimSize})}/>
              <div className="swatches" role="radiogroup" aria-label="Brake calipers">{caliperColors.map(([hex,name])=><button key={name} role="radio" aria-checked={wheels.caliper===hex} aria-label={name+" calipers"} title={name+" calipers"} style={{background:hex||"linear-gradient(135deg,#8b9198 50%,#3a3f45 50%)"}} onClick={()=>fitWheels({caliper:hex})}/>)}</div>
              <p className="menu-hint">Brake calipers: {caliperColors.find(([hex])=>hex===wheels.caliper)?.[1]}</p>
            </Group>
            <Group title="Tyres" wide>
              <Segment label="Type" value={wheels.tyre} options={Object.entries(tyres) as [TyreId,string][]} onChange={tyre=>fitWheels({tyre})}/>
              <p className="menu-hint">{tyreNotes[wheels.tyre]}</p>
            </Group>
            <Group title="Garage">
              <button className="action" onClick={()=>accessory("KeyB")}>{running?"Stop engine":"Start engine"}<kbd>B</kbd></button>
              <button className="action" onClick={()=>{controls.current.reset++;setMenu(false)}}>{crashed?"Repair car":"Put car back on road"}<kbd>R</kbd></button>
              <button className="action" onClick={()=>{controls.current.refuel=true;setCameraStatus("")}}>Fill fuel tank</button>
            </Group>
            <Group title="Lights and wipers" wide><div className="toggle-grid">
              <Toggle label="Headlights" hint="L" on={lights} onChange={()=>accessory("KeyL")}/>
              <Toggle label="Wipers" hint="J" on={wipers} onChange={()=>accessory("KeyJ")}/>
              {car==="porsche"&&!running&&<button className="action" onClick={()=>accessory("KeyO")}>Open or close door<kbd>O</kbd></button>}
            </div></Group>
          </>}
          {tab==="world"&&<>
            <Group title="Cinematic drives" wide>
              <div className="region-cards places">
                <button disabled={sceneLocked} onClick={()=>cinematicDrive(false)}><strong>Coastal day drive</strong><small>BMW M2 · right-hand cockpit · clear sky</small></button>
                <button disabled={sceneLocked} onClick={()=>cinematicDrive(true)}><strong>Rainy night drive</strong><small>BMW E30 · wet roads · amber cabin light</small></button>
              </div>
            </Group>
            <Group title="Time of day" wide><Segment label="Time" disabled={sceneLocked} options={[["day","Day"],["evening","Sunset"],["night","Night"]]} {...hold("time",time,changeTime)}/></Group>
            <Group title="Weather" wide><Segment label="Weather" disabled={sceneLocked}
              options={(Object.entries(weatherOptions) as [Settings["weather"],string][]).filter(([v])=>v!=="sandstorm"||map==="dunes")} {...hold("weather",weather,changeWeather)}/></Group>
            <Group title="Go to" wide>
              <p className="menu-hint">One world, 64 square kilometres. Every place below is joined by road, so you can also simply drive there.</p>
              <div className="region-cards places" role="group" aria-label="Places">{openPlaces.map(p=>
                <button key={p.name} disabled={sceneLocked} onClick={()=>{if(controls.current.map!=="kaido")controls.current.travel?.("kaido");fastTravel(controls.current,p);setMenu(false)}}><strong>{p.name}</strong><small>{p.note}</small></button>)}</div>
            </Group>
          </>}
          {tab==="graphics"&&<>
            <Group title="Quality" wide>
              <Segment label="Graphics" options={[["low","Low"],["medium","Medium"],["high","High"]]} {...hold("quality",quality,v=>{controls.current.quality=v;setQuality(v)})}/>
              <p className="menu-hint">{{low:"Fastest. No shadows, shorter forest.",medium:"Real shadows, film lighting, rain glass and adaptive wet-road reflections.",high:"Everything on: longest view, full shadows, reflections and the finest edges."}[pending("quality",quality)]}</p>
            </Group>
            <Group title="When the PC cannot keep up" wide>
              <Segment label="Priority" options={[["smooth","Keep it smooth"],["picture","Keep the picture"]]} {...hold("priority",priorityFor(pending("quality",quality),priority),v=>{setPriority(v);storePriority(v)})}/>
              <p className="menu-hint">{pending("priority",priorityFor(pending("quality",quality),priority))==="smooth"?"Aims for 60 pictures a second. Sharpness, reflections and shading give way when needed, so High can look like Medium.":"Keeps every effect of the chosen quality at all times. The drive may run below 60 pictures a second."}</p>
            </Group>
            <Group title="Resolution" wide>
              <Segment label="Resolution" options={[["screen","Match screen"],["2k","2K · 2560 × 1440"]]} {...hold("twoK",(twoK?"2k":"screen"),v=>{const on=v==="2k";controls.current.twoK=on;setTwoK(on);storeTwoK(on)})}/>
              <p className="menu-hint">{pending("twoK",twoK?"2k":"screen")==="2k"?"The picture and your car are drawn at 2K. The scenery adjusts its detail to keep the drive smooth.":"Draws as many pixels as your screen has."}</p>
            </Group>
            <Group title="Camera" wide><Slider label="Car size in chase view" min={80} max={140} step={5} {...hold("chaseSize",chaseSize,v=>{controls.current.chaseSize=v/100;setChaseSize(v);storeChaseSize(v)})}/><Slider label="Camera tilt in bends" min={0} max={10} step={1} format={v=>v?v+"°":"Off"} {...hold("tilt",tilt,v=>{controls.current.chaseTilt=v;setTilt(v);storeTilt(v)})}/><Segment label="Camera" value={mode} options={vehicleCameras(car).map(v=>[v,cameraNames[v]] as const)} onChange={cameraView}/></Group>
            <Group title="Motion blur" wide>
              <Segment label="Motion blur" options={[["off","Off"],["edges","Subtle edges"]]} {...hold("blur",blur,v=>{controls.current.motionBlur=v;setBlur(v);storeBlur(v)})}/>
              <p className="menu-hint">{{off:"Everything stays sharp at any speed.",edges:"The road ahead stays sharp. Only what rushes past at the edges streaks.",film:"The whole picture streaks at speed, like a film camera."}[pending("blur",blur)]}</p>
            </Group>
            <Group title="Road and colour" wide>
              <Slider label="Road reflections" min={0} max={100} step={10} format={v=>v?v+"%":"Off"} {...hold("shine",shine,v=>{controls.current.roadShine=v/100;setShine(v);storeShine(v)})}/>
              <Segment label="Colour" options={[["cinematic","Cinematic"],["natural","Natural"]]} {...hold("look",look,v=>{controls.current.look=v;setLook(v);storeLook(v)})}/>
              <p className="menu-hint">Dry roads mirror the sky, lights and cars like a thin sheet of water. Grip is not affected.</p>
            </Group>
            <Group title="Rendering"><ResolutionStatus controls={controls}/><p className="menu-hint">Measured while you drive.</p></Group>
          </>}
          {tab==="controls"&&<>
            <Group title="Gearbox" wide>
              <Segment label="Transmission" options={[["auto","Automatic"],["manual","Manual"]]} {...hold("gearbox",(manual?"manual":"auto"),v=>setGearbox(v==="manual"))}/>
              <p className="menu-hint">{manual?"Shift up with . and down with , or use the bumpers on a controller and the gear buttons on the phone wheel.":"The car changes gear for you."}</p>
            </Group>
            <Group title="Steering">
              <p className="menu-hint">Use A/D or ←/→. Higher sensitivity turns the wheels faster. Press the opposite key to change direction immediately.</p>
              <Slider label="Steering sensitivity" min={20} max={100} step={5} {...hold("steering",steering,setSteering)}/>
              <Segment label="Steering help" options={[["off","Off"],["light","Light"],["strong","Strong"]]} {...hold("steerHelp",steerHelp,v=>{controls.current.steerHelp=v;setSteerHelp(v);storeHelp(v)})}/>
              <p className="menu-hint">{{off:"Only you steer.",light:"Follows the bend a little and eases the car back to its lane. Steer, slide or indicate and it lets go.",strong:"Nearly follows the road by itself. Steer, slide or indicate and it lets go."}[pending("steerHelp",steerHelp)]}</p>
              <Toggle label="Tilt steering" on={gyro} onChange={()=>void toggleGyro()}/>
              {gyro&&<Toggle label="Reverse tilt" on={invertGyro} onChange={()=>setInvertGyro(v=>!v)}/>}
              {gyro&&<button className="action" onClick={()=>{gyroState.current.neutral=gyroState.current.last;controls.current.gyroTurn=controls.current.gyroTarget=0;setGyroStatus("Calibrated")}}>Calibrate tilt</button>}
              {gyroStatus&&<p className="menu-hint" role="status">{gyroStatus}</p>}
            </Group>
            <Group title="Phone as steering wheel" wide><PhoneWheelPanel wheel={phoneWheel}/></Group>
            <Group title="Phone view"><Slider label="Mobile camera zoom" min={90} max={140} step={2} {...hold("mobileZoom",mobileZoom,setMobileZoom)}/></Group>
            <Group title="Keyboard" wide><dl className="key-list">{keyHelp.map(([key,does])=><div key={key}><dt>{key}</dt><dd>{does}</dd></div>)}</dl></Group>
          </>}
          {tab==="cabin"&&<>
            <Group title="Comfort">
              <Slider label="Driver seat" min={-12} max={12} format={v=>v?Math.abs(v)+" cm "+(v>0?"forward":"back"):"Centred"} {...hold("seat",seat,adjustSeat)}/>
              <Slider label="Cabin temperature" min={16} max={28} format={v=>v+" °C"} {...hold("temp",temp,v=>{controls.current.temp=v;setTemp(v)})}/>
            </Group>
            <Group title="Cabin lighting">
              <Toggle label="Dashboard neon" hint="X" on={dashNeon} onChange={()=>accessory("KeyX")}/>
              <Toggle label="Door neon" hint="U" on={doorNeon} onChange={()=>accessory("KeyU")}/>
              <Toggle label="Cabin light" hint="I" on={cabinLight} onChange={()=>accessory("KeyI")}/>
            </Group>
            <Group title="Neon colour" wide><Segment label="Neon color" options={Object.entries(neonColors) as [Settings["neonColor"],string][]} {...hold("neonColor",neonColor,v=>{controls.current.neonColor=v;setNeonColor(v)})}/></Group>
          </>}
          {menu&&tab==="credits"&&<Credits/>}
          {/* The player stays mounted so music continues on every page. */}
          <div className="menu-sound" hidden={tab!=="sound"}>
            <Group title="Volume">
              {(["master","engine","effects","music","voice"] as const).map(channel=><Slider key={channel} label={{master:"Master volume",engine:"Engine and exhaust",effects:"Crashes, tyres and horn",music:"Music",voice:"Voice chat"}[channel]}
                value={sound[channel]} min={0} max={100} step={5} onChange={v=>changeSound(channel,v)}/>)}
            </Group>
            <Group title="Music">
              <Toggle label="Background music" on={sound.background} onChange={()=>changeSound("background",!sound.background)}/>
              <button className="action" onClick={()=>displayApple(true)}>Apple Music or YouTube<kbd>M</kbd></button>
              <Slider label="Cabin bass" value={bass} min={0} max={10} format={v=>"+"+v+" dB"} onChange={v=>{setBass(v);try{localStorage.setItem("apex.bass",String(v))}catch{}}}/>
            </Group>
            <Group title="Your own music" wide><div className="media-inputs">
          <label>
            Local music{" "}
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f || !music.current) return;
                if (fileUrl.current) URL.revokeObjectURL(fileUrl.current);
                fileUrl.current = URL.createObjectURL(f);
                controls.current.localTitle = f.name;
                enableMusic(music.current);
                music.current.src = fileUrl.current;
                setMediaError("");
                void music.current
                  .play()
                  .catch(() =>
                    setMediaError(
                      "Playback unavailable. Try another station or a local file.",
                    ),
                  );
              }}
            />
          </label>
          <label>
            Internet radio{" "}
            <select
              defaultValue=""
              onChange={(e) => {
                if (!music.current || !e.target.value) return;
                controls.current.localTitle = e.target.selectedOptions[0].text;
                enableMusic(music.current);
                music.current.src = e.target.value;
                setMediaError("");
                void music.current
                  .play()
                  .catch(() =>
                    setMediaError(
                      "Playback unavailable. Try another station or a local file.",
                    ),
                  );
              }}
            >
              <option value="">Choose station</option>
              <option value="https://ice1.somafm.com/groovesalad-128-mp3">
                Groove Salad
              </option>
              <option value="https://ice1.somafm.com/dronezone-128-mp3">
                Drone Zone
              </option>
            </select>
          </label>
          <audio
            crossOrigin="anonymous"
            onPlay={()=>{void fx.current?.resume()}}
            ref={music}
            onPlaying={() => {
              soundtrack.current?.pause();
              apple.pause();
              setAppleMounted(false);
              displayApple(false);
              controls.current.music = true;
            }}
            onPause={() => (controls.current.music = false)}
            controls
            preload="none"
            onError={() =>
              setMediaError("Stream unavailable. Try local music.")
            }
          />
              {mediaError && <small role="status">{mediaError}</small>}
              <a href={libraryUrl} target="_blank" rel="noopener noreferrer">Open Apple Music ↗</a>
              <a href={import.meta.env.BASE_URL + "apple-music-companion.zip"} download>Download Apple Music companion</a>
            </div></Group>
          </div>
          <footer className="menu-foot"><button type="button" className="link" onClick={()=>setTab("credits")}>Credits</button></footer>
        </div>
        <div className="menu-save" data-waiting={draft.size>0||undefined}>
          <p role="status">{draft.size?(draft.size===1?"1 change":draft.size+" changes")+" waiting. Leaving the menu saves too.":saved?"Saved. Everything is in use.":"All settings are in use."}</p>
          {draft.size>0&&<button type="button" className="undo" onClick={()=>setDraft(emptyDraft)}>Undo changes</button>}
          <button type="button" className="save" onClick={saveAll}>Save and apply</button>
        </div>
      </aside>
      <LoadingScreen progress={progress} ready={ready} car={carNames[car]} place={{day:"By day",evening:"At sunset",night:"At night"}[time]+(isWet(weather)?", in the rain":"")}/>
      {ready && arrived!==map && <Travelling to={mapTitle[map]}/>}
      {ready && arrived===map && !cameraStatus && <Preparing controls={controls}/>}
      {cameraStatus && <div className="camera-status" role="status">{cameraStatus}</div>}
      <div className="help" data-gone={running||menu||undefined}>
        Press <b>B</b> to start the engine, then <b>W</b> to drive. <b>Esc</b> opens the map and settings.
      </div>
      <div className="touch-drive" aria-label="Touch driving controls">
        {touchControls.map(({key,label,caption,icon}) => (
          <button
            key={key}
            aria-label={label}
            className={"drive-"+icon}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.dataset.held = "1";
              e.currentTarget.setPointerCapture(e.pointerId);
              controls.current.keys.add(key,e.pointerId);
            }}
            onPointerUp={e => {delete e.currentTarget.dataset.held;controls.current.keys.delete(e.pointerId)}}
            onPointerCancel={e => {delete e.currentTarget.dataset.held;controls.current.keys.delete(e.pointerId)}}
            onContextMenu={(e) => e.preventDefault()}
            onLostPointerCapture={(e) => {
              delete e.currentTarget.dataset.held;
              controls.current.keys.delete(e.pointerId);
            }}
          >
            <DrivingIcon icon={icon}/><span>{caption}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
