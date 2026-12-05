import { hexToRgb, materialParameters, resolveMaterial } from './material.js';
import type { Material, MaterialInput } from './material.js';
import type { SceneObject } from './config.js';
import type { GlassObject } from './engine.js';

export interface AnimationOptions {
  duration?: number;
  easing?: (progress: number) => number;
  signal?: AbortSignal;
  /** Set false to opt an explicitly enabled animation out of the system media query. */
  respectReducedMotion?: boolean;
}

export interface GlassAnimation {
  cancel(): void;
  finish(): void;
  finished: Promise<'finished' | 'canceled'>;
}

const activeAnimations = new WeakMap<GlassObject, GlassAnimation>();
const positions = ['x', 'y', 'width', 'height', 'rotation'] as const;
const numericKeys = (Object.keys(materialParameters) as (keyof Material)[])
  .filter((key): key is Exclude<keyof Material, 'tint'> => key !== 'tint');
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function blendMaterial(from: Material, to: Material, t: number): MaterialInput {
  const values: MaterialInput = {};
  for (const key of numericKeys) if (from[key] !== to[key]) values[key] = mix(from[key], to[key], t);
  if (from.tint !== to.tint) {
    const a = hexToRgb(from.tint);
    const b = hexToRgb(to.tint);
    values.tint = '#' + a.map((channel, index) => Math.round(mix(channel, b[index], t) * 255).toString(16).padStart(2, '0')).join('');
  }
  return values;
}

/** Interruptible transition from the current object state. Values use CSS px and radians. */
export function animateGlass(
  object: GlassObject,
  target: Partial<SceneObject>,
  { duration = 320, easing = easeOut, signal, respectReducedMotion = true }: AnimationOptions = {},
): GlassAnimation {
  activeAnimations.get(object)?.cancel();
  const from = { x: object.x, y: object.y, width: object.width, height: object.height, rotation: object.rotation ?? 0 };
  const fromShape = object.shape;
  const fromMaterial = { ...object.material };
  const toMaterial = resolveMaterial(target.material, fromMaterial);
  let settle!: (result: 'finished' | 'canceled') => void;
  let status: 'finished' | 'canceled' | undefined;
  let frame = 0;
  const finished = new Promise<'finished' | 'canceled'>((resolve) => { settle = resolve; });
  const handle: GlassAnimation = {
    cancel: () => complete('canceled'),
    finish: () => complete('finished'),
    finished,
  };
  function complete(result: 'finished' | 'canceled') {
    if (status) return;
    status = result;
    cancelAnimationFrame(frame);
    signal?.removeEventListener('abort', handle.cancel);
    if (activeAnimations.get(object) === handle) activeAnimations.delete(object);
    if (result === 'finished') object.update(target);
    settle(result);
  }
  if (signal?.aborted) {
    handle.cancel();
    return handle;
  }
  if (!Number.isFinite(duration) || duration <= 0 ||
      (respectReducedMotion && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) {
    handle.finish();
    return handle;
  }
  const start = performance.now();
  function tick(now: number) {
    const progress = Math.min(1, (now - start) / duration);
    if (progress === 1) {
      handle.finish();
      return;
    }
    const t = Math.max(0, Math.min(1, easing(progress)));
    const patch: Partial<SceneObject> = {};
    for (const key of positions) if (target[key] !== undefined) patch[key] = mix(from[key], target[key], t);
    if (target.material) patch.material = blendMaterial(fromMaterial, toMaterial, t);
    if (target.shape && fromShape) patch.shape = { type: 'morph', from: fromShape, to: target.shape, progress: t };
    if (target.visible) patch.visible = true;
    object.update(patch);
    frame = requestAnimationFrame(tick);
  }
  activeAnimations.set(object, handle);
  signal?.addEventListener('abort', handle.cancel, { once: true });
  frame = requestAnimationFrame(tick);
  return handle;
}
