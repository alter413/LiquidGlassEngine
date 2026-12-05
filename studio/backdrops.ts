export const landscapeUrl = new URL('./assets/landscape.webp', import.meta.url).href;
const referenceAssets = import.meta.glob('./assets/references/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const referenceFixtures = import.meta.glob('./assets/reference-fixtures/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function hasOriginalReference(number: number): boolean {
  return Boolean(referenceAssets[`./assets/references/${number}.jpg`]);
}

export function referenceUrl(number: number): string {
  return referenceAssets[`./assets/references/${number}.jpg`] ?? referenceFixtures[`./assets/reference-fixtures/${number}.jpg`] ?? '';
}

export const backdrops = [
  { id: 'alpine', label: 'Alpine dusk' },
  { id: 'spectrum', label: 'Spectrum' },
  { id: 'grid', label: 'Test grid' },
  { id: 'flow', label: 'Color flow' },
  { id: 'studio', label: 'Slate' },
  { id: 'chromatic', label: 'Optics chart' },
] as const;

export type BackdropId = typeof backdrops[number]['id'] | 'custom';

type Stops = ReadonlyArray<readonly [number, string]>;

function linear(ctx: CanvasRenderingContext2D, width: number, height: number, stops: Stops, direction = 1): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, 0, width * direction, height);
  stops.forEach(([position, color]) => gradient.addColorStop(position, color));
  return gradient;
}

