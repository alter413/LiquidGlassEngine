# API reference

## Engine and scene

`new LiquidGlassEngine(canvas, options?)` takes an existing `HTMLCanvasElement`. Positions and dimensions use CSS pixels, with the origin at the top left and Y increasing downwards. Object rotation is in radians around the center. `autoStart` and `observe` default to `true`. Set `powerPreference` and `preserveDrawingBuffer` when creating the engine to control WebGL context creation.

| API | Behavior |
|---|---|
| `engine.add({ x, y, width, height, shape?, material?, rotation?, visible?, fusionGroup? })` | Adds a layer and returns a `GlassObject`. |
| `object.update(patch)`, `engine.update(object, patch)` | Updates the supplied fields. A material patch preserves the other material values. |
| `object.contains(x, y)`, `object.distanceAt(x, y)` | Tests or measures the signed distance to the object's own contour, including rotated shapes and cutouts. |
| `engine.hitTest(x, y)` | Returns the topmost visible object at the point. A fused bridge by itself has no object to pick. |
| `object.remove()`, `engine.remove(object)`, `engine.clear()` | Removes one object or clears the scene. |
| `engine.bringToFront(object)`, `engine.objects` | Moves an object to the top or returns a snapshot of the layer list. |
| `engine.setBackground(source)`, `engine.refreshBackground()` | Replaces the backdrop or requests a fresh upload of a static source. Pass `null` to clear it. |
| `engine.setLights(lights)` | Sets up to four `point` or `directional` lights. For point lights, `x` and `y` are normalized to the scene. For directional lights, they describe the direction. `z` sets the elevation. |
| `engine.setPointer(x, y, active = true)` | Sets the pointer used by materials with pointer-driven highlights or deformation. |
| `engine.resize(width?, height?, dpr?)` | Measures the canvas or uses explicit CSS dimensions and device pixel ratio. |
| `engine.setSettings(patch)`, `engine.settings` | Updates or reads render quality, resolution, adaptation, the FPS cap, and animation. |
| `engine.start()`, `engine.stop()`, `engine.invalidate()`, `engine.render(time?)` | Starts or stops automatic rendering, requests a frame, or renders immediately. Manual frame times are in milliseconds. |
| `engine.stats`, `engine.contextLost`, `engine.gl` | Exposes performance counters, context status, and the canvas's WebGL 2 context. |
| `engine.dispose()` | Stops rendering, releases GPU resources, and removes internal listeners. |

The canvas emits `liquidglasscontextlost`, `liquidglasscontextrestored`, and `liquidglasserror`. On `liquidglasserror`, inspect `event.detail`. The engine reallocates its resources and reloads the configured backdrop after restoration. If you supply a WebGL texture, recreate it in your application after a context loss.

## Background sources

- `imageBackground(url, { fit, crossOrigin, signal })` loads an image or object URL. Cross-origin servers must allow CORS.
- `videoBackground(video, fit)` reads an HTML video element, including a playable stream. The application manages playback and releases the video or stream.
- `mediaBackground(canvasOrImage, { fit, dynamic })` accepts WebGL-compatible sources such as Canvas, OffscreenCanvas, and ImageBitmap. Use `refreshBackground()` after an occasional update or `dynamic: true` for a continuously updated canvas.
- `textureBackground(getTexture, { width, height, fit, flipY, dynamic })` reads a texture from the engine's own context, which it passes to `getTexture`. The caller retains ownership. To share output from another context, pass it through a supported canvas, bitmap, or pixel copy.
- `domBackground(element, { rasterize, fit, dynamic })` accepts a canvas, image, video, self-contained inline SVG, or an element that the application's `rasterize` callback can convert to pixels. For a live DOM layer, update the supplied canvas or take another snapshot.
- `captureDisplay(options)` asks the user to select a screen or window in a secure context. Call it from a user gesture and call the returned `stop()` to release its tracks. The captured area can include the glass itself. [Screen Capture API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)

The fit modes are `cover`, `contain`, and `stretch`. Browsers do not provide general pixel access to arbitrary HTML, third-party iframes, or DRM video. Use a backdrop rendered by your own application when exact pixel alignment matters.

## Geometry

The built-in shapes are `rectangle`, `circle`, `ellipse`, `capsule`, `squircle`, `polygon`, `bubble`, `svg`, `custom`, `union`, `subtract`, and `morph`. A rectangle accepts a scalar radius or `radius: [topLeft, topRight, bottomRight, bottomLeft]` in CSS pixels. A regular polygon accepts `sides` and a `rotation` in degrees. `polygon.points` and `custom.contours` use normalized coordinates.

~~~js
const ring = {
  type: 'subtract',
  children: [
    { shape: { type: 'squircle', exponent: 4 } },
    { shape: { type: 'circle' }, rect: [0.27, 0.27, 0.46, 0.46] },
  ],
};

const outline = {
  type: 'svg',
  viewBox: [0, 0, 100, 100],
  fillRule: 'evenodd',
  d: 'M50 2 L98 38 L80 97 L20 97 L2 38 Z M50 30 A 15 15 0 1 1 49.99 30 Z',
};
~~~

SVG paths scale to the object's box on both axes. With `union` and `subtract`, pass each child an optional `rect` as normalized `[x, y, width, height]`. `smooth` rounds the junction in CSS pixels. Use `custom` contours or an SVG path for a new shape without modifying the engine. To add an analytic signed distance field (SDF), extend `Shape`, `assertShape`, and `makeShapeDistance`. For a GPU analytic implementation, also extend `getAnalyticShape` and the shape code in `src/shaders.ts`. `distanceToShape`, `makeShapeDistance`, and `compileShape` are public.

