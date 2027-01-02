import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { usePorscheFile } from "./PorscheFiles";
import * as T from "three";
import {
  frontWheelAngle,
  tireContactHeight,
  vehicleSpecs,
  type Drive,
  type GarageCar,
} from "./physics";

import { outside, useShadow } from "./Vehicles";
import { smoothPaintSeams,automotivePaint, exteriorGlass, paintDetail, rubberDetail, scratchFinish, setPaint } from "./VehicleFinish";
import { createVehicleReflection, mirrorCoat } from "./VehicleReflection";
import { bodyFiller } from "./BodyFiller";
import type { Controls } from "./DriveScene";
import {mercedesCabin} from "./MercedesCabin";
import {isModern,prepareModernCar} from "./ModernCar";
import {hasOwnCabin} from "./OwnCabin";
import {customWheels,sortWheel} from "./CustomWheels";
import {originalWheels} from "./WheelSets";

function prepareCar(scene: T.Group, id: GarageCar) {
  if(isModern(id))return prepareModernCar(scene,id);
  const scratches=scratchFinish();
  const root = scene.clone(true);
  root.name = id;
  root.updateMatrixWorld(true);
  const indicator={value:0};
  const bmwLight={value:new T.Vector2()};
  const bmwPaint={value:new T.Color("#080a10").multiplyScalar(2.5)};
  if(id==="amg"){
    for(let i=0;i<4;i++){
      const wheel=root.getObjectByName("wheel_"+i)!;
      const center=new T.Box3().setFromObject(wheel,true).getCenter(new T.Vector3());
      const axle=new T.Group(),spin=new T.Group();
      axle.name="axle_"+i;spin.name="spin_"+i;
      axle.position.copy(center);axle.userData.radius=.325;
      root.add(axle);axle.add(spin);spin.attach(wheel);
    }
  }
  const wheels = Array.from({ length: 4 }, (_, index) => {
    const axle = root.getObjectByName("axle_" + index);
    const spin = axle?.getObjectByName("spin_" + index);
    const radius = axle?.userData.radius;
    if (!axle || !spin || typeof radius !== "number" || radius <= 0)
      throw new Error("Incomplete wheel rig for " + id);
    return { axle, spin, radius, height: axle.position.y, front: index < 2 };
  });
  const lamps: { material: T.MeshStandardMaterial; rear: boolean; dim?: number }[] = [];
  const glazing: { mesh: T.Mesh; cabin: T.MeshStandardMaterial; tinted: T.MeshStandardMaterial }[] = [];
  const owned = new Set<T.Material | T.BufferGeometry>();
  const finishes = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  const wheelMeshes = new Set<T.Object3D>();
  for (const wheel of wheels) {
    wheel.spin.traverse((object) => {
      if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return;
      wheelMeshes.add(object);
      if(id==="amg"&&object.material.name==="rims"){
        const alloy=object.material.clone();alloy.color.set("#68707a");alloy.metalness=.8;alloy.roughness=.26;
        object.material=alloy;owned.add(alloy);return;
      }
      if(id==="amg"&&!object.material.name.startsWith("tread"))return;
      object.material = rubberDetail(object.material, object, wheel.spin, wheel.radius);
      owned.add(object.material);
    });
  }
  root.traverse((object) => {
    if (!(object instanceof T.Mesh) || wheelMeshes.has(object)) return;
    const original = object.material;
    if (!(original instanceof T.MeshStandardMaterial)) return;
    for (const map of [original.map, original.normalMap, original.roughnessMap]) {
      if (map && map.anisotropy < 8) {
        map.anisotropy = 8;
        map.needsUpdate = true;
      }
    }
    object.castShadow = !original.transparent;
    object.receiveShadow = !original.transparent;
    if (id==="bmw-e30" && original.name==="Glass") {
      const tinted = exteriorGlass(original);
      owned.add(tinted);
      object.material = tinted;
      glazing.push({mesh:object,cabin:original,tinted});
    } else if(id==="amg" && ["Leather","Material_1908","red_speed","red_speed_77"].includes(original.name)){
      const leather=original.clone();
      leather.color.set("#272627");leather.metalness=0;leather.roughness=.69;
      leather.emissive.set(0);
      object.material=leather;owned.add(leather);
    } else if (id==="amg"&&/glass/i.test(original.name)){
      const pane=original.clone();
      pane.transparent=true;pane.depthWrite=false;
      pane.opacity=original.name==="r_glass"?.33:original.name==="d_glass"?.15:.35;
      if(original.name==="r_glass"){
        pane.emissive.set("#ff1004");lamps.push({material:pane,rear:true});
      }
      if(original.name==="d_glass"){
        pane.emissive.set("#daebff");lamps.push({material:pane,rear:false});
      }
      if(original.name==="glass"||original.name==="glass.001"){
        pane.color.set("#24384a");pane.opacity=.48;
      }
      // Transform quantized GLB vertices into vehicle space before masking
      // the outer band of each lens. No detached sprites or extra light slots.
      if(original.name==="r_glass"||original.name==="d_glass"||original.name==="glass"){
        const toCar={value:object.matrixWorld.clone()};
        pane.onBeforeCompile=shader=>{
          shader.uniforms.turnSide=indicator;
          shader.uniforms.toCar=toCar;
          shader.vertexShader="uniform mat4 toCar; varying vec3 lensPoint;\n"+shader.vertexShader.replace(
            "#include <begin_vertex>","#include <begin_vertex>\nlensPoint=(toCar*vec4(position,1.)).xyz;");
          shader.fragmentShader="uniform float turnSide; varying vec3 lensPoint;\n"+shader.fragmentShader.replace(
            "#include <opaque_fragment>",`
            float side=lensPoint.x*turnSide;
            bool tail=lensPoint.z>1.8 && side>.49 && lensPoint.y>.738 && lensPoint.y<.785;
            bool front=lensPoint.z< -1.7 && side>.52 && lensPoint.y>.659 && lensPoint.y<.705;
            bool mirror=side>.858 && lensPoint.y>.96 && lensPoint.y<1.05 && lensPoint.z<-.485 && lensPoint.z>-.68;
            // The door windows share the headlight lenses' glass, but must not glow.
            if(abs(lensPoint.z)<1.2)outgoingLight-=totalEmissiveRadiance;
            if(front||tail||mirror){
              outgoingLight=vec3(4.,.62,.008);
              diffuseColor.a=1.;
            }
            #include <opaque_fragment>`);
        };
      }
      pane.roughness=.085;pane.metalness=.16;
      object.material=pane;owned.add(pane);
    } else if (/^body$/i.test(original.name)) {
      smoothPaintSeams(object.geometry);
      let finish = finishes.get(original);
      if (!finish) {
        finish = automotivePaint(original);
        // Recolor neutral paint only. Keep the baked badges, lamps, trim and plate.
        if(id==="amg"){
          finish.map=null;
          finish.vertexColors=false;
        }else finish.onBeforeCompile=shader=>{
          shader.uniforms.bmwLight=bmwLight;shader.uniforms.bmwPaint=bmwPaint;
          shader.vertexShader="varying vec3 localPanel;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nlocalPanel=position;");
          shader.fragmentShader="uniform vec2 bmwLight; uniform vec3 bmwPaint; varying vec3 localPanel;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
            float hi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
            float lo=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
            float paint=smoothstep(.04,.28,lo)*(1.-smoothstep(.10,.32,hi-lo));
            if(abs(localPanel.x)<.122 && ((localPanel.z>.92 && localPanel.y<-.016 && localPanel.y>-.079) ||
              (localPanel.z<-.97 && localPanel.y<-.139 && localPanel.y>-.211)))paint=0.;
            diffuseColor.rgb=mix(diffuseColor.rgb,bmwPaint*(.42+hi),paint);
          `).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
            // Illuminate the existing E30 lens pixels, in chassis space.
            vec3 p=localPanel*2.15961+vec3(.00033,.75033,-.00039);
            p.x=abs(p.x);
            float lens=min(length(p.xy-vec2(.425,.61)),length(p.xy-vec2(.60,.607)));
            if(p.z< -1.935 && lens<.075){
              totalEmissiveRadiance+=vec3(1.,.93,.79)*bmwLight.x*(.52+.42*smoothstep(.052,.07,lens));
            }
            if(p.z>2.01 && p.x>.321 && p.x<.706 && p.y>.588 && p.y<.718){
              float stripe=step(.004,mod(p.y,.023))*step(.006,mod(p.x-.31,.09));
              totalEmissiveRadiance+=vec3(1.,.018,.004)*bmwLight.y*(.22+.72*stripe);
            }
          `);
        };
        finish.roughness=.24;
        finish.metalness=id==="amg"?.58:.5;
        if(finish instanceof T.MeshPhysicalMaterial && id==="amg"){
          finish.clearcoatRoughness=.018;
          finish.roughness=.22;
          finish.envMapIntensity=1.92;
        }
        paintDetail(finish);
        scratches.apply(finish);
        finishes.set(original, finish);
        owned.add(finish);
      }
      object.material = finish;
    } else if (
      /^(Front_headlights|Rear_headlights|break_lights\.|tail_lights|run_lights)/i.test(
        original.name,
      )
    ) {
      const material = original.clone();
      material.emissiveMap=null;
      const rear = !original.name.startsWith("Front_headlights");
      material.emissive.set(rear ? "#e91916" : "#ddefef");
      object.material = material;
      owned.add(material);
      lamps.push({ material, rear });
    }
  });
  if(id==="bmw-e30"){
    const panel=finishes.values().next().value;
    if(panel)for(const {tinted} of glazing)tinted.onBeforeCompile=panel.onBeforeCompile;
  }
  if(id==="bmw-e30"){
    const filler=bodyFiller(root,wheels.map(w=>({position:w.axle.position.clone(),radius:w.radius})),"x",mesh=>wheelMeshes.has(mesh));
    if(filler){root.add(filler.mesh);owned.add(filler.geometry);owned.add(filler.material)}
  }
  const reflective = [...finishes.values(), ...glazing.map(({ tinted }) => tinted)];
  const cabin=id==="amg"?mercedesCabin(root):null;
  return { root,cabin,hideInside:[] as T.Object3D[],livery:{value:new T.Color()}, wheels,finishes,scratches,indicator,bmwLight,bmwPaint, lamps, glazing, owned, reflective };
}

