import {leatherNormal} from "./CabinFinish";
import * as T from "three";
import {CabinLamp,lightCabin} from "./CabinLamp";
import {drawCockpitDisplay,operateCockpitDisplay} from "./CockpitDisplay";
import {setCabinNeon} from "./CabinNeon";
import type {Controls} from "./DriveScene";
import type {Drive} from "./physics";
import {shadersWarming} from "./ShaderWarmup";

function panel(w:number,h:number){
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mat=new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide});
  return {ctx,map,mat,dispose(){mat.dispose();map.dispose()}};
}

function instrument(x:CanvasRenderingContext2D,c:Controls,s:Drive){
  x.fillStyle="#06090c";x.fillRect(0,0,1024,320);
  x.textAlign="center";
  const rpm=s.rpm;
  x.save();
  if(c.time==="night"){x.shadowColor="#5fcaff";x.shadowBlur=11}
  for(const [cx,max,v,step] of [[163,320,s.speed,40],[861,8,rpm/1000,1]]){
    const y=161,arc=(r:number)=>Math.PI*(.76+1.48*r);
    const dial=x.createRadialGradient(cx,y,20,cx,y,154);
    dial.addColorStop(0,"#141b21");dial.addColorStop(.9,"#05070a");dial.addColorStop(1,"#5f6874");
    x.fillStyle=dial;x.beginPath();x.arc(cx,y,154,0,Math.PI*2);x.fill();
    for(let i=0;i<=40;i++){
      const a=arc(i/40),co=Math.cos(a),si=Math.sin(a),major=i%5===0;
      x.strokeStyle=x.fillStyle=cx>500&&i>33?"#ff3b25":"#ffffff";
      x.lineWidth=major?4:1.8;x.beginPath();x.moveTo(cx+co*142,y+si*142);
      x.lineTo(cx+co*(major?123:134),y+si*(major?123:134));x.stroke();
      if(major){x.font="bold 24px Arial";x.fillText(String(i*step/5),cx+co*101,y+si*101+8)}
    }
    x.font="bold 18px Arial";x.fillStyle="#ededee";x.fillText(cx>500?"×1000 / min":"km/h",cx,249);
    x.strokeStyle="#ff3628";x.lineWidth=6;x.beginPath();x.moveTo(cx,y);x.lineTo(cx+135*Math.cos(arc(v/max)),y+135*Math.sin(arc(v/max)));x.stroke();
    x.fillStyle="#babcc4";x.beginPath();x.arc(cx,y,11,0,2*Math.PI);x.fill();
  }
  x.fillStyle="#e7edf4";x.font="italic bold 33px Arial";x.fillText("AMG",512,53);
  x.font="bold 88px Arial";x.fillText(Math.round(s.speed).toString(),512,159);
  x.font="28px Arial";x.fillText("km/h",512,195);
  x.fillStyle="#263645";x.fillRect(398,207,228,12);
  x.fillStyle=s.fuel<.15?"#ffab2c":"#72dbff";x.fillRect(398,207,228*s.fuel,12);
  x.font="bold 23px Arial";x.fillText("E",378,221);x.fillText("F",646,221);
  x.fillStyle=s.braking?"#ff4747":"#a9deff";x.font="bold 25px Arial";
  x.fillText(s.braking?"BRAKE":"FUEL "+Math.ceil(s.fuel*100)+"%",512,303);
  x.fillStyle="#fff";x.font="bold 36px Arial";x.fillText(!c.engine?"P":s.gear<0?"R":"D"+s.gear,512,268);
  x.fillStyle="#67ff94";if(c.lights)x.fillText("LOW",619,265);
  if(c.signalOn)x.fillText(c.left?"◀":"▶",c.left?378:646,90);
  x.restore();
}

