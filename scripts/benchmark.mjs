import { chromium } from '@playwright/test';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const origin = process.env.LIQUID_GLASS_URL ?? 'http://127.0.0.1:4173';
const headed = process.env.LIQUID_GLASS_HEADED === '1';
const browser = await chromium.launch({
  channel: 'chrome', headless: !headed,
  args: ['--enable-unsafe-swiftshader', '--disable-gpu-shader-disk-cache', '--disk-cache-size=1'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.route(origin + '/benchmark-shell', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta charset="utf-8"><title>Liquid Glass benchmark</title><body style="margin:0;background:#111426"></body>',
  }));
  await page.goto(origin + '/benchmark-shell');
  const runs = await page.evaluate(async () => {
    const { LiquidGlassEngine, mediaBackground, getPreset } = await import('/src/index.ts');
    const results = [];
    const percentile = (values, t) => {
      const sorted = values.slice().sort((a, b) => a - b);
      return sorted.length ? +sorted[Math.floor((sorted.length - 1) * t)].toFixed(2) : null;
    };
    const scenarios = [
      { quality: 'high', count: 1, adaptive: false, dpr: 1 },
      { quality: 'high', count: 4, adaptive: false, dpr: 1 },
      { quality: 'high', count: 4, adaptive: true, dpr: 2 },
      { quality: 'low', count: 4, adaptive: false, dpr: 1 },
      { quality: 'high', count: 4, adaptive: false, dpr: 1, scheduler: 'reactive cap 60' },
      { quality: 'high', count: 4, adaptive: false, dpr: 1, effect:'dispersion', scheduler: 'reactive cap 60' },
      { quality: 'high', count: 4, adaptive: false, dpr: 1, effect:'fusion', scheduler: 'reactive cap 60' },
      { quality: 'high', count: 4, adaptive: true, dpr: 2, effect:'fusion', scheduler: 'reactive cap 60' },
    ];
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:960px;height:560px';
    document.body.append(canvas);
    const source = document.createElement('canvas');
    source.width = 960;
    source.height = 560;
    const ctx = source.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 960, 560);
    ['#0c173c','#684de4','#f69982','#172e6b'].forEach((color, i) => gradient.addColorStop(i / 3, color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 960, 560);
    ctx.fillStyle = '#d7eaff';
    for (let x = 10; x < 960; x += 22) ctx.fillRect(x, 0, 1, 560);

    for (const scenario of scenarios) {
      const engine = new LiquidGlassEngine(canvas, { background: mediaBackground(source), settings: scenario,
        fusion: scenario.effect === 'fusion' ? { mode:'proximity', distance:64 } : undefined,
        autoStart: Boolean(scenario.scheduler), observe: false });
      engine.resize(960, 560, scenario.dpr);
      const debug = engine.gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = debug ? engine.gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : engine.gl.getParameter(engine.gl.RENDERER);
      const objects = Array.from({ length: scenario.count }, (_, i) => engine.add({
        x: 162 + 120 * i, y: 138 + 35 * i, width: 365, height: 248,
        shape: scenario.effect === 'fusion' && i === 3 ? {
          type:'svg', d:'M 0 42 Q 6 0 40 0 H 67 Q 100 0 100 38 V 62 Q 100 100 64 100 H 34 Q 3 100 0 60 Z', viewBox:[0,0,100,100],
        } : i === 2 ? { type: 'capsule' } : { type: 'rectangle', radius: 52 },
        material: getPreset(scenario.effect === 'dispersion' ? 'crystal-dispersion' : i % 2 ? 'frosted' : 'classic').material,
        fusionGroup: scenario.effect === 'fusion' ? 'benchmark' : '',
      }));
      const cpu = [];
      const gpu = [];
      const actualIntervals = [];
      let start = 0, previous = 0, firstCaptured = 0, lastMeasuredFrame = 0;
      const result = await new Promise((resolve) => {
        function frame(time) {
          if (!start) start = time;
          objects[0].update({ x: 162 + Math.sin(time / 300) * 55 });
          if (!scenario.scheduler) engine.render(time);
          const stats = engine.stats;
          if (time - start >= 800 && stats.frames !== lastMeasuredFrame) {
            if (!firstCaptured) firstCaptured = time;
            if (previous) actualIntervals.push(time - previous);
            cpu.push(stats.frameMs);
            if (stats.gpuMs !== null) gpu.push(stats.gpuMs);
            previous = time;
          }
          lastMeasuredFrame = stats.frames;
          if (time - start < 3600) return requestAnimationFrame(frame);
          resolve({
            ...scenario, renderer, measuredFrames: cpu.length,
            fps: +((cpu.length - 1) * 1000 / (previous - firstCaptured)).toFixed(1),
            frameIntervalP95Ms: percentile(actualIntervals, .95), cpuP50Ms: percentile(cpu, .5),
            cpuP95Ms: percentile(cpu, .95), gpuP50Ms: percentile(gpu, .5),
            rendered: [engine.stats.width, engine.stats.height], scale: +engine.stats.renderScale.toFixed(2),
            textures: engine.stats.textures, opticalPasses: engine.stats.objectsDrawn,
          });
        }
        requestAnimationFrame(frame);
      });
      engine.dispose();
      results.push(result);
    }
    return results;
  });
  const report = { chrome: browser.version(), headed, date: new Date().toISOString(), runs };
  await mkdir('artifacts', { recursive: true });
  const path = resolve('artifacts/benchmark-optics-update.json');
  const staging = path + '.pending';
  await writeFile(staging, JSON.stringify(report, null, 2) + String.fromCharCode(10));
  await rename(staging, path);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