function field(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, stops: Stops) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  stops.forEach(([position, color]) => gradient.addColorStop(position, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function mediaDimensions(media: HTMLImageElement | HTMLVideoElement): [number, number] {
  return media instanceof HTMLVideoElement ? [media.videoWidth, media.videoHeight] : [media.naturalWidth, media.naturalHeight];
}

function imageCover(ctx: CanvasRenderingContext2D, media: HTMLImageElement | HTMLVideoElement, width: number, height: number) {
  const [mw, mh] = mediaDimensions(media);
  if (!mw || !mh) return;
  const zoom = Math.max(width / mw, height / mh);
  const dw = mw * zoom;
  const dh = mh * zoom;
  ctx.drawImage(media, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

function spectrum(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w, h, [[0, '#23c9df'], [.37, '#06beda'], [.67, '#1083e7'], [1, '#1070db']], .72);
  ctx.fillRect(0, 0, w, h);
  field(ctx, w * .015, h * .99, Math.max(w, h) * .96, [
    [0, '#ff623a'], [.18, '#ff8b38'], [.36, '#ffd878'], [.56, '#f4eda0'], [.74, '#7de5b7d9'], [1, '#31d7d800'],
  ]);
}

function slate(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w, h, [[0, '#d4dae3'], [.27, '#909cab'], [.59, '#4d5970'], [1, '#384257']], .72);
  ctx.fillRect(0, 0, w, h);
  field(ctx, w * .18, 0, w * .8, [[0, '#f6f7fa61'], [1, '#e1e9fa00']]);
}

function spectralReference(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const gradient = ctx.createLinearGradient(w * .92, h * .04, w * .05, h * .99);
  const stops: Stops = [
    [0, '#087bd7'], [.23, '#17b9ea'], [.39, '#22cde0'], [.49, '#65d9bf'],
    [.59, '#f2e891'], [.72, '#ffd07d'], [.88, '#ff984e'], [1, '#ff6437'],
  ];
  stops.forEach(([position, color]) => gradient.addColorStop(position, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
}

function grid(ctx: CanvasRenderingContext2D, w: number, h: number, highContrast: boolean) {
  if (highContrast) {
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = linear(ctx, w, h, [[0, '#1c2441'], [.47, '#2b2140'], [1, '#131b33']]);
    ctx.fillRect(0, 0, w, h);
    field(ctx, w * .5, h * .57, w * .68, [[0, '#58386299'], [1, '#58386200']]);
  }
  const gap = Math.max(12, Math.round(Math.min(w, h) / (highContrast ? 19 : 23)));
  function lines(stride: number, color: string) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const offsetX = Math.floor((w / 2) % stride) + .5;
    const offsetY = Math.floor((h / 2) % stride) + .5;
    for (let x = offsetX; x <= w; x += stride) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = offsetY; y <= h; y += stride) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  }
  lines(gap, highContrast ? '#cce0ff6b' : '#a9b5ff3e');
  if (highContrast) lines(gap * 4, '#a7ccffcf');
}

function flow(ctx: CanvasRenderingContext2D, w: number, h: number, time: number) {
  const phase = time * 0.00042;
  ctx.fillStyle = linear(ctx, w, h, [[0, '#11152f'], [.45, '#262045'], [1, '#172958']], -.68);
  ctx.fillRect(0, 0, w, h);
  const scale = Math.max(w, h);
  field(ctx, w * (.22 + Math.sin(phase) * .12), h * (.55 + Math.cos(phase) * .15), scale * .72,
    [[0, '#f3776e'], [.45, '#b1407fb0'], [1, '#ac368100']]);
  field(ctx, w * (.78 + Math.cos(phase * 1.15) * .18), h * (.75 + Math.sin(phase) * .14), scale * .59,
    [[0, '#4388ed'], [.49, '#4937cdb5'], [1, '#5138ad00']]);
  field(ctx, w * (.55 - Math.sin(phase * .73) * .12), h * .2, scale * .45,
    [[0, '#eebd9ed9'], [.35, '#e687c970'], [1, '#e687c900']]);
  ctx.lineWidth = 1;
  for (let row = -5; row < 18; row += 1) {
    ctx.strokeStyle = row % 3 === 0 ? '#ffeeeb60' : '#f7d9e722';
    ctx.beginPath();
    for (let x = 0; x <= w + 3; x += 3) {
      const u = x / w;
      const y = h * (.17 + row * .055 + .19 * Math.sin(u * 5 + phase + row * .13) + .12 * Math.cos(u * 9 + phase * .61));
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

type BackdropOptions = {
  width: number;
  height: number;
  media?: HTMLImageElement | HTMLVideoElement | undefined;
  text?: boolean;
  grid?: boolean;
  time?: number;
};

function opticsChart(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w, h, [[0, '#111827'], [.57, '#161b25'], [1, '#22212b']]);
  ctx.fillRect(0, 0, w, h);
  const spacing = Math.max(19, w * .036);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#343b4b';
  ctx.beginPath();
  for (let x = spacing; x < w; x += spacing) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = spacing; y < h; y += spacing) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  const inset = w * .07, spread = w * .86;
  const symbols = ['✦', '◎', '⌁', '✚', '◈', '☰'];
  const labels = ['Signal', 'Focus', 'Wave', 'Cross', 'Prism', 'Lines'];
  const colors = ['#ea6d64', '#ebbc68', '#6ce0be', '#81adff', '#d2a0ff', '#eff3fa'];
  const mark = Math.min(w * .084, h * .14);
  const row = h * .427;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < symbols.length; i++) {
    const x = inset + spread * (i + .5) / symbols.length;
    ctx.fillStyle = '#fffcf3';
    ctx.font = `700 ${Math.round(mark)}px 'Segoe UI Symbol', sans-serif`;
    ctx.fillText(symbols[i], x, row);
    ctx.font = `600 ${Math.max(10, Math.round(mark * .245))}px 'Segoe UI', sans-serif`;
    ctx.fillText(labels[i], x, row + mark * .66);
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.arc(x, h * .705, Math.min(mark * .20, 19), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - mark * .36, h * .79, mark * .72, Math.max(2, mark * .04));
  }
  ctx.fillStyle = '#e6eafb';
  ctx.font = `500 ${Math.max(9, Math.min(20, w * .024))}px Consolas, monospace`;
  ctx.fillText('Aa Bb Cc Dd   0123456789', w * .5, h * .245);
}

export function drawBackdrop(canvas: HTMLCanvasElement, id: BackdropId, options: BackdropOptions) {
  const { media, width, height, time = 0 } = options;
  const ratio = Math.min(1.6, 1600 / Math.max(1, width));
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  if (id === 'flow') flow(ctx, w, h, time);
  else if (id === 'spectrum') spectrum(ctx, w, h);
  else if (id === 'studio') slate(ctx, w, h);
  else if (id === 'grid') grid(ctx, w, h, false);
  else if (id === 'chromatic') opticsChart(ctx, w, h);
  else {
    slate(ctx, w, h);
    if (media) imageCover(ctx, media, w, h);
  }
  if (options.grid) {
    ctx.save();
    ctx.globalAlpha = .67;
    grid(ctx, w, h, true);
    ctx.restore();
  }
  if (options.text) {
    const size = Math.max(14, Math.min(w * .084, 110));
    ctx.font = `700 ${size}px Inter, 'Segoe UI', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f0f3ffda';
    ctx.strokeStyle = '#101a39be';
    ctx.lineWidth = Math.max(1.2, size * .028);
    ctx.strokeText('REFRACTION', w * .5, h * .51);
    ctx.fillText('REFRACTION', w * .5, h * .51);
    ctx.font = `${Math.max(9, size * .19)}px Consolas, monospace`;
    const sentence = 'ABCDEF  0123456789  ──  TRANSMISSION';
    ctx.strokeText(sentence, w * .5, h * .59);
    ctx.fillText(sentence, w * .5, h * .59);
  }
}

function blueRibbons(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w, h, [[0, '#c1d9fa'], [.44, '#c5dbfb'], [1, '#acc6ed']], .2);
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w / 480, h / 640);
  const ribbon = (offset: number, color: string | CanvasGradient, width: number) => {
    ctx.beginPath();
    ctx.moveTo(-44, 356 + offset);
    ctx.bezierCurveTo(95, 119 + offset, 299, 316 + offset, 413, 359 + offset);
    ctx.bezierCurveTo(471, 384 + offset, 512, 385 + offset, 542, 336 + offset);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const blue = ctx.createLinearGradient(0, 200, 200, 410);
  blue.addColorStop(0, '#142eb9');
  blue.addColorStop(.4, '#1049e4');
  blue.addColorStop(.77, '#245bfa');
  blue.addColorStop(1, '#223eb9');
  ribbon(12, '#a6c4f6', 53);
  ribbon(0, blue, 36);
  ribbon(-11, '#415dd9', 7);
  ribbon(-21, '#ecf1ff9d', 4);
  ribbon(18, '#293d8c99', 3);
  ribbon(23, '#ee9b777f', 4);
  for (let layer = 0; layer < 9; layer += 1) {
    ctx.beginPath();
    ctx.moveTo(-40, 558 + layer * 6);
    ctx.bezierCurveTo(79, 429 + layer * 7, 147, 296 + layer * 5, 245, 346 + layer * 6);
    ctx.bezierCurveTo(366, 408 + layer * 2, 403, 452 + layer * 8, 504, 476 + layer * 5);
    ctx.strokeStyle = ['#d7e8f8', '#1260e4', '#3356cc', '#10349d', '#a8d1ff', '#e3b1a7', '#4b6cba', '#e5dfeb', '#8eafdf'][layer]!;
    ctx.lineWidth = layer === 1 ? 17 : 5;
    ctx.stroke();
  }
  ctx.restore();
  field(ctx, w * .95, h * .17, w * .14, [[0, '#ffffffb0'], [.47, '#f4faff80'], [1, '#eef7ff00']]);
  field(ctx, w * .1, h * .98, w * .13, [[0, '#ffffffb0'], [.45, '#eaf2ff57'], [1, '#f4f8ff00']]);
}

function randomUnit(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function meadow(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w * .2, h, [[0, '#779fbb'], [.34, '#a1c9df'], [.61, '#dce7e9'], [1, '#a9bec6']]);
  ctx.fillRect(0, 0, w, h);
  const rand = randomUnit(460);
  for (let i = 0; i < 28; i += 1) {
    const pos = rand();
    const strength = i > 21 ? '90' : '46';
    field(ctx, w * pos, h * (.23 + rand() * .28), h * (.04 + rand() * .10),
      [[0, `#f5f8ff${strength}`], [.61, '#eff2f26a'], [1, '#f2f7fa00']]);
  }
  ctx.save();
  ctx.scale(w / 550, h / 365);
  ctx.fillStyle = '#536e31';
  ctx.beginPath();
  ctx.moveTo(0, 177); ctx.bezierCurveTo(91, 174, 181, 163, 256, 186);
  ctx.bezierCurveTo(341, 187, 403, 170, 550, 167); ctx.lineTo(550, 365); ctx.lineTo(0, 365); ctx.closePath(); ctx.fill();
  const hills = ctx.createLinearGradient(0, 175, 0, 365);
  hills.addColorStop(0, '#86943f'); hills.addColorStop(.32, '#3f5b1d'); hills.addColorStop(1, '#121e19');
  ctx.fillStyle = hills;
  ctx.beginPath();
  ctx.moveTo(0, 178); ctx.bezierCurveTo(88, 167, 127, 207, 159, 221);
  ctx.bezierCurveTo(205, 239, 238, 230, 267, 214); ctx.lineTo(350, 217);
  ctx.bezierCurveTo(422, 183, 476, 168, 550, 181); ctx.lineTo(550, 365); ctx.lineTo(0, 365); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 4200; i += 1) {
    const x = rand() * 550;
    const y = 172 + rand() * 193;
    if (y < 178 + 40 * Math.sin(Math.PI * x / 550) ** 2) continue;
    ctx.fillStyle = ['#73863472', '#9caa4a6b', '#a6b86647', '#2b472f75', '#171b244e', '#e8d1c852'][i % 6]!;
    ctx.fillRect(x, y, .5 + rand() * 2.4, .45 + rand() * 1.1);
  }
  const water = ctx.createLinearGradient(20, 183, 80, 383);
  water.addColorStop(0,'#b4d2e0'); water.addColorStop(.48,'#678eab'); water.addColorStop(1,'#153549');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.moveTo(260, 183); ctx.bezierCurveTo(244, 200, 301, 202, 276, 222);
  ctx.bezierCurveTo(243, 244, 211, 255, 215, 280); ctx.bezierCurveTo(223, 323, 155, 331, 83, 370);
  ctx.lineTo(465, 370); ctx.bezierCurveTo(360, 351, 353, 329, 357, 307);
  ctx.bezierCurveTo(367, 269, 303, 256, 312, 236); ctx.bezierCurveTo(327, 218, 278, 201, 269, 183); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip();
  for (let i = 0; i < 125; i += 1) {
    const x = rand() * 550;
    const y = 195 + rand() * 170;
    ctx.fillStyle = i % 2 ? '#f0e5e01e' : '#1f35476a';
    ctx.fillRect(x, y, 8 + rand() * 55, .4 + rand() * .95);
  }
  ctx.restore();
  ctx.restore();
}

function macroBase(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w, h, [[0, '#d6d3c7'], [.48, '#ebeae2'], [1, '#aa9e89']], .23);
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w / 740, h / 417);
  ctx.transform(1, -.24, .45, 1, -130, 102);
  for (const [x, y, ww, hh, color] of [
    [65, 65, 540, 56, '#e9e4d8'], [73, 71, 530, 56, '#9e9277'], [79, 53, 530, 58, '#fbf7f1'],
    [20, 167, 580, 235, '#2f7689'], [20, 150, 580, 238, '#72b5c3'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, ww, hh, 28);
    ctx.fill();
  }
  ctx.clip();
  const deep = ctx.createLinearGradient(0, 148, 40, 394);
  deep.addColorStop(0, '#c7e4dc'); deep.addColorStop(.31, '#61b1bf'); deep.addColorStop(.67, '#155b97'); deep.addColorStop(1, '#162c85');
  ctx.fillStyle = deep; ctx.fillRect(0, 140, 650, 262);
  ctx.fillStyle = '#f8f6e449'; ctx.fillRect(305, 155, 7, 230); ctx.fillRect(430, 155, 19, 230);
  ctx.restore();
}

