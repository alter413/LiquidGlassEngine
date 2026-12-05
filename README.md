# Liquid Glass Engine

A TypeScript library for rendering refractive glass over images, video, and canvas content. Place its WebGL 2 canvas behind HTML controls, or use it as an optical layer in a canvas-based application.

Glass shapes can be primitives, SVG paths, or custom contours. The shader samples the scene behind each shape, including glass layers already drawn there. Refraction works with zero blur. Edge dispersion splits the RGB sampling paths, and nearby shapes in the same fusion group can form one optical surface. The library has no runtime dependencies.

## Add this with a coding agent

Send this to a coding agent that has access to your project:

~~~text
Add Liquid Glass Engine to this project using the integration steps in
https://github.com/alter413/LiquidGlassEngine#add-this-with-a-coding-agent
Choose where it fits, make the code changes, and verify it in the running app.
~~~

1. Inspect the host project and apply the effect to the requested element. If none is named, choose one existing button, card, or navigation panel with a suitable backdrop. Start with the `classic` preset.
2. Clone this repository outside the host project. With Node.js 20.19 or later, run `npm ci` and `npm pack`. Put the resulting archive in the host project's vendor directory and install it as a relative file dependency with the host's package manager, keeping the archive and lockfile together in the project. Without a bundler, copy the built `dist/liquid-glass.js` and the MIT license into the app and import the module directly. [Installation example](#install-in-an-application)
3. Use a backdrop the app can supply as an image, video, or canvas. Mount the glass canvas behind the existing control, keep pointer and keyboard interaction on the control, align the glass after layout changes, and dispose of the engine on unmount. Keep the existing styling as a fallback if WebGL 2 or the backdrop is unavailable. [HTML example](examples/module.html) · [Integration guide](docs/integration.md)
4. Run the host project's checks and open the affected screen in Google Chrome. Verify that the backdrop visibly bends at the edge, the glass stays aligned after resizing, and the original control still works. Report the changed files and the checks you ran.

## Optical gallery

These are full-frame captures of Liquid Glass Engine running in Google Chrome. The engine refracts procedural Canvas backdrops. Select a frame to open it at full resolution.

| Clear refraction | Edge dispersion |
|---|---|
| [![Clear glass bends diagonal ridges while keeping the center in focus](docs/gallery/clear-refraction.webp)](docs/gallery/clear-refraction.webp) | [![A glass capsule separates RGB around the edges of white letters](docs/gallery/edge-dispersion.webp)](docs/gallery/edge-dispersion.webp) |
| A polished bevel bends the ribs while the center stays sharp at zero blur. | White lettering splits into color along the bevel. |

| Frosted glass | Convex lens |
|---|---|
| [![A frosted squircle diffuses red and violet ribbons beneath it](docs/gallery/frosted-glass.webp)](docs/gallery/frosted-glass.webp) | [![A round convex lens enlarges a brass grid](docs/gallery/convex-lens.webp)](docs/gallery/convex-lens.webp) |
| The satin surface softens the light passing through it. | Positive curvature enlarges the grid inside the lens. |

| Concave lens | Liquid fusion |
|---|---|
| [![A concave lens compresses a blue radial pattern](docs/gallery/concave-lens.webp)](docs/gallery/concave-lens.webp) | [![Three glass shapes meet and refract lines across a continuous surface](docs/gallery/liquid-fusion.webp)](docs/gallery/liquid-fusion.webp) |
| Negative curvature compresses the rings of a radial target. | Three shapes join with continuous highlights and refraction across the bridges. |

| Thick crystal | Smoke glass |
|---|---|
| [![Two overlapping crystal shapes reflect amber light along thick bevels](docs/gallery/thick-crystal.webp)](docs/gallery/thick-crystal.webp) | [![Dark tinted glass attenuates light from a warm striped backdrop](docs/gallery/smoke-glass.webp)](docs/gallery/smoke-glass.webp) |
| A thick bevel reveals a second internal reflection where the light grazes the glass. | Absorption darkens the scene beneath a smoked, tinted surface. |

## Run Studio

Use Node.js 20.19 or later.

~~~sh
git clone https://github.com/alter413/LiquidGlassEngine.git
cd LiquidGlassEngine
npm ci
npm run dev
~~~

Open [Studio on localhost](http://127.0.0.1:4173/) in Google Chrome. In **Chromatic Optics**, move the glass edge across the white symbols and toggle dispersion. In **Liquid Fusion**, drag the shapes together and pull them apart. The inspector updates the scene as you edit it. Use **Export JSON** to save the scene or **Get code** to copy an integration example. **Compare reference** shows the live result beside a baseline render.

## Install in an application

Run `npm pack` in the checkout after installing dependencies. Install the resulting archive in your application.

~~~sh
npm install ./liquid-glass-engine-0.2.0.tgz
~~~

Add `<canvas id="scene" style="width: 100%; height: 320px"></canvas>` to your page. Replace the image URL with your own backdrop.

~~~js
import { LiquidGlassEngine, imageBackground, getPreset } from 'liquid-glass-engine';

const canvas = document.querySelector('#scene');
const background = await imageBackground('/images/backdrop.webp');
const engine = new LiquidGlassEngine(canvas, { background });

const glass = engine.add({
  x: 32, y: 40, width: 240, height: 96,
  shape: { type: 'capsule' },
  material: { ...getPreset('classic').material, thickness: 32, blur: 0 },
});

glass.update({ x: 48, material: { dispersion: 0.18 } });
// Call engine.dispose() when the scene is removed.
~~~

Positions and sizes are in CSS pixels relative to the canvas. For a page without a bundler, `dist/liquid-glass.js` is an ES module and `dist/liquid-glass.global.js` exposes `window.LiquidGlass`. Call `defineLiquidGlassElement()` to register `<liquid-glass>`. The element accepts `src`, `preset`, and `radius`. Its children remain regular, interactive HTML.

## Configure the glass

| Setting | What it changes |
|---|---|
| `thickness`, `ior` | Ray travel distance and the amount of refraction. |
| `curvature`, `refractionWidth` | The lens profile and the transition to the bevel. Negative curvature gives a concave lens. |
| `frost`, `blur` | Light scattering and the softness of the transmitted image. |
| `tint`, `tintStrength`, `absorption` | Color filtering and how much light the material absorbs. |
| `reflection`, `fresnel`, `highlight` | Reflections and the brightness of grazing highlights. |
| `dispersionEnabled`, `dispersion`, `dispersionWidth` | Whether RGB channels separate, how far they shift, and how wide the effect is at the edge. |
| `shape` | The outline, including independent corner radii, SVG paths, cutouts, unions, and morphs. |

Start with one of the 30 presets and pass changed fields to `glass.update()`. To fuse objects, assign them the same nonempty `fusionGroup`. `engine.setFusion({ mode: 'proximity' })` joins them when they approach. In `manual` mode, `engine.setFusionLink(a, b, true)` connects a pair and `false` removes the link. [Material settings](docs/materials.md) · [API, shapes, and fusion](docs/api.md)

## Embed it in an interface

Place the canvas behind your HTML controls. Use the difference between the control's bounding rectangle and the canvas rectangle to position the glass. Use one engine per scene and update its objects when the layout changes. The HTML controls handle text, focus, and clicks. [HTML button example](examples/module.html) · [Web Component example](examples/component.html)

Use `mediaBackground()` for a canvas you draw yourself, `videoBackground()` for an HTML video element, or `textureBackground()` for a texture in the same WebGL 2 context. The engine can refract pixels from the supplied source. Arbitrary DOM pixels behind the canvas are unavailable to it. Cross-origin images need CORS permission. [Background sources](docs/api.md#background-sources)

For Electron, Tauri, or another WebView, run the engine in the web layer and check that the target supports WebGL 2. Create it after the canvas mounts and dispose of it when the window or route closes. [Integration guide](docs/integration.md)

## Build and test

| Command | Output |
|---|---|
| `npm run build` | JavaScript bundles, TypeScript declarations, and JSON presets in `dist/`. |
| `npm run build:studio` | Static Studio build in `dist-studio/`. |
| `node scripts/build-standalone.mjs` | A single HTML file with embedded assets, built from `dist-studio/`. |
| `npm run typecheck` | TypeScript checks. |
| `npm test` | Unit tests and browser tests in an installed copy of Google Chrome. |

[Visual checks](docs/visual.md) · [Performance](docs/performance.md) · [MIT License](LICENSE)
