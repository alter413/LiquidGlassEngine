type MaterialGroup = 'Transmission' | 'Geometry' | 'Surface' | 'Lighting' | 'Motion' | 'Edge dispersion';

type NumberParameter = {
  kind: 'number';
  group: MaterialGroup;
  label: string;
  description: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
};

type ColorParameter = {
  kind: 'color';
  group: MaterialGroup;
  label: string;
  description: string;
  default: string;
};

function number(
  group: MaterialGroup, label: string, description: string,
  min: number, max: number, step: number, initial: number, unit?: string,
): NumberParameter {
  return { kind: 'number', group, label, description, min, max, step, default: initial, unit };
}

export const materialParameters = Object.freeze({
  opacity: number('Transmission', 'Opacity', 'Blends the entire optical layer into the underlying scene.', 0, 1, .01, 1),
  thickness: number('Geometry', 'Thickness', 'Virtual glass depth used for ray travel and absorption.', 0, 96, 1, 26, 'px'),
  ior: number('Transmission', 'Index of refraction', 'Refractive index relative to air. 1 leaves the transmitted ray straight.', 1, 2.4, .01, 1.48),
  distortion: number('Transmission', 'Distortion', 'Scales the transmitted ray displacement.', 0, 3, .01, 1.1),
  refractionWidth: number('Geometry', 'Refraction width', 'Width of the transition from the bevel to the optical center.', 0, 96, 1, 31, 'px'),
  curvature: number('Geometry', 'Curvature', 'Positive values magnify. Negative values minify.', -2, 2, .01, .4),
  centerRefraction: number('Transmission', 'Center refraction', 'Controls refraction across the central surface.', 0, 3, .01, 1),
  edgeRefraction: number('Transmission', 'Edge refraction', 'Controls the nonlinear bend near the glass edge.', 0, 3, .01, 1.1),
  edgeRadius: number('Geometry', 'Bevel radius', 'Radius of the optical shoulder. UI corner radii belong to the shape.', 0, 64, 1, 13, 'px'),
  edgeProfile: number('Geometry', 'Bevel profile', 'Changes the slope distribution through the optical shoulder.', .25, 4, .01, 1.15),
  frost: number('Surface', 'Frost', 'Scatters the transmitted scene through a matte surface.', 0, 1, .01, .02),
  blur: number('Surface', 'Blur', 'Adds defocus to the refracted scene in CSS pixels.', 0, 32, .25, 0, 'px'),
  saturation: number('Surface', 'Saturation', 'Adjusts saturation of light transmitted through the material.', 0, 2, .01, 1.02),
  contrast: number('Surface', 'Contrast', 'Adjusts the contrast of the transmitted image.', 0, 2, .01, 1),
  brightness: number('Surface', 'Brightness', 'Scales transmitted light intensity.', 0, 2, .01, 1),
  tint: { kind: 'color', group: 'Surface', label: 'Tint color', description: 'Color used for tint and wavelength-dependent absorption.', default: '#a7c7ec' } as ColorParameter,
  tintStrength: number('Surface', 'Tint strength', 'Mixes the tint into the transmitted image.', 0, 1, .01, 0),
  absorption: number('Surface', 'Absorption', 'Attenuates transmitted light over the optical path.', 0, 3, .01, .04),
  highlight: number('Lighting', 'Highlight intensity', 'Energy of the direct edge highlight lobes.', 0, 3, .01, .85),
  highlightWidth: number('Lighting', 'Highlight width', 'Controls how broad direct highlights appear.', .04, 1, .01, .28),
  reflection: number('Lighting', 'Environment reflection', 'Strength of the light reflected from the environment at curved edges.', 0, 2, .01, .42),
  internalReflection: number('Lighting', 'Internal reflection', 'Strength of the displaced secondary reflection through the bevel.', 0, 1, .01, .35),
  fresnel: number('Lighting', 'Fresnel', 'Scales the increase in reflectance at grazing angles.', 0, 2, .01, .8),
  aberration: number('Edge dispersion', 'Chromatic aberration', 'Adds lateral chromatic displacement along the transmitted normal.', 0, 7, .05, .32, 'px'),
  dispersion: number('Edge dispersion', 'Dispersion intensity', 'Changes the refractive index independently for each wavelength.', 0, 1, .01, .04),
  dispersionEnabled: number('Edge dispersion', 'Enable edge dispersion', '0 restores monochromatic transmission. 1 enables the RGB rays.', 0, 1, 1, 1),
  dispersionWidth: number('Edge dispersion', 'Dispersion width', 'Width of the chromatic zone measured inward from the silhouette.', 1, 96, 1, 23, 'px'),
  dispersionRed: number('Edge dispersion', 'Red offset', 'Signed offset for the red wavelength along the transmitted normal.', -2, 2, .01, -.72),
  dispersionGreen: number('Edge dispersion', 'Green offset', 'Signed offset for the green wavelength along the transmitted normal.', -2, 2, .01, 0),
  dispersionBlue: number('Edge dispersion', 'Blue offset', 'Signed offset for the blue wavelength along the transmitted normal.', -2, 2, .01, 1),
  dispersionFalloff: number('Edge dispersion', 'Falloff toward center', 'Higher values confine color separation to a narrower part of the edge zone.', .4, 4, .05, 1.35),
  dispersionThickness: number('Edge dispersion', 'Thickness influence', 'Mixes reference ray travel with the actual thickness of this material.', 0, 1, .01, .9),
  dispersionCurvature: number('Edge dispersion', 'Curvature influence', 'Scales the spectral strength with the lens curvature.', 0, 1, .01, .72),
  dispersionMaxShift: number('Edge dispersion', 'Maximum color shift', 'Limits the displacement of any color channel from the central ray.', 0, 24, .25, 8, 'px'),
  dispersionCenter: number('Edge dispersion', 'Center dispersion', 'Allows restrained dispersion outside the edge zone when nonzero.', 0, 1, .01, 0),
  roughness: number('Surface', 'Micro-roughness', 'Adds micro-normal variation and softens reflections.', 0, 1, .01, .04),
  innerShadow: number('Lighting', 'Inner shadow', 'Intensity of the dark bevel facing away from light.', 0, 1, .01, .17),
  outerShadow: number('Lighting', 'Outer shadow', 'Intensity of the short contact shadow outside the shape.', 0, 1, .01, .18),
  caustics: number('Lighting', 'Caustics', 'Strength of an approximate light concentration just outside the edge.', 0, 1, .01, .05),
  ripple: number('Motion', 'Surface ripple', 'Amplitude of the optional procedural ripple field.', 0, 1, .01, 0),
  elastic: number('Motion', 'Elastic response', 'Amount of surface deformation near the active pointer.', 0, 1, .01, 0),
  animationSpeed: number('Motion', 'Animation speed', 'Scales the time of procedural surface motion.', 0, 4, .01, 1),
  pointerResponse: number('Motion', 'Pointer response', 'How strongly the light responds to the active pointer.', 0, 1, .01, .22),
});

