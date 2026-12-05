# Performance

## Benchmark setup

The benchmark runs a 960 × 560 CSS-pixel scene in Google Chrome on Windows with an NVIDIA GeForce RTX 5060 using ANGLE and Direct3D 11. The background is a high-contrast canvas. One object moves every frame. Multi-object cases contain four overlapping objects. Each case warms up for 800 ms and records about 2.8 seconds.

| Scenario | Render buffer | FPS | Frame interval p95 | CPU p95 |
|---|---:|---:|---:|---:|
| High, one object, DPR 1 | 960 × 560 | 100 | 10.1 ms | 0.2 ms |
| High, four objects, DPR 1 | 960 × 560 | 100 | 10.1 ms | 0.2 ms |
| High, four objects, adaptive, DPR 2 | 1920 × 1120 | 100 | 10.1 ms | 0.2 ms |
| Low, four objects, DPR 1 | 643 × 375 | 100 | 10.1 ms | 0.2 ms |
| High, four objects, reactive rendering capped at 60 FPS | 960 × 560 | 60 | 20.1 ms | 0.2 ms |

The baseline run used Chrome 158.0.8127.38. The first four cases call `render()` from `requestAnimationFrame` on a display running at about 100 Hz. The final case uses the engine's frame scheduler. The frame interval under a cap depends on the display refresh rate. GPU timing is recorded when the driver provides the timer extension. [Baseline data](../artifacts/benchmark.json)

## Dispersion and fusion

The follow-up run used Chrome 158.0.8127.91 with the same GPU. The scheduler was capped at 60 FPS. Each fusion case included an SVG shape.

| Scenario | Render buffer | FPS | Frame interval p95 | Optical passes, last frame |
|---|---:|---:|---:|---:|
| Four separate layers | 960 × 560 | 60.1 | 20.1 ms | 4 |
| Crystal Dispersion | 960 × 560 | 60.0 | 20.1 ms | 4 |
| Liquid Metaballs | 960 × 560 | 60.2 | 20.1 ms | 1 |
| Liquid Metaballs, adaptive, DPR 2 | 1920 × 1120 | 60.0 | 20.1 ms | 1 |

CPU render time at p95 rose from 0.2 ms to 0.3 ms in the fusion case. The first merge can also incur a one-time shader compilation delay. Adaptive rendering retained the full buffer at DPR 2 in this run. [Follow-up data](../artifacts/benchmark-optics-update.json)

## Render costs

- Quality presets adjust buffer scale, blur sampling, and signed distance field (SDF) resolution. Adaptive rendering lowers the framebuffer resolution when needed.
- The compositor reuses two framebuffers and restricts drawing to affected rectangles. Each overlapping layer can sample the layer drawn before it.
- Primitives are evaluated in GLSL. Complex SDF textures use a bounded cache. Static sources are reused and video frames are uploaded when the video time changes.
- The reactive loop pauses for hidden tabs or offscreen canvases. Static scenes redraw on changes, pointer input, or explicit invalidation.
- Tests count owned GL textures, framebuffers, programs, and vertex arrays after disposal, and compare the frame before and after context restoration. The tests do not cover long-running heap profiles or mobile hardware performance.

With Studio running, use `npm run benchmark`. To run with a visible browser from PowerShell, first set `$env:LIQUID_GLASS_HEADED='1'`. The current benchmark saves results to `artifacts/benchmark-optics-update.json`.
