import {useEffect,useState} from "react";
type FullDocument=Document&{webkitFullscreenElement?:Element|null;webkitExitFullscreen?:()=>void};
type FullElement=HTMLElement&{webkitRequestFullscreen?:()=>void};
/** Opened from the home screen, the game already fills the whole screen. */
const installed=()=>!!(navigator as Navigator&{standalone?:boolean}).standalone||matchMedia("(display-mode:standalone),(display-mode:fullscreen)").matches;
const apple=()=>/iPhone|iPod/.test(navigator.userAgent);
export function FullscreenButton(){
  const [alone]=useState(installed);
  const [active,setActive]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{
    const update=()=>setActive(!!(document.fullscreenElement||(document as FullDocument).webkitFullscreenElement));
    update();
    document.addEventListener("fullscreenchange",update);
    document.addEventListener("webkitfullscreenchange",update);
    return ()=>{
      document.removeEventListener("fullscreenchange",update);
      document.removeEventListener("webkitfullscreenchange",update);
    };
  },[]);
  async function toggle(){
    const doc=document as FullDocument,root=doc.documentElement as FullElement;
    setMessage("");
    try{
      if(doc.fullscreenElement||doc.webkitFullscreenElement){
        if(doc.exitFullscreen)await doc.exitFullscreen();
        else doc.webkitExitFullscreen?.();
      }else if(root.requestFullscreen){
        await root.requestFullscreen({navigationUI:"hide"});
      }else if(root.webkitRequestFullscreen){
        root.webkitRequestFullscreen();
      }else{
        setMessage(apple()?"iPhone allows full screen only from the Home Screen. Tap Share (the square with the arrow), then \u201cAdd to Home Screen\u201d, and open APEX RUSH from there.":"This browser has no full screen for pages. Add APEX RUSH to your Home Screen and open it from there.");
      }
    }catch{
      setMessage("Fullscreen could not be enabled. Try again from the game or open it from your Home Screen.");
    }
  }
  useEffect(()=>{
    if(!message)return;
    const timer=setTimeout(()=>setMessage(""),15000);
    return ()=>clearTimeout(timer);
  },[message]);
  if(alone&&!active)return null;
  return <>
    <button className="fullscreen-control" aria-label={active?"Exit fullscreen":"Enter fullscreen"} aria-pressed={active} onClick={toggle}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {active?<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>:<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>}
      </svg>
    </button>
    {message&&<div className="fullscreen-message" role="status"><span>{message}</span><button onClick={()=>setMessage("")}>OK</button></div>}
  </>;
}
