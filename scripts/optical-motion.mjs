import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const output = resolve('artifacts', process.argv[2] ?? 'optical-motion');
const url = process.env.LIQUID_GLASS_FILE
  ? pathToFileURL(resolve(process.env.LIQUID_GLASS_FILE)).href : 'http://127.0.0.1:4173/';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1440,height:910}, offline: url.startsWith('file:')});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if(e.type() === 'error') errors.push(e.text()); });
  await page.goto(url);
  const scene = page.getByLabel('Demo scene');
  const canvas = page.locator('#scene-canvas');
  const frame = async (name, full = false) => {
    await (full ? page : canvas).screenshot({path:resolve(output, `${name}.png`)});
  };
  await scene.selectOption('chromatic');
  await page.waitForTimeout(140);
  await frame('chromatic-studio', true);
  const {x,y,width,height} = await canvas.boundingBox();
  await page.mouse.move(x+width*.50,y+height*.45);
  await page.mouse.down();
  for (let i=0;i<8;i++) {
    await page.mouse.move(x+width*.50 + 10*i,y+height*.45-8*i);
    await page.waitForTimeout(40);
    await frame(`chromatic-${i}`);
  }
  await page.mouse.up();
  await page.getByLabel('Enable edge dispersion').uncheck();
  await page.waitForTimeout(100);
  await frame('chromatic-disabled');

  await scene.selectOption('fusion');
  // Use the third, rotated body to pull across both of the joined bodies, then back out.
  await page.waitForTimeout(750);
  await frame('fusion-studio', true);
  const start = [x+width*.68+75, y+height*.58+55];
  await page.mouse.move(...start);
  await page.mouse.down();
  const path = [[0,0],[-60,-30],[-110,-66],[-149,-96],[-186,-111],[-220,-125],
    [-220,-125],[-194,-104],[-159,-75],[-109,-45],[-64,-23],[0,0],[0,0]];
  for (const [i,[dx,dy]] of path.entries()) {
    await page.mouse.move(start[0]+dx,start[1]+dy,{steps:2});
    await page.waitForTimeout(i===6 || i===12 ? 280 : 48);
    await frame('fusion-'+String(i).padStart(2,'0'));
  }
  await page.mouse.up();
  await writeFile(resolve(output,'capture.json'),JSON.stringify({chrome:browser.version(),url,errors},null,2));
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
