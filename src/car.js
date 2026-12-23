// Procedurally designed open-wheel grand prix car.
// Local axes: +Z nose, +Y up, wheels sit on y = 0. Overall length ≈ 5.6 m, width ≈ 2.0 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { makeCockpitDriver } from './suits.js?v=2';

// To use a downloaded 3D model for a team, put the .glb in assets/cars/ and add
//   model: 'assets/cars/<file>.glb'   (and flip: true if the car comes out facing backwards)
// to that team's line. Teams without a model use the built-in car design below.
// 2026 grid. Colours approximate each team's livery; names are plain text only (no logos).
export const TEAMS = [
  { id: 'ferrari', seat: [-0.12, 0.87], model: 'assets/cars/ferrari.glb', name: 'Ferrari', primary: '#e10600', secondary: '#141414', accent: '#ffffff', num: 16 },
  { id: 'mclaren', seat: [-0.24, 0.85], model: 'assets/cars/mclaren.glb', name: 'McLaren', primary: '#ff8000', secondary: '#141414', accent: '#ff8000', num: 1 },
  { id: 'redbull', seat: [0.0, 0.86], model: 'assets/cars/redbull.glb', name: 'Red Bull', primary: '#16254f', secondary: '#cc1e2b', accent: '#ffc906', num: 3 },
  { id: 'mercedes', seat: [-0.18, 0.9], model: 'assets/cars/mercedes.glb', name: 'Mercedes', primary: '#c4c9cc', secondary: '#0e0e0e', accent: '#00d7b6', num: 63 },
  { id: 'aston', seat: [-0.06, 0.86], model: 'assets/cars/aston.glb', name: 'Aston Martin', primary: '#00665e', secondary: '#003f3a', accent: '#cedc00', num: 14 },
  { id: 'alpine', seat: [-0.1, 0.86], model: 'assets/cars/alpine.glb', name: 'Alpine', primary: '#0b74d6', secondary: '#101820', accent: '#ff87bc', num: 10 },
  { id: 'williams', seat: [-0.16, 0.81], model: 'assets/cars/williams.glb', name: 'Williams', primary: '#0a35b8', secondary: '#061a5c', accent: '#64c4ff', num: 23 },
  { id: 'rb', seat: [-0.14, 0.81], model: 'assets/cars/rb.glb', flip: true, name: 'Racing Bulls', primary: '#f2f4f8', secondary: '#1b3fd1', accent: '#e2062c', num: 30 },
  { id: 'haas', seat: [0.02, 0.86], model: 'assets/cars/haas.glb', name: 'Haas', primary: '#f5f5f5', secondary: '#101010', accent: '#e6002b', num: 87 },
  { id: 'audi', seat: [-0.18, 0.87], model: 'assets/cars/audi.glb', name: 'Audi', primary: '#b9bec2', secondary: '#151515', accent: '#f50537', num: 27 },
  { id: 'cadillac', seat: [-0.22, 0.86], model: 'assets/cars/cadillac.glb', name: 'Cadillac', primary: '#111214', secondary: '#e9e9e9', accent: '#b9bdc4', num: 11 },
];
for (const t of TEAMS) t.chip = lum(t.primary) < 0.06 ? t.secondary : t.primary;

const CARBON = '#131417';
const TYRE_R = 0.36;
function lum(hex) { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }

const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15, clearcoat: 0.55, clearcoatRoughness: 0.12, envMapIntensity: 0.7, side: THREE.DoubleSide });
const rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });

// ── geometry helpers ──
const M = () => new THREE.Matrix4();
const move = (x, y, z) => M().makeTranslation(x, y, z);
const mul = (...ms) => ms.reduce((a, b) => a.clone().multiply(b));

function add(list, geo, color, m) {
  if (m) geo.applyMatrix4(m);
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  if (color) {
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  list.push(g);
}

// Smooth skin through a row of super-ellipse cross-sections {z, x, y, w, h, n}.
function loft(secs, colorFn, seg = 28) {
  const pos = [], col = [], ind = [], S = secs.length, c = new THREE.Color();
  secs.forEach((s, i) => {
    const e = 2 / (s.n || 2.6);
    for (let k = 0; k < seg; k++) {
      const a = k / seg * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      pos.push((s.x || 0) + s.w * Math.sign(cs) * Math.abs(cs) ** e, s.y + s.h * Math.sign(sn) * Math.abs(sn) ** e, s.z);
      c.set(colorFn(s, sn, i)); col.push(c.r, c.g, c.b);
    }
  });
  for (let i = 0; i < S - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + (k + 1) % seg, d = a + seg, f = b + seg;
    ind.push(a, d, b, b, d, f);
  }
  for (const [i, front] of [[0, true], [S - 1, false]]) {          // end caps
    const s = secs[i], ci = pos.length / 3;
    pos.push(s.x || 0, s.y, s.z); c.set(colorFn(s, 0, i, true)); col.push(c.r, c.g, c.b);
    for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; front ? ind.push(ci, a, b) : ind.push(ci, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind); g.computeVertexNormals();
  return g;
}

// Wing element: aerofoil section swept across the car. Leading edge at zLead, chord runs rearwards.
function wing(list, color, span, chord, thick, xc, y, zLead, aoa) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.quadraticCurveTo(chord * 0.3, thick, chord, thick * 0.1); s.quadraticCurveTo(chord * 0.4, -thick * 0.35, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: false, curveSegments: 8 });
  add(list, g, color, mul(move(xc - span / 2, y, zLead), M().makeRotationX(aoa), M().makeRotationY(Math.PI / 2)));
}
// Flat plate standing in the Z–Y plane (endplates, fins). pts are [z, y].
function plate(list, color, pts, x, thick) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  add(list, new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }), color, mul(move(x + thick / 2, 0, 0), M().makeRotationY(-Math.PI / 2)));
}
function rod(list, color, a, b, r = 0.014) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  add(list, new THREE.CylinderGeometry(r, r, len, 6), color, M().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}
function tube(list, color, pts, r) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  add(list, new THREE.TubeGeometry(curve, 28, r, 8, false), color);
}

