import { assertShape } from './geometry.js';
import { resolveMaterial } from './material.js';
import type { MaterialInput } from './material.js';
import type { Shape } from './geometry.js';
import type { Light, RenderSettings } from './engine.js';
import { fusionParameters, resolveFusion } from './fusion.js';
import type { FusionSettings } from './fusion.js';

export interface SceneObject {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  shape?: Shape;
  material?: MaterialInput;
  visible?: boolean;
  fusionGroup?: string;
}

export interface SceneConfig {
  version: 1;
  scene?: 'studio' | 'fusion' | 'chromatic';
  objects: SceneObject[];
  settings?: Partial<RenderSettings>;
  lights?: Light[];
  background?: string;
  stage?: { width: number; height: number };
  fusion?: Partial<FusionSettings>;
  /** Manual links use indices in the serialized object array. */
  fusionLinks?: [number, number][];
}

function record(input: unknown, name: string): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError(`${name} must be an object.`);
  return input as Record<string, unknown>;
}

function number(input: unknown, name: string, min: number, max: number): number {
  if (typeof input !== 'number' || !Number.isFinite(input)) throw new TypeError(`${name} must be a finite number.`);
  return Math.max(min, Math.min(max, input));
}

function toggle(input: unknown, name: string): boolean {
  if (typeof input !== 'boolean') throw new TypeError(`${name} must be a boolean.`);
  return input;
}

function normalizeObject(input: unknown): SceneObject {
  const item = record(input, 'Object');
  const object: SceneObject = {
    x: number(item.x, 'x', -1e5, 1e5), y: number(item.y, 'y', -1e5, 1e5),
    width: number(item.width, 'width', 0, 32768), height: number(item.height, 'height', 0, 32768),
  };
  if (item.shape !== undefined) {
    assertShape(item.shape);
    object.shape = structuredClone(item.shape);
  }
  if (item.material !== undefined) object.material = resolveMaterial(record(item.material, 'Material') as MaterialInput);
  if (item.rotation !== undefined) object.rotation = number(item.rotation, 'rotation', -1e6, 1e6) % (2 * Math.PI);
  if (item.visible !== undefined) object.visible = toggle(item.visible, 'visible');
  if (item.fusionGroup !== undefined) {
    if (typeof item.fusionGroup !== 'string' || item.fusionGroup.length > 64) throw new TypeError('Fusion group must be a short string.');
    object.fusionGroup = item.fusionGroup.trim();
  }
  return object;
}

function normalizeSettings(input: unknown): Partial<RenderSettings> {
  const item = record(input, 'Settings');
  const settings: Partial<RenderSettings> = {};
  if (item.quality !== undefined) {
    const quality = item.quality;
    if (quality !== 'low' && quality !== 'medium' && quality !== 'high' && quality !== 'ultra') {
      throw new TypeError('Unknown render quality.');
    }
    settings.quality = quality;
  }
  if (item.resolutionScale !== undefined) settings.resolutionScale = number(item.resolutionScale, 'resolutionScale', .25, 2);
  if (item.textureScale !== undefined) settings.textureScale = number(item.textureScale, 'textureScale', .25, 2);
  if (item.maxFPS !== undefined) settings.maxFPS = number(item.maxFPS, 'maxFPS', 1, 120);
  if (item.adaptive !== undefined) settings.adaptive = toggle(item.adaptive, 'adaptive');
  if (item.animation !== undefined) settings.animation = toggle(item.animation, 'animation');
  return settings;
}

function normalizeLight(input: unknown): Light {
  const item = record(input, 'Light');
  const light: Light = { x: number(item.x, 'light.x', -5, 6), y: number(item.y, 'light.y', -5, 6) };
  if (item.type !== undefined) {
    if (item.type !== 'point' && item.type !== 'directional') throw new TypeError('Unknown light type.');
    light.type = item.type;
  }
  if (item.z !== undefined) light.z = number(item.z, 'light.z', .04, 5);
  if (item.intensity !== undefined) light.intensity = number(item.intensity, 'light.intensity', 0, 4);
  if (item.softness !== undefined) light.softness = number(item.softness, 'light.softness', 0, 1);
  if (item.color !== undefined) {
    if (typeof item.color !== 'string' || !/^#[\da-f]{6}$/i.test(item.color)) throw new TypeError('Light color must be a six-digit hex.');
    light.color = item.color.toLowerCase();
  }
  return light;
}

/** Checks a portable scene before any renderer state is changed. */
export function normalizeConfig(input: unknown): SceneConfig {
  const item = record(input, 'Scene');
  if (item.version !== 1) throw new RangeError('Unsupported scene config version.');
  if (!Array.isArray(item.objects) || item.objects.length > 128) throw new RangeError('Provide an array of up to 128 objects.');
  const scene: SceneConfig = { version: 1, objects: item.objects.map(normalizeObject) };
  if (item.scene !== undefined) {
    if (item.scene !== 'studio' && item.scene !== 'fusion' && item.scene !== 'chromatic') throw new TypeError('Unknown demo scene.');
    scene.scene = item.scene;
  }
  if (item.settings !== undefined) scene.settings = normalizeSettings(item.settings);
  if (item.fusion !== undefined) {
    const value = record(item.fusion, 'Fusion');
    const settings: Partial<FusionSettings> = {};
    if (value.mode !== undefined) {
      if (value.mode !== 'disabled' && value.mode !== 'proximity' && value.mode !== 'manual') throw new TypeError('Invalid fusion mode.');
      settings.mode = value.mode;
    }
    for (const key of Object.keys(fusionParameters) as (keyof typeof fusionParameters)[]) {
      if (value[key] !== undefined) settings[key] = number(value[key], key, fusionParameters[key].min, fusionParameters[key].max);
    }
    scene.fusion = resolveFusion(settings);
  }
  if (item.fusionLinks !== undefined) {
    if (!Array.isArray(item.fusionLinks) || item.fusionLinks.length > 512) throw new RangeError('Provide up to 512 fusion links.');
    const existing = new Set<string>();
    scene.fusionLinks = [];
    for (const pair of item.fusionLinks) {
      if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(x => Number.isInteger(x) && x >= 0 && x < scene.objects.length)
          || pair[0] === pair[1]) throw new RangeError('Invalid fusion link.');
      const a = Math.min(...pair), b = Math.max(...pair);
      const group = scene.objects[a].fusionGroup;
      if (!group || group !== scene.objects[b].fusionGroup) throw new RangeError('Fusion link must connect members of the same group.');
      const key = `${a}:${b}`;
      if (!existing.has(key)) scene.fusionLinks.push([a, b]);
      existing.add(key);
    }
  }
  if (item.lights !== undefined) {
    if (!Array.isArray(item.lights) || item.lights.length > 4) throw new RangeError('Provide an array of up to four lights.');
    scene.lights = item.lights.map(normalizeLight);
  }
  if (item.background !== undefined) {
    if (typeof item.background !== 'string' || item.background.length > 128) throw new TypeError('Background must be a short source id.');
    scene.background = item.background;
  }
  if (item.stage !== undefined) {
    const size = record(item.stage, 'Stage');
    scene.stage = { width: number(size.width, 'stage.width', 1, 8192), height: number(size.height, 'stage.height', 1, 8192) };
  }
  return scene;
}

export function serializeConfig(config: SceneConfig): string {
  return JSON.stringify(normalizeConfig(config), null, 2);
}

export function parseConfig(json: string): SceneConfig {
  if (json.length > 1_000_000) throw new RangeError('Scene config exceeds 1 MB.');
  return normalizeConfig(JSON.parse(json));
}
