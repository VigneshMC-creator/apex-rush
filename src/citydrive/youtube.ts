export function youtubeLink(text:string){
  try{
    const u=new URL(text.trim());
    const host=u.hostname.replace(/^www\./,"");
    if(u.protocol!=="https:"||u.port||u.username||u.password||
      !["youtube.com","m.youtube.com","music.youtube.com","youtu.be","youtube-nocookie.com"].includes(host))return;
    const [,kind,id]=u.pathname.split("/");
    const video=host==="youtu.be"?kind:kind==="watch"?u.searchParams.get("v"):
      ["shorts","live","embed"].includes(kind)?id:null;
    const list=u.searchParams.get("list");
    const validList=list && /^[a-zA-Z0-9_-]{10,100}$/.test(list);
    const base="https://www.youtube-nocookie.com/embed/";
    if(video && /^[a-zA-Z0-9_-]{11}$/.test(video)){
      const suffix=validList?"&list="+list:"";
      return {src:base+video+"?playsinline=1"+suffix,href:"https://www.youtube.com/watch?v="+video+suffix};
    }
    if(kind==="playlist"&&validList)return {src:base+"videoseries?list="+list,href:"https://www.youtube.com/playlist?list="+list};
  }catch{return}
}
