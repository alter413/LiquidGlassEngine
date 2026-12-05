import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultMaterial, hexToRgb, materialParameters, resolveMaterial } from '../src/material.js';
import { getPreset, presets } from '../src/presets.js';
import { parseConfig, serializeConfig } from '../src/config.js';

test('every material parameter has metadata and safe defaults', () => {
  for (const [key, parameter] of Object.entries(materialParameters)) {
    assert.ok(parameter.label && parameter.description);
    if (parameter.kind === 'color') continue;
    assert.ok(parameter.default >= parameter.min && parameter.default <= parameter.max);
    assert.ok(parameter.step > 0);
    assert.equal(resolveMaterial({ [key]: -Infinity })[key as keyof typeof defaultMaterial], parameter.default);
    assert.equal(resolveMaterial({ [key]: 1e5 })[key as keyof typeof defaultMaterial], parameter.max);
    assert.equal(resolveMaterial({ [key]: -1e5 })[key as keyof typeof defaultMaterial], parameter.min);
  }
  assert.equal(resolveMaterial({ tint: '#FF0000' }).tint, '#ff0000');
  assert.equal(resolveMaterial({ tint: 'red' }).tint, defaultMaterial.tint);
  assert.deepEqual(hexToRgb('#ff00ff'), [1, 0, 1]);
});

test('all thirty presets have distinct optical signatures', () => {
  assert.equal(presets.length, 30);
  const optical = presets.map(({ material }) => JSON.stringify(material));
  assert.equal(new Set(optical).size, presets.length);
  assert.deepEqual(presets.flatMap((preset) => preset.reference ? [preset.reference] : []), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(getPreset('concave')!.material.curvature < 0);
  assert.equal(getPreset('unknown'), undefined);
});

test('manual fusion round-trips links and rejects cross-group connections', () => {
  const shape = { x: 0, y: 0, width: 40, height: 40, fusionGroup: 'drop' };
  const config = parseConfig(JSON.stringify({version: 1, scene: 'fusion',
    objects: [shape, {...shape, x: 49}], fusion: {mode: 'manual', viscosity: 99}, fusionLinks: [[1, 0], [0, 1]]}));
  assert.equal(config.fusion?.viscosity, 2);
  assert.deepEqual(config.fusionLinks, [[0, 1]]);
  assert.deepEqual(parseConfig(serializeConfig(config)), config);
  config.objects[1].fusionGroup = 'other';
  assert.throws(() => serializeConfig(config), /same group/);
});

test('scene JSON round-trips normalized material, CSG geometry, settings, and scene metadata', () => {
  const json = serializeConfig({
    version: 1,
    stage: { width: 1280, height: 720 },
    background: 'grid',
    settings: { quality: 'high', adaptive: false, maxFPS: 60 },
    lights: [{ type: 'directional', x: .15, y: .5, color: '#AABBCC' }],
    objects: [
      { x: 12, y: -3, width: 103, height: 57, material: { ior: 5 }, shape: {
        type: 'subtract', children: [{ shape: { type: 'capsule' } }, { shape: { type: 'circle' }, rect: [.3, .15, .4, .7] }],
      } },
    ],
  });
  const scene = parseConfig(json);
  assert.equal(scene.objects[0].material?.ior, materialParameters.ior.max);
  assert.equal(scene.lights?.[0].color, '#aabbcc');
  assert.equal(scene.lights?.[0].type, 'directional');
  assert.deepEqual(JSON.parse(serializeConfig(scene)), scene);
});

test('invalid input fails before a scene can be modified', () => {
  assert.throws(() => parseConfig('broken'), SyntaxError);
  assert.throws(() => parseConfig('{"version":2,"objects":[]}'), /version/);
  assert.throws(() => parseConfig('{"version":1,"objects":[null]}'), /Object/);
  assert.throws(() => parseConfig('{"version":1,"objects":[{"x":0,"y":0,"width":200,"height":120,"shape":{"type":"wrong"}}]}'));
});
