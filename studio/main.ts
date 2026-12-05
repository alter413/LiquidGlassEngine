import {
  animateGlass, assertShape, fusionDefaults, getPreset, LiquidGlassEngine, parseConfig, presets, serializeConfig, settingsDefaults,
  type GlassAnimation, type GlassObject, type GlassObjectInput, type Light, type MaterialInput,
  type FusionMode, type RenderSettings, type SceneConfig, type Shape,
} from '../src/index.js';
import { backdrops, drawBackdrop, landscapeUrl, type BackdropId } from './backdrops.js';
import { mountComparison } from './comparison.js';
import { mountGallery } from './gallery.js';
import { icon, type Icon } from './icons.js';
import { escapeHTML, renderFusion, renderGeometry, renderLighting, renderMaterial, shapeLabel, shapePreset, updateRange, type InspectorTab, type MaterialKey } from './inspector.js';
import { appMarkup } from './markup.js';
import { demoScene } from './demos.js';
import './styles.css';

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = appMarkup();
const by = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => by<HTMLButtonElement>(id);
const canvas = by<HTMLCanvasElement>('scene-canvas');
const stage = by('stage');
const landscape = new Image();
landscape.src = landscapeUrl;
const backgroundCanvas = document.createElement('canvas');
const gallery = mountGallery(by('gallery-grid'), landscape);
const comparison = mountComparison(by<HTMLDialogElement>('compare-dialog'), id => {
  if (!selected) addGlass();
  applyPreset(id);
});
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const settings: RenderSettings = {...settingsDefaults, adaptive: false, animation: !reducedMotion.matches};
const defaultLights: Light[] = [
  {x: .22, y: .04, z: .53, intensity: 1.15, softness: .27, color: '#ffe9d7'},
  {x: .83, y: .91, z: .44, intensity: .69, softness: .3, color: '#c4d5ff'},
];
let lights = defaultLights.map(light => ({...light}));

type SceneLabel = { text: string; mark: Icon; className?: string };
type ObjectInfo = { name: string; preset: string; label?: SceneLabel };
const objects = new Map<number, ObjectInfo>();
let nextObject = 1;
let engine: LiquidGlassEngine | undefined;
let selected: GlassObject | undefined;
let currentTab: InspectorTab = 'material';
let backdrop: BackdropId = 'alpine';
let customMedia: HTMLImageElement | HTMLVideoElement | undefined;
let customUrl: string | undefined;
let backdropRequest = 0;
let grid = false;
let testText = false;
let editSelection = false;
let galleryVisible = false;
let stageWidth = 0;
let stageHeight = 0;
let toastTimer = 0;
let timeLastPainted = 0;
let backgroundAnimating = 0;
let activeAnimation: GlassAnimation | undefined;
let pendingAnimation: GlassObject | undefined;
let selectionFrame = 0;
let lastFrameCount = -1;
type Demo = NonNullable<SceneConfig['scene']>;
let demo: Demo = 'studio';
const demoDrafts = new Map<Demo, { config: SceneConfig; info: (ObjectInfo | undefined)[]; flags: [boolean, boolean] }>();

function toast(message: string) {
  const element = by('toast');
  element.textContent = message;
  element.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { element.hidden = true; }, 3500);
}

function storageGet(key: string) {
  try { return window.localStorage.getItem(key); }
  catch { return null; }
}

function storageSet(key: string, value: string) {
  try { window.localStorage.setItem(key, value); return true; }
  catch { return false; }
}

function redrawBackdrop(time = 0) {
  if (!stageWidth || !stageHeight) return;
  drawBackdrop(backgroundCanvas, backdrop, {
    width: stageWidth, height: stageHeight, time, media: backdrop === 'custom' ? customMedia : landscape,
    text: testText, grid,
  });
}

function setBackdropSource() {
  if (!engine) return;
  const video = backdrop === 'custom' && customMedia instanceof HTMLVideoElement ? customMedia : undefined;
  if (video) {
    if (settings.animation && !galleryVisible) void video.play().catch(() => undefined);
    else video.pause();
  }
  const dynamic = settings.animation && (backdrop === 'flow' || Boolean(video));
  redrawBackdrop(timeLastPainted);
  engine.setBackground({kind: 'media', element: backgroundCanvas, fit: 'stretch', dynamic});
  if (dynamic && !backgroundAnimating && !galleryVisible) backgroundAnimating = requestAnimationFrame(animateBackdrop);
  if (!dynamic || galleryVisible) {
    cancelAnimationFrame(backgroundAnimating);
    backgroundAnimating = 0;
  }
}

function animateBackdrop(time: number) {
  backgroundAnimating = 0;
  if (galleryVisible || !settings.animation || (backdrop !== 'flow' && !(backdrop === 'custom' && customMedia instanceof HTMLVideoElement))) return;
  if (time - timeLastPainted >= 1000 / Math.min(settings.maxFPS, 30) - 1) {
    redrawBackdrop(time);
    timeLastPainted = time;
  }
  backgroundAnimating = requestAnimationFrame(animateBackdrop);
}

