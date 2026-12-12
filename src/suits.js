// Race suits for the podium drivers: each team's colours and panel layout, painted into small canvas
// textures in code (no sponsor logos, just the team name on the chest).
import * as THREE from 'three';

// base: main colour · text: chest name colour · collar · shoulder: band across the top of the torso
// shoulderLine: thin piping under the shoulders · side: [colour, width] stripes down the sides of torso and legs
// armUp / armLow: upper and lower sleeve colours · armSide: stripe down the sleeve · legLow: lower-leg panel
// legLowLine: piping on top of legLow · dashes: short horizontal marks on the legs · cuff · glove · boot
const SUITS = {
  ferrari:  { name: 'FERRARI', base: '#d40000', text: '#ffffff', collar: '#ffffff', side: [['#ffffff', 22], ['#d40000', 4], ['#ffffff', 4]], armSide: '#ffffff', cuff: '#111111', glove: '#111111' },
  mclaren:  { name: 'McLAREN', base: '#ff8000', text: '#111111', collar: '#111111', shoulder: '#111111', armSide: '#12302c', cuff: '#111111', glove: '#111111' },
  redbull:  { name: 'RED BULL', base: '#1b2340', text: '#ffffff', collar: '#1b2340', side: [['#e2062c', 4], ['#ffc906', 4]], cuff: '#1b2340', glove: '#1b2340' },
  mercedes: { name: 'MERCEDES', base: '#111214', text: '#ffffff', collar: '#111214', shoulderLine: '#00d7b6', side: [['#00d7b6', 10]], armLow: '#3a3d42', cuff: '#111214', glove: '#111214' },
  aston:    { name: 'ASTON MARTIN', base: '#0f6e5f', text: '#ffffff', collar: '#0f6e5f', shoulderLine: '#cedc00', cuff: '#111111', glove: '#0f6e5f' },
  alpine:   { name: 'ALPINE', base: '#111111', text: '#ffffff', collar: '#111111', shoulder: '#3aa0e8', side: [['#3aa0e8', 6]], armLow: '#f2a6d4', legLow: '#3aa0e8', cuff: '#111111', glove: '#111111' },
  williams: { name: 'WILLIAMS', base: '#f4f6f8', text: '#1e6fe0', collar: '#f4f6f8', shoulderLine: '#1e6fe0', side: [['#1e6fe0', 18]], armSide: '#1e6fe0', cuff: '#f4f6f8', glove: '#f4f6f8' },
  rb:       { name: 'RACING BULLS', base: '#f4f6f8', text: '#1b2f8a', collar: '#f4f6f8', shoulder: '#1b2f8a', armUp: '#1b2f8a', legLow: '#1b2f8a', legLowLine: '#00a651', cuff: '#f4f6f8', glove: '#f4f6f8' },
  haas:     { name: 'HAAS', base: '#2b2d30', text: '#ffffff', collar: '#e6002b', shoulder: '#e6002b', side: [['#ffffff', 16], ['#e6002b', 4]], armSide: '#ffffff', cuff: '#111111', glove: '#111111' },
  audi:     { name: 'AUDI', base: '#111111', text: '#f2b8e0', collar: '#111111', side: [['#f2b8e0', 4], ['#111111', 4], ['#7fe3d0', 4], ['#111111', 4], ['#f2b8e0', 4]], cuff: '#111111', glove: '#111111' },
  cadillac: { name: 'CADILLAC', base: '#141414', text: '#ffffff', collar: '#141414', armUp: '#f2f2f2', dashes: '#f2f2f2', cuff: '#141414', glove: '#141414' },
};

// Capsule UVs: u goes round the body starting at the front, v from bottom to top. With offset.x = 0.5 the
// canvas centre (x = w/2) lands on the front, and the sides sit at x = w/4 and 3w/4.
function tex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); draw(g, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.offset.x = 0.5;
  return t;
}
function sideStripes(g, w, h, side, y0 = 0, y1 = h) {
  if (!side) return;
  const total = side.reduce((a, [, s]) => a + s, 0);
  for (const cx of [w / 4, 3 * w / 4]) {
    let x = cx - total / 2;
    for (const [col, s] of side) { g.fillStyle = col; g.fillRect(x, y0, s, y1 - y0); x += s; }
  }
}
const band = (g, w, col, y, hh) => { if (col) { g.fillStyle = col; g.fillRect(0, y, w, hh); } };