function wheelGeometry(halfW, accent) {
  const list = [], R = TYRE_R, rim = 0.235, w = halfW;
  const prof = [[rim, -w], [R - 0.07, -w], [R - 0.015, -w + 0.035], [R, -w + 0.08], [R, w - 0.08], [R - 0.015, w - 0.035], [R - 0.07, w], [rim, w]]
    .map(p => new THREE.Vector2(p[0], p[1]));
  const toAxle = M().makeRotationZ(Math.PI / 2);
  add(list, new THREE.LatheGeometry(prof, 36), '#0b0b0c', toAxle);
  add(list, new THREE.CylinderGeometry(rim + 0.005, rim + 0.005, w * 1.9, 28), '#17181b', toAxle);          // wheel cover
  for (const s of [1, -1]) {
    add(list, new THREE.TorusGeometry(rim + 0.045, 0.009, 6, 40), '#ffd400', mul(move(s * (w + 0.002), 0, 0), M().makeRotationY(Math.PI / 2)));   // compound stripe
    add(list, new THREE.TorusGeometry(rim - 0.02, 0.012, 6, 32), accent, mul(move(s * w * 0.96, 0, 0), M().makeRotationY(Math.PI / 2)));
    add(list, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), '#8a8f96', mul(move(s * w * 0.97, 0, 0), toAxle));                          // wheel nut
    add(list, new THREE.BoxGeometry(0.012, 0.3, 0.035), '#3a3d42', move(s * w * 0.96, 0, 0));                                                 // spoke mark so spin is visible
  }
  return mergeGeometries(list);
}

function label(text, color, w = 256, h = 128, font = 'italic 800 84px "Arial Narrow", Arial, sans-serif') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 84; while (g.measureText(text).width > w - 16 && size > 20) { size -= 4; g.font = font.replace(/\d+px/, size + 'px'); }
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

