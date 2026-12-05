import * as api from '../src/index.js';
import type { MaterialInput, Shape } from '../src/index.js';

const neutral: MaterialInput = {
  ior: 1, blur: 0, roughness: 0, frost: 0, reflection: 0, fresnel: 0, highlight: 0,
  internalReflection: 0, absorption: 0, tintStrength: 0, innerShadow: 0, outerShadow: 0,
  aberration: 0, dispersion: 0, caustics: 0, saturation: 1, contrast: 1, brightness: 1,
  pointerResponse: 0, ripple: 0, elastic: 0,
};

const shapes: Shape[] = [
  { type: 'rectangle', radius: [3, 29, 11, 0] },
  { type: 'circle' },
  { type: 'ellipse' },
  { type: 'capsule' },
  { type: 'squircle', exponent: 5.2 },
  { type: 'polygon', sides: 6 },
  { type: 'polygon', points: [[0, .5], [.5, 0], [1, .5], [.5, 1]] },
  { type: 'bubble', tail: 'right', radius: 16 },
  { type: 'svg', viewBox: [0, 0, 100, 100], d: 'M 50 0 Q 100 0 100 50 T 50 100 Q 0 100 0 50 T 50 0 Z' },
  { type: 'custom', contours: [[[0, .4], [.2, 0], [.8, .06], [1, .7], [.7, 1], [.2, .95]]] },
  { type: 'union', smooth: 12, children: [{ shape: { type: 'circle' }, rect: [0, .1, .58, .8] }, { shape: { type: 'ellipse' }, rect: [.4, .14, .6, .75] }] },
  { type: 'subtract', children: [{ shape: { type: 'circle' } }, { shape: { type: 'circle' }, rect: [.31, .31, .38, .38] }] },
  { type: 'morph', from: { type: 'circle' }, to: { type: 'squircle' }, progress: .5 },
];

function backdrop(width: number, height: number, fill?: string) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  if (fill) {
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
  } else {
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (x + y * width) * 4;
        image.data[index] = (Math.floor(x / 8) * 54 + Math.floor(y / 5) * 11) % 256;
        image.data[index + 1] = (Math.floor(y / 8) * 65 + Math.floor(x / 6) * 11) % 256;
        image.data[index + 2] = (x % 9 === 0 || y % 9 === 0) ? 250 : 20;
        image.data[index + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  }
  return { canvas, context };
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  document.body.append(canvas);
  return canvas;
}

function pixels(gl: WebGL2RenderingContext) {
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const data = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return data;
}

function pixel(gl: WebGL2RenderingContext, x: number, y: number) {
  const result = new Uint8Array(4);
  gl.readPixels(x, gl.drawingBufferHeight - y - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, result);
  return [...result];
}

function differences(a: Uint8Array, b: Uint8Array, tolerance = 0) {
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) > tolerance || Math.abs(a[i + 1] - b[i + 1]) > tolerance ||
        Math.abs(a[i + 2] - b[i + 2]) > tolerance || Math.abs(a[i + 3] - b[i + 3]) > tolerance) count++;
  }
  return count;
}

const fixture = { api, neutral, shapes, backdrop, surface, pixels, pixel, differences };

declare global {
  interface Window { glassTest: typeof fixture }
}

window.glassTest = fixture;