function torsoTex(s) {
  return tex((g, w, h) => {
    g.fillStyle = s.base; g.fillRect(0, 0, w, h);
    sideStripes(g, w, h, s.side, 40, h);
    band(g, w, s.shoulder, 0, 52);
    band(g, w, s.shoulderLine, s.shoulder ? 52 : 46, 5);
    band(g, w, s.collar, 0, 16);
    g.fillStyle = s.text; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 30; g.font = `italic 900 ${size}px Arial, sans-serif`;
    while (g.measureText(s.name).width > 84 && size > 12) { size -= 2; g.font = `italic 900 ${size}px Arial, sans-serif`; }
    g.fillText(s.name, w / 2, 96);
  });
}
function armTex(s) {
  return tex((g, w, h) => {
    g.fillStyle = s.base; g.fillRect(0, 0, w, h);
    band(g, w, s.armUp, 0, h * 0.45);
    band(g, w, s.armLow, h * 0.45, h * 0.55);
    if (s.armSide) { g.fillStyle = s.armSide; g.fillRect(w / 4 - 14, 0, 28, h); g.fillRect(3 * w / 4 - 14, 0, 28, h); }
    band(g, w, s.shoulder, 0, 30);
    band(g, w, s.cuff, h - 34, 34);
  });
}
function legTex(s) {
  return tex((g, w, h) => {
    g.fillStyle = s.base; g.fillRect(0, 0, w, h);
    if (s.legLow) { band(g, w, s.legLow, h * 0.62, h * 0.38); band(g, w, s.legLowLine, h * 0.62 - 5, 5); }
    sideStripes(g, w, h, s.side);
    if (s.dashes) { g.fillStyle = s.dashes; for (let i = 0; i < 7; i++) g.fillRect(w / 2 + 40, 70 + i * 16, i % 2 ? 26 : 40, 6); }
    band(g, w, s.boot || '#111111', h - 26, 26);
  });
}

// Three's capsule spends most of its v range on the rounded ends; spread v evenly by height instead so
// the painted panels land where they are drawn. Returns the geometry.
export function suitUV(geo) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  geo.computeBoundingBox(); const { min, max } = geo.boundingBox;
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - min.y) / (max.y - min.y));
  uv.needsUpdate = true;
  return geo;
}

const cache = new Map();
// Materials for one team's suit: { torso, arm, leg, glove }. Unknown teams fall back to their car colours.
export function suitMaterials(team) {
  if (cache.has(team.id)) return cache.get(team.id);
  const s = SUITS[team.id] || { name: team.name.toUpperCase(), base: team.primary, text: team.accent, collar: team.secondary, armSide: team.secondary, side: [[team.secondary, 12]], cuff: team.secondary, glove: team.secondary };
  const m = map => new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
  const mats = { torso: m(torsoTex(s)), arm: m(armTex(s)), leg: m(legTex(s)), glove: new THREE.MeshStandardMaterial({ color: s.glove, roughness: 0.8 }) };
  cache.set(team.id, mats);
  return mats;
}

// A seated driver for the cockpit: helmet in the driver's colours, shoulders and arms in the team suit, gloves
// on the wheel. The origin is the helmet centre; +z is towards the nose. Geometry is shared by every car.
const G = {};
const geo = () => G.helmet ? G : Object.assign(G, {
  helmet: new THREE.SphereGeometry(0.13, 18, 14),
  stripe: new THREE.TorusGeometry(0.128, 0.014, 6, 24),
  visor: new THREE.BoxGeometry(0.2, 0.06, 0.1),
  hans: new THREE.BoxGeometry(0.3, 0.06, 0.16),
  torso: suitUV(new THREE.CapsuleGeometry(0.16, 0.34, 4, 12)),
  arm: suitUV(new THREE.CapsuleGeometry(0.05, 0.3, 4, 8)),
  glove: new THREE.SphereGeometry(0.05, 10, 8),
});
const helmets = new Map();
function helmetMats(d) {
  if (helmets.has(d.code)) return helmets.get(d.code);
  const m = { base: new THREE.MeshStandardMaterial({ color: d.helmet[0], roughness: 0.25, metalness: 0.15 }),
    stripe: new THREE.MeshStandardMaterial({ color: d.helmet[1], roughness: 0.35 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.08, metalness: 0.7 }),
    hans: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6 }) };
  helmets.set(d.code, m);
  return m;
}
export function makeCockpitDriver(team, driver) {
  const g = geo(), s = suitMaterials(team), h = helmetMats(driver), grp = new THREE.Group();
  const add = (geom, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); grp.add(m); return m; };
  add(g.helmet, h.base, 0, 0, 0).scale.set(1, 1.02, 1.12);
  add(g.stripe, h.stripe, 0, 0.055, 0, Math.PI / 2).scale.set(0.93, 1.05, 1);
  add(g.visor, h.visor, 0, 0.0, 0.1, -0.15);
  add(g.hans, h.hans, 0, -0.14, -0.04);
  // reclined torso: shoulders under the helmet, hips forward and down
  add(g.torso, s.torso, 0, -0.33, 0.12, 1.05);
  // arms from the shoulders forward to the wheel
  for (const sx of [-1, 1]) {
    const sh = new THREE.Vector3(sx * 0.16, -0.24, 0.02), wh = new THREE.Vector3(sx * 0.12, -0.25, 0.46);
    const mid = sh.clone().add(wh).multiplyScalar(0.5), dir = wh.clone().sub(sh);
    const arm = add(g.arm, s.arm, mid.x, mid.y, mid.z);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    add(g.glove, s.glove, wh.x, wh.y, wh.z);
  }
  return grp;
}