function spheres(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = linear(ctx, w, h, [[0, '#466a80'], [.7, '#7898b7'], [1, '#8297b2']], .66);
  ctx.fillRect(0, 0, w, h);
  const rand = randomUnit(715);
  ctx.save();
  ctx.scale(w / 516, h / 387);
  const bubbles = [[-18, 256, 80, 0], [89, 282, 112, 0], [171, 238, 102, 0], [324, 218, 143, 1], [423, 358, 125, 1], [63, 393, 135, 0], [264, 427, 120, 0], [519, 335, 107, 1]];
  for (const [x = 0, y = 0, r = 1, pink] of bubbles) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.clip();
    const ball = ctx.createRadialGradient(x - r * .26, y - r * .79, 4, x + r * .09, y + r * .1, r * 1.11);
    [pink ? '#efbacb' : '#afc5de', pink ? '#a26597' : '#6a91c6', pink ? '#652d70' : '#1c4169', pink ? '#291742' : '#0a1a39'].forEach((color, i) => ball.addColorStop([0, .45, .74, 1][i]!, color));
    ctx.fillStyle = ball; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    for (let i = 0; i < 5200; i += 1) {
      const px = x - r + rand() * 2 * r;
      const py = y - r + rand() * 1.65 * r;
      ctx.fillStyle = i % 3 === 0 ? '#0c16403e' : '#edf4ff39';
      ctx.fillRect(px, py, rand() * 1.4 + .25, rand() * 1.3 + .25);
    }
    ctx.restore();
  }
  ctx.restore();
}

