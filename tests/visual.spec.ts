import { expect, test } from '@playwright/test';
import type {} from './engine-fixture.js';

test('procedural glass matches the verified Chrome optics regression image', async ({ page }) => {
  await page.goto('/tests/engine.html');
  await page.waitForFunction(() => !!window.glassTest);
  await page.evaluate(() => {
    const { api, surface } = window.glassTest;
    const w = 640, h = 380;
    const source = document.createElement('canvas');
    source.width = w;
    source.height = h;
    const ctx = source.getContext('2d')!;
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#2da7d9');
    gradient.addColorStop(.4, '#263875');
    gradient.addColorStop(.66, '#a15680');
    gradient.addColorStop(1, '#e89978');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1.25;
    for (let i = 0; i < 13; i++) {
      ctx.strokeStyle = i % 3 === 0 ? '#fbf2df' : '#fefcff70';
      ctx.beginPath();
      ctx.moveTo(0, i * 31);
      ctx.bezierCurveTo(w * .25, i * 31 + 78, w * .62, i * 31 - 94, w, i * 31 + 9);
      ctx.stroke();
    }
    const canvas = surface(w, h);
    canvas.id = 'optics-regression';
    const engine = new api.LiquidGlassEngine(canvas, {
      background: api.mediaBackground(source), autoStart: false, observe: false,
      preserveDrawingBuffer: true, settings: { animation: false, quality: 'high' },
    });
    engine.resize(w, h, 1);
    engine.add({ x: 43, y: 58, width: 215, height: 181, shape: { type: 'squircle', exponent: 4.2 }, material: api.getPreset('crystal')!.material });
    engine.add({ x: 218, y: 123, width: 171, height: 171, shape: { type: 'circle' }, material: api.getPreset('convex')!.material });
    engine.add({ x: 359, y: 55, width: 231, height: 104, shape: { type: 'capsule' }, material: api.getPreset('frosted')!.material });
    engine.add({ x: 380, y: 203, width: 153, height: 145, shape: { type: 'subtract', children: [
      { shape: { type: 'ellipse' } }, { shape: { type: 'ellipse' }, rect: [.26, .26, .48, .48] },
    ] }, material: api.getPreset('iridescent')!.material });
    engine.render(0);
  });
  await expect(page.locator('#optics-regression')).toHaveScreenshot('optical-scenes.png', {
    animations: 'disabled', threshold: .12, maxDiffPixelRatio: .012,
  });
});
