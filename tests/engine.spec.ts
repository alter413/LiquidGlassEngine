import { expect, test as base, type Page } from '@playwright/test';
import type {} from './engine-fixture.js';
import type { LiquidGlassElement } from '../src/index.js';

const test = base.extend<{ enginePage: Page }>({
  enginePage: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/tests/engine.html');
    await page.waitForFunction(() => !!window.glassTest);
    await use(page);
    expect(errors).toEqual([]);
  },
});

test('Chrome renders visible refraction at zero blur without static frame flicker', async ({ enginePage }) => {
  const result = await enginePage.evaluate(() => {
    const { api, neutral, backdrop, surface, pixels, pixel, differences } = window.glassTest;
    const engine = new api.LiquidGlassEngine(surface(192, 144), {
      background: api.mediaBackground(backdrop(192, 144).canvas, { fit: 'stretch' }),
      autoStart: false, observe: false, settings: { animation: false },
    });
    engine.resize(192, 144, 1);
    engine.render(0);
    const before = pixels(engine.gl);
    const cornerBefore = pixel(engine.gl, 5, 5);
    const glass = engine.add({
      x: 34, y: 30, width: 124, height: 85, shape: { type: 'rectangle', radius: 25 },
      material: { ...neutral, ior: 1.65, thickness: 47, distortion: 1.27, curvature: 1.1 },
    });
    engine.render(16.7);
    const refracted = pixels(engine.gl);
    const cornerAfter = pixel(engine.gl, 5, 5);
    engine.render(2016.7);
    const steady = pixels(engine.gl);
    glass.update({ material: { ior: 1 } });
    engine.render(2033.4);
    const neutralImage = pixels(engine.gl);
    const details = {
      refractedPixels: differences(before, refracted, 4),
      flickeringPixels: differences(refracted, steady),
      undistortedPixels: differences(before, neutralImage, 1),
      cornerBefore, cornerAfter,
      blur: glass.material.blur,
      error: engine.gl.getError(),
    };
    engine.dispose();
    return details;
  });
  expect(result.refractedPixels).toBeGreaterThan(3_000);
  expect(result.cornerAfter).toEqual(result.cornerBefore);
  expect(result.flickeringPixels).toBe(0);
  expect(result.undistortedPixels).toBe(0);
  expect(result.blur).toBe(0);
  expect(result.error).toBe(0);
});

test('layered objects transmit lower glass, honor draw order and hit test through a hole', async ({ enginePage }) => {
  const result = await enginePage.evaluate(() => {
    const { api, neutral, backdrop, surface, pixel } = window.glassTest;
    const engine = new api.LiquidGlassEngine(surface(160, 128), {
      background: api.mediaBackground(backdrop(160, 128, '#8090a0').canvas),
      autoStart: false, observe: false,
    });
    engine.resize(160, 128, 1);
    const back = engine.add({ x: 25, y: 15, width: 80, height: 75, material: { ...neutral, brightness: .5 } });
    const front = engine.add({ x: 70, y: 43, width: 76, height: 75, material: { ...neutral, brightness: .5 } });
    engine.render();
    const colors = [[5, 5], [62, 45], [88, 62], [132, 85]].map(([x, y]) => pixel(engine.gl, x, y)[0]);
    const initialTop = engine.hitTest(85, 65)?.id;
    engine.bringToFront(back);
    const reorderedTop = engine.hitTest(85, 65)?.id;
    front.remove();
    back.update({
      x: 40, y: 20, width: 90, height: 90, rotation: Math.PI / 3,
      shape: { type: 'subtract', children: [{ shape: { type: 'circle' } }, { shape: { type: 'circle' }, rect: [.3, .3, .4, .4] }] },
    });
    engine.render();
    const hole = pixel(engine.gl, 85, 65)[0];
    const ring = pixel(engine.gl, 85, 30)[0];
    const throughHole = engine.hitTest(85, 65) === undefined;
    const onRing = engine.hitTest(85, 30)?.id === back.id;
    engine.clear();
    engine.render();
    const stats = engine.stats;
    engine.dispose();
    return { colors, initialTop, reorderedTop, front: front.id, back: back.id, hole, ring, throughHole, onRing, stats };
  });
  expect(result.colors).toEqual([128, 64, 32, 64]);
  expect(result.initialTop).toBe(result.front);
  expect(result.reorderedTop).toBe(result.back);
  expect(result.hole).toBe(128);
  expect(result.ring).toBe(64);
  expect(result.throughHole).toBe(true);
  expect(result.onRing).toBe(true);
  expect(result.stats.objectsDrawn).toBe(0);
  expect(result.stats.textures).toBe(4);
});

