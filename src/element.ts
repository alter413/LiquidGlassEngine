import { imageBackground } from './background.js';
import type { BackgroundSource } from './background.js';
import { LiquidGlassEngine } from './engine.js';
import type { GlassObject } from './engine.js';
import { resolveMaterial } from './material.js';
import type { MaterialInput } from './material.js';
import type { Shape } from './geometry.js';
import { getPreset } from './presets.js';

export interface LiquidGlassElement extends HTMLElement {
  material: MaterialInput;
  shape: Shape;
  backgroundSource: BackgroundSource | null;
  readonly engine: LiquidGlassEngine | null;
  readonly glass: GlassObject | null;
}

/** Registers an element without imposing global side effects on the main module. */
export function defineLiquidGlassElement(tag = 'liquid-glass'): CustomElementConstructor {
  const registered = customElements.get(tag);
  if (registered) return registered;
  class LiquidGlass extends HTMLElement implements LiquidGlassElement {
    static observedAttributes = ['src', 'preset', 'radius'];
    engine: LiquidGlassEngine | null = null;
    glass: GlassObject | null = null;
    #observer: ResizeObserver | null = null;
    #imageRequest: AbortController | null = null;
    #background: BackgroundSource | null = null;
    #customMaterial: MaterialInput = {};
    #customShape: Shape | null = null;
    #canvas: HTMLCanvasElement;

    constructor() {
      super();
      const shadow = this.attachShadow({ mode: 'open' });
      shadow.innerHTML = '<style>:host{position:relative;display:grid;place-items:center;isolation:isolate;min-width:1px;min-height:1px}canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1}</style><canvas part="canvas" aria-hidden="true"></canvas><slot></slot>';
      this.#canvas = shadow.querySelector('canvas')!;
      this.addEventListener('pointermove', (event) => {
        const bounds = this.getBoundingClientRect();
        this.engine?.setPointer(event.clientX - bounds.left, event.clientY - bounds.top);
      });
      this.addEventListener('pointerleave', () => this.engine?.setPointer(0, 0, false));
    }

    get material() { return this.#customMaterial; }
    set material(value: MaterialInput) {
      this.#customMaterial = value;
      this.#updateAppearance();
    }
    get shape(): Shape {
      const radius = Number(this.getAttribute('radius') ?? 24);
      return this.#customShape ?? { type: 'rectangle', radius: Number.isFinite(radius) ? radius : 24 };
    }
    set shape(value: Shape) {
      this.#customShape = value;
      this.#updateAppearance();
    }
    get backgroundSource() { return this.#background; }
    set backgroundSource(value: BackgroundSource | null) {
      this.#background = value;
      void this.#loadBackground();
    }

    connectedCallback() {
      if (this.engine) return;
      try {
        this.engine = new LiquidGlassEngine(this.#canvas);
        this.glass = this.engine.add({
          x: 0, y: 0, width: Math.max(1, this.clientWidth), height: Math.max(1, this.clientHeight),
          shape: this.shape,
        });
        this.#updateAppearance();
        this.#observer = new ResizeObserver(() => {
          const width = Math.max(1, this.clientWidth);
          const height = Math.max(1, this.clientHeight);
          this.engine?.resize(width, height);
          this.glass?.update({ width, height });
        });
        this.#observer.observe(this);
        void this.#loadBackground();
        this.engine.start();
      } catch (error) {
        this.#report(error);
      }
    }

    disconnectedCallback() {
      this.#imageRequest?.abort();
      this.#observer?.disconnect();
      this.#observer = null;
      this.engine?.dispose();
      this.engine = null;
      this.glass = null;
    }

    attributeChangedCallback(name: string) {
      if (name === 'src') void this.#loadBackground();
      else this.#updateAppearance();
    }

    #updateAppearance() {
      const preset = getPreset(this.getAttribute('preset') ?? 'classic');
      this.glass?.update({ shape: this.shape, material: resolveMaterial(this.#customMaterial, preset?.material) });
    }

    async #loadBackground() {
      this.#imageRequest?.abort();
      if (!this.engine) return;
      const src = this.getAttribute('src');
      if (this.#background || !src) {
        this.engine.setBackground(this.#background);
        return;
      }
      const request = new AbortController();
      this.#imageRequest = request;
      try {
        const source = await imageBackground(src, { signal: request.signal });
        if (!request.signal.aborted) this.engine?.setBackground(source);
      } catch (error) {
        if (!request.signal.aborted) this.#report(error);
      } finally {
        if (this.#imageRequest === request) this.#imageRequest = null;
      }
    }

    #report(detail: unknown) {
      this.dispatchEvent(new CustomEvent('liquid-glass-error', { detail, bubbles: true, composed: true }));
    }
  }
  customElements.define(tag, LiquidGlass);
  return LiquidGlass;
}
