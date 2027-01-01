import { existsSync } from "node:fs";
import { defineConfig } from "vite";
// A film that lies on this computer only, and is ignored by git, plays as the intro here.
const own = existsSync("public/intro-own.mp4") ? "./intro-own.mp4" : "";
export default defineConfig({ base: "./", define: { __OWN_INTRO__: JSON.stringify(own) } });
