import { writeFile } from 'node:fs/promises';
import { materialParameters } from '../src/material.ts';

const code = value => String.fromCharCode(96) + value + String.fromCharCode(96);

const lines = [
  '# Material parameters',
  '',
  'The engine clamps numeric values to the ranges below. Supply colors as `#rrggbb`. For a neutral color adjustment, set saturation, contrast, and brightness to 1. An IOR of 1 represents the same index as the surrounding air. A zero value removes the contribution of effects such as blur, reflection, and dispersion.',
  '',
  ...Object.entries(Object.groupBy(Object.entries(materialParameters), ([, parameter]) => parameter.group)).flatMap(([group, entries]) => [
    '## ' + group,
    '',
    '| Field | Default | Range | Step | Effect |',
    '|---|---:|---|---:|---|',
    ...entries.map(([key, parameter]) => {
      const numeric = parameter.kind === 'number';
      const range = numeric ? [parameter.min + '–' + parameter.max, parameter.unit].filter(Boolean).join(' ') : '#rrggbb';
      return '| ' + [code(key), parameter.default, range, numeric ? parameter.step : '—', parameter.description].join(' | ') + ' |';
    }),
    '',
  ]),
  '## Render settings',
  '',
  '| Field | Default | Range | Effect |',
  '|---|---:|---|---|',
  '| `quality` | high | low, medium, high, ultra | Sets the base render scale, blur sampling, and rasterized SDF resolution. |',
  '| `resolutionScale` | 1 | 0.25–2 | Scales the framebuffer dimensions after accounting for device pixel ratio. |',
  '| `textureScale` | 1 | 0.25–2 | Scales the texture dimensions for complex contours. |',
  '| `maxFPS` | 60 | 1–120 | Caps automatic rendering. Explicit `render()` calls run immediately. |',
  '| `adaptive` | false | true, false | Lowers the render scale when sustained frame times exceed the budget. |',
  '| `animation` | true | true, false | Controls shader time, ripples, and pointer-driven highlight motion. |',
  '',
  '## Lighting',
  '',
  'A scene supports up to four lights. For point lights, `x` and `y` are fractions of the scene dimensions. For directional lights, they define a direction vector. Components are clamped to −5 through 6. `z` sets elevation from 0.04 to 5 and defaults to 0.5. `intensity` ranges from 0 to 4 and defaults to 1. `softness` ranges from 0 to 1 and defaults to 0.35. Lights are white by default. The engine supplies two lights when no array is passed.',
  '',
  'See the [fusion settings](api.md#liquid-metaballs) for controls that apply to groups of objects.',
  '',
];
await writeFile('docs/materials.md', lines.join(String.fromCharCode(10)));
