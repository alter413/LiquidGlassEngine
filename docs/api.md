# Публичный API

## Движок и сцена

`new LiquidGlassEngine(canvas, options?)` принимает существующий `HTMLCanvasElement`. Координаты задаются в CSS-пикселях от левого верхнего угла, ось Y направлена вниз. `rotation` задаётся в радианах вокруг центра объекта. По умолчанию `autoStart` и `observe` включены. `powerPreference` и `preserveDrawingBuffer` задают свойства WebGL-контекста при создании.

| API | Действие |
|---|---|
| `add({x,y,width,height,shape?,material?,rotation?,visible?})` | Добавляет слой и возвращает `GlassObject`. |
| `object.update(patch)`, `engine.update(object, patch)` | Частично обновляют размеры, положение, форму, материал и видимость. |
| `object.contains(x,y)`, `engine.hitTest(x,y)` | Проверяют контур, поворот и отверстия. `hitTest` возвращает верхний объект. |
| `object.remove()`, `engine.remove(object)`, `clear()` | Убирают слой или очищают сцену. |
| `bringToFront(object)`, `objects` | Меняют порядок или возвращают текущий снимок списка. |
| `setBackground(source)`, `refreshBackground()` | Заменяют подложку или повторно загружают изменившийся статический Canvas. `null` даёт прозрачную сцену. |
| `setLights(lights)` | До четырёх источников `point` и `directional`. У точечного источника `x,y` нормализованы по сцене, у направленного они задают вектор. `z` задаёт высоту, `color`, `intensity`, `softness` управляют цветом, яркостью и мягкостью. |
| `setPointer(x,y,active=true)` | Перемещает свет и деформацию вслед за указателем, если эти возможности включены. |
| `resize(width?,height?,dpr?)` | Автоматическое измерение Canvas или явные CSS-размер и DPR. |
| `setSettings(patch)` | Обновляет качество, масштабы, адаптацию, лимит FPS и флаг анимации. |
| `start()`, `stop()`, `invalidate()`, `render(time?)` | Управляют реактивной отрисовкой или ручными кадрами. Время ручного кадра задаётся в миллисекундах. |
| `stats`, `contextLost`, `gl` | Снимок статистики, состояние контекста и собственный WebGL-контекст Canvas. |
| `dispose()` | Останавливает кадры и удаляет внутренние GPU-ресурсы и слушатели. |

Canvas посылает `liquidglasscontextlost`, `liquidglasscontextrestored` и `liquidglasserror`. Ошибка рендеринга или загрузки доступна в `event.detail`. При восстановлении движок заново выделяет ресурсы и загружает сохранённый источник. Текстуру внешнего производителя после потери контекста создаёт её владелец.

## Источники фона

- `imageBackground(url, { fit, crossOrigin, signal })` загружает изображение. Для другого origin сервер должен разрешить CORS. Поддерживаются URL объектов и декодированные локальные изображения.
- `videoBackground(video, fit)` читает кадры из HTML-видео, в том числе из доступного потока. Приложение отвечает за запуск, паузу и освобождение видео.
- `mediaBackground(canvasOrImage, { fit, dynamic })` принимает Canvas, OffscreenCanvas, ImageBitmap и другие источники типов WebGL. Для Canvas с редкими обновлениями достаточно вызвать `refreshBackground()`; для постоянных обновлений используйте `dynamic: true`.
- `textureBackground(getTexture, { width, height, fit, flipY, dynamic })` читает текстуру **того же WebGL 2 контекста**. Обратный вызов получает этот контекст. Сторонние текстуры передаются через Canvas, ImageBitmap или копию пикселей. Движок не удаляет такие текстуры.
- `domBackground(element, { rasterize, fit, dynamic })` поддерживает Canvas, изображение, видео, самодостаточный inline SVG и совместимый растризатор приложения. Для динамического DOM приложение обновляет предоставленный Canvas или заново получает снимок.
- `captureDisplay(options)` использует пользовательский выбор источника через Screen Capture в доверенном контексте. Вызов должен исходить из действия пользователя. Вернувшийся `stop()` закрывает треки.

