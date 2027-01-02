import * as T from "three";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type {FleetModel} from "./FleetCars";

type Piece={v:number;i:number;at:number;vb:number;ib:number};
type Entry={id:FleetModel;near:Piece;far:Piece;roll:Piece};
export type FleetShapes=Map<FleetModel,{near:T.BufferGeometry;far:T.BufferGeometry;roll:T.BufferGeometry}>;
let waiting:Promise<FleetShapes>|undefined;
/** Real cars for traffic, light enough to draw dozens of them: one file for all. */
export function loadFleet(){
  return waiting??=(async()=>{
    const answer=await fetch("./fleet.bin");if(!answer.ok)throw new Error("fleet.bin "+answer.status);
    const data=new Uint8Array(await answer.arrayBuffer()),head=new DataView(data.buffer),length=head.getUint32(4,true);if(head.getUint32(0,true)!==0x46454c47)throw new Error("Not a fleet file");
    const list=JSON.parse(new TextDecoder().decode(data.subarray(8,8+length))) as Entry[],base=8+length;await MeshoptDecoder.ready;
    const shape=(p:Piece)=>{
      const raw=new Uint8Array(p.v*16),index=new Uint32Array(p.i);MeshoptDecoder.decodeVertexBuffer(raw,p.v,16,data.subarray(base+p.at,base+p.at+p.vb));MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),p.i,4,data.subarray(base+p.at+p.vb,base+p.at+p.vb+p.ib));
      const view=new DataView(raw.buffer),position=new Float32Array(p.v*3),normal=new Float32Array(p.v*3),kind=new Float32Array(p.v);
      for(let k=0;k<p.v;k++){const o=k*16;for(let c=0;c<3;c++){position[k*3+c]=view.getInt16(o+c*2,true)/2000;normal[k*3+c]=view.getInt16(o+6+c*2,true)/32767}kind[k]=view.getUint8(o+12)}
      const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(position,3));g.setAttribute("normal",new T.BufferAttribute(normal,3));g.setAttribute("kind",new T.BufferAttribute(kind,1));
      g.setIndex(new T.BufferAttribute(p.v<65536?Uint16Array.from(index):index,1));g.computeBoundingSphere();return g;
    };
    return new Map(list.map(e=>[e.id,{near:shape(e.near),far:shape(e.far),roll:shape(e.roll)}]));
  })().catch(error=>{waiting=undefined;throw error});
}
