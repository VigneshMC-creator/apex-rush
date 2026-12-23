import {RemoteMotion} from "./RemoteMotion";
import {sanitizeChat,sanitizeGif,gifLabel,type RoomMessage} from "./RoomMessages";
import {normalizeNickname,savedNickname} from "./Nickname";
import {signalPeriod,signalPhaseMs,signalLit} from "./TurnSignal";
import {trafficCount,type Drive,type RoadMap} from "./physics";
import type Peer from "peerjs";
import type {DataConnection,MediaConnection} from "peerjs";
import { neonColors } from "./settings";
import { Race, type Position } from "./Race";
const maps=["kaido","city","country","highway","valley","alpine","dunes","snow"];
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
    [p.vx,p.vz].every(v=>v===undefined||(Number.isFinite(v)&&Math.abs(v)<85))&&
    (p.scratches===undefined||(Array.isArray(p.scratches)&&p.scratches.length===4&&p.scratches.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))&&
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
  private voiceRequest=0;
  private cameraRequest=0;
  private outboundVideo?:MediaConnection;
  private inboundVideo?:MediaConnection;
  localVideo?:MediaStream;
  remoteVideo?:MediaStream;
  cameraPending=false;
  friendCamera=false;
  cameraStatus="Camera off";
  get cameraEnabled(){return !!this.localVideo}
  async enableCamera(){
    if(!this.connected||this.localVideo||this.cameraPending||!this.peer||!this.connection)return;
    const request=++this.cameraRequest;
    this.cameraPending=true;this.cameraStatus="Requesting camera…";this.onChange?.();
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera unavailable");
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{width:{ideal:640,max:960},height:{ideal:360,max:540},frameRate:{ideal:20,max:24},facingMode:"user"}
      });
      if(request!==this.cameraRequest||!this.connected||!this.peer||!this.connection){
        stream.getTracks().forEach(track=>track.stop());return;
      }
      this.localVideo=stream;
      const call=this.peer.call(this.connection.peer,stream,{metadata:{kind:"apex-room-video"}});
      this.outboundVideo=call;this.cameraStatus="Camera on";
      const failed=()=>{
        if(this.outboundVideo!==call)return;
        this.disableCamera();this.cameraStatus="Video disconnected. Turn camera on to retry.";this.onChange?.();
      };
      call.on("close",failed);call.on("error",failed);
      for(const track of stream.getVideoTracks())track.addEventListener("ended",failed,{once:true});
      this.send({type:"camera",enabled:true});
    }catch(error){
      if(request===this.cameraRequest){
        this.disableCamera();
        this.cameraStatus=error instanceof Error&&error.name==="NotAllowedError"?
          "Camera permission denied. Allow access in your browser.":"Camera unavailable. Check your device.";
      }
    }finally{
      // disableCamera invalidates the request when a failure stops the device.
      if(request===this.cameraRequest)this.cameraPending=false;
      this.onChange?.();
    }
  }
  disableCamera(notify=true){
    this.cameraRequest++;this.cameraPending=false;
    const call=this.outboundVideo;this.outboundVideo=undefined;call?.close();
    this.localVideo?.getTracks().forEach(track=>track.stop());
    this.localVideo=undefined;this.cameraStatus="Camera off";
    if(notify)this.send({type:"camera",enabled:false});
    this.onChange?.();
  }
  private receiveCamera(call:MediaConnection){
    const previous=this.inboundVideo;
    this.inboundVideo=call;previous?.close();
    const ended=()=>{
      if(this.inboundVideo!==call)return;
      this.inboundVideo=undefined;this.remoteVideo=undefined;this.friendCamera=false;this.onChange?.();
    };
    call.on("stream",stream=>{
      if(this.inboundVideo!==call)return;
      // Receive video only; microphone consent stays part of the voice call.
      this.remoteVideo=new MediaStream(stream.getVideoTracks());
      this.friendCamera=true;this.onChange?.();
    });
    call.on("close",ended);call.on("error",()=>{ended();call.close()});
    try{call.answer()}catch{ended();call.close()}
  }
  private microphone?:MediaStream;
  private voiceCall?:MediaConnection;
  voicePending=false;
  voiceMuted=false;
  friendVoice=false;
  friendMuted=false;
  voiceStatus="Voice off";
  remoteAudio?:MediaStream;
  messages:RoomMessage[]=[];
  unread=0;
  get voiceEnabled(){return !!this.microphone}
  private addMessage(message:RoomMessage){
    if(this.messages.some(m=>m.id===message.id))return;
    this.messages=[...this.messages.slice(-79),message];
    if(!message.mine)this.unread++;
    this.onChange?.();
  }
  markChatRead(){this.unread=0}
  sendGif(value:string){
    const gif=sanitizeGif(value);
    return gif?this.sendChat("[GIF] "+gifLabel(gif),gif):false;
  }
  sendChat(value:string,gif?:string){
    const text=sanitizeChat(value);
    if(!this.connected||!text)return false;
    const id=crypto.randomUUID();
    this.send({type:"chat",id,text,name:this.nickname,gif});
    this.addMessage({id,text,name:this.nickname,mine:true,gif});
    return true;
  }
  async enableVoice(){
    if(!this.connected||this.microphone||this.voicePending)return;
    const request=++this.voiceRequest;
    this.voicePending=true;this.voiceStatus="Requesting microphone…";this.onChange?.();
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error("Microphone unavailable");
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
      });
      if(request!==this.voiceRequest||!this.connected){stream.getTracks().forEach(track=>track.stop());return}
      this.microphone=stream;this.voiceMuted=false;
      this.voiceStatus="Waiting for friend to enable voice";
      this.send({type:"voice",enabled:true,muted:false});
      this.tryVoiceCall();
    }catch(error){
      if(request===this.voiceRequest)this.voiceStatus=error instanceof Error&&error.name==="NotAllowedError"?
        "Microphone permission denied. Allow access in your browser.":"Microphone unavailable. Check your device and permissions.";
    }finally{
      if(request===this.voiceRequest){this.voicePending=false;this.onChange?.()}
    }
  }
  toggleMute(){
    if(!this.microphone)return;
    this.voiceMuted=!this.voiceMuted;
    this.microphone.getAudioTracks().forEach(track=>{track.enabled=!this.voiceMuted});
    this.send({type:"voice",enabled:true,muted:this.voiceMuted});
    this.onChange?.();
  }
  disableVoice(notify=true){
    this.voiceRequest++;this.voicePending=false;
    const call=this.voiceCall;this.voiceCall=undefined;call?.close();
    this.microphone?.getTracks().forEach(track=>track.stop());
    this.microphone=undefined;this.remoteAudio=undefined;
    this.voiceMuted=false;this.voiceStatus="Voice off";
    if(notify)this.send({type:"voice",enabled:false,muted:false});
    this.onChange?.();
  }
  private tryVoiceCall(){
    if(!this.host||!this.connected||!this.microphone||!this.friendVoice||this.voiceCall||!this.peer||!this.connection)return;
    try{
      this.bindVoice(this.peer.call(this.connection.peer,this.microphone,{metadata:{kind:"apex-room-voice"}}));
    }catch{this.voiceStatus="Voice connection failed. Try turning voice off and on.";this.onChange?.()}
  }
  private bindVoice(call:MediaConnection){
    this.voiceCall=call;this.voiceStatus="Connecting voice…";this.onChange?.();
    call.on("stream",stream=>{
      if(this.voiceCall!==call)return;
      this.remoteAudio=stream;this.voiceStatus="Voice connected";this.onChange?.();
    });
    const ended=(error=false)=>{
      if(this.voiceCall!==call)return;
      this.voiceCall=undefined;this.remoteAudio=undefined;
      this.voiceStatus=error?"Voice connection failed. Turn voice off and on.":
        this.friendVoice?"Voice disconnected. Turn voice off and on.":"Waiting for friend to enable voice";
      this.onChange?.();
    };
    call.on("close",()=>ended());
    call.on("error",()=>{ended(true);call.close()});
  }

  nickname=savedNickname();
  status="Offline";
  code="";
  host=false;
  remote?:Position;
  traffic?:{map:RoadMap;phases:number[]};
  trafficReceived=0;
  private lastTraffic=0;
  received=0;
  private worldOffset?:number;
  worldNow(){return (Date.now()+(this.sceneLocked?this.worldOffset??0:0))/1000}
  private motion=new RemoteMotion();
  sampleRemote(now=performance.now()){return this.motion.sample(now)??this.remote}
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
  private approved=false;
  pendingRequest?:string;
  get waitingApproval(){return !this.host&&this.connection?.open===true&&!this.approved}
  get connected(){return this.approved&&this.connection?.open===true}
  get sceneLocked(){return this.connected&&!this.host}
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
      else this.attach(peer.connect("apex-rush-"+this.code,{serialization:"json",reliable:true,metadata:{nickname:this.nickname,kind:"apex-join"}}));
    });
    peer.on("connection",connection=>{
      if(!current()||!host||this.connection){connection.close();return}
      this.attach(connection);
    });
    peer.on("call",call=>{
      if(current()&&this.connected&&call.peer===this.connection?.peer&&call.metadata?.kind==="apex-room-video"){
        this.receiveCamera(call);return;
      }
      // Only accept the current private-room peer, after local consent. The
      // host initiates once both players have enabled their microphones.
      if(!current()||!this.connected||call.peer!==this.connection?.peer||
         call.metadata?.kind!=="apex-room-voice"||!this.microphone||this.host||this.voiceCall){
        call.close();return;
      }
      this.bindVoice(call);
      try{call.answer(this.microphone)}catch{call.close()}
    });
    peer.on("error",error=>{
      if(current()&&!this.connected){this.close();this.update("Connection failed · "+error.type)}
    });
  }
  private activateConnection(connection:DataConnection){
    if(this.connection!==connection||!connection.open||this.approved)return;
    this.approved=true;this.pendingRequest=undefined;
    clearTimeout(this.timeout);
    this.update("Friend connected");
    // Continue pose heartbeats while a browser tab is backgrounded.
    clearInterval(this.poseHeartbeat);
    this.poseHeartbeat=setInterval(()=>{
      if(this.latestPosition&&performance.now()-this.lastSend>=400)
        this.publishPose(this.latestPosition,performance.now()-this.latestPositionAt);
    },500);
  }
  acceptJoin(){
    const connection=this.connection;
    if(!this.host||!this.pendingRequest||!connection?.open||this.approved)return;
    connection.send({type:"join-accepted"});
    this.activateConnection(connection);
  }
  declineJoin(){
    const connection=this.connection;
    if(!this.host||!connection||this.approved)return;
    this.connection=undefined;this.pendingRequest=undefined;clearTimeout(this.timeout);
    if(connection.open)connection.send({type:"join-declined"});
    // Give the reliable data channel time to deliver the decision before closing.
    setTimeout(()=>connection.close(),180);
    this.update("Room ready · Join request declined");
  }
  private attach(connection:DataConnection){
    this.connection=connection;this.approved=false;
    connection.on("open",()=>{
      if(this.connection!==connection)return;
      clearTimeout(this.timeout);
      if(this.host){
        this.pendingRequest=normalizeNickname(connection.metadata?.nickname);
        this.update("Join request pending");
        this.timeout=setTimeout(()=>{if(this.connection===connection&&!this.approved)this.declineJoin()},90000);
      }else{
        this.update("Waiting for host to accept…");
        this.timeout=setTimeout(()=>{
          if(this.connection===connection&&!this.approved){this.close();this.update("Join request timed out")}
        },90000);
      }
    });
    const disconnected=(message:string)=>{
      if(this.connection!==connection)return;
      if(this.host&&!this.approved){
        this.connection=undefined;this.pendingRequest=undefined;clearTimeout(this.timeout);this.update("Room ready · Share code");
      }else{this.close();this.update(message)}
    };
    connection.on("close",()=>disconnected(this.approved?"Friend disconnected":"Join request ended"));
    connection.on("error",()=>disconnected("Connection lost"));
    connection.on("data",message=>{
      if(this.connection!==connection||!message||typeof message!=="object")return;
      const data=message as {type?:string;position?:unknown;id?:string;winner?:string;map?:RoadMap;phases?:number[];
        text?:unknown;gif?:unknown;name?:unknown;enabled?:boolean;muted?:boolean};
      if(!this.approved){
        if(!this.host&&data.type==="join-accepted")this.activateConnection(connection);
        else if(!this.host&&data.type==="join-declined"){this.close();this.update("Host declined your join request")}
        return;
      }
      if(data.type==="chat"&&typeof data.id==="string"&&data.id.length<80){
        const gif=sanitizeGif(data.gif)||undefined;
        const text=sanitizeChat(data.text);
        if(text||gif)this.addMessage({id:data.id,text:text||"[GIF] "+gifLabel(gif!),name:this.remote?.nickname??normalizeNickname(data.name),mine:false,gif});
      }
      if(data.type==="camera"&&typeof data.enabled==="boolean"){
        this.friendCamera=data.enabled;
        if(!data.enabled){
          const call=this.inboundVideo;this.inboundVideo=undefined;call?.close();this.remoteVideo=undefined;
        }
        this.onChange?.();
      }
      if(data.type==="voice"&&typeof data.enabled==="boolean"){
        this.friendVoice=data.enabled;this.friendMuted=!!data.muted;
        if(!data.enabled){
          const call=this.voiceCall;this.voiceCall=undefined;call?.close();
          this.remoteAudio=undefined;
          if(this.microphone)this.voiceStatus="Waiting for friend to enable voice";
        }else this.tryVoiceCall();
        this.onChange?.();
      }
      if(data.type==="pose"&&legalPosition(data.position)){
        const first=!this.remote;
        const mapChanged=first||this.remote?.map!==data.position.map;
        const changed=mapChanged||this.remote?.time!==data.position.time||this.remote?.weather!==data.position.weather;
        this.remote={...data.position,nickname:normalizeNickname(data.position.nickname)};this.received=performance.now();this.motion.push(this.remote,this.received);
        if(this.sceneLocked&&typeof data.position.worldTime==="number"&&Number.isFinite(data.position.worldTime)){const offset=data.position.worldTime-Date.now();this.worldOffset=this.worldOffset===undefined?offset:this.worldOffset*.85+offset*.15}
        const local=this.latestPosition;
        const mismatch=local&&(local.map!==data.position.map||local.time!==data.position.time||local.weather!==data.position.weather);
        if(!this.host&&(changed||mismatch))this.onFollow?.(data.position,mapChanged&&!this.raceId);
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
  private send(data:object){if(this.connected)this.connection!.send(data)}
  private publishPose(position:Position,elapsed=0){
    this.lastSend=performance.now();
    const phase=position.signalPhaseMs===undefined?undefined:signalPhaseMs(position.signalPhaseMs+elapsed);
    const signalOn=phase===undefined?position.signalOn:signalLit(!!position.left,!!position.right,phase);
    this.lastSignal=[position.left,position.right,signalOn].join(",");
    this.send({type:"pose",position:{...position,worldTime:Date.now(),nickname:this.nickname,signalPhaseMs:phase,signalOn}});
  }
  tick(position:Position,race?:Race,drive?:Drive){
    if(!this.connected)return;
    const now=performance.now();
    this.latestPosition=position;this.latestPositionAt=now;
    const signal=[position.left,position.right,position.signalOn].join(",");
    if(now-this.lastSend>=42||signal!==this.lastSignal)this.publishPose(position);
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
    this.pendingRequest=undefined;
    this.disableCamera(false);
    const video=this.inboundVideo;this.inboundVideo=undefined;video?.close();this.remoteVideo=undefined;this.friendCamera=false;
    this.disableVoice(false);this.friendVoice=false;this.friendMuted=false;this.messages=[];this.unread=0;
    this.cancel();this.approved=false;this.generation++;clearTimeout(this.timeout);clearInterval(this.poseHeartbeat);this.latestPosition=undefined;
    const peer=this.peer;this.peer=undefined;this.connection=undefined;
    peer?.destroy();this.remote=undefined;this.motion.clear();this.worldOffset=undefined;this.traffic=undefined;this.code="";this.update("Offline");
  }
}