function chooseBackdrop(choice: BackdropId) {
  backdrop = choice;
  if (choice !== 'custom' && customMedia instanceof HTMLVideoElement) customMedia.pause();
  for (const element of app.querySelectorAll<HTMLButtonElement>('[data-background]')) {
    element.setAttribute('aria-pressed', String(element.dataset.background === choice));
  }
  button('upload-background').setAttribute('aria-pressed', String(choice === 'custom'));
  setBackdropSource();
}

function createObject(input: GlassObjectInput, name?: string, preset = 'custom', label?: SceneLabel) {
  const object = engine?.add(input);
  if (!object) return;
  objects.set(object.id, {name: name ?? `Glass ${nextObject++}`, preset, ...(label ? {label} : {})});
  return object;
}

function currentObjects() { return engine?.objects ?? []; }

function snapshotObject(object: GlassObject): GlassObjectInput {
  return {
    x: object.x, y: object.y, width: object.width, height: object.height, rotation: object.rotation,
    visible: object.visible, shape: object.shape, material: {...object.material}, fusionGroup: object.fusionGroup,
  };
}

function syncObjectPicker() {
  const select = by<HTMLSelectElement>('object-select');
  const list = currentObjects();
  select.innerHTML = list.length
    ? list.map(object => `<option value="${object.id}" title="${shapeLabel(object.shape)}"${object === selected ? ' selected' : ''}>${escapeHTML(objects.get(object.id)?.name ?? 'Glass')}</option>`).join('')
    : '<option value="">No glass objects</option>';
  select.value = String(selected?.id ?? '');
  if (list.length && !selected) {
    select.insertAdjacentHTML('afterbegin', '<option value="">Select glass</option>');
    select.value = '';
  }
  select.disabled = list.length === 0;
  by('objects-count').textContent = `${list.length} ${list.length === 1 ? 'object' : 'objects'}`;
  button('duplicate-object').disabled = !selected;
  button('remove-object').disabled = !selected;
  button('add-object').disabled = !engine;
}

function syncVisuals() {
  const decoration = by('scene-labels');
  decoration.innerHTML = testText ? '' : currentObjects().map(object => {
    const label = objects.get(object.id)?.label;
    if (!object.visible || !label) return '';
    return `<span class="stage-object-label ${label.className ?? ''}" style="left:${object.x + object.width * .5}px;top:${object.y + object.height * .5}px">${icon(label.mark)}${label.text}</span>`;
  }).join('');
  const selection = by('scene-selection');
  const object = selected;
  selection.hidden = !(object?.visible && editSelection);
  if (object && !selection.hidden) {
    selection.style.left = `${object.x}px`;
    selection.style.top = `${object.y}px`;
    selection.style.width = `${object.width}px`;
    selection.style.height = `${object.height}px`;
    selection.style.transform = `rotate(${object.rotation}rad)`;
  }
}

function syncTransforms() {
  if (!selected) return;
  for (const input of app.querySelectorAll<HTMLInputElement>('[data-transform]')) {
    if (document.activeElement === input) continue;
    const key = input.dataset.transform as 'x' | 'y' | 'width' | 'height' | 'rotation' | 'visible';
    const value = selected[key];
    if (typeof value === 'boolean') input.checked = value;
    else if (key === 'rotation') updateRange(input, Math.round(value * 180 / Math.PI));
    else input.value = String(Math.round(value));
  }
}

function renderInspector(preserveGroups = true) {
  const material = by('inspector-material'), geometry = by('inspector-geometry'), lighting = by('inspector-lighting');
  const open = new Map<string, boolean>();
  const active = document.activeElement;
  const restoreFocus = active instanceof HTMLElement && by('inspector-body').contains(active) ? active.id : '';
  if (preserveGroups) {
    for (const detail of app.querySelectorAll<HTMLDetailsElement>('[data-group]')) open.set(detail.dataset.group!, detail.open);
  }
  const empty = '<p class="inspector-empty">Select glass on the scene or add a new object.</p>';
  material.innerHTML = selected ? renderMaterial(selected, objects.get(selected.id)?.preset ?? 'custom') : empty;
  const fusion = renderFusion(selected, engine?.fusion ?? fusionDefaults, engine?.fusionLinks ?? [], currentObjects(),
    object => objects.get(object.id)?.name ?? 'glass');
  const shape = selected ? renderGeometry(selected, currentObjects().length > 1) : empty;
  geometry.innerHTML = demo === 'fusion' ? fusion + shape : shape + fusion;
  lighting.innerHTML = renderLighting(lights, settings);
  for (const detail of app.querySelectorAll<HTMLDetailsElement>('[data-group]')) {
    if (open.has(detail.dataset.group!)) detail.open = open.get(detail.dataset.group!)!;
  }
  syncObjectPicker();
  syncVisuals();
  if (restoreFocus) document.getElementById(restoreFocus)?.focus({preventScroll: true});
}

