# Apex Rush upgrade

Run npm ci, then npm run dev for local development. Run npm test and npm run build for release. The postbuild script losslessly compresses Porsche geometry in dist only. Serve dist over HTTP with npm run preview. Keep scripts/pack.mjs with the project. The existing GitHub Pages workflow publishes from Master.

Controls
- B starts the engine. WASD or arrows drive. Space operates the handbrake.
- C changes the camera. Exterior cameras show a rotating map. Choose a destination in navigation for the highlighted route.
- L changes the headlights. J controls wipers.
- R resets after a major collision. Tap the crash banner on touchscreens. Press B to restart.
- If the connection is slow, choose the lighter BMW at startup. Change back through garage settings at the normal URL.

The source includes the original assets and credits in public. The packaged site has compressed copies, so binary geometry tests should be run in the source directory.

## Driver visibility
Open Scene settings and adjust Driver seat from 12 cm back to 12 cm forward. Reset seat returns to the original position. The browser remembers the adjustment. Q and E operate the left and right turn signals. The Porsche mirrors use a shared rear view every frame, with different angles for the left, center and right glass. Brake light spill follows the rear axle and changes with road wetness.

## Ember Valley
New sessions start at sunset on the Ember Valley mountain loop. Use Settings → Map to switch maps. Select a landmark under Navigation for routing. The initial chase view loads only the Porsche exterior. The cockpit downloads when first requested. Exhaust vapor begins after ignition.

## Music
Press M or click ♫ for the official Apple Music player. Pick a track or paste a public Apple Music song, album, or playlist link. Minimize keeps the player mounted. Use Stop to unload it. The optional companion reports track information from the separate Apple Music website. Full playback depends on Apple account access. The cabin bass slider processes local files and compatible radio streams only.

## Cinematic driving reference update
Settings → World → Cinematic drives opens either the right-hand BMW M2 coastal cockpit or a rainy city drive in the E30. The M2 borrows the M4 interior, mirrored to place the steering wheel on the right; the live screens compensate their texture orientation. This is not an exact manufacturer cabin scan.

The existing renderer retains its separate sharp vehicle layer and temporal reconstruction. It now applies ACES after linear HDR compositing, height-dependent aerial perspective, independent motion estimates for nearby traffic, windscreen refraction on cabins without dedicated rain effects, a 14-degree sunset light, varied asphalt roughness and roughness-filtered planar reflections. The fog and glass are real-time screen-space approximations, not ray-traced simulations. Low graphics quality bypasses the more expensive effects.

The build splits the compressed Porsche cabin GLB only if it exceeds 25 MiB; PorscheFiles reassembles its continuation before parsing. Source assets are unchanged.

## Driving and coast update
- Bicycle-model steering limit, progressive steering rack and separate smooth external camera mount.
- Contact-normal collision severity and mass/inertia-aware traffic impulse; gentler glancing impacts.
- Coastal fuel forecourt, parking bays, new navigation pins, marina, bobbing boats and instanced seabirds.
- Wave slope and shore foam shader, layered object grain and bump detail, improved rain tyre spray.
- Cockpit window transmission, subtle green-grey tint and rain refraction with swept clearing, reduced front-view motion blur.
- Rendering stays on the existing Three.js WebGL2 pipeline with adaptive resolution and native hero pass. New scenery is merged or instanced and distance culled.

## Stable camera and realistic windshield update
- Render one coherent current-frame scene and depth buffer. Disable projection jitter, temporal upscaling/ghosting and separate hero compositing; MSAA and spatial sharpening replace temporal gathering. The existing AO and HDR bloom remain.
- Remove automatic cabin head-turn, impact camera shake, speed FOV and chase distance pumping. Camera tilt and motion blur default off with migrated settings.
- Raked vehicle-specific windshield plane intersection clips glass against actual cabin depth. Green-grey transmission, darker sun strip, ceramic fringe, dashboard reflection, glass-local sliding water beads with current-frame optical refraction, curved glints, wet streaks and wiper swept clearing.
- Quantize adaptive drawing resolution and hold it until sustained load, preventing repeated texture size changes.

## City, coast and driving feel update
- Every road query takes the height of whoever asks (`nearestRoad(x, z, at)`), so a bridge and the street below it are two places. Plans with `lift` set their own heights. Crossings without a junction become bridges by themselves.
- `pads` are paved yards laid along a road's own edge: filling stations and the car meet. Add one with `addPad`. It looks for the flattest, straightest stretch near the point given.
- The car's turned outline is tested against posts and walls. The old upright box stopped cars up to a metre away from things they passed at an angle.
- Steering builds faster when a key is held. Short taps keep the same small correction as before.
- Traffic lacquer is worked out inside the standard material. Do not use MeshPhysicalMaterial with per-part changes on instanced meshes: it crashed the graphics process on Intel Iris Xe.
- Sun shadows widen with distance from what casts them. Waves are four Gerstner waves, shared by `Ocean.ts` between the shader and the tests. Ambient light is still an approximation, not traced global illumination, and there is one shadow map, not a cascade.
