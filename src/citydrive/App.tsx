import {steeringPreference,gyroInput,tiltTurn} from "./Steering";
import {prepareStartupAssets,startupSnapshot,markSceneReady} from "./AssetProgress";
import {FullscreenButton} from "./FullscreenButton";
import {touchControls,DrivingIcon} from "./DrivingIcons";
import {renderDpr} from "./GraphicsResolution";
import { Friends } from "./Friends";
import { Race, type Position } from "./Race";
import { RacePanel } from "./RaceWorld";
import { ApplePanel } from "./ApplePanel";
import { cabinMusic } from "./CabinMusic";
import { MiniMap } from "./MiniMap";
import { MAX_SPEED_KMH } from "./physics";
import { Navigation, tollywoodLookout, nextGatewayDestination } from "./Navigation";
import { vehicleCameras, outside, type View } from "./Vehicles";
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
import { prepareCabin, prepareExterior } from "./PorscheFiles";
import * as T from "three";
import { DriveScene, type Controls } from "./DriveScene";
import { neonColors, weatherOptions, restore, save, type Settings } from "./settings";
import { ApplePlayer, libraryUrl } from "./apple";
function ResolutionStatus({controls}:{controls:{current:Controls}}){
  const [resolution,setResolution]=useState(controls.current.renderResolution);
  useEffect(()=>{
    const timer=setInterval(()=>setResolution(controls.current.renderResolution),500);
    return ()=>clearInterval(timer);
  },[controls]);
  return <output className="graphics-resolution" aria-label="Render resolution">
    {resolution?resolution.width+" × "+resolution.height+" px · adaptive":"Measuring screen resolution…"}
  </output>;
}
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
      ...(location.search === "?light" ? {car:"bmw-e30" as const,quality:"low" as const}:{}),
    };
    prepareStartupAssets(settings.car,settings.map);
    return settings;
  });
  const [progress,setProgress]=useState(startupSnapshot);
  const [initialDpr]=useState(()=>renderDpr(initial.quality,innerWidth,innerHeight,devicePixelRatio,8192,initial.weather==="rain-4k"));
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
  const [friends]=useState(()=>new Friends());
  const [sceneLocked,setSceneLocked]=useState(false);
  const [steering,setSteering]=useState(steeringPreference);
  const [gyro,setGyro]=useState(false),[gyroStatus,setGyroStatus]=useState("");
  const [invertGyro,setInvertGyro]=useState(()=>{try{return localStorage.getItem("apex.gyro.invert")==="true"}catch{return false}});
  const [mobileZoom,setMobileZoom]=useState(()=>{try{const v=Number(localStorage.getItem("apex.mobile.zoom"));if(v>=90&&v<=140)return v}catch{}return 112});
  const gyroState=useRef<{neutral?:number;last?:number;angle?:number}>({});
  const controls = useRef<Controls>({
      ...initial,
      friends,
      paint:{amg:"#134da4",porsche:"#e8e9e5","bmw-e30":"#080a10"},
      seat,
      apple,
      music: false,
      mode: initial.car === "porsche" && !["alpine","valley","dunes","snow"].includes(initial.map) ? "cockpit" : "chase",
      keys: new Set(),
      steeringSensitivity:steering/100,
      keyboardSteering:matchMedia("(pointer:fine)").matches,
      mobileZoom:mobileZoom/100,
      mobileView:matchMedia("(pointer:coarse),(max-width:700px)").matches,
      reset: 0,
      left: false,
      right: false,
      wipers: false,
      lights: false,
      interior: false,
      dashNeon: true,
      doorNeon: false,
      engine: false,
    }),
    hud = useRef<HTMLDivElement>(null),
    hudSpeed = useRef<HTMLElement>(null),
    hudState = useRef<HTMLSpanElement>(null),
    speedMotion = useRef<HTMLDivElement>(null);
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
    controls.current.gyroTurn=0;
    if(!gyro)return;
    const handle=(e:DeviceOrientationEvent)=>{
      if(e.beta===null||e.gamma===null)return;
      const angle=screen.orientation?.angle??(window as Window&{orientation?:number}).orientation??0;
      const value=gyroInput(e.beta,e.gamma,angle),state=gyroState.current;
      if(state.neutral===undefined||state.angle!==angle){state.neutral=value;state.angle=angle;setGyroStatus("Tilt to steer · calibrated")}
      state.last=value;
      const target=tiltTurn(value,state.neutral)*(invertGyro?-1:1);
      controls.current.gyroTurn=(controls.current.gyroTurn??0)*.65+target*.35;
    };
    window.addEventListener("deviceorientation",handle);
    return ()=>{window.removeEventListener("deviceorientation",handle);controls.current.gyroTurn=0};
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
    [quality, setQuality] = useState(initial.quality),
    [pendingQuality, setPendingQuality] = useState(initial.quality);
  const [porscheExteriorReady, setPorscheExteriorReady] = useState(["alpine","valley","dunes","snow"].includes(initial.map) && initial.car==="porsche");
  const exteriorLoaded = useRef(porscheExteriorReady);
  const [cabinReady,setCabinReady]=useState(!["alpine","valley","dunes","snow"].includes(initial.map) && initial.car==="porsche");
  const cabinLoaded=useRef(cabinReady);
  const [map, setMap] = useState<Controls["map"]>(initial.map),
    [time, setTime] = useState<Controls["time"]>(initial.time),
    [running, setRunning] = useState(false),
    [ready, setReady] = useState(false),
    [menu, setMenu] = useState(false),
    [mediaError, setMediaError] = useState(""),
    [dashNeon, setDashNeon] = useState(true),
    [doorNeon, setDoorNeon] = useState(false),
    [neonColor, setNeonColor] = useState(initial.neonColor),
    [weather, setWeather] = useState(initial.weather),
    [wipers, setWipers] = useState(false);
  useEffect(()=>{
    if(ready)return;
    const timer=window.setInterval(()=>{
      const current=startupSnapshot();
      setProgress(current);
      if(current.complete){setReady(true);clearInterval(timer)}
    },80);
    return ()=>clearInterval(timer);
  },[ready]);
  useEffect(() => {
    save({ quality, car, temp, map, time, neonColor, weather });
  }, [quality, car, temp, map, time, neonColor, weather]);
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
      setMenu(true);
      const panel = document.querySelector("details");
      if (panel) {
        panel.open = true;
        requestAnimationFrame(() => panel.scrollIntoView({ block: "nearest" }));
      }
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
      ignition(c.engine,c.car==="amg");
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
    if (key === "KeyK") c.stationRefuel=true;
    if (key === "KeyL") c.lights = !c.lights;
    if (key === "KeyJ") {
      c.wipers = !c.wipers;
      setWipers(c.wipers);
    }
    if (key === "KeyO" && c.car === "porsche" && !c.engine) c.door = !c.door;
    if (key === "KeyM") {
      displayApple(!c.media);
    }
    if (key === "KeyI") c.interior = !c.interior;
    if (key === "KeyX") setDashNeon((c.dashNeon = !c.dashNeon));
    if (key === "KeyU") setDoorNeon((c.doorNeon = !c.doorNeon));
    if (key === "KeyH") horn(channelVolume(soundRef.current,"effects"));
  };
  const cameraView = (v: View) => {
    const c = controls.current;
    displayApple(false);
    const token = ++request.current;
    setCameraStatus("");
    if(c.car!=="amg" && (v==="cockpit"||v==="wide") && !cabinLoaded.current) {
      setCameraStatus("Loading cockpit…");
      prepareCabin().then(()=>{
        if(request.current!==token)return;
        cabinLoaded.current=true;
        setCabinReady(true);
        setCameraStatus("");
        c.mode=v;
        setMode(v);
      }).catch(()=>{
        if(request.current===token)setCameraStatus("Cockpit unavailable · Press C to retry");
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
  const toggle = () => {
    const c = controls.current;
    const views = vehicleCameras(c.car);
    cameraView(views[(views.indexOf(c.mode) + 1) % views.length]);
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLAudioElement
      )
        return;
      if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          e.code,
        )
      )
        e.preventDefault();
      controls.current.keys.add(e.code);
      if(["KeyA","KeyD","ArrowLeft","ArrowRight"].includes(e.code))controls.current.keyboardSteering=true;
      if (e.code === "Escape") {
        setMenu(false);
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
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  const onReady = useCallback(() => {
    requestAnimationFrame(()=>markSceneReady());
  }, []);
  function startRace(race:Race){
    const c=controls.current;
    c.race=race;
    c.keys.clear();
    c.travel?.("dunes",false,true);
    if(!c.engine){unlockAudio();ignition(true,c.car==="amg");c.engine=true;setRunning(true)}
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
      if(c.weather!==p.weather){c.weather=p.weather;setWeather(p.weather)}
    };
    return ()=>{friends.onChange=undefined;friends.onStart=undefined;friends.onResult=undefined;friends.onCancel=undefined;friends.onFollow=undefined;friends.close()};
  },[friends]);
  return (
    <main className={outside(mode) ? "game exterior" : "game"}>
      {outside(mode) && <select aria-label="Travel to" disabled={sceneLocked} title={sceneLocked?"Map controlled by host":"Travel to another map"} value={map}
        style={{position:"absolute",zIndex:5,left:"3%",top:"15%",background:"#101822bc",border:"1px solid #ffffff40",borderRadius:16,color:"white",padding:"6px 10px",fontSize:12}}
        onChange={e=>controls.current.travel?.(e.target.value as Controls["map"])}>
        <option value="city">V City</option><option value="dunes">Sand Dunes</option><option value="valley">Ember Valley</option>
        <option value="snow">Frost Summit · 30 km</option><option value="alpine">Alpine Pass</option><option value="country">Country road</option><option value="highway">Highway</option>
      </select>}
      <RacePanel controls={controls} voiceVolume={channelVolume(sound,"voice")} start={()=>startRace(new Race("ai",true))}/>
      {outside(mode) && <MiniMap controls={controls} />}
      {railwayWait>0&&<div className="railway-hud" role="status"><strong>RAILWAY CROSSING</strong><span>Gate closed · Wait {railwayWait}s</span></div>}
      {(station||fuelMessage)&&<div className="fuel-hud" role="status">
        {station&&<><strong>APEX OASIS · FUEL & REST</strong><span>{station==="ready"?"Press K or tap to refuel":station==="stop"?"Stop beside the pump":"Turn into the forecourt and park beside a pump"}</span>{station==="ready"&&<button onClick={()=>controls.current.stationRefuel=true}>Refuel · K</button>}</>}
        {fuelMessage&&<b>{fuelMessage}</b>}
      </div>}
      {crashed && <button className="wreck" onClick={() => controls.current.reset++}>
        Engine fire · Press R or tap to repair here
      </button>}
      <Canvas
        shadows={false}
        dpr={initialDpr}
        camera={{ near: 0.035, far: map==="valley"?900:540, fov: 60 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: T.ACESFilmicToneMapping,
        }}
      >
        <DriveScene
          car={car}
          loadPorscheExterior={porscheExteriorReady}
          loadCabin={cabinReady}
          controls={controls}
          hud={hud}
          hudSpeed={hudSpeed}
          hudState={hudState}
          speedMotion={speedMotion}
          map={map}
          time={time}
          weather={weather}
          onReady={onReady}
        />
      </Canvas>
      <div className="speed-motion" ref={speedMotion} aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{"--i":i} as React.CSSProperties}/>)}</div>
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
        <span>{mode}</span>
      </button>
      <FullscreenButton/>
      <header className="game-title">
        <strong>
          APEX <em>RUSH</em>
        </strong>
        <span>FRACTURED ROADS</span>
      </header>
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
        {menu ? "×" : "⚙"}
      </button>
      <div
        className="speed-display speedometer"
        ref={hud}
        role="meter"
        aria-label="Speed in kilometers per hour"
        aria-valuemin={0}
        aria-valuemax={MAX_SPEED_KMH}
        aria-valuenow={0}
      >
        <span className="speedometer-arc" aria-hidden="true" />
        <span className="speedometer-needle" aria-hidden="true" />
        <div className="speedometer-value">
          <strong ref={hudSpeed}>0</strong> <small>km/h</small>
        </div>
        <span className="speedometer-state" ref={hudState}>
          P
        </span>
        <div className="nitro-gauge" aria-label="Nitro charge"><span>N₂O</span><i><b/></i></div>
        <span className="speedometer-scale" aria-hidden="true">
          <span>0</span>
          <span>{MAX_SPEED_KMH}</span>
        </span>
      </div>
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
      <aside hidden={!menu} aria-label="Drive settings">
        <strong>Drive settings</strong>
        {sceneLocked&&<small role="status">Map, time and weather controlled by the host.</small>}
        <details className="sound-settings" open>
          <summary>Sound settings</summary>
          <label className="sound-switch"><input type="checkbox" checked={sound.background}
            onChange={e=>changeSound("background",e.target.checked)}/> Background music · Night Drive</label>
          {(["master","engine","effects","music","voice"] as const).map(channel=><label className="sound-slider" key={channel}>
            <span>{{master:"Master volume",engine:"Engine & exhaust",effects:"Sound effects",music:"Music volume",voice:"Voice chat volume"}[channel]} <output>{sound[channel]}%</output></span>
            <input type="range" min="0" max="100" step="5" aria-label={{master:"Master volume",engine:"Engine and exhaust volume",effects:"Sound effects volume",music:"Music volume",voice:"Voice chat volume"}[channel]}
              value={sound[channel]} onChange={e=>changeSound(channel,e.currentTarget.valueAsNumber)}/>
          </label>)}
        </details>
        <button onClick={()=>document.getElementById("navigation-settings")?.scrollIntoView({behavior:"smooth",block:"start"})}>GPS / Destination map</button>
        <nav
          hidden={!menu}
          className={"game-controls" + (menu ? " expanded" : "")}
        >
          <select
            value={car}
            aria-label="Vehicle"
            onChange={(e) => {
              const next = e.target.value as Controls["car"];
              const currentView = controls.current.mode;
              controls.current.car = next;
              cameraView(vehicleCameras(next).includes(currentView) ? currentView : "cockpit");
              setCar(next);
            }}
          >
            <option value="porsche">Porsche 911</option>
            <option value="bmw-e30">BMW E30</option>
            <option value="amg">Mercedes-AMG C 63 Coupé</option>
          </select>
          <div className="seat-adjust">
            <label htmlFor="seat-position">Driver seat <output>{seat ? Math.abs(seat) + " cm " + (seat > 0 ? "forward" : "back") : "Default"}</output></label>
            <input type="range" id="seat-position" min="-12" max="12" step="1"
              value={seat} onChange={e=>adjustSeat(e.currentTarget.valueAsNumber)}
              onKeyDown={e=>{if(e.key==="Escape"){e.currentTarget.blur();setMenu(false)}}} />
            <div><span>Back</span><button onClick={()=>adjustSeat(0)}>Reset seat</button><span>Forward</span></div>
          </div>
          <div className="seat-adjust steering-settings">
            <label htmlFor="steering-sensitivity">Steering sensitivity <output>{steering}%</output></label>
            <input id="steering-sensitivity" aria-label="Steering sensitivity" type="range" min="20" max="100" step="5" value={steering}
              onChange={e=>setSteering(e.currentTarget.valueAsNumber)}/>
            <button aria-pressed={gyro} onClick={()=>void toggleGyro()}>Gyro steering {gyro?"on":"off"}</button>
            {gyro&&<button onClick={()=>{gyroState.current.neutral=gyroState.current.last;controls.current.gyroTurn=0;setGyroStatus("Calibrated")}}>Recalibrate tilt</button>}
            {gyro&&<label><input type="checkbox" checked={invertGyro} onChange={e=>setInvertGyro(e.target.checked)}/> Reverse tilt direction</label>}
            {gyroStatus&&<small role="status">{gyroStatus}</small>}
            <label htmlFor="mobile-camera-zoom">Mobile camera zoom <output>{mobileZoom}%</output></label>
            <input id="mobile-camera-zoom" type="range" min="90" max="140" step="2" value={mobileZoom} onChange={e=>setMobileZoom(e.currentTarget.valueAsNumber)}/>
          </div>
          <select
            aria-label="Map" disabled={sceneLocked}
            value={map}
            onChange={(e) => {
              const v = e.target.value as Controls["map"];
              controls.current.travel?.(v);
            }}
          >
            <option value="dunes">Sand Dunes · 12 km</option>
            <option value="snow">Frost Summit · 30 km</option><option value="alpine">Alpine Pass · 32+ km</option>
            <option value="valley">Ember Valley · Mountain loop</option>
            <option value="city">V City</option>
            <option value="highway">Highway</option>
            <option value="country">Country road</option>
          </select>
          <select
            aria-label="Time" disabled={sceneLocked}
            value={time}
            onChange={(e) => {
              if(friends.sceneLocked)return;
              const v = e.target.value as Controls["time"];
              setTime(v);
              controls.current.time = v;
            }}
          >
            <option value="day">Day</option>
            <option value="evening">Sunset</option>
            <option value="night">Night</option>
          </select>
          <select
            aria-label="Graphics"
            value={pendingQuality}
            onChange={(e) => {
              setPendingQuality(e.target.value as Settings["quality"]);
            }}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <button
            className="graphics-save"
            disabled={pendingQuality === quality}
            onClick={() => {
              controls.current.quality = pendingQuality;
              setQuality(pendingQuality);
            }}
          >
            Save graphics
          </button>
          {menu&&<ResolutionStatus controls={controls}/>}
          <select
            value={mode}
            aria-label="Camera"
            onChange={(e) => cameraView(e.target.value as View)}
          >
            {vehicleCameras(car).map((v) => (
              <option key={v} value={v}>
                {v === "fpv" ? "Road" : v[0].toUpperCase() + v.slice(1)}
              </option>
            ))}
          </select>
          {(
            <select
              aria-label="Body paint"
              key={car}
              defaultValue={controls.current.paint[car]}
              onChange={(e) => (controls.current.paint[car] = e.target.value)}
            >
              <option value="#134da4">Metallic blue</option>
              <option value="#e8e9e5">Pearl white</option>
              <option value="#1263ea">Cobalt blue</option>
              <option value="#b4bec9">Silver</option>
              <option value="#a41228">Ruby red</option>
            </select>
          )}
          <button onClick={() => controls.current.reset++}>Reset (R)</button>
          <button onClick={()=>{controls.current.refuel=true;setCameraStatus("")}}>Refuel</button>
          <select
            aria-label="Weather" disabled={sceneLocked}
            value={weather}
            onChange={(event) => {
              if(friends.sceneLocked)return;
              const next = event.target.value as Settings["weather"];
              controls.current.weather = next;
              setWeather(next);
            }}
          >
            {Object.entries(weatherOptions).filter(([value])=>value!=="sandstorm"||map==="dunes").map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select
            aria-label="Neon color"
            value={neonColor}
            onChange={(e) => {
              const color = e.target.value as Settings["neonColor"];
              controls.current.neonColor = color;
              setNeonColor(color);
            }}
          >
            {Object.entries(neonColors).map(([value, label]) => (
              <option key={value} value={value}>Neon · {label}</option>
            ))}
          </select>
          <select
            aria-label="Cabin temperature"
            value={temp}
            onChange={(e) => {
              controls.current.temp = Number(e.target.value);
              setTemp(controls.current.temp);
            }}
          >
            {Array.from({ length: 13 }, (_, i) => (
              <option key={i} value={16 + i}>
                {16 + i} °C
              </option>
            ))}
          </select>
        </nav>
        {menu && (
          <Navigation
            c={controls.current}
            startLookout={() => {
              controls.current.destination = tollywoodLookout;
              if(!friends.sceneLocked){controls.current.time="evening";setTime("evening")}
              cameraView("cockpit");
              setMenu(false);
            }}
            close={() => {
              cameraView("cockpit");
              setMenu(false);
            }}
          />
        )}

        <div
          hidden={!menu}
          className={"accessories" + (menu ? " expanded" : "")}
        >
          <button onClick={() => accessory("KeyB")}>
            {running ? "Stop engine" : "Start engine"} (B)
          </button>
          <button aria-pressed={dashNeon} onClick={() => accessory("KeyX")}>
            Dash neon (X)
          </button>
          <button aria-pressed={doorNeon} onClick={() => accessory("KeyU")}>
            Door neon (U)
          </button>
          {[
            ["KeyQ", "◀"],
            ["KeyE", "▶"],
            ["KeyL", "Lights"],
            ["KeyJ", "Wipers"],
            ["KeyO", "Door (O)"],
            ["KeyI", "Cabin light"],
            ["KeyH", "Horn"],
          ]
            .filter(([k]) =>
              k === "KeyO"
                ? car === "porsche" && !running
                : true,
            )
            .map(([k, l]) => (
              <button
                key={k}
                aria-pressed={k === "KeyJ" ? wipers : undefined}
                onClick={() => accessory(k)}
              >
                {k === "KeyJ" ? (wipers ? "Wipers on (J)" : "Wipers (J)") : l}
              </button>
            ))}
        </div>

        <details className={"media-console" + (menu ? " expanded" : "")}>
          <summary>Media console</summary>
          <button
            onClick={() => {
              displayApple(true);
            }}
          >
            Apple Music / YouTube (M)
          </button>
          <a href={libraryUrl} target="_blank" rel="noopener noreferrer">
            Open Apple Music ↗
          </a>
          <a
            href={import.meta.env.BASE_URL + "apple-music-companion.zip"}
            download
          >
            Download Apple Music companion
          </a>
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
          <div className="seat-adjust">
            <label htmlFor="bass">Cabin bass <output>+{bass} dB</output></label>
            <input id="bass" type="range" min="0" max="10" step="1" value={bass}
              onChange={e=>{
                setBass(e.currentTarget.valueAsNumber);
                try{localStorage.setItem("apex.bass",e.currentTarget.value)}catch{}
              }}/>
            <small>Local music and radio · Full sound inside, softer outside</small>
          </div>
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
        </details>
        <small>
          Tap the map for a destination. Tap above or below the temperature to
          adjust it. Press M for Apple Music or YouTube.
        </small>
        <a href="./credits.txt" target="_blank">
          Model credits
        </a>
      </aside>
      {!ready && (
        <div className="loading-drive">
          <strong>
            APEX <em>RUSH</em>
          </strong>
          <div
            className={"loading-progress"+(progress.waiting?" waiting":"")}
            role="progressbar"
            aria-label="Loading game"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.waiting?undefined:progress.percent}
          >
            <span style={{ width: `${progress.percent}%` }} />
          </div>
          <span>
            {progress.waiting?"Starting assets…":progress.percent+"% · "+progress.label}
          </span>
          <small>{progress.completed}/{progress.totalItems} assets ready{progress.skipped>0?" · "+progress.skipped+" unavailable":""}{progress.total>0?" · "+(progress.loaded/1e6).toFixed(1)+"/"+(progress.total/1e6).toFixed(1)+" MB":""}</small>
          {car === "porsche" && <a href="?light" style={{color:"#aacbe4"}}>Use lighter BMW</a>}
        </div>
      )}
      {cameraStatus && <div className="camera-status" role="status">{cameraStatus}</div>}
      <div className="help">
        B ignition · WASD drive · Space handbrake · Shift nitro · K refuel · C camera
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
              controls.current.keys.add(key);
              if(key==="KeyA"||key==="KeyD")controls.current.keyboardSteering=false;
            }}
            onPointerUp={e => {delete e.currentTarget.dataset.held;controls.current.keys.delete(key)}}
            onPointerCancel={e => {delete e.currentTarget.dataset.held;controls.current.keys.delete(key)}}
            onContextMenu={(e) => e.preventDefault()}
            onLostPointerCapture={(e) => {
              delete e.currentTarget.dataset.held;
              controls.current.keys.delete(key);
            }}
          >
            <DrivingIcon icon={icon}/><span>{caption}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
