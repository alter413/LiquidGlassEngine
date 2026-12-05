import { fusionParameters, materialParameters, presets, type FusionSettings, type GlassObject, type Light, type Material, type RenderSettings, type Shape } from '../src/index.js';
import { icon } from './icons.js';

export type MaterialKey = keyof Material;
export type InspectorTab = 'material' | 'geometry' | 'lighting';

export function escapeHTML(value: unknown): string {
  return String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]!));
}

export const shapes = [
  ['rectangle', 'Rounded rectangle'], ['circle', 'Circle'], ['ellipse', 'Ellipse'], ['capsule', 'Capsule'],
  ['squircle', 'Squircle'], ['polygon', 'Polygon'], ['bubble', 'Speech bubble'], ['svg', 'SVG path'],
  ['custom', 'Custom contours'], ['union', 'Smooth union'], ['subtract', 'Cutout'], ['morph', 'Morph'],
] as const;

export function shapeLabel(shape: Shape) {
  return shapes.find(([type]) => type === shape.type)?.[1] ?? shape.type;
}

export function shapePreset(type: Shape['type']): Shape {
  switch (type) {
    case 'rectangle': return {type, radius: 34};
    case 'circle': case 'ellipse': case 'capsule': return {type};
    case 'squircle': return {type, exponent: 4};
    case 'polygon': return {type, sides: 6};
    case 'bubble': return {type, radius: 36, tail: 'right'};
    case 'svg': return {type, viewBox: [0, 0, 100, 100], fillRule: 'evenodd', d: 'M 50 0 C 55 27 73 45 100 50 C 73 55 55 73 50 100 C 45 73 27 55 0 50 C 27 45 45 27 50 0 Z'};
    case 'custom': return {type, fillRule: 'evenodd', contours: [
      [[.5,0],[.62,.31],[.97,.23],[.81,.53],[1,.8],[.63,.8],[.5,1],[.37,.8],[0,.8],[.19,.53],[.03,.23],[.38,.31]],
      [[.5,.4],[.65,.53],[.5,.66],[.35,.53]],
    ]};
    case 'union': return {type, smooth: 16, children: [
      {shape: {type: 'ellipse'}, rect: [.02,.12,.64,.76]}, {shape: {type: 'ellipse'}, rect: [.44,0,.56,1]},
    ]};
    case 'subtract': return {type, children: [
      {shape: {type: 'ellipse'}}, {shape: {type: 'ellipse'}, rect: [.27,.26,.46,.48]},
    ]};
    case 'morph': return {type, from: {type: 'ellipse'}, to: {type: 'squircle', exponent: 5}, progress: .5};
  }
}

export function group(title: string, content: string, open = false) {
  return `<details class="inspector-group" data-group="${escapeHTML(title)}"${open ? ' open' : ''}><summary>${escapeHTML(title)}${icon('chevron')}</summary>${content}</details>`;
}

export function ratio(value: number, min: number, max: number) {
  return `${Math.max(0, Math.min(100, (value - min) / (max - min) * 100))}%`;
}

export function formatNumber(value: number, step: number, unit = '') {
  const places = (String(step).split('.')[1] ?? '').length;
  const display = (Number.isFinite(value) ? value : 0).toFixed(places);
  return unit ? `${display} ${unit}` : display;
}

type RangeSpec = { label: string; description?: string; min: number; max: number; step: number; unit?: string };

function range(attrs: string, value: number, spec: RangeSpec) {
  const {label, description, min, max, step, unit} = spec;
  return `<label class="slider-field" title="${escapeHTML(description ?? label)}"><span>${escapeHTML(label)}</span><output aria-hidden="true">${formatNumber(value, step, unit)}</output><input type="range" aria-label="${escapeHTML(label)}" min="${min}" max="${max}" step="${step}" value="${value}" style="--ratio:${ratio(value, min, max)}" data-unit="${escapeHTML(unit ?? '')}" ${attrs}></label>`;
}

export function updateRange(input: HTMLInputElement, value: number) {
  input.value = String(value);
  input.style.setProperty('--ratio', ratio(value, Number(input.min), Number(input.max)));
  const output = input.closest('label')?.querySelector('output');
  if (output) output.value = formatNumber(value, Number(input.step), input.dataset.unit);
}

function color(attrs: string, value: string, label: string, description = label) {
  return `<label class="color-field" title="${escapeHTML(description)}">${escapeHTML(label)}<input type="color" aria-label="${escapeHTML(label)}" value="${escapeHTML(value)}" ${attrs}></label>`;
}

function check(attrs: string, value: boolean, label: string) {
  return `<label class="check-field">${escapeHTML(label)}<input type="checkbox" ${attrs}${value ? ' checked' : ''}></label>`;
}

function options(items: ReadonlyArray<readonly [string, string]>, active: string) {
  return items.map(([value, name]) => `<option value="${escapeHTML(value)}"${value === active ? ' selected' : ''}>${escapeHTML(name)}</option>`).join('');
}

