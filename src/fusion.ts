/** All distances are expressed in CSS pixels. */
export type FusionMode = 'disabled' | 'proximity' | 'manual';
export const MAX_FUSION_MEMBERS = 12;

export const fusionParameters = {
  distance: { label: 'Start distance', min: 0, max: 180, step: 1, default: 54, unit: 'px' },
  attraction: { label: 'Attraction', min: 0, max: 2, step: .01, default: 1 },
  smoothness: { label: 'Smoothness', min: .2, max: 2, step: .01, default: 1 },
  bridgeThickness: { label: 'Bridge thickness', min: 2, max: 90, step: 1, default: 29, unit: 'px' },
  tension: { label: 'Surface tension', min: 0, max: 2, step: .01, default: .8 },
  elasticity: { label: 'Elasticity', min: 0, max: 1, step: .01, default: .32 },
  viscosity: { label: 'Viscosity', min: 0, max: 2, step: .01, default: .42 },
  joinSpeed: { label: 'Join speed', min: .1, max: 4, step: .01, default: 1.4 },
  splitSpeed: { label: 'Split speed', min: .1, max: 4, step: .01, default: 1.15 },
  inertia: { label: 'Inertia', min: 0, max: 2, step: .01, default: .36 },
  oscillations: { label: 'Split oscillation', min: 0, max: 1, step: .01, default: .3 },
  materialMix: { label: 'Material mixing', min: 0, max: 1, step: .01, default: 1 },
} as const;
type FusionKey = keyof typeof fusionParameters;
export type FusionSettings = { mode: FusionMode } & { [K in FusionKey]: number };
const keys = Object.keys(fusionParameters) as FusionKey[];
export const fusionDefaults = Object.freeze({
  mode: 'disabled', ...Object.fromEntries(keys.map(key => [key, fusionParameters[key].default])),
} as FusionSettings);

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export function resolveFusion(input: Partial<FusionSettings> = {}, base = fusionDefaults): FusionSettings {
  const resolved = { ...base };
  if (input.mode === 'disabled' || input.mode === 'proximity' || input.mode === 'manual') resolved.mode = input.mode;
  for (const key of keys) {
    const value = input[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const { min, max } = fusionParameters[key];
    resolved[key] = clamp(value, min, max);
  }
  return resolved;
}

interface Body {
  id: number;
  fusionGroup: string;
  x: number;
  y: number;
  width: number;
  height: number;
  distanceAt(x: number, y: number): number;
}
interface Bond<T> { a: T; b: T; strength: number; speed: number; target: number }
interface Recoil { time: number; amplitude: number }
export interface FusionMember<T> { object: T; radius: number }
export const fusionKey = (a: number, b: number) => a < b ? `${a}:${b}` : `${b}:${a}`;

function boundaryGap(a: Body, b: Body): number {
  const ax = a.x + a.width / 2, ay = a.y + a.height / 2;
  const dx = b.x + b.width / 2 - ax, dy = b.y + b.height / 2 - ay;
  const length = Math.hypot(dx, dy);
  const span = Math.min(a.width, a.height, b.width, b.height) * .32;
  const nx = length ? -dy / length : 0, ny = length ? dx / length : 1;
  let gap = Infinity;
  for (const offset of [0, -span, span]) {
    let low = 0, high = 1;
    // Locate the equal-distance point on each of three lines between the bodies.
    for (let step = 0; step < 9; step++) {
      const t = (low + high) / 2;
      const x = ax + dx * t + nx * offset, y = ay + dy * t + ny * offset;
      const da = a.distanceAt(x, y), db = b.distanceAt(x, y);
      gap = Math.min(gap, 2 * Math.max(da, db));
      if (da < db) low = t;
      else high = t;
    }
  }
  return gap;
}

export class FusionSolver<T extends Body> {
  #bonds = new Map<string, Bond<T>>();
  #recoils = new Map<T, Recoil>();
  #offsets = new Map<T, number>();
  moving = false;

  reset() {
    this.#bonds.clear();
    this.#recoils.clear();
    this.#offsets.clear();
    this.moving = false;
  }

  offset(body: T) { return this.#offsets.get(body) ?? 0; }

  step(bodies: readonly T[], settings: FusionSettings, links: ReadonlySet<string>,
    seconds: number, animate: boolean): FusionMember<T>[][] {
    if (settings.mode === 'disabled') {
      if (this.#bonds.size || this.#recoils.size) this.reset();
      return [];
    }
    this.moving = false;
    const dt = Math.min(Math.max(seconds, 0), .1);
    const active = new Set(bodies);
    const targetBonds = this.#bonds;
    for (const [key, bond] of targetBonds) {
      if (!active.has(bond.a) || !active.has(bond.b) || !bond.a.fusionGroup || bond.a.fusionGroup !== bond.b.fusionGroup) {
        targetBonds.delete(key);
      } else {
        bond.target = 0;
      }
    }
    const grouped = new Map<string, T[]>();
    for (const body of bodies) {
      if (!body.fusionGroup) continue;
      const group = grouped.get(body.fusionGroup);
      if (group) group.push(body);
      else grouped.set(body.fusionGroup, [body]);
    }
    const range = settings.distance;
    for (const group of grouped.values()) {
      for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
        const a = group[i], b = group[j], key = fusionKey(a.id, b.id);
        let target = 0;
        if (settings.mode === 'manual') {
          target = links.has(key) ? 1 : 0;
        } else {
          if (settings.attraction <= 0) continue;
          const dx = a.x + a.width / 2 - b.x - b.width / 2;
          const dy = a.y + a.height / 2 - b.y - b.height / 2;
          const reach = (Math.hypot(a.width, a.height) + Math.hypot(b.width, b.height)) / 2 + range;
          if (dx * dx + dy * dy > reach * reach) continue;
          const gap = boundaryGap(a, b);
          const t = range ? clamp(1 - gap / range, 0, 1) : Number(gap <= 0);
          target = Math.pow(t, 1 / Math.max(.15, settings.attraction));
        }
        if (target > 0) {
          const bond = targetBonds.get(key) ?? { a, b, strength: 0, speed: 0, target };
          bond.target = target;
          targetBonds.set(key, bond);
        }
      }
    }
    const parent = new Map<T, T>();
    const radii = new Map<T, number>();
    const sizes = new Map<T, number>();
    const root = (body: T): T => {
      const p = parent.get(body);
      if (!p || p === body) return body;
      const result = root(p);
      parent.set(body, result);
      return result;
    };
    const radius = Math.min(196, (range * .76 + settings.bridgeThickness * 2.45) * settings.smoothness / (1 + settings.tension * .19));
    for (const [key, bond] of this.#bonds) {
      const { a, b, target } = bond;
      const previous = bond.strength;
      if (!animate) {
        bond.strength = target;
        bond.speed = 0;
      } else if (Math.abs(target - previous) > .0008 || Math.abs(bond.speed) > .008) {
        const direction = target >= previous ? settings.joinSpeed : settings.splitSpeed;
        const frequency = (14 + settings.tension * 5) * direction / (1 + settings.inertia * .47);
        const damping = .94 + settings.viscosity * .57 - settings.elasticity * .50;
        const steps = Math.max(1, Math.ceil(dt * Math.max(120, frequency * 5)));
        const delta = dt / steps;
        for (let i = 0; i < steps; i++) {
          bond.speed += ((target - bond.strength) * frequency * frequency - 2 * damping * frequency * bond.speed) * delta;
          const strength = bond.strength + bond.speed * delta;
          bond.strength = clamp(strength, 0, 1.22);
          if (strength !== bond.strength) bond.speed = 0;
        }
        this.moving = true;
      } else {
        bond.strength = target;
        bond.speed = 0;
      }
      if (!target && bond.strength <= .0008) {
        if (animate && previous > 0 && settings.oscillations > 0) {
          const amplitude = settings.oscillations * (1.3 + settings.elasticity * 4);
          for (const body of [a, b]) this.#recoils.set(body, { time: 0, amplitude });
        }
        this.#bonds.delete(key);
        continue;
      }
      if (bond.strength <= .0008) continue;
      const ra = root(a), rb = root(b);
      const size = (sizes.get(ra) ?? 1) + (sizes.get(rb) ?? 1);
      if (ra !== rb && size > MAX_FUSION_MEMBERS) continue;
      if (ra !== rb) {
        parent.set(rb, ra);
        sizes.set(ra, size);
      }
      if (!parent.has(ra)) parent.set(ra, ra);
      const blend = radius * bond.strength;
      radii.set(a, Math.max(radii.get(a) ?? 0, blend));
      radii.set(b, Math.max(radii.get(b) ?? 0, blend));
    }
    this.#offsets.clear();
    for (const [body, recoil] of this.#recoils) {
      recoil.time += dt;
      if (!animate || !active.has(body) || recoil.time > .66) {
        this.#recoils.delete(body);
        continue;
      }
      const falloff = Math.exp(-(5 + settings.viscosity * 6) * recoil.time);
      const end = clamp((.66 - recoil.time) / .12, 0, 1);
      this.#offsets.set(body, -recoil.amplitude * Math.sin((24 + settings.tension * 8) * recoil.time) * falloff * end);
      this.moving = true;
    }
    const components = new Map<T, FusionMember<T>[]>();
    for (const [body, radius] of radii) {
      const key = root(body);
      const item = { object: body, radius };
      const component = components.get(key);
      if (component) component.push(item);
      else components.set(key, [item]);
    }
    return [...components.values()].map(component => component.sort((a, b) => a.object.id - b.object.id));
  }
}