const referencePlates = new Map([
  [4, new URL('./assets/reference-landscape.webp', import.meta.url).href],
  [7, new URL('./assets/reference-pebbles.webp', import.meta.url).href],
]);
const decodedPlates = new Map<number, Promise<HTMLImageElement | undefined>>();

export async function loadReferenceBackdrop(number: number): Promise<HTMLImageElement | undefined> {
  const url = referencePlates.get(number);
  if (!url) return;
  let decoded = decodedPlates.get(number);
  if (!decoded) {
    const image = new Image();
    image.src = url;
    decoded = image.decode().then(() => image, () => undefined);
    decodedPlates.set(number, decoded);
  }
  return decoded;
}

export function drawReferenceBackdrop(canvas: HTMLCanvasElement, number: number, width: number, height: number, plate?: HTMLImageElement) {
  canvas.width = Math.max(1, Math.round(width * 2));
  canvas.height = Math.max(1, Math.round(height * 2));
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width, h = canvas.height;
  if (plate) {
    imageCover(ctx, plate, w, h);
    if (number === 7) {
      ctx.globalCompositeOperation = 'screen';
      field(ctx, w * .61, h * .54, w * .27, [[0, '#d06031c9'], [.36, '#aa3b2b9c'], [1, '#601c1900']]);
      field(ctx, w * .86, h * .52, w * .24, [[0, '#a91e81ba'], [.35, '#a5216c76'], [1, '#38103900']]);
      ctx.globalCompositeOperation = 'source-over';
    }
  } else if (number === 1) blueRibbons(ctx, w, h);
  else if (number === 3) spectralReference(ctx, w, h);
  else if (number === 4) meadow(ctx, w, h);
  else if (number === 6) macroBase(ctx, w, h);
  else if (number === 7) spheres(ctx, w, h);
  else slate(ctx, w, h);
}