`fit` поддерживает `cover`, `contain`, `stretch`. Произвольные HTML-элементы, сторонние iframe и DRM-видео не предоставляют браузеру универсального API чтения пикселей. Предпочтительные альтернативы для приложения — общий Canvas, совместимый растризатор или отдельно переданная фоновая текстура. Захват экрана может включить собственный интерфейс повторно. [Документация Screen Capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)

## Геометрия

Встроенные типы `rectangle`, `circle`, `ellipse`, `capsule`, `squircle`, `polygon`, `bubble`, `svg`, `custom`, `union`, `subtract`, `morph`. Прямоугольник принимает `radius: [topLeft, topRight, bottomRight, bottomLeft]` в CSS-пикселях. Регулярный многоугольник принимает `sides` и `rotation` в градусах. `polygon.points` и `custom.contours` используют нормализованные координаты.

```js
const ring = {
  type: 'subtract',
  children: [
    { shape: { type: 'squircle', exponent: 4 } },
    { shape: { type: 'circle' }, rect: [.27, .27, .46, .46] },
  ],
};

const outline = {
  type: 'svg',
  viewBox: [0, 0, 100, 100],
  fillRule: 'evenodd',
  d: 'M50 2 L98 38 L80 97 L20 97 L2 38 Z M50 30 A 15 15 0 1 1 49.99 30 Z',
};
```

SVG-путь масштабируется по обеим осям в коробку объекта. У фигур `union` и `subtract` каждый дочерний `rect` задаёт нормализованные `[x,y,width,height]`. `smooth` сглаживает стык в CSS-пикселях. Задайте пользовательскую форму контуром либо SVG-путём. Для нового аналитического SDF расширьте тип `Shape`, `assertShape`, `makeShapeDistance` и при необходимости добавьте GPU-ветку в `getAnalyticShape` и `src/shaders.ts`. `distanceToShape`, `makeShapeDistance` и `compileShape` доступны отдельно.

## Пресеты, конфигурации и анимация

`defaultMaterial`, `materialParameters`, `resolveMaterial(patch, base?)`, `presets` и `getPreset(id)` доступны без Canvas. Чтобы добавить материал, достаточно создать объект с переопределениями. Для встроенной публикации добавьте запись в `src/presets.ts`.

`serializeConfig(scene)`, `parseConfig(json)` и `normalizeConfig(unknown)` проверяют версию, диапазоны, геометрию, освещение и ресурсоёмкость входных данных. Сцена версии 1 содержит `objects` и опциональные `settings`, `lights`, `background` (ID подложки) и `stage` (размер на момент сохранения). Пиксели, видео и внешние GL-текстуры сериализацией не переносятся.

`animateGlass(object, target, {duration, easing, signal, respectReducedMotion})` интерполирует положение, габариты, поворот, материал и SDF формы. Возвращает `cancel()`, `finish()`, `finished`. Новая анимация объекта прерывает предыдущую. Для объединения соседних объектов используйте высокоуровневую CSG-форму `union` с `smooth` и анимируйте переход формы. Процедурные `ripple` и `elastic` следуют настройке `animation`; переходы приложения можно отменить через handle или `AbortSignal`.

## Рендеринг и границы модели

Оптический профиль сочетает центральную кривизну и фаску SDF. Шейдер вычисляет нормаль, углы преломления, смещение выборки, отражение Френеля и поглощение по длине пути. Два framebuffer-слоя позволяют верхнему стеклу преломлять уже отрисованные нижние объекты. Ограничивающие прямоугольники сокращают область рисования. Аналитические формы обходятся без SDF-текстур. Растровые SDF кэшируются и имеют ограниченный размер кэша.

Модель работает в пространстве экрана. Реалистичная экструдированная стенка под перспективной камерой, произвольная глубина фоновой сцены, полноценные трассированные каустики и зеркальные отражения за пределами кадра требуют 3D-сцены. Здесь каустики — локальное приближение, а края за пределами подготовленной текстуры ограничены её рамками. При больших или тонких сложных контурах точность зависит от `quality` и `textureScale`. Морф сложных SDF может требовать повторной генерации поля и сильнее нагружать CPU, чем поворот или перенос.