export function mercedesCabin(root:T.Group){
  const screen=panel(1024,576),gauges=panel(1024,320);
  const target=new T.WebGLRenderTarget(768,320);
  const cam=new T.PerspectiveCamera(55,2.4,.1,140);
  const mirror=new T.MeshBasicMaterial({map:target.texture,side:T.DoubleSide});
  const owned=new Set<{dispose():void}>([screen,gauges,target,mirror]);
  const wheel=root.getObjectByName("AmgSteering")!;
  const pivot=new T.Group();pivot.position.set(-.349,.86,-.366);
  root.add(pivot);pivot.attach(wheel);
  const axis=new T.Vector3(0,.25,1).normalize();
  const display=root.getObjectByName("Comand")!;
  // Remap the actual glass rather than placing floating rectangles over the mirrors.
  for(const [id,side] of [["Comand",0],["LeftMirror",-1],["RightMirror",1],["RearMirror",0]] as const){
    root.getObjectByName(id)!.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const g=o.geometry.clone(),pos=g.attributes.position;
      const uv=new T.Float32BufferAttribute(new Float32Array(pos.count*2),2);
      const box=new T.Box3().setFromBufferAttribute(pos);
      const size=box.getSize(new T.Vector3());
      for(let i=0;i<pos.count;i++){
        const u=(pos.getX(i)-box.min.x)/size.x,v=(pos.getY(i)-box.min.y)/size.y;
        const width=side?.42:.6;
        uv.setXY(i,id==="Comand"?u:.5-side*.28+(.5-u)*width,id==="Comand"?v:.51+(v-.5)*(side?.75:.31));
      }
      g.setAttribute("uv",uv);owned.add(g);o.geometry=g;
      o.material=id==="Comand"?screen.mat:mirror;
    });
  }
  const cluster=new T.Mesh(new T.PlaneGeometry(.316,.104),gauges.mat);
  cluster.position.set(-.349,.915,-.553);cluster.rotation.x=-.26;
  root.add(cluster);owned.add(cluster.geometry);
  const strip=new T.MeshBasicMaterial({toneMapped:false});
  owned.add(strip);
  const dash=new T.Group(),doors=new T.Group();root.add(dash,doors);
  function line(group:T.Group,coords:number[][]){
    const path=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p)));
    const tube=new T.TubeGeometry(path,36,.0026,6,false);
    group.add(new T.Mesh(tube,strip));owned.add(tube);
  }
  line(dash,[[.14,.873,-.536],[.29,.87,-.546],[.49,.863,-.542],[.61,.852,-.524]]);
  line(dash,[[-.69,.853,-.53],[-.63,.873,-.54],[-.548,.878,-.544]]);
  for(const side of [-1,1])line(doors,[[side*.653,.835,-.536],[side*.655,.846,-.37],[side*.655,.84,-.14],[side*.656,.82,.13],[side*.652,.8,.36]]);
  const fill=new CabinLamp(0xe5edff,0,1.7,1.5);fill.position.set(0,1.22,.01);root.add(fill);lightCabin(root,[fill]);
  const grain=document.createElement("canvas");grain.width=grain.height=256;
  const ctx=grain.getContext("2d")!,pixels=ctx.createImageData(256,256);
  for(let i=0;i<pixels.data.length;i+=4){
    const v=138+Math.random()*90;pixels.data.set([v,v,v,255],i);
  }
  ctx.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(grain);texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(3,3);texture.anisotropy=8;owned.add(texture);
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
    const name=o.material.name;
    const trim=/^(Material_1049.001|Material_+720|Material__1049|material_52|material_57|Chrome.001|silver|Material_166|material_68)$/.test(name);
    const printed=["Salon_tex","material_62","material_69"].includes(name);
    if(trim||printed){
      const mat=o.material.clone();
      mat.color.set(printed?"#a5aab2":"#50535a");
      mat.emissive.set(0);mat.envMapIntensity=.32;mat.roughness=printed?.54:.32;mat.metalness=printed?.1:.72;
      o.material=mat;owned.add(mat);return;
    }
    if(/^(Leather|material_53|material_66|Material_+1048(\.001)?|Material_1049|Black\.001|15_-_Default|material_63|plastic\.001|wire_176026026)$/.test(name)){
      const mat=new T.MeshPhongMaterial({side:o.material.side,specular:0x020304,shininess:12});
      mat.color.set(name==="Leather"?"#202329":"#22252a");mat.map=texture;if(name==="Leather"){mat.normalMap=leatherNormal();mat.normalScale.set(.34,.34)}
      else{mat.bumpMap=texture;mat.bumpScale=.00018}
      {
        const geom=o.geometry.clone(),pos=geom.attributes.position;
        const uv=new T.Float32BufferAttribute(new Float32Array(pos.count*2),2);
        const p=new T.Vector3();for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);uv.setXY(i,p.x+p.z*.6,p.y+p.z*.41);
        }
        geom.setAttribute("uv",uv);o.geometry=geom;owned.add(geom);
      }
      o.material=mat;owned.add(mat);
    }
  });
  // The badge and spoke surrounds share chrome. Mask the original star and
  // ring in wheel space so illumination follows steering and seat movement.
  const badgeLight={value:0};
  root.updateMatrixWorld(true);
  wheel.traverse(o=>{
    if(!(o instanceof T.Mesh)||o.material.name!=="Chrome.001")return;
    const geometry=o.geometry.clone(),pos=geometry.attributes.position;
    const mask=new T.Float32BufferAttribute(new Float32Array(pos.count),1);
    const v=new T.Vector3();
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
      if(Math.hypot(v.x+.349,v.y-.855)<.042 && v.z>-.391)mask.setX(i,1);
    }
    geometry.setAttribute("badge",mask);o.geometry=geometry;owned.add(geometry);
    const mat=o.material as T.MeshStandardMaterial;
    mat.onBeforeCompile=shader=>{
      shader.uniforms.badgeLight=badgeLight;
      shader.vertexShader="attribute float badge; varying float starMask;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nstarMask=badge;");
      shader.fragmentShader="uniform float badgeLight; varying float starMask;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.48,.84,1.25)*starMask*badgeLight;");
    };
  });
  let next=-1,signal=false;
  return {
    click(obj:T.Object3D,uv:T.Vector2,c:Controls,s:Drive){
      if(obj instanceof T.Mesh&&obj.material===screen.mat)operateCockpitDisplay(c,s,uv.x*1024,(1-uv.y)*336);
    },
    update(c:Controls,s:Drive,t:number,gl:T.WebGLRenderer,scene:T.Scene,inside:boolean){
      pivot.quaternion.setFromAxisAngle(axis,s.renderSteeringWheel);
      badgeLight.value=c.time==="night"?1:0;
      fill.intensity=inside?(c.interior?.65:c.time==="night"?.085:.16):0;
      fill.update();
      setCabinNeon(strip.color,c.neonColor,t);dash.visible=c.dashNeon;doors.visible=c.doorNeon;
      if(t>next||signal!==!!c.signalOn){
        next=t+(inside?.05:.24);signal=!!c.signalOn;
        const x=screen.ctx;
        x.save();x.scale(1,576/336);
        drawCockpitDisplay(x,c,s);x.restore();
        instrument(gauges.ctx,c,s);
        screen.map.needsUpdate=gauges.map.needsUpdate=true;
      }
      if(!inside||!root.parent||shadersWarming())return;
      root.parent.localToWorld(cam.position.set(0,.41,.2));
      root.parent.getWorldQuaternion(cam.quaternion);cam.rotateY(Math.PI);cam.rotateX(-.055);
      const prev=gl.getRenderTarget();
      root.visible=false;
      try{gl.setRenderTarget(target);gl.render(scene,cam)}
      finally{gl.setRenderTarget(prev);root.visible=true}
    },
    dispose(){owned.forEach(x=>x.dispose())}
  };
}
