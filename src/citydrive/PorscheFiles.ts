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

function load(path: string) {
  let file = files.get(path);
  if (!file) {
    file = loader.loadAsync(path, event => {
      if (path === cockpit || path === exterior) {
        transfer.bytes = event.loaded;
        transfer.total = event.total;
      }
    }).catch(error => {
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