function select(attrs: string, label: string, items: ReadonlyArray<readonly [string, string]>, active: string) {
  return `<label class="long-field">${label}<select ${attrs}>${options(items, active)}</select></label>`;
}

const essentials: MaterialKey[] = ['thickness', 'ior', 'distortion', 'curvature', 'frost', 'blur'];
const keys = Object.keys(materialParameters) as MaterialKey[];
const materialGroups = ['Edge dispersion', 'Transmission', 'Geometry', 'Surface', 'Lighting', 'Motion'] as const;

export function renderMaterial(object: GlassObject, presetId: string): string {
  const control = (key: MaterialKey) => {
    const meta = materialParameters[key];
    if (key === 'dispersionEnabled') return check('data-material="dispersionEnabled"', object.material.dispersionEnabled > 0, meta.label);
    if (meta.kind === 'color') return color(`data-material="${key}"`, object.material.tint, meta.label, meta.description);
    return range(`data-material="${key}"`, Number(object.material[key]), meta);
  };
  const selectedPreset = presets.find(preset => preset.id === presetId);
  return `
    <label class="preset-select">Material preset<select id="preset-select" aria-label="Material preset" title="${escapeHTML(selectedPreset?.description ?? 'Current custom material')}" data-preset>
      ${options([
        ['custom', 'Custom material'], ...presets.filter(item => !item.reference).map(item => [item.id, item.name] as const),
      ], presetId)}
      <optgroup label="Reference materials">${options(presets.filter(item => item.reference).map(item => [item.id, item.name] as const), presetId)}</optgroup>
    </select></label>
    ${group('Optical profile', essentials.map(control).join(''), true)}
    ${materialGroups.map(name => group(name, keys.filter(key => !essentials.includes(key) && materialParameters[key].group === name).map(control).join(''))).join('')}
  `;
}

export function renderFusion(selected: GlassObject | undefined, fusion: Readonly<FusionSettings>, links: ReadonlyArray<readonly [GlassObject, GlassObject]>, objects: readonly GlassObject[], names: (object: GlassObject) => string) {
  const mode = select('id="fusion-mode" data-fusion-mode', 'Fusion mode',
    [['disabled', 'Disabled'], ['proximity', 'Proximity'], ['manual', 'Manual']], fusion.mode);
  const member = selected
    ? `<label class="long-field">Fusion group<input data-fusion-group maxlength="64" value="${escapeHTML(selected.fusionGroup)}" placeholder="Ungrouped"></label>`
    : '';
  const peers = fusion.mode === 'manual' && selected?.fusionGroup
    ? objects.filter(peer => peer !== selected && peer.fusionGroup === selected.fusionGroup)
    : [];
  const manual = peers.map(peer => check(`data-fusion-peer="${peer.id}"`,
    links.some(link => link.includes(selected!) && link.includes(peer)), `Link to ${escapeHTML(names(peer))}`)).join('');
  const parameters = Object.entries(fusionParameters).map(([key, spec]) =>
    range(`data-fusion-value="${key}"`, fusion[key as keyof typeof fusionParameters], spec)).join('');
  return group('Liquid Fusion', mode + member + manual + parameters, fusion.mode !== 'disabled');
}

function numeric(attrs: string, label: string, value: number, min: number, max: number, step = 1) {
  const places = (String(step).split('.')[1] ?? '').length;
  return `<label>${label}<input type="number" ${attrs} value="${Number(value.toFixed(places))}" min="${min}" max="${max}" step="${step}"></label>`;
}

