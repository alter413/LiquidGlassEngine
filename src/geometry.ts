export type Point = readonly [x: number, y: number];
export type ShapeBox = readonly [x: number, y: number, width: number, height: number];
export type CornerRadii = readonly [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];
export type FillRule = 'nonzero' | 'evenodd';

export interface ShapeChild {
  shape: Shape;
  /** Position and size as fractions of the enclosing object's rectangle. */
  rect?: ShapeBox;
}

export type Shape =
  | { type: 'rectangle'; radius?: number | CornerRadii }
  | { type: 'ellipse' | 'circle' | 'capsule' }
  | { type: 'squircle'; exponent?: number }
  | { type: 'polygon'; points: readonly Point[] }
  | { type: 'polygon'; sides: number; rotation?: number }
  | { type: 'bubble'; radius?: number; tail?: 'left' | 'right'; tailHeight?: number }
  | { type: 'svg'; d: string; viewBox: ShapeBox; fillRule?: FillRule }
  | { type: 'custom'; contours: readonly (readonly Point[])[]; fillRule?: FillRule }
  | { type: 'union' | 'subtract'; children: readonly ShapeChild[]; smooth?: number }
  | { type: 'morph'; from: Shape; to: Shape; progress: number };

export type ShapeDistance = (x: number, y: number) => number;

export interface ShapeField {
  /** Big-endian encoded distance in two normalized 8-bit channels (RG8). */
  data: Uint8Array;
  width: number;
  height: number;
  /** Symmetric distance interval encoded by the texture, in CSS pixels. */
  range: number;
  /** Padding on each side of the object rectangle, in CSS pixels. */
  padding: number;
}

export interface AnalyticShape {
  /** 1 = rounded rectangle, 2 = ellipse, 4 = rounded superellipse. */
  mode: 1 | 2 | 4;
  params: [number, number, number, number];
}

const EMPTY_DISTANCE = 1e6;
const DEFAULT_BOX: ShapeBox = [0, 0, 1, 1];
const MAX_SVG_POINTS = 4096;
const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));
const finite = (value: number | undefined, fallback: number) =>
  Number.isFinite(value) ? Number(value) : fallback;

function radii(radius: number | CornerRadii | undefined, maximum: number): [number, number, number, number] {
  if (typeof radius === 'number' || radius === undefined) {
    const r = clamp(finite(radius, 0), 0, maximum);
    return [r, r, r, r];
  }
  return [
    clamp(finite(radius[0], 0), 0, maximum),
    clamp(finite(radius[1], 0), 0, maximum),
    clamp(finite(radius[2], 0), 0, maximum),
    clamp(finite(radius[3], 0), 0, maximum),
  ];
}

export function getAnalyticShape(shape: Shape, width: number, height: number): AnalyticShape | null {
  const maximum = Math.min(width, height) * 0.5;
  switch (shape.type) {
    case 'rectangle':
      return { mode: 1, params: radii(shape.radius, maximum) };
    case 'capsule':
      return { mode: 1, params: [maximum, maximum, maximum, maximum] };
    case 'circle':
      return { mode: 2, params: [maximum, maximum, 0, 0] };
    case 'ellipse':
      return { mode: 2, params: [width * .5, height * .5, 0, 0] };
    case 'squircle':
      return { mode: 4, params: [clamp(finite(shape.exponent, 4), 2, 12), 0, 0, 0] };
    default:
      return null;
  }
}

function analyticDistance(analytic: AnalyticShape, width: number, height: number): ShapeDistance {
  const halfWidth = width * .5;
  const halfHeight = height * .5;
  const { mode, params } = analytic;
  if (mode === 1) {
    return (x, y) => {
      const px = x - halfWidth;
      const py = y - halfHeight;
      const r = py < 0 ? params[px < 0 ? 0 : 1] : params[px < 0 ? 3 : 2];
      const qx = Math.abs(px) - halfWidth + r;
      const qy = Math.abs(py) - halfHeight + r;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    };
  }
  if (mode === 2) {
    const [rx, ry] = params;
    if (rx === ry) return (x, y) => Math.hypot(x - halfWidth, y - halfHeight) - rx;
    return (x, y) => {
      const px = (x - halfWidth) / rx;
      const py = (y - halfHeight) / ry;
      const normalized = Math.hypot(px, py);
      const gradient = Math.hypot(px / rx, py / ry);
      return gradient > 1e-8 ? Math.max(-Math.min(rx, ry), normalized * (normalized - 1) / gradient) : -Math.min(rx, ry);
    };
  }
  const [exponent] = params;
  return (x, y) => {
    const px = Math.abs(x - halfWidth) / halfWidth;
    const py = Math.abs(y - halfHeight) / halfHeight;
    const nx = Math.pow(px, exponent - 1);
    const ny = Math.pow(py, exponent - 1);
    const s = px * nx + py * ny;
    const gradient = exponent * Math.hypot(nx / halfWidth, ny / halfHeight);
    return gradient > 1e-8 ? Math.max(-Math.min(halfWidth, halfHeight), (s - 1) / gradient) : -Math.min(halfWidth, halfHeight);
  };
}

