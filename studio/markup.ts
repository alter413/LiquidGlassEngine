import { backdrops } from './backdrops.js';
import { icon, type Icon } from './icons.js';

const prismUrl = new URL('./assets/prism.svg', import.meta.url).href;

export function button(id: string, mark: Icon, label: string, classes = '', iconOnly = false) {
  const text = iconOnly ? '' : `<span>${label}</span>`;
  return `<button id="${id}" type="button" class="${iconOnly ? 'icon-button' : 'button'} ${classes}" aria-label="${label}" title="${label}">${icon(mark)}${text}</button>`;
}

export function appMarkup(): string {
  return `
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="#" aria-label="Liquid Glass Studio home">
          <img src="${prismUrl}" alt="" width="34" height="34">
          <span>Liquid Glass <span class="brand-studio">Studio</span></span>
        </a>
        <nav class="view-switch" aria-label="Primary">
          <a id="studio-link" class="button" href="#" aria-current="page">${icon('layout')}Studio</a>
          <a id="gallery-link" class="button" href="#gallery">${icon('gallery')}Gallery</a>
        </nav>
        <div class="header-tools tools">
          ${button('theme-toggle', 'sun', 'Switch to light theme', 'ghost', true)}
          <button id="open-code" class="button" type="button" aria-label="Get code" title="Get code">${icon('code')}<span class="header-code-label">Get code</span></button>
        </div>
      </div>
    </header>
    <main id="studio-view" class="workspace">
      <div class="page-heading">
        <div>
          <h1>Liquid Glass Studio</h1>
          <p>Shape, light, and refraction in real time.</p>
        </div>
        <div class="heading-actions">
          ${button('open-comparison', 'compare', 'Compare reference')}
          ${button('import-config', 'upload', 'Import', 'ghost')}
          ${button('export-config', 'download', 'Export JSON')}
        </div>
      </div>
      <div class="work-grid">
        <section class="stage-shell" aria-label="Scene">
          <header class="stage-toolbar">
            <div class="scene-heading">${icon('layout')}<select id="demo-scene" aria-label="Demo scene">
              <option value="studio">Studio</option><option value="fusion">Liquid Fusion</option><option value="chromatic">Chromatic Optics</option>
            </select></div>
            <div class="tools scene-toolbar-tools">
              ${button('toggle-grid', 'grid', 'Toggle test grid', 'ghost', true)}
              ${button('toggle-text', 'text', 'Toggle test text', 'ghost', true)}
              ${button('toggle-animation', 'pause', 'Pause animation', 'ghost', true)}
              <span class="toolbar-divider" aria-hidden="true"></span>
              ${button('add-object', 'plus', 'Add glass', 'primary')}
            </div>
          </header>
          <div class="stage" id="stage">
            <canvas id="scene-canvas" class="stage-canvas" tabindex="0" aria-label="Glass preview. Drag an object to move it. Use arrow keys when selected to move the object."></canvas>
            <div class="scene-selection selection-box" aria-hidden="true" id="scene-selection" hidden><i></i><i></i><i></i><i></i></div>
            <div class="scene-decor" aria-hidden="true" id="scene-labels"></div>
            <div class="stage-meta">
              <span><i class="scene-light"></i> <b id="renderer-name">WebGL 2</b></span>
              <span id="objects-count">3 objects</span>
            </div>
            <div class="stage-bottom">
              <kbd id="scene-tip">Drag to move · Shift + arrows to nudge faster</kbd>
              <span id="stage-stats">— FPS</span>
            </div>
            <p class="stage-notice" id="stage-notice" role="status" hidden></p>
          </div>
          <div class="background-strip">
            <div class="backdrop-heading"><h2>Backdrop</h2></div>
            <div class="background-list" role="group" aria-label="Backdrop selection">
              ${backdrops.map(({id, label}) => `<button class="background-choice" type="button" data-background="${id}" aria-pressed="${id === 'alpine'}"><span class="background-thumb" data-preview="${id}" aria-hidden="true"></span>${label}</button>`).join('')}
              <button id="upload-background" class="background-choice" type="button" aria-pressed="false" title="Upload an image or video"><span class="background-thumb" data-preview="custom" aria-hidden="true">${icon('plus')}</span>Upload</button>
            </div>
          </div>
        </section>
        <aside class="inspector" aria-label="Inspector">
          <header class="inspector-heading">
            <div>${icon('sliders')}<h2>Inspector</h2></div>
            ${button('reset-studio', 'reset', 'Reset', 'ghost')}
          </header>
          <div class="object-controls">
            <select id="object-select" aria-label="Selected object"></select>
            <div class="tools">
              ${button('duplicate-object', 'duplicate', 'Duplicate glass', 'ghost', true)}
              ${button('remove-object', 'trash', 'Remove glass', 'ghost danger', true)}
            </div>
          </div>
          <div class="inspector-tabs" role="tablist" aria-label="Inspector views">
            <button type="button" class="inspector-tab" id="tab-material" role="tab" aria-selected="true" aria-controls="inspector-material" data-tab="material">Material</button>
            <button type="button" class="inspector-tab" id="tab-geometry" role="tab" aria-selected="false" aria-controls="inspector-geometry" data-tab="geometry" tabindex="-1">Geometry</button>
            <button type="button" class="inspector-tab" id="tab-lighting" role="tab" aria-selected="false" aria-controls="inspector-lighting" data-tab="lighting" tabindex="-1">Lighting</button>
          </div>
          <div class="inspector-body" id="inspector-body">
            <section id="inspector-material" role="tabpanel" aria-labelledby="tab-material"></section>
            <section id="inspector-geometry" role="tabpanel" aria-labelledby="tab-geometry" hidden></section>
            <section id="inspector-lighting" role="tabpanel" aria-labelledby="tab-lighting" hidden></section>
          </div>
        </aside>
      </div>
      <footer class="studio-footer">
        <span>${icon('prism')} Liquid Glass Engine</span>
        <span id="stage-resolution">Live preview</span>
      </footer>
    </main>
    <main id="gallery-view" class="workspace" hidden>
      <div class="page-heading gallery-heading">
        <div><h1>Interface gallery</h1><p>Live examples of glass in controls and navigation.</p></div>
        <a class="button" href="#">${icon('layout')} Open Studio</a>
      </div>
      <div class="gallery-grid" id="gallery-grid"></div>
    </main>
    <dialog id="compare-dialog" class="modal" aria-labelledby="compare-title">
      <div class="modal-heading"><h2 id="compare-title">Reference comparison</h2>${button('close-comparison', 'close', 'Close comparison', 'ghost', true)}</div>
      <div class="modal-body">
        <div class="compare-options" id="compare-options" role="group" aria-label="Reference"></div>
        <div class="compare-row">
          <figure><figcaption id="comparison-reference-caption">Reference</figcaption><img class="compare-media" id="comparison-reference" alt="Reference"></figure>
          <figure><figcaption>Live WebGL render</figcaption><div class="compare-preview"><canvas class="compare-media" id="comparison-render"></canvas><div id="comparison-labels" aria-hidden="true"></div></div></figure>
        </div>
        <p class="comparison-note" id="comparison-note"></p>
        <div class="modal-actions">${button('apply-comparison', 'plus', 'Use reference material', 'primary')}</div>
      </div>
    </dialog>
    <dialog id="code-dialog" class="modal narrow" aria-labelledby="code-title">
      <div class="modal-heading"><h2 id="code-title">Integration code</h2>${button('close-code', 'close', 'Close code', 'ghost', true)}</div>
      <div class="modal-body">
        <p id="code-info">Use the current material in a standalone WebGL layer. Replace the image URL with your scene source.</p>
        <label class="long-field">Format<select id="code-format"><option value="esm">JavaScript module</option><option value="component">Web Component</option><option value="json">Scene JSON</option></select></label>
        <textarea id="code-output" class="code-block" aria-label="Generated integration code" readonly spellcheck="false"></textarea>
        <div class="modal-actions">${button('copy-code', 'duplicate', 'Copy code', 'primary')}${button('save-config', 'download', 'Save in browser')}${button('load-config', 'upload', 'Load saved scene')}</div>
      </div>
    </dialog>
    <input id="background-file" type="file" accept="image/*,video/*" hidden>
    <input id="config-file" type="file" accept=".json,application/json" hidden>
    <div id="toast" class="toast" role="status" hidden></div>
  `;
}