test('every shape and preset renders and material extremes preserve a valid GL state', async ({ enginePage }) => {
  const result = await enginePage.evaluate(() => {
    const { api, backdrop, surface, shapes, pixels, differences } = window.glassTest;
    const engine = new api.LiquidGlassEngine(surface(144, 108), {
      background: api.mediaBackground(backdrop(144, 108).canvas),
      autoStart: false, observe: false, settings: { quality: 'medium' },
    });
    engine.resize(144, 108, 1);
    engine.render();
    const background = pixels(engine.gl);
    const glass = engine.add({ x: 25, y: 14, width: 94, height: 80, material: { ...api.defaultMaterial } });
    const issues: string[] = [];
    const shapeChanges = shapes.map(shape => {
      glass.update({ shape });
      engine.render();
      const error = engine.gl.getError();
      if (error || engine.stats.objectsDrawn !== 1) issues.push(`${shape.type}:${error}`);
      return differences(background, pixels(engine.gl), 3);
    });
    glass.update({ shape: { type: 'squircle', exponent: 4.5 } });
    const signatures = new Set<number>();
    for (const preset of api.presets) {
      glass.update({ material: preset.material });
      engine.render();
      const values = pixels(engine.gl);
      let signature = 0;
      for (let i = 0; i < values.length; i++) signature = Math.imul(signature, 31) + values[i] | 0;
      signatures.add(signature);
      if (engine.gl.getError() || engine.stats.objectsDrawn !== 1) issues.push(preset.id);
    }
    let extremeStates = 0;
    for (const [key, parameter] of Object.entries(api.materialParameters)) {
      const extremes = parameter.kind === 'number' ? [parameter.min, parameter.max] : ['#000000', '#ffffff'];
      for (const value of extremes) {
        glass.update({ material: { ...api.defaultMaterial, [key]: value } });
        engine.render();
        if (engine.gl.getError() || glass.material[key as keyof typeof glass.material] !== value) {
          issues.push(`${key}:${value}`);
        }
        extremeStates++;
      }
    }
    engine.dispose();
    return { issues, shapeChanges, signatures: signatures.size, presetCount: api.presets.length, extremeStates };
  });
  expect(result.issues).toEqual([]);
  expect(result.shapeChanges).toHaveLength(13);
  expect(Math.min(...result.shapeChanges)).toBeGreaterThan(700);
  expect(result.presetCount).toBe(30);
  expect(result.signatures).toBe(result.presetCount);
  expect(result.extremeStates).toBe(86);
});