export type Material = { -readonly [Key in keyof typeof materialParameters]:
  (typeof materialParameters)[Key]['default'] };
export type MaterialInput = Partial<Material>;
export type MaterialKey = keyof Material;
const keys = Object.keys(materialParameters) as MaterialKey[];
const numericKeys = keys.filter((key): key is Exclude<MaterialKey, 'tint'> => key !== 'tint');
for (const parameter of Object.values(materialParameters)) Object.freeze(parameter);

export const defaultMaterial: Readonly<Material> = Object.freeze(Object.fromEntries(
  keys.map((key) => [key, materialParameters[key].default]),
) as Material);

export function resolveMaterial(patch: MaterialInput = {}, base: Readonly<Material> = defaultMaterial): Material {
  const resolved = { ...base };
  for (const key of numericKeys) {
    const value = patch[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const { min, max } = materialParameters[key];
    resolved[key] = Math.max(min, Math.min(max, value));
  }
  if (typeof patch.tint === 'string' && /^#[\da-f]{6}$/i.test(patch.tint)) {
    resolved.tint = patch.tint.toLowerCase();
  }
  return resolved;
}

export function hexToRgb(hex: string): [number, number, number] {
  const number = /^#[\da-f]{6}$/i.test(hex) ? Number.parseInt(hex.slice(1), 16) : 0xffffff;
  return [((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255];
}
