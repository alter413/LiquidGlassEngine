import { writeFile } from 'node:fs/promises';
import { materialParameters } from '../src/material.ts';

const lines = [
  '# Параметры материала',
  '',
  'Коэффициенты валидируются и ограничиваются диапазоном при передаче в движок. Цвет задаётся строкой `#rrggbb`. Нулевое значение выключает соответствующий вклад, если его диапазон допускает ноль. Основные физические исключения — IOR 1 для отсутствия изгиба луча и насыщенность, контраст и яркость 1 для исходного изображения.',
  '',
  ...Object.entries(Object.groupBy(Object.entries(materialParameters), ([, parameter]) => parameter.group)).flatMap(([group, entries]) => [
    '## ' + group,
    '',
    '| Поле | По умолчанию | Диапазон | Шаг | Назначение |',
    '|---|---:|---|---:|---|',
    ...entries.map(([key, parameter]) => {
      const range = parameter.kind === 'number' ? `${parameter.min}…${parameter.max}${parameter.unit ? ' ' + parameter.unit : ''}` : '#rrggbb';
      return `| \`${key}\` | ${parameter.default} | ${range} | ${parameter.kind === 'number' ? parameter.step : '—'} | ${parameter.description} |`;
    }),
    '',
  ]),
  '## Настройки рендера',
  '',
  '| Поле | По умолчанию | Диапазон | Назначение |',
  '|---|---:|---|---|',
  '| `quality` | high | low, medium, high, ultra | Базовый масштаб, выборка для размытия, разрешение сложных SDF. |',
  '| `resolutionScale` | 1 | 0.25…2 | Множитель размеров framebuffer с учётом DPR. |',
  '| `textureScale` | 1 | 0.25…2 | Множитель длины стороны текстур сложных контуров. |',
  '| `maxFPS` | 60 | 1…120 | Верхний предел кадров в реактивном цикле. Ручной вызов `render()` выполняется сразу. |',
  '| `adaptive` | false | true, false | Плавно уменьшает разрешение при превышении бюджета кадра. |',
  '| `animation` | true | true, false | Управляет временем шейдера, рябью и движением блика вслед за указателем. |',
  '',
  '## Освещение',
  '',
  'В каждой сцене поддерживаются четыре источника. `x` и `y` задаются в долях ширины и высоты, от −5 до 6. `z` задаёт высоту от 0.04 до 5, по умолчанию 0.5. `intensity` использует диапазон 0…4 с начальным значением 1. `softness` использует диапазон 0…1 с начальным значением 0.35. Цвет по умолчанию белый. В новой сцене без переданного массива движок создаёт два направленных источника.',
  '',
];
await writeFile('docs/materials.md', lines.join(String.fromCharCode(10)));
