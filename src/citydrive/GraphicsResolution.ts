export type GraphicsQuality="low"|"medium"|"high";

export function renderDpr(quality:GraphicsQuality,width:number,height:number,nativeDpr:number,maxBuffer=8192,rain4k=false){
  const pixels=Math.max(1,width*height);
  const budget=rain4k?8294400:quality==="high"?4500000:quality==="medium"?2200000:1100000;
  const cap=rain4k?Math.max(nativeDpr,2):quality==="high"?nativeDpr:quality==="medium"?Math.min(nativeDpr,1.75):Math.min(nativeDpr,1);
  return Math.max(.35,Math.min(cap,Math.sqrt(budget/pixels),maxBuffer/Math.max(1,width),maxBuffer/Math.max(1,height)));
}
export function minimumDpr(quality:GraphicsQuality,target:number,nativeDpr:number){
  const floor=quality==="high"?(nativeDpr>1.5?Math.max(1.25,target*.60):.85):
    quality==="medium"?Math.max(.75,target*.59):.55;
  return Math.min(target,floor);
}
export function resolutionStep(quality:GraphicsQuality,current:number,target:number,nativeDpr:number,fps:number,poorWindows:number,stableWindows:number){
  const threshold=quality==="high"?25:quality==="medium"?27:28;
  let next=current;
  if(fps<threshold&&poorWindows>=2)next=current-Math.max(.08,current*.09);
  else if(fps>=29&&stableWindows>=3)next=current+Math.max(.06,target*.045);
  return Math.min(target,Math.max(minimumDpr(quality,target,nativeDpr),next));
}
