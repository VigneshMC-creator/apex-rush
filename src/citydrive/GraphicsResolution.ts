export type GraphicsQuality="low"|"medium"|"high";

export function renderDpr(quality:GraphicsQuality,width:number,height:number,nativeDpr:number,maxBuffer=8192,rain4k=false,twoK=false,eased=false){
  const pixels=Math.max(1,width*height);
  const budget=rain4k?8294400:quality==="high"?4500000:quality==="medium"?2200000:1100000;
  const cap=rain4k?Math.max(nativeDpr,2):quality==="high"?nativeDpr:quality==="medium"?Math.min(nativeDpr,1.75):Math.min(nativeDpr,1);
  // 2K draws 2560 by 1440 pixels, or as many in the shape of this window, on any screen.
  // If the graphics chip cannot hold sixty frames that way, it draws what the screen can show.
  if(twoK&&eased&&!rain4k)twoK=false;
  if(twoK&&!rain4k)return Math.max(.35,Math.min(Math.sqrt(twoKPixels/pixels),maxBuffer/Math.max(1,width),maxBuffer/Math.max(1,height)));
  return Math.max(.35,Math.min(cap,Math.sqrt(budget/pixels),maxBuffer/Math.max(1,width),maxBuffer/Math.max(1,height)));
}
/** The sharpness in use. The page reads it whenever it redraws, so the picture is
 * never resized back and forth between the first value and the current one. */
export const screenDpr={value:0};
export const twoKPixels=2560*1440;
/** How large the world is drawn compared with the screen, lowest and highest. */
export const scaleRange=(quality:GraphicsQuality):[number,number]=>quality==="high"?[.46,1]:quality==="medium"?[.44,.90]:[.38,.80];
/** Milliseconds of graphics work per frame that leave room for a steady drive. */
export const gpuBudget={low:11.5,medium:12.8,high:13.4} as const;
/** A first guess from the number of pixels on screen. The timer corrects it. */
export function startScale(quality:GraphicsQuality,pixels:number){
  const [low,high]=scaleRange(quality),aim=quality==="high"?1150000:quality==="medium"?950000:560000;
  return Math.min(high,Math.max(low,Math.sqrt(aim/Math.max(1,pixels))));
}
/** Moves the drawing size towards the budget in calm steps. Part of every frame
 * costs the same at any size, so it aims a little short instead of overshooting. */
export function scaleForBudget(quality:GraphicsQuality,scale:number,gpu:number,fps:number,[low,high]:[number,number]){
  const budget=gpuBudget[quality];
  // Without a timer, only the frame rate can tell.
  const load=gpu>0?gpu/budget:fps<52?1.25:fps>58?.85:1;
  if(load>.90&&load<1.08)return scale;
  const next=scale*Math.pow(1/load,load>1?.55:.32);
  return Math.min(high,Math.max(low,scale+Math.max(-.10,Math.min(.05,next-scale))));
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