test.describe('high density canvas', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 420, height: 320 } });

  test('DPR, explicit resize, quality, and texture scale update the live scene', async ({ enginePage }) => {
    const result = await enginePage.evaluate(() => {
      const { api, surface, backdrop, neutral, pixel } = window.glassTest;
      const canvas = surface(144, 96);
      const engine = new api.LiquidGlassEngine(canvas, {
        background: api.mediaBackground(backdrop(80, 48, '#8090a0').canvas, { fit: 'stretch' }),
        autoStart: false, observe: false, settings: { adaptive: false, quality: 'high' },
      });
      const glass = engine.add({ x: 10, y: 6, width: 36, height: 30, material: { ...neutral, brightness: .5 } });
      engine.render();
      const initial = [engine.stats.width, engine.stats.height, pixel(engine.gl, 60, 44)[0]];
      engine.resize(205, 132, 1.5);
      glass.update({ x: 45, y: 12, width: 86, height: 65, shape: { type: 'bubble' } });
      engine.setSettings({ quality: 'ultra', textureScale: 1.25 });
      engine.render();
      const resized = [engine.stats.width, engine.stats.height, pixel(engine.gl, 120, 55)[0], engine.stats.textures];
      engine.setSettings({ quality: 'low', resolutionScale: .85, textureScale: .5, adaptive: true });
      engine.render();
      const low = [engine.stats.width, engine.stats.height, engine.stats.renderScale, engine.gl.getError()];
      engine.dispose();
      return { initial, resized, low, dpr: window.devicePixelRatio };
    });
    expect(result.dpr).toBe(2);
    expect(result.initial).toEqual([288, 192, 64]);
    expect(result.resized).toEqual([308, 198, 64, 5]);
    expect(result.low[0]).toBeLessThan(260);
    expect(result.low[1]).toBeLessThan(160);
    expect(result.low[2]).toBeLessThan(1);
    expect(result.low[3]).toBe(0);
  });
});

test('canvas, image, DOM SVG, external texture and current video frames reach WebGL', async ({ enginePage }) => {
  const result = await enginePage.evaluate(async () => {
    const { api, surface, backdrop, pixel } = window.glassTest;
    const { canvas, context } = backdrop(48, 32, '#ee2414');
    const display = surface(96, 64);
    const engine = new api.LiquidGlassEngine(display, { autoStart: false, observe: false });
    engine.resize(96, 64, 1);
    const gl = engine.gl;
    const sample = () => { engine.render(); return pixel(gl, 48, 32); };
    const recolor = (hex: string) => {
      context.fillStyle = hex;
      context.fillRect(0, 0, canvas.width, canvas.height);
    };
    engine.setBackground(api.mediaBackground(canvas, { fit: 'stretch' }));
    const red = sample();
    recolor('#159a32');
    const stillRed = sample();
    engine.refreshBackground();
    const green = sample();
    recolor('#215cd0');
    engine.setBackground(await api.imageBackground(canvas.toDataURL(), { fit: 'stretch' }));
    const blue = sample();
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '48');
    svg.setAttribute('height', '32');
    svg.innerHTML = '<rect width="100%" height="100%" fill="#d89329"/>';
    engine.setBackground(await api.domBackground(svg, { fit: 'stretch' }));
    const ochre = sample();
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([37, 166, 173, 255]));
    engine.setBackground(api.textureBackground(() => texture, { width: 1, height: 1, fit: 'stretch' }));
    const aqua = sample();
    recolor('#e72740');
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    const stream = canvas.captureStream(0);
    const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
    video.srcObject = stream;
    document.body.append(video);
    const timeout = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    let videoRed: number[] = [];
    let videoGreen: number[] = [];
    async function waitColor(channel: number, color: string) {
      for (let frame = 0; frame < 45; frame++) {
        track.requestFrame();
        recolor(color);
        await timeout(23);
        const rgba = sample();
        if (rgba[channel] > 170 && rgba[channel === 0 ? 1 : 0] < 110) return rgba;
      }
      return sample();
    }
    try {
      track.requestFrame();
      recolor('#e72740');
      await video.play();
      engine.setBackground(api.videoBackground(video, 'stretch'));
      videoRed = await waitColor(0, '#e72740');
      videoGreen = await waitColor(1, '#2ee645');
    } finally {
      stream.getTracks().forEach(track => track.stop());
      video.pause();
      video.srcObject = null;
      video.remove();
    }
    const glError = gl.getError();
    engine.dispose();
    const keptTexture = gl.isTexture(texture);
    gl.deleteTexture(texture);
    return { red, stillRed, green, blue, ochre, aqua, videoRed, videoGreen, glError, keptTexture };
  });
  expect(result.red).toEqual([238, 36, 20, 255]);
  expect(result.stillRed).toEqual(result.red);
  expect(result.green).toEqual([21, 154, 50, 255]);
  expect(result.blue).toEqual([33, 92, 208, 255]);
  expect(result.ochre).toEqual([216, 147, 41, 255]);
  expect(result.aqua).toEqual([37, 166, 173, 255]);
  expect(result.videoRed[0]).toBeGreaterThan(180);
  expect(result.videoRed[1]).toBeLessThan(100);
  expect(result.videoGreen[1]).toBeGreaterThan(180);
  expect(result.videoGreen[0]).toBeLessThan(100);
  expect(result.glError).toBe(0);
  expect(result.keptTexture).toBe(true);
});

