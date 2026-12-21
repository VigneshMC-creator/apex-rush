import {normalizeNickname,savedNickname} from "./Nickname";
import {signalPeriod,signalPhaseMs,signalLit} from "./TurnSignal";
import {trafficCount,type Drive,type RoadMap} from "./physics";
import type Peer from "peerjs";
import type {DataConnection} from "peerjs";
import { neonColors } from "./settings";
import { Race, type Position } from "./Race";
const maps=["city","country","highway","valley","alpine","dunes","snow"];
const cars=["porsche","amg","bmw-e30"];
const legalPosition=(v:unknown):v is Position=>{
  if(!v || typeof v!=="object")return false;
  const p=v as Position;
  return [p.x,p.z,p.yaw,p.speed].every(Number.isFinite) && Math.abs(p.x)<100000 && Math.abs(p.z)<100000 &&
    Math.abs(p.yaw)<100000 && p.speed>=0 && p.speed<=260 && maps.includes(p.map) && cars.includes(p.car) && (p.paint===undefined||/^#[0-9a-f]{6}$/i.test(p.paint)) &&
    (p.steer===undefined||(Number.isFinite(p.steer)&&Math.abs(p.steer)<=1))&&
    (p.distance===undefined||(Number.isFinite(p.distance)&&Math.abs(p.distance)<1e7))&&
    (p.rpm===undefined||(Number.isFinite(p.rpm)&&p.rpm>=0&&p.rpm<10000))&&
    (p.gear===undefined||(Number.isInteger(p.gear)&&p.gear>=-1&&p.gear<=8))&&
    (p.fuel===undefined||(Number.isFinite(p.fuel)&&p.fuel>=0&&p.fuel<=1))&&
    (p.neonColor===undefined||Object.hasOwn(neonColors,p.neonColor))&&
    (p.temp===undefined||(Number.isFinite(p.temp)&&p.temp>=0&&p.temp<=50))&&
    (p.signalPhaseMs===undefined||(Number.isFinite(p.signalPhaseMs)&&p.signalPhaseMs>=0&&p.signalPhaseMs<signalPeriod))&&
    [p.lights,p.braking,p.left,p.right,p.signalOn,p.dashNeon,p.doorNeon,p.engine,p.interior].every(v=>v===undefined||typeof v==="boolean")&&
    ["day","evening","night"].includes(p.time) && ["clear","rain","rain-4k","sandstorm"].includes(p.weather);
};
export class Friends {
  private peer?:Peer;
  private connection?:DataConnection;
  private timeout?:ReturnType<typeof setTimeout>;
  private lastSend=0;
  private latestPosition?:Position;
  private latestPositionAt=0;
  private lastSignal="";
  private poseHeartbeat?:ReturnType<typeof setInterval>;
  private sentFinish=false;
  private raceId="";
  private activeRace?:Race;
  private localReady=false;
  private remoteReady=false;
  private resetRace(race:Race,id:string){
    this.raceId=id;this.sentFinish=false;this.activeRace=race;
    this.localReady=false;this.remoteReady=false;
    this.onStart?.(race);
  }
  private launchWhenReady(){
    if(this.host&&this.localReady&&this.remoteReady&&this.activeRace&&!this.activeRace.startAt){
      this.send({type:"go",id:this.raceId});this.activeRace.go();
    }
  }
  private generation=0;
  nickname=savedNickname();
  status="Offline";
  code="";
  host=false;
  remote?:Position;
  traffic?:{map:RoadMap;phases:number[]};
  trafficReceived=0;
  private lastTraffic=0;
  received=0;
  onStart?:(race:Race)=>void;
  onResult?:(win:boolean)=>void;
  onCancel?:()=>void;
  onFollow?:(position:Position,relocate?:boolean)=>void;
  onChange?:()=>void;
  private update(status:string){this.status=status;this.onChange?.()}
  setNickname(value:string){
    this.nickname=normalizeNickname(value);
    try{localStorage.setItem("apex.nickname",this.nickname)}catch{}
    if(this.latestPosition&&this.connected)this.publishPose(this.latestPosition,performance.now()-this.latestPositionAt);
    this.onChange?.();
  }
  get connected(){return this.connection?.open===true}
  async open(host:boolean,code=""){
    this.close();
    this.host=host;
    const generation=++this.generation;
    const random=crypto.getRandomValues(new Uint32Array(2));
    this.code=host?Array.from(random,n=>n.toString(36)).join("").toUpperCase():code.trim().toUpperCase();
    if(!/^[A-Z0-9]{5,14}$/.test(this.code)){this.update("Enter your friend's room code");return}
    this.update(host?"Creating room…":"Joining room…");
    let PeerClient:typeof Peer;
    try{PeerClient=(await import("peerjs")).default}catch{if(generation===this.generation)this.update("Multiplayer library could not load");return}
    if(generation!==this.generation)return;
    const options={secure:true};
    const peer=host?new PeerClient("apex-rush-"+this.code,options):new PeerClient(options);
    this.peer=peer;
    const current=()=>generation===this.generation;
    this.timeout=setTimeout(()=>{if(current()&&!this.connected){this.close();this.update("Connection timed out. Try again.")}},25000);
    peer.on("open",()=>{
      if(!current())return;
      if(host){clearTimeout(this.timeout);this.update("Room ready · Share code")}
      else this.attach(peer.connect("apex-rush-"+this.code,{serialization:"json",reliable:true}));
    });
    peer.on("connection",connection=>{
      if(!current()||!host||this.connection){connection.close();return}
      this.attach(connection);
    });
    peer.on("error",error=>{
      if(current()&&!this.connected){this.close();this.update("Connection failed · "+error.type)}
    });
  }
  private attach(connection:DataConnection){
    this.connection=connection;
    connection.on("open",()=>{
      if(this.connection!==connection)return;
      clearTimeout(this.timeout);
      this.update("Friend connected");
      // Browser render loops can pause in a background tab. Continue sending
      // the latest pose independently while the data channel stays open.
      clearInterval(this.poseHeartbeat);
      this.poseHeartbeat=setInterval(()=>{
        if(this.latestPosition&&performance.now()-this.lastSend>=400)
          this.publishPose(this.latestPosition,performance.now()-this.latestPositionAt);
      },500);
    });
    connection.on("close",()=>{
      if(this.connection!==connection)return;
      this.close();this.update("Friend disconnected");
    });
    connection.on("error",()=>{
      if(this.connection!==connection)return;
      this.close();this.update("Connection lost");
    });
    connection.on("data",message=>{
      if(this.connection!==connection||!message||typeof message!=="object")return;
      const data=message as {type?:string;position?:unknown;id?:string;winner?:string;map?:RoadMap;phases?:number[]};
      if(data.type==="pose"&&legalPosition(data.position)){
        const first=!this.remote;
        const mapChanged=first||this.remote?.map!==data.position.map;
        const changed=mapChanged||this.remote?.time!==data.position.time||this.remote?.weather!==data.position.weather;
        this.remote={...data.position,nickname:normalizeNickname(data.position.nickname)};this.received=performance.now();
        if(!this.host&&changed&&!this.raceId)this.onFollow?.(data.position,mapChanged);
      }
      if(data.type==="traffic"&&!this.host&&data.map&&maps.includes(data.map)&&Array.isArray(data.phases)&&data.phases.length===trafficCount(data.map)*2&&
        data.phases.every((v,i)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=(i%2?1:1e8))){
        this.traffic={map:data.map,phases:data.phases};this.trafficReceived=performance.now();
      }
      if(data.type==="race"&&!this.host&&typeof data.id==="string"&&data.id.length<80){
        this.resetRace(new Race("friend",false),data.id);
      }
      if(data.type==="ready"&&this.host&&data.id===this.raceId){this.remoteReady=true;this.launchWhenReady()}
      if(data.type==="go"&&!this.host&&data.id===this.raceId)this.activeRace?.go();
      if(data.type==="finish"&&this.host&&this.raceId&&data.id===this.raceId){
        this.send({type:"result",id:this.raceId,winner:"guest"});
        this.raceId="";this.onResult?.(false);
      }
      if(data.type==="forfeit"&&this.host&&this.raceId&&data.id===this.raceId){
        this.send({type:"result",id:this.raceId,winner:"host"});this.raceId="";this.onResult?.(true);
      }
      if(data.type==="result"&&!this.host&&this.raceId&&data.id===this.raceId){
        this.raceId="";this.onResult?.(data.winner==="guest");
      }
      if(data.type==="cancel"&&this.raceId&&data.id===this.raceId){
        this.raceId="";this.onCancel?.();
      }
    });
  }
  private send(data:object){if(this.connection?.open)this.connection.send(data)}
  private publishPose(position:Position,elapsed=0){
    this.lastSend=performance.now();
    const phase=position.signalPhaseMs===undefined?undefined:signalPhaseMs(position.signalPhaseMs+elapsed);
    const signalOn=phase===undefined?position.signalOn:signalLit(!!position.left,!!position.right,phase);
    this.lastSignal=[position.left,position.right,signalOn].join(",");
    this.send({type:"pose",position:{...position,nickname:this.nickname,signalPhaseMs:phase,signalOn}});
  }
  tick(position:Position,race?:Race,drive?:Drive){
    if(!this.connected)return;
    const now=performance.now();
    this.latestPosition=position;this.latestPositionAt=now;
    const signal=[position.left,position.right,position.signalOn].join(",");
    if(now-this.lastSend>=66||signal!==this.lastSignal)this.publishPose(position);
    if(this.host&&drive&&!drive.closedCourse&&now-this.lastTraffic>=125){
      this.lastTraffic=now;
      const phases=drive.traffic.slice(0,trafficCount(drive.map)).flatMap(t=>[t.time,t.rate]);
      this.send({type:"traffic",map:drive.map,phases});
    }
    if(race?.kind==="friend"&&this.raceId&&!this.sentFinish){
      if(race.placed&&!this.localReady){
        this.localReady=true;
        if(this.host)this.launchWhenReady();else this.send({type:"ready",id:this.raceId});
      }
      if(race.result==="loss"){
        if(this.host){this.send({type:"result",id:this.raceId,winner:"guest"});this.raceId="";this.onResult?.(false)}
        else {this.send({type:"forfeit",id:this.raceId});this.raceId="";this.onResult?.(false)}
        return;
      }
      if(race.finished){
        this.sentFinish=true;
        if(this.host){
          this.send({type:"result",id:this.raceId,winner:"host"});
          this.raceId="";this.onResult?.(true);
        }else this.send({type:"finish",id:this.raceId});
      }
    }
  }
  start(){
    if(!this.host||!this.connected||this.raceId)return;
    const id=crypto.randomUUID();
    this.send({type:"race",id});
    this.resetRace(new Race("friend",true),id);
  }
  cancel(){
    if(this.raceId){this.send({type:"cancel",id:this.raceId});this.raceId="";this.onCancel?.()}
  }
  close(){
    this.cancel();this.generation++;clearTimeout(this.timeout);clearInterval(this.poseHeartbeat);this.latestPosition=undefined;
    const peer=this.peer;this.peer=undefined;this.connection=undefined;
    peer?.destroy();this.remote=undefined;this.traffic=undefined;this.code="";this.update("Offline");
  }
}
