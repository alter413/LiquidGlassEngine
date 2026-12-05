import { getPreset, LiquidGlassEngine, type Light, type MaterialInput, type Shape } from '../src/index.js';
import { drawReferenceBackdrop, hasOriginalReference, loadReferenceBackdrop, referenceUrl } from './backdrops.js';
import { icon, type Icon } from './icons.js';

type Sample = {
  x: number;
  y: number;
  w: number;
  h: number;
  shape?: Shape;
  radius?: number;
  rotation?: number;
  frost?: number;
  material?: MaterialInput;
  label?: string;
  mark?: Icon;
};

const bubble: Shape = {
  type: 'svg',
  d: 'M 72 200 Q 72 135 137 135 H 342 Q 410 135 410 200 V 413 Q 410 466 365 476 C 335 484 352 510 373 526 Q 386 544 357 537 C 317 536 303 505 289 489 Q 282 480 262 480 H 136 Q 70 480 70 415 Z',
  viewBox: [70, 135, 340, 405],
};

const capsule: Shape = { type: 'capsule' };
const circle: Shape = { type: 'circle' };

export const references: ReadonlyArray<{
  title: string; width: number; height: number; note: string; samples: readonly Sample[];
}> = [
  {
    title: 'Blue speech bubble', width: 480, height: 640,
    note: 'Inspect the thin illuminated contour, soft blue transmission and the curved tail.',
    samples: [{x: 70, y: 135, w: 340, h: 405, shape: bubble}],
  },
  {
    title: 'Slate controls', width: 408, height: 280,
    note: 'Inspect the clear interiors, cool outer bevels, and small bright reflections at the feet of the capsules.',
    samples: [
      {x: 47, y: 18, w: 118, h: 221, radius: 15},
      {x: 277, y: 23, w: 36, h: 36, shape: circle},
      {x: 262, y: 68, w: 65, h: 37, shape: capsule},
      {x: 252, y: 112, w: 85, h: 36, shape: capsule},
      {x: 237, y: 159, w: 115, h: 36, shape: capsule},
      {x: 215, y: 204, w: 158, h: 36, shape: capsule},
    ],
  },
  {
    title: 'Spectral crystal', width: 240, height: 240,
    note: 'Inspect sharp transmission through the center, dense colored edge splits, and the difference between a flat edge and a curved edge.',
    samples: [
      {x: 35, y: 35, w: 79, h: 169, radius: 19},
      {x: 125, y: 35, w: 80, h: 80, shape: circle},
      {x: 125, y: 126, w: 80, h: 78, radius: 16},
    ],
  },
  {
    title: 'Landscape lenses', width: 547, height: 365,
    note: 'Both lenses sample the same reconstructed scene. Compare clear magnification on the left with scattered transmission on the right.',
    samples: [
      {x: 121, y: 116, w: 132, h: 132, shape: circle, frost: 0, label: 'Home', mark: 'home'},
      {x: 295, y: 116, w: 132, h: 132, shape: circle, frost: .34, material: { brightness: .83, absorption: .16 }, label: 'Home', mark: 'home'},
    ],
  },
  {
    title: 'Blue-gray lineup', width: 491, height: 280,
    note: 'Inspect the same grazing light along a square, a circle, a squircle, and overlapping track and thumb.',
    samples: [
      {x: 46, y: 35, w: 109, h: 112, radius: 13},
      {x: 180, y: 30, w: 121, h: 121, shape: circle},
      {x: 326, y: 33, w: 110, h: 115, shape: {type: 'squircle', exponent: 3.8}},
      {x: 44, y: 183, w: 395, h: 37, shape: capsule},
      {x: 281, y: 183, w: 62, h: 37, shape: capsule},
    ],
  },
  {
    title: 'Macro crystal tray', width: 739, height: 415,
    note: 'Layered silhouettes approximate a thick front wall and reflected controls. The original shows a perspective view of real surfaces.',
    samples: [
      {x: -61, y: 258, w: 739, h: 184, radius: 93, rotation: -.2, material: { internalReflection: .82, highlight: 1.72, fresnel: 1.45 }},
      {x: -63, y: 238, w: 739, h: 184, radius: 93, rotation: -.2},
      {x: 43, y: 216, w: 186, h: 55, shape: capsule, rotation: -.18},
      {x: 221, y: 266, w: 204, h: 98, radius: 32, rotation: -.24, mark: 'focus'},
      {x: 418, y: 213, w: 192, h: 100, radius: 37, rotation: -.24, mark: 'music'},
    ],
  },
  {
    title: 'Saturated timer', width: 516, height: 387,
    note: 'Inspect the narrow cool rim, dark reflections, and saturated highlights over the pebbled background.',
    samples: [{x: 131, y: 89, w: 490, h: 142, shape: capsule, rotation: -.3, label: '00:06', mark: 'mic'}],
  },
];

