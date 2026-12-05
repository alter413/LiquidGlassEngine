import { getPreset, LiquidGlassEngine, type GlassObject, type Shape } from '../src/index.js';
import { drawBackdrop, type BackdropId } from './backdrops.js';
import { icon } from './icons.js';

type GalleryGlass = {
  box: [number, number, number, number];
  preset: string;
  shape?: Shape;
};

const cards: ReadonlyArray<{
  title: string; caption: string; backdrop: BackdropId; glass: GalleryGlass[]; overlay: string;
}> = [
  {
    title: 'Bottom navigation', caption: 'An overlapping dock and active tab share the same background.',
    backdrop: 'alpine', glass: [
      {box: [.13, .52, .74, .29], preset: 'thick', shape: {type: 'capsule'}},
      {box: [.16, .55, .19, .23], preset: 'crystal', shape: {type: 'capsule'}},
    ],
    overlay: ['Home', 'Favorites', 'Music'].map((name, i) =>
      `<button class="gallery-hotspot nav-hotspot" type="button" aria-label="${name}" data-nav="${i}" aria-pressed="${i === 0}" style="left:${16 + i * 24}%;top:55%;width:19%;height:23%">${icon(i === 0 ? 'home' : i === 1 ? 'heart' : 'music')}</button>`
    ).join(''),
  },
  {
    title: 'Quick settings', caption: 'Frosted glass combines scattered light with a crisp contour.',
    backdrop: 'flow', glass: [
      {box: [.2,.14,.6,.72], preset: 'frosted', shape: {type: 'rectangle', radius: 24}},
      {box: [.27,.38,.18,.27], preset: 'bright', shape: {type: 'squircle'}},
      {box: [.51,.38,.18,.27], preset: 'soft', shape: {type: 'squircle'}},
    ],
    overlay: `<strong class="quick-settings-title">Quick settings</strong><button class="gallery-hotspot" type="button" data-toggle="1" aria-pressed="false" aria-label="Toggle Bluetooth" style="left:27%;top:38%;width:18%;height:27%">${icon('bluetooth')}</button><button class="gallery-hotspot" type="button" data-toggle="2" aria-pressed="false" aria-label="Toggle brightness" style="left:51%;top:38%;width:18%;height:27%">${icon('sun')}</button>`,
  },
  {
    title: 'Search field', caption: 'The input remains legible over a sharp, refracting capsule.',
    backdrop: 'spectrum', glass: [
      {box: [.15,.37,.7,.27], preset: 'dark', shape: {type: 'capsule'}},
    ],
    overlay: `<div class="gallery-search" style="left:21%;top:37%;width:60%;height:27%">${icon('search')}<input type="search" aria-label="Gallery search example" placeholder="Search materials"></div>`,
  },
  {
    title: 'Volume slider', caption: 'The handle samples the already rendered glass track.',
    backdrop: 'studio', glass: [
      {box: [.12,.42,.76,.18], preset: 'thin', shape: {type: 'capsule'}},
      {box: [.53,.385,.17,.25], preset: 'bright', shape: {type: 'capsule'}},
    ],
    overlay: `<input class="gallery-slider" type="range" min="0" max="100" value="65" aria-label="Gallery volume example" style="left:12%;top:38%;width:76%;height:26%"><span class="gallery-value" style="left:43%;top:66%">65%</span>`,
  },
  {
    title: 'Message bubble', caption: 'The same optical profile follows the tail and rounded wall.',
    backdrop: 'alpine', glass: [
      {box: [.18,.28,.66,.48], preset: 'reference-1', shape: {type: 'bubble', radius: 24, tail: 'right'}},
    ],
    overlay: '<div class="gallery-overlay-panel" style="left:24%;top:28%;width:53%;height:39%"><strong>Trail report</strong><p>Clear skies above the lake.</p></div>',
  },
  {
    title: 'Recording timer', caption: 'A crisp rim stays defined against saturated moving color.',
    backdrop: 'flow', glass: [
      {box: [.17,.36,.66,.31], preset: 'reference-7', shape: {type: 'capsule'}},
    ],
    overlay: `<button class="gallery-record" type="button" aria-label="Start recording timer" aria-pressed="false">${icon('mic')}<span>00:00</span></button>`,
  },
];

type CardState = {
  element: HTMLElement;
  engine: LiquidGlassEngine;
  objects: GlassObject[];
  measure: () => void;
  animateBackdrop?: (now: number) => void;
};

