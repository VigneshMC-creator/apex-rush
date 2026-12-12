# APEX RUSH V6 — Reality Engine (Beta)

New React Three Fiber and Rapier scene. Vehicle models are explicitly **original placeholder geometry**, not manufacturer licensed GLBs. Existing V5 engine is retained in source for rollback but is not loaded by src/main.tsx.

Controls: W/S throttle/brake/reverse, A/D steer, Space handbrake, C camera, drag mouse look, scroll zoom, double-click reset.

Physics: Rapier rigid-body chassis + raycast wheels, friction, brakes and chassis collisions. World consists of drivable road grid, buildings with static colliders, and instanced trees. Physics parameters require vehicle tuning and runtime verification; not a manufacturer-accurate simulation.

## Known gaps
- Browser gameplay/asset validation is pending.
- Vehicles are provisional geometric stand-ins pending licensed GLB assets with interior and wheel rigging.
- Traffic AI, pedestrians, streamed map, material texture pipeline, and 60 FPS profiling are not implemented in V6.
- Auto light changes are approximate, not astronomical sun tracking.
- Before release, confirm Rapier API compatibility, benchmark CPU/GPU, test collision and camera, and review each third-party asset license.

Beta GitHub Actions generates an artifact. Only Master deploys to GitHub Pages.
