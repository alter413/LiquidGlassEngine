# Liquid Glass Engine

Liquid Glass Engine рисует преломляющее стекло поверх изображения, видео или Canvas. Слой WebGL 2 можно расположить под HTML-кнопкой, карточкой или панелью. Движок написан на TypeScript и работает без фреймворка и зависимостей времени исполнения.

Форма стекла задаётся примитивом, SVG-путём или пользовательским контуром. Фаска и кривизна смещают выборку фона даже при нулевом размытии. У краёв можно включить раздельное преломление RGB. Соседние фигуры одной группы могут соединяться в общую поверхность и преломлять фон за перемычкой.

## Попробовать Studio

Откройте автономный HTML из [GitHub Releases](https://github.com/alter413/LiquidGlassEngine/releases) в Google Chrome. Эта сборка работает с диска. Для запуска из исходников установите Node.js 20.19 или новее:

~~~sh
git clone https://github.com/alter413/LiquidGlassEngine.git
cd LiquidGlassEngine
npm ci
npm run dev
~~~

Страница доступна на [localhost:4173](http://127.0.0.1:4173/). В **Chromatic Optics** проведите краем стекла по белым буквам и сравните результат с выключенной дисперсией. В **Liquid Fusion** сдвиньте фигуры друг к другу и затем разведите их. Инспектор меняет материал и геометрию прямо на сцене. **Export JSON** сохраняет сцену, **Get code** показывает код подключения. **Compare reference** сравнивает результат с контрольными кадрами движка.

## Установка в приложение

Скачайте архив пакета со страницы релизов. Команда `npm pack` в клоне репозитория собирает тот же формат после установки зависимостей через `npm ci`.

~~~sh
npm install ./liquid-glass-engine-0.2.0.tgz
~~~

Добавьте на страницу `<canvas id="scene" style="width:100%;height:320px"></canvas>`. Замените путь к изображению в примере на источник фона вашего интерфейса.

~~~js
import { LiquidGlassEngine, imageBackground, getPreset } from 'liquid-glass-engine';

const canvas = document.querySelector('#scene');
const background = await imageBackground('/images/backdrop.webp');
const engine = new LiquidGlassEngine(canvas, { background });

const glass = engine.add({
  x: 32, y: 40, width: 240, height: 96,
  shape: { type: 'capsule' },
  material: { ...getPreset('classic').material, thickness: 32, blur: 0 },
});

glass.update({ x: 48, material: { dispersion: 0.18 } });
// При размонтировании вызовите engine.dispose().
~~~

Координаты и размеры задаются в CSS-пикселях относительно Canvas. Для страницы без сборщика есть `dist/liquid-glass.js` с ESM-экспортами и `dist/liquid-glass.global.js` с объектом `window.LiquidGlass`. Вызов `defineLiquidGlassElement()` регистрирует `<liquid-glass>` для одиночного элемента. У него есть атрибуты `src`, `preset` и `radius`. Дочерние элементы попадают в обычный HTML-слот.

## Как настраивать

| Параметр | Что меняет |
|---|---|
| `thickness`, `ior` | Длину пути луча внутри стекла и силу преломления. |
| `curvature`, `refractionWidth` | Кривизну центральной линзы и ширину перехода к фаске. Отрицательная кривизна даёт вогнутую линзу. |
| `frost`, `blur` | Рассеивание и размытие проходящего изображения. |
| `tint`, `tintStrength`, `absorption` | Цветовой фильтр и ослабление света в толще материала. |
| `reflection`, `fresnel`, `highlight` | Отражения и блики на поверхности, особенно под скользящим углом. |
| `dispersionEnabled`, `dispersion`, `dispersionWidth` | Выключатель, интенсивность и ширину зоны цветового расщепления. |
| `shape` | Силуэт. Поддерживаются радиусы по углам, SVG, отверстия, объединение, вычитание и морфинг. |

Начните с одного из 30 пресетов и передайте только изменившиеся поля в `glass.update()`. Для слияния у объектов должно быть совпадающее непустое `fusionGroup`. `engine.setFusion({ mode: 'proximity' })` соединяет их по мере сближения. Режим `manual` использует пары, заданные через `engine.setFusionLink(a, b, true)`. Значение `false` удаляет связь. [Все параметры материала](docs/materials.md) · [API, фигуры и слияние](docs/api.md)

## Как встраивать

Расположите Canvas под обычными HTML-элементами. Привязывайте стеклянную фигуру к прямоугольнику кнопки или карточки, вычитая начало координат Canvas. Используйте один экземпляр движка на сцену и обновляйте координаты после изменения раскладки. Текст, фокус и обработчики кликов остаются у HTML. [HTML-кнопка](examples/module.html) · [Web Component](examples/component.html)

В Canvas-приложении передайте отрисованный вами фон через `mediaBackground()`. В WebGL-приложении можно использовать `textureBackground()` для текстуры из того же контекста. Движок не считывает произвольные DOM-пиксели из-под Canvas. Для видео есть `videoBackground()`, для изображения с другого origin требуется CORS. [Источники фона](docs/api.md#источники-фона)

В Electron, Tauri и других WebView библиотека работает в веб-слое при наличии WebGL 2. Создавайте движок после появления Canvas и освобождайте его при закрытии окна или смене маршрута. [Руководство по интеграции](docs/integration.md)

## Сборка и тесты

| Команда | Результат |
|---|---|
| `npm run build` | JavaScript, декларации TypeScript и JSON-пресеты в `dist/`. |
| `npm run build:studio` | Статическая демонстрация в `dist-studio/`. |
| `node scripts/build-standalone.mjs` | Один HTML-файл со встроенными ресурсами после сборки Studio. |
| `npm run typecheck` | Проверка TypeScript. |
| `npm test` | Модульные тесты и проверки в установленном Google Chrome. |

[Визуальные проверки](docs/visual.md) · [Бенчмарк](docs/performance.md) · [Лицензия MIT](LICENSE)
