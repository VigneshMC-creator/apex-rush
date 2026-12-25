import * as T from "three";
import { useEffect, useMemo } from "react";

export type Brand="porsche"|"bmw"|"mercedes"|"landrover"|"audi"|"lamborghini";
export const brandOf=(car:string):Brand=>car.startsWith("bmw")?"bmw":car.startsWith("amg")||car==="mercedes-e"?"mercedes":car==="audi-r8"?"audi":car.startsWith("huracan")?"lamborghini":car==="defender"?"landrover":"porsche";
export function badgeTexture(brand:Brand="porsche") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(128, 128, 115, 0, Math.PI * 2);
  ctx.fillStyle = "#060d18";
  ctx.fill();
  ctx.strokeStyle = "#799aa8";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  if(brand==="mercedes"){
    ctx.strokeStyle="#dfe4e8";ctx.lineWidth=9;ctx.arc(128,128,96,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#e8ecef";
    for(let i=0;i<3;i++){const a=-Math.PI/2+i*Math.PI*2/3,b=a+Math.PI/3,d=a-Math.PI/3;ctx.beginPath();ctx.moveTo(128+94*Math.cos(a),128+94*Math.sin(a));ctx.lineTo(128+14*Math.cos(b),128+14*Math.sin(b));ctx.lineTo(128,128);ctx.lineTo(128+14*Math.cos(d),128+14*Math.sin(d));ctx.fill()}
  }else if(brand==="audi"){
    ctx.strokeStyle="#dfe4e8";ctx.lineWidth=9;for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(62+i*44,128,29,0,Math.PI*2);ctx.stroke()}
  }else if(brand==="lamborghini"){
    // A plain gold shield. The bull itself is their artwork, so it is not copied.
    ctx.beginPath();ctx.moveTo(62,56);ctx.lineTo(194,56);ctx.lineTo(186,150);ctx.quadraticCurveTo(170,196,128,214);ctx.quadraticCurveTo(86,196,70,150);ctx.closePath();ctx.fillStyle="#0b0b0b";ctx.fill();ctx.lineWidth=9;ctx.strokeStyle="#d8a93a";ctx.stroke();ctx.fillStyle="#d8a93a";ctx.font="bold 24px Arial";ctx.textAlign="center";ctx.fillText("HURACÁN",128,96,104);
  }else if(brand==="landrover"){
    ctx.ellipse(128,128,104,58,0,0,Math.PI*2);ctx.fillStyle="#0f4a33";ctx.fill();ctx.lineWidth=6;ctx.strokeStyle="#dfe6e2";ctx.stroke();
    ctx.fillStyle="#f2f5f3";ctx.textAlign="center";ctx.font="italic bold 34px Arial";ctx.fillText("LAND",112,124);ctx.fillText("ROVER",138,158);
  }else if(brand==="bmw"){
    for(let i=0;i<4;i++){
      ctx.beginPath();ctx.moveTo(128,128);ctx.arc(128,128,74,i*Math.PI/2,(i+1)*Math.PI/2);
      ctx.fillStyle=i%2?"#158ee9":"white";ctx.fill();
    }
    ctx.font="bold 31px Arial";ctx.textAlign="center";ctx.fillStyle="white";
    [..."BMW"].forEach((letter,i)=>{ctx.save();ctx.translate(128,128);ctx.rotate((i-1)*.84);ctx.fillText(letter,0,-82);ctx.restore()});
  }else{
  ctx.moveTo(51, 67);
  ctx.lineTo(88, 67);
  ctx.lineTo(128, 151);
  ctx.lineTo(168, 67);
  ctx.lineTo(205, 67);
  ctx.lineTo(136, 197);
  ctx.lineTo(120, 197);
  ctx.closePath();
  ctx.shadowColor = "#00ccff";
  ctx.fillStyle = "#9ef7ff";
  for (const blur of [38, 22, 10]) {
    ctx.shadowBlur = blur;
    ctx.fill();
  }
  ctx.fillStyle = "white";
  ctx.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function WheelBadge() {
  const map = useMemo(() => badgeTexture(), []);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[0, 0, 0.032]}>
      <planeGeometry args={[0.069, 0.069]} />
      <meshBasicMaterial
        map={map}
        transparent
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  );
}