export function PlayerVehicle({
  id,
  controls,
  sim, remote=false,
}: {
  remote?:boolean;
  id: GarageCar;
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const { scene } = usePorscheFile(`./garage/${id}.glb`);
  const car = useMemo(() => { const made = prepareCar(scene, id); for (const m of new Set(made.reflective)) mirrorCoat(m);
    // The whole car reads the same live picture, which is both truer and cheaper.
    if (!remote) made.root.traverse(o => { if (o instanceof T.Mesh) for (const m of [o.material].flat()) if (m instanceof T.MeshStandardMaterial) mirrorCoat(m); });
    // New wheels are fitted to the hub, at the size of the ones they replace.
    made.root.updateMatrixWorld(true);
    const own = made.wheels.map(w => sortWheel(w.spin)), size = new T.Vector3(), box = new T.Box3(), hub = new T.Vector3();
    const custom = customWheels(made.wheels.map((w, i) => {
      const units = w.spin.getWorldScale(size).x;box.makeEmpty();
      for (const o of own[i].tyre.length ? own[i].tyre : own[i].rim) box.expandByObject(o);
      return { spin: w.spin, radius: w.radius, axis: "x" as const, side: Math.sign(w.spin.getWorldPosition(hub).x), width: T.MathUtils.clamp(box.getSize(size).x, .16, .42), units };
    }), own);
    const calipers = new Map<T.MeshStandardMaterial, T.Color>();
    made.root.traverse(o => { if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && /^(caliper|tex_caliper|tex_brembo|brakes?)$/i.test(o.material.name)) calipers.set(o.material, o.material.color.clone()); });
    return { ...made, custom, calipers }; }, [scene, id, remote]);
  const contact = useMemo(() => new T.Vector3(), []);
  const up = useMemo(() => new T.Vector3(), []);
  const shadow = useShadow();
  const shade = useRef<T.Mesh>(null);
  const reflection = useMemo(()=>remote?null:createVehicleReflection(), [remote]);
  useEffect(() => ()=>reflection?.dispose(), [reflection]);
  useEffect(
    () => () => {
      car.cabin?.dispose();
      car.custom.dispose();
      for (const material of car.owned) material.dispose();
    },
    [car],
  );
  useFrame(({ gl, scene, clock }) => {
    const drive = sim.current;
    const mode = controls.current.mode;
    const exterior = outside(mode);
    const lights=controls.current.lights;
    car.indicator.value=controls.current.signalOn?(controls.current.left?-1:1):0;
    car.bmwPaint.value.set(controls.current.paint["bmw-e30"]).multiplyScalar(2.5);
    car.bmwLight.value.set(lights?4:0,drive.braking?5:lights?1.45:.085);
    car.root.visible = exterior || ((id==="amg"||hasOwnCabin(id)) && (mode==="wide"||mode==="cockpit"));
    for(const part of car.hideInside)part.visible=exterior;
    car.livery.value.set(controls.current.paint[id]);
    if (shade.current) shade.current.visible = remote && exterior;
    if (!car.root.visible) return;
    const set = controls.current.wheels?.[id] ?? originalWheels;
    car.custom.apply(set, controls.current.paint[id]);
    for (const [material, own] of car.calipers) if (set.caliper) material.color.set(set.caliper); else material.color.copy(own);
    if(id!=="bmw-e30")for(const finish of car.finishes.values())
      setPaint(finish,controls.current.paint[id],.56);
    for (const { mesh, cabin, tinted } of car.glazing)
      mesh.material = tinted;
    car.root.updateWorldMatrix(true, false);
    car.scratches.update(car.root,drive.scratches,drive.dirt,drive.wetness,drive.speed);
    car.cabin?.update(controls.current,drive,clock.elapsedTime,gl,scene,!exterior);
    up.setFromMatrixColumn(car.root.matrixWorld, 1).normalize();
    for (const { axle, spin, radius, height, front } of car.wheels) {
      const offset = axle.position.x;
      axle.rotation.y = front ? frontWheelAngle(drive.renderSteer, vehicleSpecs[id].wheelbase, offset) : 0;
      spin.rotation.x = (-drive.wheelTravel(offset, !front) / radius) % (2 * Math.PI);
      contact.copy(axle.position);
      contact.y = height;
      contact.applyMatrix4(car.root.matrixWorld);
      const ground = tireContactHeight(
        drive.map,
        contact.x,
        contact.z,
        drive.yaw + axle.rotation.y,
        drive.rideHeight,
      );
      axle.position.y =
        height + T.MathUtils.clamp((ground + radius - contact.y) / Math.max(up.y, 0.8), -0.16, 0.16);
    }
    // The lamp glass of this model is far darker than that of the others.
    const darkLens = id === "bmw-m4" ? 3 : 1;
    for (const { material, rear, dim=1 } of car.lamps)
      // Tail lamps must be plain to see at night on every car, and clearly brighter under braking.
      material.emissiveIntensity = rear
        ? Math.max(dim, .5) * darkLens * (drive.braking ? 8.5 : controls.current.lights ? (dim < .8 ? 6 : 4.4) : .09)
        : dim * Number(controls.current.lights) * 3.4;
    // From the driver's seat the mirrors look into the same live picture.
    if ((exterior || hasOwnCabin(id)) && shade.current)
      reflection?.update(gl, scene, clock.elapsedTime, controls.current, car.root, shade.current, car.reflective, vehicleSpecs[id].height);
  });
  const { halfWidth, halfLength } = vehicleSpecs[id];
  return (
    <>
      <mesh ref={shade} position={[0, -0.688, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[halfWidth * 2.8, halfLength * 2.38]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>

      <primitive onClick={(e:import("@react-three/fiber").ThreeEvent<MouseEvent>)=>{
        if(e.uv&&e.delta<5&&["cockpit","wide"].includes(controls.current.mode))
          car.cabin?.click(e.object,e.uv,controls.current,sim.current);
      }} object={car.root} position={[0, -0.72, 0]} dispose={null} />
    </>
  );
}
