import {startAsset,downloadedAsset,finishAsset,failAsset} from "./AssetProgress";
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { use } from "react";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Mesh, Texture } from "three";
import { cabinPath, porscheCabin } from "./CabinLayout";
import type { Car } from "./physics";

// Share the parsed geometry across camera changes. Keep draw calls and React
// state out of the download loop, especially on partial mobile connections.
const files = new Map<string, Promise<GLTF>>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export { cabinPath };
export const cockpit = porscheCabin;
export const exterior = "./exterior.glb";
export const grille = "./porsche-front-grille.glb";


// Read the GLB header for the decoded file length even on compressed HTTP responses.
async function fetchModel(path:string){
  const res=await fetch(path);
  if(!res.ok)throw Error("Could not load "+path);
  if(!res.body){
    const buffer=await res.arrayBuffer();
    downloadedAsset(path,buffer.byteLength,buffer.byteLength);
    return loader.parseAsync(buffer,"./");
  }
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
    downloadedAsset(path,bytes,total);
  }
  // Static hosting limits individual files to 25 MiB. The normal GLB header
  // still describes its full length; fetch the continuation only when needed.
  if(path===cockpit&&total>bytes){
    const tail=await fetch(path+".tail");
    if(!tail.ok)throw Error("Could not load vehicle continuation");
    const rest=new Uint8Array(await tail.arrayBuffer());
    chunks.push(rest);bytes+=rest.length;downloadedAsset(path,bytes,total);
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
    startAsset(path);
    file = fetchModel(path).then(model=>{
      model.scene.traverse(object=>{
        if (!(object instanceof Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) for (const value of Object.values(material)) {
          if (value instanceof Texture && value.anisotropy < 16) {
            value.anisotropy = 16;
            value.needsUpdate = true;
          }
        }
      });
      // React reads these two fields. Without them even a loaded file suspends
      // for a moment, which takes the whole scene down and rebuilds it.
      Object.assign(file!,{status:"fulfilled",value:model});
      loaded.add(path);finishAsset(path);return model;
    }).catch(error=>{
      failAsset(path);
      files.delete(path);
      throw error;
    });
    files.set(path, file);
  }
  return file;
}
export function usePorscheFile(path: string) {
  return use(load(path));
}
const loaded = new Set<string>();
/** True once a model is here and unpacked, so that showing it never waits. */
export const modelReady = (path: string) => loaded.has(path);
export function prepareCabin(car: Car) {
  const path = cabinPath(car);
  return path ? load(path) : Promise.resolve(undefined);
}
export function prepareExterior() {
  return Promise.all([load(exterior), load(grille)]);
}
