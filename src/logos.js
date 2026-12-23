// Team emblems for the menu: original drawings made for this game (not the teams' real logos), one 48 x 48 shield each.
// a = main mark, b = second mark, on a shield in the team's colour.
const ART = {
  ferrari: ['#e10600', '#ffd400', '<path fill="A" d="M25 8c2 6 9 9 9 17a10 10 0 0 1-20 0c0-4 2-7 5-9 0 3 1 5 3 6 1-5 0-9 3-14z"/><path fill="B" d="M24 22c1 3 4 5 4 8a4 4 0 0 1-8 0c0-3 3-4 4-8z"/>', '#141414'],
  mclaren: ['#ff8000', '#141414', '<path fill="A" d="M10 15h9l8 9-8 9h-9l8-9zM22 15h9l8 9-8 9h-9l8-9z"/>'],
  redbull: ['#16254f', '#ffc906', '<path fill="B" d="M9 11c0 8 4 10 9 10h12c5 0 9-2 9-10 4 9 0 15-7 16l-3 9-5 4-5-4-3-9C9 26 5 20 9 11z"/><path fill="A" d="M19 26l4 2-1 2-3-1zM29 26l-4 2 1 2 3-1z"/>', '#cc1e2b'],
  mercedes: ['#c4c9cc', '#0e0e0e', '<path fill="A" d="M24 8l11 14h-6v5H19v-5h-6z"/><path fill="B" d="M19 30h10v3H19zM21 35h6v3h-6z"/>', '#00857a'],
  aston: ['#00665e', '#cedc00', '<path fill="A" d="M35 10c1 14-3 23-15 23l-4 5-2-2 3-4C13 19 22 12 35 10z"/><path stroke="B" stroke-width="1.8" fill="none" d="M17 32c3-7 7-12 13-17"/>', '#003f3a'],
  alpine: ['#0b74d6', '#ffffff', '<path fill="A" d="M7 33l11-19 6 10 4-6 13 15z"/><path fill="B" d="M18 14l5 8-3 2-3-2-3 1z"/>', '#ff87bc'],
  williams: ['#0a35b8', '#ffffff', '<path fill="A" d="M24 8l13 14-13 17-13-17z"/><path fill="B" d="M24 13l8 9-8 11-8-11z"/><path fill="A" d="M24 18l4 4-4 6-4-6z"/>', '#64c4ff'],
  rb: ['#f2f4f8', '#1b3fd1', '<path fill="A" d="M27 7L13 26h9l-3 15 16-21h-9z"/>'],
  haas: ['#f5f5f5', '#e6002b', '<path fill="A" fill-rule="evenodd" d="M21 9h6l1 4 3 1 4-2 4 4-2 4 1 3 4 1v5l-4 1-1 3 2 3-4 4-4-2-3 1-1 3h-6l-1-3-3-1-4 2-4-4 2-3-1-3-4-1v-5l4-1 1-3-2-4 4-4 4 2 3-1zM24 19a7 7 0 1 0 0 14 7 7 0 0 0 0-14z" transform="translate(3.6 2) scale(.85)"/>'],
  audi: ['#b9bec2', '#151515', '<path fill="A" d="M24 8l13 7v15l-13 9-13-9V15z"/><path fill="B" d="M17 29a9 9 0 1 1 14 0l-2-2a6 6 0 1 0-10 0z"/><path stroke="B" stroke-width="2.4" stroke-linecap="round" d="M24 24l4-5"/>', '#f50537'],
  cadillac: ['#111214', '#e9e9e9', '<path fill="A" d="M9 15l8 7 7-12 7 12 8-7-3 17H12z"/><path fill="B" d="M12 34h24v3H12z"/>', '#c9a13b'],
};
export const CODES = { ferrari: 'FER', mclaren: 'MCL', redbull: 'RBR', mercedes: 'MER', aston: 'AMR', alpine: 'ALP', williams: 'WIL', rb: 'RB', haas: 'HAA', audi: 'AUD', cadillac: 'CAD' };
export function teamLogo(id) {
  const [bg, a, art, b = a] = ART[id];
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="${bg}" stroke="rgba(255,255,255,.55)" stroke-width="1.5" d="M5 3h38v23c0 10-8 16-19 20C13 42 5 36 5 26z"/>${art.replaceAll('"A"', `"${a}"`).replaceAll('"B"', `"${b}"`)}</svg>`;
}
