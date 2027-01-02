/** What the browser says about the line, where it says anything. */
export type Link={saveData?:boolean;effectiveType?:string;downlink?:number};
/** The film in the size that suits: 4K for a large screen on a fast line, a small one for phones. */
export function filmFor(pixels:number,link?:Link){return pixels<1000||(link?.downlink??9)<2.5?"./intro-small.mp4":pixels>=2500&&(link?.downlink??0)>=9?"./intro-4k.mp4":"./intro.mp4"}
