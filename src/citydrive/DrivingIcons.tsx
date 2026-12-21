export const touchControls=[
  {key:"KeyA",label:"Steer left",caption:"LEFT",icon:"left"},
  {key:"KeyD",label:"Steer right",caption:"RIGHT",icon:"right"},
  {key:"KeyS",label:"Brake",caption:"BRAKE",icon:"brake"},
  {key:"KeyW",label:"Accelerator",caption:"GAS",icon:"gas"},
  {key:"Space",label:"Handbrake",caption:"HAND BRAKE",icon:"handbrake"},
  {key:"ShiftLeft",label:"Nitro boost",caption:"NITRO",icon:"boost"},
] as const;
export function DrivingIcon({icon}:{icon:(typeof touchControls)[number]["icon"]}){
  if(icon==="left"||icon==="right")return <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="20" cy="18" r="12.5"/><circle cx="20" cy="18" r="3.1"/>
    <path d="m8 15 9 2m6 0 9-2M20 21v9"/>
    {icon==="left"?<path d="M14 36H4l4-4m-4 4 4 4" transform="translate(0 -2)"/>:<path d="M26 34h10l-4-4m4 4-4 4"/>}
  </svg>;
  if(icon==="brake")return <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M23 5v6l-4 5v4"/><rect x="6" y="19" width="28" height="15" rx="4"/>
    <path d="M12 24h16M12 29h16M17 21v11m6-11v11"/>
  </svg>;
  if(icon==="gas")return <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M24 3v7l-4 4"/><path d="M19 10h8a3 3 0 0 1 3 4l-5 20a4 4 0 0 1-4 3h-8a3 3 0 0 1-3-4l5-20a4 4 0 0 1 4-3Z"/>
    <path d="m19 16-4 15m9-15-4 15M16 21h10m-12 5h10"/>
  </svg>;
  if(icon==="handbrake")return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="14" cy="14" r="8"/><path d="M4 5a13 13 0 0 0 0 18M24 5a13 13 0 0 1 0 18m-12-4V9h3a3 3 0 0 1 0 6h-3"/>
  </svg>;
  return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m17 2-12 15h9l-3 9L24 11h-9z"/></svg>;
}
