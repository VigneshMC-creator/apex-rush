import {useEffect,useState} from "react";
type FullDocument=Document&{webkitFullscreenElement?:Element|null;webkitExitFullscreen?:()=>void};
type FullElement=HTMLElement&{webkitRequestFullscreen?:()=>void};
export function FullscreenButton(){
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
        setMessage("Fullscreen is unavailable in this browser. Add Apex Rush to your Home Screen for a toolbar-free view.");
      }
    }catch{
      setMessage("Fullscreen could not be enabled. Try again from the game or open it from your Home Screen.");
    }
  }
  useEffect(()=>{
    if(!message)return;
    const timer=setTimeout(()=>setMessage(""),6500);
    return ()=>clearTimeout(timer);
  },[message]);
  return <>
    <button className="fullscreen-control" aria-label={active?"Exit fullscreen":"Enter fullscreen"} aria-pressed={active} onClick={toggle}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {active?<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>:<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>}
      </svg>
    </button>
    {message&&<div className="fullscreen-message" role="status">{message}</div>}
  </>;
}