function selectObject(object: GlassObject | undefined, edit = true) {
  const unchanged = object === selected;
  selected = object;
  editSelection = edit;
  if (unchanged) syncVisuals();
  else renderInspector();
}

function activateTab(tab: InspectorTab, focus = false) {
  currentTab = tab;
  for (const element of app.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
    const active = element.dataset.tab === tab;
    element.setAttribute('aria-selected', String(active));
    element.tabIndex = active ? 0 : -1;
    by(`inspector-${element.dataset.tab}`).hidden = !active;
    if (active && focus) element.focus();
  }
  editSelection = tab === 'geometry' && Boolean(selected);
  syncVisuals();
}

function addGlass() {
  if (!stageWidth || !stageHeight) return;
  const inset = Math.min(115, currentObjects().length * 15);
  const width = Math.min(175, stageWidth * .38);
  const height = Math.min(132, stageHeight * .33);
  const shape: Shape = {type: 'rectangle', radius: 25};
  const preset = demo === 'fusion' ? 'water-droplets' : demo === 'chromatic' ? 'crystal-dispersion' : 'classic';
  const object = createObject({
    x: Math.min(stageWidth - width, stageWidth * .28 + inset), y: Math.min(stageHeight - height, stageHeight * .25 + inset),
    width, height, shape: demo === 'fusion' ? {type:'ellipse'} : shape, material: getPreset(preset)!.material,
    fusionGroup: demo === 'fusion' ? selected?.fusionGroup || 'droplets' : '',
  }, undefined, preset);
  selectObject(object);
}

function initializeScene() {
  if (!engine || !stageWidth || !stageHeight) return;
  activeAnimation?.cancel();
  engine.clear();
  objects.clear();
  nextObject = 1;
  const compact = stageWidth < 530;
  const w = stageWidth, h = stageHeight;
  const hero = createObject({
    x: w * (compact ? .11 : .223), y: h * .264, width: w * (compact ? .52 : .379), height: h * .404,
    shape: {type: 'rectangle', radius: Math.min(h * .085, compact ? 37 : 68)},
    material: getPreset('classic')!.material,
  }, 'Glass panel', 'classic', {text: 'Optical sample', mark: 'prism', className: 'hero-label'});
  const diameter = Math.min(w * (compact ? .22 : .154), h * .235);
  createObject({
    x: w * .656, y: h * .313, width: diameter, height: diameter, shape: {type: 'circle'}, material: getPreset('convex')!.material,
  }, 'Convex lens', 'convex', {text: 'Lens', mark: 'focus'});
  createObject({
    x: w * .647, y: h * .576, width: w * (compact ? .27 : .182), height: h * .098,
    shape: {type: 'capsule'}, material: getPreset('thin')!.material,
  }, 'Thin capsule', 'thin', {text: 'Transmission', mark: 'activity', className: 'pill-label'});
  selected = hero;
  editSelection = false;
}

function measureStage() {
  if (galleryVisible) return;
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height || (width === stageWidth && height === stageHeight && engine?.canvas.width)) return;
  const previousWidth = stageWidth, previousHeight = stageHeight;
  stageWidth = width;
  stageHeight = height;
  engine?.resize(width, height);
  if (!previousWidth || !previousHeight) {
    initializeScene();
    renderInspector();
  } else {
    const sx = width / previousWidth, sy = height / previousHeight;
    currentObjects().forEach(object => object.update({x: object.x * sx, y: object.y * sy, width: object.width * sx, height: object.height * sy}));
    syncTransforms();
    syncVisuals();
  }
  by('stage-resolution').textContent = `${width} × ${height} CSS px`;
  setBackdropSource();
}

function setAnimation(state: boolean) {
  settings.animation = state;
  if (!state) activeAnimation?.finish();
  engine?.setSettings({animation: state});
  const control = button('toggle-animation');
  const label = state ? 'Pause animation' : 'Resume animation';
  control.innerHTML = icon(state ? 'pause' : 'play');
  control.setAttribute('aria-label', label);
  control.title = label;
  control.setAttribute('aria-pressed', String(!state));
  const toggle = by('inspector-lighting').querySelector<HTMLInputElement>('[data-settings="animation"]');
  if (toggle) toggle.checked = state;
  setBackdropSource();
}

function applyPreset(id: string) {
  if (!selected) return;
  const chosen = getPreset(id);
  if (!chosen) return;
  const info = objects.get(selected.id);
  if (info) info.preset = chosen.id;
  activeAnimation?.cancel();
  selected.update({material: chosen.material});
  if (chosen.fusion) {
    engine?.setFusion({...fusionDefaults, ...chosen.fusion});
    if (!selected.fusionGroup) selected.update({fusionGroup: 'droplets'});
  }
  renderInspector();
}

function replaceShape(shape: Shape) {
  activeAnimation?.cancel();
  selected?.update({shape});
  editSelection = Boolean(selected);
  renderInspector();
}

