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
