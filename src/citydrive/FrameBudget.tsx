import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import type { Controls } from "./DriveScene";

// Include the mirror passes in both the timer and renderer counters.
export function FrameBudget({ controls }: { controls: { current: Controls } }) {
  const { gl, setDpr, size } = useThree();
  const state = useMemo(
    () => ({
      pending: 0,
      stable: 0,
      start: 0,
      elapsed: 0,
      cpu: 0,
      frames: 0,
      gpu: 0,
      samples: [] as number[],
      query: null as WebGLQuery | null,
      active: false,
      nextShadow: 0,
      shadowScene: "",
      shadows: gl.shadowMap.enabled,
    }),
    [],
  );
  const ctx = gl.getContext() as WebGL2RenderingContext;
  const ext = useMemo(
    () => ctx.getExtension("EXT_disjoint_timer_query_webgl2"),
    [ctx],
  );
  useLayoutEffect(() => {
    const prev = gl.info.autoReset;
    const previousShadowUpdates = gl.shadowMap.autoUpdate;
    gl.info.autoReset = false;
    gl.shadowMap.autoUpdate = false;
    return () => {
      if (state.query) ctx.deleteQuery(state.query);
      gl.info.autoReset = prev;
      gl.shadowMap.autoUpdate = previousShadowUpdates;
    };
  }, [gl]);
  useFrame(() => {
    // Resizing clears the drawing buffer. Apply changes before any passes,
    // so the compositor always receives a complete frame.
    if (state.pending) {
      setDpr(state.pending);
      state.pending = 0;
    }
    state.start = performance.now();
    gl.info.reset();
    const c = controls.current;
    const fps = c.renderFps ?? 60;
    const shadowFloor = c.quality === "high" ? 25 : 32;
    if (state.shadows && fps < shadowFloor) state.shadows = false;
    else if (!state.shadows && fps >= shadowFloor + 10) state.shadows = true;
    gl.shadowMap.enabled =
      state.shadows &&
      (c.quality === "high" ||
        (c.quality === "medium" && c.weather === "clear"));
    if (
      ext &&
      state.query &&
      ctx.getQueryParameter(state.query, ctx.QUERY_RESULT_AVAILABLE)
    ) {
      if (!ctx.getParameter(ext.GPU_DISJOINT_EXT))
        state.gpu = ctx.getQueryParameter(state.query, ctx.QUERY_RESULT) / 1e6;
      ctx.deleteQuery(state.query);
      state.query = null;
    }
    if (ext && !state.query && state.frames % 12 === 0) {
      state.query = ctx.createQuery();
      if (state.query) {
        ctx.beginQuery(ext.TIME_ELAPSED_EXT, state.query);
        state.active = true;
      }
    }
  }, -10);
  useFrame(({ scene, camera, clock }, dt) => {
    // Schedule directional shadows on the main pass, after mirror/cube passes.
    const c = controls.current;
    const shadowScene = c.map + c.time + c.mode + c.quality;
    if (
      gl.shadowMap.enabled &&
      (state.shadowScene !== shadowScene ||
        clock.elapsedTime >= state.nextShadow)
    ) {
      gl.shadowMap.needsUpdate = true;
      state.shadowScene = shadowScene;
      const fps = c.renderFps ?? 60;
      state.nextShadow = clock.elapsedTime + (fps < 44 ? 0.1 : 0.048);
    }
    gl.render(scene, camera);
    if (state.active) {
      ctx.endQuery(ext.TIME_ELAPSED_EXT);
      state.active = false;
    }
    // Do not treat startup shader compilation as sustained GPU pressure.
    if (clock.elapsedTime < 1 || document.hidden) return;
    if (dt > 0 && dt < 0.25) {
      state.cpu += performance.now() - state.start;
      state.elapsed += dt;
      state.frames++;
      state.samples.push(dt * 1000);
    }
    if (state.elapsed < 2) return;
    const fps = state.frames / state.elapsed,
      dpr = gl.getPixelRatio(),
      quality = controls.current.quality;
    const { width, height } = size;
    const max = controls.current.weather === "rain-4k"
      ? Math.min(2, 3840 / width, 2160 / height)
      : Math.min(
      devicePixelRatio, Math.sqrt((quality === "high" ? 3900000 : 2100000) / (width * height)),
      quality === "high" ? 2 : quality === "medium" ? 1.25 : 1,
    );
    controls.current.renderFps = fps;
    state.samples.sort((a, b) => a - b);
    Object.assign(window, {
      stats: {
        fps,
        ms: 1000 / fps,
        p95: state.samples[Math.floor(0.95 * state.frames)],
        cpu: state.cpu / state.frames,
        gpu: state.gpu || null,
        dpr,
        ...gl.info.render,
        ...gl.info.memory,
      },
    });
    state.stable = fps > 56 ? state.stable + 1 : 0;
    const next = Math.min(
      max,
      Math.max(
        quality === "high" ? 0.83 : quality === "medium" ? 0.67 : 0.52,
        dpr + (fps < 25 ? -0.18 : fps < 40 ? -0.085 : state.stable >= 3 ? 0.05 : 0),
      ),
    );
    if (Math.abs(next - dpr) > 0.01) {
      state.pending = next;
      state.stable = 0;
    }
    state.frames = state.elapsed = state.cpu = state.samples.length = 0;
  }, 1);
  return null;
}