function snapshotScene(): SceneConfig {
  const ordered = currentObjects();
  return {
    version: 1, scene: demo, objects: ordered.map(snapshotObject), lights: lights.map(light => ({...light})),
    settings: {...settings}, background: backdrop, stage: {width: Math.max(1, stageWidth), height: Math.max(1, stageHeight)},
    fusion: engine?.fusion, fusionLinks: engine?.fusionLinks.map(([a, b]) => [ordered.indexOf(a), ordered.indexOf(b)]),
  };
}
function serializeScene() { return serializeConfig(snapshotScene()); }

function identifyPreset(material: MaterialInput) {
  const entries = Object.entries(material);
  return presets.find(preset => entries.every(([key, value]) => preset.material[key as MaterialKey] === value))?.id ?? 'custom';
}

function loadScene(config: SceneConfig, announce = true) {
  if (!engine) return;
  activeAnimation?.cancel();
  const sx = config.stage?.width ? stageWidth / config.stage.width : 1;
  const sy = config.stage?.height ? stageHeight / config.stage.height : 1;
  engine.clear();
  objects.clear();
  nextObject = 1;
  for (const object of config.objects) {
    const material = object.material;
    const preset = material ? identifyPreset(material) : 'classic';
    createObject({...object, x: object.x * sx, y: object.y * sy, width: object.width * sx, height: object.height * sy}, undefined, preset);
  }
  selected = currentObjects()[0];
  engine.setFusion({...fusionDefaults, ...config.fusion});
  const loaded = currentObjects();
  for (const [a, b] of config.fusionLinks ?? []) engine.setFusionLink(loaded[a], loaded[b]);
  setDemo(config.scene ?? 'studio');
  if (config.settings) {
    Object.assign(settings, config.settings);
    engine.setSettings(config.settings);
  }
  if (config.lights) {
    lights = config.lights;
    engine.setLights(lights);
  }
  const choice = config.background;
  if (backdrops.some(item => item.id === choice) || (choice === 'custom' && customMedia)) chooseBackdrop(choice as BackdropId);
  else chooseBackdrop('alpine');
  setAnimation(settings.animation);
  renderInspector();
  if (announce) toast(choice === 'custom' && !customMedia ? 'Scene imported. Upload its custom backdrop to restore it.' : 'Scene imported.');
}

function setDemo(kind: Demo) {
  demo = kind;
  by<HTMLSelectElement>('demo-scene').value = kind;
  by('scene-tip').textContent = kind === 'fusion' ? 'Drag the shapes together, then pull them apart'
    : kind === 'chromatic' ? 'Drag the glass edge across the symbols'
    : 'Drag to move · Shift + arrows to nudge faster';
}

function prepareDemo(kind: Demo) {
  grid = false; testText = false;
  button('toggle-grid').setAttribute('aria-pressed', 'false');
  button('toggle-text').setAttribute('aria-pressed', 'false');
  if (kind === 'studio') {
    engine?.setFusion(fusionDefaults);
    initializeScene();
    chooseBackdrop('alpine');
  } else loadScene(demoScene(kind, stageWidth, stageHeight), false);
  setDemo(kind);
  if (kind === 'fusion') activateTab('geometry');
  else activateTab('material');
  editSelection = false;
  renderInspector(false);
  if (kind === 'chromatic') by('inspector-material').querySelector<HTMLDetailsElement>('[data-group="Edge dispersion"]')!.open = true;
}

by<HTMLSelectElement>('demo-scene').addEventListener('change', event => {
  const kind = (event.target as HTMLSelectElement).value as Demo;
  if (kind === demo) return;
  demoDrafts.set(demo, { config: snapshotScene(), info: currentObjects().map(object => objects.get(object.id)), flags: [grid, testText] });
  const draft = demoDrafts.get(kind);
  prepareDemo(kind);
  if (!draft) return;
  [grid, testText] = draft.flags;
  button('toggle-grid').setAttribute('aria-pressed', String(grid));
  button('toggle-text').setAttribute('aria-pressed', String(testText));
  loadScene(draft.config, false);
  currentObjects().forEach((object, index) => {
    const info = draft.info[index];
    if (info) objects.set(object.id, info);
  });
  renderInspector();
});

function resetStudio() {
  Object.assign(settings, settingsDefaults, {animation: !reducedMotion.matches});
  engine?.setSettings(settings);
  lights = defaultLights.map(light => ({...light}));
  engine?.setLights(lights);
  prepareDemo(demo);
  setAnimation(settings.animation);
  toast('Studio reset.');
}

try {
  engine = new LiquidGlassEngine(canvas, {settings, lights, observe: false});
} catch (error) {
  by('renderer-name').textContent = 'Unavailable';
  const notice = by('stage-notice');
  notice.textContent = error instanceof Error ? error.message : 'WebGL 2 is unavailable.';
  notice.hidden = false;
}