test('scheduled rendering respects its frame cap and parks outside the viewport', async ({ enginePage }) => {
  const result = await enginePage.evaluate(async () => {
    const { api, surface, backdrop } = window.glassTest;
    const canvas = surface(92, 58);
    const engine = new api.LiquidGlassEngine(canvas, {
      background: api.mediaBackground(backdrop(92, 58).canvas, { dynamic: true }),
      autoStart: false, settings: { maxFPS: 10, animation: false },
    });
    const render = engine.render.bind(engine);
    const times: number[] = [];
    engine.render = (time = performance.now()) => { times.push(performance.now()); render(time); };
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const time = performance.now();
    engine.start();
    await wait(550);
    const visible = engine.stats.frames;
    const elapsed = performance.now() - time;
    const minimumInterval = Math.min(...times.slice(1).map((current, i) => current - times[i]));
    canvas.style.transform = 'translateY(3000px)';
    await wait(180);
    const parked = engine.stats.frames;
    await wait(260);
    const parkedAfter = engine.stats.frames;
    canvas.style.transform = '';
    await wait(260);
    const resumed = engine.stats.frames;
    engine.stop();
    await wait(180);
    const stopped = engine.stats.frames;
    engine.dispose();
    return { visible, elapsed, parked, parkedAfter, resumed, stopped, minimumInterval };
  });
  expect(result.visible).toBeGreaterThanOrEqual(2);
  expect(result.visible).toBeLessThanOrEqual(Math.ceil(result.elapsed / 100) + 1);
  expect(result.minimumInterval).toBeGreaterThanOrEqual(60);
  expect(result.parkedAfter).toBe(result.parked);
  expect(result.resumed).toBeGreaterThan(result.parkedAfter);
  expect(result.stopped).toBe(result.resumed);
});

test('the Web Component preserves slot interaction and its engine can animate and dispose', async ({ enginePage }) => {
  await enginePage.evaluate(() => {
    const { api, backdrop } = window.glassTest;
    api.defineLiquidGlassElement();
    const element = document.createElement('liquid-glass') as LiquidGlassElement;
    element.style.width = '124px';
    element.style.height = '82px';
    element.setAttribute('preset', 'thick');
    element.backgroundSource = api.mediaBackground(backdrop(124, 82).canvas);
    const button = document.createElement('button');
    button.textContent = 'Glass action';
    button.addEventListener('click', () => { button.textContent = 'Activated'; });
    element.append(button);
    document.body.append(element);
  });
  await enginePage.getByRole('button', { name: 'Glass action' }).click();
  await expect(enginePage.getByRole('button', { name: 'Activated' })).toBeVisible();
  const state = await enginePage.evaluate(async () => {
    const { api } = window.glassTest;
    const element = document.querySelector<LiquidGlassElement>('liquid-glass')!;
    const engine = element.engine!;
    const glass = element.glass!;
    const initialThickness = glass.material.thickness;
    const first = api.animateGlass(glass, { material: { thickness: 5 } }, { duration: 500 });
    const second = api.animateGlass(glass, {
      shape: { type: 'capsule' }, material: { thickness: 33 }, x: 8,
    }, { duration: 55, respectReducedMotion: false });
    const transition = await Promise.all([first.finished, second.finished]);
    engine.render();
    const final = [glass.shape.type, glass.material.thickness, glass.x, engine.stats.objectsDrawn, engine.gl.getError()];
    element.remove();
    return {
      initialThickness, transition, final,
      engineReleased: element.engine === null && element.glass === null && engine.stats.textures === 0,
    };
  });
  expect(state.initialThickness).toBe(55);
  expect(state.transition).toEqual(['canceled', 'finished']);
  expect(state.final).toEqual(['capsule', 33, 8, 1, 0]);
  expect(state.engineReleased).toBe(true);
});

