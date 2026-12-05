import type { BackgroundSource } from './background.js';
import { compileShape, getAnalyticShape, makeShapeDistance } from './geometry.js';
import type { Shape, ShapeDistance, ShapeField } from './geometry.js';
import { FusionSolver, fusionKey, resolveFusion } from './fusion.js';
import type { FusionMember, FusionSettings } from './fusion.js';
import { FusionRenderer } from './fusion-render.js';
import { createResources, createTarget, createTexture } from './gl-resources.js';
import type { RenderTarget, TextureResources } from './gl-resources.js';
import { hexToRgb, resolveMaterial } from './material.js';
import type { Material, MaterialInput } from './material.js';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface RenderSettings {
  quality: Quality;
  resolutionScale: number;
  textureScale: number;
  maxFPS: number;
  adaptive: boolean;
  animation: boolean;
}

export const settingsDefaults: Readonly<RenderSettings> = Object.freeze({
  quality: 'high',
  resolutionScale: 1,
  textureScale: 1,
  maxFPS: 60,
  adaptive: false,
  animation: true,
});

export interface Light {
  type?: 'point' | 'directional';
  /** Normalized scene position for a point light. Vector towards a directional light. */
  x: number;
  y: number;
  z?: number;
  color?: string;
  intensity?: number;
  softness?: number;
}

export interface EngineOptions {
  background?: BackgroundSource | null;
  settings?: Partial<RenderSettings>;
  lights?: readonly Light[];
  autoStart?: boolean;
  observe?: boolean;
  powerPreference?: WebGLPowerPreference;
  preserveDrawingBuffer?: boolean;
  fusion?: Partial<FusionSettings>;
}

export interface GlassObjectInput {
  /** Object rectangle in CSS pixels. Position is the top-left before rotation. */
  x: number;
  y: number;
  width: number;
  height: number;
  shape?: Shape;
  material?: MaterialInput;
  rotation?: number;
  visible?: boolean;
  /** Empty string excludes the object from all fusion groups. */
  fusionGroup?: string;
}

export type GlassObjectOptions = GlassObjectInput;
export type ObjectPatch = Partial<GlassObjectInput>;

export interface EngineStats {
  fps: number;
  frameMs: number;
  gpuMs: number | null;
  frames: number;
  width: number;
  height: number;
  renderScale: number;
  objectsDrawn: number;
  textures: number;
}

interface DrawRect { x: number; y: number; right: number; top: number }
interface FieldTexture extends ShapeField { texture: WebGLTexture; stamp: number }
interface SceneDraw {
  object: GlassObject;
  cos: number;
  sin: number;
  bounds: DrawRect;
  members?: FusionMember<GlassObject>[];
}
interface TimerExtension { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
interface HitField { width: number; height: number; shape: Shape; distance: ShapeDistance }

const QUALITY = {
  low: { id: 0, scale: 0.67, field: 128 },
  medium: { id: 1, scale: 0.85, field: 192 },
  high: { id: 2, scale: 1, field: 320 },
  ultra: { id: 3, scale: 1, field: 512 },
};
const DEFAULT_SHAPE: Shape = Object.freeze({ type: 'rectangle', radius: 24 });
const DEFAULT_LIGHTS: readonly Light[] = [
  { x: .20, y: -.22, z: .42, color: '#fcfdff', intensity: 1.0, softness: .25 },
  { x: .78, y: 1.26, z: .35, color: '#dce9ff', intensity: .69, softness: .40 },
];
const MAX_LIGHTS = 4;
const MAX_FIELDS = 28;
const FIT_MAX_PIXELS = 12_000_000;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const finite = (n: number | undefined, fallback: number) => typeof n === 'number' && Number.isFinite(n) ? n : fallback;

export function normalizeSettings(
  patch: Partial<RenderSettings> = {},
  base: Readonly<RenderSettings> = settingsDefaults,
): RenderSettings {
  const quality = patch.quality;
  return {
    quality: quality !== undefined && Object.hasOwn(QUALITY, quality) ? quality : base.quality,
    resolutionScale: clamp(finite(patch.resolutionScale, base.resolutionScale), .25, 2),
    textureScale: clamp(finite(patch.textureScale, base.textureScale), .25, 2),
    maxFPS: clamp(finite(patch.maxFPS, base.maxFPS), 1, 120),
    adaptive: typeof patch.adaptive === 'boolean' ? patch.adaptive : base.adaptive,
    animation: typeof patch.animation === 'boolean' ? patch.animation : base.animation,
  };
}

function mediaSize(element: TexImageSource): [number, number] {
  const source = element as {
    displayWidth?: number; displayHeight?: number;
    videoWidth?: number; videoHeight?: number;
    naturalWidth?: number; naturalHeight?: number;
    width?: number; height?: number;
  };
  return [
    source.displayWidth ?? source.videoWidth ?? source.naturalWidth ?? source.width ?? 0,
    source.displayHeight ?? source.videoHeight ?? source.naturalHeight ?? source.height ?? 0,
  ];
}

function videoMedia(element: TexImageSource): element is HTMLVideoElement {
  return typeof HTMLVideoElement !== 'undefined' && element instanceof HTMLVideoElement;
}

function prepareLight(light: Light): Required<Light> {
  return {
    type: light.type === 'directional' ? 'directional' : 'point',
    x: clamp(finite(light.x, .25), -5, 6),
    y: clamp(finite(light.y, .25), -5, 6),
    z: clamp(finite(light.z, .5), .04, 5),
    color: light.color ?? '#ffffff',
    intensity: clamp(finite(light.intensity, 1), 0, 4),
    softness: clamp(finite(light.softness, .35), 0, 1),
  };
}

export class GlassObject {
  readonly id: number;
  #engine: LiquidGlassEngine;
  #state: Required<GlassObjectInput> & { material: Readonly<Material> };
  #hitField?: HitField;

