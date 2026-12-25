/** Smooth repeatable noise shared by every landscape. */
const {floor}=Math;
export const smoothstep=(v:number,a:number,b:number)=>{const t=(v-a)/(b-a),u=t<0?0:t>1?1:t;return u*u*(3-2*u)};
function hash(x:number,z:number){
  let h=Math.imul(x|0,374761393)+Math.imul(z|0,668265263)|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x:number,z:number){
  const a=floor(x),b=floor(z);let u=x-a,v=z-b;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const p=hash(a,b),q=hash(a+1,b),r=hash(a,b+1),s=hash(a+1,b+1),m=p+(q-p)*u;
  return m+(r+(s-r)*u-m)*v;
}
export function fbm(x:number,z:number,octaves=4){
  let sum=0,amp=.5,total=0;
  for(let i=0;i<octaves;i++){sum+=noise(x,z)*amp;total+=amp;amp*=.5;x=x*2.03+17.1;z=z*2.03-9.7}
  return sum/total;
}
