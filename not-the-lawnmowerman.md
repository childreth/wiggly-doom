# Lawnmower Man game guide

Webcam face-tracking game built on MediaPipe + Three.js. No build step. Serve the project with `python3 -m http.server 8080 --bind 127.0.0.1` and open [the game](http://localhost:8080/not-the-lawnmowerman.html) so the browser can load the local modules.

## What it does

**MediaPipe Face Landmarker** tracks one face in real time using the GPU delegate with a CPU fallback. The 478 landmarks drive an animated Three.js point cloud, deform a face mesh or position an articulated head. See the [project overview](README.md) for a walkthrough of the rendering and gameplay code.

**Bite It** has two controls.

- **Bite** — open your mouth wide (jaw threshold `0.38`) to eat food that overlaps your mouth region
- **Laser** — blink either eye (blink threshold `0.45`) to fire dual red laser beams from your eyes. Shots have a 30-frame cooldown.

Apples, donuts, burgers, pizza, strawberries, avocados, lemons and ice cream fly across the screen. Each bite or laser hit earns one point. You start with three lives and lose one per miss. Food appears more often and flies faster as the game progresses.

## Architecture

### Ring light

Use **Ring light** in the upper right, or the lower left during play on small screens. **Auto** starts with the camera and samples a 24 × 18 region around the face four times per second. It holds the last region through short tracking gaps, then meters the center. The brightness slider caps the automatic adjustment. **On** maintains steady illumination at the chosen level. **Off** disables the border and brightness sampling.

The light comes from the display's warm white border. Its effect depends on screen brightness and distance from the display. The brightness meter and camera reflections run locally without uploading or recording frames.

### Face styles

Choose a mask before starting the camera to preview it on a rotating reference mesh. With the camera on, the first 468 landmarks deform the surface, eyes and mouth, or drive the articulated dragon and shark heads. The neutral coordinates stay fixed for texturing. The mask renders behind the game objects.

- **Original particles** keeps the existing dot, color, drop and wiggle controls.
- **Liquid chrome** uses the live webcam as a curved reflection when **Reflect camera** is enabled (the default). This can reveal your surroundings. The edges blend into simulated studio lighting, which also fills the preview and replaces the camera when reflection is switched off.
- **Molten lava** heats up when you open your mouth.
- **Cybernetic** brightens the circuitry when you smile.
- **Tiger** moves its pupils with your gaze and perks each ear with the corresponding brow. Puff your cheeks to spread the whiskers, wrinkle your nose or curl one lip to bare a fang. The whiskers also twitch gently at rest. Squints, smiles, frowns, lip shapes and jaw shifts all build on the tracked face mesh.
- **Laser shark** fires from two red lenses. Turn to aim and blink either eye to fire. Open wide to chomp food between the two rows of teeth. The bite target follows the moving jaw. The camera-free preview periodically demonstrates the lasers without scoring.
- **Dragon** has a projecting red snout, swept black horns and a hinged jaw. Turn to aim, blink to fire from the green eyes and open your mouth to bite at the front of the jaws.
  - The four upper horns glow along their ridges and shed small rising embers. They brighten briefly when the lasers fire.
  - Raise one brow, furrow both, look sideways, squint or widen your eyes. Smile to lift the cheeks, frown to lower the mouth corners or sneer to flare the nostrils.
  - Puff your cheeks to expand the cheek plates and throat. Move your jaw sideways or forward, then try pulling just your lips to one side.
  - Pucker or form an O to narrow and extend the muzzle. Lift your upper lip or pull the lower lip down to show more fang. Each side can stretch, dimple or press independently. Rolling the lips tucks them in and shrugging lifts them.

### Detection
- `FaceLandmarker` runs in `VIDEO` mode, decoupled from the render loop via `detectionLoop()` + `requestAnimationFrame`
- Blendshapes (`outputFaceBlendshapes: true`) drive the animated masks, expression colors and game inputs.
  - `jawOpen` → bite mechanic + mouth bounding box height
  - `eyeBlinkLeft` / `eyeBlinkRight` → laser trigger
  - `mouthSmileLeft/Right`, `browDownLeft/Right`, `browInnerUp` → expression color overlay (green/red/yellow)
  - Each brow uses its own outer lift and downward movement. The inner lift is shared. Eye direction combines both eyes into one gaze for the dragon.
  - Tiger and Dragon use all 51 movement scores. The remaining entry, `_neutral`, represents rest. The dragon's bite target follows its muzzle and lower jaw. Both masks use the raw `jawOpen` score to trigger a bite.

### Geometry
- Liquid chrome, Molten lava, Cybernetic and Tiger use one subdivision pass to turn 898 triangles into 3,592. The lips and eyelids have separate boundaries so the two sides can open independently.
- Motion is filtered at display refresh rate. Small changes get more smoothing, while fast head movements and closing eyelids get less. Losing tracking resets the filter.
- Blinks and bites use the latest detector scores. A second shot needs both blink scores below 0.30 first. A second bite needs the jaw score below 0.27 first.
- 478 base landmarks pre-allocated up to `MAX_LANDMARKS = 4780` (10× density)
- `dotDensity > 1` uses **barycentric supersampling** on the face mesh tesselation — extra dots are stable (pre-baked `randBuf`) and track face movement
- `dotDensity < 1` subsamples by stride

### Laser system
- Forehead, chin and cheek landmarks give the face normal. Turning the head moves the reticle across the food plane.
- By default, a blink hits the nearest unscored food within `LASER_HIT_RADIUS` of the reticle.
- Enable **snap aim** on the start screen or during play to lock onto the food closest to your head aim, regardless of distance. Only items with their center on screen qualify. The green reticle follows the selected item. Turn to change targets and blink to fire. With no visible food, the reticle returns to your head aim.
- A Three.js shader projects the tracked eyes and the fixed impact point into screen space. It renders two converging beams, eye flares and impact sparks. The pulse fades over `LASER_VISIBLE_MS` independently of the frame-based cooldown. The shark preview uses a copy of the shader material so the demo never triggers a game shot.

### Shader uniforms (JS → GLSL)
| Uniform | Type | Purpose |
|---|---|---|
| `time` | float | Animation clock |
| `colorMode` | int | 0=rainbow, 1=pink/purple, 2=gold/blue, 3=cyan/lime |
| `rippleSpeed` | float | Wave animation speed |
| `rippleIntensity` | float | Wave displacement amplitude |
| `gradientStart/End` | float | Y-axis gradient band |
| `pointSize` | float | Dot size in pixels |
| `expressionColor` | vec3 | Expression-driven color tint |
| `expressionStrength` | float | Blend weight for expression color |

## Key constants
```js
JAW_THRESHOLD   = 0.38   // mouth open score for bite
BLINK_THRESHOLD = 0.45   // eye blink score for laser
LASER_COOLDOWN  = 30     // frames (~0.5s at 60fps)
LASER_HIT_RADIUS = 0.32  // world units around the reticle
LASER_VISIBLE_MS = 310   // pulse and afterglow
GRAVITY         = 0.0007 // for "drop dots" animation
```

## Files
- `not-the-lawnmowerman.html` — controls, camera, game and render loop
- `face-styles.js` — procedural materials, features and landmark deformation
- `tiger-motion.js` — tiger muzzle, cheek, brow and eyelid movements and camera-free preview
- `dragon.js` — articulated dragon geometry, animated eyes and jaw, and game attachment points
- `shark.js` — great white head, fins, hinged jaw, laser lenses and bite target
- `face-mesh.js` — subdivision of the moving surface and texture coordinates
- `face-motion.js` — adaptive landmark smoothing and lip and eyelid closure
- `tests/face-motion.test.mjs` — run with `node --test tests/face-motion.test.mjs` to check geometry, motion and tracking recovery without a camera
- `ring-light.js` — screen light controls and webcam brightness sampling
- `models/reference-face.js` — geometry adapted from [MediaPipe’s canonical face model](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) under the [Apache 2.0 license](models/LICENSE-mediapipe.txt)
- `style.css` — shared UI styles
- `style-ntlm.css` — page-specific styles (HUD, overlays, laser bar, flash effects)
- `sounds/bite.mp3` — bite SFX
- `sounds/gameover.mp3` — game over SFX

## Dependencies (CDN, no install)
- `three@0.153.0` — UMD build, loaded as global `THREE`
- `@mediapipe/tasks-vision@0.10.3` — ES module import for `FaceLandmarker` + `FilesetResolver`
- MediaPipe WASM + model served from Google Storage / jsDelivr CDN
