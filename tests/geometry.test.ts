import assert from 'node:assert/strict';
import test from 'node:test';
import { assertShape, compileShape, distanceToShape, getAnalyticShape, makeShapeDistance } from '../src/geometry.js';
import type { Shape } from '../src/geometry.js';

test('built-in shapes have signed boundaries, including independent corner radii', () => {
  const cases: Shape[] = [
    { type: 'rectangle', radius: [0, 25, 6, 14] },
    { type: 'circle' },
    { type: 'ellipse' },
    { type: 'capsule' },
    { type: 'squircle', exponent: 5 },
    { type: 'polygon', sides: 5 },
    { type: 'polygon', points: [[0, .5], [.5, 0], [1, .5], [.5, 1]] },
    { type: 'bubble', radius: 25, tail: 'right' },
  ];
  for (const shape of cases) {
    const distance = makeShapeDistance(shape, 180, 90);
    assert.ok(distance(90, 45) < 0, shape.type);
    assert.ok(distance(-6, 45) > 0, shape.type);
    assert.ok(distance(186, 45) > 0, shape.type);
  }
  const corners = makeShapeDistance(cases[0], 180, 90);
  assert.ok(corners(3, 3) < 0);
  assert.ok(corners(177, 3) > 0);
  assert.deepEqual(getAnalyticShape(cases[0], 20, 10)?.params, [0, 5, 5, 5]);
  assert.ok(distanceToShape({ type: 'bubble' }, 100, 100, 60, 90) > 0);
  assert.ok(distanceToShape({ type: 'bubble' }, 100, 100, 77, 90) < 0);
  assert.ok(distanceToShape({ type: 'bubble', tail: 'left' }, 100, 100, 23, 90) < 0);
});

test('imported shape validation bounds recursion and rejects malformed geometry', () => {
  assert.doesNotThrow(() => assertShape(JSON.parse('{"type":"polygon","sides":6}')));
  assert.doesNotThrow(() => assertShape({ type: 'svg', d: 'M 0 0 L 1 0 L 1 1 Z', viewBox: [0, 0, 1, 1] }));
  assert.throws(() => assertShape({ type: 'ellipse', f: () => 1 }), /Unknown shape field/);
  assert.throws(() => assertShape({ type: 'rectangle', radius: [0, null, 0, 0] }), /finite number/);
  assert.throws(() => assertShape({ type: 'svg', d: 'M 0 0 L', viewBox: [0, 0, 1, 1] }), SyntaxError);
  assert.throws(() => assertShape({ type: 'morph', from: { type: 'circle' }, to: { type: 'circle' }, progress: 5 }), /finite number/);
  const recursive = { type: 'morph', from: { type: 'circle' }, progress: .5, to: {} };
  recursive.to = recursive;
  assert.throws(() => assertShape(recursive), /nesting/);
});

test('SVG paths accept relative commands, compact arc flags and fill rules', () => {
  const viewBox = [10, 10, 100, 100] as const;
  const curved: Shape = {
    type: 'svg',
    viewBox,
    d: 'M20,60 q0,-40 40,-40 t40,40 c0,22 -18,40 -40,40 s-40,-18 -40,-40 z',
  };
  assert.ok(distanceToShape(curved, 120, 100, 60, 50) < 0);
  assert.ok(distanceToShape(curved, 120, 100, 1, 1) > 0);
  const arc: Shape = {
    type: 'svg',
    viewBox,
    d: 'M60 10a50 50 0 0160 90A50 50 0 01 60 10z',
  };
  assert.ok(Number.isFinite(distanceToShape(arc, 100, 100, 80, 45)));
  const d = 'M10 10 H110 V110 H10 Z m25 25 50 0 0 50 -50 0 z';
  assert.ok(distanceToShape({ type: 'svg', viewBox, d, fillRule: 'evenodd' }, 100, 100, 50, 50) > 0);
  assert.ok(distanceToShape({ type: 'svg', viewBox, d, fillRule: 'nonzero' }, 100, 100, 50, 50) < 0);
  assert.throws(() => makeShapeDistance({ type: 'svg', viewBox, d: 'not-path-data' }, 100, 100), SyntaxError);
});

test('custom contours, subtraction, smooth union and morph respond to shape geometry', () => {
  const circle = { type: 'circle' } as const;
  const ring: Shape = { type: 'subtract', children: [{ shape: circle }, { shape: circle, rect: [.3, .3, .4, .4] }] };
  assert.ok(distanceToShape(ring, 100, 100, 50, 50) > 0);
  assert.ok(distanceToShape(ring, 100, 100, 50, 13) < 0);
  const custom: Shape = {
    type: 'custom',
    contours: [[[0, 0], [1, 0], [1, 1], [0, 1]], [[.25, .25], [.25, .75], [.75, .75], [.75, .25]]],
  };
  assert.ok(distanceToShape(custom, 120, 130, 60, 65) > 0);
  assert.ok(distanceToShape(custom, 120, 130, 10, 10) < 0);
  const group: Shape = { type: 'union', children: [{ shape: circle, rect: [0, .25, .48, .5] }, { shape: circle, rect: [.52, .25, .48, .5] }] };
  assert.ok(distanceToShape(group, 100, 100, 50, 50) > 0);
  assert.ok(distanceToShape({ ...group, smooth: 12 }, 100, 100, 50, 50) < 0);
  const from = circle;
  const to = { type: 'rectangle' } as const;
  const samplers = [0, .5, 1].map(progress => makeShapeDistance({ type: 'morph', from, to, progress }, 100, 100));
  assert.equal(samplers[1](6, 6), .5 * (samplers[0](6, 6) + samplers[2](6, 6)));
});

test('the packed distance field decodes to CSS pixels with top-row-first orientation', () => {
  const shape = { type: 'rectangle', radius: [0, 20, 0, 20] } as const;
  const field = compileShape(shape, 120, 80, 160, 20);
  assert.equal(field.data.length, field.width * field.height * 2);
  assert.equal(field.width, 160);
  for (const [col, row] of [[22, 22], [135, 22], [22, 95], [135, 95], [80, 60]]) {
    const i = (row * field.width + col) * 2;
    const unorm = (field.data[i] * 256 + field.data[i + 1]) / 65535;
    const decoded = (unorm * 2 - 1) * field.range;
    const px = (col + .5) * 160 / field.width - field.padding;
    const py = (row + .5) * 120 / field.height - field.padding;
    const expected = Math.min(field.range, Math.max(-field.range, distanceToShape(shape, 120, 80, px, py)));
    assert.ok(Math.abs(decoded - expected) < .001);
  }
  const empty = compileShape(shape, 0, 80, 32);
  assert.ok(empty.data.every(channel => channel === 255));
});
