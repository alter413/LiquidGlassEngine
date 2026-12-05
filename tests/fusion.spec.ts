import { expect, test } from '@playwright/test';
import type {} from './engine-fixture.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/engine.html');
  await page.waitForFunction(() => !!window.glassTest);
});

test('spectral sampling bends monochrome line edges, leaves the center clean, and disables exactly', async ({ page }) => {
  const result = await page.evaluate(() => {
    const { api, neutral, backdrop, surface, pixels, differences } = window.glassTest;
    const w = 260, h = 180, {canvas, context} = backdrop(w, h, '#252525');
    context.fillStyle = '#ececec';
    for (let x = 1; x < w; x += 8) context.fillRect(x, 0, 2, h);
    for (let y = 1; y < h; y += 14) context.fillRect(0, y, w, 1);
    const engine = new api.LiquidGlassEngine(surface(w, h), { background: api.mediaBackground(canvas),
      autoStart: false, observe: false, settings: {animation:false} });
    engine.resize(w, h, 1);
    const glass = engine.add({x: 40, y: 30, width: 180, height: 120, shape: {type:'capsule'},
      material: {...neutral, ior: 1.53, thickness: 41, dispersion: .78, aberration: 2,
        dispersionWidth: 18, dispersionEnabled: 0 }});
    const frame = () => { engine.render(0); return pixels(engine.gl); };
    const off = frame();
    glass.update({material:{dispersionEnabled:1}});
    const on = frame();
    const center = [118, 142, 78, 102];
    let edges = 0, centerChanges = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4;
      if (Math.max(on[i], on[i+1], on[i+2]) - Math.min(on[i], on[i+1], on[i+2]) < 8) continue;
      if (x >= center[0] && x < center[1] && y >= center[2] && y < center[3]) centerChanges++;
      else edges++;
    }
    glass.update({material:{dispersionMaxShift:0}});
    const limited = frame();
    glass.update({material:{dispersionMaxShift:8, dispersionBlue:0, dispersionRed:1, dispersionGreen:0}});
    const red = frame();
    let otherChannels = 0;
    for (let i = 0; i < red.length; i += 4) if (off[i+1] !== red[i+1] || off[i+2] !== red[i+2]) otherChannels++;
    glass.update({x: 48, y: 33});
    const moved = frame();
    const error = engine.gl.getError();
    engine.dispose();
    return {edges, centerChanges, otherChannels, maxZero: differences(off, limited), moved: differences(moved, red), error};
  });
  expect(result.edges).toBeGreaterThan(500);
  expect(result.centerChanges).toBe(0);
  expect(result.otherChannels).toBe(0);
  expect(result.maxZero).toBe(0);
  expect(result.moved).toBeGreaterThan(100);
  expect(result.error).toBe(0);
});

test('three mixed shapes share one optical pass, reconnect and separate across animated frames', async ({ page }) => {
  const result = await page.evaluate(() => {
    const { api, neutral, backdrop, surface, pixel, shapes } = window.glassTest;
    const w = 392, h = 212, canvas = backdrop(w, h, '#c8c8c8').canvas;
    const engine = new api.LiquidGlassEngine(surface(w, h), {
      background: api.mediaBackground(canvas), autoStart: false, observe: false,
      fusion: {mode:'proximity', distance: 80, bridgeThickness: 45, oscillations: .5},
    });
    engine.resize(w, h, 1);
    const add = (x: number, shape: typeof shapes[number], brightness: number, fusionGroup = 'water') =>
      engine.add({x,y:60,width:90,height:90,shape,material:{...neutral,brightness},fusionGroup});
    const a = add(30, {type:'circle'}, .5);
    const b = add(168, {type:'capsule'}, .5);
    const c = add(280, shapes[8], .75);
    let t = 0;
    const frames = (n: number) => {
      for (let i = 0; i < n; i++) { t += 16.67; engine.render(t); }
      return engine.stats.objectsDrawn;
    };
    frames(1);
    const far = pixel(engine.gl, 127, 103)[0];
    b.update({x:135});
    c.update({x:235, rotation:.18});
    const joined = frames(42);
    const bridge = pixel(engine.gl, 127, 103)[0];
    const bridgeHit = engine.hitTest(127, 103)?.id;
    b.update({x:96});
    frames(30);
    const overlap = pixel(engine.gl, 104, 104)[0];
    c.update({fusionGroup:'other', x:275});
    const isolate = frames(10);
    engine.setFusion({mode:'manual'});
    engine.setFusionLink(a,b);
    const manual = frames(45);
    engine.setFusionLink(a,b,false);
    b.update({x:174});
    const separating = frames(1);
    const separate = frames(90);
    const restored = b.shape.type;
    const error = engine.gl.getError();
    engine.dispose();
    return {far, bridge, bridgeHit, joined, overlap, isolate, manual, separating, separate, restored, error};
  });
  expect(result.far).toBeGreaterThan(190);
  expect(result.joined).toBe(1);
  expect(result.bridge).toBeLessThan(140);
  expect(result.bridgeHit).toBeTruthy();
  expect(result.overlap).toBeCloseTo(100, 0);
  expect(result.isolate).toBe(2);
  expect(result.manual).toBe(2);
  expect(result.separating).toBe(2);
  expect(result.separate).toBe(3);
  expect(result.restored).toBe('capsule');
  expect(result.error).toBe(0);
});

test('Studio switches optical scenes and exports grouped objects with manual links', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  await page.goto('/');
  await page.getByLabel('Demo scene').selectOption('chromatic');
  await expect(page.getByLabel('Enable edge dispersion')).toBeChecked();
  await page.getByLabel('Enable edge dispersion').uncheck();
  await page.getByLabel('Demo scene').selectOption('fusion');
  await expect(page.getByLabel('Fusion mode')).toHaveValue('proximity');
  await page.getByLabel('Fusion mode').selectOption('manual');
  await page.getByRole('checkbox', {name:'Link to Glass 2'}).check();
  await page.getByRole('button', {name:'Get code'}).click();
  await expect(page.locator('#code-output')).toHaveValue(/setFusionLink/);
  await page.locator('#code-format').selectOption('json');
  const data = JSON.parse(await page.locator('#code-output').inputValue());
  expect(data.fusionLinks).toEqual([[0,1]]);
  expect(data.objects[0].fusionGroup).toBe('droplets');
  expect(errors).toEqual([]);
});
