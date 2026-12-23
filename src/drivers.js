// Driver line-up: the 2026 grid, two drivers per team, each with their own race number (num). The player picks one of the two; the other teams race with
// their first driver. helmet = [base, stripe, visor trim] (simple colours, not the real helmet designs).
export const DRIVERS = {
  ferrari: [
    { first: 'Charles', last: 'Leclerc', code: 'LEC', num: 16, nat: 'MON', helmet: ['#e10600', '#ffffff', '#1d3f9a'] },
    { first: 'Lewis', last: 'Hamilton', code: 'HAM', num: 44, nat: 'GBR', helmet: ['#f4d000', '#6b2fbf', '#111111'] },
  ],
  mclaren: [
    { first: 'Lando', last: 'Norris', code: 'NOR', num: 1, nat: 'GBR', helmet: ['#d7ff3c', '#111111', '#3ab8ff'] },
    { first: 'Oscar', last: 'Piastri', code: 'PIA', num: 81, nat: 'AUS', helmet: ['#ff8000', '#0b1f4a', '#ffffff'] },
  ],
  redbull: [
    { first: 'Max', last: 'Verstappen', code: 'VER', num: 3, nat: 'NED', helmet: ['#ff6a00', '#16254f', '#ffffff'] },
    { first: 'Isack', last: 'Hadjar', code: 'HAD', num: 6, nat: 'FRA', helmet: ['#ffffff', '#1d3f9a', '#e10600'] },
  ],
  mercedes: [
    { first: 'George', last: 'Russell', code: 'RUS', num: 63, nat: 'GBR', helmet: ['#c4c9cc', '#00d7b6', '#111111'] },
    { first: 'Kimi', last: 'Antonelli', code: 'ANT', num: 12, nat: 'ITA', helmet: ['#0e0e0e', '#00a84f', '#ffffff'] },
  ],
  aston: [
    { first: 'Fernando', last: 'Alonso', code: 'ALO', num: 14, nat: 'ESP', helmet: ['#1d3f9a', '#ffd400', '#c8102e'] },
    { first: 'Lance', last: 'Stroll', code: 'STR', num: 18, nat: 'CAN', helmet: ['#ffffff', '#d52b1e', '#00665e'] },
  ],
  alpine: [
    { first: 'Pierre', last: 'Gasly', code: 'GAS', num: 10, nat: 'FRA', helmet: ['#0b74d6', '#ffffff', '#ff87bc'] },
    { first: 'Franco', last: 'Colapinto', code: 'COL', num: 43, nat: 'ARG', helmet: ['#74acdf', '#ffffff', '#f6b40e'] },
  ],
  williams: [
    { first: 'Alex', last: 'Albon', code: 'ALB', num: 23, nat: 'THA', helmet: ['#0a35b8', '#ffffff', '#e10600'] },
    { first: 'Carlos', last: 'Sainz', code: 'SAI', num: 55, nat: 'ESP', helmet: ['#c8102e', '#ffd400', '#0a35b8'] },
  ],
  rb: [
    { first: 'Liam', last: 'Lawson', code: 'LAW', num: 30, nat: 'NZL', helmet: ['#111111', '#ffffff', '#1b3fd1'] },
    { first: 'Arvid', last: 'Lindblad', code: 'LIN', num: 41, nat: 'GBR', helmet: ['#1b3fd1', '#f2f4f8', '#e2062c'] },
  ],
  haas: [
    { first: 'Oliver', last: 'Bearman', code: 'BEA', num: 87, nat: 'GBR', helmet: ['#ffffff', '#e6002b', '#00205b'] },
    { first: 'Esteban', last: 'Ocon', code: 'OCO', num: 31, nat: 'FRA', helmet: ['#101010', '#e6002b', '#f5f5f5'] },
  ],
  audi: [
    { first: 'Nico', last: 'Hülkenberg', code: 'HUL', num: 27, nat: 'GER', helmet: ['#b9bec2', '#f50537', '#151515'] },
    { first: 'Gabriel', last: 'Bortoleto', code: 'BOR', num: 5, nat: 'BRA', helmet: ['#ffd400', '#00a84f', '#1d3f9a'] },
  ],
  cadillac: [
    { first: 'Sergio', last: 'Pérez', code: 'PER', num: 11, nat: 'MEX', helmet: ['#006847', '#ffffff', '#ce1126'] },
    { first: 'Valtteri', last: 'Bottas', code: 'BOT', num: 77, nat: 'FIN', helmet: ['#ffffff', '#003580', '#111111'] },
  ],
};
export const SC_DRIVER = { first: 'Safety', last: 'Car', code: 'SC', nat: '', helmet: ['#ffffff', '#ffb300', '#111111'] };
// Your own name and number (My car), worn by the driver you picked: { id, k, first, last, num }, or null.
// gear: this driver wears your helmet and suit pictures (src/suits.js).
let own = null;
export function setOwnDriver(o) { own = o && DRIVERS[o.id]?.[o.k] ? { ...DRIVERS[o.id][o.k], ...o, gear: true, code: o.last.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'YOU', nat: '' } : null; }
export const driverOf = (team, k = 0) => own && own.id === team.id && own.k === k ? own : (DRIVERS[team.id] || [SC_DRIVER])[k] || DRIVERS[team.id][0];
export const shortName = d => `${d.first[0]}. ${d.last}`;
export const fullName = d => `${d.first} ${d.last}`;
