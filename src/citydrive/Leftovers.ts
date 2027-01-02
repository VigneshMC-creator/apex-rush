let busy=false;
/** Building the world leaves nearly a gigabyte of used-up material behind. The browser clears it only when memory
 * runs short, which never comes in the middle of a drive. A few large blocks, taken and dropped at once, make it
 * tidy up now. None of them is ever written to, and no step holds the picture for longer than a millisecond. */
export function clearLeftovers(times=12,size=16){
  if(busy)return;busy=true;let k=0;
  const step=()=>{try{void new ArrayBuffer(size*1048576).byteLength}catch{k=times}if(++k<times)setTimeout(step,45);else busy=false};setTimeout(step,45);
}
