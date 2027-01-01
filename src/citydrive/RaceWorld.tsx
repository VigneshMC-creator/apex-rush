import {addMover} from "./Movers";
import {RoomVideo} from "./RoomVideo";
import {RoomAudio,RoomChat,RoomNotification} from "./RoomChat";
import {nicknameLimit,defaultNickname} from "./Nickname";
import {Indicators} from "./Indicators";
import {signalLit} from "./TurnSignal";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, Billboard } from "@react-three/drei";
import * as T from "three";
import { OptionalAsset } from "./OptionalAsset";
import { Exterior } from "./Vehicles";
import {usePorscheFile} from "./PorscheFiles";
import { PlayerVehicle } from "./PlayerVehicle";
import type { Car } from "./physics";
import type { Controls } from "./DriveScene";
import { finishZ, raceLane } from "./Race";
import { duneX, duneWidth, groundHeight, chassisContact, Drive } from "./physics";

function FriendModel({car,controls,sim}:{car:Car;controls:{current:Controls};sim:{current:Drive}}){
  // The same exterior, wheel rig and material shaders used by the local car.
  // Only the extra reflection probes are disabled for the remote vehicle.
  return <group position={[0,.72,0]}>
    <Indicators controls={controls}/>
    {car==="porsche"?<Exterior controls={controls} sim={sim} remote/>:
      <PlayerVehicle id={car} controls={controls} sim={sim} remote/>}
  </group>;
}
function Driver({controls,friend}:{controls:{current:Controls};friend:boolean}){
  const {scene}=usePorscheFile("./near.glb");
  const group=useRef<T.Group>(null);
  const parts=useMemo(()=>scene.children.filter((o):o is T.Mesh=>o instanceof T.Mesh),[scene]);
  const previous=useRef("");
  const [remoteCar,setRemoteCar]=useState<Car>();
  const activeCar=useRef<Car|undefined>(undefined);
  const [remoteName,setRemoteName]=useState(defaultNickname);
  const activeName=useRef(defaultNickname);
  const remoteControls=useMemo(()=>({current:{...controls.current,paint:{...controls.current.paint},mode:"fpv" as const}}),[controls]) as {current:Controls};
  const remoteSim=useMemo(()=>({current:new Drive()}),[]);
  const target=useMemo(()=>new T.Vector3(),[]);
  const contact=useMemo(()=>({height:0,pitch:0,roll:0}),[]);
  useFrame(({camera},dt)=>{
    const c=controls.current,race=c.race,net=c.friends;
    const remote=net?.sampleRemote();
    if(friend&&remote&&(remote.nickname??defaultNickname)!==activeName.current){activeName.current=remote.nickname??defaultNickname;setRemoteName(activeName.current)}
    if(friend&&remote&&remote.car!==activeCar.current){activeCar.current=remote.car;setRemoteCar(remote.car)}
    const valid=friend?net?.connected&&remote?.map===c.map:
      race?.kind==="ai"&&race.placed&&!race.result&&c.map==="dunes";
    const car=group.current!;
    car.visible=!!valid;
    if(friend)remoteControls.current.mode=valid?"chase":"fpv";
    if(!valid)return;
    const z=friend?remote!.z:race!.rivalZ;
    const x=friend?remote!.x:raceLane(z,-2.4);
    const yaw=friend?remote!.yaw:Math.atan2(duneX(z+1)-duneX(z-1),2);
    chassisContact(c.map,x,z,yaw,friend?remote!.car:"porsche",contact,Math.abs(contact.height)>.01?contact.height:undefined);
    target.set(x,contact.height,z);

    if(previous.current!==c.map||car.position.distanceTo(target)>35){
      car.position.copy(target);car.rotation.y=yaw;
    }else{
      car.position.lerp(target,1-Math.exp(-dt*(friend?24:40)));
      car.rotation.y+=Math.atan2(Math.sin(yaw-car.rotation.y),Math.cos(yaw-car.rotation.y))*(1-Math.exp(-dt*15));
    }
    car.rotation.set(contact.pitch,car.rotation.y,contact.roll,"YXZ");
    addMover(friend?-1:-2,car.position.x,car.position.y,car.position.z,car.rotation.y,2.4,car.position.distanceTo(camera.position));
    if(friend&&remote){
      const rc=remoteControls.current,rs=remoteSim.current;
      rc.car=remote.car;rc.map=remote.map;rc.time=remote.time;rc.weather=remote.weather;
      if(remote.paint)rc.paint[remote.car]=remote.paint;
      rc.lights=remote.lights??false;rc.left=remote.left??false;rc.right=remote.right??false;
      rc.signalOn=remote.signalPhaseMs===undefined?
        !!remote.signalOn&&(rc.left||rc.right):
        signalLit(rc.left,rc.right,remote.signalPhaseMs+Math.max(0,performance.now()-net!.received));
      rc.dashNeon=remote.dashNeon??true;rc.doorNeon=remote.doorNeon??false;
      rc.neonColor=remote.neonColor??"blue";rc.engine=remote.engine??false;rc.interior=remote.interior??false;rc.temp=remote.temp??21;
      rs.map=remote.map;rs.rpm=remote.rpm??0;rs.gear=remote.gear??1;rs.fuel=remote.fuel??1;rs.scratches=remote.scratches??[0,0,0,0];
      rs.setVisualMotion(car.position.x,car.position.z,car.rotation.y,remote.speed,remote.steer??0,
        remote.distance??rs.wheelDistance+remote.speed/3.6*Math.min(dt,.05),remote.braking??false);
    }
    previous.current=c.map;
  });
  const generic=<group rotation-y={Math.PI/2} position={[0,0,0]}>
      <group position={[2.29,.16,0]} scale={[.91,1,.97]}>
        {parts.map(mesh=><mesh geometry={mesh.geometry} key={mesh.uuid}>
          <meshStandardMaterial color={mesh.name==="paint"?(friend?"#2494ef":"#ffa120"):mesh.name==="glass"?"#182c42":mesh.name==="lamp"?"#e5f1ff":mesh.name==="rear"?"#c82020":"#25282e"}
            roughness={mesh.name==="paint"?.29:.75} metalness={mesh.name==="paint"?.6:.15}
            emissive={mesh.name==="rear"?"#d71a18":mesh.name==="lamp"?"#ffffdf":"#000"} emissiveIntensity={.7}/>
        </mesh>)}
      </group>
    </group>
  ;
  return <group ref={group} name={friend?"friend-vehicle":"race-rival"} visible={false}>
    {friend&&remoteCar?<OptionalAsset key={remoteCar} fallback={generic}><FriendModel controls={remoteControls} sim={remoteSim} car={remoteCar}/></OptionalAsset>:generic}
    <Billboard position={[0,2,0]}><Text font="./DejaVuSans.ttf" fontSize={friend?Math.min(.28,3.5/Math.max(remoteName.length,1)):.28} color={friend?"#90deff":"#ffd48b"} outlineWidth={.016} outlineColor="#111">{friend?remoteName:"APEX RIVAL"}</Text></Billboard>
  </group>;
}
export function RaceWorld({controls}:{controls:{current:Controls}}){
  const gate=useRef<T.Group>(null);
  useFrame(()=>{
    const r=controls.current.race;
    gate.current!.visible=!!r?.placed&&controls.current.map==="dunes";
  });
  const width=duneWidth(finishZ);
  return <>
    <Driver controls={controls} friend={false}/>
    <Driver controls={controls} friend/>
    <group ref={gate} visible={false} position={[duneX(finishZ),groundHeight("dunes",0,finishZ),finishZ]}>
      {[-1,1].map(s=><mesh key={s} position={[s*5.5*width,2.4,0]}><boxGeometry args={[.2,4.8,.2]}/><meshStandardMaterial color="#333b43" metalness={.6}/></mesh>)}
      <mesh position={[0,4.6,0]}><boxGeometry args={[width*11,.7,.25]}/><meshStandardMaterial color="#121a22"/></mesh>
      <Text font="./DejaVuSans.ttf" position={[0,4.6,.15]} fontSize={.4} color="#ffee9c">APEX FINISH</Text>
      {Array.from({length:24},(_,i)=><mesh key={i} position={[(i%12-5.5)*width*.82,.035,Math.floor(i/12)*.5]} rotation-x={-Math.PI/2}><planeGeometry args={[width*.82,.5]}/><meshBasicMaterial color={(i+Math.floor(i/12))%2?"#fff":"#111"}/></mesh>)}
    </group>
  </>;
}