new ResizeObserver(measureStage).observe(stage);
landscape.addEventListener('load', setBackdropSource);
canvas.addEventListener('webglcontextlost', () => {
  by('stage-notice').textContent = 'Graphics context lost. Waiting for recovery.';
  by('stage-notice').hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => {
  by('stage-notice').hidden = true;
  setBackdropSource();
});
measureStage();
setAnimation(settings.animation);

function setTheme(theme: string) {
  const light = theme === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const control = button('theme-toggle');
  const label = light ? 'Switch to dark theme' : 'Switch to light theme';
  control.innerHTML = icon(light ? 'moon' : 'sun');
  control.setAttribute('aria-label', label);
  control.title = label;
  storageSet('liquid-glass-theme', light ? 'light' : 'dark');
}
setTheme(storageGet('liquid-glass-theme') ?? 'dark');

function applyRoute() {
  galleryVisible = location.hash === '#gallery';
  by('studio-view').hidden = galleryVisible;
  by('gallery-view').hidden = !galleryVisible;
  by(galleryVisible ? 'gallery-link' : 'studio-link').setAttribute('aria-current', 'page');
  by(galleryVisible ? 'studio-link' : 'gallery-link').removeAttribute('aria-current');
  gallery.setVisible(galleryVisible);
  if (galleryVisible) {
    engine?.stop();
    if (customMedia instanceof HTMLVideoElement) customMedia.pause();
  } else {
    measureStage();
    engine?.start();
  }
  setBackdropSource();
}
window.addEventListener('hashchange', applyRoute);
applyRoute();

function position(event: PointerEvent): [number, number] {
  const rect = canvas.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
}

type DragState = {
  object: GlassObject; pointer: number; x: number; y: number; startX: number;
  startY: number; width: number; height: number; corner?: [number, number];
};
let drag: DragState | undefined;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, value));

function atCorner(object: GlassObject, x: number, y: number): [number, number] | undefined {
  if (!editSelection || !object.visible || Math.abs(object.rotation) > .005) return;
  const near = (a: number, b: number) => Math.abs(a - b) <= 10;
  const horizontal = near(x, object.x) ? -1 : near(x, object.x + object.width) ? 1 : 0;
  const vertical = near(y, object.y) ? -1 : near(y, object.y + object.height) ? 1 : 0;
  if (horizontal && vertical) return [horizontal, vertical];
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !engine) return;
  const [x, y] = position(event);
  const corner = selected ? atCorner(selected, x, y) : undefined;
  const object = (corner ? selected : engine.hitTest(x, y));
  selectObject(object);
  if (!object) return;
  activeAnimation?.cancel();
  canvas.focus({preventScroll: true});
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('is-dragging');
  drag = {object, pointer: event.pointerId, x, y, startX: object.x, startY: object.y, width: object.width, height: object.height, ...(corner ? {corner} : {})};
  engine.setPointer(x, y);
});
canvas.addEventListener('pointermove', event => {
  const [x, y] = position(event);
  engine?.setPointer(x, y);
  if (!drag || drag.pointer !== event.pointerId) return;
  const differenceX = x - drag.x, differenceY = y - drag.y;
  if (drag.corner) {
    const [horizontal, vertical] = drag.corner;
    const width = clamp(drag.width + differenceX * horizontal, 18, stageWidth * 1.5);
    const height = clamp(drag.height + differenceY * vertical, 18, stageHeight * 1.5);
    drag.object.update({
      width, height, x: horizontal < 0 ? drag.startX + drag.width - width : drag.startX,
      y: vertical < 0 ? drag.startY + drag.height - height : drag.startY,
    });
  } else {
    drag.object.update({
      x: clamp(drag.startX + differenceX, -drag.width * .8, stageWidth - drag.width * .2),
      y: clamp(drag.startY + differenceY, -drag.height * .8, stageHeight - drag.height * .2),
    });
  }
  syncVisuals();
  syncTransforms();
});
function stopDrag(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return;
  const rect = canvas.getBoundingClientRect();
  drag = undefined;
  canvas.classList.remove('is-dragging');
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) engine?.setPointer(0, 0, false);
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(event, stopDrag);
canvas.addEventListener('pointerleave', () => { if (!drag) engine?.setPointer(0, 0, false); });
canvas.addEventListener('keydown', event => {
  if (!selected) return;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    removeSelected();
    return;
  }
  const step = event.shiftKey ? 10 : 1;
  const key = event.key;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return;
  event.preventDefault();
  const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
  const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
  selected.update({x: selected.x + dx, y: selected.y + dy});
  editSelection = true;
  syncVisuals();
  syncTransforms();
});

function removeSelected() {
  if (!selected) return;
  if (pendingAnimation === selected) activeAnimation?.cancel();
  objects.delete(selected.id);
  selected.remove();
  selectObject(currentObjects().at(-1));
}

function animateMorph() {
  if (!selected) return;
  const object = selected;
  const next = object.shape.type === 'ellipse' ? shapePreset('squircle') : shapePreset('ellipse');
  activeAnimation?.finish();
  activeAnimation = animateGlass(object, {shape: next}, {duration: settings.animation ? 560 : 0});
  pendingAnimation = object;
  activeAnimation.finished.then(result => {
    if (pendingAnimation === object) pendingAnimation = undefined;
    if (selected === object && result === 'finished') renderInspector();
  }).catch(() => undefined);
}

