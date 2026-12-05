# Параметры материала

Коэффициенты валидируются и ограничиваются диапазоном при передаче в движок. Цвет задаётся строкой `#rrggbb`. Нулевое значение выключает соответствующий вклад, если его диапазон допускает ноль. Основные физические исключения — IOR 1 для отсутствия изгиба луча и насыщенность, контраст и яркость 1 для исходного изображения.

## Transmission

| Поле | По умолчанию | Диапазон | Шаг | Назначение |
|---|---:|---|---:|---|
| `opacity` | 1 | 0…1 | 0.01 | Blends the entire optical layer into the underlying scene. |
| `ior` | 1.48 | 1…2.4 | 0.01 | Refractive index relative to air. 1 leaves the transmitted ray straight. |
| `distortion` | 1.1 | 0…3 | 0.01 | Scales the transmitted ray displacement. |
| `centerRefraction` | 1 | 0…3 | 0.01 | Controls refraction across the central surface. |
| `edgeRefraction` | 1.1 | 0…3 | 0.01 | Controls the nonlinear bend near the glass edge. |

## Geometry

| Поле | По умолчанию | Диапазон | Шаг | Назначение |
|---|---:|---|---:|---|
| `thickness` | 26 | 0…96 px | 1 | Virtual glass depth used for ray travel and absorption. |
| `refractionWidth` | 31 | 0…96 px | 1 | Width of the transition from the bevel to the optical center. |
| `curvature` | 0.4 | -2…2 | 0.01 | Positive values magnify. Negative values minify. |
| `edgeRadius` | 13 | 0…64 px | 1 | Radius of the optical shoulder. UI corner radii belong to the shape. |
| `edgeProfile` | 1.15 | 0.25…4 | 0.01 | Changes the slope distribution through the optical shoulder. |

## Surface

| Поле | По умолчанию | Диапазон | Шаг | Назначение |
|---|---:|---|---:|---|
| `frost` | 0.02 | 0…1 | 0.01 | Scatters the transmitted scene through a matte surface. |
| `blur` | 0 | 0…32 px | 0.25 | Adds defocus to the refracted scene in CSS pixels. |
| `saturation` | 1.02 | 0…2 | 0.01 | Adjusts saturation of light transmitted through the material. |
| `contrast` | 1 | 0…2 | 0.01 | Adjusts the contrast of the transmitted image. |
| `brightness` | 1 | 0…2 | 0.01 | Scales transmitted light intensity. |
| `tint` | #a7c7ec | #rrggbb | — | Color used for tint and wavelength-dependent absorption. |
| `tintStrength` | 0 | 0…1 | 0.01 | Mixes the tint into the transmitted image. |
| `absorption` | 0.04 | 0…3 | 0.01 | Attenuates transmitted light over the optical path. |
| `roughness` | 0.04 | 0…1 | 0.01 | Adds micro-normal variation and softens reflections. |

## Lighting

| Поле | По умолчанию | Диапазон | Шаг | Назначение |
|---|---:|---|---:|---|
| `highlight` | 0.85 | 0…3 | 0.01 | Energy of the direct edge highlight lobes. |
| `highlightWidth` | 0.28 | 0.04…1 | 0.01 | Controls how broad direct highlights appear. |
| `reflection` | 0.42 | 0…2 | 0.01 | Strength of the light reflected from the environment at curved edges. |
| `internalReflection` | 0.35 | 0…1 | 0.01 | Strength of the displaced secondary reflection through the bevel. |
| `fresnel` | 0.8 | 0…2 | 0.01 | Scales the increase in reflectance at grazing angles. |
| `innerShadow` | 0.17 | 0…1 | 0.01 | Intensity of the dark bevel facing away from light. |
| `outerShadow` | 0.18 | 0…1 | 0.01 | Intensity of the short contact shadow outside the shape. |
| `caustics` | 0.05 | 0…1 | 0.01 | Strength of an approximate light concentration just outside the edge. |

## Edge dispersion

| Поле | По умолчанию | Диапазон | Шаг | Назначение |
|---|---:|---|---:|---|
| `aberration` | 0.32 | 0…7 px | 0.05 | Adds lateral chromatic displacement along the transmitted normal. |
| `dispersion` | 0.04 | 0…1 | 0.01 | Changes the refractive index independently for each wavelength. |
| `dispersionEnabled` | 1 | 0…1 | 1 | 0 restores monochromatic transmission. 1 enables the RGB rays. |
| `dispersionWidth` | 23 | 1…96 px | 1 | Width of the chromatic zone measured inward from the silhouette. |
| `dispersionRed` | -0.72 | -2…2 | 0.01 | Signed offset for the red wavelength along the transmitted normal. |
| `dispersionGreen` | 0 | -2…2 | 0.01 | Signed offset for the green wavelength along the transmitted normal. |
| `dispersionBlue` | 1 | -2…2 | 0.01 | Signed offset for the blue wavelength along the transmitted normal. |
| `dispersionFalloff` | 1.35 | 0.4…4 | 0.05 | Higher values confine color separation to a narrower part of the edge zone. |
| `dispersionThickness` | 0.9 | 0…1 | 0.01 | Mixes reference ray travel with the actual thickness of this material. |
| `dispersionCurvature` | 0.72 | 0…1 | 0.01 | Scales the spectral strength with the lens curvature. |
| `dispersionMaxShift` | 8 | 0…24 px | 0.25 | Limits the displacement of any color channel from the central ray. |
| `dispersionCenter` | 0 | 0…1 | 0.01 | Allows restrained dispersion outside the edge zone when nonzero. |

## Motion

| Поле | По умолчанию | Диапазон | Шаг | Назначение |
|---|---:|---|---:|---|
| `ripple` | 0 | 0…1 | 0.01 | Amplitude of the optional procedural ripple field. |
| `elastic` | 0 | 0…1 | 0.01 | Amount of surface deformation near the active pointer. |
| `animationSpeed` | 1 | 0…4 | 0.01 | Scales the time of procedural surface motion. |
| `pointerResponse` | 0.22 | 0…1 | 0.01 | How strongly the light responds to the active pointer. |

## Настройки рендера

| Поле | По умолчанию | Диапазон | Назначение |
|---|---:|---|---|
| `quality` | high | low, medium, high, ultra | Базовый масштаб, выборка для размытия, разрешение сложных SDF. |
| `resolutionScale` | 1 | 0.25…2 | Множитель размеров framebuffer с учётом DPR. |
| `textureScale` | 1 | 0.25…2 | Множитель длины стороны текстур сложных контуров. |
| `maxFPS` | 60 | 1…120 | Верхний предел кадров в реактивном цикле. Ручной вызов `render()` выполняется сразу. |
| `adaptive` | false | true, false | Плавно уменьшает разрешение при превышении бюджета кадра. |
| `animation` | true | true, false | Управляет временем шейдера, рябью и движением блика вслед за указателем. |

## Освещение

В каждой сцене поддерживаются четыре источника. `x` и `y` задаются в долях ширины и высоты, от −5 до 6. `z` задаёт высоту от 0.04 до 5, по умолчанию 0.5. `intensity` использует диапазон 0…4 с начальным значением 1. `softness` использует диапазон 0…1 с начальным значением 0.35. Цвет по умолчанию белый. В новой сцене без переданного массива движок создаёт два направленных источника.
