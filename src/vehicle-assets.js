import * as T from 'three';
export function detailVehicle(g,body){
 const dark=new T.MeshStandardMaterial({color:0x11151a,roughness:.42,metalness:.4});
 const chrome=new T.MeshStandardMaterial({color:0xaab4bf,metalness:.9,roughness:.2});
 const add=(geo,mat,x,y,z)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;g.add(m);return m};
 add(new T.BoxGeometry(1.85,.12,.48),dark,0,.32,-1.96);
 add(new T.BoxGeometry(1.78,.16,.35),dark,0,.35,1.98);
 for(const side of [-1,1]){
 add(new T.BoxGeometry(.13,.16,2.55),dark,side*.94,.33,0);
 add(new T.BoxGeometry(.38,.12,.24),body,side*1.03,1.05,-.55);
 add(new T.BoxGeometry(.29,.08,.025),chrome,side*1.04,1.05,-.42);
 const exhaust=add(new T.CylinderGeometry(.095,.095,.28,24),chrome,side*.65,.35,2.08);exhaust.rotation.x=Math.PI/2;
 const hole=add(new T.CircleGeometry(.071,24),dark,side*.65,.35,2.225);
 for(let i=0;i<5;i++)add(new T.BoxGeometry(.035,.025,.38),dark,side*(.42+i*.075),.87,-1.32);
 }
 for(let i=0;i<13;i++)add(new T.BoxGeometry(.035,.22,.035),chrome,(i-6)*.105,.52,-2.19);
 for(let i=0;i<5;i++)add(new T.BoxGeometry(.035,.15,.33),dark,(i-2)*.27,.29,2.02);
}
export function detailWheel(pivot){
 const alloy=new T.MeshStandardMaterial({color:0xbac2c8,metalness:.85,roughness:.24});
 const brake=new T.MeshStandardMaterial({color:0x9b2020,roughness:.45});
 const rotor=new T.Mesh(new T.CylinderGeometry(.21,.21,.025,32),alloy);rotor.rotation.z=Math.PI/2;pivot.add(rotor);
 const caliper=new T.Mesh(new T.BoxGeometry(.08,.13,.08),brake);caliper.position.set(0,.16,.1);pivot.add(caliper);
}