function mergeNeighbor() {
  if (!selected) return;
  const object = selected;
  const distance = (other: GlassObject) => Math.hypot(
    (other.x + other.width / 2) - (object.x + object.width / 2),
    (other.y + other.height / 2) - (object.y + object.height / 2),
  );
  const other = currentObjects().filter(item => item !== object && item.visible).sort((a, b) => distance(a) - distance(b))[0];
  if (!other) return;
  if (Math.abs(object.rotation) > .001 || Math.abs(other.rotation) > .001) {
    toast('Set both rotations to 0° before merging.');
    return;
  }
  const x = Math.min(object.x, other.x), y = Math.min(object.y, other.y);
  const width = Math.max(object.x + object.width, other.x + other.width) - x;
  const height = Math.max(object.y + object.height, other.y + other.height) - y;
  const shape: Shape = {
    type: 'union', smooth: Math.min(36, Math.min(width, height) * .17),
    children: [object, other].map(item => ({shape: item.shape, rect: [(item.x - x) / width, (item.y - y) / height, item.width / width, item.height / height]})),
  };
  objects.delete(other.id);
  other.remove();
  object.update({x, y, width, height, shape});
  renderInspector();
}

by('inspector-body').addEventListener('input', event => {
  const target = event.target as HTMLInputElement;
  const key = target.dataset.material as MaterialKey | undefined;
  if (key && selected) {
    activeAnimation?.cancel();
    const value = key === 'tint' ? target.value : key === 'dispersionEnabled' ? Number(target.checked) : Number(target.value);
    const patch = {[key]: value} as MaterialInput;
    selected.update({material: patch});
    const info = objects.get(selected.id);
    if (info) info.preset = 'custom';
    by<HTMLSelectElement>('preset-select').value = 'custom';
  }
  const lightIndex = target.dataset.light;
  if (lightIndex !== undefined) {
    const light = lights[Number(lightIndex)];
    const field = target.dataset.lightKey;
    if (light && field) {
      Object.assign(light, {[field]: field === 'color' ? target.value : Number(target.value)});
      engine?.setLights(lights);
    }
  }
  const transform = target.dataset.transform;
  if (transform && selected && target.type === 'range') {
    selected.update({rotation: Number(target.value) * Math.PI / 180});
    syncVisuals();
  }
  const shapeValue = target.dataset.shapeValue;
  if (shapeValue && selected && target.type === 'range') selected.update({shape: {...selected.shape, [shapeValue]: Number(target.value)}});
  const setting = target.dataset.settings;
  const fusion = target.dataset.fusionValue;
  if (fusion && target.type === 'range') {
    engine?.setFusion({[fusion]: Number(target.value)});
    updateRange(target, Number(target.value));
  }
  if (setting && target.type === 'range') {
    Object.assign(settings, {[setting]: Number(target.value)});
    engine?.setSettings(settings);
  }
  if (target.type === 'range' && (key || lightIndex !== undefined || transform || shapeValue || setting)) updateRange(target, Number(target.value));
});

by('inspector-body').addEventListener('change', event => {
  const target = event.target as HTMLInputElement;
  if (target.dataset.fusionMode !== undefined) {
    engine?.setFusion({mode: target.value as FusionMode});
    renderInspector();
  }
  if (target.dataset.fusionGroup !== undefined && selected) {
    selected.update({fusionGroup: target.value});
    renderInspector();
  }
  if (target.dataset.fusionPeer !== undefined && selected) {
    const peer = currentObjects().find(object => object.id === Number(target.dataset.fusionPeer));
    if (peer) engine?.setFusionLink(selected, peer, target.checked);
  }
  if (target.dataset.preset !== undefined) applyPreset(target.value);
  if (target.dataset.shape !== undefined) replaceShape(shapePreset(target.value as Shape['type']));
  const setting = target.dataset.settings;
  if (setting === 'animation') setAnimation(target.checked);
  if (setting === 'adaptive' || setting === 'quality') {
    Object.assign(settings, {[setting]: setting === 'adaptive' ? target.checked : target.value});
    engine?.setSettings(settings);
  }
  const direction = target.dataset.lightType;
  if (direction !== undefined) {
    const light = lights[Number(direction)];
    if (light) {
      light.type = target.value === 'directional' ? 'directional' : 'point';
      engine?.setLights(lights);
      renderInspector();
    }
  }
  const transform = target.dataset.transform;
  if (transform && selected && target.type !== 'range') {
    if (transform === 'visible') selected.update({visible: target.checked});
    else {
      const value = target.value === '' ? selected[transform as 'x' | 'y' | 'width' | 'height'] : clamp(Number(target.value), Number(target.min), Number(target.max));
      selected.update({[transform]: value});
      target.value = String(value);
    }
    editSelection = true;
    syncVisuals();
  }
  const currentShape = selected?.shape;
  if (target.dataset.radius !== undefined && currentShape?.type === 'rectangle') {
    const existing = typeof currentShape.radius === 'number' || typeof currentShape.radius === 'undefined'
      ? [currentShape.radius ?? 0, currentShape.radius ?? 0, currentShape.radius ?? 0, currentShape.radius ?? 0]
      : currentShape.radius.slice();
    existing[Number(target.dataset.radius)] = clamp(Number(target.value), 0, 1024);
    replaceShape({type: 'rectangle', radius: [existing[0]!, existing[1]!, existing[2]!, existing[3]!]});
  }
  if (target.dataset.shapeValue === 'tail' && currentShape?.type === 'bubble') replaceShape({...currentShape, tail: target.value === 'left' ? 'left' : 'right'});
  if (target.dataset.shapeValue && target.type === 'range' && selected) {
    const textarea = by<HTMLTextAreaElement>('shape-json');
    if (textarea) textarea.value = JSON.stringify(selected.shape, null, 2);
  }
});

