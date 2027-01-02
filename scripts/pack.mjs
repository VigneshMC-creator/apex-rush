import { sealWorker } from "./fingerprints.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import assert from "node:assert/strict";

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const ext = "EXT_meshopt_compression";
// The wheel rig addresses exact face ranges. Never reorder, weld or quantize.
for (const name of ["porsche_911_with_interior.glb", "exterior.glb"]) {
  const source = readFileSync("public/" + name);
  const end = 20 + source.readUInt32LE(12);
  const json = JSON.parse(source.subarray(20, end));
  const bin = source.subarray(end + 8);
  const blocks = [];
  let offset = 0;
  for (const [i,view] of json.bufferViews.entries()) {
    const data = bin.subarray(view.byteOffset, view.byteOffset + view.byteLength);
    let bytes = data;
    if (view.target === 34962 || view.target === 34963) {
      const mode = view.target === 34962 ? "ATTRIBUTES" : "INDICES";
      if (mode === "INDICES") assert(json.accessors.every(a=>a.bufferView!==i || a.componentType===5125));
      const stride = view.byteStride || 4;
      const count = data.length / stride;
      bytes = MeshoptEncoder.encodeGltfBuffer(data,count,stride,mode);
      const check = Buffer.alloc(data.length);
      MeshoptDecoder.decodeGltfBuffer(check,count,stride,bytes,mode);
      assert(data.equals(check), "Geometry changed in " + name);
      view.buffer = 1;
      view.extensions = {[ext]:{buffer:0,byteOffset:offset,byteLength:bytes.length,byteStride:stride,count,mode}};
    } else view.byteOffset = offset;
    const padding = (-bytes.length) & 3;
    blocks.push(bytes, Buffer.alloc(padding));
    offset += bytes.length + padding;
  }
  json.buffers = [{byteLength:offset},{byteLength:bin.length,extensions:{[ext]:{fallback:true}}}];
  json.extensionsUsed.push(ext);
  json.extensionsRequired = [...(json.extensionsRequired || []),ext];
  const raw = Buffer.from(JSON.stringify(json));
  const metadata = Buffer.concat([raw,Buffer.alloc((-raw.length)&3,32)]);
  const header = Buffer.from(source.subarray(0,20));
  header.writeUInt32LE(28 + metadata.length + offset,8);
  header.writeUInt32LE(metadata.length,12);
  const body = Buffer.alloc(8);
  body.writeUInt32LE(offset);
  body.write("BIN",4);
  const packed=Buffer.concat([header,metadata,body,...blocks]);
  if(packed.length>25*1024*1024){
    const cutoff=20*1024*1024;
    writeFileSync("dist/"+name,packed.subarray(0,cutoff));
    writeFileSync("dist/"+name+".tail",packed.subarray(cutoff));
  }else writeFileSync("dist/"+name,packed);
  console.log(name,source.length,"->",header.readUInt32LE(8));
}
// The files are in their final form only now.
const sealed = sealWorker("dist"); if (sealed) console.log("fingerprints of", Object.keys(sealed.files).length, "files, release", sealed.release);
