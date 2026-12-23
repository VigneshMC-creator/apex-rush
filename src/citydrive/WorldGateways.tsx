import {useEffect,useMemo} from "react";
import * as T from "three";
import {worldGates,gatePair,groundHeight,scenicLength,scenicGroundSurface,type WorldGate,type RoadMap} from "./physics";
import {SignLabel} from "./Scenery";
import {mapTitle} from "./Navigation";

function concreteTexture(){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext("2d")!,pixels=ctx.createImageData(512,512);
  let seed=381;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const i=(x+y*512)*4;
    const coarse=8*Math.sin(x*.07+y*.03)+6*Math.sin(y*.16-x*.05);
    const grain=22*(random()-.5),streak=9*Math.sin(x*.13)*Math.pow(y/512,2);
    const v=146+coarse+grain-streak;
    pixels.data.set([v,v*.99,v*.95,255],i);
  }
  ctx.putImageData(pixels,0,0);
  ctx.strokeStyle="#49464038";ctx.lineWidth=2;
  for(let i=0;i<15;i++){
    const x=random()*512,y=random()*512;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*15,y+13);ctx.lineTo(x+random()*20,y+24);ctx.stroke();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(.45,.45);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}
function archShape(width:number){
  const h=width/2,outer=h+1.15;
  const shape=new T.Shape();
  shape.moveTo(-outer,0);shape.lineTo(-outer,4.9);
  shape.quadraticCurveTo(-outer,6.45,-h+.9,6.45);shape.lineTo(h-.9,6.45);
  shape.quadraticCurveTo(outer,6.45,outer,4.9);shape.lineTo(outer,0);
  shape.lineTo(h+.25,0);shape.lineTo(h+.25,4.7);
  shape.quadraticCurveTo(h+.25,5.35,h-.9,5.35);shape.lineTo(-h+.9,5.35);
  shape.quadraticCurveTo(-h-.25,5.35,-h-.25,4.7);shape.lineTo(-h-.25,0);shape.closePath();
  const geometry=new T.ExtrudeGeometry(shape,{depth:.85,bevelEnabled:true,bevelSegments:3,bevelSize:.09,bevelThickness:.09,curveSegments:16});
  geometry.translate(0,0,-.425);
  return geometry;
}
function GateArch({gate,texture}:{gate:WorldGate;texture:T.Texture}){
  const geometry=useMemo(()=>archShape(gate.width),[gate.width]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const target=gatePair(gate).map;
  const width=gate.width,angle=Math.atan2(gate.outX,gate.outZ);
  const y=groundHeight(gate.map,gate.x,gate.z);
  const signX=width/2+3,signZ=-20;
  const surface=scenicLength(gate.map)?scenicGroundSurface:groundHeight;
  const signY=surface(gate.map,gate.x+Math.cos(angle)*signX+Math.sin(angle)*signZ,
    gate.z-Math.sin(angle)*signX+Math.cos(angle)*signZ)-y;
  return <group name={"Region arch "+gate.id} position={[gate.x,y,gate.z]} rotation-y={angle}>
    <mesh geometry={geometry}>
      <meshStandardMaterial map={texture} bumpMap={texture} bumpScale={.04} roughness={.76} metalness={.1}/>
    </mesh>
    {[-1,1].map(side=><group key={side} position={[side*(width/2+.7),0,0]}>
      <mesh position={[0,.24,0]}><boxGeometry args={[1.26,.48,1.35]}/><meshStandardMaterial color="#4d5356" roughness={.8}/></mesh>
      <mesh position={[0,2.5,0]}><boxGeometry args={[.09,4,.94]}/><meshStandardMaterial color="#3d4650" metalness={.8} roughness={.3}/></mesh>
      {[-1,1].map(face=><group key={face} position={[0,0,face*.49]}>
        <mesh position={[0,3.4,0]}><boxGeometry args={[.36,1.45,.1]}/><meshStandardMaterial color="#263139" metalness={.7} roughness={.35}/></mesh>
        <mesh position={[0,3.4,face*.07]}><boxGeometry args={[.08,1.22,.045]}/><meshBasicMaterial color="#ffe0a0" toneMapped={false}/></mesh>
        {[.46,2.5,4.3].map(h=><mesh key={h} position={[.23,h,face*.018]} rotation-x={Math.PI/2}><cylinderGeometry args={[.052,.052,.06,6]}/><meshStandardMaterial color="#c1c8cb" metalness={.9} roughness={.28}/></mesh>)}
      </group>)}
    </group>)}
    <group position={[signX,signY,signZ]} rotation-y={Math.PI}>
      {[-1,1].map(side=><mesh key={side} position={[side*1.65,1.35,0]}><cylinderGeometry args={[.085,.085,2.7,8]}/><meshStandardMaterial color="#82888a" metalness={.75} roughness={.4}/></mesh>)}
      <mesh position={[0,2.7,0]}><boxGeometry args={[4.2,1.1,.14]}/><meshStandardMaterial color="#194e49" metalness={.25} roughness={.38}/></mesh>
      <SignLabel height={.29} position={[0,2.88,.08]} color="#eefaf3">{mapTitle[target].toUpperCase()+"  ↑"}</SignLabel>
      <SignLabel height={.19} position={[0,2.45,.08]} color="#ffd67c">KEEP THE SHINY SIDE UP</SignLabel>
    </group>
    {[-1,1].map(face=><group key={face} position={[0,5.88,face*.5]} rotation-y={face===-1?Math.PI:0}>
      <mesh><boxGeometry args={[Math.min(width-1,10),.91,.14]}/><meshStandardMaterial color="#122d3c" metalness={.25} roughness={.35}/></mesh>
      <mesh position={[0,.45,.083]}><boxGeometry args={[Math.min(width-1,10),.035,.035]}/><meshBasicMaterial color="#50c9ef" toneMapped={false}/></mesh>
      <SignLabel height={.42} position={[0,.07,.081]} glow>{face===-1?"NEXT · "+mapTitle[target].toUpperCase():"WELCOME TO "+mapTitle[gate.map].toUpperCase()}</SignLabel>
      <SignLabel height={.15} position={[0,-.28,.082]} color="#a8dce8">APEX RUSH · REGION NETWORK</SignLabel>
    </group>)}
  </group>;
}
export function WorldGateways({map}:{map:RoadMap}){
  return worldGates.some(g=>g.map===map)?<Gateways map={map}/>:null;
}
function Gateways({map}:{map:RoadMap}){
  const texture=useMemo(concreteTexture,[]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <>{worldGates.filter(g=>g.map===map).map(g=><GateArch key={g.id} gate={g} texture={texture}/>)}</>;
}