## Presets, configuration, and animation

`defaultMaterial`, `materialParameters`, `resolveMaterial(patch, base?)`, `presets`, and `getPreset(id)` work without a canvas. To define a material, start with a preset or the defaults and supply overrides. Add built-in presets in `src/presets.ts`. [Material parameter reference](materials.md)

Use `serializeConfig(scene)`, `parseConfig(json)`, and `normalizeConfig(value)` to validate and exchange scene data. Version 1 stores `objects` and can also store `settings`, `lights`, `background` as a backdrop ID, `stage` as the original scene dimensions, and fusion settings and links. Source pixels, video streams, and external textures are supplied separately.

`animateGlass(object, target, { duration, easing, signal, respectReducedMotion })` interpolates the position, size, rotation, material, and shape. The returned handle provides `cancel()`, `finish()`, and a `finished` promise. A new animation on that object interrupts the previous one. The engine's `animation` setting controls procedural motion, including `ripple` and `elastic`. Use the handle or an abort signal to stop an application-driven transition.

## Edge chromatic aberration

The shader computes three refraction paths from the surface normal. `dispersion` varies the index of refraction across channels. `aberration` adds a lateral shift along the ray. `dispersionRed`, `dispersionGreen`, and `dispersionBlue` set independent signed channel offsets. `dispersionWidth` and `dispersionFalloff` set the band and its fade toward the center. `dispersionCenter` is zero by default. `dispersionThickness` and `dispersionCurvature` set how thickness and curvature affect the separation.

Set `dispersionEnabled: 0` or `dispersionMaxShift: 0` to remove RGB separation while keeping the other material effects. Use a dark-on-light line or light text over a dark backdrop to tune the band. [Khronos material dispersion](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_dispersion)

## Liquid Metaballs

~~~js
const engine = new LiquidGlassEngine(canvas, {
  background,
  fusion: { mode: 'proximity', distance: 56, bridgeThickness: 30, viscosity: 0.6 },
});

const first = engine.add({
  x: 90, y: 120, width: 120, height: 120,
  shape: { type: 'circle' },
  fusionGroup: 'droplets',
  material: { thickness: 24 },
});
const second = engine.add({
  x: 222, y: 131, width: 130, height: 92,
  shape: { type: 'capsule' },
  fusionGroup: 'droplets',
  material: { thickness: 32 },
});

// Connect and disconnect the objects explicitly in manual mode.
engine.setFusion({ mode: 'manual' });
engine.setFusionLink(first, second, true);
engine.setFusionLink(first, second, false);
~~~

`disabled` renders separate layers. `proximity` links nearby contours in the same group. `manual` uses explicit links between objects in the same group. An empty `fusionGroup` excludes an object. Links are transitive and each connected component can contain up to `MAX_FUSION_MEMBERS` (12). Additional members render in other groups or as separate bodies. Move the linked objects into range to form a visible bridge.

The shader builds a smooth union from analytic and texture-based distance fields, then computes normals, refraction, dispersion, lighting, and shadows for the merged surface. With `materialMix: 1`, blend weights interpolate the material across the surface. At `0`, the top member supplies the material for the entire component. When animation is enabled, a spring follows the changing link strength. With animation disabled, the renderer uses the equilibrium strength. The component is drawn at the depth of its topmost member. Proximity detection is approximate for highly concave contours and shapes with disconnected islands. Use manual links when automatic grouping needs more control. [Wyvill et al., implicit blending](https://pages.cpsc.ucalgary.ca/~blob/ps/blobtree.pdf)

Read the active settings from `engine.fusion` and the manual links from `engine.fusionLinks`. Change membership with `object.update({ fusionGroup: 'group-name' })`. Version 1 scene JSON accepts `fusion`, `fusionGroup` on objects, and `fusionLinks` as pairs of indices into `objects`. Scenes without those fields still load with fusion disabled. Some presets have a `fusion` property. Pass that property to the engine separately from the preset's `material`.

| Setting | Effect |
|---|---|
| `distance`, `attraction` | Set how far apart contours can establish a link and how strongly the link responds as they approach. |
| `smoothness`, `bridgeThickness` | Control SDF blending and the width of the bridge. |
| `tension` | Pulls the bridge inward and raises the surface response frequency. |
| `elasticity`, `viscosity`, `inertia` | Set spring response, damping, and how long motion persists. |
| `joinSpeed`, `splitSpeed` | Set separate response speeds for joining and splitting. |
| `oscillations` | Sets the amount of contour motion after a split. |
| `materialMix` | Sets how much the source materials blend over the merged surface. |

## Rendering limits

The shader builds a surface from a central curve and an SDF bevel. It computes the refraction angle, Fresnel term, and absorption along the estimated travel path. Two framebuffer layers let one glass object refract glass that has already been drawn underneath it. Objects are drawn inside tight bounds. Analytic shapes skip distance-field textures, and rasterized SDFs are cached.

The model operates in screen space. It approximates caustics locally and samples background pixels within the supplied texture. Camera perspective, scene depth, off-screen reflections, and physically traced caustics require a 3D renderer. Large or thin contours can need a higher `quality` or `textureScale`. Morphing complex paths can cost more CPU time than moving or rotating an object.

WebGL 2 is required. Keep a working HTML or canvas interface in environments where context creation fails. For desktop shells and other application hosts, see the [integration guide](integration.md).