test('lost contexts recover prior scene and one engine lifetime frees its GL allocations', async ({ enginePage }) => {
  const result = await enginePage.evaluate(async () => {
    const { api, surface, backdrop, pixels, differences } = window.glassTest;
    const canvas = surface(112, 78);
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: false })!;
    const textures: WebGLTexture[] = [];
    const framebuffers: WebGLFramebuffer[] = [];
    const programs: WebGLProgram[] = [];
    const vaos: WebGLVertexArrayObject[] = [];
    const makeTexture = gl.createTexture.bind(gl);
    const makeFramebuffer = gl.createFramebuffer.bind(gl);
    const makeProgram = gl.createProgram.bind(gl);
    const makeVao = gl.createVertexArray.bind(gl);
    gl.createTexture = () => { const object = makeTexture(); if (object) textures.push(object); return object; };
    gl.createFramebuffer = () => { const object = makeFramebuffer(); if (object) framebuffers.push(object); return object; };
    gl.createProgram = () => { const object = makeProgram(); if (object) programs.push(object); return object; };
    gl.createVertexArray = () => { const object = makeVao(); if (object) vaos.push(object); return object; };
    const engine = new api.LiquidGlassEngine(canvas, {
      background: api.mediaBackground(backdrop(112, 78).canvas),
      autoStart: false, observe: false, settings: { animation: false },
    });
    engine.resize(112, 78, 1);
    const glass = engine.add({ x: 16, y: 10, width: 79, height: 54, shape: { type: 'bubble' } });
    engine.render(0);
    const before = pixels(gl);
    const lose = gl.getExtension('WEBGL_lose_context')!;
    let lost = false;
    let restored = false;
    canvas.addEventListener('liquidglasscontextlost', () => { lost = true; });
    canvas.addEventListener('liquidglasscontextrestored', () => { restored = true; });
    const lostEvent = new Promise(resolve => canvas.addEventListener('webglcontextlost', resolve, { once: true }));
    lose.loseContext();
    await lostEvent;
    const lostState = engine.contextLost;
    const restoredEvent = new Promise(resolve => canvas.addEventListener('webglcontextrestored', resolve, { once: true }));
    await new Promise(resolve => setTimeout(resolve, 55));
    lose.restoreContext();
    await restoredEvent;
    engine.render(34);
    const restoredDifference = differences(before, pixels(gl), 1);
    let peak = 0;
    for (let i = 0; i < 36; i++) {
      glass.update({ width: 54 + i });
      engine.render(70 + 17 * i);
      peak = Math.max(engine.stats.textures, peak);
    }
    const restoredState = engine.contextLost;
    engine.dispose();
    engine.dispose();
    gl.useProgram(null);
    return {
      lost, restored, lostState, restoredState, restoredDifference, peak,
      allocated: [textures.length, framebuffers.length, programs.length, vaos.length],
      live: [
        textures.filter(value => gl.isTexture(value)).length,
        framebuffers.filter(value => gl.isFramebuffer(value)).length,
        programs.filter(value => gl.isProgram(value)).length,
        vaos.filter(value => gl.isVertexArray(value)).length,
      ],
      glError: gl.getError(),
    };
  });
  expect(result.lost).toBe(true);
  expect(result.restored).toBe(true);
  expect(result.lostState).toBe(true);
  expect(result.restoredState).toBe(false);
  expect(result.restoredDifference).toBe(0);
  expect(result.peak).toBeLessThanOrEqual(32);
  expect(Math.min(...result.allocated)).toBeGreaterThan(0);
  expect(result.live).toEqual([0, 0, 0, 0]);
  expect(result.glError).toBe(0);
});
