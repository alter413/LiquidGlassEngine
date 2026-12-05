import { expect, test } from '@playwright/test';

test('Studio edits the scene, moves a layer, and opens an interactive gallery', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (event) => { if (event.type() === 'error') errors.push(event.text()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Liquid Glass Studio' })).toBeVisible();
  await expect(page.locator('#renderer-name')).toHaveText('WebGL 2');
  await expect(page.locator('#objects-count')).toHaveText('3 objects');
  await page.getByRole('button', { name: 'Add glass', exact: true }).click();
  await expect(page.locator('#objects-count')).toHaveText('4 objects');
  const selection = page.locator('#scene-selection');
  await expect(selection).toBeVisible();
  const bounds = await selection.boundingBox();
  expect(bounds).toBeTruthy();
  await page.mouse.move(bounds!.x + bounds!.width * .5, bounds!.y + bounds!.height * .5);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width * .5 + 25, bounds!.y + bounds!.height * .5 + 24, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await selection.boundingBox())!.x).toBeGreaterThan(bounds!.x + 10);
  await page.getByRole('button', { name: 'Remove glass' }).click();
  await expect(page.locator('#objects-count')).toHaveText('3 objects');
  await page.locator('[data-background=grid]').click();
  await expect(page.locator('[data-background=grid]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Toggle test text' }).click();
  await expect(page.locator('#toggle-text')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('link', { name: 'Gallery', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Interface gallery' })).toBeVisible();
  await expect(page.locator('#gallery-grid canvas').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('comparisons, integration snippets, export and import work', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Compare reference' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('[data-reference]')).toHaveCount(7);
  await page.locator('[data-reference="6"]').click();
  await expect(page.locator('#comparison-reference')).toHaveAttribute('alt', 'Saturated timer');
  await expect.poll(() => page.locator('#comparison-reference').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Use reference material' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.locator('#code-output')).toHaveValue(/LiquidGlassEngine/);
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('LiquidGlassEngine');
  await page.locator('#code-format').selectOption('component');
  await expect(page.locator('#code-output')).toHaveValue(/liquid-glass/);
  await page.getByRole('button', { name: 'Close code' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export JSON' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.json$/);
  const valid = { version: 1, background: 'grid', objects: [
    { x: 15, y: 30, width: 100, height: 80, shape: { type: 'capsule' }, material: { thickness: 41 } },
  ] };
  await page.locator('#config-file').setInputFiles({
    name: 'sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(valid)),
  });
  await expect(page.locator('#objects-count')).toHaveText('1 object');
  await expect(page.locator('[data-background=grid]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#config-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":99}') });
  await expect(page.locator('#objects-count')).toHaveText('1 object');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.locator('#objects-count')).toHaveText('3 objects');
});

test('mobile layout keeps canvas, backdrop selection and inspector inside the viewport', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4173/');
  await expect(page.locator('#scene-canvas')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.locator('#tab-geometry').click();
  await expect(page.locator('#inspector-geometry')).toBeVisible();
  await page.locator('#tab-lighting').click();
  await expect(page.locator('#inspector-lighting')).toBeVisible();
  await context.close();
});
