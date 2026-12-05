import { getPreset, type SceneConfig } from '../src/index.js';

export function demoScene(kind: 'fusion' | 'chromatic', width: number, height: number): SceneConfig {
  const stage = { width, height };
  if (kind === 'chromatic') {
    const w = width * .59, h = Math.min(height * .32, 158);
    return { version: 1, scene: kind, stage, background: 'chromatic', objects: [
      { x: width * .205, y: height * .32, width: w, height: h, shape: { type: 'capsule' },
        material: getPreset('crystal-dispersion')!.material },
    ] };
  }
  const size = Math.min(width * .218, height * .43);
  const primary = Math.min(width - size * 3.2, width * .19);
  const top = height * .265;
  const fusionGroup = 'droplets';
  return {
    version: 1, scene: kind, stage, background: 'grid', fusion: getPreset('water-droplets')!.fusion,
    objects: [
      { x: primary, y: top, width: size, height: size, shape: { type: 'circle' }, fusionGroup,
        material: getPreset('water-droplets')!.material },
      { x: primary + size * .96 + 10, y: top + size * .16, width: size * 1.05, height: size * .69,
        shape: { type: 'capsule' }, fusionGroup, material: getPreset('subtle-edge-dispersion')!.material },
      { x: width * .68, y: height * .58, width: size * .87, height: size * .77, rotation: Math.PI / 14,
        shape: { type: 'rectangle', radius: size * .24 }, fusionGroup, material: getPreset('elastic-glass')!.material },
    ],
  };
}
