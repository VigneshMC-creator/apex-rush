import {Component, type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {App} from "./citydrive/App";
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
      <button onClick={()=>location.replace("?light")}>Try the lighter BMW</button>
    </div>;
  }
}
createRoot(document.getElementById("root")!).render(<GameBoundary><App/></GameBoundary>);
