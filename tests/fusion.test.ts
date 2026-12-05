import assert from 'node:assert/strict';
import test from 'node:test';
import { FusionSolver, resolveFusion, fusionKey, MAX_FUSION_MEMBERS } from '../src/fusion.js';

function circle(id: number, x: number, group = 'a') {
  return { id, x, y: 0, width: 60, height: 60, fusionGroup: group,
    distanceAt(px: number, py: number) { return Math.hypot(px - this.x - 30, py - 30) - 30; },
  };
}
type Drop = ReturnType<typeof circle>;

test('fusion settings change the six relevant phases of contact', () => {
  const bodies = [circle(1,0), circle(2,81)];
  const radius = (options = {}, elapsed = 1/60, animate = false) => {
    const solver = new FusionSolver<Drop>();
    return solver.step(bodies, resolveFusion({mode:'proximity', ...options}), new Set(), elapsed, animate)[0]?.[0].radius ?? 0;
  };
  assert.equal(radius({distance:15}), 0);
  assert.equal(radius({attraction:0}), 0);
  assert.ok(radius({attraction:1.75}) > radius({attraction:.4}));
  assert.ok(radius({bridgeThickness:40}) > radius({bridgeThickness:15}));
  assert.ok(radius({smoothness:1.6}) > radius({smoothness:.6}));
  assert.ok(radius({tension:1.9}) < radius({tension:.2}));
  assert.ok(radius({joinSpeed:2}, .07, true) > radius({joinSpeed:.5}, .07, true));
  assert.ok(radius({viscosity:.1}, .09, true) > radius({viscosity:1.8}, .09, true));
  assert.ok(radius({elasticity:.9}, .09, true) > radius({elasticity:.01}, .09, true));
  assert.ok(radius({inertia:0}, .07, true) > radius({inertia:1.8}, .07, true));
});

test('manual links develop, break with a damped rebound, and respect component bounds', () => {
  const a = circle(1, 0), b = circle(2, 65);
  const links = new Set([fusionKey(a.id, b.id)]);
  const run = (splitSpeed: number) => {
    const solver = new FusionSolver<Drop>();
    const settings = resolveFusion({mode:'manual', splitSpeed, oscillations:.9});
    solver.step([a,b], settings, links, 0, false);
    const remaining = solver.step([a,b], settings, new Set(), .09, true)[0][0].radius;
    let recoil = 0;
    for (let frame=0; frame<300; frame++) {
      solver.step([a,b], settings, new Set(), 1/60, true);
      recoil = Math.max(recoil, Math.abs(solver.offset(a)));
    }
    return {remaining, recoil, rest:solver.offset(a)};
  };
  assert.ok(run(.75).remaining > run(2).remaining);
  assert.ok(run(2).recoil > .1);
  assert.equal(run(2).rest, 0);
  const bodies = Array.from({length:MAX_FUSION_MEMBERS+2}, (_, i) => circle(i, i*9));
  const groups = new FusionSolver<Drop>().step(bodies, resolveFusion({mode:'proximity'}), new Set(), 0, false);
  assert.ok(groups.length > 1);
  assert.equal(groups.flat().length, bodies.length);
  assert.ok(groups.every(member => member.length <= MAX_FUSION_MEMBERS));
});
