import {Component, type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {beginBoot,givesUp,tryLightest} from "./citydrive/BootGuard";
import {keepAssets} from "./citydrive/DeviceStore";
import "./style.css";
import "./drive-ui.css";

class GameBoundary extends Component<{children: ReactNode}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="loading-drive">
      <strong>APEX <em>RUSH</em></strong>
      <span>Could not start the 3D scene. Check your connection and WebGL.</span>
      <button onClick={()=>location.reload()}>Retry</button>
      <button onClick={()=>{try{localStorage.setItem("apex.graphics.quality","low");sessionStorage.removeItem("apex.settings.v12")}catch{/* Private browsing */}location.reload()}}>Start with low graphics</button>
    </div>;
  }
}
keepAssets();
const root=createRoot(document.getElementById("root")!);
// A phone opened as a steering wheel needs none of the 3D game.
addEventListener("hashchange",()=>{if(location.hash.startsWith("#wheel"))location.reload()});
if(location.hash.startsWith("#wheel"))void import("./citydrive/PhoneWheelPage").then(({PhoneWheelPage})=>root.render(<PhoneWheelPage/>));
else if(beginBoot()>=givesUp)root.render(<div className="loading-drive start-stopped">
  <strong>APEX <em>RUSH</em></strong>
  <span>The game could not start on this device several times in a row, most likely because memory ran short. Close other apps and tabs first, then try the lightest version.</span>
  <button onClick={tryLightest}>Start the lightest version</button>
</div>);
else void import("./citydrive/App").then(({App})=>root.render(<GameBoundary><App/></GameBoundary>)).catch(()=>root.render(<GameBoundary><Broken/></GameBoundary>));
function Broken():ReactNode{throw new Error("The game could not be loaded")}