WebGL 2 обязателен для этой реализации. Хост может оставить обычную вёрстку при отсутствии контекста. WebGPU, Electron, Tauri, Qt и Python не входят в пакет. Для будущих адаптеров материал, геометрия, конфигурация и поставщики фона отделены от JS-рендерера.

## Edge Chromatic Aberration

Модель берёт три преломлённых луча, рассчитанных по нормали поверхности. `dispersion` меняет IOR по каналам. `aberration` добавляет боковой сдвиг вдоль направления луча. `dispersionRed`, `dispersionGreen` и `dispersionBlue` задают независимые знаковые коэффициенты. `dispersionWidth` и `dispersionFalloff` задают полосу и затухание по расстоянию внутрь контура. `dispersionCenter` по умолчанию ноль. `dispersionThickness` и `dispersionCurvature` меняют вклад толщины и кривизны. Эффект выключается через `dispersionEnabled: 0`, также `dispersionMaxShift: 0` обнуляет сдвиг. Все прочие настройки материала продолжают действовать. [Khronos, wavelength-dependent refraction](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_dispersion)

## Liquid Metaballs

```js
const engine = new LiquidGlassEngine(canvas, {
  background,
  fusion: { mode: 'proximity', distance: 56, bridgeThickness: 30, viscosity: 0.6 },
});
const first = engine.add({ x: 90, y: 120, width: 120, height: 120,
  shape: { type: 'circle' }, fusionGroup: 'droplets', material: { thickness: 24 } });
const second = engine.add({ x: 222, y: 131, width: 130, height: 92,
  shape: { type: 'capsule' }, fusionGroup: 'droplets', material: { thickness: 32 } });

engine.setFusion({ mode: 'manual' });
engine.setFusionLink(first, second, true);
engine.setFusionLink(first, second, false);
```

`disabled` оставляет отдельные слои, `proximity` ищет близкие контуры внутри группы, `manual` использует явные парные связи. `fusionGroup: ''` исключает объект. Несколько связей образуют транзитивную компоненту до `MAX_FUSION_MEMBERS` (12). Если компонента достигла лимита, оставшиеся объекты продолжают рендериться отдельными телами или группами. Связь между далёкими телами не перемещает их автоматически. Для образования видимой перемычки контуры должны войти в область плавного объединения.

Полиномиальный smooth minimum строится в GLSL из аналитических примитивов и текстурных SDF. Свет, преломление, хроматика и тень вычисляются один раз по общей поверхности. При `materialMix: 1` свойства локально интерполируются весами объединения. При 0 весь слой использует материал верхнего объекта компоненты. При включённой анимации пружинная модель плавно меняет силу связи. При отключённой берётся её равновесное значение. Размер исходных объектов и их контуры не изменяются. Крупные перекрывающиеся группы рисуются по высшему слою участника. Для очень вогнутых фигур или раздельных островков автоматическая оценка расстояния приближённая. Ручная связь управляет такими случаями явно. [Wyvill et al., implicit blending](https://pages.cpsc.ucalgary.ca/~blob/ps/blobtree.pdf)

`engine.fusion` возвращает актуальные настройки, `engine.fusionLinks` возвращает действующие ручные связи, `object.fusionGroup` можно менять через `update`. В `SceneConfig` версии 1 добавлены необязательные `fusion`, `fusionGroup` у объектов и `fusionLinks` как пары индексов в `objects`. Предыдущие JSON без этих полей открываются в режиме Disabled. Пресеты с настройками слияния предоставляют `getPreset(id).fusion` для передачи в движок отдельно от `material`.

| Настройка | Влияние |
|---|---|
| `distance`, `attraction` | Дальность поиска контакта и скорость роста целевой силы связи при сближении. |
| `smoothness`, `bridgeThickness` | Радиус смешивания SDF и величина поперечного расширения перемычки. |
| `tension` | Стягивает перемычку и повышает частоту реакции поверхности. |
| `elasticity`, `viscosity`, `inertia` | Настраивают возврат, затухание и задержку движения контура. |
| `joinSpeed`, `splitSpeed` | Отдельные множители скорости пружины при сближении и удалении. |
| `oscillations` | Амплитуда затухающего изменения контура после разрыва. |
| `materialMix` | Доля локальной интерполяции материала общего стекла. |
