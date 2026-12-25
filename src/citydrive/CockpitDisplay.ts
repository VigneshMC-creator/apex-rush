import {snapToRoad} from "./OpenWorldMap";
import {inWild,nearestTrail} from "./WildMap";
import { valleyStops } from "./physics";
import { MathUtils } from "three";
import { drawMap, pin, scenicPin, mapZoom } from "./Navigation";
import { MAX_SPEED_KMH, redline, scenicLength, type Drive } from "./physics";
import type { Controls } from "./DriveScene";

export function resizeCockpitDisplay(ctx: CanvasRenderingContext2D, c: Controls) {
  const scale = c.weather === "rain-4k" ? 2 : 1;
  if (ctx.canvas.width === 1024 * scale) return;
  ctx.canvas.width = 1024 * scale;
  ctx.canvas.height = 512 * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

export function drawCockpitDisplay(x: CanvasRenderingContext2D, c: Controls, s: Drive) {
  x.fillStyle = "#080d14";
  x.fillRect(0, 336, 1024, 176);
  x.save();
  if(c.time==="night"){x.shadowBlur=7;x.shadowColor="#52caff"}
  const centerX = 285,
    centerY = 425,
    dialRadius = 75;
  const start = 0.8 * Math.PI;
  const span = 1.4 * Math.PI;
  x.lineWidth = 2.5;
  x.strokeStyle = "#536778";
  x.beginPath();
  x.arc(centerX, centerY, dialRadius + 1, start, start + span);
  x.stroke();
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = "bold 13px Arial";
  for (let tick = 0; tick <= MAX_SPEED_KMH; tick += 10) {
    const angle = start + (tick / MAX_SPEED_KMH) * span;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const major = tick % 50 === 0;
    const inner = dialRadius - (major ? 10 : 5);
    x.lineWidth = major ? 2.7 : 1.3;
    x.strokeStyle = major ? "#e6f5ff" : "#8b9ba9";
    x.beginPath();
    x.moveTo(centerX + inner * cos, centerY + inner * sin);
    x.lineTo(centerX + dialRadius * cos, centerY + dialRadius * sin);
    x.stroke();
    if (major) {
      x.fillStyle = "#e6f5ff";
      x.fillText(String(tick), centerX + 54 * cos, centerY + 54 * sin);
    }
  }
  const angle = start + (s.speed / MAX_SPEED_KMH) * span;
  x.strokeStyle = "#ff4a4a";
  x.lineWidth = 3.5;
  x.beginPath();
  x.moveTo(centerX, centerY);
  x.lineTo(centerX + 63 * Math.cos(angle), centerY + 63 * Math.sin(angle));
  x.stroke();
  x.fillStyle = "#f5f9ff";
  x.beginPath();
  x.arc(centerX, centerY, 5, 0, 2 * Math.PI);
  x.fill();
  x.font = "bold 24px Arial";
  x.fillText(String(Math.round(s.speed)), centerX, 462);
  x.font = "bold 14px Arial";
  x.fillText("KM/H", centerX, 485);
  x.font="bold 26px Arial";x.fillStyle="#c0efff";
  x.fillText(Math.round(s.rpm)+" RPM",530,414);
  x.fillStyle="#304354";x.fillRect(449,441,162,10);
  x.fillStyle=s.rpm>redline[c.car]-600?"#ff5145":"#50dfff";x.fillRect(449,441,162*Math.min(1,s.rpm/(redline[c.car]+400)),10);
  x.fillStyle="#fff";x.font = "bold 65px Arial";
  x.fillText(c.engine ? (s.gear < 0 ? "R" : "D" + s.gear) : "P", 739, 428);
  x.font = "26px Arial";
  x.fillStyle = "#9eb7cc";
  x.fillText(
    c.keys.has("Space") ? "HANDBRAKE" : s.braking?"BRAKE":c.lights ? "LIGHTS" : "GEAR",
    739,
    480,
  );
  x.restore();
  x.textAlign = "start";
  x.fillStyle = "#091420";
  x.fillRect(0, 0, 1024, 336);
  drawMap(x, c, s);
  x.fillStyle = "#10151b";
  x.fillRect(490, 0, 534, 336);
  x.fillStyle = "white";
  x.font = "bold 76px Arial";
  x.fillText(Math.round(s.speed) + " km/h", 530, 107);
  x.save();
  if(c.time==="night"){x.shadowBlur=9;x.shadowColor="#54caff"}
  x.fillStyle="#263947";x.fillRect(850,92,147,13);
  x.fillStyle=s.fuel<.15?"#ffad36":"#7ae2ff";
  x.fillRect(850,92,147*s.fuel,13);
  x.font="bold 27px Arial";x.fillText("FUEL "+Math.ceil(s.fuel*100)+"%",850,75);
  x.restore();
  const track = c.apple.track;
  x.font = track ? "34px Arial" : "44px Arial";
  x.fillStyle = "#73dcff";
  x.fillText(
    (!c.engine ? "P" : s.gear < 0 ? "R" : "D" + s.gear) +
      "    " +
      c.temp +
      "°C    " +
      (track || !c.localTitle ? "" : c.music ? "▶" : "Ⅱ"),
    530,
    track ? 152 : 201,
  );
  if (track) {
    x.fillStyle = "#fff";
    x.font = "bold 36px Arial";
    x.fillText(track.title, 530, 207, 457);
  }
  if (c.signalOn) {
    x.save();
    x.font = "bold 54px Arial";
    x.shadowColor = "#1eff65";
    x.shadowBlur = 14;
    x.fillStyle = "#96ff99";
    x.fillText(c.left ? "◀" : "▶", 430, 315);
    x.restore();
  }
  x.fillStyle = "#e73559";
  x.fillRect(493, 229, 531, 107);
  x.fillStyle = "white";
  x.font = "bold 57px Arial";
  x.fillText(c.youtube?"▶ YouTube":track ? "♫ Now Playing" : "♫ Apple Music", 526, 302);
  if(c.youtube && document.getElementById("dash-video")){
    x.fillStyle="#030507";x.fillRect(0,0,1024,336);return;
  }
  if (c.media) {
    const grad = x.createLinearGradient(0, 0, 990, 330);
    grad.addColorStop(0, "#451c35");
    grad.addColorStop(1, "#100f1b");
    x.fillStyle = grad;
    x.fillRect(0, 0, 1024, 336);
    x.fillStyle = "#fb3f65";
    x.fillRect(0, 0, 18, 336);
    x.font = "bold 51px Arial";
    x.fillText(c.youtube?"▶ YouTube":"♫ Apple Music", 54, 66);
    x.fillStyle = "#cad0db";
    x.font = "40px Arial";
    x.fillText("Audio", 526, 71);
    x.fillText("Back", 729, 71);
    x.fillStyle = "#fff";
    x.font = "bold 54px Arial";
    if(c.youtube){
      x.fillText("YouTube",78,166);
      x.font="36px Arial";x.fillText("Use the media player to choose a video",78,242);return;
    }
    const localTitle =
      !track && !c.apple.configured ? c.localTitle : undefined;
    x.fillText(localTitle || c.apple.title, 78, 144, 760);
    x.fillStyle = "#bbc2cd";
    x.font = "35px Arial";
    x.fillText(
      localTitle
        ? c.music
          ? "Local audio · Playing"
          : "Local audio · Paused"
        : c.apple.subtitle,
      78,
      189,
      855,
    );
    if (track?.source === "tab") {
      x.fillStyle = "#fb7993";
      x.font = "bold 35px Arial";
      x.fillText("Playback in Apple Music tab", 78, 272, 820);
    } else {
      x.fillStyle = "#df2851";
      x.fillRect(234, 205, 540, 109);
      x.fillStyle = "#fff";
      x.textAlign = "center";
      x.font = "bold 55px Arial";
      x.fillText(c.apple.label, 512, 280);
      if (!c.apple.configured) {
        x.font = "bold 36px Arial";
        x.fillText(
          c.localTitle ? (c.music ? "Pause" : "Play") : "Files",
          147,
          272,
        );
      }
      if (c.apple.label === "Play" || c.apple.label === "Pause") {
        x.fillText("◀◀", 123, 288);
        x.fillText("▶▶", 900, 288);
      }
      x.textAlign = "start";
    }
  }
}

export function operateCockpitDisplay(c: Controls, s: Drive, u: number, v: number) {
  if (c.media) {
    if (v < 110 && u > 700) c.media = false;
    else if (v < 110 && u > 460) c.openAudio?.();
    else if (c.youtube || c.apple.showingTab) return;
    else if (v > 200 && u < 235 && !c.apple.configured) c.toggleMusic?.();
    else if (v > 200)
      c.appleAction?.(u < 247 ? "previous" : u > 777 ? "next" : "toggle");
    return;
  }
  if (u >= 490 && v >= 229) {
    c.openApple?.();
    return;
  }
  if (u < 490) {
    const scale = mapZoom(c,s);
    c.destination =
      c.map === "city"
        ? pin(s.x + (u - 240) / scale, s.z + (v - 147) / scale)
        : scenicLength(c.map)?scenicPin(c.map,s.z+(v-147)/scale):c.map==="kaido"&&inWild(s.x,s.z)?nearestTrail(s.x+(u-240)/scale,s.z+(v-147)/scale):c.map==="kaido"?snapToRoad(s.x+(u-240)/scale,s.z+(v-147)/scale):c.map==="valley" ? valleyStops.reduce((a,b)=>Math.hypot(b.x-s.x-(u-240)/scale,b.z-s.z-(v-147)/scale)<Math.hypot(a.x-s.x-(u-240)/scale,a.z-s.z-(v-147)/scale)?b:a) : { x: 0, z: -183, name: "V City" };
  } else if (u > 855) c.toggleMusic?.();
  else
    c.setTemp?.(MathUtils.clamp(c.temp + (v < 170 ? 1 : -1), 16, 28));
}
