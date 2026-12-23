import * as T from "three";
import {Shape} from "./FleetModels";

type P3=[number,number,number];
const {cos,max,min,PI,sin}=Math;
/** Half the width of the steering wheel, to the middle of its rim. */
const rim=.182;
/** Gloved hands and forearms. Everything is laid out in the wheel's own frame:
 * `side` to the driver's right, `up` along the wheel's face, `out` towards the
 * driver. */
export function createHands(hub:T.Vector3,axis:T.Vector3,right:T.Vector3){
  const up=new T.Vector3().crossVectors(axis,right).normalize(),group=new T.Group(),owned:{dispose():void}[]=[];group.name="Driver hands";
  const leather=new T.MeshStandardMaterial({color:"#2a2522",roughness:.62,metalness:.04}),panel=new T.MeshStandardMaterial({color:"#8a6a45",roughness:.70,metalness:.02}),cloth=new T.MeshStandardMaterial({color:"#15181d",roughness:.92});
  owned.push(leather,panel,cloth);
  // One right hand gripping a rim that runs along y, seen from +z. x is outwards.
  const make=(build:(s:Shape)=>void,m:T.Material)=>{const s=new Shape();build(s);const g=s.geometry();g.deleteAttribute("kind");owned.push(g);return new T.Mesh(g,m)};
  const fist=()=>{
    const hand=new T.Group();
    hand.add(make(s=>{
      s.ball(.020,-.004,.010,.030,.044,.026,0,14);
      // Four fingers curl over the rim and close behind it.
      for(let i=0;i<4;i++){
        const y=.031-i*.0205,r=.0098-abs(i-1.2)*.0007,k:P3=[.030,y,.026],m:P3=[-.004,y+.001,.034],e:P3=[-.022,y+.001,.012],t:P3=[-.017,y,-.010];
        s.tube(k,m,r*1.05,r,0,9);s.ball(...m,r,r,r,0,8);s.tube(m,e,r,r*.95,0,9);s.ball(...e,r*.95,r*.95,r*.95,0,8);s.tube(e,t,r*.95,r*.8,0,8);
      }
      // The thumb lies along the rim.
      s.tube([.022,.020,.022],[.004,.047,.027],.0115,.0105,0,9);s.ball(.004,.047,.027,.0105,.0105,.0105,0,8);s.tube([.004,.047,.027],[-.006,.068,.018],.0105,.0085,0,9);s.ball(-.006,.068,.018,.0085,.0085,.0085,0,8);
      s.tube([.036,-.014,.008],[.066,-.034,.004],.026,.029,0,12);
    },leather));
    hand.add(make(s=>{for(let i=0;i<4;i++)s.ball(.031,.031-i*.0205,.0305,.0092,.0082,.0062,0,8);s.ball(.026,-.002,.0325,.017,.030,.0065,0,10)},panel));
    return hand;
  };
  const arm=()=>{const g=make(s=>{s.tube([0,0,0],[0,1,0],.036,.056,0,14)},cloth),cuff=make(s=>{s.tube([0,-.035,0],[0,.055,0],.033,.038,0,14)},leather);return {g,cuff}};
  const sides=[1,-1].map(m=>{
    const hand=fist();hand.scale.x=1;const {g,cuff}=arm();group.add(hand,g,cuff);
    // Elbows rest low and wide, a forearm's length behind the wheel.
    const elbow=hub.clone().addScaledVector(right,m*.265).addScaledVector(axis,.31).addScaledVector(up,-.20);
    return {m,hand,sleeve:g,cuff,elbow};
  });
  const at=new T.Vector3(),radial=new T.Vector3(),along=new T.Vector3(),wrist=new T.Vector3(),way=new T.Vector3(),basis=new T.Matrix4(),y=new T.Vector3(0,1,0),out=axis.clone().normalize();
  let hold=0;
  return {
    group,
    update(turn:number,dt:number){
      // Hands go with the wheel until the arms would cross, then it slips through.
      const goal=max(-1.35,min(1.35,turn));hold+=(goal-hold)*(1-Math.exp(-30*min(dt,.05)));
      for(const {m,hand,sleeve,cuff,elbow} of sides){
        const a=(m>0?.10:PI-.10)+hold;
        radial.copy(right).multiplyScalar(cos(a)).addScaledVector(up,sin(a));
        along.crossVectors(out,radial).multiplyScalar(m);
        at.copy(hub).addScaledVector(radial,rim).addScaledVector(out,.004);
        // The left hand is the right one mirrored, thumbs towards the top.
        basis.makeBasis(radial,along,out);hand.matrixAutoUpdate=false;hand.matrix.copy(basis).setPosition(at);hand.matrixWorldNeedsUpdate=true;
        wrist.copy(at).addScaledVector(radial,.066).addScaledVector(along,-.034).addScaledVector(out,.004);
        way.subVectors(elbow,wrist);const length=way.length();way.divideScalar(length);
        sleeve.position.copy(wrist).addScaledVector(way,.045);sleeve.quaternion.setFromUnitVectors(y,way);sleeve.scale.set(1,length-.045,1);
        cuff.position.copy(wrist).addScaledVector(way,.02);cuff.quaternion.copy(sleeve.quaternion);
      }
    },
    dispose(){for(const d of owned)d.dispose()},
  };
}
const abs=Math.abs;