const CAR_LEN = 5.6;
// Loads the team models in the background, two at a time, starting with `first`.
// onLoaded(team, done, total) fires as each one finishes, so the game never waits on them.
// With onlyFirst, loads just `first`. With lite (phones), textures are shrunk (tex: [own car, the others], in px)
// and geometry is dropped from JS memory once on the GPU: all twelve models at full size run a phone out of memory.
export async function loadTeamModels(onLoaded = () => {}, first = null, extra = [], onlyFirst = false, lite = false, tex = [512, 256]) {
  const todo = (onlyFirst ? [first] : [...TEAMS, ...extra]).filter(t => t && t.model && !t.glb).sort((a, b) => (b === first) - (a === first));
  if (!todo.length) return;
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('./node_modules/three/examples/jsm/libs/draco/gltf/'));
  const total = todo.length; let done = 0;
  const worker = async () => {
    for (let t; (t = todo.shift());) {
      globalThis.boot?.(`loading car model ${t.id}`);
      try { t.glb = normalise((await loader.loadAsync(t.model)).scene, t); splitWheels(t.glb, t); if (t.id !== 'sc') splitWings(t.glb); findNumberArt(t); if (lite) slim(t.glb, t === first ? tex[0] : tex[1]); } catch (e) { console.warn('Could not load', t.model, e); }
      onLoaded(t, ++done, total);
    }
  };
  await Promise.all(lite ? [worker()] : [worker(), worker()]);   // one at a time on phones keeps the peak lower
}
function slim(obj, max) {
  const seen = new Set();
  const free = function () { this.array = null; };
  obj.traverse(n => {
    if (!n.isMesh) return;
    for (const m of [].concat(n.material)) for (const k in m) {
      const t = m[k];
      if (!t || !t.isTexture || seen.has(t)) continue;
      seen.add(t);
      const im = t.image, w = im && im.width, h = im && im.height;
      if (!w || !h || Math.max(w, h) <= max) continue;
      const k2 = max / Math.max(w, h), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k2)); c.height = Math.max(1, Math.round(h * k2));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      if (im.close) im.close();
      t.image = c; t.needsUpdate = true;
    }
    const g = n.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    for (const a of [...Object.values(g.attributes), g.index]) if (a && a.onUpload && !a.isInterleavedBufferAttribute) a.onUpload(free);
  });
}
const share = (g, list, n) => {                                // same vertex data, its own triangles
  const ng = new THREE.BufferGeometry();
  for (const k in g.attributes) ng.setAttribute(k, g.attributes[k]);
  ng.setIndex(new THREE.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)(list), 1));
  return ng;
};
// The wings become parts of their own too, so they can bend and break off: the two halves of the front wing (the nose
// stays on the car) and the rear wing. They are found by where they sit: ahead of the front tyres, and high up behind
// the rear axle. Each part is a group at its own centre, tagged userData.wing; +x is the car's left.
const WINGS = ['fwL', 'fwR', 'rw'];
const wingAt = { fwL: [0.5, 0.12, 2.5], fwR: [-0.5, 0.12, 2.5], rw: [0, 0.85, -2.45] };
function wingOf(x, y, z, zf, zr) {
  if (z > zf && y < 0.6 && (Math.abs(x) > 0.2 || y < 0.12)) return x >= 0 ? 0 : 1;
  return z < zr && y > 0.6 ? 2 : -1;
}
// Until something breaks a car is drawn whole (cutOf: whole geometry → the same without wings), so intact cars cost nothing extra.
const cutOf = new WeakMap();
function splitWings(car) {
  car.updateMatrixWorld(true);
  const meshes = [], cz = []; let zf = 2.13, zr = -2.1;
  const walk = n => { if (n.userData.wheel) { cz.push([n.position.z, n.position.y]); return; } if (n.isMesh && n.visible && n.geometry.attributes.position) meshes.push(n); n.children.forEach(walk); };
  walk(car);
  for (const [z, r] of cz) if (z > 0) zf = z + r + 0.02; else zr = z - 0.25;
  const groups = WINGS.map(k => { const g = new THREE.Group(); g.position.set(...wingAt[k]); g.userData.wing = k; g.visible = false; car.add(g); return g; });
  car.updateMatrixWorld(true);
  const inv = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, n = P.count, ix = g.index ? g.index.array : null, tris = ix ? ix.length : n, keep = [], out = [[], [], []];
    if (Array.isArray(m.material)) continue;
    for (let t = 0; t < tris; t += 3) {
      const i = ix ? ix[t] : t, j = ix ? ix[t + 1] : t + 1, k = ix ? ix[t + 2] : t + 2;
      a.fromBufferAttribute(P, i).add(b.fromBufferAttribute(P, j)).add(c.fromBufferAttribute(P, k)).multiplyScalar(1 / 3).applyMatrix4(m.matrixWorld);
      const w = wingOf(a.x, a.y, a.z, zf, zr); (w < 0 ? keep : out[w]).push(i, j, k);
    }
    if (keep.length === tris) continue;
    const cut = share(g, keep, n); cut.boundingSphere = (g.computeBoundingSphere(), g.boundingSphere); cutOf.set(g, cut);
    out.forEach((list, k) => {
      if (!list.length) return;
      const wm = new THREE.Mesh(share(g, list, n), m.material); wm.castShadow = true; wm.matrixAutoUpdate = false;
      wm.matrix.copy(inv.copy(groups[k].matrixWorld).invert().multiply(m.matrixWorld)); groups[k].add(wm);
    });
  }
}
function findWings(model) {
  const w = {}, whole = [];
  model.traverse(n => { if (n.userData.wing) w[n.userData.wing] = n; else if (n.isMesh && cutOf.has(n.geometry)) whole.push([n, n.geometry, cutOf.get(n.geometry)]); });
  w.split = on => { for (const [m, g, cut] of whole) { m.geometry = on ? cut : g; m.visible = !on || cut.index.count > 0; } return on; };   // false: the wings are part of the body
  return w;
}
const OWN_WHEEL = /(^|_)sw_|steeringwheel|steering_wheel/i;   // the models' own steering wheel parts
// The safety car's wheels are separate parts already: hang each one, whole, on its pivot. (Cutting them out by position
// took pieces of the wheel arches along, which then turned with the wheel.) The brake calipers steer but do not spin.
function wholeWheels(car) {
  const all = [], box = new THREE.Box3();
  car.traverse(n => { if (n.isMesh) { box.setFromObject(n); all.push({ n, name: n.material.name || '', c: box.getCenter(new THREE.Vector3()), s: box.getSize(new THREE.Vector3()) }); } });
  const tyres = all.filter(o => /tyre/i.test(o.name));
  if (tyres.length !== 4) return false;
  tyres.sort((a, b) => Math.sign(b.c.z) - Math.sign(a.c.z) || b.c.x - a.c.x);      // front left, front right, rear left, rear right
  for (const t of tyres) {
    const r = t.s.y / 2, pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.copy(t.c); pivot.add(spin); car.add(pivot); pivot.userData.wheel = { front: t.c.z > 0, r }; car.updateMatrixWorld(true);
    for (const o of all) if (o.s.y <= t.s.y * 1.02 && o.s.z <= t.s.z * 1.02 && o.s.x < 0.5 && Math.abs(o.c.x - t.c.x) < 0.25 && Math.hypot(o.c.y - t.c.y, o.c.z - t.c.z) < r * 0.6)
      (/tyre|wheel|rotor/i.test(o.name) ? spin : pivot).attach(o.n);
  }
  return true;
}
// ───────────────────────── tyre markings ─────────────────────────
// The coloured band and lettering on the tyre walls are painted into each model (one compound, for good). Here whatever is
// painted on the tyre wall is recoloured to the compound the car is really on. One material per wheel part and colour,
// shared by all cars of that model.
const tyreMats = new WeakMap();
function tyreMat(n, base, r, col) {
  let m = tyreMats.get(n.geometry); if (!m) tyreMats.set(n.geometry, m = new Map());
  const key = base.uuid + col; if (m.has(key)) return m.get(key);
  const t = base.clone(), U = { toWheel: { value: n.matrix.clone() }, wallR: { value: r }, wallCol: { value: new THREE.Color(col) } };
  t.customProgramCacheKey = () => 'tyrewall';
  t.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toWheel; varying vec3 vWheel;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWheel = (toWheel * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float wallR; uniform vec3 wallCol; varying vec3 vWheel;').replace('#include <color_fragment>', `#include <color_fragment>
      { float q = length(vWheel.yz) / wallR, ink = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, wallCol, step(0.72, q) * step(q, 0.985) * smoothstep(0.05, 0.22, ink)); }`);
  };
  m.set(key, t); return t;
}
export function setTyres(wheels, col) {
  for (const w of wheels) w.mesh.traverse(n => {
    if (!n.isMesh) return;
    const base = n.userData.tyreBase ||= n.material;
    if (!Object.hasOwn(base, 'onBeforeCompile') && !Array.isArray(base)) n.material = tyreMat(n, base, w.r || TYRE_R, col);
  });
}
// The downloaded models have all four wheels merged into shared meshes (some are one mesh for the whole car), so
// nothing could turn. This finds the four tyres from where the model touches the ground, moves the triangles inside
// each tyre into its own part, and hangs each part on a pivot like the built-in car's: the pivot steers (fronts) and
// the part inside it spins. The split parts share the model's vertex data; only new index lists are made.
function splitWheels(car, cfg) {
  car.updateMatrixWorld(true);
  if (cfg.id === 'sc' && wholeWheels(car)) return;
  const meshes = []; car.traverse(n => { if (n.isMesh && n.visible && n.geometry.attributes.position) meshes.push(n); });
  const v = new THREE.Vector3(), lows = [];
  for (const m of meshes) {
    const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i += 1) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); if (v.y < 0.015) lows.push(v.x, v.z); }
  }
  if (lows.length < 16) return;
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 1; i < lows.length; i += 2) { zMin = Math.min(zMin, lows[i]); zMax = Math.max(zMax, lows[i]); }
  const zMid = (zMin + zMax) / 2, W = [];
  for (const front of [true, false]) for (const sx of [1, -1]) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < lows.length; i += 2) {
      const x = lows[i], z = lows[i + 1];
      if (Math.sign(x) !== sx || (z > zMid) !== front) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    if (!(x1 > x0)) return;                                   // no tyre found in this corner: leave the model whole
    W.push({ front, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hw: Math.max(0.12, (x1 - x0) / 2) + 0.05, r: 0 });
  }
  // radius: the top of the outer half of each tyre (only tyre out there), halved
  for (const m of meshes) {
    const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
      for (const w of W) if (Math.abs(v.z - w.cz) < 0.12 && Math.sign(v.x) === Math.sign(w.cx) && Math.abs(v.x) > Math.abs(w.cx) && Math.abs(v.x) < Math.abs(w.cx) + w.hw && v.y < 1) w.r = Math.max(w.r, v.y / 2);
    }
  }
  if (W.some(w => w.r < 0.2 || w.r > 0.5)) return;
  const parts = W.map(w => {
    const pivot = new THREE.Group(); pivot.position.set(w.cx, w.r, w.cz);
    const spin = new THREE.Group(); pivot.add(spin); car.add(pivot);
    pivot.userData.wheel = { front: w.front, r: w.r }; return { spin };
  });
  const inv = new THREE.Matrix4();
  car.updateMatrixWorld(true);
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, n = P.count, which = new Int8Array(n);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); which[i] = -1;
      for (let k = 0; k < 4; k++) {
        const w = W[k], dy = v.y - w.r, dz = v.z - w.cz;
        const out = (v.x - w.cx) * Math.sign(w.cx);                 // the tyre wall bulges out past the contact patch, and nothing else is out there
        if (out >= -w.hw && out <= w.hw + 0.12 && dy * dy + dz * dz <= w.r * w.r * 1.1) { which[i] = k; break; }
      }
    }
    const idx = g.index ? g.index.array : null, tris = idx ? idx.length : n, keep = [], wheel = [[], [], [], []];
    for (let t = 0; t < tris; t += 3) {
      const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2, k = which[a];
      (k >= 0 && which[b] === k && which[c] === k ? wheel[k] : keep).push(a, b, c);
    }
    if (keep.length === tris) continue;
    m.geometry = share(g, keep, n);
    wheel.forEach((list, k) => {
      if (!list.length) return;
      const wm = new THREE.Mesh(share(g, list, n), m.material); wm.castShadow = true;
      // place it where it was, as seen from the spinning part (whose origin is the wheel centre)
      wm.matrixAutoUpdate = false; wm.matrix.copy(inv.copy(parts[k].spin.matrixWorld).invert().multiply(m.matrixWorld));
      parts[k].spin.add(wm);
    });
  }
}
// Race numbers. Five of the models carry their number and driver name on a separate texture, made for one driver
// (of: that driver's code). For the teammate it is redrawn: each box (pixels in the original texture) is cleared and
// the teammate's number or name written in the colour that was there. The other models have the number painted into
// the livery itself, which cannot be changed. bg: fill colour for textures without transparency.
const NUM_ART = {
  audi: { of: 'HUL', W: 512, H: 512, parts: [['num', 92, 220, 424, 444], ['num', 84, 32, 108, 48], ['first', 124, 32, 180, 48], ['last', 344, 32, 496, 48], ['last', 48, 140, 380, 176]] },
  cadillac: { of: 'PER', W: 512, H: 512, bg: '#000', parts: [['init', 100, 24, 416, 80], ['num', 128, 144, 364, 372]] },
  ferrari: { of: 'HAM', W: 1024, H: 1024, parts: [['num', 124, 500, 852, 876], ['num', 768, 60, 940, 148], ['full', 52, 180, 460, 280], ['full', 572, 180, 980, 280]] },
  mclaren: { of: 'PIA', W: 1024, H: 512, parts: [['numlast', 24, 32, 384, 76], ['last', 648, 32, 924, 76], ['num', 68, 216, 420, 448], ['num', 608, 216, 960, 448]] },
  mercedes: { of: 'RUS', W: 1024, H: 512, parts: [['first', 96, 20, 424, 112], ['num', 60, 200, 456, 472], ['num', 572, 200, 968, 472]] },
};
function findNumberArt(t) {
  if (!NUM_ART[t.id]) return;
  t.glb.traverse(n => { if (n.isMesh && /number/i.test(n.material?.name || '') && n.material.map) t.numMat = n.material; });
}
const numMats = new Map();
function numberMaterial(team, d, own = null) {        // own: ink colour for My car
  const key = team.id + d.code + (own ? d.num + d.first + d.last + own : '');
  if (numMats.has(key)) return numMats.get(key);
  const art = NUM_ART[team.id], src = team.numMat.map, im = src.image, W = im.width, H = im.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const kx = W / art.W, ky = H / art.H;
  for (const [kind, ax0, ay0, ax1, ay1] of art.parts) {
    const x0 = Math.floor(ax0 * kx), y0 = Math.floor(ay0 * ky), w = Math.max(1, Math.ceil((ax1 - ax0) * kx)), h = Math.max(1, Math.ceil((ay1 - ay0) * ky));
    // the colour of what was written there: the commonest inked pixel
    const px = g.getImageData(x0, y0, w, h).data, count = new Map(); let ink = '#ffffff', best = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128 || (art.bg && px[i] + px[i + 1] + px[i + 2] < 120)) continue;
      const k = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | px[i + 2] >> 4, n = (count.get(k) || 0) + 1; count.set(k, n);
      if (n > best) { best = n; ink = `rgb(${px[i]},${px[i + 1]},${px[i + 2]})`; }
    }
    if (art.bg) { g.fillStyle = art.bg; g.fillRect(x0, y0, w, h); } else g.clearRect(x0, y0, w, h);
    const lines = kind === 'num' ? [String(d.num)] : kind === 'first' ? [d.first.toUpperCase()] : kind === 'last' ? [d.last.toUpperCase()]
      : kind === 'init' ? [`${d.first[0]}.${d.last}`.toUpperCase()] : kind === 'numlast' ? [`${d.num} ${d.last.toUpperCase()}`] : [d.first.toUpperCase(), d.last.toUpperCase()];
    g.fillStyle = own || ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lh = h / lines.length;
    lines.forEach((t, i) => {
      let size = lh * (kind === 'num' ? 0.95 : 0.8);
      const font = z => `italic ${kind === 'num' ? 900 : 700} ${z}px "Arial Black", Arial, sans-serif`;
      g.font = font(size); const tw = g.measureText(t).width; if (tw > w * 0.96) { size *= w * 0.96 / tw; g.font = font(size); }
      g.fillText(t, x0 + w / 2, y0 + lh * (i + 0.5));
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = src.flipY; tex.colorSpace = src.colorSpace; tex.wrapS = src.wrapS; tex.wrapT = src.wrapT; tex.anisotropy = src.anisotropy;
  const m = team.numMat.clone(); m.map = tex; numMats.set(key, m);
  return m;
}
// Re-orients a loaded model so +Z is the nose, the wheels sit on y = 0 and it is CAR_LEN (or cfg.len) long.
function normalise(obj, cfg) {
  const pivot = new THREE.Group(); pivot.add(obj);
  const box = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3();
  pivot.updateMatrixWorld(true); box.setFromObject(pivot).getSize(size);
  if (size.x > size.z) obj.rotation.y += Math.PI / 2;
  if (cfg.flip) obj.rotation.y += Math.PI;
  pivot.updateMatrixWorld(true); box.setFromObject(pivot).getSize(size);
  obj.scale.multiplyScalar((cfg.len || CAR_LEN) / size.z);
  pivot.updateMatrixWorld(true); box.setFromObject(pivot).getCenter(c);
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= box.min.y;
  pivot.traverse(n => { if (n.isMesh) n.castShadow = true; });
  // The model's own steering wheel gives way to the shared one (loadSteeringWheel), which goes where it was.
  if (cfg.id !== 'sc') {
    const own = new THREE.Box3(), part = new THREE.Box3();
    pivot.updateMatrixWorld(true);
    pivot.traverse(n => {
      if (!n.isMesh || ![n.name, ...[].concat(n.material).map(m => m.name)].some(x => OWN_WHEEL.test(x || ''))) return;
      n.visible = false; own.union(part.setFromObject(n));
    });
    if (!own.isEmpty()) { own.getCenter(c); cfg.swAt = [c.y, c.z]; }
  }
  return pivot;
}

const cache = new Map();
function teamAssets(team) {
  if (cache.has(team.id)) return cache.get(team.id);
  const { primary: P, secondary: S, accent: A } = team, L = [];

  // survival cell + nose + gearbox: one continuous skin
  add(L, loft([
    { z: 2.76, y: 0.20, w: 0.05, h: 0.035 }, { z: 2.62, y: 0.225, w: 0.085, h: 0.055 }, { z: 2.3, y: 0.28, w: 0.125, h: 0.085 },
    { z: 1.75, y: 0.36, w: 0.185, h: 0.13 }, { z: 1.15, y: 0.42, w: 0.255, h: 0.185 }, { z: 0.7, y: 0.44, w: 0.3, h: 0.225 },
    { z: 0.1, y: 0.45, w: 0.32, h: 0.25 }, { z: -0.6, y: 0.46, w: 0.3, h: 0.26 }, { z: -1.3, y: 0.44, w: 0.22, h: 0.22 },
    { z: -1.9, y: 0.4, w: 0.13, h: 0.16 }, { z: -2.36, y: 0.37, w: 0.06, h: 0.085 },
  ], (s, sn) => s.z > 2.5 ? A : sn < -0.42 ? CARBON : P));

  // airbox and engine cover spine
  add(L, loft([
    { z: 0.0, y: 0.86, w: 0.115, h: 0.105, n: 2.2 }, { z: -0.25, y: 0.82, w: 0.15, h: 0.15, n: 2.2 }, { z: -0.8, y: 0.72, w: 0.15, h: 0.19 },
    { z: -1.4, y: 0.62, w: 0.1, h: 0.16 }, { z: -2.0, y: 0.5, w: 0.045, h: 0.1 },
  ], (s, sn, i, cap) => cap && i === 0 ? '#050505' : sn > 0.55 ? S : P));

  // sidepods
  for (const sd of [1, -1]) {
    add(L, loft([
      { z: 0.82, x: sd * 0.6, y: 0.41, w: 0.2, h: 0.13, n: 3.2 }, { z: 0.7, x: sd * 0.61, y: 0.4, w: 0.25, h: 0.17, n: 3.2 },
      { z: 0.15, x: sd * 0.6, y: 0.37, w: 0.3, h: 0.2 }, { z: -0.6, x: sd * 0.55, y: 0.33, w: 0.29, h: 0.17 },
      { z: -1.25, x: sd * 0.42, y: 0.27, w: 0.22, h: 0.11 }, { z: -1.85, x: sd * 0.26, y: 0.22, w: 0.1, h: 0.05 },
    ], (s, sn, i, cap) => cap && i === 0 ? '#050505' : sn < 0.3 ? S : P));
    add(L, new THREE.BoxGeometry(0.13, 0.055, 0.045), P, move(sd * 0.47, 0.69, 0.62));                 // mirror
    rod(L, CARBON, [sd * 0.3, 0.6, 0.6], [sd * 0.45, 0.68, 0.61], 0.01);
    // bargeboard / floor fence
    plate(L, CARBON, [[1.25, 0.12], [1.25, 0.3], [0.9, 0.36], [0.9, 0.12]], sd * 0.5, 0.012);
  }

  // floor, plank and diffuser
  const fl = new THREE.Shape([[0.2, 1.4], [0.55, 1.18], [0.8, 0.92], [0.83, -1.25], [0.52, -1.46], [0.5, -2.36], [-0.5, -2.36], [-0.52, -1.46], [-0.83, -1.25], [-0.8, 0.92], [-0.55, 1.18], [-0.2, 1.4]]
    .map(p => new THREE.Vector2(p[0], p[1])));
  add(L, new THREE.ExtrudeGeometry(fl, { depth: 0.05, bevelEnabled: false }), CARBON, mul(move(0, 0.13, 0), M().makeRotationX(Math.PI / 2)));
  add(L, new THREE.BoxGeometry(0.96, 0.03, 0.5), CARBON, mul(move(0, 0.2, -2.13), M().makeRotationX(0.3)));
  for (const x of [-0.3, 0, 0.3]) plate(L, CARBON, [[-1.9, 0.09], [-1.9, 0.16], [-2.36, 0.3], [-2.36, 0.09]], x, 0.012);

  // front wing (two halves) and rear wing: parts of their own, so they can break off
  const FL = [], FR = [], RW = [];
  for (const [list, sd] of [[FL, 1], [FR, -1]]) {
    wing(list, S, 0.95, 0.3, 0.03, sd * 0.475, 0.085, 2.8, 0.06);
    wing(list, A, 0.93, 0.21, 0.022, sd * 0.465, 0.14, 2.6, 0.3);
    wing(list, P, 0.91, 0.17, 0.02, sd * 0.455, 0.21, 2.46, 0.52);
    plate(list, S, [[2.8, 0.06], [2.8, 0.17], [2.34, 0.33], [2.24, 0.33], [2.24, 0.06]], sd * 0.955, 0.016);
  }
  wing(RW, S, 1.02, 0.34, 0.035, 0, 0.87, -2.36, 0.22);
  wing(RW, P, 1.02, 0.2, 0.022, 0, 0.985, -2.61, 0.62);
  wing(L, CARBON, 0.98, 0.17, 0.02, 0, 0.45, -2.4, 0.3);                                                   // beam wing
  for (const sd of [1, -1]) plate(RW, P, [[-2.26, 0.4], [-2.26, 1.06], [-2.8, 1.09], [-2.8, 0.62], [-2.62, 0.4]], sd * 0.518, 0.016);
  plate(L, CARBON, [[-2.2, 0.38], [-2.34, 0.38], [-2.6, 0.9], [-2.46, 0.9]], 0, 0.035);
  plate(L, P, [[-0.75, 0.9], [-2.2, 0.86], [-2.25, 0.5], [-1.2, 0.7]], 0, 0.012);                          // shark fin
  add(L, new THREE.BoxGeometry(0.07, 0.11, 0.03), '#ff1010', move(0, 0.36, -2.38));                        // rain light

  // cockpit, halo, camera pod (the driver is added in buildCar)
  add(L, new THREE.SphereGeometry(1, 20, 12), '#050506', mul(move(0, 0.665, 0.28), M().makeScale(0.2, 0.09, 0.44)));
  tube(L, S === CARBON ? '#1d1f24' : S, [[-0.25, 0.68, -0.32], [-0.275, 0.79, 0.2], [-0.16, 0.835, 0.66], [0, 0.85, 0.8], [0.16, 0.835, 0.66], [0.275, 0.79, 0.2], [0.25, 0.68, -0.32]], 0.034);
  rod(L, S === CARBON ? '#1d1f24' : S, [0, 0.85, 0.8], [0, 0.55, 1.0], 0.03);
  add(L, new THREE.BoxGeometry(0.05, 0.05, 0.2), A, move(0, 0.99, -0.3));

  // suspension
  for (const sd of [1, -1]) {
    const fh = [sd * 0.64, 0.45, 1.75], fl2 = [sd * 0.64, 0.22, 1.75], rh = [sd * 0.58, 0.45, -1.85], rl = [sd * 0.58, 0.2, -1.85];
    rod(L, CARBON, [sd * 0.16, 0.45, 2.0], fh); rod(L, CARBON, [sd * 0.2, 0.5, 1.45], fh);
    rod(L, CARBON, [sd * 0.13, 0.26, 2.0], fl2); rod(L, CARBON, [sd * 0.18, 0.27, 1.45], fl2);
    rod(L, CARBON, [sd * 0.17, 0.48, 1.72], fl2, 0.011); rod(L, CARBON, [sd * 0.17, 0.4, 1.9], [sd * 0.64, 0.36, 1.86], 0.009);
    rod(L, CARBON, [sd * 0.2, 0.5, -1.5], rh); rod(L, CARBON, [sd * 0.1, 0.44, -2.15], rh);
    rod(L, CARBON, [sd * 0.24, 0.2, -1.5], rl); rod(L, CARBON, [sd * 0.12, 0.2, -2.2], rl);
    rod(L, '#2a2c30', [sd * 0.12, 0.36, -1.85], [sd * 0.6, 0.36, -1.85], 0.022);
    add(L, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16), '#101012', mul(move(sd * 0.62, TYRE_R, 1.75), M().makeRotationZ(Math.PI / 2)));     // brake drums
    add(L, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16), '#101012', mul(move(sd * 0.57, TYRE_R, -1.85), M().makeRotationZ(Math.PI / 2)));
  }

  const ink = c => lum(c) > 0.35 ? '#111111' : '#ffffff';
  const part = (list, k) => { const g = mergeGeometries(list); g.translate(...wingAt[k].map(v => -v)); return g; };
  const a = { body: mergeGeometries(L), wings: { fwL: part(FL, 'fwL'), fwR: part(FR, 'fwR'), rw: part(RW, 'rw') }, front: wheelGeometry(0.165, A), rear: wheelGeometry(0.21, A),
    num: label(String(team.num), ink(P), 128, 128), name: label(team.name.toUpperCase(), ink(P), 512, 128) };
  cache.set(team.id, a);
  return a;
}

// Returns { group, body, wheels:[{pivot, mesh}], driver } — front two pivots steer, every mesh spins about X;
// driver is the seated figure (null without one).
// Helmet centre for the seated driver: [z, y]. Each detailed model's seat (TEAMS) was measured: z from its
// roll hoop, y about 6 cm above its cockpit rim.
const BUILT_IN_HEAD = [0.16, 0.73];
function seatDriver(body, team, driver, head) {
  if (!driver || team.id === 'sc') return null;
  const d = makeCockpitDriver(team, driver); d.position.set(0, head[1], head[0]); body.add(d);
  return d;
}

// Steering wheel (assets/cars/wheel.glb), one model shared by every car: one download, one set of textures.
// Each car with a driver gets a mount in front of the helmet, on the body rather than the driver (the cockpit
// camera hides its own driver), and the wheel goes in when the model arrives. It is ~90k triangles, so it is
// only drawn within 4.5 m of the camera (cockpit and T-cam views): a grid of them would swamp a phone.
const SW_WIDTH = 0.28;                        // a real wheel is about 28 cm across
let swModel = null, swMounts = [], swDone = false;
export async function loadSteeringWheel(lite = false, tex = 512) {
  try {
    const obj = (await new GLTFLoader().loadAsync('assets/cars/wheel.glb')).scene;
    if (lite) slim(obj, tex);
    // the file has its face up (+y) and its top towards -z: turn the face to the driver (-z) with the top up
    obj.quaternion.setFromRotationMatrix(M().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)));
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
    obj.scale.multiplyScalar(SW_WIDTH / size.x);
    obj.position.sub(box.setFromObject(obj).getCenter(new THREE.Vector3()));
    const lod = new THREE.LOD(); lod.addLevel(obj, 0); lod.addLevel(new THREE.Object3D(), 4.5);
    swModel = lod;
    for (const m of swMounts) m.add(swModel.clone());
  } catch (e) { console.warn('Could not load the steering wheel', e); }
  swMounts = []; swDone = true;
}
function mountWheel(body, head, at = null) {           // at: [y, z] of the model's own wheel, if it had one
  const tilt = new THREE.Group(); tilt.position.set(0, at ? at[0] : head[1] - 0.23, at ? at[1] : head[0] + 0.45); tilt.rotation.x = 0.25;   // face tilted up towards the driver
  const spin = new THREE.Group(); tilt.add(spin); body.add(tilt);
  if (swModel) spin.add(swModel.clone()); else if (!swDone) swMounts.push(spin);
  return spin;
}
const builtNums = new Map();
function builtInNum(team, n) {
  const k = team.id + n;
  if (!builtNums.has(k)) builtNums.set(k, label(String(n), lum(team.primary) > 0.35 ? '#111111' : '#ffffff', 128, 128));
  return builtNums.get(k);
}
// My car: your own colours on the detailed model whose paint, sponsor decals and number are separate layers (Audi's).
// The paint is computed from the position on the car, so it needs no texture. Patterns: PATTERNS below.
export const PATTERNS = ['Classic', 'Slash', 'Split', 'Fade'];
const OWN_BODY = TEAMS.find(t => t.id === 'audi');
// Your own picture on My car: a sticker on both sides, or laid over the whole car (my.art: 0 off, 1 sides, 2 all over).
let artTex = null;
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
export function setCarArt(url) {
  artTex?.dispose(); artTex = null;
  if (!url) return Promise.resolve();
  return new THREE.TextureLoader().loadAsync(url).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; artTex = t; });
}
function ownPaint(my, toCar) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.8, side: THREE.DoubleSide });
  const U = { toCar: { value: toCar }, p1: { value: new THREE.Color(my.c1) }, p2: { value: new THREE.Color(my.c2) }, p3: { value: new THREE.Color(my.c3) }, pat: { value: my.pat | 0 },
    art: { value: my.art && artTex || blank }, artOn: { value: my.art && artTex ? my.art : 0 }, artAsp: { value: artTex ? artTex.image.width / artTex.image.height : 1 } };
  m.customProgramCacheKey = () => 'ownpaint';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toCar; varying vec3 vCar, vCarN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = (toCar * vec4(position, 1.0)).xyz; vCarN = mat3(toCar) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 p1, p2, p3; uniform int pat, artOn; uniform sampler2D art; uniform float artAsp; varying vec3 vCar, vCarN;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q = vCar, c = p1; float ax = abs(q.x);
        if (pat == 0) { if (q.y < 0.34) c = p2; if (ax < 0.07 && q.y > 0.3) c = p3; if (q.z > 2.0) c = p3; }
        else if (pat == 1) { float s = q.z * 0.8 + q.y * 1.5; if (s < 0.1) c = p2; if (s >= 0.1 && s < 0.32) c = p3; }
        else if (pat == 2) { c = q.x > 0.0 ? p1 : p2; if (ax < 0.06) c = p3; }
        else { c = mix(p2, p1, smoothstep(-1.4, 1.5, q.z)); if (q.z > 2.15) c = p3; }
        if (q.z < -2.1 && q.y > 0.62) c = pat == 2 ? c : p2;
        if (artOn > 0) {
          float sd = q.x > 0.0 ? -1.0 : 1.0; vec4 a = vec4(0.0); vec3 n = abs(normalize(vCarN));      // reads the right way round on both sides
          if (artOn == 1) {
            float h = min(0.55, 1.7 / artAsp); vec2 uv = vec2(sd * (q.z + 0.45) / (h * artAsp), (q.y - 0.5) / h) + 0.5;
            if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) && ax > 0.12 && n.x > 0.25) a = texture2D(art, uv);
          } else a = texture2D(art, n.y > 0.8 ? vec2(q.x / (1.1 * artAsp), q.z / 1.1) : vec2(sd * q.z / (1.1 * artAsp), q.y / 1.1));
          c = mix(c, a.rgb, a.a);
        }
        diffuseColor.rgb = c; }`);
  };
  return m;
}
function ownCar(team, driver, my) {
  const body0 = OWN_BODY, look = { ...team, id: `own-${my.c1}${my.c2}${my.c3}`, primary: my.c1, secondary: my.c2, accent: my.c3, num: my.num };
  if (!body0.glb) return buildCar({ ...look, glb: null }, driver);       // not loaded (yet): the built-in design in your colours
  const built = buildCar({ ...body0, id: team.id, numMat: null, glb: body0.glb }, driver);
  built.group.updateMatrixWorld(true);
  const lm = lum(my.c1), ink = lm > 0.35 ? '#101114' : '#ffffff', hide = [];
  built.body.traverse(n => {
    if (!n.isMesh) return; const name = n.material?.name || '';
    if (/paint/i.test(name)) n.material = ownPaint(my, n.matrixWorld.clone());
    else if (/decal/i.test(name)) hide.push(n);
    else if (body0.numMat && n.material === body0.numMat) n.material = numberMaterial(body0, driver, ink);
  });
  for (const n of hide) n.parent.remove(n);
  return built;
}
export function buildCar(team, driver = null, my = null) {
  if (my) return ownCar(team, driver, my);
  if (team.glb) {
    const group = new THREE.Group(), body = new THREE.Group();
    const model = team.glb.clone(true); body.add(model); group.add(body);
    if (driver && team.numMat && driver.code !== NUM_ART[team.id]?.of && driver.num != null) {
      const m = numberMaterial(team, driver);
      model.traverse(n => { if (n.isMesh && n.material === team.numMat) n.material = m; });
    }
    const wheels = [];
    model.traverse(n => { const w = n.userData.wheel; if (w) wheels.push({ pivot: n, mesh: n.children[0], front: w.front, r: w.r }); });
    const drv = seatDriver(body, team, driver, team.seat || BUILT_IN_HEAD);
    return { group, body, wheels, wings: findWings(model), driver: drv, steerWheel: drv && mountWheel(body, team.seat || BUILT_IN_HEAD, team.swAt) };
  }
  const a = teamAssets(team), group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const shell = new THREE.Mesh(a.body, paint); shell.castShadow = true; body.add(shell);
  const wings = {};
  for (const k of WINGS) { const g = wings[k] = new THREE.Group(), m = new THREE.Mesh(a.wings[k], paint); m.castShadow = true; g.add(m); g.position.set(...wingAt[k]); body.add(g); }
  const numMat = driver?.num != null && driver.num !== team.num ? builtInNum(team, driver.num) : a.num;
  const drv = seatDriver(body, team, driver, BUILT_IN_HEAD);

  const num = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), numMat);
  num.rotation.set(-Math.PI / 2 + 0.2, 0, Math.PI); num.position.set(0, 0.552, 1.45); body.add(num);
  for (const sd of [1, -1]) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), a.name);
    n.rotation.y = sd * Math.PI / 2; n.position.set(sd * 0.53, 0.86 - wingAt.rw[1], -2.53 - wingAt.rw[2]); wings.rw.add(n);
    const n2 = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), numMat);
    n2.rotation.y = sd * Math.PI / 2; n2.position.set(sd * 0.01, 0.74, -1.75); body.add(n2);
  }

  const wheels = [];
  for (const [x, z, geo] of [[0.8, 1.75, a.front], [-0.8, 1.75, a.front], [0.78, -1.85, a.rear], [-0.78, -1.85, a.rear]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, TYRE_R, z);
    const mesh = new THREE.Mesh(geo, rubber); mesh.castShadow = true;
    pivot.add(mesh); group.add(pivot); wheels.push({ pivot, mesh, front: z > 0 });
  }
  return { group, body, wheels, wings, driver: drv, steerWheel: drv && mountWheel(body, BUILT_IN_HEAD) };
}
export const WHEEL_RADIUS = TYRE_R;