export function renderGeometry(object: GlassObject, canMerge: boolean): string {
  const shape = object.shape;
  let shapeControls = '';
  if (shape.type === 'rectangle') {
    const radius = typeof shape.radius === 'number' || typeof shape.radius === 'undefined'
      ? Array(4).fill(shape.radius ?? 0) as number[] : shape.radius;
    shapeControls = `<div class="segmented-fields">${['Top left', 'Top right', 'Bottom right', 'Bottom left'].map((side, i) =>
      numeric(`data-radius="${i}"`, `${side} radius`, radius[i] ?? 0, 0, 1024)).join('')}</div>`;
  } else if (shape.type === 'squircle') {
    shapeControls = range('data-shape-value="exponent"', shape.exponent ?? 4, {label: 'Corner exponent', min: 2, max: 12, step: .1});
  } else if (shape.type === 'polygon' && 'sides' in shape) {
    shapeControls = range('data-shape-value="sides"', shape.sides, {label: 'Sides', min: 3, max: 16, step: 1});
  } else if (shape.type === 'bubble') {
    shapeControls = select('data-shape-value="tail"', 'Tail side', [['right','Right'],['left','Left']], shape.tail ?? 'right');
  } else if (shape.type === 'union' || shape.type === 'subtract') {
    shapeControls = range('data-shape-value="smooth"', shape.smooth ?? 0, {label: 'Blend radius', min: 0, max: 100, step: 1, unit: 'px'});
  } else if (shape.type === 'morph') {
    shapeControls = range('data-shape-value="progress"', shape.progress, {label: 'Morph progress', min: 0, max: 1, step: .01});
  }
  const coordinates = `<div class="segmented-fields">
    ${numeric('data-transform="x"', 'X (px)', object.x, -4096, 4096)}
    ${numeric('data-transform="y"', 'Y (px)', object.y, -4096, 4096)}
    ${numeric('data-transform="width"', 'Width (px)', object.width, 8, 4096)}
    ${numeric('data-transform="height"', 'Height (px)', object.height, 8, 4096)}
  </div>${range('data-transform="rotation"', object.rotation * 180 / Math.PI, {label: 'Rotation', min: -180, max: 180, step: 1, unit: '°'})}
  ${check('data-transform="visible"', object.visible, 'Visible')}`;
  return `
    <div class="preset-select">
      ${select('id="shape-select" data-shape', 'Shape', shapes, shape.type)}
      ${shapeControls}
    </div>
    ${group('Transform', coordinates, true)}
    ${group('Object actions', `<div class="inline-actions"><button type="button" class="button" data-action="front">Bring to front</button><button type="button" class="button" data-action="morph">Animate morph</button><button type="button" class="button" data-action="merge"${canMerge ? '' : ' disabled'}>Merge with neighbor</button></div>`)}
    ${group('Custom shape', `<label class="long-field">Shape JSON<textarea class="shape-data" id="shape-json" rows="5" spellcheck="false">${escapeHTML(JSON.stringify(shape, null, 2))}</textarea></label><div class="inline-actions"><button type="button" class="button" data-action="apply-shape">Apply shape</button></div>`)}
  `;
}

type LightSettings = Array<{ key: keyof Light; min: number; max: number; step: number; label: string; fallback: number }>;
const lightFields: LightSettings = [
  {key: 'x', min: -.75, max: 1.75, step: .01, label: 'Horizontal position', fallback: .2},
  {key: 'y', min: -.75, max: 1.75, step: .01, label: 'Vertical position', fallback: .25},
  {key: 'z', min: .05, max: 2, step: .01, label: 'Light depth', fallback: .55},
  {key: 'intensity', min: 0, max: 3, step: .01, label: 'Intensity', fallback: 1},
  {key: 'softness', min: 0, max: 1, step: .01, label: 'Softness', fallback: .3},
];

export function renderLighting(lights: Light[], settings: RenderSettings) {
  const lightRows = lights.map((light, index) => `<div class="light-record">
    <div class="light-record-header"><strong>Light ${index + 1}</strong><button class="icon-button ghost" type="button" data-remove-light="${index}" aria-label="Remove light ${index + 1}" title="Remove light ${index + 1}">${icon('trash')}</button></div>
    ${select(`id="light-type-${index}" data-light-type="${index}"`, 'Light type', [['point','Point light'],['directional','Directional light']], light.type ?? 'point')}
    ${lightFields.map(item => range(`data-light="${index}" data-light-key="${item.key}"`, Number(light[item.key] ?? item.fallback), {
      ...item, label: light.type === 'directional' && (item.key === 'x' || item.key === 'y') ? `${item.key.toUpperCase()} direction` : item.label,
    })).join('')}
    ${color(`data-light="${index}" data-light-key="color"`, light.color ?? '#ffffff', 'Light color')}
  </div>`).join('');
  const render = `
    ${select('data-settings="quality"', 'Renderer quality', [['low','Low'],['medium','Medium'],['high','High'],['ultra','Ultra']], settings.quality)}
    ${range('data-settings="resolutionScale"', settings.resolutionScale, {label: 'Render resolution scale', min: .35, max: 1.5, step: .05, description: 'Multiplier for the visible canvas drawing buffer.'})}
    ${range('data-settings="textureScale"', settings.textureScale, {label: 'Texture resolution scale', min: .25, max: 2, step: .05, description: 'Multiplier for complex contour texture resolution.'})}
    ${range('data-settings="maxFPS"', settings.maxFPS, {label: 'Maximum frame rate', min: 12, max: 120, step: 1, unit: 'fps'})}
    ${check('data-settings="adaptive"', settings.adaptive, 'Adaptive resolution')}
    ${check('data-settings="animation"', settings.animation, 'Enable animation')}
  `;
  return `
    <div class="preset-select"><button type="button" class="button" data-action="light"${lights.length < 4 ? '' : ' disabled'}>${icon('plus')} Add light</button></div>
    ${group('Scene lights', lightRows || '<p class="field-hint">Add a light to restore directed edge highlights.</p>', true)}
    ${group('Render settings', render)}
  `;
}
