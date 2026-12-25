/** A second way for the phone and the game to talk, for networks that do not let
 * two devices reach each other directly. It speaks just enough MQTT over a secure
 * web socket to pass short messages through a public message service. Only the
 * wheel's angle and pedals travel, signed with the pairing code, which itself is
 * never sent. */
const brokers=["wss://broker.emqx.io:8084/mqtt","wss://broker.hivemq.com:8884/mqtt"] as const;
const encoder=new TextEncoder(),decoder=new TextDecoder();
const text=(s:string)=>{const b=encoder.encode(s);return [b.length>>8,b.length&255,...b]};
/** One MQTT packet: its type, the length in groups of seven bits, then the body. */
export function packet(type:number,body:number[]|Uint8Array){
  const size:number[]=[];let n=body.length;do{let d=n%128;n=n>>7;if(n)d|=128;size.push(d)}while(n);
  const out=new Uint8Array(1+size.length+body.length);out[0]=type;out.set(size,1);out.set(body,1+size.length);return out;
}
/** Splits received bytes into packets and returns what is left over. */
export function packets(bytes:Uint8Array,each:(type:number,body:Uint8Array)=>void){
  let at=0;
  while(at+2<=bytes.length){
    let n=0,shift=0,i=at+1,done=false;while(i<bytes.length&&shift<28){const d=bytes[i++];n|=(d&127)<<shift;shift+=7;if(!(d&128)){done=true;break}}
    if(!done||i+n>bytes.length)break;each(bytes[at],bytes.subarray(i,i+n));at=i+n;
  }
  return bytes.slice(at);
}
async function digest(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(s))),b=>b.toString(16).padStart(2,"0")).join("")}
/** A short keyed checksum (FNV-1a), fast enough for every steering message. */
export function seal(key:string,body:string){let h=2166136261>>>0,g=5381;for(const c of key+"|"+body+"|"+key){const v=c.charCodeAt(0);h=Math.imul(h^v,16777619)>>>0;g=(Math.imul(g,33)^v)>>>0}return (h.toString(36)+g.toString(36)).slice(0,12)}

export type RelaySide="game"|"phone";
export class Relay{
  open=false;
  onMessage?:(data:unknown)=>void;onOpen?:()=>void;
  private sockets:{ws:WebSocket;ready:boolean;rest:Uint8Array}[]=[];private topic="";private key="";private timer=0;private ended=false;private order=0;private seen=0;private best=-1;
  private side:RelaySide;private code:string;
  constructor(side:RelaySide,code:string){this.side=side;this.code=code;void this.begin()}
  private async begin(){
    const id=await digest("apex-wheel-room/"+this.code);this.key=await digest("apex-wheel-key/"+this.code);this.topic="apexwheel/"+id.slice(0,32);if(this.ended)return;
    brokers.forEach((url,index)=>{
      let ws:WebSocket;try{ws=new WebSocket(url,"mqtt")}catch{return}
      ws.binaryType="arraybuffer";const s={ws,ready:false,rest:new Uint8Array(0)};this.sockets[index]=s;
      ws.onopen=()=>ws.send(packet(0x10,[...text("MQTT"),4,2,0,40,...text("apex"+Math.random().toString(36).slice(2,14))]));
      ws.onmessage=e=>{
        const got=new Uint8Array(e.data as ArrayBuffer),all=new Uint8Array(s.rest.length+got.length);all.set(s.rest);all.set(got,s.rest.length);
        s.rest=packets(all,(type,body)=>{
          if(type>>4===2&&body[1]===0)ws.send(packet(0x82,[0,1,...text(this.topic+(this.side==="game"?"/g":"/p")),0]));
          else if(type>>4===9){s.ready=true;if(!this.open){this.open=true;this.onOpen?.()}}
          else if(type>>4===3){const n=body[0]<<8|body[1];this.receive(decoder.decode(body.subarray(2+n)),index)}
        });
      };
      ws.onclose=()=>{s.ready=false;this.open=this.sockets.some(q=>q?.ready)};
    });
    this.timer=window.setInterval(()=>{for(const s of this.sockets)if(s?.ready)s.ws.send(packet(0xc0,[]))},25000);
  }
  private receive(raw:string,index:number){
    try{
      const m=JSON.parse(raw) as {o:number;s:string;d:string};
      // Wrong seal, or older than something already used: not for us.
      if(typeof m.d!=="string"||m.s!==seal(this.key,m.o+m.d)||m.o<=this.seen&&this.seen-m.o<1e6)return;
      this.seen=m.o;this.best=index;this.onMessage?.(JSON.parse(m.d));
    }catch{/* Someone else's message. */}
  }
  send(data:unknown){
    const d=JSON.stringify(data),o=Math.max(this.order+1,Date.now()%1e12);this.order=o;
    const body=[...text(this.topic+(this.side==="game"?"/p":"/g")),...encoder.encode(JSON.stringify({o,s:seal(this.key,o+d),d}))],message=packet(0x30,body);
    // Until an answer shows which service is quickest, use them all.
    this.sockets.forEach((s,i)=>{if(s?.ready&&(this.best<0||i===this.best))s.ws.send(message)});
  }
  close(){this.ended=true;clearInterval(this.timer);for(const s of this.sockets)try{s?.ws.close()}catch{/* Already gone. */}this.sockets=[];this.open=false}
}
