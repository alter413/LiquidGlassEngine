import { resolveMaterial } from './material.js';
import type { Material, MaterialInput } from './material.js';
import type { FusionSettings } from './fusion.js';

export interface Preset {
  id: string;
  name: string;
  description: string;
  material: Readonly<Material>;
  reference?: number;
  fusion?: Readonly<Partial<FusionSettings>>;
}

function preset(id: string, name: string, description: string, material: MaterialInput, reference?: number,
  fusion?: Partial<FusionSettings>): Readonly<Preset> {
  return Object.freeze({ id, name, description, material: Object.freeze(resolveMaterial(material)), reference,
    ...(fusion ? { fusion: Object.freeze(fusion) } : {}) });
}

export const presets: readonly Readonly<Preset>[] = Object.freeze([
  preset('classic', 'Classic Liquid Glass', 'Clear center, rounded shoulder, and restrained grazing reflections.', {}),
  preset('crystal', 'Crystal Clear', 'Sharp transmission and a narrow, high-contrast polished edge.', {
    thickness: 20, curvature: .3, refractionWidth: 18, edgeRadius: 8, edgeProfile: .88, frost: 0, roughness: .004, absorption: 0, reflection: .62, highlight: 1.15, highlightWidth: .16, aberration: .24,
  }),
  preset('frosted', 'Frosted Glass', 'Broad scattering with a softly illuminated bevel.', {
    thickness: 15, distortion: .73, frost: .7, blur: 14, roughness: .36, tintStrength: .045, saturation: .88, curvature: .14, highlightWidth: .5, reflection: .23, innerShadow: .12,
  }),
  preset('thick', 'Thick Optical Glass', 'Deep ray travel, a wide bevel, and a visible internal reflection.', {
    thickness: 55, ior: 1.62, distortion: 1.25, refractionWidth: 45, edgeRadius: 26, curvature: .35, reflection: .95, innerShadow: .28, aberration: .65, dispersion: .075, caustics: .18,
  }),
  preset('thin', 'Thin Glass', 'A shallow slab with limited displacement and a fine rim.', {
    thickness: 6, ior: 1.43, curvature: .06, edgeRadius: 3, refractionWidth: 10, edgeRefraction: .62, reflection: .22, highlight: .54, highlightWidth: .12, outerShadow: .09, caustics: 0,
  }),
  preset('water', 'Water Glass', 'Low-index transmission through a moving, soft liquid surface.', {
    thickness: 29, ior: 1.333, distortion: 1.45, curvature: .57, refractionWidth: 42, frost: 0, ripple: .3, elastic: .32, roughness: .024, reflection: .52, aberration: .12, dispersion: .02,
  }),
  preset('soft', 'Soft Glass', 'A long optical transition with diffuse highlights and mild defocus.', {
    thickness: 18, curvature: .25, refractionWidth: 47, edgeRadius: 27, edgeProfile: 1.85, frost: .26, blur: 3.5, roughness: .27, highlight: .57, highlightWidth: .66, outerShadow: .09, aberration: .05,
  }),
  preset('dark', 'Dark Glass', 'Absorbing, cool smoke glass with a crisp specular rim.', {
    thickness: 36, ior: 1.54, tint: '#243760', tintStrength: .15, absorption: .78, brightness: .91, saturation: .78, frost: .12, reflection: .67, highlight: .92, highlightWidth: .19, innerShadow: .29,
  }),
  preset('bright', 'Bright Glass', 'A strongly lit bevel and neutral transmission in a low-key scene.', {
    thickness: 20, edgeRadius: 15, curvature: .28, brightness: 1.12, fresnel: 1.38, highlight: 1.42, highlightWidth: .36, reflection: .38, frost: .04, absorption: 0, outerShadow: .12,
  }),
  preset('convex', 'Convex Lens', 'Strong magnification across the center with a polished shoulder.', {
    thickness: 41, ior: 1.53, curvature: 1.46, centerRefraction: 1.33, refractionWidth: 35, edgeRadius: 18, edgeRefraction: .82, reflection: .53, frost: 0, roughness: .01, aberration: .48,
  }),
  preset('concave', 'Concave Lens', 'Negative surface curvature shrinks the central image.', {
    thickness: 38, ior: 1.57, curvature: -1.32, centerRefraction: 1.27, edgeRefraction: .85, refractionWidth: 28, edgeRadius: 12, frost: 0, reflection: .58, aberration: .44,
  }),
  preset('iridescent', 'Iridescent Glass', 'Controlled spectral separation concentrated at the optical shoulder.', {
    thickness: 33, ior: 1.61, distortion: 1.18, aberration: 2.45, dispersion: .34, edgeRadius: 16, refractionWidth: 32, roughness: .06, saturation: 1.12, reflection: .68, highlight: .84,
  }),
  preset('minimal', 'Minimal Glass', 'Subtle edge bending and modest reflectance for compact controls.', {
    thickness: 10, curvature: .1, distortion: .6, ior: 1.41, refractionWidth: 12, edgeRadius: 5, frost: 0, reflection: .16, fresnel: .42, highlight: .4, aberration: 0, dispersion: 0, caustics: 0,
  }),
  preset('heavy', 'Heavy Crystal', 'Dense, steep crystal with concentrated reflections and pronounced ray bending.', {
    thickness: 72, ior: 1.78, distortion: 1.38, edgeRadius: 22, edgeProfile: .72, refractionWidth: 49, curvature: .56, reflection: 1.3, fresnel: 1.25, highlight: 1.33, innerShadow: .36, outerShadow: .31, aberration: .9, caustics: .29,
  }),
  preset('adaptive', 'Adaptive Glass', 'Moderate optical depth with grazing reflections that follow the pointer.', {
    thickness: 23, refractionWidth: 26, edgeRadius: 11, frost: .11, blur: 1.5, highlight: .97, reflection: .46, fresnel: .94, pointerResponse: .72, elastic: .18,
  }),
  preset('reference-1', '01 · Frosted Bubble', 'Icy blue matte transmission, a slim gleaming edge, and diffuse shadows.', {
    thickness: 18, ior: 1.46, curvature: .15, refractionWidth: 23, edgeRadius: 8, edgeProfile: .85, frost: .7, blur: 17.5, tint: '#cde3ff', tintStrength: .026, brightness: 1.025, roughness: .2, reflection: .37, fresnel: 1.05, highlight: 1.07, highlightWidth: .18, innerShadow: .11, outerShadow: .16, aberration: .12,
  }, 1),
  preset('reference-2', '02 · Steel Blue Controls', 'Gray-blue transmission and compact polished rim highlights.', {
    thickness: 12, ior: 1.45, curvature: .13, distortion: .9, refractionWidth: 15, edgeRadius: 6, frost: .24, blur: 2.8, tint: '#728ca6', tintStrength: .065, reflection: .35, fresnel: .96, highlight: .92, highlightWidth: .28, roughness: .11, outerShadow: .25, aberration: .08,
  }, 2),
  preset('reference-3', '03 · Spectral Crystal', 'A clear face with a thin, bright spectral bead over bright colors.', {
    thickness: 30, ior: 1.65, distortion: 1.16, curvature: .26, edgeRadius: 12, refractionWidth: 20, edgeProfile: .78, fresnel: 1.15, reflection: .81, highlight: 1.3, highlightWidth: .21, aberration: 1.47, dispersion: .23, roughness: .016, frost: 0, outerShadow: .12,
  }, 3),
  preset('reference-4', '04 · Landscape Lens', 'Deep circular lens that shifts the skyline and keeps the central image clear.', {
    thickness: 28, ior: 1.52, distortion: .96, curvature: .82, centerRefraction: 1.07, edgeRadius: 9, refractionWidth: 18, edgeRefraction: .65, frost: 0, reflection: .79, fresnel: 1.2, highlight: 1.13, highlightWidth: .23, innerShadow: .2, outerShadow: .21,
  }, 4),
  preset('reference-5', '05 · Satin Control Set', 'Mild scattering with a broader bottom light and smooth edges.', {
    thickness: 17, ior: 1.46, distortion: .76, curvature: .18, refractionWidth: 22, edgeRadius: 12, edgeProfile: 1.32, frost: .27, blur: 4.25, roughness: .16, tint: '#acbed3', tintStrength: .035, reflection: .34, fresnel: 1, highlight: 1.07, highlightWidth: .44, outerShadow: .29, aberration: 0,
  }, 5),
  preset('reference-6', '06 · Macro Crystal', 'Thick polished glass with separated layers of edge light.', {
    thickness: 61, ior: 1.66, distortion: 1.26, curvature: .23, edgeRefraction: 1.24, refractionWidth: 38, edgeRadius: 21, edgeProfile: .7, frost: 0, roughness: .017, reflection: 1.19, highlight: 1.46, highlightWidth: .25, fresnel: 1.28, innerShadow: .29, aberration: .58, dispersion: .08, caustics: .16,
  }, 6),
  preset('reference-7', '07 · Saturated Timer', 'Narrow dark rim over warm transmission and a cool, polychromatic background.', {
    thickness: 27, ior: 1.55, distortion: 1.18, curvature: .46, edgeRadius: 9, refractionWidth: 21, edgeProfile: .88, frost: .28, blur: 4.5, roughness: .14, tint: '#50578b', tintStrength: .025, absorption: .17, saturation: 1.13, contrast: 1.08, reflection: .66, highlight: .63, highlightWidth: .12, fresnel: .85, innerShadow: .33, aberration: .54, dispersion: .072,
  }, 7),
  preset('subtle-edge-dispersion', 'Subtle Edge Dispersion', 'Narrow wavelength separation around sharp lettering.', {
    thickness: 24, aberration: .58, dispersion: .13, dispersionWidth: 17, dispersionMaxShift: 2.4, frost: 0, blur: 0,
  }),
  preset('crystal-dispersion', 'Crystal Dispersion', 'Thick, clear glass with a focused cyan and warm spectral split.', {
    thickness: 39, ior: 1.59, edgeRefraction: 1.2, curvature: .3, blur: 0, frost: 0, aberration: 1.05,
    dispersion: .26, dispersionWidth: 24, dispersionMaxShift: 4.3, dispersionFalloff: 1.55,
  }),
  preset('water-droplets', 'Water Droplets', 'Low-index droplets that meet quickly and recoil softly.', {
    ior: 1.333, thickness: 27, curvature: .76, frost: 0, distortion: 1.25, reflection: .54, dispersion: .08,
  }, undefined, { mode: 'proximity', distance: 45, bridgeThickness: 26, tension: 1.35, joinSpeed: 2, splitSpeed: 1.65 }),
  preset('liquid-mercury', 'Liquid Mercury', 'A dark, reflective liquid with a weighty neck.', {
    ior: 1.82, thickness: 49, curvature: .36, reflection: 1.52, highlight: 1.7, tint: '#bec7d6', tintStrength: .19, absorption: .39,
  }, undefined, { mode: 'proximity', distance: 39, bridgeThickness: 36, inertia: 1.3, tension: 1.5, viscosity: .85 }),
  preset('elastic-glass', 'Elastic Glass', 'A resilient clear neck with visible damped rebound.', {
    thickness: 34, ior: 1.45, curvature: .88, reflection: .75, elastic: .17, dispersion: .11,
  }, undefined, { mode: 'proximity', elasticity: .93, tension: .66, viscosity: .16, inertia: .7, oscillations: .9, splitSpeed: 1.3 }),
  preset('soft-fusion', 'Soft Fusion', 'A broad, gently frosted junction.', {
    thickness: 22, curvature: .13, absorption: .09, frost: .21, blur: 2.2, edgeProfile: 1.53, reflection: .47,
  }, undefined, { mode: 'proximity', smoothness: 1.27, bridgeThickness: 32, viscosity: .63, joinSpeed: 1.06, tension: .36 }),
  preset('viscous-glass', 'Viscous Glass', 'Slow flow and a lingering, narrow stretch on release.', {
    thickness: 36, ior: 1.53, curvature: .26, tint: '#e9c69e', tintStrength: .15, reflection: .61, edgeProfile: 1.6,
  }, undefined, { mode: 'proximity', viscosity: 1.65, joinSpeed: .86, splitSpeed: .46, inertia: .96, bridgeThickness: 23, oscillations: 0 }),
  preset('magnetic-glass', 'Magnetic Glass', 'Long-range contact with a faster approach and strong pull.', {
    thickness: 39, ior: 1.57, curvature: .62, edgeProfile: .9, fresnel: 1.1, dispersion: .16,
  }, undefined, { mode: 'proximity', distance: 96, attraction: 1.76, bridgeThickness: 34, tension: .8, joinSpeed: 2.55, splitSpeed: 1.55 }),
]);

const byId = new Map(presets.map((entry) => [entry.id, entry]));

export function getPreset(id: string): Readonly<Preset> | undefined {
  return byId.get(id);
}
