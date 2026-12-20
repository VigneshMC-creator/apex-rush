import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { use } from "react";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

// Share the parsed geometry across camera changes. Keep draw calls and React
// state out of the download loop, especially on partial mobile connections.
const files = new Map<string, Promise<GLTF>>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const cockpit = "./porsche_911_with_interior.glb";
export const exterior = "./exterior.glb";
export const grille = "./porsche-front-grille.glb";
export const transfer = { bytes: 0, total: 0 };

// Read the GLB header for the decoded file length even on compressed HTTP responses.
async function fetchModel(path:string){
  const res=await fetch(path);
  if(!res.ok)throw Error("Could not load "+path);
  if(!res.body)return loader.parseAsync(await res.arrayBuffer(),"./");
  const reader=res.body.getReader();
  const chunks:Uint8Array[]=[];
  let bytes=0,total=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    chunks.push(value);bytes+=value.byteLength;
    if(!total&&bytes>=12){
      const header=new Uint8Array(12);
      let offset=0;
      for(const chunk of chunks){
        const piece=chunk.subarray(0,12-offset);
        header.set(piece,offset);offset+=piece.length;if(offset===12)break;
      }
      total=new DataView(header.buffer).getUint32(8,true);
    }
    if(path!==grille){transfer.bytes=bytes;transfer.total=total}
  }
  if(total!==bytes)throw Error("Incomplete vehicle file");
  const buffer=new Uint8Array(bytes);
  let offset=0;
  for(const chunk of chunks){buffer.set(chunk,offset);offset+=chunk.length}
  return loader.parseAsync(buffer.buffer,"./");
}

function load(path: string) {
  let file = files.get(path);
  if (!file) {
    file = fetchModel(path).catch(error => {
      if (path !== cockpit) files.delete(path);
      throw error;
    });
    files.set(path, file);
  }
  return file;
}
export function usePorscheFile(path: string) {
  return use(load(path));
}
export function prepareCabin() {
  return load(cockpit).catch(error=>{ files.delete(cockpit); throw error; });
}
export function prepareExterior() {
  return Promise.all([load(exterior), load(grille)]);
}
