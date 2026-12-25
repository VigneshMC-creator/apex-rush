import {wildCoast,wildLakes,wildTrails} from "./WildMap";
import { useEffect, useRef } from "react";
import type { Controls } from "./DriveScene";
import type { Drive } from "./physics";
import { desertStationPoint,trafficCount,snowX,duneX,passX,valleyLoop, valleyRoute, cityBounds, parkLinks, linkCenter } from "./physics";
import { routeForMap } from "./Navigation";
import { openRoads } from "./OpenWorldMap";
let paths:{path:Path2D;width:number}[]|undefined;
const roadPaths=()=>paths??=openRoads.map(road=>{const path=new Path2D();for(let i=0;i<road.x.length;i+=2)path.lineTo(road.x[i],road.z[i]);path.lineTo(road.x[road.x.length-1],road.z[road.z.length-1]);return {path,width:road.half*2}});

export function MiniMap({ controls }: {controls:{current:Controls}}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    function draw() {
      const {here, destination, map} = controls.current;
      if (!here) return;
      const {x,z,yaw} = here as Drive;
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,320,320);
      ctx.save();
      ctx.translate(160,185);
      ctx.rotate(yaw);
      ctx.scale(1.95,1.95);
      ctx.translate(-x,-z);
      ctx.lineCap="round";
      ctx.beginPath();
      if(map==="kaido"){
        if(x<-1500){
          ctx.fillStyle="#2f6f86cc";ctx.beginPath();ctx.moveTo(-4300,-1024);for(let i=-4300;i<=-2048;i+=40)ctx.lineTo(i,wildCoast(i));ctx.lineTo(-2048,-1024);ctx.fill();
          for(const l of wildLakes){ctx.beginPath();ctx.ellipse(l.x,l.z,l.halfX,l.halfZ,0,0,7);ctx.fill()}
          for(const [color,wide] of [["#0b141bcc",9],["#d9c3a0",5]] as const){ctx.strokeStyle=color;ctx.lineWidth=wide;for(const t of wildTrails){ctx.beginPath();for(let i=0;i<t.x.length;i+=2)ctx.lineTo(t.x[i],t.z[i]);ctx.stroke()}}
          ctx.beginPath();
        }
        ctx.strokeStyle="#0b141bcc";for(const r of roadPaths()){ctx.lineWidth=r.width+5;ctx.stroke(r.path)}
        ctx.strokeStyle="#d5dde0";for(const r of roadPaths()){ctx.lineWidth=r.width;ctx.stroke(r.path)}
      } else if(map==="alpine"||map==="dunes"||map==="snow"){for(let i=z-140;i<z+140;i+=2)ctx.lineTo((map==="snow"?snowX:map==="dunes"?duneX:passX)(i),i)} else if (map === "valley") {
        ctx.fillStyle="#296679";ctx.fillRect(-1300,-100,2400,200);
        for(const p of valleyLoop) ctx.lineTo(p.x,p.z);
        ctx.closePath();
      } else if (map === "city") {
        const {west,east,north,south}=cityBounds;
        for(let a=west;a<=east;a+=48){ctx.moveTo(a,north);ctx.lineTo(a,south)}
        for(let b=north;b<=south;b+=48){ctx.moveTo(west,b);ctx.lineTo(east,b)}
        for(const link of parkLinks){
          ctx.moveTo(48,link.z);
          for(let i=48;i<=96;i+=2)ctx.lineTo(i,linkCenter(i,link));
        }
        ctx.moveTo(-24,29);ctx.lineTo(-24,0);
      } else {ctx.moveTo(0,-191);ctx.lineTo(0,191)}
      ctx.lineWidth=map==="highway"?13:6;ctx.strokeStyle="#859597";ctx.stroke();
      if(destination){
        const path=routeForMap(map,here,destination,200);
        ctx.beginPath();ctx.moveTo(x,z);
        for(const p of path)ctx.lineTo(p.x,p.z);
        ctx.strokeStyle="#ff3f6c";ctx.lineWidth=5;ctx.stroke();
        ctx.fillStyle="#ffc44e";ctx.beginPath();ctx.arc(destination.x,destination.z,5,0,7);ctx.fill();
      }
      ctx.fillStyle="#ff8d68";
      for (const car of ((here as Drive).closedCourse?[]:(here as Drive).traffic.slice(0,trafficCount(map)))) ctx.fillRect(car.x-1.6,car.z-1.6,3.2,3.2);

      ctx.restore();
      const marker=(point:{x:number;z:number},color:string,label:string,heading?:number)=>{
        const dx=point.x-x,dz=point.z-z;
        let px=160+1.95*(dx*Math.cos(yaw)-dz*Math.sin(yaw)),py=185+1.95*(dx*Math.sin(yaw)+dz*Math.cos(yaw));
        const radius=Math.hypot(px-160,py-160),far=radius>122;
        if(far){px=160+(px-160)*122/radius;py=160+(py-160)*122/radius}
        ctx.save();ctx.translate(px,py);ctx.fillStyle=color;ctx.strokeStyle="#081519";ctx.lineWidth=3;
        if(heading!==undefined){
          ctx.rotate(yaw-heading);ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(10,11);ctx.lineTo(0,6);ctx.lineTo(-10,11);ctx.closePath();ctx.stroke();ctx.fill();
        }else{
          ctx.beginPath();ctx.roundRect(-13,-13,26,26,5);ctx.stroke();ctx.fill();
          ctx.fillStyle="#10242b";ctx.font="bold 19px sans-serif";ctx.textAlign="center";ctx.fillText("F",0,7);
        }
        ctx.restore();
        ctx.font="bold 15px sans-serif";ctx.textAlign="center";ctx.fillStyle="#fff";ctx.strokeStyle="#0d1721";ctx.lineWidth=3;
        const distance=Math.hypot(dx,dz),text=far?(distance>=1000?(distance/1000).toFixed(1)+"km":Math.round(distance)+"m"):label;
        ctx.strokeText(text,px,py+25);ctx.fillText(text,px,py+25);
      };
      if(map==="dunes")marker(desertStationPoint(17,-6016),"#69f2a2","Fuel");
      const net=controls.current.friends,friend=net?.sampleRemote();
      if(net?.connected&&friend?.map===map)marker(friend,"#54ceff",friend.nickname??"Friend",friend.yaw);
      ctx.fillStyle="white";ctx.strokeStyle="#18222b";ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(160,158);ctx.lineTo(176,205);ctx.lineTo(160,196);ctx.lineTo(144,205);ctx.closePath();ctx.stroke();ctx.fill();
      const nx=160+136*Math.sin(yaw),ny=160-136*Math.cos(yaw);
      ctx.beginPath();ctx.arc(nx,ny,17,0,7);ctx.fillStyle="#12202a";ctx.fill();
      ctx.font="bold 21px sans-serif";ctx.textAlign="center";ctx.fillStyle="white";ctx.fillText("N",nx,ny+7);
    }
    draw();
    const timer=setInterval(draw,66);
    return ()=>clearInterval(timer);
  },[controls]);
  return <canvas className="mini-map" aria-label="Driving map" width={320} height={320} ref={canvas}/>;
}