  constructor(engine: LiquidGlassEngine, id: number, input: GlassObjectInput) {
    this.#engine = engine;
    this.id = id;
    this.#state = {
      x: 0, y: 0, width: 0, height: 0, rotation: 0, visible: true,
      shape: DEFAULT_SHAPE, fusionGroup: '',
      material: Object.freeze(resolveMaterial()),
    };
    this.update(input);
  }

  get x() { return this.#state.x; }
  get y() { return this.#state.y; }
  get width() { return this.#state.width; }
  get height() { return this.#state.height; }
  get shape() { return this.#state.shape; }
  get material() { return this.#state.material; }
  get rotation() { return this.#state.rotation; }
  get visible() { return this.#state.visible; }
  get fusionGroup() { return this.#state.fusionGroup; }

  update(patch: Partial<GlassObjectInput>): this {
    const state = this.#state;
    this.#state = {
      x: clamp(finite(patch.x, state.x), -100_000, 100_000),
      y: clamp(finite(patch.y, state.y), -100_000, 100_000),
      width: clamp(finite(patch.width, state.width), 0, 32_768),
      height: clamp(finite(patch.height, state.height), 0, 32_768),
      rotation: finite(patch.rotation, state.rotation) % (2 * Math.PI),
      visible: typeof patch.visible === 'boolean' ? patch.visible : state.visible,
      fusionGroup: typeof patch.fusionGroup === 'string' ? patch.fusionGroup.trim().slice(0, 64) : state.fusionGroup,
      shape: patch.shape ?? state.shape,
      material: patch.material ? Object.freeze(resolveMaterial(patch.material, state.material)) : state.material,
    };
    this.#engine.invalidate();
    return this;
  }

  contains(x: number, y: number): boolean {
    return this.distanceAt(x, y) <= 0;
  }

  /** Signed distance to the object's source shape in scene coordinates. */
  distanceAt(x: number, y: number): number {
    const state = this.#state;
    if (!state.visible || state.width <= 0 || state.height <= 0) return Infinity;
    const rx = x - state.x - state.width * .5;
    const ry = y - state.y - state.height * .5;
    const sin = Math.sin(state.rotation);
    const cos = Math.cos(state.rotation);
    let field = this.#hitField;
    if (!field || field.shape !== state.shape || field.width !== state.width || field.height !== state.height) {
      field = {
        shape: state.shape,
        width: state.width,
        height: state.height,
        distance: makeShapeDistance(state.shape, state.width, state.height),
      };
      this.#hitField = field;
    }
    return field.distance(rx * cos + ry * sin + state.width * .5, ry * cos - rx * sin + state.height * .5);
  }

  remove(): void {
    this.#engine.remove(this);
  }
}

export class LiquidGlassEngine {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  #resources: TextureResources;
  #settings: RenderSettings;
  #fusionSettings: FusionSettings;
  #fusionSolver = new FusionSolver<GlassObject>();
  #fusionRenderer?: FusionRenderer;
  #manualLinks = new Map<string, readonly [GlassObject, GlassObject]>();
  #fusionComponents: FusionMember<GlassObject>[][] = [];
  #fusionElapsed = 0;
  #background: BackgroundSource | null = null;
  #backgroundDirty = true;
  #backgroundFailed = false;
  #mediaWidth = 0;
  #mediaHeight = 0;
  #mediaTime = -1;
  #detachMediaEvents?: () => void;
  #lights: Required<Light>[] = [];
  #lightPositions = new Float32Array(MAX_LIGHTS * 4);
  #lightColors = new Float32Array(MAX_LIGHTS * 4);
  #objects: GlassObject[] = [];
  #nextId = 1;
  #targets?: [RenderTarget, RenderTarget];
  #fieldKeys = new WeakMap<Shape, number>();
  #fieldIds = 0;
  #fields = new Map<string, FieldTexture>();
  #stamp = 0;
  #pointer = { x: 0, y: 0, active: false, strength: 0 };
  #observer?: ResizeObserver;
  #intersection?: IntersectionObserver;
  #inViewport = true;
  #autoResize = true;
  #running = false;
  #lost = false;
  #disposed = false;
  #dirty = true;
  #raf = 0;
  #cssWidth = 1;
  #cssHeight = 1;
  #dpr = 1;
  #canvasWidth = 0;
  #canvasHeight = 0;
  #maxSize = 1;
  #lastTick = -Infinity;
  #lastFrame = -Infinity;
  #clock = 0;
  #adaptiveScale = 1;
  #adaptedAt = -Infinity;
  #timer: TimerExtension | null = null;
  #queries: WebGLQuery[] = [];
  #stats: EngineStats = {
    fps: 0, frameMs: 0, gpuMs: null, frames: 0, width: 0, height: 0,
    renderScale: 1, objectsDrawn: 0, textures: 0,
  };

  constructor(canvas: HTMLCanvasElement, options: EngineOptions = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: options.powerPreference ?? 'high-performance',
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
    });
    if (!gl) throw new Error('Liquid Glass Engine requires WebGL 2.');
    this.gl = gl;
    this.#settings = normalizeSettings(options.settings);
    this.#fusionSettings = resolveFusion(options.fusion);
    this.#resources = this.#initialize();
    canvas.addEventListener('webglcontextlost', this.#onLost);
    canvas.addEventListener('webglcontextrestored', this.#onRestore);
    this.setBackground(options.background ?? null);
    this.setLights(options.lights ?? DEFAULT_LIGHTS);
    this.resize();
    if (options.observe !== false && typeof ResizeObserver !== 'undefined') {
      this.#observer = new ResizeObserver(() => {
        if (this.#autoResize && !this.#disposed) this.resize();
      });
      this.#observer.observe(canvas);
    }
    if (options.observe !== false && typeof IntersectionObserver !== 'undefined') {
      this.#intersection = new IntersectionObserver(([entry]) => {
        this.#inViewport = !!entry?.isIntersecting;
        if (this.#inViewport) this.invalidate();
        else this.#cancelFrame();
      });
      this.#intersection.observe(canvas);
    }
    document.addEventListener('visibilitychange', this.#onVisibility);
    if (options.autoStart !== false) this.start();
  }

  get stats(): Readonly<EngineStats> { return { ...this.#stats }; }
  get settings(): Readonly<RenderSettings> { return { ...this.#settings }; }
  get objects(): readonly GlassObject[] { return this.#objects.slice(); }
  get fusion(): Readonly<FusionSettings> { return { ...this.#fusionSettings }; }
  get fusionLinks(): ReadonlyArray<readonly [GlassObject, GlassObject]> {
    return [...this.#manualLinks.values()].filter(([a,b]) => a.fusionGroup && a.fusionGroup === b.fusionGroup);
  }
  get contextLost(): boolean { return this.#lost || this.gl.isContextLost(); }

  setFusion(patch: Partial<FusionSettings>): void {
    this.#ensureAlive();
    this.#fusionSettings = resolveFusion(patch, this.#fusionSettings);
    if (this.#fusionSettings.mode === 'disabled') {
      this.#fusionSolver.reset();
      this.#fusionComponents = [];
      this.#fusionRenderer?.dispose();
      this.#fusionRenderer = undefined;
    }
    this.invalidate();
  }

  /** Connect or disconnect two objects in Manual mode. Setting the link never moves either object. */
  setFusionLink(a: GlassObject, b: GlassObject, connected = true): void {
    this.#ensureAlive();
    if (a === b || !this.#objects.includes(a) || !this.#objects.includes(b)) {
      throw new TypeError('Fusion links require two different objects from this engine.');
    }
    const key = fusionKey(a.id, b.id);
    if (connected) {
      if (!a.fusionGroup || a.fusionGroup !== b.fusionGroup) throw new RangeError('Fusion links require the same nonempty group.');
      this.#manualLinks.set(key, [a, b]);
    } else this.#manualLinks.delete(key);
    this.invalidate();
  }

  add(input: GlassObjectInput): GlassObject {
    this.#ensureAlive();
    const object = new GlassObject(this, this.#nextId++, input);
    this.#objects.push(object);
    this.invalidate();
    return object;
  }

  update(object: GlassObject, patch: Partial<GlassObjectInput>): GlassObject {
    if (!this.#objects.includes(object)) throw new Error('Liquid Glass: object does not belong to this scene.');
    return object.update(patch);
  }

  remove(object: GlassObject): boolean {
    const index = this.#objects.indexOf(object);
    if (index < 0) return false;
    this.#objects.splice(index, 1);
    for (const [key, pair] of this.#manualLinks) if (pair.includes(object)) this.#manualLinks.delete(key);
    this.invalidate();
    return true;
  }

  bringToFront(object: GlassObject): void {
    const index = this.#objects.indexOf(object);
    if (index < 0 || index === this.#objects.length - 1) return;
    this.#objects.push(...this.#objects.splice(index, 1));
    this.invalidate();
  }

  clear(): void {
    this.#objects.length = 0;
    this.#manualLinks.clear();
    this.#fusionComponents = [];
    this.#fusionSolver.reset();
    this.#dropFields();
    this.invalidate();
  }

  hitTest(x: number, y: number): GlassObject | undefined {
    for (let index = this.#objects.length - 1; index >= 0; index--) {
      const object = this.#objects[index];
      if (object.contains(x, y)) return object;
    }
    for (const members of this.#fusionComponents) {
      let nearest = members[0].object, reach = members[0].radius;
      let d = nearest.distanceAt(x, y) - this.#fusionSolver.offset(nearest);
      let closest = d;
      for (const { object, radius } of members.slice(1)) {
        const next = object.distanceAt(x, y) - this.#fusionSolver.offset(object);
        const k = Math.max(.001, Math.min(reach, radius));
        const h = clamp(.5 + .5 * (next - d) / k, 0, 1);
        d = next * (1 - h) + d * h - k * h * (1 - h);
        reach = radius * (1 - h) + reach * h;
        if (next < closest) {
          nearest = object;
          closest = next;
        }
      }
      if (d <= 0) return nearest;
    }
    return undefined;
  }

  resize(width?: number, height?: number, dpr?: number): void {
    if (this.#disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    this.#autoResize = width === undefined && height === undefined;
    this.#cssWidth = Math.max(1, finite(width, rect.width || this.canvas.clientWidth || 1));
    this.#cssHeight = Math.max(1, finite(height, rect.height || this.canvas.clientHeight || 1));
    this.#dpr = clamp(finite(dpr, window.devicePixelRatio || 1), .25, 4);
    this.invalidate();
  }

  setBackground(source: BackgroundSource | null): void {
    this.#ensureAlive();
    this.#detachMediaEvents?.();
    this.#detachMediaEvents = undefined;
    this.#background = source;
    this.#backgroundFailed = false;
    this.#backgroundDirty = true;
    this.#mediaWidth = 0;
    this.#mediaHeight = 0;
    this.#mediaTime = -1;
    if (source?.kind === 'media' && source.element instanceof EventTarget) {
      const media = source.element;
      const events = ['load', 'loadeddata', 'seeked', 'play', 'pause', 'resize'];
      const refresh = () => {
        this.#backgroundDirty = true;
        this.#backgroundFailed = false;
        this.invalidate();
      };
      events.forEach(event => media.addEventListener(event, refresh));
      this.#detachMediaEvents = () => events.forEach(event => media.removeEventListener(event, refresh));
    }
    this.invalidate();
  }

  /** Re-uploads a mutated static source on the next render. */
  refreshBackground(): void {
    this.#backgroundDirty = true;
    this.#backgroundFailed = false;
    this.invalidate();
  }

  setSettings(patch: Partial<RenderSettings>): void {
    this.#ensureAlive();
    const next = normalizeSettings(patch, this.#settings);
    if (next.quality !== this.#settings.quality || next.textureScale !== this.#settings.textureScale) {
      this.#dropFields();
    }
    if (next.adaptive !== this.#settings.adaptive || next.quality !== this.#settings.quality) {
      this.#adaptiveScale = 1;
    }
    this.#settings = next;
    this.invalidate();
  }

  setLights(lights: readonly Light[]): void {
    this.#ensureAlive();
    this.#lights = lights.slice(0, MAX_LIGHTS).map(prepareLight);
    this.#lights.forEach((light, index) => {
      const energy = light.type === 'directional' ? -light.intensity : light.intensity;
      this.#lightPositions.set([light.x, light.y, light.z, energy], index * 4);
      this.#lightColors.set([...hexToRgb(light.color), light.softness], index * 4);
    });
    this.invalidate();
  }

  setPointer(x: number, y: number, active = true): void {
    this.#pointer.x = finite(x, this.#pointer.x);
    this.#pointer.y = finite(y, this.#pointer.y);
    this.#pointer.active = active;
    this.invalidate();
  }

  invalidate(): void {
    this.#dirty = true;
    this.#requestFrame();
  }

  start(): void {
    this.#ensureAlive();
    this.#running = true;
    this.invalidate();
  }

  stop(): void {
    this.#running = false;
    this.#cancelFrame();
  }

  render(time = performance.now()): void {
    if (this.#disposed || this.#lost || this.gl.isContextLost()) return;
    const started = performance.now();
    const previousFrame = this.#lastFrame;
    const elapsed = Number.isFinite(previousFrame) ? Math.max(0, time - previousFrame) : 0;
    this.#fusionElapsed = Number.isFinite(previousFrame) ? elapsed * .001 : 1 / 60;
    this.#lastFrame = time;
    this.#dirty = false;
    if (this.#settings.animation) this.#clock += Math.min(elapsed, 100) * .001;
    const pointer = this.#pointer;
    const intensity = pointer.active && this.#settings.animation ? 1 : 0;
    const smoothing = elapsed > 0 ? 1 - Math.exp(-elapsed / 85) : 0.35;
    pointer.strength += (intensity - pointer.strength) * smoothing;
    if (Math.abs(pointer.strength - intensity) < .003) pointer.strength = intensity;

    this.#readTimers();
    this.#updateAdaptive(time, elapsed);
    this.#resizeTargets();
    const gl = this.gl;
    let query: WebGLQuery | null = null;
    if (this.#timer && this.#queries.length < 3 && this.#stats.frames % 4 === 0) {
      query = gl.createQuery();
      if (query) gl.beginQuery(this.#timer.TIME_ELAPSED_EXT, query);
    }
    try {
      this.#renderScene();
    } finally {
      if (query && this.#timer) {
        gl.endQuery(this.#timer.TIME_ELAPSED_EXT);
        this.#queries.push(query);
      }
    }
    if (elapsed > 0 && elapsed < 300) {
      const fps = 1000 / elapsed;
      this.#stats.fps = this.#stats.fps ? this.#stats.fps * .88 + fps * .12 : fps;
    } else if (elapsed >= 300) {
      this.#stats.fps = 0;
    }
    this.#stats.frames++;
    this.#stats.frameMs = performance.now() - started;
    this.#stats.textures = 4 + this.#fields.size + (this.#fusionRenderer ? 2 : 0);
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.stop();
    this.#observer?.disconnect();
    this.#intersection?.disconnect();
    this.#detachMediaEvents?.();
    this.canvas.removeEventListener('webglcontextlost', this.#onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.#onRestore);
    document.removeEventListener('visibilitychange', this.#onVisibility);
    this.#dropFields();
    this.#fusionRenderer?.dispose();
    this.#fusionRenderer = undefined;
    this.#fusionSolver.reset();
    this.#fusionComponents = [];
    this.#manualLinks.clear();
    this.#dropTargets();
    const { gl } = this;
    const { background, glass, vao, media, empty } = this.#resources;
    gl.deleteProgram(background.handle);
    gl.deleteProgram(glass.handle);
    gl.deleteVertexArray(vao);
    gl.deleteTexture(media);
    gl.deleteTexture(empty);
    this.#queries.forEach(query => gl.deleteQuery(query));
    this.#queries.length = 0;
    this.#objects.length = 0;
    this.#background = null;
    this.#stats.textures = 0;
  }

  #ensureAlive(): void {
    if (this.#disposed) throw new Error('Liquid Glass: the engine has been disposed.');
  }

  #initialize(): TextureResources {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.#timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null;
    const dims: Int32Array = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    this.#maxSize = Math.min(dims[0], dims[1], gl.getParameter(gl.MAX_TEXTURE_SIZE));
    return createResources(gl);
  }

  #onLost = (event: Event): void => {
    event.preventDefault();
    this.#lost = true;
    this.#cancelFrame();
    this.#fields.clear();
    this.#fusionRenderer = undefined;
    this.#targets = undefined;
    this.#queries.length = 0;
    this.#stats.gpuMs = null;
    this.#stats.textures = 0;
    this.#canvasWidth = this.#canvasHeight = 0;
    this.canvas.dispatchEvent(new CustomEvent('liquidglasscontextlost'));
  };

  #onRestore = (): void => {
    try {
      this.#resources = this.#initialize();
      this.#mediaWidth = this.#mediaHeight = 0;
      this.#mediaTime = -1;
      this.#lost = false;
      this.refreshBackground();
      this.canvas.dispatchEvent(new CustomEvent('liquidglasscontextrestored'));
    } catch (error) {
      this.#report(error);
    }
  };

  #onVisibility = (): void => {
    if (document.hidden) this.#cancelFrame();
    else this.invalidate();
  };

  #report(error: unknown): void {
    this.canvas.dispatchEvent(new CustomEvent('liquidglasserror', { detail: error }));
  }

  #requestFrame(): void {
    if (this.#running && !this.#lost && !this.#raf && this.#inViewport && !document.hidden) {
      this.#raf = requestAnimationFrame(this.#tick);
    }
  }

  #cancelFrame(): void {
    if (this.#raf) cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  #isDynamic(): boolean {
    const source = this.#background;
    if (!source || this.#backgroundFailed) return false;
    if (source.kind === 'texture') return source.dynamic !== false;
    if (videoMedia(source.element)) return source.dynamic !== false && !source.element.paused && !source.element.ended;
    return source.dynamic === true;
  }

  #isMoving(): boolean {
    if (!this.#settings.animation) return false;
    if (this.#fusionSolver.moving) return true;
    const pointerTarget = this.#pointer.active ? 1 : 0;
    return this.#pointer.strength !== pointerTarget || this.#objects.some(object =>
      object.visible && object.material.opacity > 0 && object.material.ripple > 0 && object.material.animationSpeed > 0);
  }

  #tick = (time: number): void => {
    this.#raf = 0;
    if (!this.#running || this.#lost || !this.#inViewport || document.hidden) return;
    if (!this.#dirty && !this.#isDynamic() && !this.#isMoving()) return;
    const interval = 1_000 / this.#settings.maxFPS;
    const now = performance.now();
    const elapsed = now - this.#lastTick;
    if (elapsed >= interval - 1.3) {
      // Retain small display-refresh phase error. Slow frames must never create a catch-up burst.
      const drift = Number.isFinite(elapsed)
        ? clamp(elapsed - interval, 0, Math.min(interval * .66, 12))
        : 0;
      this.#lastTick = now - drift;
      try {
        this.render(time);
      } catch (error) {
        this.#report(error);
        return;
      }
    }
    if (this.#dirty || this.#isDynamic() || this.#isMoving()) this.#requestFrame();
  };

  #readTimers(): void {
    const { gl } = this;
    if (!this.#timer || !this.#queries.length) return;
    if (gl.getParameter(this.#timer.GPU_DISJOINT_EXT)) {
      this.#queries.forEach(query => gl.deleteQuery(query));
      this.#queries.length = 0;
      this.#stats.gpuMs = null;
      return;
    }
    while (this.#queries[0] && gl.getQueryParameter(this.#queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = this.#queries.shift()!;
      const ms: number = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      this.#stats.gpuMs = this.#stats.gpuMs === null ? ms : this.#stats.gpuMs * .78 + ms * .22;
      gl.deleteQuery(query);
    }
  }

  #updateAdaptive(time: number, elapsed: number): void {
    if (!this.#settings.adaptive || time - this.#adaptedAt < 650 || elapsed <= 0 || elapsed > 200) return;
    const budget = 1_000 / this.#settings.maxFPS;
    const cost = this.#stats.gpuMs ?? Math.max(this.#stats.frameMs, elapsed > budget * 1.45 ? elapsed * .93 : 0);
    const next = cost > budget * .92
      ? this.#adaptiveScale * .87
      : this.#adaptiveScale + (cost < budget * .61 ? .045 : 0);
    this.#adaptiveScale = clamp(next, .55, 1);
    this.#adaptedAt = time;
  }

  #resizeTargets(): void {
    const { gl } = this;
    const quality = QUALITY[this.#settings.quality];
    const scale = this.#settings.resolutionScale * this.#adaptiveScale * quality.scale;
    const requested = this.#dpr * scale;
    const ratio = Math.min(requested, this.#maxSize / this.#cssWidth, this.#maxSize / this.#cssHeight,
      Math.sqrt(FIT_MAX_PIXELS / (this.#cssWidth * this.#cssHeight)));
    const width = Math.max(1, Math.round(this.#cssWidth * ratio));
    const height = Math.max(1, Math.round(this.#cssHeight * ratio));
    if (this.#targets && width === this.#canvasWidth && height === this.#canvasHeight) return;
    this.#dropTargets();
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    gl.viewport(0, 0, width, height);
    const first = createTarget(gl, width, height);
    try {
      this.#targets = [first, createTarget(gl, width, height)];
    } catch (error) {
      gl.deleteFramebuffer(first.frame);
      gl.deleteTexture(first.image);
      throw error;
    }
    this.#canvasWidth = width;
    this.#canvasHeight = height;
    this.#stats.width = width;
    this.#stats.height = height;
    this.#stats.renderScale = ratio / this.#dpr;
  }

  #dropTargets(): void {
    for (const target of this.#targets ?? []) {
      this.gl.deleteFramebuffer(target.frame);
      this.gl.deleteTexture(target.image);
    }
    this.#targets = undefined;
  }

  #dropFields(): void {
    this.#fields.forEach(field => this.gl.deleteTexture(field.texture));
    this.#fields.clear();
  }

  #fieldFor(shape: Shape, object: GlassObject): FieldTexture {
    let id = this.#fieldKeys.get(shape);
    if (id === undefined) {
      id = this.#fieldIds++;
      this.#fieldKeys.set(shape, id);
    }
    const quality = QUALITY[this.#settings.quality];
    const resolution = Math.min(this.#maxSize, Math.round(quality.field * this.#settings.textureScale));
    const key = [id, object.width, object.height, resolution].join(':');
    const cached = this.#fields.get(key);
    if (cached) {
      cached.stamp = ++this.#stamp;
      return cached;
    }
    // Preserve enough signed distance for the widest offered bevel.
    const data = compileShape(shape, object.width, object.height, resolution, 48, 128);
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const texture = createTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, data.width, data.height, 0, gl.RG, gl.UNSIGNED_BYTE, data.data);
    const record = { ...data, texture, stamp: ++this.#stamp };
    this.#fields.set(key, record);
    if (this.#fields.size > MAX_FIELDS) {
      let oldest = key;
      for (const [candidate, field] of this.#fields) {
        if (field.stamp < this.#fields.get(oldest)!.stamp) oldest = candidate;
      }
      this.gl.deleteTexture(this.#fields.get(oldest)!.texture);
      this.#fields.delete(oldest);
    }
    return record;
  }

  #drawBackground(target: RenderTarget): void {
    const gl = this.gl;
    const source = this.#background;
    let texture: WebGLTexture | null = null;
    let width = this.#cssWidth;
    let height = this.#cssHeight;
    let flip = false;
    gl.activeTexture(gl.TEXTURE0);
    try {
      if (source?.kind === 'texture') {
        texture = source.getTexture(gl);
        if (texture && !gl.isTexture(texture)) {
          throw new TypeError("Liquid Glass: background texture must be initialized in the engine WebGL context.");
        }
        width = source.width ?? width;
        height = source.height ?? height;
        flip = source.flipY === true;
      } else if (source?.kind === 'media' && !this.#backgroundFailed) {
        const element = source.element;
        [width, height] = mediaSize(element);
        if (width > this.#maxSize || height > this.#maxSize) {
          throw new RangeError("Liquid Glass: background exceeds this GPU's maximum texture dimensions.");
        }
        const video = videoMedia(element);
        const videoChanged = video && element.currentTime !== this.#mediaTime;
        const sizeChanged = width !== this.#mediaWidth || height !== this.#mediaHeight;
        if (width > 0 && height > 0 && (!video || element.readyState >= 2)) {
          if (this.#backgroundDirty || sizeChanged || (video ? videoChanged : source.dynamic === true)) {
            gl.bindTexture(gl.TEXTURE_2D, this.#resources.media);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            if (sizeChanged) {
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, element);
            } else {
              gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, element);
            }
            this.#mediaWidth = width;
            this.#mediaHeight = height;
            this.#mediaTime = video ? element.currentTime : -1;
            this.#backgroundDirty = false;
          }
          flip = true;
          texture = this.#resources.media;
        }
      }
    } catch (error) {
      this.#backgroundFailed = true;
      this.#report(error);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.viewport(0, 0, this.#canvasWidth, this.#canvasHeight);
    gl.bindVertexArray(this.#resources.vao);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    if (!texture) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    const fit = source?.fit ?? 'cover';
    let fitX = 1;
    let fitY = 1;
    if (fit !== 'stretch') {
      const ratio = this.#cssWidth / this.#cssHeight / (width / height);
      fitX = fit === 'cover' ? Math.min(1, ratio) : Math.max(1, ratio);
      fitY = fit === 'cover' ? Math.min(1, 1 / ratio) : Math.max(1, 1 / ratio);
    }
    const { background } = this.#resources;
    gl.useProgram(background.handle);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform2f(background.loc.uFit, fitX, fitY);
    gl.uniform1i(background.loc.uFlip, Number(flip));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  #bounds(object: GlassObject, cos: number, sin: number): DrawRect | null {
    if (!object.visible || object.material.opacity <= 0 || object.width < 1 || object.height < 1) return null;
    const halfWidth = object.width * .5;
    const halfHeight = object.height * .5;
    const centerX = object.x + halfWidth;
    const centerY = object.y + halfHeight;
    const shadowMargin = object.material.outerShadow > 0
      ? (3 + Math.sqrt(object.material.thickness) * 1.67) * 3.8
      : (object.material.caustics > 0 ? 15 : 3);
    const motionMargin = this.#settings.animation && object.material.elastic > 0
      ? Math.min(object.width, object.height) * .09
      : 0;
    const margin = shadowMargin + motionMargin + 4 + Math.abs(this.#fusionSolver.offset(object));
    const extentX = Math.abs(cos) * halfWidth + Math.abs(sin) * halfHeight + margin;
    const extentY = Math.abs(sin) * halfWidth + Math.abs(cos) * halfHeight + margin;
    return this.#clipBounds(centerX - extentX, centerY - extentY, centerX + extentX, centerY + extentY);
  }

  #clipBounds(left: number, upper: number, end: number, lower: number): DrawRect | null {
    const scaleX = this.#canvasWidth / this.#cssWidth;
    const scaleY = this.#canvasHeight / this.#cssHeight;
    const x = clamp(Math.floor(left * scaleX), 0, this.#canvasWidth);
    const right = clamp(Math.ceil(end * scaleX), 0, this.#canvasWidth);
    const y = clamp(Math.floor((this.#cssHeight - lower) * scaleY), 0, this.#canvasHeight);
    const top = clamp(Math.ceil((this.#cssHeight - upper) * scaleY), 0, this.#canvasHeight);
    return x < right && y < top ? { x, y, right, top } : null;
  }

  #drawList(): SceneDraw[] {
    if (this.#fusionSettings.mode !== 'disabled') {
      const candidates = this.#objects.filter(o => o.fusionGroup && o.visible && o.material.opacity > 0 && o.width >= 1 && o.height >= 1);
      this.#fusionComponents = this.#fusionSolver.step(candidates, this.#fusionSettings,
        new Set(this.fusionLinks.map(([a, b]) => fusionKey(a.id, b.id))),
        this.#fusionElapsed, this.#settings.animation);
    }
    const groups = new Map<GlassObject, FusionMember<GlassObject>[]>();
    if (this.#fusionComponents.length) {
      const order = new Map(this.#objects.map((object, index) => [object, index]));
      for (const members of this.#fusionComponents) {
        const top = members.reduce((a, b) => order.get(a.object)! > order.get(b.object)! ? a : b);
        for (const { object } of members) groups.set(object, object === top.object ? members : []);
      }
    }
    const draws: SceneDraw[] = [];
    for (const object of this.#objects) {
      const members = groups.get(object);
      if (members && !members.length) continue;
      if (!members) {
        const cos = Math.cos(object.rotation), sin = Math.sin(object.rotation);
        const bounds = this.#bounds(object, cos, sin);
        if (bounds) draws.push({ object, cos, sin, bounds });
        continue;
      }
      let left = Infinity, upper = Infinity, right = -Infinity, lower = -Infinity;
      for (const { object: member, radius } of members) {
        const cos = Math.abs(Math.cos(member.rotation)), sin = Math.abs(Math.sin(member.rotation));
        const margin = radius * .4 + 56 + Math.min(member.width, member.height) * .075;
        const dx = (cos * member.width + sin * member.height) / 2 + margin;
        const dy = (sin * member.width + cos * member.height) / 2 + margin;
        const x = member.x + member.width / 2, y = member.y + member.height / 2;
        left = Math.min(left, x - dx); right = Math.max(right, x + dx);
        upper = Math.min(upper, y - dy); lower = Math.max(lower, y + dy);
      }
      const bounds = this.#clipBounds(left, upper, right, lower);
      if (bounds) draws.push({ object, cos: 1, sin: 0, bounds, members });
    }
    return draws;
  }

  #blit(source: RenderTarget, target: RenderTarget | null, area: DrawRect): void {
    const gl = this.gl;
    const { x, y, right, top } = area;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target?.frame ?? null);
    gl.blitFramebuffer(x, y, right, top, x, y, right, top, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  #renderScene(): void {
    const { gl } = this;
    let [source, target] = this.#targets!;
    const full = { x: 0, y: 0, right: this.#canvasWidth, top: this.#canvasHeight };
    this.#drawBackground(source);
    let dirty = full;
    const { glass, empty } = this.#resources;
    const visible = this.#drawList();
    if (!visible.length) this.#blit(source, null, full);
    for (let index = 0; index < visible.length; index++) {
      const { object, bounds, cos, sin, members } = visible[index];
      const morph = !members && object.shape.type === 'morph' ? object.shape : undefined;
      const shape = morph?.from ?? object.shape;
      const analytic = members ? null : getAnalyticShape(shape, object.width, object.height);
      gl.activeTexture(gl.TEXTURE1);
      const field = analytic || members ? null : this.#fieldFor(shape, object);
      gl.bindTexture(gl.TEXTURE_2D, field?.texture ?? empty);
      let morphAnalytic: ReturnType<typeof getAnalyticShape> = null;
      let morphField: FieldTexture | null = null;
      if (morph) {
        morphAnalytic = getAnalyticShape(morph.to, object.width, object.height);
        gl.activeTexture(gl.TEXTURE2);
        morphField = morphAnalytic ? null : this.#fieldFor(morph.to, object);
        gl.bindTexture(gl.TEXTURE_2D, morphField?.texture ?? empty);
      }

      // Both targets agree outside the last modified region. Synchronize only
      // that region before writing the next layer so glass can overlap glass.
      const last = index === visible.length - 1;
      this.#blit(source, last ? null : target, last ? full : dirty);
      gl.bindFramebuffer(gl.FRAMEBUFFER, last ? null : target.frame);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(bounds.x, bounds.y, bounds.right - bounds.x, bounds.top - bounds.y);
      const m = object.material;
      const animation = this.#settings.animation ? 1 : 0;
      if (members) this.#fusionRenderer ??= new FusionRenderer(gl);
      const program = members ? this.#fusionRenderer!.program : glass;
      gl.useProgram(program.handle);
      const u = program.loc;
      if (members) {
        const atlasSize = Math.min(1024, Math.max(16, Math.round(QUALITY[this.#settings.quality].field * this.#settings.textureScale))) + 1;
        this.#fusionRenderer!.bind(members, atlasSize, animation, this.#fusionSettings.materialMix,
          member => this.#fieldFor(member.shape, member), member => this.#fusionSolver.offset(member));
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source.image);
      const blur = m.blur + m.frost * (2.5 + m.thickness * .12) + m.roughness * 1.1;
      const useMipmaps = blur > 3.8 || Boolean(members?.some(({object: {material: item}}) =>
        item.blur + item.frost * (2.5 + item.thickness * .12) + item.roughness * 1.1 > 3.8));
      if (useMipmaps) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.uniform1f(u.uMipScale, useMipmaps ? this.#canvasWidth / this.#cssWidth : 0);
      gl.uniform2f(u.uViewport, this.#cssWidth, this.#cssHeight);
      gl.uniform2f(u.uCenter, object.x + object.width * .5, object.y + object.height * .5);
      gl.uniform2f(u.uSize, object.width, object.height);
      gl.uniform2f(u.uRotation, cos, sin);
      if (!members) {
        gl.uniform1f(u.uRecoil, this.#fusionSolver.offset(object));
        gl.uniform1i(u.uShape, analytic?.mode ?? 0);
      }
      if (analytic) gl.uniform4f(u.uShapeParams, ...analytic.params);
      if (field) gl.uniform2f(u.uFieldSpec, field.padding, field.range);
      if (!members) gl.uniform1f(u.uMorphProgress, morph ? clamp(finite(morph.progress, 0), 0, 1) : -1);
      if (morph) {
        gl.uniform1i(u.uMorphShape, morphAnalytic?.mode ?? 0);
        if (morphAnalytic) gl.uniform4f(u.uMorphParams, ...morphAnalytic.params);
        if (morphField) gl.uniform2f(u.uMorphSpec, morphField.padding, morphField.range);
      }
      gl.uniform1i(u.uQuality, QUALITY[this.#settings.quality].id);
      gl.uniform1f(u.uTime, this.#clock);
      gl.uniform3f(u.uPointer, this.#pointer.x, this.#pointer.y, this.#pointer.strength * animation);
      gl.uniform1i(u.uLightCount, this.#lights.length);
      gl.uniform4fv(u.uLights, this.#lightPositions);
      gl.uniform4fv(u.uLightColors, this.#lightColors);
      gl.uniform4f(u.uTransmission, m.opacity, m.thickness, m.ior, m.distortion);
      gl.uniform4f(u.uProfile, m.refractionWidth, m.curvature, m.edgeRadius, m.edgeProfile);
      gl.uniform4f(u.uFinish, m.frost, m.blur, m.roughness, m.absorption);
      gl.uniform4f(u.uColor, ...hexToRgb(m.tint), m.tintStrength);
      gl.uniform4f(u.uColorGrade, m.saturation, m.contrast, m.brightness, m.centerRefraction);
      gl.uniform4f(u.uLighting, m.highlight, m.highlightWidth, m.reflection, m.fresnel);
      gl.uniform4f(u.uEffects, m.aberration, m.dispersion, m.innerShadow, m.outerShadow);
      gl.uniform4f(u.uMotion, m.animationSpeed, m.pointerResponse, m.ripple * animation, m.elastic * animation);
      gl.uniform3f(u.uExtra, m.caustics, m.internalReflection, m.edgeRefraction);
      gl.uniform4f(u.uSpectrumA, m.dispersionEnabled, m.dispersionWidth, m.dispersionFalloff, m.dispersionMaxShift);
      gl.uniform4f(u.uSpectrumB, m.dispersionRed, m.dispersionGreen, m.dispersionBlue, m.dispersionCenter);
      gl.uniform2f(u.uSpectrumC, m.dispersionThickness, m.dispersionCurvature);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (useMipmaps) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      dirty = bounds;
      [source, target] = [target, source];
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    this.#stats.objectsDrawn = visible.length;
  }
}
