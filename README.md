# wigglydoom

Turn your head to aim, blink to fire two laser beams, or open your mouth to catch a flying hamburger. **Bite It** is the face-controlled game in wigglydoom, a collection of three browser experiments built with JavaScript, Three.js and MediaPipe.

![Five masks rendered by the game. Liquid chrome, Tiger, Laser shark firing both beams, Dragon with glowing horns, and Molten lava.](images/face-styles.png)

## Run locally

From the repository root, start a static file server with Python 3.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open the [home page](http://localhost:8080/) or jump straight to [Lawnmower Man](http://localhost:8080/not-the-lawnmowerman.html). There’s no build step. The browser fetches Three.js, MediaPipe and the tracking models over the network, so the first load needs an internet connection.

1. Pick **Laser shark** under **face style** to preview the mask and beams without a camera.
2. Once the model is ready, select **start camera** and allow camera access.
3. Select **play bite game**, optionally enable **snap aim**, then select **start game**.

Turn your head to move the reticle. Blink either eye to fire, or open your mouth when food crosses the mouth ring. Each hit earns a point. You have three lives and lose one for each miss.

## What's in the project

| Mode | How it works |
| --- | --- |
| [Particle Shapes](globe.html) | Three.js arranges points into six shapes. GLSL shaders animate the ripples. Optional microphone input uses the Web Audio API to vary their speed and intensity. |
| [Lawnmower Man](not-the-lawnmowerman.html) | MediaPipe tracks one face. Choose a particle cloud or one of six masks, then use facial movements to play Bite It. |
| [Hand Banana](hand-banana.html) | MediaPipe tracks up to two hands. The renderer fills the space between hand landmarks with particles and changes their color as it recognizes gestures. |

The [landing page](index.html) embeds Particle Shapes as its background and forwards mouse movement to the globe.

## How Google’s MediaPipe models run locally

**Your browser runs the models on your device.** When you open [Lawnmower Man](not-the-lawnmowerman.html), `initDetector()` loads the MediaPipe Tasks Vision JavaScript and WebAssembly runtime (`0.10.3`) from jsDelivr and downloads the [Face Landmarker model bundle](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) from Google Cloud Storage. The game tries GPU acceleration first and retries on the CPU if initialization fails.

The game starts reading frames only after you select **start camera** and grant permission. It processes the frames locally without uploading them to Google. The browser still needs network access to load any missing or expired assets.

Google’s [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) bundles three models that work together.

1. **Find the face.** BlazeFace locates the face in the camera image. The game tracks one player at a time.
2. **Map the features.** The landmark model estimates 478 points in 3D, including the eyelids, lips and cheeks.
3. **Read the expression.** The third model converts landmarks into 52 scores called *blendshapes*. One represents a neutral face. The other 51 measure movements such as raising an eyebrow or opening the jaw.

For example, when you wink, the model reports a higher `eyeBlinkLeft` or `eyeBlinkRight` score. The game decides when that counts as a shot, and Three.js draws the beams.

[Hand Banana](hand-banana.html) loads a separate [Gesture Recognizer](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer) bundle. It tracks 21 landmarks per hand for up to two hands and recognizes gestures such as a thumbs-up or a peace sign.

## How the face game works

### From a camera frame to a moving face

On [the game page](not-the-lawnmowerman.html), `detectionLoop()` calls `detectForVideo()` when a new camera frame arrives. The game uses the results in two ways.

- **Drawing the face.** [face-motion.js](face-motion.js) smooths small changes between camera frames and responds faster to deliberate motion. It pairs the edges of each eyelid so one eye can close while the other stays open.
- **Playing the game.** The game checks the latest blink and jaw scores directly. That keeps a quick wink responsive even while the animation is smoothing out camera jitter.

### How the masks are built

[face-styles.js](face-styles.js) converts camera coordinates into a mirrored Three.js scene. It draws the mask first, clears the depth buffer, then draws the food and effects so they stay visible in front of the face.

| Style | Construction |
| --- | --- |
| Original particles | Extra dots keep the same relative position between neighboring landmarks as the face moves. |
| Liquid chrome, Molten lava and Cybernetic | [face-mesh.js](face-mesh.js) uses the first 468 landmarks and subdivides 898 triangles into 3,592. Shaders use fixed coordinates from a [neutral face](models/reference-face.js) so lava cracks and circuit traces stay attached to the moving skin. |
| Tiger | [tiger-motion.js](tiger-motion.js) shapes the muzzle, cheeks and brows before subdivision. The ears, whiskers and fangs attach to moving landmarks. A one-sided snarl can expose just one fang. |
| Dragon and Laser shark | [dragon.js](dragon.js) and [shark.js](shark.js) build separate 3D heads in code. Each lower jaw pivots on a hinge. The head reports its eye and mouth positions back to the game so the beams and bite ring follow the creature as it turns. |

### How a blink becomes a laser shot

1. **Aim.** The game uses the forehead, chin and cheeks to estimate which way the head faces. It measures the center between the eyes using their corners so closing an eyelid doesn’t move the aim.
2. **Choose a target.** A blink normally hits the closest food within a small radius of the reticle. Snap aim extends that search to all visible food and selects the item nearest your aim.
3. **Fire.** When either blink score exceeds `0.45`, `fireLaser()` fixes the impact point. A shader draws both beams, flares and sparks. The beam origins keep following the eyes as the effect fades.
4. **Reset.** Both blink scores must drop below `0.30` and a 30-frame cooldown must expire before another shot. The separate release threshold prevents a held blink from firing repeatedly.

### How the food is made

All eight foods are built in code. In `makeFoodStrawberry()`, a series of rings defines the berry’s silhouette. Wider rings get more seeds, and each seed tilts with the slope of the fruit. To add another food, write a function that returns a Three.js group and register it in `FOOD_BUILDERS` on the game page.

## Camera and lighting

Camera frames and microphone samples are processed in the browser. **Reflect camera** uses the live feed as a texture on Liquid chrome, so your surroundings may be visible to anyone watching your screen. Turn it off for simulated studio reflections.

In dim light, try **Ring light → Auto**. [ring-light.js](ring-light.js) samples a small area around your face four times per second and adjusts a warm border that lights your face from the display. If camera access is unavailable, check the browser’s site permissions and use localhost or HTTPS.

## Test and explore

Run the geometry and motion tests with a recent version of Node.js. They use simulated face data and require no camera.

```sh
node --test tests/face-motion.test.mjs
```

The [face game guide](not-the-lawnmowerman.md) covers expression mappings, shader settings, gameplay thresholds and model attribution.