export function RacePanel({controls,start,voiceVolume}:{controls:{current:Controls};start:()=>void;voiceVolume:number}){
  const [,refresh]=useState(0),[room,setRoom]=useState(""),[open,setOpen]=useState(false);
  const [invite,setInvite]=useState(false);
  const [chatOpen,setChatOpen]=useState(false),[videoOpen,setVideoOpen]=useState(false);
  const [nickname,setNickname]=useState(()=>controls.current.friends?.nickname??defaultNickname);
  const [trophies,setTrophies]=useState(()=>{try{return Math.max(0,Number(localStorage.getItem("apex.trophies"))||0)}catch{return 0}});
  const awarded=useRef<object|undefined>(undefined);
  useEffect(()=>{
    const timer=setInterval(()=>{
      const c=controls.current,r=c.race;
      if(r?.result==="win"&&awarded.current!==r){
        awarded.current=r;
        setTrophies(n=>{const next=n+1;try{localStorage.setItem("apex.trophies",String(next))}catch{}return next});
      }
      refresh(n=>n+1);
    },150);
    return ()=>clearInterval(timer);
  },[controls]);
  const c=controls.current,r=c.race,net=c.friends!;
  useEffect(()=>{if(r&&!r.result){setOpen(false);setChatOpen(false);setVideoOpen(false)}},[r]);
  useEffect(()=>{if(!net.connected){setChatOpen(false);setVideoOpen(false)}},[net.connected]);
  const latestUnread=net.unread>0&&!chatOpen?net.messages.slice().reverse().find(message=>!message.mine):undefined;
  function openChat(){c.keys.clear();setOpen(false);setVideoOpen(false);setChatOpen(true);net.markChatRead()}
  function openVideo(){c.keys.clear();setOpen(false);setChatOpen(false);setVideoOpen(true)}
  function saveName(){net.setNickname(nickname);setNickname(net.nickname)}
  function dismiss(){setInvite(false)}
  return <section className="race-hud" aria-label="Racing and multiplayer">
    <div className="race-actions">
      <button onClick={()=>{
        if(net.connected){
          if(net.host)net.start();else setOpen(true);
        }else{
          if(r?.result)c.race=undefined;
          setOpen(false);setInvite(true);
        }
      }} disabled={!!r&&!r.result}>Race</button>
      <button onClick={()=>{setChatOpen(false);setVideoOpen(false);setOpen(v=>!v)}}>{net.connected?"● "+(net.remote?.nickname??"Friend")+" online":net.pendingRequest?"Join request":net.waitingApproval?"Waiting for host":"Multiplayer"}</button>
      {net.connected&&<button className={"chat-toggle"+(net.unread>0&&!chatOpen?" has-unread":"")} aria-label="Room chat" aria-expanded={chatOpen}
        onClick={()=>chatOpen?setChatOpen(false):openChat()}>
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 4h16v12H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h6"/></svg>{net.unread>0&&!chatOpen&&<sup aria-label={net.unread+" unread messages"}>{net.unread>99?"99+":net.unread}</sup>}
      </button>}
      <span title="Apex trophies earned">🏆 {trophies}</span>
    </div>
    {net.host&&net.pendingRequest&&<div className="race-card join-request" role="alert" aria-label="Join request"><b>JOIN REQUEST</b><p><strong>{net.pendingRequest}</strong> wants to join your room.</p><div><button className="join-accept" onClick={()=>net.acceptJoin()}>Accept</button><button onClick={()=>net.declineJoin()}>Decline</button></div></div>}
    {net.connected&&latestUnread&&<RoomNotification message={latestUnread} unread={net.unread} open={openChat}/>}
    <RoomAudio net={net} volume={voiceVolume}/>
    {net.connected&&!videoOpen&&!chatOpen&&(net.cameraEnabled||net.friendCamera)&&<button className="call-return" onClick={openVideo}>▣ {net.friendCamera&&!net.cameraEnabled?"Friend video · Join":"Return to video call"}</button>}
    {net.connected&&videoOpen&&<RoomVideo net={net} minimize={()=>setVideoOpen(false)} end={()=>{net.disableCamera();net.disableVoice();setVideoOpen(false)}}/>}
    {chatOpen&&net.connected&&<RoomChat net={net} close={()=>setChatOpen(false)} openVideo={openVideo}/>}
    {invite&&!r&&!net.connected&&!open&&<div className="race-card">
      <b>APEX RIVAL</b><p>“Fancy a race? First across the Sand Dunes finish line wins the Apex Trophy.”</p>
      <div><button onClick={()=>{dismiss();start()}}>Accept 1.2 km sprint</button><button onClick={dismiss}>Later</button></div>
    </div>}
    {r&&<div className="race-card" aria-live="polite">
      <b>{r.result==="win"?"APEX TROPHY · YOU WIN":r.result==="loss"?"Race lost":r.result==="cancelled"?"Race cancelled":r.startAt===undefined?"Waiting for racers":r.countdown>0?"START IN "+Math.ceil(r.countdown):r.finished?"Finish crossed · Waiting for result":"APEX SPRINT"}</b>
      {r.result?<><p>{r.result==="win"?"🏆 Trophy added to your garage.":r.result==="loss"?"Your rival won. Try again!":"Return to free drive."}</p><button onClick={()=>{c.race=undefined;refresh(n=>n+1)}}>Continue driving</button></>:<>
        <p>{Math.max(0,Math.round((c.here?.z??0)-finishZ))} m remaining · {r.elapsed.toFixed(1)} s</p>
        <p>{r.kind==="ai"?"Rival":net.remote?.nickname??"Friend"} {Math.max(0,Math.round((r.kind==="ai"?r.rivalZ:net.remote?.map==="dunes"?net.remote.z:0)-finishZ))} m from finish</p>
        <button onClick={()=>{net.cancel();r.result="cancelled"}}>Leave race</button>
      </>}
    </div>}
    {open&&<div className="race-card">
      <b>PRIVATE MULTIPLAYER</b>
      <label htmlFor="driver-nickname">Your nickname</label>
      <form onSubmit={e=>{e.preventDefault();saveName()}}>
        <input id="driver-nickname" aria-label="Driver nickname" value={nickname} maxLength={nicknameLimit}
          onChange={e=>setNickname(e.target.value)} onBlur={saveName} placeholder="Driver"/>
        <button type="submit">Save</button>
      </form>
      <p role="status">{net.status}</p>
      {net.code&&<div className="room-code"><strong>{net.code}</strong><button onClick={()=>void navigator.clipboard.writeText(net.code).catch(()=>{})}>Copy code</button></div>}
      {!net.connected&&<><button disabled={!!net.pendingRequest||net.waitingApproval} onClick={()=>net.open(true)}>Host room</button>
        <form onSubmit={e=>{e.preventDefault();net.open(false,room)}}><input aria-label="Friend room code" placeholder="Friend's room code" value={room} onChange={e=>setRoom(e.target.value.toUpperCase())}/><button disabled={!!net.pendingRequest||net.waitingApproval}>Join</button></form></>}
      {net.connected&&<><p>Drive together. The host chooses the map and weather.</p><button onClick={()=>net.host?net.start():net.remote&&net.onFollow?.(net.remote,true)}>{net.host?"Start head-to-head race":"Follow host"}</button></>}
      <button onClick={()=>net.close()}>Leave room</button>
    </div>}
  </section>
}