function contourDistance(contours: readonly (readonly Point[])[], fillRule: FillRule): ShapeDistance {
  const segments: number[] = [];
  for (const contour of contours) {
    if (contour.length < 3) continue;
    for (let i = 0; i < contour.length; i++) {
      const [x, y] = contour[i];
      const [endX, endY] = contour[(i + 1) % contour.length];
      const dx = endX - x;
      const dy = endY - y;
      const squareLength = dx * dx + dy * dy;
      if (squareLength > 1e-14) segments.push(x, y, dx, dy, 1 / squareLength, endY);
    }
  }
  if (!segments.length) return () => EMPTY_DISTANCE;
  const edges = Float64Array.from(segments);
  return (x, y) => {
    let minimum = Infinity;
    let winding = 0;
    for (let i = 0; i < edges.length; i += 6) {
      const px = x - edges[i];
      const py = y - edges[i + 1];
      const dx = edges[i + 2];
      const dy = edges[i + 3];
      const t = clamp((px * dx + py * dy) * edges[i + 4], 0, 1);
      const nx = px - dx * t;
      const ny = py - dy * t;
      minimum = Math.min(minimum, nx * nx + ny * ny);
      const crosses = (edges[i + 1] > y) !== (edges[i + 5] > y);
      if (crosses && px < dx * py / dy) winding += dy > 0 ? 1 : -1;
    }
    const inside = fillRule === 'evenodd' ? winding % 2 !== 0 : winding !== 0;
    return Math.sqrt(minimum) * (inside ? -1 : 1);
  };
}

