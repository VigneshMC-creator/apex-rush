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
export const scaleRange=(quality:GraphicsQuality):[number,number]=>quality==="high"?[.56,1]:quality==="medium"?[.52,.92]:[.42,.80];
/** The fewest pixels the world may ever be drawn with. Below that no filter can hide the blocks. */
export const leastPixels={low:.30e6,medium:.52e6,high:.66e6} as const;
/** The same range for a window of this many pixels, never coarser than that. */
export function sharpRange(quality:GraphicsQuality,pixels:number):[number,number]{
  const [low,high]=scaleRange(quality);return [Math.min(high,Math.max(low,Math.sqrt(leastPixels[quality]/Math.max(1,pixels)))),high];
}
/** Milliseconds of graphics work per frame that leave room for a steady drive. */
export const gpuBudget={low:11.5,medium:12.8,high:13.4} as const;
/** A first guess from the number of pixels on screen. The timer corrects it. */
export function startScale(quality:GraphicsQuality,pixels:number){
  const [low,high]=scaleRange(quality),aim=quality==="high"?1150000:quality==="medium"?950000:560000;
  return Math.min(high,Math.max(low,Math.sqrt(aim/Math.max(1,pixels))));
}
/** How hard the graphics chip works against what it may, 1 being just right. A frame
 * rate that is low while the chip stands idle has another cause: the processor, or other
 * programs. Drawing smaller would then cost sharpness and win nothing. */
export function graphicsLoad(quality:GraphicsQuality,gpu:number,fps:number){
  if(!(gpu>0))return fps<52?1.25:fps>58?.85:1;
  const frame=1000/Math.max(1,fps),busy=gpu/frame;
  if(fps>=56)return gpu/Math.max(gpuBudget[quality],14.8);
  // Something else is the brake. The chip may work on, up to what sixty frames would leave it.
  if(busy<.86)return gpu/Math.min(15.4,Math.max(gpuBudget[quality],frame*.80));
  return Math.max(1.09,gpu/gpuBudget[quality]);
}
/** Moves the drawing size towards the budget in calm steps. Part of every frame
 * costs the same at any size, so it aims a little short instead of overshooting. */
export function scaleForBudget(quality:GraphicsQuality,scale:number,gpu:number,fps:number,[low,high]:[number,number]){
  const load=graphicsLoad(quality,gpu,fps);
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
