// The teams' own logos for the menu (assets/logos), cut down to the emblem so they can be read on a small button.
// They are the teams' trademarks; sources in the README. TILE: the few that need another background than white.
const TILE = { redbull: '#0b1f3f', alpine: '#0b3fa8' };
export const CODES = { ferrari: 'FER', mclaren: 'MCL', redbull: 'RBR', mercedes: 'MER', aston: 'AMR', alpine: 'ALP', williams: 'WIL', rb: 'RB', haas: 'HAA', audi: 'AUD', cadillac: 'CAD' };
export const teamLogo = id => `<span class="logo" style="background:${TILE[id] || '#fff'}"><img src="./assets/logos/${id}.webp" alt=""></span>`;
