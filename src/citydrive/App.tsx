let audio: AudioContext | undefined;
function horn() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const t = audio.currentTime;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.09, t + 0.035);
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
import { unlockAudio, ignition } from "./audio";
import { useEffect, useRef, useState, useCallback } from "react";
import { Canvas } from "@react-three/fiber";
import * as T from "three";
import { DriveScene, type Controls } from "./DriveScene";
import { restore, save, type Settings } from "./settings";
import { ApplePlayer } from "./apple";
export function App() {
  const [apple] = useState(() => new ApplePlayer());
  const [initial] = useState(() =>
    restore(matchMedia("(pointer:coarse)").matches),
  );
  const [temp, setTemp] = useState(initial.temp);
  const controls = useRef<Controls>({
      ...initial,
      apple,
      music: false,
      mode: "cockpit",
      keys: new Set(),
      reset: 0,
      left: false,
      right: false,
      wipers: false,
      lights: false,
      interior: false,
      engine: false,
    }),
    hud = useRef<HTMLDivElement>(null);
  const [car, setCar] = useState<Controls["car"]>(initial.car);
  const [mode, setMode] = useState<"cockpit" | "fpv">("cockpit"),
    [quality, setQuality] = useState(initial.quality);
  const [map, setMap] = useState<Controls["map"]>(initial.map),
    [time, setTime] = useState<Controls["time"]>(initial.time),
    [running, setRunning] = useState(false),
    [ready, setReady] = useState(false),
    [menu, setMenu] = useState(false),
    [mediaError, setMediaError] = useState("");
  useEffect(() => {
    save({ quality, car, temp, map, time });
  }, [quality, car, temp, map, time]);
  const music = useRef<HTMLAudioElement>(null),
    fileUrl = useRef("");
  useEffect(
    () => () => {
      if (fileUrl.current) URL.revokeObjectURL(fileUrl.current);
    },
    [],
  );
  useEffect(() => {
    const c = controls.current;
    c.appleAction = (action) => void apple.action(action, music.current);
    c.setTemp = (v) => {
      c.temp = v;
      setTemp(v);
    };
    c.toggleMusic = () => {
      const player = music.current;
      if (!player?.src) {
        setMenu(true);
        document.querySelector("details")?.setAttribute("open", "");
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
    if (key === "KeyB") {
      c.engine = !c.engine;
      setRunning(c.engine);
      ignition(c.engine);
      c.startUntil = c.engine ? performance.now() + 720 : 0;
      if (c.engine) {
        c.door = false;
        c.media = false;
      }
    }
    if (key === "KeyQ") {
      c.left = !c.left;
      c.right = false;
    }
    if (key === "KeyE") {
      c.right = !c.right;
      c.left = false;
    }
    if (key === "KeyL") c.lights = !c.lights;
    if (key === "KeyJ") c.wipers = !c.wipers;
    if (key === "KeyO" && c.car === "porsche" && !c.engine) c.door = !c.door;
    if (key === "KeyM") c.media = !c.media;
    if (key === "KeyI") c.interior = !c.interior;
    if (key === "KeyH") horn();
  };
  const toggle = () => {
    const next = controls.current.mode === "cockpit" ? "fpv" : "cockpit";
    controls.current.mode = next;
    setMode(next);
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
      if (!e.repeat) accessory(e.code);
      if (!e.repeat && e.code === "KeyC") toggle();
      if (!e.repeat && e.code === "KeyR") controls.current.reset++;
    };
    const up = (e: KeyboardEvent) => controls.current.keys.delete(e.code);
    const blur = () => controls.current.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  const onReady = useCallback(() => setReady(true), []);
  return (
    <main className="game">
      <Canvas
        shadows={quality === "high"}
        dpr={[1, quality === "high" ? 1.5 : quality === "medium" ? 1.25 : 1]}
        camera={{ near: 0.035, far: 350, fov: 60 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: T.ACESFilmicToneMapping,
        }}
      >
        <DriveScene
          car={car}
          controls={controls}
          hud={hud}
          map={map}
          time={time}
          onReady={onReady}
        />
      </Canvas>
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
        onClick={() => setMenu((v) => !v)}
      >
        {menu ? "×" : "⚙"}
      </button>
      <div className="speed-display" ref={hud}>
        0 km/h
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
      <aside hidden={!menu}>
        <nav
          hidden={!menu}
          className={"game-controls" + (menu ? " expanded" : "")}
        >
          <select
            value={car}
            aria-label="Vehicle"
            onChange={(e) => {
              setCar(e.target.value as Controls["car"]);
              controls.current.car = e.target.value as Controls["car"];
              controls.current.reset++;
            }}
          >
            <option value="porsche">Porsche 911</option>
            <option value="amg">AMG GT R inspired</option>
          </select>
          <select
            aria-label="Map"
            value={map}
            onChange={(e) => {
              const v = e.target.value as Controls["map"];
              setMap(v);
              controls.current.map = v;
              controls.current.reset++;
            }}
          >
            <option value="city">V City</option>
            <option value="highway">Highway</option>
            <option value="country">Country road</option>
          </select>
          <select
            aria-label="Time"
            value={time}
            onChange={(e) => {
              const v = e.target.value as Controls["time"];
              setTime(v);
              controls.current.time = v;
            }}
          >
            <option value="day">Day</option>
            <option value="evening">Evening</option>
            <option value="night">Night</option>
          </select>
          <select
            aria-label="Graphics"
            value={quality}
            onChange={(e) => {
              controls.current.quality = e.target.value;
              setQuality(e.target.value as Settings["quality"]);
            }}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <button onClick={toggle}>
            {mode === "cockpit" ? "Cabin" : "FPV"} (C)
          </button>
          <button onClick={() => controls.current.reset++}>Reset (R)</button>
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

        <div
          hidden={!menu}
          className={"accessories" + (menu ? " expanded" : "")}
        >
          <button onClick={() => accessory("KeyB")}>
            {running ? "Stop engine" : "Start engine"} (B)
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
                : car === "amg" || k !== "KeyJ",
            )
            .map(([k, l]) => (
              <button key={k} onClick={() => accessory(k)}>
                {l}
              </button>
            ))}
        </div>

        <details className={"media-console" + (menu ? " expanded" : "")}>
          <summary>Media console</summary>
          <button
            onClick={() => {
              controls.current.media = true;
              controls.current.mode = "cockpit";
              setMode("cockpit");
              setMenu(false);
            }}
            hidden={car !== "porsche"}
          >
            Apple Music (M)
          </button>
          <a
            href="https://music.apple.com/in/library/songs"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Apple Music ↗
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
            ref={music}
            onPlaying={() => {
              apple.pause();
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
          adjust it. Press M for Apple Music.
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
          <div className="loading-spinner" />
          <span>Loading streets and cockpit…</span>
        </div>
      )}
      <div className="help">
        B ignition · WASD / Arrows · Space drift · Shift boost · Drag to look
      </div>
      <div className="touch-drive">
        {[
          ["KeyA", "←"],
          ["KeyD", "→"],
          ["KeyS", "Brake"],
          ["KeyW", "Gas"],
          ["Space", "Drift"],
          ["ShiftLeft", "Boost"],
        ].map(([key, label]) => (
          <button
            key={key}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              controls.current.keys.add(key);
            }}
            onPointerUp={() => controls.current.keys.delete(key)}
            onPointerCancel={() => controls.current.keys.delete(key)}
            onLostPointerCapture={() => controls.current.keys.delete(key)}
          >
            {label}
          </button>
        ))}
      </div>
    </main>
  );
}
