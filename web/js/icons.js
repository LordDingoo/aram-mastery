// Ikoner til achievements (24x24, tegnet med currentColor så de følger tilstanden).
const ACH_ICONS = {
  blade: '<path d="M19 3l-9.5 9.5M19 3h-4M19 3v4"/><path d="M8 11l5 5M6.5 14.5l3 3M4 20l3.5-3.5"/>',
  penta: '<path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.6-5.3 3.6-8.3 1.6 1.5 2.1 3 2.1 4.4 1-1 1.6-2.5 1.5-4.4 3 2.2 5.8 5.2 5.8 8.6 0 3.4-2.6 5.9-6.5 5.9z"/><path d="M12 21c-1.6 0-2.7-1.1-2.7-2.6 0-1.6 1.4-2.6 2.7-4.2 1.3 1.6 2.7 2.6 2.7 4.2 0 1.5-1.1 2.6-2.7 2.6z"/>',
  phoenix: '<path d="M12 20v-6"/><path d="M12 14c-2-4-6-5-9-4 2 1 3 3 3 5 2-1 4-1 6-1z"/><path d="M12 14c2-4 6-5 9-4-2 1-3 3-3 5-2-1-4-1-6-1z"/><circle cx="12" cy="7" r="2.2"/><path d="M12 4.8l1-2"/>',
  burst: '<path d="M12 2l1.8 5.2L19 5l-2.2 5.2L22 12l-5.2 1.8L19 19l-5.2-2.2L12 22l-1.8-5.2L5 19l2.2-5.2L2 12l5.2-1.8L5 5l5.2 2.2z"/>',
  cards: '<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3.5h9a2 2 0 0 1 2 2V18"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3l3 18 3-18"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>',
  bridge: '<path d="M2 17h20M4 17v-4M20 17v-4M2 13h20"/><path d="M6 13a6 6 0 0 1 12 0"/>',
  bridge2: '<path d="M2 17h20M2 13h20M3 17v-4M12 17v-4M21 17v-4"/><path d="M3.5 13a4 4 0 0 1 8 0M12.5 13a4 4 0 0 1 8 0"/>',
  bridge3: '<path d="M2 17h20M2 13h20M2 17v-4M8.7 17v-4M15.3 17v-4M22 17v-4"/><path d="M2.5 13a3 3 0 0 1 6 0M9.2 13a3 3 0 0 1 6 0M15.8 13a3 3 0 0 1 6 0"/><path d="M12 8V4"/>',
  laurel: '<path d="M8 20c-3-3-4.5-7-3.5-12M16 20c3-3 4.5-7 3.5-12"/><path d="M5 11c1.5.2 2.6 1 3 2.3M4.6 7.5c1.5 0 2.7.7 3.2 2M19 11c-1.5.2-2.6 1-3 2.3M19.4 7.5c-1.5 0-2.7.7-3.2 2"/><path d="M12 6.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L8.8 8.8l2.2-.3z"/>',
  laurel2: '<path d="M8 20c-3-3-4.5-7-3.5-12M16 20c3-3 4.5-7 3.5-12"/><path d="M5 11c1.5.2 2.6 1 3 2.3M19 11c-1.5.2-2.6 1-3 2.3"/><path d="M9.5 6l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.5.8.3-1.7L7.1 7.8l1.7-.2zM14.5 6l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.5.8.3-1.7-1.2-1.2 1.7-.2z"/>',
  stars: '<path d="M12 3l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 11.2 8.8 12.9l.6-3.6L6.8 6.8l3.6-.5zM6 13l1 2 2.2.3-1.6 1.6.4 2.1L6 18l-2 1 .4-2.1L2.8 15.3 5 15zM18 13l1 2 2.2.3-1.6 1.6.4 2.1L18 18l-2 1 .4-2.1-1.6-1.6L17 15z"/>',
};

function achIcon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ACH_ICONS[name] || ACH_ICONS.stars}</svg>`;
}
