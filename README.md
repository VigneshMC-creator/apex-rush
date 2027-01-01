# APEX RUSH — Fractured Roads

V12 has fifteen cars: Porsche 911, Lamborghini Huracán and Huracán LP 610-4, Audi R8, BMW M2, M4 Widebody, X5 M and E30, Mercedes-AMG C 63, Mercedes E-Class, Land Rover Defender, Mitsubishi Lancer Evo IX, Ford F-150 Raptor, Dodge Challenger Hellcat and a 1970 Ford Mustang Boss 302 racer. The Huracán LP 610-4, M4, X5 M, E-Class, Evo, Raptor, Challenger and Mustang have cockpits of their own; the M2, R8, Defender and first Huracán borrow the one of their closest relative. All are loaded only for the driver's view.

Settings → Car also fits alloy wheels (seven designs, nine colours, three sizes), brake caliper colours and four kinds of tyre. The tyres change the grip on tarmac, loose ground and in the wet. Choices are saved on the device.

## Phone as a steering wheel

Open Settings → Controls → Connect a phone, scan the code with the phone and tap Connect. Fix the phone flat to any steering wheel with its screen facing you, hold the wheel straight and tap Set centre. Sensitivity, on the phone and in the game's settings, sets how far the phone has to turn for full steering: from a whole turn down to 5 degrees each way. The phone page needs HTTPS for its motion sensor, so it opens the published game even when the computer runs a local copy. Both devices need internet to pair. The phone connects straight to the computer where the network allows it. Where it does not, as on many office and mobile networks, the steering passes through a public message service (EMQX or HiveMQ) instead. Only the wheel angle, pedals and gear buttons are sent, sealed with the pairing code, and the code itself is never sent.

## Gearbox, weather and off-road

Press T for an automatic or manual gearbox. In manual, shift with . and , or with the bumpers of a controller or the gear buttons on the phone. Rain brings thunder and lightning.

There is one world of 8 × 8 km with 50 km of road: the city, Kaido Expressway, Mizuho Lake and the southern coast, Frost Summit with its hairpins in the north, the Red Dunes in the east, Ember Valley and Cape Road in the south-east, and the off-road Wild Coast in the west with mud, a river ford, forest trails, two lakes and a beach. Settings → World travels to any of them at once. Mud slows the car and sticks to it, water washes it off, and all-terrain or mud tyres help.

## Bridges, city and sea

Roads now cross over each other. The Hoshina Skyway runs above the city streets, dives under the expressway and climbs a full turn of the Loop Bridge to join it. The Shiokaze Bay Bridge spans the bay, the Higashi Underpass runs below two roads, Hanami Boulevard is lined with cherry trees, and Skyline Drive winds through the hills above the city. Cars meet in the yard inside the loop.

There are seven filling stations, each beside a road and open to it. Turn in, stop next to a pump and press K or tap. They are listed as Apex Fuel under Settings → World.

## Run and check

Use Node 22.13+ or Node 24. Run `npm ci`, `npm test`, then `npm run build`. Start `npm run preview`. Run `node tests/browser.mjs` from a second terminal with Chrome installed. The test uses port 4173 by default. Name one or more parts to run only those: drive, menu, regions, paint, mobile. `tests/levels.test.mjs` covers roads on several levels, filling stations and the car meet. `tests/feel.test.mjs` covers steering, slipstream, cameras and waves. Run drive on its own, because it times the game. Set GAME_URL for another build or QA_DIR for a different screenshot folder.

## Drive

- The game opens on Sugi Avenue in the Kaido open world. Press the red ENGINE START button or B, allow the starter to catch, then pull away. R puts the car back on the road. The engine sound is synthesized and follows the revs and the load. Use WASD or the arrow keys, Space to drift and Shift for boost. Tap Space while steering to start a slide, hold it with the throttle, and lift off to end it. An Xbox-style controller works too: the left stick steers, the triggers are throttle and brake, A is the handbrake, X the nitro, Y the camera and Start the engine. In cockpit view, J toggles the wipers. Use Weather in Drive Settings to choose rain.
- Drag to look and double-click to center. C cycles through twelve views: chase, chase far, bonnet, bumper, wheel, dash, drone, cinematic, front, side, orbit and cockpit, R resets, L switches headlights, Q/E signal and I toggles the cabin light.
- With the engine off and car stationary, O opens or closes the driver's door. Starting the engine closes it.
- Use Settings to select a destination and Show in cockpit to follow the route. Tap the map to choose a nearby intersection. The orange line is a grid guide. Tap above or below the temperature for the simulated climate setting.
- Tap Apple Music or press M to switch the display. The camera zooms toward it while stationary. Use Back or M to return. The settings menu offers local audio and internet radio.

## Apple Music

By default Open Songs launches [your library](https://music.apple.com/in/library/songs) in a new tab. That tab manages Apple sign-in and playback. To display the song and artist from that tab in the Porsche, open Settings → Media console and download the Apple Music companion. Follow the included README to load it in desktop Brave or Chrome, then reload both tabs in the same browser profile. MusicKit is optional. For in-game playback configure VITE_APPLE_MUSIC_TOKEN in the build environment with a valid, origin-restricted Apple Music developer token. The value is included in the public client. Never put signing keys in this project. See [Apple MusicKit](https://developer.apple.com/musickit/). With a configured build, Connect loads MusicKit and Sign in requests account authorization. The initial queue uses catalog matches from the first 25 library entries. A subscription and compatible browser are needed for full tracks. Authenticated playback requires separate verification.

## Assets and performance

See [model attribution](public/credits.txt). The cockpit derivative strips unused exterior meshes and textures while retaining interior materials and the original author metadata. The driver door opens around a hinge recovered from the original transform. Wheel triangle ranges in src/game/wheel.json refer to the sourceMesh extras on twelve nodes. Regenerate those ranges before changing topology or index order.

The exterior uses a separate model and traffic uses two simplified versions of the same body. Body paint can be changed in Settings. Run `node tests/flash.mjs` after building to test resolution changes in Chrome.

Each frame looks at slightly different points of the world and the picture is gathered over several frames, so the scenery stays sharp however small it is drawn. Rays followed through the depth of the picture add soft shade in corners and contact shadows. Settings → Graphics sets the motion blur, how much a dry road mirrors, and the colour look. Graphics adapts resolution and mirror cadence. Inspect window.stats for the latest two-second frame sample, CPU submission time, GPU timer query when available and renderer counts. Session storage only contains validated per-tab preferences. No audio, geometry or authentication data is saved by the game there.