export function mountGallery(container: HTMLElement, landscape: HTMLImageElement) {
  container.innerHTML = cards.map(({title, caption, overlay}) => `
    <article class="gallery-card">
      <div class="gallery-preview">
        <canvas aria-hidden="true"></canvas>
        <div class="gallery-interaction">${overlay}</div>
      </div>
      <div class="gallery-copy"><h2>${title}</h2><p>${caption}</p></div>
    </article>
  `).join('');
  const elements = Array.from(container.querySelectorAll<HTMLElement>('.gallery-preview'));
  const states = new Map<number, CardState>();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false;
  let volume = .65;
  let activeTab = 0;
  let recordStart = 0;
  let timerInterval = 0;
  let animationFrame = 0;
  let volumeFrame = 0;
  let backgroundFrame = 0;
  let backdropTime = 0;

  function resizeCard(index: number, element: HTMLElement) {
    let state = states.get(index);
    if (!state && visible && element.clientWidth > 0) {
      try {
        const canvas = element.querySelector('canvas')!;
        const engine = new LiquidGlassEngine(canvas, {settings: {quality: 'medium', adaptive: false, maxFPS: 30, animation: !reducedMotion}});
        const spec = cards[index]!;
        const backdrop = document.createElement('canvas');
        const updateBackdrop = (time = backdropTime) => {
          drawBackdrop(backdrop, spec.backdrop, {width: element.clientWidth, height: element.clientHeight, media: landscape, time});
        };
        const dynamic = spec.backdrop === 'flow' && !reducedMotion;
        const objects = spec.glass.map(object => engine.add({
          x: 0, y: 0, width: 1, height: 1,
          shape: object.shape ?? {type: 'rectangle', radius: 18},
          material: getPreset(object.preset)!.material,
        }));
        const measure = () => {
          const w = element.clientWidth, h = element.clientHeight;
          if (!w || !h) return;
          updateBackdrop();
          engine.resize(w, h);
          engine.setBackground({kind: 'media', element: backdrop, fit: 'stretch', dynamic});
          objects.forEach((object, i) => {
            const [x, y, width, height] = spec.glass[i]!.box;
            object.update({x: x * w, y: y * h, width: width * w, height: height * h});
          });
          if (index === 0) objects[1]?.update({x: (.16 + activeTab * .24) * w});
          if (index === 3) objects[1]?.update({x: (.13 + volume * .565) * w});
        };
        state = {element, engine, objects, measure, ...(dynamic ? {animateBackdrop: updateBackdrop} : {})};
        states.set(index, state);
        element.addEventListener('pointermove', event => {
          const rect = element.getBoundingClientRect();
          engine.setPointer(event.clientX - rect.left, event.clientY - rect.top);
        });
        element.addEventListener('pointerleave', () => engine.setPointer(0, 0, false));
      } catch {
        return;
      }
    }
    state?.measure();
  }

  const observer = new ResizeObserver(entries => {
    if (!visible) return;
    for (const {target} of entries) {
      const index = elements.indexOf(target as HTMLElement);
      if (index >= 0) resizeCard(index, target as HTMLElement);
    }
  });
  elements.forEach(element => observer.observe(element));
  landscape.addEventListener('load', () => {
    if (visible) states.forEach(state => state.measure());
  });

  function animateX(object: GlassObject | undefined, target: number, slot: 'nav' | 'volume') {
    if (!object) return;
    if (slot === 'nav') cancelAnimationFrame(animationFrame);
    else cancelAnimationFrame(volumeFrame);
    if (reducedMotion) {
      object.update({x: target});
      return;
    }
    const start = performance.now(), from = object.x;
    const duration = slot === 'nav' ? 220 : 110;
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      object.update({x: from + (target - from) * (1 - (1 - t) ** 3)});
      if (t < 1) {
        if (slot === 'nav') animationFrame = requestAnimationFrame(animate);
        else volumeFrame = requestAnimationFrame(animate);
      }
    };
    if (slot === 'nav') animationFrame = requestAnimationFrame(animate);
    else volumeFrame = requestAnimationFrame(animate);
  }

  container.addEventListener('click', event => {
    const control = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!control) return;
    if (control.dataset.nav !== undefined) {
      activeTab = Number(control.dataset.nav);
      const state = states.get(0);
      if (state) animateX(state.objects[1], (.16 + activeTab * .24) * state.element.clientWidth, 'nav');
      container.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach(button => button.setAttribute('aria-pressed', String(button === control)));
    }
    if (control.dataset.toggle !== undefined) {
      const on = control.getAttribute('aria-pressed') !== 'true';
      control.setAttribute('aria-pressed', String(on));
      const object = states.get(1)?.objects[Number(control.dataset.toggle)];
      const preset = getPreset(on ? 'bright' : (control.dataset.toggle === '1' ? 'crystal' : 'soft'));
      if (object && preset) object.update({material: preset.material});
    }
    if (control.classList.contains('gallery-record')) {
      const time = control.querySelector('span')!;
      if (recordStart) {
        recordStart = 0;
        window.clearInterval(timerInterval);
        control.setAttribute('aria-label', 'Start recording timer');
        control.setAttribute('aria-pressed', 'false');
      } else {
        recordStart = performance.now();
        time.textContent = '00:00';
        control.setAttribute('aria-label', 'Stop recording timer');
        control.setAttribute('aria-pressed', 'true');
        timerInterval = window.setInterval(() => {
          const elapsed = Math.floor((performance.now() - recordStart) / 1000);
          time.textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
        }, 200);
      }
    }
  });
  container.addEventListener('input', event => {
    const control = event.target as HTMLInputElement;
    if (!control.classList.contains('gallery-slider')) return;
    const state = states.get(3);
    volume = Number(control.value) / 100;
    if (state) animateX(state.objects[1], (.13 + volume * .565) * state.element.clientWidth, 'volume');
    container.querySelector('.gallery-value')!.textContent = `${control.value}%`;
  });

  function animateBackdrops(now: number) {
    if (!visible || reducedMotion) return;
    if (now - backdropTime > 1000 / 24) {
      backdropTime = now;
      states.forEach(state => {
        const bounds = state.element.getBoundingClientRect();
        if (bounds.bottom > 0 && bounds.top < window.innerHeight) state.animateBackdrop?.(now);
      });
    }
    backgroundFrame = requestAnimationFrame(animateBackdrops);
  }

  return {
    setVisible(value: boolean) {
      visible = value;
      if (visible) {
        for (const [index, element] of elements.entries()) resizeCard(index, element);
        states.forEach(state => state.engine.start());
        if (!reducedMotion && !backgroundFrame) backgroundFrame = requestAnimationFrame(animateBackdrops);
      } else {
        states.forEach(state => state.engine.stop());
        cancelAnimationFrame(animationFrame);
        cancelAnimationFrame(volumeFrame);
        cancelAnimationFrame(backgroundFrame);
        backgroundFrame = 0;
        if (recordStart) elements[5]?.querySelector<HTMLButtonElement>('.gallery-record')?.click();
      }
    },
  };
}