by('inspector-body').addEventListener('click', event => {
  const control = (event.target as Element).closest<HTMLButtonElement>('button');
  if (!control) return;
  const act = control.dataset.action;
  if (control.dataset.removeLight !== undefined) {
    lights.splice(Number(control.dataset.removeLight), 1);
    engine?.setLights(lights);
    renderInspector();
  }
  if (act === 'light' && lights.length < 4) {
    lights.push({x: .48, y: .08, z: .55, color: '#ffffff', intensity: 1, softness: .28});
    engine?.setLights(lights);
    renderInspector();
  }
  if (act === 'morph') animateMorph();
  if (act === 'merge') mergeNeighbor();
  if (act === 'front' && selected) {
    engine?.bringToFront(selected);
    syncObjectPicker();
    toast('Object brought to the front.');
  }
  if (act === 'apply-shape') {
    try { const shape: unknown = JSON.parse(by<HTMLTextAreaElement>('shape-json').value); assertShape(shape); replaceShape(shape); }
    catch (error) { toast(error instanceof Error ? error.message : 'Could not load shape.'); }
  }
});

const tabs: InspectorTab[] = ['material', 'geometry', 'lighting'];
for (const tab of tabs) button(`tab-${tab}`).addEventListener('click', () => activateTab(tab));
app.querySelector('.inspector-tabs')?.addEventListener('keydown', (event: Event) => {
  const {key} = event as KeyboardEvent;
  const index = tabs.indexOf(currentTab);
  const next = key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : key === 'ArrowLeft' ? tabs[(index + tabs.length - 1) % tabs.length]
    : key === 'Home' ? tabs[0] : key === 'End' ? tabs.at(-1) : undefined;
  if (next) { event.preventDefault(); activateTab(next, true); }
});

button('toggle-animation').addEventListener('click', () => setAnimation(!settings.animation));
button('toggle-grid').addEventListener('click', () => {
  grid = !grid;
  button('toggle-grid').setAttribute('aria-pressed', String(grid));
  setBackdropSource();
});
button('toggle-text').addEventListener('click', () => {
  testText = !testText;
  button('toggle-text').setAttribute('aria-pressed', String(testText));
  setBackdropSource();
  syncVisuals();
});
button('theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
button('reset-studio').addEventListener('click', resetStudio);
button('add-object').addEventListener('click', addGlass);
button('remove-object').addEventListener('click', removeSelected);
button('duplicate-object').addEventListener('click', () => {
  if (!selected) return;
  const current = snapshotObject(selected);
  const info = objects.get(selected.id);
  const copy = createObject({...current, x: current.x + 23, y: current.y + 21}, undefined, info?.preset ?? 'custom');
  selectObject(copy);
});
by<HTMLSelectElement>('object-select').addEventListener('change', event => {
  const value = (event.target as HTMLSelectElement).value;
  selectObject(currentObjects().find(object => object.id === Number(value)));
});
for (const element of app.querySelectorAll<HTMLButtonElement>('[data-background]')) {
  element.addEventListener('click', () => chooseBackdrop(element.dataset.background as BackdropId));
}

async function uploadMedia(file: File) {
  if (!/^(image|video)\//.test(file.type)) throw new Error('Choose an image or video file.');
  const token = ++backdropRequest;
  const url = URL.createObjectURL(file);
  let success = false;
  try {
    let media: HTMLImageElement | HTMLVideoElement;
    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.preload = 'auto';
      video.playsInline = true;
      video.muted = true;
      video.loop = true;
      if (video.readyState < 2) await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Video took too long to decode.')), 12000);
        video.addEventListener('loadeddata', () => { window.clearTimeout(timer); resolve(); }, {once: true});
        video.addEventListener('error', () => { window.clearTimeout(timer); reject(new Error('This video format could not be decoded.')); }, {once: true});
      });
      media = video;
    } else {
      const image = new Image();
      image.src = url;
      await image.decode();
      media = image;
    }
    if (token !== backdropRequest) return;
    if (customMedia instanceof HTMLVideoElement) customMedia.pause();
    if (customUrl) URL.revokeObjectURL(customUrl);
    customMedia = media;
    customUrl = url;
    success = true;
    chooseBackdrop('custom');
    toast('Backdrop loaded.');
  } finally {
    if (!success) URL.revokeObjectURL(url);
  }
}

