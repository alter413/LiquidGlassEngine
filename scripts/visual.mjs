import { chromium } from '@playwright/test';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const origin = process.env.LIQUID_GLASS_URL ?? 'http://127.0.0.1:4173';
const output = join('artifacts', 'visual', process.argv[2] ?? 'final');
await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--disable-gpu-shader-disk-cache', '--disk-cache-size=1'],
});
const errors = [];
try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  desktop.on('pageerror', (error) => errors.push(error.message));
  desktop.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text());
  });
  const capture = async (target, filename, options = {}) => {
    const bitmap = await target.screenshot({ type: 'jpeg', quality: 81, animations: 'disabled', ...options });
    const path = join(output, filename + '.jpg');
    const staging = path + '.pending';
    await writeFile(staging, bitmap);
    await rename(staging, path);
  };
  const nextPaint = () => desktop.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await desktop.goto(origin);
  await desktop.locator('#scene-canvas').waitFor();
  await desktop.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter((image) => image.src).map((image) => image.decode().catch(() => {})));
  });
  await desktop.waitForTimeout(500);
  await capture(desktop, 'studio-dark', { fullPage: true });
  await desktop.locator('[data-background=grid]').click();
  await desktop.locator('#toggle-text').click();
  await nextPaint();
  await capture(desktop.locator('#stage'), 'grid-optics');
  await desktop.locator('[data-background=alpine]').click();
  await desktop.locator('#toggle-text').click();
  await desktop.locator('#theme-toggle').click();
  await nextPaint();
  await capture(desktop, 'studio-light', { fullPage: true });
  await desktop.locator('#theme-toggle').click();
  await desktop.locator('#open-comparison').click();
  for (let index = 0; index < 7; index++) {
    await desktop.locator('[data-reference="' + index + '"]').click();
    await desktop.locator('#comparison-reference').evaluate((image) => image.decode());
    await desktop.locator('#comparison-render[data-reference-ready="' + index + '"]').waitFor();
    await nextPaint();
    await capture(desktop.locator('#compare-dialog'), 'reference-0' + (index + 1));
  }
  await desktop.locator('#close-comparison').click();
  await desktop.locator('#gallery-link').click();
  await desktop.locator('#gallery-view').waitFor();
  await nextPaint();
  await capture(desktop, 'gallery', { fullPage: true });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  mobile.on('pageerror', (error) => errors.push(error.message));
  await mobile.goto(origin);
  await mobile.locator('#scene-canvas').waitFor();
  await mobile.evaluate(() => document.fonts.ready);
  await mobile.waitForTimeout(350);
  await capture(mobile, 'studio-mobile-dpr2', { fullPage: true });
  const report = { chrome: browser.version(), screenshots: 12, errors };
  await writeFile(join(output, 'capture.json'), JSON.stringify(report, null, 2));
  console.log(output, report);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
