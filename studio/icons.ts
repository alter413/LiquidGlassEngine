const paths = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9h17m-17 6h17M9 3.5v17m6-17v17"/>',
  layout: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/>',
  gallery: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4m0-13.4-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
  moon: '<path d="M20.2 14.6A8.5 8.5 0 0 1 9.4 3.8 8.5 8.5 0 1 0 20.2 14.6Z"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2.5-13-3 16"/>',
  download: '<path d="M12 3.5v11m-4-4 4 4 4-4M4.5 16v3.5h15V16"/>',
  upload: '<path d="M12 15V4m-4 4 4-4 4 4M4.5 16v3.5h15V16"/>',
  compare: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 3v18M6.5 15.5l2-2m6.8-3.8 2.4-2.4m-2.4 6.2 2.4-2.4"/>',
  sliders: '<path d="M4 6h5m4 0h7M4 12h9m4 0h3M4 18h3m4 0h9"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
  reset: '<path d="M4.5 11a7.5 7.5 0 1 1 1.3 5.2m-1.3-9v4.3h4.2"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  trash: '<path d="M4.5 7h15m-4-3h-7v3m-2 0 1 13h9l1-13M10 10v7m4-7v7"/>',
  duplicate: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  text: '<path d="M5 7V5h14v2M12 5v14m-4 0h8"/>',
  maximize: '<path d="M4.5 9V4.5H9m6 0h4.5V9m0 6v4.5H15m-6 0H4.5V15"/>',
  move: '<path d="M12 2.5v19M2.5 12h19M9 5.5l3-3 3 3m-6 13 3 3 3-3m3.5-9.5 3 3-3 3m-13-6-3 3 3 3"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m4 17 4-3.5 3 2 4.5-5 4.5 4.5"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  play: '<path d="m8 4 12 8-12 8Z"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  prism: '<path d="m12 2 9 5.25v9.5L12 22l-9-5.25v-9.5L12 2Zm-9 5.25 9 5.25 9-5.25M12 12.5V22m-4.5-17.4 9 5.25v6.2"/>',
  focus: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v2m9 7h-2m-7 9v-2m-9-7h2"/>',
  star: '<path d="M12 2c.8 6.2 3.8 9.2 10 10-6.2.8-9.2 3.8-10 10C11.2 15.8 8.2 12.8 2 12 8.2 11.2 11.2 8.2 12 2Z"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  home: '<path d="m3.5 11 8.5-7 8.5 7M6 9.4v10.1h4v-5h4v5h4V9.4"/>',
  heart: '<path d="M20.5 8.5c0 3.3-3.7 6.6-8.5 10.5C7.2 15.1 3.5 11.8 3.5 8.5c0-2.3 1.7-4 4.1-4 1.8 0 3.4 1.1 4.4 2.6.9-1.5 2.5-2.6 4.4-2.6 2.4 0 4.1 1.7 4.1 4Z"/>',
  music: '<path d="M10 17V6l10-2v11M10 9l10-2"/><ellipse cx="7" cy="17" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8"/>',
  bluetooth: '<path d="m6 7 11 10-5 4V3l5 4L6 17"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.1 15.1 4.4 4.4"/>',
} as const;

export type Icon = keyof typeof paths;

export function icon(name: Icon): string {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
