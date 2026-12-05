# Integration guide

## Align glass with an HTML control

Put the canvas and the control in a container with `position: relative`. Stretch the canvas across the container and give it `pointer-events: none`. Position the control above it and keep its keyboard focus visible.

~~~js
function syncGlass(element, canvas, glass) {
  const box = element.getBoundingClientRect();
  const scene = canvas.getBoundingClientRect();
  glass.update({
    x: box.left - scene.left,
    y: box.top - scene.top,
    width: box.width,
    height: box.height,
  });
}
~~~

Call `syncGlass()` when the control moves or resizes. A `ResizeObserver` handles size changes. Call it separately when scrolling or layout changes move the control without resizing it. Convert pointer coordinates into the same canvas-relative space for `engine.setPointer(x, y)`. When the pointer leaves, pass `false` as the third argument.

In a framework component, keep references to the engine and its objects alongside the canvas ref. Initialize them once the canvas is mounted, apply changes with `glass.update()`, and call `engine.dispose()` on unmount.

## Render on your own schedule

Pass `autoStart: false` if the host application already owns the frame loop. Draw the background to a source canvas, call `engine.refreshBackground()`, and call `engine.render(time)` with the frame time in milliseconds. Apply object updates before rendering. If your background changes infrequently, the automatic mode can render only when needed.

An external `WebGLTexture` must belong to the same context as the engine. `textureBackground()` takes a callback that receives that context. Recreate owned textures when the context is restored. The application remains responsible for deleting them.

## Video and desktop applications

`videoBackground(video)` reads frames from an `HTMLVideoElement` that the host controls. Use `setBackground()` to switch sources. For a local file, create a Blob URL and release it with `URL.revokeObjectURL()` after use.

In Electron, use the library in the renderer process. In Tauri, import it from the web frontend. Check that the target environment can create a `webgl2` context and provide an appropriate UI when WebGL 2 is unavailable. Native controls outside the WebView cannot supply pixels to this engine directly.

## Restore a scene from JSON

Save a scene in Studio with **Export JSON** and pass the text to `parseConfig(json)`. Pass `settings`, `fusion`, and `lights` to the constructor. Call `engine.add()` for each entry in `objects` and restore `fusionLinks` by looking up the returned objects by index. The file stores the backdrop identifier. Resolve that name to an actual media source in your application.

[Engine and scene API](api.md#engine-and-scene) · [Material settings](materials.md)