export function referenceLights(index: number): readonly Light[] {
  if (index === 1 || index === 4) return [
    { type: 'directional', x: .03, y: .85, z: .34, softness: .27, intensity: 1.55 },
    { type: 'directional', x: -.25, y: -.88, z: .58, softness: .2, intensity: .95 },
  ];
  if (index === 2) return [
    { x: .99, y: .06, z: .34, softness: .1, intensity: 1.65 },
    { x: -.15, y: .82, z: .32, softness: .16, intensity: 1.05 },
  ];
  return [
    { x: .08, y: .05, z: .48, softness: .2, intensity: 1.1 },
    { x: .86, y: .78, z: .46, softness: .24, intensity: .65 },
  ];
}

export function mountComparison(dialog: HTMLDialogElement, useMaterial: (id: string) => void) {
  const options = dialog.querySelector<HTMLDivElement>('#compare-options')!;
  const canvas = dialog.querySelector<HTMLCanvasElement>('#comparison-render')!;
  const referenceImage = dialog.querySelector<HTMLImageElement>('#comparison-reference')!;
  const labels = dialog.querySelector<HTMLDivElement>('#comparison-labels')!;
  const note = dialog.querySelector<HTMLParagraphElement>('#comparison-note')!;
  const backdrop = document.createElement('canvas');
  let engine: LiquidGlassEngine | undefined;
  let selected = 0;
  let resizeFrame = 0;

  options.innerHTML = references.map((reference, i) =>
    `<button class="button" type="button" data-reference="${i}" aria-label="Reference ${i + 1}, ${reference.title}" aria-pressed="false">${i + 1} · ${reference.title}</button>`
  ).join('');

  async function render() {
    if (!dialog.open) return;
    const index = selected;
    const plate = await loadReferenceBackdrop(index + 1);
    if (!dialog.open || index !== selected) return;
    const data = references[selected]!;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    try {
      engine ??= new LiquidGlassEngine(canvas, { settings: { quality: 'high', adaptive: false, animation: false } });
      engine.resize(width, height);
      engine.clear();
      drawReferenceBackdrop(backdrop, selected + 1, width, height, plate);
      engine.setBackground({ kind: 'media', element: backdrop, fit: 'stretch' });
      const preset = getPreset(`reference-${selected + 1}`);
      const sx = width / data.width, sy = height / data.height;
      engine.setLights(referenceLights(selected));
      labels.replaceChildren();
      for (const sample of data.samples) {
        const material = { ...preset?.material, ...sample.material,
          ...(sample.frost === undefined ? {} : { frost: sample.frost, blur: sample.frost * 17 }) };
        engine.add({
          x: sample.x * sx, y: sample.y * sy, width: sample.w * sx, height: sample.h * sy,
          shape: sample.shape ?? {type: 'rectangle', radius: (sample.radius ?? 12) * sx},
          ...(sample.rotation === undefined ? {} : { rotation: sample.rotation }),
          material,
        });
        if (sample.label || sample.mark) {
          const label = document.createElement('span');
          const labelVariant = selected === 6 ? ' compare-timer' : selected === 3 ? ' compare-home' : '';
          label.className = 'stage-object-label' + labelVariant;
          label.style.left = `${(sample.x + sample.w * .5) * sx}px`;
          label.style.top = `${(sample.y + sample.h * .5) * sy}px`;
          label.innerHTML = `${sample.mark ? icon(sample.mark) : ''}${sample.label ?? ''}`;
          labels.append(label);
        }
      }
      engine.render();
      canvas.dataset.referenceReady = String(selected);
    } catch (error) {
      note.textContent = error instanceof Error ? error.message : 'WebGL 2 is unavailable.';
    }
  }

  function choose(index: number) {
    selected = index;
    const data = references[selected]!;
    for (const element of options.querySelectorAll<HTMLButtonElement>('[data-reference]')) {
      element.setAttribute('aria-pressed', String(Number(element.dataset.reference) === selected));
    }
    const ratio = data.width / data.height;
    dialog.style.setProperty('--picture-ratio', String(ratio));
    dialog.style.setProperty('--compare-max-width', `${55 * ratio}dvh`);
    referenceImage.src = referenceUrl(selected + 1);
    dialog.querySelector('#comparison-reference-caption')!.textContent =
      hasOriginalReference(selected + 1) ? 'Original reference' : 'Baseline render';
    referenceImage.alt = data.title;
    note.textContent = data.note;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
  }

  options.addEventListener('click', event => {
    const option = (event.target as Element).closest<HTMLElement>('[data-reference]');
    if (option) choose(Number(option.dataset.reference));
  });
  dialog.querySelector('#close-comparison')!.addEventListener('click', () => dialog.close());
  dialog.querySelector('#apply-comparison')!.addEventListener('click', () => {
    useMaterial(`reference-${selected + 1}`);
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    cancelAnimationFrame(resizeFrame);
    engine?.dispose();
    engine = undefined;
  });
  window.addEventListener('resize', () => {
    if (!dialog.open) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
  });

  return {
    open(number = 1) {
      if (!dialog.open) dialog.showModal();
      choose(Math.max(0, Math.min(references.length - 1, number - 1)));
    },
  };
}
