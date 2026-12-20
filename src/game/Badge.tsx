import * as T from "three";
import { useEffect, useMemo } from "react";

export function badgeTexture(bmw=false) {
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
  if(bmw){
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
  const map = useMemo(badgeTexture, []);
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