function regularPolygon(sides: number, rotation: number): Point[] {
  const unit: Point[] = [];
  let minX = 1, maxX = -1, minY = 1, maxY = -1;
  for (let i = 0; i < sides; i++) {
    const angle = rotation + Math.PI * 2 * i / sides;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    unit.push([x, y]);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return unit.map(([x, y]) => [(x - minX) / (maxX - minX), (y - minY) / (maxY - minY)]);
}

/** Flattens all SVG path commands into pixel-space contours. Open subpaths follow SVG fill closure. */
function svgContours(d: string, viewBox: ShapeBox, width: number, height: number, tolerance: number): Point[][] {
  const [minX, minY, boxWidth, boxHeight] = viewBox;
  if (!(boxWidth > 0 && boxHeight > 0)) throw new RangeError('SVG shape viewBox must have positive dimensions.');
  const sx = width / boxWidth;
  const sy = height / boxHeight;
  const map = ([x, y]: Point): Point => [(x - minX) * sx, (y - minY) * sy];
  const contours: Point[][] = [];
  const numberPattern = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
  let index = 0;
  let command = '';
  let previous = '';
  let active: Point[] | undefined;
  let point: Point = [0, 0];
  let start: Point = point;
  let control: Point = point;
  let totalPoints = 0;

  function skip() {
    while (index < d.length && /[\s,]/.test(d[index])) index++;
  }

  function number() {
    skip();
    numberPattern.lastIndex = index;
    const token = numberPattern.exec(d);
    if (!token || !Number.isFinite(Number(token[0])) || Math.abs(Number(token[0])) > 1e8) {
      throw new SyntaxError(`Invalid SVG path number at character ${index}.`);
    }
    index = numberPattern.lastIndex;
    return Number(token[0]);
  }

  function flag() {
    skip();
    const token = d[index++];
    if (token !== '1' && token !== '0') throw new SyntaxError(`Invalid SVG arc flag at character ${index - 1}.`);
    return token === '1';
  }

  function pair(relative: boolean): Point {
    return [number() + (relative ? point[0] : 0), number() + (relative ? point[1] : 0)];
  }

  function add(next: Point) {
    if (!active) {
      active = [map(point)];
      contours.push(active);
      start = point;
    }
    active.push(map(next));
    point = next;
  }

  function cubic(first: Point, second: Point, end: Point) {
    flattenCubic(active!, map(point), map(first), map(second), map(end), tolerance);
    control = second;
    point = end;
  }

  function quadratic(first: Point, end: Point) {
    const p0 = point;
    cubic(
      [(p0[0] + first[0] * 2) / 3, (p0[1] + first[1] * 2) / 3],
      [(end[0] + first[0] * 2) / 3, (end[1] + first[1] * 2) / 3],
      end,
    );
    control = first;
  }

  while (index < d.length) {
    skip();
    if (index >= d.length) break;
    if (/[A-Za-z]/.test(d[index])) command = d[index++];
    const kind = command.toUpperCase();
    if (!kind || (!previous && kind !== 'M')) throw new SyntaxError('SVG path data must start with a move command.');
    const relative = kind !== command;
    const previousLength = active?.length ?? 0;
    if (kind === 'M') {
      point = pair(relative);
      start = point;
      active = [map(point)];
      contours.push(active);
      command = relative ? 'l' : 'L';
    } else if (kind === 'Z') {
      point = start;
      active = undefined;
      command = '';
    } else {
      if (!active) {
        active = [map(point)];
        contours.push(active);
        start = point;
      }
      switch (kind) {
        case 'L': add(pair(relative)); break;
        case 'H': add([number() + (relative ? point[0] : 0), point[1]]); break;
        case 'V': add([point[0], number() + (relative ? point[1] : 0)]); break;
        case 'C': cubic(pair(relative), pair(relative), pair(relative)); break;
        case 'S': cubic(previous === 'C' || previous === 'S' ? reflect(control, point) : point, pair(relative), pair(relative)); break;
        case 'Q': quadratic(pair(relative), pair(relative)); break;
        case 'T': quadratic(previous === 'Q' || previous === 'T' ? reflect(control, point) : point, pair(relative)); break;
        case 'A': {
          const rx = Math.abs(number());
          const ry = Math.abs(number());
          const angle = number() * Math.PI / 180;
          const large = flag();
          const forward = flag();
          const end = pair(relative);
          flattenArc(point, end, rx, ry, angle, large, forward, Math.max(sx, sy), tolerance, value => active!.push(map(value)));
          point = end;
          break;
        }
        default: throw new SyntaxError(`Unsupported SVG path command '${command}'.`);
      }
    }
    totalPoints += kind === 'M' ? 1 : Math.max(0, (active?.length ?? 0) - previousLength);
    if (totalPoints > MAX_SVG_POINTS) throw new RangeError(`SVG shape exceeds ${MAX_SVG_POINTS} flattened points.`);
    previous = kind;
  }
  return contours;
}

const midpoint = (a: Point, b: Point): Point => [(a[0] + b[0]) * .5, (a[1] + b[1]) * .5];
const reflect = (control: Point, through: Point): Point => [2 * through[0] - control[0], 2 * through[1] - control[1]];

function pointSegmentDistance(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const px = p[0] - a[0], py = p[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length > 0 ? clamp((px * dx + py * dy) / length, 0, 1) : 0;
  return Math.hypot(px - dx * t, py - dy * t);
}

function flattenCubic(points: Point[], a: Point, b: Point, c: Point, d: Point, tolerance: number, depth = 0) {
  if (depth >= 12 || Math.max(pointSegmentDistance(b, a, d), pointSegmentDistance(c, a, d)) <= tolerance) {
    points.push(d);
    return;
  }
  const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
  const abc = midpoint(ab, bc), bcd = midpoint(bc, cd);
  const abcd = midpoint(abc, bcd);
  flattenCubic(points, a, ab, abc, abcd, tolerance, depth + 1);
  flattenCubic(points, abcd, bcd, cd, d, tolerance, depth + 1);
}

function flattenArc(start: Point, end: Point, rx: number, ry: number, angle: number, large: boolean, forward: boolean,
  scale: number, tolerance: number, add: (point: Point) => void) {
  if (start[0] === end[0] && start[1] === end[1]) return;
  if (!rx || !ry) { add(end); return; }
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const dx = (start[0] - end[0]) * .5, dy = (start[1] - end[1]) * .5;
  const x = cos * dx + sin * dy, y = -sin * dx + cos * dy;
  const fit = Math.hypot(x / rx, y / ry);
  if (fit > 1) { rx *= fit; ry *= fit; }
  const normalized = (x / rx) ** 2 + (y / ry) ** 2;
  const direction = large === forward ? -1 : 1;
  const offset = direction * Math.sqrt(Math.max(0, (1 - normalized) / normalized));
  const cx = offset * rx * y / ry, cy = -offset * ry * x / rx;
  const centerX = cos * cx - sin * cy + (start[0] + end[0]) * .5;
  const centerY = sin * cx + cos * cy + (start[1] + end[1]) * .5;
  const startAngle = Math.atan2((y - cy) / ry, (x - cx) / rx);
  const endAngle = Math.atan2((-y - cy) / ry, (-x - cx) / rx);
  const turn = 2 * Math.PI;
  const span = forward ? (endAngle - startAngle + turn) % turn : -((startAngle - endAngle + turn) % turn);
  const pixels = Math.max(rx, ry) * scale;
  const step = pixels > tolerance ? 2 * Math.acos(clamp(1 - tolerance / pixels, -1, 1)) : Math.PI / 2;
  const segments = clamp(Math.ceil(Math.abs(span) / step), 1, 512);
  for (let i = 1; i < segments; i++) {
    const t = startAngle + span * i / segments;
    const tx = rx * Math.cos(t), ty = ry * Math.sin(t);
    add([centerX + cos * tx - sin * ty, centerY + sin * tx + cos * ty]);
  }
  add(end);
}

function bubbleContour(shape: Extract<Shape, { type: 'bubble' }>, width: number, height: number, tolerance: number) {
  const tail = clamp(finite(shape.tailHeight, .16), .04, .35) * height;
  const body = height - tail;
  const radius = clamp(finite(shape.radius, Math.min(width, height) * .17), 0, Math.min(width * .24, body * .5));
  const base = width - radius;
  const root = Math.min(base - width * .06, width * .62);
  const tip = width * .88;
  const k = .5522847498;
  const d = `M ${radius} 0 H ${base}
    C ${base + radius * k} 0 ${width} ${radius - radius * k} ${width} ${radius}
    V ${body - radius} C ${width} ${body - radius + radius * k} ${base + radius * .55} ${body - 3} ${base} ${body}
    C ${base - width * .08} ${body + tail * .15} ${tip + width * .03} ${height - tail * .24} ${tip} ${height - tail * .03}
    C ${tip - width * .03} ${height + tail * .08} ${root + width * .15} ${height - tail * .08} ${root + width * .09} ${body + tail * .41}
    C ${root + width * .05} ${body + tail * .10} ${root + width * .02} ${body} ${root} ${body}
    H ${radius} C ${radius - radius * k} ${body} 0 ${body - radius + radius * k} 0 ${body - radius}
    V ${radius} C 0 ${radius - radius * k} ${radius - radius * k} 0 ${radius} 0 Z`;
  const contours = svgContours(d, [0, 0, width, height], width, height, tolerance);
  return shape.tail === 'left' ? contours.map(contour => contour.map(([x, y]): Point => [width - x, y])) : contours;
}

function smoothMin(a: number, b: number, radius: number) {
  const result = Math.min(a, b);
  if (radius <= 0) return result;
  const weight = Math.max(radius - Math.abs(a - b), 0) / radius;
  return result - weight * weight * radius * .25;
}

/** Builds a reusable signed distance sampler in local CSS pixels, negative inside. */
export function makeShapeDistance(shape: Shape, width: number, height: number, tolerance = .22): ShapeDistance {
  function compile(current: Shape, w: number, h: number, depth: number): ShapeDistance {
    if (!(w > 0 && h > 0)) return () => EMPTY_DISTANCE;
    if (depth > 24) throw new RangeError('Shape nesting exceeds 24 levels.');
    const analytic = getAnalyticShape(current, w, h);
    if (analytic) return analyticDistance(analytic, w, h);
    const scale = ([x, y]: Point): Point => [x * w, y * h];
    switch (current.type) {
      case 'polygon': {
        const points = 'points' in current ? current.points : regularPolygon(
          Math.round(clamp(finite(current.sides, 6), 3, 128)),
          finite(current.rotation, -90) * Math.PI / 180,
        );
        return contourDistance([points.map(scale)], 'nonzero');
      }
      case 'custom': return contourDistance(current.contours.map(contour => contour.map(scale)), current.fillRule ?? 'nonzero');
      case 'bubble': return contourDistance(bubbleContour(current, w, h, tolerance), 'nonzero');
      case 'svg': return contourDistance(svgContours(current.d, current.viewBox, w, h, tolerance), current.fillRule ?? 'nonzero');
      case 'union':
      case 'subtract': {
        const children = current.children.map(({ shape: child, rect = DEFAULT_BOX }) => {
          const [left, top, childWidth, childHeight] = rect;
          const sampler = compile(child, w * childWidth, h * childHeight, depth + 1);
          return (x: number, y: number) => sampler(x - w * left, y - h * top);
        });
        const [first, ...others] = children;
        if (!first) return () => EMPTY_DISTANCE;
        const smooth = Math.max(0, finite(current.smooth, 0));
        if (current.type === 'union') return (x, y) => {
          let d = first(x, y);
          for (const child of others) d = smoothMin(d, child(x, y), smooth);
          return d;
        };
        return (x, y) => {
          let d = first(x, y);
          for (const child of others) d = -smoothMin(-d, child(x, y), smooth);
          return d;
        };
      }
      case 'morph': {
        const progress = clamp(finite(current.progress, 0), 0, 1);
        if (progress === 0) return compile(current.from, w, h, depth + 1);
        if (progress === 1) return compile(current.to, w, h, depth + 1);
        const from = compile(current.from, w, h, depth + 1);
        const to = compile(current.to, w, h, depth + 1);
        return (x, y) => from(x, y) * (1 - progress) + to(x, y) * progress;
      }
      default: throw new TypeError(`Unsupported shape: ${current.type}.`);
    }
  }
  return compile(shape, width, height, 0);
}

export function distanceToShape(shape: Shape, width: number, height: number, x: number, y: number): number {
  return makeShapeDistance(shape, width, height)(x, y);
}

/** Validates a serializable shape before it is accepted from untyped input such as JSON. */
export function assertShape(shape: unknown): asserts shape is Shape {
  let budget = 8192;
  function charge(count: number) {
    budget -= count;
    if (budget < 0) throw new RangeError('Shape exceeds its geometry complexity budget.');
  }
  function record(value: unknown, label: string): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object.`);
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError(`${label} must be a plain object.`);
    return value as Record<string, unknown>;
  }
  function fields(value: Record<string, unknown>, known: readonly string[]) {
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) throw new TypeError(`Unknown shape field '${key}'.`);
    }
  }
  function numeric(value: unknown, label: string, min: number, max: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      throw new RangeError(`${label} must be a finite number between ${min} and ${max}.`);
    }
    return value;
  }
  function optional(value: unknown, label: string, min: number, max: number) {
    if (value !== undefined) numeric(value, label, min, max);
  }
  function tuple(value: unknown, label: string, length: number, min: number, max: number) {
    if (!Array.isArray(value) || value.length !== length) throw new TypeError(`${label} must contain ${length} numbers.`);
    return Array.from(value, item => numeric(item, label, min, max));
  }
  function contour(value: unknown) {
    if (!Array.isArray(value) || value.length < 3 || value.length > 4096) {
      throw new RangeError('Shape contours must contain 3 to 4096 points.');
    }
    charge(value.length);
    for (const point of value) tuple(point, 'Shape point', 2, -64, 64);
  }
  function fillRule(value: unknown) {
    if (value !== undefined && value !== 'nonzero' && value !== 'evenodd') throw new TypeError('Invalid shape fill rule.');
  }
  function verify(value: unknown, depth: number) {
    if (depth > 24) throw new RangeError('Shape nesting exceeds 24 levels.');
    charge(8);
    const item = record(value, 'Shape');
    switch (item.type) {
      case 'rectangle':
        fields(item, ['type', 'radius']);
        if (Array.isArray(item.radius)) tuple(item.radius, 'Corner radii', 4, 0, 16384);
        else optional(item.radius, 'Radius', 0, 16384);
        break;
      case 'ellipse':
      case 'circle':
      case 'capsule':
        fields(item, ['type']);
        break;
      case 'squircle':
        fields(item, ['type', 'exponent']);
        optional(item.exponent, 'Squircle exponent', 2, 12);
        break;
      case 'polygon':
        if ('points' in item) {
          fields(item, ['type', 'points']);
          contour(item.points);
        } else {
          fields(item, ['type', 'sides', 'rotation']);
          const sides = numeric(item.sides, 'Polygon sides', 3, 128);
          if (!Number.isInteger(sides)) throw new TypeError('Polygon sides must be an integer.');
          optional(item.rotation, 'Polygon rotation', -36000, 36000);
          charge(sides);
        }
        break;
      case 'bubble':
        fields(item, ['type', 'radius', 'tail', 'tailHeight']);
        optional(item.radius, 'Bubble radius', 0, 16384);
        optional(item.tailHeight, 'Bubble tail height', .04, .35);
        if (item.tail !== undefined && item.tail !== 'left' && item.tail !== 'right') throw new TypeError('Invalid bubble tail direction.');
        break;
      case 'svg': {
        fields(item, ['type', 'd', 'viewBox', 'fillRule']);
        if (typeof item.d !== 'string' || item.d.length > 24000) throw new RangeError('SVG path data must be a string of up to 24000 characters.');
        const [x, y, w, h] = tuple(item.viewBox, 'SVG viewBox', 4, -1e8, 1e8);
        if (w < 1e-8 || h < 1e-8) throw new RangeError('SVG shape viewBox must have positive dimensions.');
        fillRule(item.fillRule);
        const contours = svgContours(item.d, [x, y, w, h], 256, 256, .22);
        for (const points of contours) charge(points.length);
        break;
      }
      case 'custom':
        fields(item, ['type', 'contours', 'fillRule']);
        fillRule(item.fillRule);
        if (!Array.isArray(item.contours) || !item.contours.length || item.contours.length > 128) {
          throw new RangeError('A custom shape must contain 1 to 128 contours.');
        }
        for (const points of item.contours) contour(points);
        break;
      case 'union':
      case 'subtract':
        fields(item, ['type', 'children', 'smooth']);
        if (!Array.isArray(item.children) || !item.children.length || item.children.length > 64) {
          throw new RangeError('A shape operation must contain 1 to 64 children.');
        }
        optional(item.smooth, 'Shape join radius', 0, 16384);
        for (const rawChild of item.children) {
          const child = record(rawChild, 'Shape child');
          fields(child, ['shape', 'rect']);
          if (child.rect !== undefined) {
            const [, , w, h] = tuple(child.rect, 'Shape child rectangle', 4, -64, 64);
            if (w <= 0 || h <= 0) throw new RangeError('Shape child rectangle must have positive dimensions.');
          }
          verify(child.shape, depth + 1);
        }
        break;
      case 'morph':
        fields(item, ['type', 'from', 'to', 'progress']);
        numeric(item.progress, 'Morph progress', 0, 1);
        verify(item.from, depth + 1);
        verify(item.to, depth + 1);
        break;
      default: throw new TypeError('Unknown shape type.');
    }
  }
  verify(shape, 0);
}

/** Rasterizes the distance field, with texels located at the centers of raster cells. */
export function compileShape(shape: Shape, width: number, height: number, resolution = 256, padding = 40, distanceRange = padding): ShapeField {
  const longSide = Math.round(clamp(finite(resolution, 256), 16, 1024));
  const pad = clamp(finite(padding, 40), 1, 256);
  const extentX = Math.max(0, finite(width, 0)) + 2 * pad;
  const extentY = Math.max(0, finite(height, 0)) + 2 * pad;
  const scale = longSide / Math.max(extentX, extentY);
  const rasterWidth = Math.max(2, Math.ceil(extentX * scale));
  const rasterHeight = Math.max(2, Math.ceil(extentY * scale));
  const stepX = extentX / rasterWidth;
  const stepY = extentY / rasterHeight;
  const range = Math.max(pad, 24, clamp(finite(distanceRange, pad), 1, 512));
  const distance = makeShapeDistance(shape, width, height, clamp(Math.max(stepX, stepY) * .22, .08, .45));
  const data = new Uint8Array(rasterWidth * rasterHeight * 2);
  let index = 0;
  for (let y = 0; y < rasterHeight; y++) {
    const sy = (y + .5) * stepY - pad;
    for (let x = 0; x < rasterWidth; x++) {
      const d = distance((x + .5) * stepX - pad, sy);
      const packed = Math.round(clamp(d / (2 * range) + .5, 0, 1) * 65535);
      data[index++] = packed >> 8;
      data[index++] = packed & 255;
    }
  }
  return { data, width: rasterWidth, height: rasterHeight, range, padding: pad };
}