button('upload-background').addEventListener('click', () => by<HTMLInputElement>('background-file').click());
by<HTMLInputElement>('background-file').addEventListener('change', event => {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  if (file) void uploadMedia(file).catch(error => toast(error instanceof Error ? error.message : 'Could not load the backdrop.'));
  field.value = '';
});

button('import-config').addEventListener('click', () => by<HTMLInputElement>('config-file').click());
by<HTMLInputElement>('config-file').addEventListener('change', event => {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  if (file) {
    void file.text().then(text => loadScene(parseConfig(text))).catch(error => toast(error instanceof Error ? error.message : 'Could not import the scene.'));
  }
  field.value = '';
});
button('export-config').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([serializeScene()], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'liquid-glass-scene.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});
button('open-comparison').addEventListener('click', () => {
  const ref = objects.get(selected?.id ?? -1)?.preset ?? '';
  comparison.open(getPreset(ref)?.reference ?? 1);
});

const codeDialog = by<HTMLDialogElement>('code-dialog');
function generateCode() {
  const format = by<HTMLSelectElement>('code-format').value;
  const object = selected;
  const material = JSON.stringify(object?.material ?? getPreset('classic')!.material, null, 2);
  const shape = JSON.stringify(object?.shape ?? shapePreset('rectangle'), null, 2);
  if (format === 'json') return serializeScene();
  if (format === 'esm' && engine?.fusion.mode !== 'disabled' && engine) {
    return `import { LiquidGlassEngine, imageBackground } from 'liquid-glass-engine';

const config = ${serializeScene()};
const background = await imageBackground('/your-background.jpg');
const engine = new LiquidGlassEngine(document.querySelector('#glass'), {
  background, settings: config.settings, fusion: config.fusion, lights: config.lights,
});
const objects = config.objects.map(object => engine.add(object));
for (const [first, second] of config.fusionLinks) engine.setFusionLink(objects[first], objects[second]);`;
  }
  if (format === 'component') return `<liquid-glass id="sample" src="/your-background.jpg"
  style="width:${Math.round(object?.width ?? 240)}px;height:${Math.round(object?.height ?? 160)}px">Glass</liquid-glass>
<script type="module">
  import { defineLiquidGlassElement } from 'liquid-glass-engine';

  defineLiquidGlassElement();
  const glass = document.querySelector('#sample');
  glass.shape = ${shape};
  glass.material = ${material};
</script>`;
  return `import { LiquidGlassEngine, imageBackground } from 'liquid-glass-engine';

// Add <canvas id="glass" style="width: 100%; height: 420px"></canvas> to the page.
const canvas = document.querySelector('#glass');
const background = await imageBackground('/your-background.jpg');
const engine = new LiquidGlassEngine(canvas, { background });

engine.add({
  x: ${Math.round(object?.x ?? 40)},
  y: ${Math.round(object?.y ?? 32)},
  width: ${Math.round(object?.width ?? 240)},
  height: ${Math.round(object?.height ?? 160)},
  rotation: ${Math.round((object?.rotation ?? 0) * 1000) / 1000},
  shape: ${shape},
  material: ${material},
});`;
}
function syncCode() { by<HTMLTextAreaElement>('code-output').value = generateCode(); }
button('open-code').addEventListener('click', () => { syncCode(); codeDialog.showModal(); });
button('close-code').addEventListener('click', () => codeDialog.close());
by('code-format').addEventListener('change', syncCode);
button('copy-code').addEventListener('click', async () => {
  const output = by<HTMLTextAreaElement>('code-output');
  try { await navigator.clipboard.writeText(output.value); toast('Code copied.'); }
  catch {
    output.focus();
    output.select();
    if (document.execCommand('copy')) toast('Code copied.');
    else toast('Code selected. Press Ctrl+C or ⌘C to copy.');
  }
});
button('save-config').addEventListener('click', () => {
  toast(storageSet('liquid-glass-scene', serializeScene()) ? 'Scene saved in this browser.' : 'Browser storage is unavailable.');
});
button('load-config').addEventListener('click', () => {
  const stored = storageGet('liquid-glass-scene');
  if (!stored) { toast('There is no saved scene in this browser.'); return; }
  try { loadScene(parseConfig(stored)); codeDialog.close(); }
  catch { toast('Could not load the saved scene.'); }
});

window.setInterval(() => {
  const info = engine?.stats;
  if (!info || galleryVisible) return;
  const measured = info.frames !== lastFrameCount && info.fps > 0;
  lastFrameCount = info.frames;
  by('stage-stats').textContent = measured ? `${Math.round(info.fps)} FPS` : 'Idle · 0 FPS';
  by('stage-stats').title = `${info.frameMs.toFixed(2)} ms render time · ${Math.round(info.renderScale * 100)}% scale`;
  if (pendingAnimation !== undefined && !selectionFrame) {
    selectionFrame = window.requestAnimationFrame(() => { syncVisuals(); selectionFrame = 0; });
  }
}, 250);
