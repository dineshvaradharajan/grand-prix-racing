// Driver line-up: the 2026 grid, two drivers per team. The player picks one of the two; the other teams race with
// their first driver. helmet = [base, stripe, visor trim] (simple colours, not the real helmet designs).
export const DRIVERS = {
  ferrari: [
    { first: 'Charles', last: 'Leclerc', code: 'LEC', nat: 'MON', helmet: ['#e10600', '#ffffff', '#1d3f9a'] },
    { first: 'Lewis', last: 'Hamilton', code: 'HAM', nat: 'GBR', helmet: ['#f4d000', '#6b2fbf', '#111111'] },
  ],
  mclaren: [
    { first: 'Lando', last: 'Norris', code: 'NOR', nat: 'GBR', helmet: ['#d7ff3c', '#111111', '#3ab8ff'] },
    { first: 'Oscar', last: 'Piastri', code: 'PIA', nat: 'AUS', helmet: ['#ff8000', '#0b1f4a', '#ffffff'] },
  ],
  redbull: [
    { first: 'Max', last: 'Verstappen', code: 'VER', nat: 'NED', helmet: ['#ff6a00', '#16254f', '#ffffff'] },
    { first: 'Isack', last: 'Hadjar', code: 'HAD', nat: 'FRA', helmet: ['#ffffff', '#1d3f9a', '#e10600'] },
  ],
  mercedes: [
    { first: 'George', last: 'Russell', code: 'RUS', nat: 'GBR', helmet: ['#c4c9cc', '#00d7b6', '#111111'] },
    { first: 'Kimi', last: 'Antonelli', code: 'ANT', nat: 'ITA', helmet: ['#0e0e0e', '#00a84f', '#ffffff'] },
  ],
  aston: [
    { first: 'Fernando', last: 'Alonso', code: 'ALO', nat: 'ESP', helmet: ['#1d3f9a', '#ffd400', '#c8102e'] },
    { first: 'Lance', last: 'Stroll', code: 'STR', nat: 'CAN', helmet: ['#ffffff', '#d52b1e', '#00665e'] },
  ],
  alpine: [
    { first: 'Pierre', last: 'Gasly', code: 'GAS', nat: 'FRA', helmet: ['#0b74d6', '#ffffff', '#ff87bc'] },
    { first: 'Franco', last: 'Colapinto', code: 'COL', nat: 'ARG', helmet: ['#74acdf', '#ffffff', '#f6b40e'] },
  ],
  williams: [
    { first: 'Alex', last: 'Albon', code: 'ALB', nat: 'THA', helmet: ['#0a35b8', '#ffffff', '#e10600'] },
    { first: 'Carlos', last: 'Sainz', code: 'SAI', nat: 'ESP', helmet: ['#c8102e', '#ffd400', '#0a35b8'] },
  ],
  rb: [
    { first: 'Liam', last: 'Lawson', code: 'LAW', nat: 'NZL', helmet: ['#111111', '#ffffff', '#1b3fd1'] },
    { first: 'Arvid', last: 'Lindblad', code: 'LIN', nat: 'GBR', helmet: ['#1b3fd1', '#f2f4f8', '#e2062c'] },
  ],
  haas: [
    { first: 'Oliver', last: 'Bearman', code: 'BEA', nat: 'GBR', helmet: ['#ffffff', '#e6002b', '#00205b'] },
    { first: 'Esteban', last: 'Ocon', code: 'OCO', nat: 'FRA', helmet: ['#101010', '#e6002b', '#f5f5f5'] },
  ],
  audi: [
    { first: 'Nico', last: 'Hülkenberg', code: 'HUL', nat: 'GER', helmet: ['#b9bec2', '#f50537', '#151515'] },
    { first: 'Gabriel', last: 'Bortoleto', code: 'BOR', nat: 'BRA', helmet: ['#ffd400', '#00a84f', '#1d3f9a'] },
  ],
  cadillac: [
    { first: 'Sergio', last: 'Pérez', code: 'PER', nat: 'MEX', helmet: ['#006847', '#ffffff', '#ce1126'] },
    { first: 'Valtteri', last: 'Bottas', code: 'BOT', nat: 'FIN', helmet: ['#ffffff', '#003580', '#111111'] },
  ],
};
export const SC_DRIVER = { first: 'Safety', last: 'Car', code: 'SC', nat: '', helmet: ['#ffffff', '#ffb300', '#111111'] };
export const driverOf = (team, k = 0) => (DRIVERS[team.id] || [SC_DRIVER])[k] || DRIVERS[team.id][0];
export const shortName = d => `${d.first[0]}. ${d.last}`;
export const fullName = d => `${d.first} ${d.last}`;
