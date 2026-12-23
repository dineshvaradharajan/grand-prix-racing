import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TEAMS, PATTERNS, buildCar, loadTeamModels, loadSteeringWheel, setTyres, setCarArt, WHEEL_RADIUS } from './car.js?v=24';
import { makeSky, makePost, makeParticles } from './fx.js?v=10';
import { buildScenery } from './scenery.js?v=10';
import { initMenu, sliders, SETUP } from './menu.js?v=23';
import { DRIVERS, driverOf, shortName, fullName, setOwnDriver } from './drivers.js?v=12';
import { makeGhost } from './ghost.js?v=1';
import { makeRadio } from './radio.js?v=11';
import { makePodium } from './podium.js?v=13';
import { makeIntro } from './intro.js?v=4';
import { makePitCrew } from './pitcrew.js?v=3';
import { setGearArt } from './suits.js?v=3';
import { makeAccount } from './account.js?v=1';
import { connect, cleanCode, DUEL_SERVER } from './net.js?v=2';
import { makeTrackside } from './trackside.js?v=11';

// ───────────────────────── config ─────────────────────────
const CAR_LEN = 5.6;            // metres, nose to tail
const HW = 11;                  // track half-width (22 m wide)
const KERB = 1.4;
const WALL = 11;                // run-off width from track edge to barrier
const VMAX = 92;                // m/s  (~330 km/h)
// Two cars per team: every entry is a team and one of its two drivers (k = 0 or 1).
const ENTRIES = TEAMS.flatMap(team => [0, 1].map(k => ({ team, k, id: `${team.id}-${k}` })));
const NCARS = ENTRIES.length;
const myEntry = () => ENTRIES.find(e => e.team === TEAMS[opts.team] && e.k === (opts.driver | 0));
// AI pace, fastest first; spread evenly over the 21 rivals
const skillAt = i => 0.985 - i * 0.0045;
// The circuits are drawn at this scale (layouts in TRACKS are in metres before scaling).
const TRACK_SCALE = 1.35;
const DIFFS = [{ n: 'Very easy', k: 0.85 }, { n: 'Easy', k: 0.9 }, { n: 'Medium', k: 0.955 }, { n: 'Hard', k: 1.0 }, { n: 'Very hard', k: 1.03 }];
// Phones and tablets start on Low graphics: High (2x resolution, 4096 shadows, MSAA) runs them out of memory.
const PHONE = matchMedia('(pointer: coarse)').matches;
// Phones load every car model with slimmed textures. The fallbacks below all switch themselves off again: each
// counts from its first failure and is forgotten three days later, whatever happens in between.
const Q = new URLSearchParams(location.search);
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } };
ls('gp-onecar', null);                                       // the old, permanent version of the one-car switch
// One fresh start: older builds mistook a tab that iOS had thrown away in the background for a crash, and could
// leave phones stuck on the built-in cars.
if (ls('gp-fb') !== '2') { for (const k of ['gp-loadfail', 'gp-crash', 'gp-gpulost']) ls(k, null); ls('gp-fb', '2'); }
const counter = (key, failed) => {                           // "n:firstFailureTime" in localStorage
  let [n, at] = (ls(key) || '0:0').split(':').map(Number);
  if (!(Date.now() - at < 3 * 864e5)) n = 0;
  if (failed) { if (!n) at = Date.now(); n++; }
  if (Q.has('allcars')) n = 0;
  ls(key, n ? `${n}:${at}` : null);
  return n;
};
const PB = window.prevBoot || '';
// The last visit died while car models were loading (not after the last one had arrived). Twice → for three days
// only the player's own car gets its detailed model (?allcars / ?onecar force either way).
const lowMem = counter('gp-loadfail', PHONE && /car model/.test(PB) && !/\((\d+)\/\1\)$/.test(PB)) >= 2;
// The device took the graphics memory away while the game was on screen (black 3D view): lighter car textures.
const GPU_LOST = counter('gp-gpulost', false);
// The last visit was killed (iOS closes a tab that uses too much memory: "Can't open this page"): step down.
// 1 crash → smaller textures and half the crowd, 2 → smaller still and no crowd, 3+ → smallest. Every car keeps
// its model. iPhones (small screens, less memory) start one step down.
const CRASHES = counter('gp-crash', PHONE && PB && !/closed$/.test(PB) && !/car model/.test(PB));   // (load crashes: gp-loadfail)
const SMALL_PHONE = PHONE && Math.min(screen.width, screen.height) < 600;
const LIGHT = Math.min(3, CRASHES + (SMALL_PHONE ? 1 : 0) + (GPU_LOST ? 1 : 0));
const CAR_TEX = [[512, 256], [384, 192], [256, 128], [192, 96]][LIGHT];
const CROWD = PHONE ? [1, 0.5, 0.2, 0][LIGHT] : 1;
const ONE_MODEL = PHONE && !Q.has('allcars') && (Q.has('onecar') || lowMem);

// Tuning (menu → Tuning). su: car setup, each -50…50. adv: your car and the race, in percent (100 = standard; sc and fail
// are on/off). pic: the picture. An online duel always runs on standard values, so it is fair.
const TUNE0 = { su: { wing: 0, bias: 0, bal: 0 }, adv: { grip: 100, down: 100, brake: 100, damage: 100, wear: 100, aggro: 100, sc: 1, fail: 1 }, pic: { bright: 100, contrast: 100, sat: 100, sunH: 37, sunA: 57 } };
const opts = { team: 0, track: 0, laps: 3, diff: 2, mode: 0, weather: 0, tyre: 1, assist: { brake: false, steer: false, abs: true, tc: true, line: true },
  gfx: PHONE ? 0 : 2, sound: 1, cam: 0, units: 0, touch: 0, driver: 0, radio: 2, wheel: 1, help: true, steerBy: 0, rounds: 10,   // steerBy (touch): 0 wheel, 1 buttons, 2 tilt
  my: { on: false, c1: '#e10600', c2: '#ffffff', c3: '#111318', pat: 0, num: 7, first: 'Your', last: 'Name' } };   // touch: 0 auto, 1 on, 2 off
// Choices saved before there were five rival levels and an intermediate tyre: same choice, new number.
const upgrade = sv => { if (sv.ver !== 2) { if (sv.diff !== undefined) sv.diff++; if (sv.tyre === 3) sv.tyre = 4; sv.ver = 2; } return sv; };
try { const sv = upgrade(JSON.parse(localStorage.getItem('gp-opts') || '{}')); Object.assign(opts, sv, { assist: { ...opts.assist, ...(sv.assist || {}) }, mode: opts.mode, my: { ...opts.my, ...(sv.my || {}) } }); } catch (e) { /* first run */ }
if (opts.wing !== undefined || opts.bias !== undefined) { opts.su = { wing: ((opts.wing ?? 1) - 1) * 50, bias: (1 - (opts.bias ?? 1)) * 50, bal: 0 }; delete opts.wing; delete opts.bias; }   // from the old three-step setup
for (const g in TUNE0) { const o = opts[g] || {}; opts[g] = Object.fromEntries(Object.entries(TUNE0[g]).map(([k, d]) => [k, Number.isFinite(o[k]) ? o[k] : d])); }
const saveOpts = () => { try { localStorage.setItem('gp-opts', JSON.stringify(opts)); } catch (e) { /* private mode */ } };
// Tyre compounds: g = dry grip, rate = how fast they wear (1 ≈ worn out after one race distance).
const COMPS = [
  { n: 'Soft', l: 'S', col: '#ff3b30', g: 1.035, rate: 1.6 }, { n: 'Medium', l: 'M', col: '#ffd23c', g: 1, rate: 1.05 },
  { n: 'Hard', l: 'H', col: '#f2f2f2', g: 0.97, rate: 0.75 },
  { n: 'Inter', l: 'I', col: '#35d05a', g: 0.93, rate: 1 }, { n: 'Wet', l: 'W', col: '#3ab7ff', g: 0.88, rate: 1 }];
const INTER = 3, WET = 4, rainTyre = k => k >= INTER;
// Tyre temperature windows (°C): full grip inside, less when cold or overheating. heat: how fast each compound warms.
const TWIN = [{ lo: 85, hi: 105, heat: 1.12 }, { lo: 90, hi: 110, heat: 1 }, { lo: 95, hi: 115, heat: 0.9 }, { lo: 60, hi: 88, heat: 0.92 }, { lo: 45, hi: 70, heat: 0.85 }];
const BLANKET = [70, 70, 70, 60, 50];                  // fitted straight from the tyre blankets
// Pit lane, in track samples relative to the start line: auto = where the car is taken over, in/out = speed-limited lane, box = where it stops.
const PIT = { auto: -80, in: -50, box: -15, out: 35, end: 48, side: 1, d: HW + 6, v: 22, gap: 3.4 };   // gap: samples between team boxes (~10 m)
const crewsOut = [];                               // crews still animating after their car has left
const ASSISTS = [['brake', 'Braking'], ['steer', 'Steering'], ['abs', 'ABS'], ['tc', 'Traction'], ['line', 'Racing line']];
const CAMS = ['CHASE', 'FAR CHASE', 'COCKPIT', 'T-CAM', 'TV', 'NOSE', 'HELICOPTER'];
// Safety car: a road-car model, so it keeps its real length (about 4.6 m) rather than being scaled to a grand prix car.
const SC_TEAM = { id: 'sc', model: 'assets/cars/safetycar.glb', len: 4.6, name: 'Safety Car', primary: '#d9dde2', secondary: '#20242a', accent: '#ffb300', num: 0, chip: '#ffb300' };
const WEATHERS = ['Dry', 'Changeable', 'Wet'];
// rain = how hard it is raining now (0..1), wet = how much water is on the track (follows rain slowly).
const wx = { rain: 0, wet: 0, target: 0, next: Infinity };
function setWeather() {
  const w = opts.weather;
  wx.rain = wx.wet = wx.target = w === 2 ? 1 : 0;
  wx.next = w === 1 ? 30 + Math.random() * 50 : Infinity;
}
// Grip multiplier for a car's tyres: compound, wear (falls off a cliff past ~85%), and slicks vs wets on a wet track.
// What a damaged wing does to the player's car, by speed (wings only work with air over them): no front wing and the
// nose stops answering (understeer); no rear wing and the back steps out (oversteer), with less drag on the straights.
function wingLoss(c, v) {
  const a = Math.min(1, v / 50) ** 1.5;
  return { front: 1 - 0.42 * c.dmg.fw * a, rear: c.dmg.rw * a };
}
function gripOf(c) {
  const k = COMPS[c.tyre.comp], w = c.tyre.wear;
  const wear = 1 - 0.12 * w * w - Math.max(0, w - 0.85) * 1.4;
  // on a damp track (20–75% wet) the intermediate is quickest; below that slicks, above it full wets
  const water = c.tyre.comp === WET ? 1 - 0.1 * wx.wet : c.tyre.comp === INTER ? 1 - 0.22 * wx.wet * wx.wet : 1 - 0.42 * wx.wet;
  const d = c.dmg, dmg = !d ? 1 : c.isPlayer ? 1 - 0.1 * d.fw - 0.12 * d.floor - 0.06 * d.rw : 1 - 0.3 * d.fw - 0.12 * d.floor - 0.18 * d.rw;   // (the player's wings: see wingLoss)
  return k.g * wear * water * dmg * tempGrip(c);
}
// A grand prix weekend: three timed practice sessions and qualifying, then a short sprint and the race (both gridded
// by qualifying). fp: what that practice session is for (the briefing says so).
const SESS = {
  fp1: { name: 'PRACTICE 1', timed: 180, fp: 'First look at the track. Learn the braking points and find the racing line.' },
  fp2: { name: 'PRACTICE 2', timed: 180, fp: 'Long runs. Try the tyres and see how fast they wear.' },
  fp3: { name: 'PRACTICE 3', timed: 180, fp: 'Last practice before qualifying. Fresh tyres and push for a fast lap.' },
  quali: { name: 'QUALIFYING', timed: 90 }, sprint: { name: 'SPRINT' }, race: { name: 'RACE' }, trial: { name: 'TIME TRIAL', timed: 1e6 } };   // trial: alone on track, for as long as you like
const PTS = { sprint: [8, 7, 6, 5, 4, 3, 2, 1], race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] };

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ───────────────────────── renderer / scene ─────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: !PHONE });
// The device can take the graphics memory back (iPad/iPhone under pressure): the 3D view goes black while the
// game runs on. Say so, remember it (lighter car textures next time) and reload on a tap.
$('game').addEventListener('webglcontextlost', e => {
  e.preventDefault();
  if (!document.hidden) { boot('graphics memory lost'); counter('gp-gpulost', true); }   // iOS frees background tabs' graphics: not a shortage
  const d = document.createElement('div'); d.id = 'gpuLost';
  d.innerHTML = '<b>GRAPHICS RESET</b><p>This device ran short of graphics memory. Tap to reload: the game will use lighter textures.</p>';
  d.onclick = () => location.reload(); document.body.appendChild(d);
  paused = true;
});
renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][opts.gfx] ?? 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
boot('renderer ready');

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9dcf0, 350, 2200);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 5000);
const post = makePost(renderer, scene, camera, opts.gfx ? 4 : 0);
const fx = makeParticles(scene);
boot('effects ready');
function applyGfx() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][opts.gfx]));
  renderer.setSize(innerWidth, innerHeight); post.resize(innerWidth, innerHeight);
  if (typeof sun !== 'undefined') { const m = [1024, 2048, 4096][opts.gfx]; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); sun.shadow.map?.dispose(); sun.shadow.map = null; } }
}
function applyPicture() {
  const P = opts.pic, U = post.grade.uniforms, h = P.sunH * Math.PI / 180, a = P.sunA * Math.PI / 180;
  U.bright.value = P.bright / 100; U.contrast.value = 1.06 * P.contrast / 100; U.sat.value = 1.2 * P.sat / 100;
  SUN_OFF.set(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)).multiplyScalar(126); sky.material.uniforms.sunDir.value.copy(SUN_OFF).normalize();
}
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); post.resize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const hemi = new THREE.HemisphereLight(0xdfeeff, 0x4a6a3a, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dc, 3.2);
const SUN_OFF = new THREE.Vector3(85, 75, 55);                   // low enough for long, defined shadows
sun.castShadow = true;
sun.shadow.mapSize.set(...Array(2).fill([1024, 2048, 4096][opts.gfx] ?? 4096));
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 320 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const sky = makeSky();
applyPicture();
scene.add(sky);

// rain: streaks in a box that follows the camera
const RAIN = 2400, RB = 60;
const rainPos = new Float32Array(RAIN * 6), rainSeed = new Float32Array(RAIN * 3);
for (let i = 0; i < RAIN; i++) { rainSeed[i * 3] = Math.random() * RB * 2 - RB; rainSeed[i * 3 + 1] = Math.random() * 30; rainSeed[i * 3 + 2] = Math.random() * RB * 2 - RB; }
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xc8d4e2, transparent: true, opacity: 0, depthWrite: false }));
rain.frustumCulled = false; scene.add(rain);
// Per-track dry colours (set in buildWorld) and the grey they fade to in the rain. All linear.
const SKY_DRY = [new THREE.Color(), new THREE.Color()], SKY_WET = [new THREE.Color(0x5d636c), new THREE.Color(0x9097a0)];
const FOG_DRY = new THREE.Color(0xc9dcf0), FOG_WET = new THREE.Color(0x8a9097);
let rainT = 0;
function updateWeather(dt, live) {
  if (live && opts.weather === 1) {
    if ((wx.next -= dt) <= 0) {
      wx.target = wx.target > 0.5 ? 0 : 0.6 + Math.random() * 0.4; wx.next = 50 + Math.random() * 70;
      showMsg(wx.target ? 'RAIN STARTING' : 'RAIN EASING', 2, true, wx.target ? 'Rain is starting. Careful, the grip is going away.' : 'The rain is easing off.');
    }
    wx.rain += clamp(wx.target - wx.rain, -dt / 8, dt / 8);
    wx.wet += clamp(wx.rain - wx.wet, -dt / 70, dt / 22);           // the track soaks in ~20 s, dries over ~a minute
  }
  const r = wx.rain, w = wx.wet;
  const U = sky.material.uniforms;
  U.top.value.lerpColors(SKY_DRY[0], SKY_WET[0], r); U.low.value.lerpColors(SKY_DRY[1], SKY_WET[1], r);
  U.cover.value = (TRACK.clouds ?? 0.35) + (1 - (TRACK.clouds ?? 0.35)) * Math.min(1, r * 1.4); U.overcast.value = Math.min(1, r * 1.2); U.time.value += dt;
  scene.fog.color.lerpColors(FOG_DRY, FOG_WET, r); scene.fog.far = 3400 - 2600 * r; scene.fog.near = 380 - 280 * r;
  sun.intensity = 3.2 * (1 - 0.75 * r); hemi.intensity = 0.75 * (1 + 0.2 * r);
  if (tarMat) { tarMat.roughness = 0.82 - 0.55 * w; tarMat.color.setScalar(1 - 0.35 * w); tarMat.envMapIntensity = 0.35 + 0.9 * w; }
  rain.visible = r > 0.02; rain.material.opacity = 0.55 * r;
  if (!rain.visible) return;
  rainT += dt;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, n = Math.floor(RAIN * Math.min(1, r * 1.3));
  for (let i = 0; i < RAIN; i++) {
    const o = i * 6;
    if (i >= n) { rainPos.fill(0, o, o + 6); continue; }
    const x = ((rainSeed[i * 3] - cx) % (2 * RB) + 3 * RB) % (2 * RB) - RB + cx, z = ((rainSeed[i * 3 + 2] - cz) % (2 * RB) + 3 * RB) % (2 * RB) - RB + cz;
    const y = cy - 6 + ((rainSeed[i * 3 + 1] - rainT * 22) % 30 + 30) % 30;
    rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x + 0.08; rainPos[o + 4] = y + 0.9; rainPos[o + 5] = z;
  }
  rainGeo.attributes.position.needsUpdate = true;
}

// Phone vibration (Android; iPhone browsers do not allow it). Off with the Vibration option.
const buzz = ms => { if (opts.buzz !== false && touchOn()) try { navigator.vibrate?.(ms); } catch {} };
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function noise(g, w, h, base, spread, n) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${(Math.random() * spread / 255).toFixed(3)})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
}

// ───────────────────────── track ─────────────────────────
// Original circuit layouts. Each is a closed loop of [x, z] control points in metres;
// the first point is the start/finish line and must sit on a straight.
const TRACKS = [
  { name: 'Silverlake', ground: '#4f8a3c', trees: 520, leaf: 0.31, skyTop: [0.16, 0.42, 0.86], skyLow: [0.79, 0.87, 0.95], fog: 0xc9dcf0, sun: 0xfff2dc, hills: '#58805a', clouds: 0.35,
    cp: [[100, -200], [250, -200], [350, -200], [450, -140], [470, -20], [380, 60], [250, 30], [180, 110], [260, 220], [150, 300],
      [0, 240], [-80, 120], [-200, 90], [-260, 200], [-400, 220], [-480, 100], [-460, -100], [-350, -200], [-200, -200], [-50, -200]] },
  { name: 'Monte Verde', ground: '#3d7a37', trees: 900, leaf: 0.34, skyTop: [0.12, 0.38, 0.8], skyLow: [0.82, 0.9, 0.93], fog: 0xcfe3e6, sun: 0xfff6e6, hills: '#4b7a52', clouds: 0.45,
    cp: [[0, -250], [200, -250], [400, -250], [560, -200], [620, -60], [560, 80], [400, 130], [300, 90], [200, 150], [60, 130],
      [-80, 180], [-260, 160], [-420, 200], [-560, 120], [-620, -40], [-560, -190], [-400, -250], [-200, -250]] },
  { name: 'Harbour', ground: '#5c6a61', trees: 140, leaf: 0.28, skyTop: [0.1, 0.15, 0.4], skyLow: [0.98, 0.64, 0.44], fog: 0xe3ad8e, sun: 0xffc995, hills: '#6d6670', clouds: 0.3, flora: 'city', barrier: ['#1b3f8b', '#f2f2f2', '#e8a400', '#f2f2f2'],
    cp: [[0, -150], [120, -150], [220, -150], [290, -110], [300, -30], [240, 20], [150, 10], [100, 60], [130, 140], [220, 170], [250, 250], [180, 310],
      [80, 290], [20, 220], [-60, 200], [-120, 260], [-220, 270], [-290, 200], [-270, 110], [-190, 70], [-180, -10], [-250, -60], [-240, -130], [-140, -150]] },
  { name: 'Desert Ridge', ground: '#c7a16c', trees: 110, leaf: 0.2, skyTop: [0.2, 0.5, 0.92], skyLow: [0.96, 0.89, 0.76], fog: 0xead9b9, sun: 0xfff0d0, hills: '#b5835a', clouds: 0.15, flora: 'desert', barrier: ['#d4202a', '#f2f2f2'],
    cp: [[0, -300], [200, -300], [380, -300], [480, -240], [480, -140], [400, -80], [250, -90], [120, -40], [100, 60], [180, 130], [340, 120], [460, 180],
      [480, 300], [380, 370], [200, 360], [0, 360], [-200, 360], [-380, 330], [-460, 230], [-400, 130], [-280, 120], [-200, 40], [-240, -60], [-360, -100],
      [-430, -200], [-360, -290], [-200, -300]] },
  { name: 'Lakeside Park', ground: '#4a8a40', trees: 650, leaf: 0.3, skyTop: [0.15, 0.45, 0.88], skyLow: [0.8, 0.89, 0.96], fog: 0xcde0ef, sun: 0xfff4e0, hills: '#55825c', clouds: 0.4,
    cp: [[0, -260], [180, -260], [360, -260], [500, -220], [560, -110], [520, 10], [420, 60], [380, 160], [440, 270], [380, 370], [240, 380], [140, 300], [40, 230], [-80, 280], [-220, 330], [-380, 300], [-470, 190], [-430, 70], [-320, 20], [-300, -90], [-380, -170], [-330, -250], [-180, -260]] },
  { name: 'Alpine Ring', ground: '#3f6f3c', trees: 1000, leaf: 0.36, skyTop: [0.1, 0.36, 0.82], skyLow: [0.85, 0.9, 0.95], fog: 0xd6e2ea, sun: 0xffffff, hills: '#7d8a8f', clouds: 0.55, barrier: ['#2a6fd4', '#f2f2f2'],
    cp: [[0, -300], [200, -300], [400, -300], [560, -260], [640, -150], [620, -10], [520, 70], [380, 60], [260, 120], [240, 240], [340, 320], [320, 430], [180, 470], [20, 420], [-60, 310], [-180, 250], [-330, 300], [-480, 260], [-560, 140], [-520, 0], [-560, -130], [-480, -250], [-320, -300], [-160, -300]] },
  { name: 'Neon Bay', ground: '#55605c', trees: 120, leaf: 0.3, skyTop: [0.09, 0.07, 0.3], skyLow: [0.92, 0.45, 0.6], fog: 0xc98aa6, sun: 0xffb3c8, hills: '#5d5570', clouds: 0.25, flora: 'city', barrier: ['#d4207a', '#f2f2f2', '#1fb5d6', '#f2f2f2'],
    cp: [[0, -200], [140, -200], [280, -200], [360, -150], [370, -60], [300, -10], [210, 0], [180, 80], [240, 150], [330, 180], [360, 270], [290, 340], [170, 340], [80, 280], [-20, 300], [-110, 360], [-230, 350], [-300, 270], [-260, 170], [-170, 120], [-200, 30], [-300, -20], [-320, -120], [-260, -190], [-130, -200]] },
  { name: 'Red Canyon', ground: '#b8693f', trees: 80, leaf: 0.18, skyTop: [0.22, 0.5, 0.9], skyLow: [0.97, 0.85, 0.7], fog: 0xe8c9a4, sun: 0xffe7c2, hills: '#a2502f', clouds: 0.1, flora: 'desert', barrier: ['#1c1c1c', '#f2c400'],
    cp: [[0, -350], [220, -350], [440, -350], [600, -300], [660, -170], [600, -40], [460, 0], [320, -40], [200, 20], [200, 150], [320, 220], [480, 230], [600, 320], [580, 450], [440, 510], [240, 480], [60, 420], [-120, 470], [-320, 480], [-500, 400], [-560, 250], [-460, 130], [-480, -20], [-600, -150], [-560, -300], [-400, -350], [-200, -350]] },
  { name: 'Coastal Run', ground: '#6b9a4b', trees: 300, leaf: 0.27, skyTop: [0.12, 0.48, 0.92], skyLow: [0.78, 0.9, 0.98], fog: 0xd2e6f4, sun: 0xfff6e0, hills: '#6f8f6a', clouds: 0.3, barrier: ['#0b6e4f', '#f2f2f2'],
    cp: [[0, -220], [200, -220], [400, -220], [600, -220], [760, -170], [820, -50], [740, 60], [580, 80], [440, 40], [300, 90], [260, 200], [120, 260], [-60, 240], [-220, 260], [-380, 220], [-480, 110], [-460, -20], [-540, -130], [-480, -220], [-300, -220], [-150, -220]] },
  { name: 'Kingswood', ground: '#5f7a3a', trees: 850, leaf: 0.08, skyTop: [0.2, 0.4, 0.75], skyLow: [0.88, 0.86, 0.8], fog: 0xd9d4c6, sun: 0xffe6c0, hills: '#7a6a45', clouds: 0.5,
    cp: [[0, -240], [160, -240], [320, -240], [460, -200], [500, -90], [430, 0], [470, 110], [560, 190], [530, 310], [400, 350], [280, 280], [180, 330], [60, 400], [-80, 380], [-140, 270], [-260, 220], [-400, 260], [-500, 170], [-460, 50], [-500, -80], [-440, -200], [-300, -240], [-150, -240]] },
  { name: 'Emerald Park', ground: '#3f8f45', trees: 700, leaf: 0.33, skyTop: [0.14, 0.44, 0.88], skyLow: [0.8, 0.9, 0.95], fog: 0xcfe2ec, sun: 0xfff4e0, hills: '#4f8658', clouds: 0.4, barrier: ['#0a8f4a', '#f2f2f2'],
    cp: [[0, -240], [128, -240], [257, -240], [385, -240], [433, -156], [451, -52], [440, 46], [394, 92], [340, 56], [299, -31], [237, -94], [148, -98], [70, -49], [0, 19], [-70, 78], [-135, 103], [-186, 61], [-218, -26], [-276, -91], [-362, -125], [-408, -174], [-385, -240], [-257, -240], [-128, -240]] },
  { name: 'Iron Valley', ground: '#62764a', trees: 600, leaf: 0.22, skyTop: [0.3, 0.42, 0.6], skyLow: [0.82, 0.84, 0.86], fog: 0xcfd5da, sun: 0xf4f1ea, hills: '#6a6f66', clouds: 0.75, barrier: ['#33383f', '#f2c400'],
    cp: [[0, -240], [144, -240], [288, -240], [432, -240], [461, -176], [407, -123], [299, -83], [208, -23], [144, 53], [123, 126], [181, 176], [276, 212], [334, 282], [329, 376], [278, 425], [214, 402], [152, 378], [102, 427], [63, 525], [2, 574], [-54, 523], [-70, 406], [-68, 265], [-65, 122], [-81, 0], [-142, -54], [-208, -6], [-248, 101], [-289, 189], [-314, 261], [-281, 333], [-249, 400], [-283, 468], [-354, 539], [-427, 576], [-483, 523], [-501, 398], [-497, 255], [-479, 130], [-433, 43], [-397, -23], [-420, -90], [-452, -163], [-432, -240], [-288, -240], [-144, -240]] },
  { name: 'Dune City', ground: '#cdb07a', trees: 90, leaf: 0.2, skyTop: [0.12, 0.2, 0.5], skyLow: [0.99, 0.72, 0.48], fog: 0xe8bd92, sun: 0xffd09a, hills: '#b58d62', clouds: 0.12, flora: 'desert', barrier: ['#0e7c86', '#f2f2f2'],
    cp: [[0, -240], [132, -240], [263, -240], [395, -240], [526, -240], [658, -240], [684, -181], [660, -115], [635, -41], [667, 31], [730, 96], [795, 161], [827, 227], [778, 273], [677, 268], [591, 222], [527, 159], [477, 75], [437, -20], [368, -87], [275, -95], [212, -35], [173, 65], [104, 132], [18, 135], [-23, 93], [3, 32], [26, -33], [-27, -86], [-132, -102], [-230, -83], [-289, -19], [-310, 88], [-334, 200], [-389, 252], [-446, 205], [-469, 91], [-470, -43], [-448, -160], [-395, -240], [-263, -240], [-132, -240]] },
  { name: 'Sakura Hills', ground: '#5a9a4a', trees: 800, leaf: 0.95, skyTop: [0.28, 0.52, 0.9], skyLow: [0.96, 0.88, 0.92], fog: 0xeadde4, sun: 0xfff0ee, hills: '#7d9a78', clouds: 0.35, barrier: ['#d8315b', '#f2f2f2'],
    cp: [[0, -240], [122, -240], [244, -240], [366, -240], [423, -181], [483, -114], [516, -44], [493, 18], [471, 75], [498, 136], [536, 209], [538, 296], [483, 352], [395, 356], [321, 319], [259, 294], [191, 320], [121, 336], [73, 284], [77, 199], [139, 142], [229, 106], [286, 50], [285, -29], [238, -78], [176, -66], [115, -44], [56, -62], [3, -77], [-43, -32], [-82, 50], [-148, 101], [-234, 92], [-294, 31], [-329, -56], [-374, -124], [-397, -180], [-366, -240], [-244, -240], [-122, -240]] },
  { name: 'Maple Creek', ground: '#73803c', trees: 850, leaf: 0.06, skyTop: [0.16, 0.42, 0.82], skyLow: [0.9, 0.88, 0.82], fog: 0xddd8cb, sun: 0xffe9c8, hills: '#8a6a40', clouds: 0.45, barrier: ['#b3261e', '#f2f2f2'],
    cp: [[0, -240], [136, -240], [272, -240], [408, -240], [461, -156], [480, -39], [461, 73], [407, 119], [342, 89], [262, 48], [161, 53], [75, 100], [1, 127], [-72, 94], [-139, 73], [-187, 125], [-203, 238], [-207, 372], [-226, 488], [-290, 549], [-384, 548], [-439, 504], [-417, 441], [-390, 368], [-419, 292], [-458, 210], [-450, 112], [-401, 31], [-371, -41], [-404, -113], [-436, -178], [-408, -240], [-272, -240], [-136, -240]] },
  { name: 'Highland Loop', ground: '#4c7040', trees: 900, leaf: 0.36, skyTop: [0.24, 0.4, 0.66], skyLow: [0.84, 0.88, 0.9], fog: 0xd2dade, sun: 0xfaf6ee, hills: '#66785f', clouds: 0.7, barrier: ['#1d3f9a', '#f2f2f2'],
    cp: [[0, -240], [126, -240], [252, -240], [378, -240], [504, -240], [529, -178], [503, -121], [448, -67], [382, -40], [311, -65], [247, -84], [205, -34], [177, 57], [134, 134], [109, 199], [132, 263], [149, 328], [105, 374], [20, 370], [-45, 307], [-64, 199], [-51, 91], [-8, 11], [24, -51], [-18, -95], [-106, -88], [-164, -23], [-183, 81], [-190, 201], [-195, 326], [-216, 430], [-277, 485], [-357, 483], [-398, 440], [-381, 384], [-361, 324], [-378, 260], [-396, 196], [-372, 131], [-351, 70], [-381, 11], [-426, -66], [-427, -163], [-378, -240], [-252, -240], [-126, -240]] },
  { name: 'Marina Nights', ground: '#4d5860', trees: 130, leaf: 0.3, skyTop: [0.04, 0.06, 0.22], skyLow: [0.5, 0.36, 0.62], fog: 0x7a6a92, sun: 0xd8d0ff, hills: '#3f4258', clouds: 0.2, flora: 'city', barrier: ['#6a2fd4', '#f2f2f2', '#16c5c5', '#f2f2f2'],
    cp: [[0, -240], [120, -240], [240, -240], [360, -240], [480, -240], [495, -186], [461, -127], [408, -72], [352, -44], [295, -62], [240, -82], [200, -43], [172, 37], [119, 81], [66, 42], [40, -37], [-14, -88], [-104, -87], [-163, -37], [-194, 44], [-254, 106], [-336, 115], [-383, 71], [-365, 5], [-341, -56], [-367, -114], [-389, -177], [-360, -240], [-240, -240], [-120, -240]] },
  { name: 'Palm Coast', ground: '#7aa04e', trees: 320, leaf: 0.28, skyTop: [0.08, 0.5, 0.95], skyLow: [0.76, 0.92, 0.98], fog: 0xd0eaf6, sun: 0xfffae8, hills: '#6f9a78', clouds: 0.25, barrier: ['#ff7a00', '#f2f2f2'],
    cp: [[0, -240], [131, -240], [262, -240], [393, -240], [524, -240], [655, -240], [675, -176], [634, -122], [550, -83], [490, -20], [488, 71], [527, 153], [547, 228], [509, 299], [449, 358], [390, 382], [341, 328], [308, 229], [268, 152], [242, 90], [263, 22], [284, -39], [240, -77], [146, -72], [62, -30], [-5, -1], [-68, -32], [-128, -71], [-192, -53], [-261, -21], [-323, -46], [-377, -107], [-411, -173], [-393, -240], [-262, -240], [-131, -240]] },
  { name: 'Thunder Plains', ground: '#a98a52', trees: 140, leaf: 0.14, skyTop: [0.2, 0.46, 0.86], skyLow: [0.94, 0.88, 0.76], fog: 0xe4d8bc, sun: 0xffefcf, hills: '#94714a', clouds: 0.5, flora: 'desert', barrier: ['#1d3f9a', '#f2f2f2', '#b3261e', '#f2f2f2'],
    cp: [[0, -240], [143, -240], [285, -240], [428, -240], [502, -169], [590, -121], [713, -106], [833, -86], [887, -33], [844, 22], [726, 48], [579, 51], [445, 65], [370, 135], [354, 256], [372, 374], [417, 459], [450, 529], [408, 583], [312, 592], [222, 549], [145, 475], [107, 395], [141, 328], [177, 264], [147, 195], [115, 122], [146, 47], [172, -21], [117, -72], [1, -92], [-113, -79], [-164, -27], [-139, 40], [-111, 111], [-162, 167], [-281, 188], [-406, 173], [-462, 116], [-436, 47], [-408, -24], [-436, -97], [-462, -168], [-428, -240], [-285, -240], [-143, -240]] },
  { name: 'Silver Pines', ground: '#55806a', trees: 1000, leaf: 0.42, skyTop: [0.18, 0.44, 0.84], skyLow: [0.9, 0.94, 0.97], fog: 0xdfe8ee, sun: 0xffffff, hills: '#8fa0a6', clouds: 0.55, barrier: ['#0a4f8f', '#f2f2f2'],
    cp: [[0, -240], [135, -240], [269, -240], [404, -240], [481, -169], [567, -116], [659, -83], [706, -36], [676, 23], [610, 85], [545, 125], [483, 103], [420, 42], [352, -28], [286, -59], [235, -6], [229, 84], [265, 160], [292, 225], [264, 293], [223, 377], [194, 477], [129, 546], [32, 551], [-22, 501], [-3, 428], [20, 358], [-4, 297], [-23, 233], [8, 167], [30, 105], [-21, 52], [-118, 14], [-197, -35], [-262, -69], [-330, -48], [-396, -27], [-442, -73], [-442, -161], [-404, -240], [-269, -240], [-135, -240]] },
];
let TRACK = TRACKS[0], TRACK_LEN = 0, N = 0, DS = 3, PX, PZ, TX, TZ, LX, LZ, KAP, LD;
function loadTrack(k) {
  TRACK = TRACKS[k];
  const curve = new THREE.CatmullRomCurve3(TRACK.cp.map(p => new THREE.Vector3(p[0] * TRACK_SCALE, 0, p[1] * TRACK_SCALE)), true, 'centripetal');
  TRACK_LEN = curve.getLength(); N = Math.round(TRACK_LEN / 3); DS = TRACK_LEN / N;
  PX = new Float32Array(N); PZ = new Float32Array(N); TX = new Float32Array(N); TZ = new Float32Array(N);
  LX = new Float32Array(N); LZ = new Float32Array(N); KAP = new Float32Array(N);
  const pts = curve.getSpacedPoints(N);
  for (let i = 0; i < N; i++) { PX[i] = pts[i].x; PZ[i] = pts[i].z; }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N;
    const dx = PX[b] - PX[a], dz = PZ[b] - PZ[a], l = Math.hypot(dx, dz);
    TX[i] = dx / l; TZ[i] = dz / l; LX[i] = TZ[i]; LZ[i] = -TX[i];
  }
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N;
    raw[i] = ((TX[b] - TX[a]) * LX[i] + (TZ[b] - TZ[a]) * LZ[i]) / (2 * DS);   // >0 : turning towards +L
  }
  for (let i = 0; i < N; i++) { let s = 0; for (let k2 = -5; k2 <= 5; k2++) s += raw[(i + k2 + N) % N]; KAP[i] = s / 11; }
  // racing line: lateral offset that hugs the inside of each corner, smoothed
  const rl = new Float32Array(N); LD = new Float32Array(N);
  for (let i = 0; i < N; i++) rl[i] = clamp(KAP[(i + 6) % N] * 260, -(HW - 1.6), HW - 1.6);
  for (let i = 0; i < N; i++) { let s = 0; for (let k2 = -8; k2 <= 8; k2++) s += rl[(i + k2 + N) % N]; LD[i] = s / 17; }
}
// Fastest speed at sample i that still lets a car slow down for every corner in the next ~200 m.
// ───────────────────────── F1 car model (player and AI alike) ─────────────────────────
// Grip grows with the square of speed (downforce): ~2.4 g in a hairpin, up to 5.6 g in a fast sweeper.
const GRAV = 9.81, MECH = 1.95, AERO = 0.00052, LAT_CAP = 5.6;
const latGrip = (v, dirty = 0, wing = 1) => GRAV * Math.min(LAT_CAP, MECH + AERO * wing * (1 - 0.2 * dirty) * v * v);
// Your car setup (chosen before each session, locked by parc fermé from qualifying to the race):
// rear wing trades downforce for drag; brake balance trades stopping power (front) for how much the car still turns while
// braking (rear); aero balance to the front turns in sharper but makes the rear looser.
const adv = k => duel ? 1 : sess === 'trial' && (k === 'damage' || k === 'wear') ? 0 : opts.adv[k] / 100;   // time trial: fresh tyres, no damage
// Career: your car is a touch quicker at a top team and slower at a back-marker (±1.5%).
const carPerf = c => season?.career ? 1 + 0.015 * (5 - TEAMS.indexOf(c.team)) / 5 : 1;
const setupOf = () => {
  const w = opts.su.wing / 50, b = opts.su.bias / 50, d = adv('down');
  return { w: { aero: (1 + 0.15 * w) * d, drag: (1 + 0.08 * w) * (1 + 0.2 * (d - 1)) }, b: { dec: (1 + 0.05 * b) * adv('brake'), turn: 0.15 + (b > 0 ? 0.13 : 0.1) * b }, bal: opts.su.bal / 50 };
};
// Braking: ~2 g at low speed, ~5.3 g from top speed, as downforce presses the tyres harder.
const B0 = 1.7, B1 = 0.00045;
const brakeDecel = v => GRAV * (B0 + B1 * v * v);
// Drive: traction-limited off the line (~1.3 g), power-limited higher up. Drag and rolling resistance balance the
// power at the top speed; boost adds power, DRS and the tow only cut drag (~345 km/h at most).
const DRAG = 0.00108, ROLL = 1.2;
const dragOf = (v, tow = 0, drs = false) => DRAG * (1 - 0.25 * tow) * (drs ? 0.88 : 1) * v * Math.abs(v) + Math.sign(v) * ROLL;   // DRS and the tow cut drag
const driveAcc = (v, top) => Math.min(GRAV * (1.3 + 0.0003 * v * v), top * (DRAG * top * top + ROLL) / Math.max(Math.abs(v), 1));
// Fastest speed to be doing here so every corner in the next ~250 m can be made, with grip scaled by s (tyres,
// weather, AI skill): corner speed from the downforce model, braking back from it with speed-dependent braking.
function aeroCornerSpeed(i, s, top, brakes = 1) {
  const L0 = s * GRAV * MECH, A = s * GRAV * AERO, CAP = s * GRAV * LAT_CAP, c1 = s * GRAV * B1 * Math.min(1, brakes), cc = B0 / B1;
  let vt = top;
  for (let k = 0; k < 90; k++) {
    const kap = Math.abs(KAP[(i + k) % N]);
    if (kap < 0.002) continue;
    const vc2 = Math.min(CAP / kap, kap > A ? L0 / (kap - A) : Infinity);
    const allowed = Math.sqrt((vc2 + cc) * Math.exp(2 * c1 * k * DS) - cc);
    if (allowed < vt) vt = allowed;
  }
  return vt;
}
function cornerSpeed(i, lat, brake, top) {
  let vt = top;
  for (let k = 0; k < 70; k++) {
    const kap = Math.abs(KAP[(i + k) % N]);
    if (kap < 0.002) continue;
    const allowed = Math.sqrt(lat / kap + 2 * brake * k * DS);
    if (allowed < vt) vt = allowed;
  }
  return vt;
}
const relS = prog => { let s = ((prog % N) + N) % N; if (s > N / 2) s -= N; return s; };          // samples from the start line, ±half a lap
const relGap = (o, c) => { let da = ((o.prog - c.prog) % N + N) % N; if (da > N / 2) da -= N; return da; };  // >0 when o is ahead of c
const idx = s => ((Math.floor(s) % N) + N) % N;
function trackPos(s, d, out) {
  const i = idx(s), j = (i + 1) % N, f = s - Math.floor(s);
  const lx = LX[i] + (LX[j] - LX[i]) * f, lz = LZ[i] + (LZ[j] - LZ[i]) * f;
  out.x = PX[i] + (PX[j] - PX[i]) * f + lx * d;
  out.z = PZ[i] + (PZ[j] - PZ[i]) * f + lz * d;
  out.th = Math.atan2(TX[i] + (TX[j] - TX[i]) * f, TZ[i] + (TZ[j] - TZ[i]) * f);
  return out;
}

function ribbon(d0, d1, y0, y1, vLen, keep) {
  const pos = [], uv = [], ind = [];
  for (let r = 0; r <= N; r++) {
    const i = r % N;
    pos.push(PX[i] + LX[i] * d0, y0, PZ[i] + LZ[i] * d0, PX[i] + LX[i] * d1, y1, PZ[i] + LZ[i] * d1);
    uv.push(0, r * DS / vLen, 1, r * DS / vLen);
    if (r < N && (!keep || keep(i))) { const a = 2 * r; ind.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ind); g.computeVertexNormals();
  return g;
}

const startLights = [];
let world = null, tarMat = null, lineMesh = null;
// Garage textures: a team-coloured door with the car number, and a name board above it.
const B_GARAGE = HW + WALL + 2;                    // the garage fronts (see scenery.js: block at B+9, 14 m deep)
function garageDoor(t) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#16191d'; g.fillRect(0, 0, w, h);
    g.fillStyle = t.primary; g.fillRect(0, 0, w, 40); g.fillStyle = t.accent; g.fillRect(0, 40, w, 8);
    g.fillStyle = 'rgba(255,255,255,0.06)'; for (let y = 56; y < h; y += 10) g.fillRect(8, y, w - 16, 2);
    g.fillStyle = t.chip; g.globalAlpha = 0.9; g.font = 'italic 900 120px Arial, sans-serif'; g.textAlign = 'center'; g.fillText(t.num, w / 2, 190);
  }, false);
}
// pit box board: team colours, the two drivers' surnames with their codes
function boxNames(t, ds) {
  return canvasTex(512, 176, (g, w, h) => {
    g.fillStyle = '#111317'; g.fillRect(0, 0, w, h); g.fillStyle = t.primary; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16);
    g.textBaseline = 'middle';
    ds.forEach((d, k) => {
      const y = 52 + k * 72;
      g.fillStyle = t.primary; g.fillRect(14, y - 26, 96, 52);
      g.fillStyle = lumHex(t.primary) > 0.5 ? '#111' : '#fff'; g.font = '900 34px Arial, sans-serif'; g.textAlign = 'center'; g.fillText(d.code, 62, y + 1);
      g.fillStyle = '#fff'; g.font = 'italic 900 48px Arial, sans-serif'; g.textAlign = 'left'; g.fillText(d.last.toUpperCase(), 128, y + 2);
    });
  }, false);
}
function groundNames(ds) {
  return canvasTex(512, 208, (g, w, h) => {
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = 'italic 900 70px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ds.forEach((d, k) => g.fillText(d.last.toUpperCase(), w / 2, 56 + k * 96));
  }, false);
}
function teamBoard(t) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = t.primary; g.fillRect(0, 0, w, h);
    g.fillStyle = t.secondary; g.fillRect(0, h - 22, w, 22); g.fillStyle = t.accent; g.fillRect(0, h - 28, w, 6);
    const dark = lumHex(t.primary) > 0.5;
    g.fillStyle = dark ? '#111' : '#fff'; g.font = '900 56px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t.name.toUpperCase(), w / 2, (h - 28) / 2 + 2);
  }, false);
}
function lumHex(c) { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; }
function buildWorld() {
  if (world) {
    scene.remove(world);
    world.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } });
  }
  world = new THREE.Group(); scene.add(world); startLights.length = 0;
  // the sky meets the fog at the horizon, so the far scenery melts into it
  SKY_DRY[0].setRGB(...TRACK.skyTop, THREE.SRGBColorSpace); SKY_DRY[1].set(TRACK.fog);
  FOG_DRY.set(TRACK.fog); scene.fog.color.set(TRACK.fog); sun.color.set(TRACK.sun); sky.material.uniforms.sunCol.value.set(TRACK.sun);
  const add = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = !!shadow; world.add(m); return m; };


  const tarTex = canvasTex(1024, 1024, (g, w, h) => {
    noise(g, w, h, '#36383d', 26, 160000);
    for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = 40 + Math.random() * 160, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${Math.random() < 0.5 ? '0,0,0,0.08' : '255,255,255,0.04'})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    const gr = g.createLinearGradient(0, 0, w, 0); [[0, 0], [.2, 0], [.32, .22], [.44, 0], [.56, 0], [.68, .22], [.8, 0], [1, 0]].forEach(([o, a]) => gr.addColorStop(o, `rgba(12,12,15,${a})`)); g.fillStyle = gr; g.fillRect(0, 0, w, h);   // rubbered-in line
  });
  const tarBump = canvasTex(256, 256, (g, w, h) => noise(g, w, h, '#808080', 120, 30000)); tarBump.colorSpace = THREE.NoColorSpace; tarBump.repeat.set(1, 4);
  tarMat = new THREE.MeshStandardMaterial({ map: tarTex, bumpMap: tarBump, bumpScale: 0.6, roughness: 0.82, envMapIntensity: 0.35 });
  add(ribbon(-HW, HW, 0.03, 0.03, 12), tarMat, true);

  // tarmac run-off outside the kerbs (lighter), then grass to the barrier
  const runTex = canvasTex(128, 128, (g, w, h) => noise(g, w, h, '#6b6e74', 24, 4000));
  const runMat = new THREE.MeshStandardMaterial({ map: runTex, roughness: 0.95, envMapIntensity: 0.2 });
  const corner = i => Math.abs(KAP[i]) > 0.0035;
  add(ribbon(HW, HW + 6, 0.02, 0.02, 6, corner), runMat, true);
  add(ribbon(-HW - 6, -HW, 0.02, 0.02, 6, corner), runMat, true);

  const white = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  add(ribbon(HW - 0.45, HW - 0.2, 0.045, 0.045, 1), white);
  add(ribbon(-HW + 0.2, -HW + 0.45, 0.045, 0.045, 1), white);

  const kerbTex = canvasTex(8, 64, (g, w, h) => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#d01616'; g.fillRect(0, 0, w, h / 2); });
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.7 });
  add(ribbon(HW, HW + KERB, 0.05, 0.09, 4, corner), kerbMat, true);
  add(ribbon(-HW - KERB, -HW, 0.09, 0.05, 4, corner), kerbMat, true);


  // pit lane beside the start straight: entry and exit ramps, the speed-limited lane and the pit box
  {
    const span = (a, b) => i => { const r = i > N / 2 ? i - N : i; return r >= a && r < b; };
    const ps = PIT.side, lane = (a, b) => ps > 0 ? [HW + a, HW + b] : [-HW - b, -HW - a];
    const pitTex = canvasTex(128, 128, (g, w, h) => noise(g, w, h, '#4a4d54', 22, 4000));
    const pitMat = new THREE.MeshStandardMaterial({ map: pitTex, roughness: 0.9, envMapIntensity: 0.25 });
    add(ribbon(...lane(3.5, 8.5), 0.035, 0.035, 6, span(PIT.in, PIT.out)), pitMat, true);
    // garage apron between the lane and the doors, and a low pit wall separating the lane from the track
    add(ribbon(...lane(8.5, WALL + 2.5), 0.03, 0.03, 6, span(PIT.in - 1, PIT.out + 1)), new THREE.MeshStandardMaterial({ color: 0x5c6068, roughness: 0.85 }), true);
    const pw = new THREE.MeshStandardMaterial({ color: 0xd7dade, roughness: 0.8, side: THREE.DoubleSide });
    for (const d of [2.2, 3.0]) add(ribbon(...[ps * (HW + d), ps * (HW + d)], 0, 1.0, 6, span(PIT.in + 2, PIT.out - 2)), pw, true);
    add(ribbon(...lane(2.2, 3.0), 1.0, 1.0, 6, span(PIT.in + 2, PIT.out - 2)), pw);
    add(ribbon(...lane(0, 8.5), 0.035, 0.035, 6, span(PIT.auto - 14, PIT.in)), pitMat, true);
    add(ribbon(...lane(0, 8.5), 0.035, 0.035, 6, span(PIT.out, PIT.end)), pitMat, true);
    add(ribbon(...lane(3.5, 3.7), 0.05, 0.05, 1, span(PIT.in, PIT.out)), white);
    add(ribbon(...lane(8.3, 8.5), 0.05, 0.05, 1, span(PIT.in, PIT.out)), white);
    // entry: chevrons and PIT IN lettering on the ramp, a dashed line marking where the lane starts, and a lit board
    const pitIn = canvasTex(256, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = 'italic 900 150px Arial, sans-serif'; g.textAlign = 'center';
      g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI); g.fillText('PIT', 0, -40); g.fillText('IN', 0, 120); g.restore();
    }, false);
    const chevron = canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = '#ffd400'; g.lineWidth = 34; g.lineJoin = 'miter';
      for (const y of [60, 150]) { g.beginPath(); g.moveTo(30, y + 70); g.lineTo(w / 2, y); g.lineTo(w - 30, y + 70); g.stroke(); }
    }, false);
    const decal = (tex, sAt, dOff, wd, ln) => {
      const i = idx(sAt), m = add(new THREE.PlaneGeometry(wd, ln), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(TX[i], TZ[i]) + Math.PI;
      m.position.set(PX[i] + LX[i] * ps * dOff, 0.06, PZ[i] + LZ[i] * ps * dOff); m.renderOrder = 2;
    };
    for (let k = 0; k < 3; k++) decal(chevron, PIT.auto - 8 + k * 5, HW + 3.2, 3.2, 3.2);
    decal(pitIn, PIT.auto + 10, HW + 4.6, 3.4, 6.8);
    for (let k = PIT.auto - 12; k < PIT.in; k += 4) add(ribbon(...lane(-0.1, 0.15), 0.05, 0.05, 1, span(k, k + 2)), white);
    {
      const i = idx(PIT.auto - 25), board = new THREE.Group();
      const sign = canvasTex(256, 128, (g, w, h) => {
        g.fillStyle = '#0a3aa8'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'italic 900 64px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('PIT', w / 2 - 34, h / 2 + 4); g.beginPath(); g.moveTo(w - 70, h / 2 - 30); g.lineTo(w - 22, h / 2); g.lineTo(w - 70, h / 2 + 30); g.fill();
      }, false);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({ map: sign, side: THREE.DoubleSide }));
      face.position.y = 3.4; board.add(face);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x9aa0a8 }));
      pole.position.y = 1.7; board.add(pole);
      board.position.set(PX[i] + LX[i] * ps * (HW + 9.5), 0, PZ[i] + LZ[i] * ps * (HW + 9.5));
      board.rotation.y = Math.atan2(TX[i], TZ[i]) + Math.PI; world.add(board);
    }
    // one garage per team: a door panel and a name board in team colours over each box, and a solid box on the lane
    const bayW = PIT.gap * DS - 0.7, face = B_GARAGE - 0.04;
    const edge = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const t of TEAMS) {
      const sAt = boxAt(t), bi = idx(Math.round(sAt)), yaw = Math.atan2(-ps * LX[bi], -ps * LZ[bi]);
      const at = (d, y) => new THREE.Vector3(PX[bi] + LX[bi] * ps * d, y, PZ[bi] + LZ[bi] * ps * d);
      const lineW = add(new THREE.PlaneGeometry(3.9, 6.9), edge);
      lineW.rotation.x = -Math.PI / 2; lineW.rotation.z = -Math.atan2(TX[bi], TZ[bi]); lineW.position.copy(at(PIT.d, 0.042));
      const box = add(new THREE.PlaneGeometry(3.4, 6.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(t.chip), transparent: true, opacity: 0.9 }));
      box.rotation.copy(lineW.rotation); box.position.copy(at(PIT.d, 0.047));
      const door = add(new THREE.PlaneGeometry(bayW, 5.2), new THREE.MeshStandardMaterial({ map: garageDoor(t), roughness: 0.6 }));
      door.position.copy(at(face, 2.6)); door.rotation.y = yaw;
      const board = add(new THREE.PlaneGeometry(bayW, 1.5), new THREE.MeshBasicMaterial({ map: teamBoard(t) }));
      board.position.copy(at(face - 0.02, 6.15)); board.rotation.y = yaw;
      // the two drivers of this box: a board hanging over the box (facing the cars coming down the lane) and their
      // names painted on the ground in the box
      const ds = (DRIVERS[t.id] || []).slice(0, 2), names = boxNames(t, ds);
      const hang = add(new THREE.PlaneGeometry(3.2, 1.1), new THREE.MeshBasicMaterial({ map: names, side: THREE.DoubleSide }));
      hang.position.copy(at(PIT.d + ps * 0.0, 4.6)); hang.rotation.y = Math.atan2(TX[bi], TZ[bi]) + Math.PI;
      for (const sx of [-1.7, 1.7]) {
        const rod = add(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), new THREE.MeshStandardMaterial({ color: 0x9aa0a8 }));
        rod.position.copy(at(PIT.d + sx * ps * 0.92, 5.8));
      }
      const paint = add(new THREE.PlaneGeometry(3.2, 1.3), new THREE.MeshBasicMaterial({ map: groundNames(ds), transparent: true }));
      paint.rotation.x = -Math.PI / 2; paint.rotation.z = -Math.atan2(TX[bi], TZ[bi]) + Math.PI / 2 * (ps > 0 ? 1 : -1);   // reads from the garage side paint.position.copy(at(PIT.d - ps * 0.2, 0.052));
    }
  }

  // racing line assist: green where you can be flat out, red where you should be braking
  {
    const v = new Float32Array(N), pos = [], colr = [], ind = [];
    for (let i = 0; i < N; i++) v[i] = Math.min(VMAX, Math.sqrt(24 / Math.max(Math.abs(KAP[i]), 1e-5)));
    for (let r = 2 * N; r >= 0; r--) { const i = r % N, n = (i + 1) % N; v[i] = Math.min(v[i], Math.sqrt(v[n] * v[n] + 2 * 28 * DS)); }
    for (let r = 0; r <= N; r++) {
      const i = r % N, n = (i + 1) % N, braking = v[i] > v[n] + 0.02, slow = v[i] < VMAX * 0.62;
      pos.push(PX[i] + LX[i] * (LD[i] - 0.3), 0.06, PZ[i] + LZ[i] * (LD[i] - 0.3), PX[i] + LX[i] * (LD[i] + 0.3), 0.06, PZ[i] + LZ[i] * (LD[i] + 0.3));
      const c = braking ? [1, 0.12, 0.08] : slow ? [1, 0.82, 0.1] : [0.15, 0.9, 0.35];
      colr.push(...c, ...c);
      if (r < N) { const a = 2 * r; ind.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(ind);
    lineMesh = add(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    lineMesh.renderOrder = 1;
  }

  // start / finish line + grid boxes
  const chk = canvasTex(64, 16, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 4, y * 4, 4, 4); } }, false);
  const line = add(new THREE.PlaneGeometry(HW * 2, 1.6), new THREE.MeshBasicMaterial({ map: chk }));
  line.rotation.set(-Math.PI / 2, 0, 0); line.rotation.z = Math.atan2(-LZ[0], LX[0]); line.position.set(PX[0], 0.05, PZ[0]);
  const tp = {};
  for (let k = 0; k < NCARS; k++) {
    trackPos(gridProg(k) + CAR_LEN / 2 / DS + 0.15, gridLane(k), tp);
    const box = add(new THREE.PlaneGeometry(2.6, 0.22), white);
    box.rotation.x = -Math.PI / 2; box.rotation.z = Math.atan2(-LZ[0], LX[0]); box.position.set(tp.x, 0.05, tp.z);
  }

  // gantry with the five start lights
  const steel = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.6 });
  const yaw = Math.atan2(-LZ[0], LX[0]);
  for (const s of [1, -1]) {
    const post = add(new THREE.BoxGeometry(0.5, 7.5, 0.5), steel); post.castShadow = true;
    post.position.set(PX[0] + LX[0] * s * (HW + 2.2), 3.75, PZ[0] + LZ[0] * s * (HW + 2.2));
  }
  const beam = add(new THREE.BoxGeometry((HW + 2.2) * 2, 1.3, 0.6), steel); beam.castShadow = true;
  beam.rotation.y = yaw; beam.position.set(PX[0], 7.2, PZ[0]);
  // Five columns of two big lights on a black board, facing the grid, plus repeater gantries beside the grid so
  // every car (and every camera) can see them go out. Each column shares one material, so all copies switch together.
  const board = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.7 });
  const lightMats = [...Array(5)].map(() => new THREE.MeshStandardMaterial({ color: 0x220505, emissive: 0xff1a0d, emissiveIntensity: 0 }));
  startLights.push(...lightMats);
  const bulbG = new THREE.SphereGeometry(0.42, 16, 12);
  const lightRow = (cx, cy, cz, lx, lz, tx, tz, size) => {
    const b = add(new THREE.BoxGeometry(5 * 1.25 * size + 0.4, 2.1 * size, 0.2), board);
    b.rotation.y = Math.atan2(-lz, lx); b.position.set(cx - tx * 0.35, cy, cz - tz * 0.35);
    for (let k = 0; k < 5; k++) for (const dy of [-0.5, 0.5]) {
      const bulb = add(bulbG, lightMats[k]); bulb.scale.setScalar(size);
      bulb.position.set(cx + lx * (k - 2) * 1.25 * size - tx * 0.5, cy + dy * size, cz + lz * (k - 2) * 1.25 * size - tz * 0.5);
    }
  };
  lightRow(PX[0], 6.4, PZ[0], LX[0], LZ[0], TX[0], TZ[0], 1);
  for (const back of [45, 95]) for (const sd of [1, -1]) {           // repeaters on poles beside the grid
    const j = idx(-back), x = PX[j] + LX[j] * sd * (HW + 1.6), z = PZ[j] + LZ[j] * sd * (HW + 1.6);
    const post = add(new THREE.BoxGeometry(0.25, 4.2, 0.25), steel); post.position.set(x, 2.1, z);
    lightRow(x, 4.4, z, LX[j], LZ[j], TX[j], TZ[j], 0.45);
  }

  // trackside boards
  const stands = [];
  buildScenery({ PX, PZ, TX, TZ, LX, LZ, KAP, LD, N, DS, HW, WALL, KERB, PIT, VMAX, track: TRACK, ribbon, canvasTex, noise, idx, add, world, stands });
  // advertising, marshal posts and spectators (trackside.js)
  trackside = makeTrackside({ PX, PZ, TX, TZ, LX, LZ, KAP, N, DS, HW, WALL, PIT, track: TRACK, canvasTex, idx, world, stands }, PHONE || opts.gfx === 0, CROWD);
  const gc = new THREE.Color(TRACK.ground); groundRGB = [gc.r * 1.15, gc.g * 1.1, gc.b];
  fx.clear();
}
let groundRGB = [0.5, 0.45, 0.35];
let trackside = null, marshalFlag = '';
function gridProg(k) { return -(3 + k * 3.2); }
function gridLane(k) { return k % 2 ? -3.6 : 3.6; }

// ───────────────────────── cars / race state ─────────────────────────
let cars = [], player = null;
let menuDim = false;
let state = 'loading', raceT = 0, cdT = 0, goAt = 0, camMode = 0, camTh = 0, menuT = 0;
let paused = false, muted = !opts.sound;
camMode = clamp(opts.cam | 0, 0, CAMS.length - 1);
let duel = null;                                  // the online duel, see below
let wk = null, sess = 'race', sessLaps = 3, sessDur = 0, flag = false;
// Qualifying is a knockout, like F1: Q1 with everyone (slowest 6 out), Q2 with 16 (slowest 6 out), Q3 with the
// top 10 for pole. Times reset each part. sessDur is the end time of the current part.
const Q_SEGS = [90, 75, 70];
let qs = null;
let season = null;                              // championship across all circuits
let sc = null, scAt = Infinity, scUsed = false; // safety car
let red = null, redUsed = false;                  // red flag
let vsc = null, vscN = 0;                          // virtual safety car: everyone slows to VSC_V, no overtaking
const VSC_V = 50;
const YEL_V = 55;                                  // yellow flag zone: every car held to ~200 km/h
// Every car slows for a yellow flag on its own: braking starts in time to be at YEL_V when the zone begins.
function yellowCap(c) {
  if (state !== 'race' || c.finished || duel) return Infinity;
  let cap = vsc ? VSC_V : Infinity;
  if (c.isPlayer && (sc || vsc || c.flag === 'yellow')) {                // no passing: hold behind the car in front
    for (const o of cars) {
      if (o === c || o.dnf || o.gone || o.pit || o.isSC && !sc || Math.abs(o.v) < 6 && !o.isSC) continue;
      const g = relGap(o, c) * DS;
      if (g > 0 && g < 40) cap = Math.min(cap, Math.max(0, o.v + (g - 12) * 0.6));
    }
  }
  const Y = trackside?.yellow; if (!Y || sc) return cap;
  const i = idx(c.prog), n = Math.round(250 / DS);
  for (let k = 0; k < n; k++) if (Y[(i + k) % N]) return Math.min(cap, Math.sqrt(YEL_V * YEL_V + 2 * 22 * k * DS));
  return cap;
}                                  // ~180 km/h top speed under the VSC
const timed = () => !!SESS[sess].timed;

// A season visits `len` circuits out of `pool` (the ones that existed when it began: saves from before were 10 and 10).
const rounds = (s = season) => s.len || 10, roundTrack = (s, k) => (s.start + k) % (s.pool || 10);
const newSeason = () => ({ round: 0, start: opts.track, pts: {}, len: opts.rounds, pool: TRACKS.length });
function newWeekend(full) {
  const k = DIFFS[opts.diff].k, me = myEntry(), rivals = ENTRIES.filter(e => e !== me);
  for (let i = rivals.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rivals[i], rivals[j]] = [rivals[j], rivals[i]]; }
  if (season?.career && !season.order) rivals.sort((a, b) => TEAMS.indexOf(a.team) + Math.random() * 2.5 - TEAMS.indexOf(b.team) - Math.random() * 2.5);   // career: the top teams are quicker
  if (season) { if (season.order) rivals.sort((a, b) => season.order.indexOf(a.id) - season.order.indexOf(b.id)); else season.order = rivals.map(e => e.id); }
  const sid = season ? (season.sid ||= String(Date.now())) : String(Date.now());
  wk = { sid, full, list: opts.mode === 5 ? ['trial'] : full ? ['fp1', 'fp2', 'fp3', 'quali', 'sprint', 'race'] : ['race'], i: 0, skill: {}, pts: {}, grid: opts.mode === 5 ? [me] : [...rivals, me] };
  rivals.forEach((e, i) => { wk.skill[e.id] = skillAt(i) * k; });
}
// kind: 'menu' (showroom grid) or a session id. Timed sessions spread the cars round the lap; races use the grid order.
function buildGrid(kind = 'menu') {
  setOwnDriver(opts.my.on ? { id: TEAMS[opts.team].id, k: opts.driver | 0, first: opts.my.first, last: opts.my.last, num: opts.my.num } : null);
  for (const o of crewsOut) scene.remove(o.crew.group); crewsOut.length = 0; for (const c of cars) { scene.remove(c.mesh); if (c.pit?.crew) scene.remove(c.pit.crew.group); }
  if (sc) { scene.remove(sc.car.mesh); sc = null; }
  cars = [];
  const me = myEntry(), menu = kind === 'menu' || !wk;
  const lineup = !menu && duel ? wk.grid : menu ? [...ENTRIES.filter(e => e !== me), me] : wk.grid;
  const spread = !menu && !!SESS[kind].timed;
  let ai = 0;
  lineup.forEach((e, slot) => {
    const isP = e === me, t = e.team;
    let prog = gridProg(duel && !menu ? 0 : slot), lane = gridLane(slot);          // a duel starts side by side
    if (spread) { if (isP) { prog = -3; lane = 0; } else { ai++; prog = -3 - ai * N / NCARS; lane = ai % 2 ? 2 : -2; } }
    const skill = isP ? 1 : (menu ? 0.9 : wk.skill[e.id]) * (spread ? 1 + (Math.random() - 0.5) * 0.016 : 1);
    const c = newCar(t, prog, lane, isP, skill, e);
    c.slotProg = prog; c.slotLane = lane;
    c.tyre.comp = isP ? opts.tyre : wetTyre() >= 0 ? wetTyre() : [0, 1, 1, 2][Math.floor(Math.random() * 4)];
    cars.push(c); if (isP) player = c;
  });
  camTh = player.th; raceT = 0;
  if (menu) { if (myBox) { scene.remove(myBox); myBox = null; } } else buildMyBox(me.team);
}
function newCar(team, prog, lane, isPlayer, skill, entry = null) {
  const drv = entry?.driver || driverOf(team, entry ? entry.k : 0), own = entry?.net ? entry.own : isPlayer && opts.my.on ? opts.my : null, built = buildCar(team, team.id === 'sc' ? null : drv, own);
  const c = { entry, name: shortName(drv), driver: drv, code: drv.code, team, isPlayer, dmg: { fw: 0, rw: 0, floor: 0 }, dmgCool: 0, skill, mesh: built.group, body: built.body, wheels: built.wheels, wings: built.wings, drv3d: built.driver, sw: built.steerWheel, css: own ? own.c1 : team.chip, own,
    prog, d: lane, lane: lane * 0.5, v: 0, x: 0, z: 0, th: 0, vx: 0, vz: 0, steer: 0, steerVis: 0,
    ti: 0, sPrev: 0, finished: false, finishT: 0, ers: 1, boost: false, onTrack: true, roll: 0,
    lapCount: Math.floor(prog / N), lapT: 0, last: 0, best: 0, valid: true,
    tyre: { comp: 1, wear: 0 }, pit: null, wantPit: false, pitReq: -1, stops: 0, pen: 0, lastPen: -9, tl: 0, tlCool: 0, brk: 0, lock: false, tow: 0,
    sRel: relS(prog), boxWarned: false, dnf: false, why: '', gone: false, failAt: Infinity, crashed: false, gravel: false };
  if (entry?.net) { c.net = { m: null, w: 0 }; duel.opp = c; }
  trackPos(c.prog, c.d, c);
  c.ti = idx(c.prog); c.sPrev = ((c.prog % N) + N) % N;
  scene.add(c.mesh); place(c, 0);
  return c;
}
const ghost = makeGhost(scene, buildCar);
// Called every step; returns true when the car has just crossed the line.
// ───────────────────────── sector times ─────────────────────────
// The lap is split in three equal sectors. Every car's sector times are kept: purple = the fastest anyone has done
// this session, green = the driver's own best, yellow = slower than their best. The HUD box shows the player's.
let secBest = [0, 0, 0];
function sectorCheck(c) {
  const rel = ((c.prog % N) + N) % N, k = Math.min(2, Math.floor(rel / (N / 3)));
  if (c.sec === undefined) { c.sec = k; c.secT0 = raceT; c.sBest = [0, 0, 0]; c.sNow = [null, null, null]; c.sCol = ['', '', '']; return; }
  if (k === c.sec) return;
  const done = c.sec, t = raceT - c.secT0, moved = (k - done + 3) % 3;
  c.sec = k; c.secT0 = raceT;
  if (moved !== 1 || c.lapCount < 0 || c.pit || t < 3) { if (k === 0) c.sNow = [null, null, null]; return; }   // out lap, pits, odd jumps
  let col = 'yellow';
  if (!secBest[done] || t < secBest[done]) { secBest[done] = t; col = 'purple'; }
  else if (!c.sBest[done] || t < c.sBest[done]) col = 'green';
  if (!c.sBest[done] || t < c.sBest[done]) c.sBest[done] = t;
  c.sNow[done] = t; c.sCol[done] = col;
  if (c.isPlayer && col === 'purple' && timed() && sess !== 'trial') say('purple', [['ENG', pick([`Purple sector ${done + 1}!`, `Fastest sector ${done + 1} of anyone. Keep it going.`, `That's purple in sector ${done + 1}.`])]], { prio: 1, cool: 12 });
  if (k === 0) { c.sLast = [...c.sNow]; c.sNow = [null, null, null]; }   // lap done: it becomes the dimmed reference
}
function sectorHUD(p) {
  if (p.sec === undefined) return;
  const cells = $('sectors').children;
  for (let k = 0; k < 3; k++) {
    const el = cells[k], b = el.lastElementChild;
    if (k === p.sec && p.lapCount >= 0) { el.className = 'run'; b.textContent = (raceT - p.secT0).toFixed(1); }
    else if (p.sNow[k] != null) { el.className = p.sCol[k]; b.textContent = p.sNow[k].toFixed(3); }
    else if (p.sLast && p.sLast[k] != null) { el.className = 'old ' + p.sCol[k]; b.textContent = p.sLast[k].toFixed(3); }
    else { el.className = ''; b.textContent = '–'; }
  }
}
function lapCheck(c) {
  const ln = Math.floor(c.prog / N);
  if (ln <= c.lapCount) return false;
  const prev = c.lapCount; c.lapCount = ln;
  const bank = () => { c.last = raceT - c.lapT; if (!c.best || c.last < c.best) { c.best = c.last; if (c.trace) c.bestTrace = c.trace.slice(); } };
  if (c.isPlayer && timed()) {
    // a record needs a dry track and a car that is not tuned beyond standard
    const t = prev >= 0 && c.valid && !c.pitLap ? raceT - c.lapT : 0, fair = wx.wet < 0.05 && ['grip', 'down', 'brake'].every(k => opts.adv[k] <= 100);
    c.record = ghost.lap(t, fair, `${c.driver.first} ${c.driver.last} · ${c.own ? 'My car' : c.team.name}`); c.pitLap = false;
  }
  if (timed()) { if (prev >= 0) { if (c.valid) bank(); else c.last = 0; } c.lapT = raceT; c.valid = true; }
  else if (ln >= 1) { bank(); c.lapT = raceT; }
  if (c.trace) c.trace.fill(-1);
  return true;
}
// The tyre walls carry the colour of the compound the car is on (again after a stop, or when the detailed model arrives).
function showTyres(c) {
  if (c.team.id === 'sc' || c.tyreOn === c.tyre.comp && c.tyreMesh === c.mesh) return;
  c.tyreOn = c.tyre.comp; c.tyreMesh = c.mesh; setTyres(c.wheels, COMPS[c.tyre.comp].col);
}
function place(c, dt) {
  const R = c.rep, flip = R ? R.flip : c.crash?.flip || 0;
  c.mesh.position.set(c.x, 0.03 + (R ? R.y : c.crash?.y || 0) + (1 - Math.cos(flip)) * 0.5 + Math.abs(Math.sin(flip)) * 0.45, c.z); c.mesh.rotation.y = c.th; c.mesh.rotation.z = flip; c.body.rotation.z = c.roll;
  if (dt > 0) {                                             // the car dives on the brakes and squats on the power
    const acc = clamp((c.v - (c.vWas ?? c.v)) / dt, -60, 25); c.vWas = c.v; c.acc = (c.acc || 0) + (acc - (c.acc || 0)) * Math.min(1, 9 * dt);
    c.body.rotation.x = clamp(-c.acc * 0.00045, -0.012, 0.024);
    c.heat = clamp((c.heat || 0) + (c.acc < -18 ? 1.3 : -0.45) * dt, 0, 1);   // brake discs
  }
  const lost = R ? R.lost : c.lost || 0, bent = R ? R.bent : c.bent || 0;
  c.wheels.forEach((w, k) => {
    w.mesh.rotation.x += bent >> k & 1 ? 0 : c.v * dt / (w.r || WHEEL_RADIUS); if (w.front) w.pivot.rotation.y = c.steerVis + (bent >> k & 1 ? 0.35 : 0);
    w.pivot.visible = !(lost >> k & 1); w.pivot.rotation.z = bent >> k & 1 ? Math.sign(w.pivot.position.x) * 0.38 : 0;   // torn off / broken suspension
  });
  showWings(c, R ? R.wings : wingCode(c), !R && dt > 0);
  if (!c.pit) c.body.position.y = !R && !c.crash && c.v > 12 && Math.abs(c.d) > HW - 0.2 && Math.abs(c.d) < HW + KERB && !(c.isPlayer && (camMode === 2 || camMode === 3 || camMode === 5)) ? Math.random() * 0.018 : 0;   // rattles over the kerbs
  if (c.sw) c.sw.rotation.z = -c.steerVis * 2.4;                     // the steering wheel turns with the front wheels
}

// ───────────────────────── wings ─────────────────────────
// The wings you see are the wings the car has: a light hit bends one, past 45% half the front wing snaps off (the side
// that was hit) or the rear wing hangs loose, past 80% it is gone. The piece that flies away is the car's own wing.
// Code: bit 0 left front gone, bit 1 right front gone, bit 2 front bent, bits 3–4 rear wing (0 fine, 1 bent, 2 hanging, 3 gone).
function wingCode(c) {
  const { fw, rw } = c.dmg, L = (c.fwSide || 1) > 0;
  return (fw >= 0.8 ? 3 : fw >= 0.45 ? (L ? 1 : 2) : 0) | (fw > 0.15 ? 4 : 0) | (rw >= 0.8 ? 3 : rw >= 0.45 ? 2 : rw > 0.15 ? 1 : 0) << 3;
}
function showWings(c, code, fly) {
  const was = c.wst; if (!c.wings || was === code) return;
  c.wst = code;
  const parts2 = c.wings.split ? c.wings.split(code > 0) : true;      // (the built-in cars always have theirs separate)
  const gone = { fwL: code & 1, fwR: code & 2, rw: code >> 3 === 3 }, had = { fwL: was & 1, fwR: was & 2, rw: was >> 3 === 3 };
  for (const k in gone) { const g = c.wings[k]; if (!g) continue; if (fly && was !== undefined && gone[k] && !had[k]) throwWing(c, g); g.visible = !gone[k] && parts2; }
  const { fwL, fwR, rw } = c.wings, bend = code & 4 ? 1 : 0, r = code >> 3;
  if (fwL) fwL.rotation.set(bend * 0.05, 0, bend * -0.07);       // drooping tips
  if (fwR) fwR.rotation.set(bend * 0.05, 0, bend * 0.07);
  if (rw) rw.rotation.set(r === 2 ? -0.45 : r ? -0.1 : 0, 0, r === 2 ? 0.3 : r ? 0.07 : 0);
}
function throwWing(c, g) {
  if (c.pit) return;
  c.mesh.updateMatrixWorld(true);
  const m = g.clone(true); g.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.visible = true; scene.add(m);
  const vx = c.crash ? c.crash.vx : Math.sin(c.th) * c.v, vz = c.crash ? c.crash.vz : Math.cos(c.th) * c.v, q = () => Math.random() - 0.5, rear = g === c.wings.rw;
  addPart({ m, v: new THREE.Vector3(vx * 0.72 + q() * 7, 2.5 + Math.random() * (rear ? 5 : 3), vz * 0.72 + q() * 7), w: new THREE.Vector3(q() * 14, q() * 10, q() * 14), t: 0, r: rear ? 0.12 : 0.07, flat: true });
}

// ───────────────────────── replay ─────────────────────────
// The last 40 s of every session is kept (every car, ten times a second) and can be watched from the results screen
// from trackside TV cameras, or from behind your car.
const REC = { f: [], acc: 0 }, REC_MAX = 400;
function recFrame(dt) {
  if ((REC.acc += dt) < 0.1) return;
  REC.acc = 0;
  const a = new Float32Array(cars.length * 10);
  cars.forEach((c, i) => { a.set([c.x, c.z, c.th, c.v, c.steerVis || 0, c.crash?.y || 0, c.crash?.flip || 0, wingCode(c), c.lost || 0, c.bent || 0], i * 10); });
  REC.f.push({ t: raceT, a, vis: cars.map(c => c.mesh.visible) });
  if (REC.f.length > REC_MAX) REC.f.shift();
}
let replay = null, garageView = false;
function startReplay() {
  if (REC.f.length < 20) return;
  replay = { fov: camera.fov, t: REC.f[0].t, cam: 0, keep: cars.map(c => [c.x, c.z, c.th, c.v, c.steerVis || 0, c.mesh.visible]), tvAt: -1 };
  show('results', false); show('hud', false); $('replayBar').classList.remove('hidden'); radio.clear();
}
function endReplay() {
  if (!replay) return;
  cars.forEach((c, i) => { const k = replay.keep[i]; if (!k) return; [c.x, c.z, c.th, c.v, c.steerVis] = k; c.mesh.visible = k[5]; c.rep = null; place(c, 0); });
  camera.fov = replay.fov; camera.updateProjectionMatrix();
  replay = null; $('replayBar').classList.add('hidden'); show('results', true);
}
function updateReplay(dt) {
  const F = REC.f; replay.t += dt;
  if (replay.t >= F[F.length - 1].t) replay.t = F[0].t;      // loops
  let j = 1; while (j < F.length - 1 && F[j].t < replay.t) j++;
  const A = F[j - 1], B = F[j], u = clamp((replay.t - A.t) / Math.max(1e-3, B.t - A.t), 0, 1);
  cars.forEach((c, i) => {
    const o = i * 10; if (o >= A.a.length) return;
    c.x = A.a[o] + (B.a[o] - A.a[o]) * u; c.z = A.a[o + 1] + (B.a[o + 1] - A.a[o + 1]) * u;
    c.th = A.a[o + 2] + wrapPi(B.a[o + 2] - A.a[o + 2]) * u; c.v = A.a[o + 3]; c.steerVis = A.a[o + 4];
    c.rep = { y: A.a[o + 5] + (B.a[o + 5] - A.a[o + 5]) * u, flip: A.a[o + 6] + (B.a[o + 6] - A.a[o + 6]) * u, wings: A.a[o + 7], lost: A.a[o + 8], bent: A.a[o + 9] };
    c.mesh.visible = A.vis[i]; place(c, dt);
  });
  const left = F[F.length - 1].t - replay.t;
  $('replayT').textContent = `−${left.toFixed(1)} s`;
}
function replayCamera() {
  const p = player;
  if (replay.cam === 1) {                                   // behind the car
    const bx = Math.sin(p.th), bz = Math.cos(p.th);
    camera.position.set(p.x - bx * 9, 3.2, p.z - bz * 9); camera.lookAt(p.x + bx * 6, 1, p.z + bz * 6);
  } else {
    // TV cameras stand beside the track every ~110 m; the nearest one ahead films the car until it passes
    let i = idx(p.prog ?? 0); { let best = 1e18; for (let k = 0; k < N; k++) { const dx = p.x - PX[k], dz = p.z - PZ[k], q = dx * dx + dz * dz; if (q < best) { best = q; i = k; } } }
    const step = Math.max(1, Math.round(110 / DS)), ci = (Math.round(i / step + 0.35) * step) % N;
    const side = KAP[ci] > 0 ? -1 : 1, off = HW + WALL * 0.55;     // on the run-off, inside the barriers
    camera.position.set(PX[ci] + LX[ci] * side * off, 3.4, PZ[ci] + LZ[ci] * side * off);
    camera.lookAt(p.x, 1, p.z);
    const dd = Math.hypot(camera.position.x - p.x, camera.position.z - p.z);
    camera.fov = clamp(60 * 40 / Math.max(40, dd), 12, 60); camera.updateProjectionMatrix();
  }
  if (replay.cam === 1 && camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  sky.position.copy(camera.position);
  sun.target.position.set(p.x, 0, p.z); sun.position.set(p.x + SUN_OFF.x, SUN_OFF.y, p.z + SUN_OFF.z);
}
$('replayBtn').onclick = startReplay;
$('replayExit').onclick = endReplay;
$('replayCam').onclick = () => { if (replay) replay.cam = 1 - replay.cam; };

// ───────────────────────── input ─────────────────────────
const keys = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyC') nextCam(1);
  if ((e.code === 'Enter' || e.code === 'Space') && state === 'podium') endPodium();
  if (e.code === 'KeyQ') cyclePit();
  if (watch && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) watchCar(e.code === 'ArrowLeft' ? -1 : 1);
  if (e.code === 'KeyL' && state === 'race' && !watch) toggleLimiter();
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'KeyR' && state === 'race' && !player.pit && !watch) resetPlayer();
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state === 'race' || state === 'countdown' || state === 'formation')) setPaused(!paused);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// Cameras: C steps through them (a strip shows the list), the pause menu picks one directly, B looks behind.
let camStripT = 0;
function nextCam(dir = 1) { setCam((camMode + dir + CAMS.length) % CAMS.length); }
function setCam(k) {
  camMode = k; opts.cam = k; saveOpts();
  if (state === 'menu') return;
  const el = $('camStrip');
  el.innerHTML = CAMS.map((c, i) => `<span class="${i === k ? 'on' : ''}">${c}</span>`).join('');
  el.classList.remove('hidden'); camStripT = 1.8;
  renderPauseCams();
}
function renderPauseCams() {
  const el = $('pauseCams');
  el.innerHTML = CAMS.map((c, i) => `<button class="${i === camMode ? 'on' : ''}" data-k="${i}">${c[0] + c.slice(1).toLowerCase()}</button>`).join('');
  el.querySelectorAll('button').forEach(b => { b.onclick = () => { camMode = +b.dataset.k; opts.cam = camMode; saveOpts(); renderPauseCams(); }; });
}
// Q cycles the pit request: Soft → Medium → Hard → Wet → cancel. With a request the car is steered into the pits next time round;
// without one you can still drive into the pit lane yourself and pick the tyre in the box.
function cyclePit() {
  const p = player;
  if (watch || state !== 'race' || p.finished) return;
  if (p.pit) { if (p.pit.comp === null) choosePitTyre(recTyre(p)); return; }
  p.pitReq = p.pitReq >= COMPS.length - 1 ? -1 : p.pitReq + 1; p.wantPit = p.pitReq >= 0;
  showMsg(p.wantPit ? `PIT REQUEST · ${COMPS[p.pitReq].n.toUpperCase()}` : 'PIT CANCELLED', 1.2, false, p.wantPit ? `Copy, box this lap. ${COMPS[p.pitReq].n} tyres are ready.` : 'Copy, stay out. Pit stop cancelled.');
}
// Team radio for each kind of penalty: [engineer, driver] pairs, one picked at random.
const PEN_RADIO = {
  'TRACK LIMITS': [["That's five seconds for track limits. Keep it inside the white lines.", 'Copy. The kerbs are so tempting.'],
    ['Penalty for track limits, five seconds. We have to stay inside now.', 'Understood.']],
  'CAUSING A COLLISION': [['Five second penalty for causing a collision. Keep it clean.', 'What? They braked early!'],
    ['The stewards have given us five seconds for the contact.', "That's harsh. I was alongside."]],
  'PASSING THE SAFETY CAR': [['Five seconds for passing the safety car. Stay behind it until the line.', 'Sorry, I misjudged it.']],
  'OVERTAKING UNDER SAFETY CAR': [["That's a five second penalty, overtaking under the safety car. Hold position until the green flag.", 'Copy. I thought they were slowing for the pits.'],
    ['Five seconds for passing under the safety car. No more overtaking until the restart.', 'Understood, sorry.']],
  'OVERTAKING UNDER YELLOW': [['Penalty, five seconds. You overtook under yellow flags.', "I didn't see the flag!"],
    ['Five seconds for overtaking under yellow. Lift in the yellow zones.', 'Copy.']],
  'PIT LANE SPEEDING': [["Five second penalty, speeding in the pit lane. Limiter on before the white line next time.", 'Copy. I hit the button late.'],
    ['Speeding in the pit lane, five seconds. The limiter has to be on all the way to the exit line.', 'Ugh. Understood.']],
  'VSC SPEEDING': [['Five seconds, too fast under the virtual safety car. Keep to the delta.', 'I thought it was ending!']],
  'OVERTAKING UNDER VSC': [['Five second penalty for overtaking under the VSC. No passing until green.', 'Copy, sorry.']],
  'JUMP START': [['Jump start! Five seconds. You moved before the lights went out.', 'Too keen, sorry guys.']],
  'WALL CONTACT': [['Five seconds for hitting the wall. Keep it off the barriers.', 'Copy. It bit me there.'],
    ['The stewards have given us five seconds, wall contact. Clean laps now.', 'Understood.']],
  'IGNORING BLUE FLAGS': [["Five seconds for ignoring blue flags. When you see blue, let them through.", 'They were too far back to move over!'],
    ['The stewards have given us five seconds for blue flags. Let the leaders past.', 'Copy, copy.']],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
// ── penalty points and grid penalties
// Every time penalty also puts points on the driver's licence (kept between visits). After a sprint or race the
// stewards hand out grid penalties for the next race start: an unserved time penalty (retired with it), three
// or more penalties in one race, a new power unit after an engine failure, and 12 licence points (that would be
// a race ban; here it means the back of the grid, and the points are wiped).
const LIC_PTS = { 'VSC SPEEDING': 2, 'OVERTAKING UNDER VSC': 2, 'PIT LANE SPEEDING': 0, 'OVERTAKING UNDER YELLOW': 3, 'CAUSING A COLLISION': 2, 'OVERTAKING UNDER SAFETY CAR': 2, 'PASSING THE SAFETY CAR': 2, 'IGNORING BLUE FLAGS': 1, 'TRACK LIMITS': 1 };
const licence = (() => { try { return JSON.parse(ls('gp-licence') || '{}'); } catch (e) { return {}; } })();
const saveLicence = () => ls('gp-licence', JSON.stringify(licence));
const gridPen = {};            // entry id → { places, why: [] }, waiting for the next race start
let gridApplied = [];          // what was applied to the coming grid: { e, places, why, from, to }
function addGridPen(c, places, why) {
  const g = gridPen[c.entry.id] || (gridPen[c.entry.id] = { places: 0, why: [] });
  g.places = Math.min(99, g.places + places); g.why.push(why);
}
function stewards() {                                   // after a sprint or race: decide the grid penalties
  const notes = [];
  for (const c of cars) {
    if (c.isSC || !c.entry || c.isPlayer) continue;
    const add = (n, why) => { addGridPen(c, n, why); notes.push({ c, n, why }); };
    if (c.dnf && c.pen > 0) add(3, 'UNSERVED TIME PENALTY');
    if ((c.penCount || 0) >= 3) add(5, 'REPEATED OFFENCES');
    if (c.dnf && /ENGINE|POWER UNIT/.test(c.why)) add(10, 'NEW POWER UNIT');
    if ((licence[c.entry.id] || 0) >= 12) { add(99, '12 PENALTY POINTS'); licence[c.entry.id] = 0; }
  }
  saveLicence();
  return notes;
}
function applyGridPens() {                              // before the sprint or race start: move the penalised cars back
  gridApplied = [];
  if (!wk || !Object.keys(gridPen).length) return;
  const list = Object.entries(gridPen).sort((a, b) => a[1].places - b[1].places);
  for (const [id, g] of list) {
    const e = wk.grid.find(x => x.id === id); if (!e) continue;
    const from = wk.grid.indexOf(e); wk.grid.splice(from, 1);
    const to = Math.min(wk.grid.length, from + g.places); wk.grid.splice(to, 0, e);
    gridApplied.push({ e, places: g.places, why: g.why.join(', '), from: from + 1, to: to + 1 });
    delete gridPen[id];
  }
}
const surname = c => (c.driver && c.driver.last) || c.name;
// FIA race control: penalties and deleted laps appear in a blue box under the session banner, like the stewards'
// messages on a broadcast. One at a time, each for a few seconds.
const fiaQ = []; let fiaT = 0;
function fia(head, text) {
  fiaQ.push([head, text]); if (fiaQ.length === 1) fiaNext();
}
function fiaNext() {
  const box = $('fia'); clearTimeout(fiaT);
  if (!fiaQ.length) { box.classList.remove('show'); return; }
  const [head, text] = fiaQ[0];
  $('fiaHead').textContent = head; $('fiaText').textContent = text; box.classList.add('show');
  fiaT = setTimeout(() => { fiaQ.shift(); box.classList.remove('show'); fiaT = setTimeout(fiaNext, 400); }, 6000);
}
const fiaWho = c => `CAR ${c.driver?.num ?? c.team.num} (${c.code || c.name})`;
function penalise(sec, why, c = player) {
  if (watch) return;
  // Lenient stewards for the player: the first offence of a race is only a warning, and never more than two
  // time penalties a race. No licence points and no grid penalties.
  if (c.isPlayer) {
    if (!c.warned) { c.warned = true; c.lastPen = raceT; fia('RACE CONTROL', `WARNING FOR ${fiaWho(c)} · ${why} · NO PENALTY`); say('warn', [['ENG', `Just a warning for ${why.toLowerCase()}. No penalty.`]], { prio: 2, cool: 4 }); return; }
    if ((c.penCount || 0) >= 2) { c.lastPen = raceT; return; }
  }
  fia("STEWARDS' DECISION", `${sec} SECOND TIME PENALTY FOR ${fiaWho(c)} · ${why}`);
  const lp = c.isPlayer ? 0 : LIC_PTS[why] || 0;
  window.__penLog?.push(`${Math.round(raceT)}s ${c.code || 'YOU'} ${why}`);   // (tests only)
  c.penCount = (c.penCount || 0) + 1;
  if (c.entry && lp) { licence[c.entry.id] = (licence[c.entry.id] || 0) + lp; saveLicence(); }
  if (!c.isPlayer) {
    c.pen += sec; c.lastPen = raceT; showMsg(`${c.code || c.name} · ${sec}s PENALTY · ${why}`, 2.4, false, `Race control: ${surname(c)}, ${sec} second penalty for ${why.toLowerCase()}.`);
    // tell the player when it matters: a car within a few places of us
    const ord = order(), me = ord.indexOf(player), them = ord.indexOf(c);
    if (!player.dnf && Math.abs(me - them) <= 3) {
      const gap = Math.abs(relGap(c, player) * DS / Math.max(c.v, 30)).toFixed(1), ahead = them < me;
      say('penAI', [['ENG', `${surname(c)} has a ${sec} second penalty for ${why.toLowerCase()}. P${them + 1}, ${gap} seconds ${ahead ? 'ahead. Stay within five and that place is ours' : 'behind. Just keep them behind'}.`], ['DRV', ahead ? 'Copy, pushing.' : 'Copy.']], { prio: 2, cool: 6 });
    }
    return;
  }
  player.pen += sec; player.lastPen = raceT; showMsg(`${sec}s PENALTY · ${why}${lp ? ` · +${lp} PT${lp > 1 ? 'S' : ''}` : ''}`, 2.6, true);
  const [eng, drv] = PEN_RADIO[why] ? pick(PEN_RADIO[why]) : [`We have a ${sec} second penalty for ${why.toLowerCase()}.`, 'Copy.'];
  const tot = licence[player.entry.id] || 0;
  const licTxt = lp ? ` And ${lp} penalty point${lp > 1 ? 's' : ''} on the licence, ${tot} in total.${tot >= 12 ? ' That is twelve, we will start from the back next race.' : tot >= 9 ? ' Careful, twelve means the back of the grid.' : ''}` : '';
  const third = player.penCount === 3 ? ' That is three penalties today, the stewards will give us a grid penalty for the next race.' : '';
  say('pen', [['ENG', `${eng} It's added at the end${player.pen > sec ? `, that's ${player.pen} seconds in total` : ''}.${licTxt}${third}`], ['DRV', drv]], { prio: 2, cool: 4 });
}
// ───────────────────────── damage ─────────────────────────
// Front wing, rear wing and floor, 0–1 each. Damage costs grip (see gripOf); wings are replaced at a pit stop, the floor is not.
function addDamage(c, part, amt, side = 0) {               // side: which half of the front wing took it (+1 left)
  amt *= adv('damage');
  if (amt <= 0.02 || c.isSC || c.net || c.dnf || state !== 'race') return;
  const before = c.dmg[part], after = Math.min(1, before + amt);
  if (part === 'fw' && before < 0.45) c.fwSide = side || c.fwSide || (Math.random() < 0.5 ? 1 : -1);
  c.dmg[part] = after;
  if ((part === 'fw' || part === 'rw') && before < 0.45 && after >= 0.45) dropDebris(c);   // a wing breaks up
  const fx0 = Math.sin(c.th), fz0 = Math.cos(c.th), off = part === 'fw' ? 2.7 : part === 'rw' ? -2.5 : 0, v = Math.max(0, c.v);
  for (let e = 0; e < 16; e++) {
    const r = () => (Math.random() - 0.5) * 6;
    if (e % 3) fx.emit(false, c.x + fx0 * off, 0.4, c.z + fz0 * off, fx0 * v * 0.4 + r(), 1 + Math.random() * 3, fz0 * v * 0.4 + r(), 1.2, 0.12, 0.1, 0.07, 0.07, 0.08, 1, 1.2, 9);
    else fx.emit(true, c.x + fx0 * off, 0.3, c.z + fz0 * off, fx0 * v * 0.5 + r(), 1 + Math.random() * 2, fz0 * v * 0.5 + r(), 0.3, 0.12, 0.04, 6, 3.2, 1, 1, 3, 9);
  }
  if (c.dmg.floor >= 1 || c.dmg.fw + c.dmg.rw + c.dmg.floor >= 2.2) { retire(c, 'DAMAGE'); return; }   // too damaged to go on
  if (c.isPlayer) damageRadio(part, before, after);
  else if (after > 0.35 && before <= 0.35 && !timed()) {
    const ord = order(), gap = ord.indexOf(c) - ord.indexOf(player);
    if (Math.abs(gap) <= 2) say('rivalDmg' + c.code, [['ENG', `${c.name} ${gap < 0 ? 'ahead' : 'behind'} has ${PART[part]} damage. They'll have to pit.`]], { prio: 1, cool: 30 });
  }
}
const PART = { fw: 'front wing', rw: 'rear wing', floor: 'floor' };
function damageRadio(part, a, b) {
  const lvl = x => x > 0.8 ? 3 : x > 0.45 ? 2 : x > 0.15 ? 1 : 0, L = lvl(b);
  if (L <= lvl(a)) return;
  const box = () => { const p = player; if (!p.wantPit && !p.pit && !timed() && p.prog < (sessLaps - 0.8) * N) { p.wantPit = true; p.pitReq = recTyre(p); } };
  const M = {
    fw: [null,
      [['DRV', 'Touched something there. The front wing feels a bit off.'], ['ENG', 'Copy, we can see light front wing damage. The car is fine, keep pushing.']],
      [['DRV', 'Half the front wing is gone! Big understeer!'], ['ENG', 'Understood. Box this lap, box this lap. We will change the nose.']],
      [['DRV', "I've lost the whole front wing! It won't turn!"], ['ENG', 'Box, box. Brake early. Bring it in, new nose is ready.']]],
    rw: [null,
      [['DRV', 'Someone hit me from behind!'], ['ENG', 'Yes, we saw it. Small rear wing damage, we are checking the data.']],
      [['DRV', 'The rear wing is hanging off!'], ['ENG', 'We see it. The rear will be loose in the fast corners. Box this lap.']],
      [['DRV', 'The rear wing is gone! The rear is so loose!'], ['ENG', 'Copy, no rear wing. Easy in the corners, box, box.']]],
    floor: [null,
      [['DRV', 'Contact! Is the car okay?'], ['ENG', "Some floor damage. It's costing about two tenths a lap. Stay out."]],
      [['ENG', "Floor damage is big, we're losing a lot of downforce. Manage it, we can patch some of it at the stop."]],
      [['DRV', 'The car is really bad now.'], ['ENG', "Understood. Big floor damage. Bring it home, every point counts."]]],
  };
  say('dmg' + part + L, M[part][L], { prio: L >= 2 ? 3 : 2, cool: 999 });
  if (L >= 2 && part !== 'floor') box();
  showMsg(`${PART[part].toUpperCase()} DAMAGE`, 1.8, true);
}
// ───────────────────────── pit stops ─────────────────────────
// A car in the pits is driven along the lane: ramp out to the lane, 80 km/h limit, stop in the box, change tyres, rejoin.
const smooth = t => t * t * (3 - 2 * t);
const boxAt = team => PIT.box + (TEAMS.indexOf(team) - (TEAMS.length - 1) / 2) * PIT.gap;   // one box per team along the lane
// The tyre the pit wall suggests: wets in the wet, otherwise the hardest one that still makes sense for the laps left.
// Which rain tyre the track asks for, looking a little ahead (rain building or easing off): inter, wet, or -1 for slicks.
function wetTyre() {
  const w = wx.target > 0.5 ? Math.max(wx.wet, wx.target * 0.95) : wx.wet - 0.15;
  return w > 0.75 ? WET : w > 0.2 ? INTER : -1;
}
function recTyre(c) {
  if (wetTyre() >= 0) return wetTyre();
  if (timed()) return 0;
  const left = (sessLaps - c.lapCount - 1) / Math.max(1, sessLaps);
  const k = left > 0.55 ? 2 : left > 0.25 ? 1 : 0;
  return needsSecond(c) && k === c.tyre.comp ? (k === 2 ? 1 : k === 1 ? (left > 0.35 ? 2 : 0) : 1) : k;   // a second compound if we still need one
}
const mustStop = p => needsSecond(p) && sessLaps - p.lapCount - 1 <= Math.max(2, Math.round(sessLaps * 0.3));
// comp = null: the player drove in without choosing; the tyre is picked in the box.
function enterPit(c, comp) {
  const s = relS(c.prog);
  c.pit = { ph: 'in', t: 0, total: 1, comp, d0: c.d, s0: Math.min(s, PIT.in - 12), wait: 0, crew: null, lim: c.isPlayer || !(state === 'race' && !timed() && Math.random() < 0.04) };   // yours switches on by itself   // a few AI get it wrong
  c.wantPit = false; c.pitReq = -1;
  if (c.isPlayer) { pitPanel(true); const b = $('limBtn'); b.classList.remove('hidden'); b.classList.add('on'); }
  else if (state === 'race' && !timed() && !stratRival(c)) {
    const ord = order(), i = ord.indexOf(c), me = ord.indexOf(player);
    if (i === me - 1) say('rivalPit', [['ENG', `${c.name} ahead is pitting. Push now, this is your chance.`]], { prio: 1, cool: 25 });
    else if (i === me + 1) say('rivalPit', [['ENG', `${c.name} behind has pitted. Keep pushing.`]], { prio: 1, cool: 25 });
  }
}
// Pit crew for a stop (pitcrew.js): the whole team round the car, animated through the stop.
function addCrew(c) {
  const P = c.pit, next = P.comp ?? recTyre(c);
  const spark = (x, y, z) => { for (let e = 0; e < 5; e++) fx.emit(true, x, y, z, (Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4, 0.25, 0.12, 0.04, 6, 3.2, 1, 1, 3, 9); };
  const crew = makePitCrew(c.team, COMPS[c.tyre.comp].col, COMPS[next].col, spark);
  const at = trackPos(boxAt(c.team), PIT.side * PIT.d, {});          // waiting in the box before the car gets there
  crew.group.position.set(at.x, c.mesh.position.y, at.z); crew.group.rotation.y = at.th; scene.add(crew.group);
  if (c.isPlayer && myBox) myBox.userData.wait.visible = false;
  P.el = 0;
  return crew;
}
// figures: [x, z, standing]; kneeling wheel crew face the car (x != 0), standing ones face along z
function crewGroup(team, spots, facing) {
  const g = new THREE.Group(), suit = new THREE.MeshStandardMaterial({ color: team.primary, roughness: 0.7 }), helm = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
  const kneel = new THREE.CapsuleGeometry(0.16, 0.36, 3, 8), stand = new THREE.CapsuleGeometry(0.16, 0.78, 3, 8), head = new THREE.SphereGeometry(0.13, 10, 8);
  for (const [x, z, up] of spots) {
    const m = new THREE.Group(), b = new THREE.Mesh(up ? stand : kneel, suit), h = new THREE.Mesh(head, helm);
    b.position.y = up ? 0.55 : 0.36; h.position.y = up ? 1.22 : 0.8; b.castShadow = h.castShadow = true;
    if (!up) b.rotation.x = 0.35 * Math.sign(-x || 1);
    m.add(b, h); m.position.set(x, 0, z);
    m.rotation.y = facing ?? (x ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : 0); g.add(m);
  }
  return g;
}
// The player's own garage: a floating YOUR BOX marker over the box, a lit frame round the name board
// and the crew waiting in front of the garage until the car arrives.
let myBox = null;
function buildMyBox(team) {
  if (myBox) { scene.remove(myBox); myBox = null; }
  const ps = PIT.side, sAt = boxAt(team), p = trackPos(sAt, ps * PIT.d, {}), bi = idx(Math.round(sAt));
  const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.th;
  // local frame: +z along the lane, +x towards L (the pit side when PIT.side = 1)
  const side = ps;                                           // +x side of the car is the garage side when ps = 1
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 96, (c, w, h) => {
    c.fillStyle = '#ffd400'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 16); c.fill();
    c.fillStyle = '#111'; c.font = '900 50px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('YOUR BOX', w / 2, h / 2 + 2);
  }, false), depthTest: false }));
  sign.scale.set(3.4, 1.27, 1); sign.position.y = 3.3; sign.renderOrder = 5; g.add(sign);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4), new THREE.MeshBasicMaterial({ color: 0xffd400 }));
  arrow.rotation.x = Math.PI; arrow.position.y = 2.0; g.add(arrow);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(2.4 * DS - 0.1, 2.1), new THREE.MeshBasicMaterial({ color: 0xffd400 }));
  frame.position.set(side * (B_GARAGE - PIT.d - 0.01), 6.15, 0); frame.rotation.y = -side * Math.PI / 2; g.add(frame);
  // crew lined up in front of the garage, facing the lane
  const wait = crewGroup(team, [-2.2, -1.1, 0, 1.1, 2.2, 0.55, -0.55].map((z, k) => [side * (k < 5 ? 4.6 : 5.6), z, 1]), -side * Math.PI / 2);
  g.add(wait);
  g.userData = { sign, arrow, wait };
  scene.add(g); myBox = g;
}
function updateMyBox(t) {
  if (!myBox) return;
  const { sign, arrow } = myBox.userData, b = Math.sin(t * 3) * 0.25;
  sign.position.y = 3.3 + b; arrow.position.y = 2.0 + b;
  const near = player && (player.pit || (relS(player.prog) > PIT.auto - 40 && relS(player.prog) < PIT.out));
  const want = player && (player.pit || player.wantPit || player.boxWarned || player.tyre.wear > 0.55);
  sign.visible = arrow.visible = !!near && !!want && !(player.pit && player.pit.ph !== 'in');
}
function updatePit(c, dt) {
  const P = c.pit, s = relS(c.prog), L = PIT.side * PIT.d, exitD = PIT.side * (HW - 2.5);
  if (P.ph === 'box') {
    c.v = 0;
    if (P.crew) { if (P.comp !== null) P.el += dt; c.body.position.y = 0.07 * P.crew.update(P.el, P.total, P.slow ?? -1); }
    if (c.isPlayer) { const t = $('pitTimer'); t.classList.remove('hidden', 'done'); t.lastElementChild.textContent = (P.el || 0).toFixed(1); }
    if (P.comp === null) {                                   // waiting for the player to pick a tyre
      P.wait += dt;
      if (P.wait > 6) choosePitTyre(recTyre(c));
    } else if ((P.t -= dt) <= 0) {
      c.body.position.y = 0;
      if (c.isPlayer) { const t = $('pitTimer'); t.classList.add('done'); t.lastElementChild.textContent = P.total.toFixed(2) + 's'; setTimeout(() => t.classList.add('hidden'), 2500); }
      c.tyre = { comp: P.comp, wear: 0 }; c.stops++; P.ph = 'out'; c.boxWarned = false;
      if (P.repair) { if (c.dmg.fw > 0.12) c.dmg.fw = 0; if (c.dmg.rw > 0.2) c.dmg.rw = 0; }
      c.dmg.floor *= 0.5;                                    // and the floor is patched up
      if (c.isPlayer) say('stop', [['ENG', `Good stop, ${P.total.toFixed(1)} seconds.${P.repair ? ' New wing is on.' : ''} Go, go, go! Watch the pit limiter.`]], { prio: 2, cool: 5 });
      if (P.crew) { crewsOut.push({ team: c.team, crew: P.crew, el: P.el, total: P.total, slow: P.slow ?? -1 }); P.crew = null; }   // the crew stands up and steps back as the car leaves
      if (c.isPlayer && myBox) myBox.userData.wait.visible = true;
      if (c.isPlayer) { showMsg('GO GO GO', 1.2); pitPanel(false); }
    }
  } else {
    // Pit limiter: on, the car holds PIT.v (80 km/h) through the lane. Off, it carries ~30% too much: speeding.
    const lv = P.lim ? PIT.v : PIT.v * 1.32;
    let vt = lv;
    if (s < PIT.in) vt = Math.max(lv, Math.sqrt(lv * lv + 2 * 26 * (PIT.in - s) * DS));
    if (P.ph === 'in') {
      // teammates share the box: if the other car is being serviced, stop just behind and wait
      const mate = cars.find(o => o !== c && o.team === c.team && o.pit && o.pit.ph === 'box');
      const dist = (boxAt(c.team) - (mate ? 2.8 : 0) - s) * DS;
      const busy = cars.some(o => o !== c && o.team === c.team && o.pit?.crew) || crewsOut.some(o => o.team === c.team);
      if (!P.crew && !busy && dist < 90 && c.isPlayer) P.crew = addCrew(c);   // our crew comes out to wait for us
      if (P.crew) P.crew.update(-1, 3);
      vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 10 * dist)) + (mate ? 0 : 0.6));
      if (mate && dist < 0.3) { vt = 0; c.v = 0; }
      if (dist < 0.3 && !mate) {
        P.ph = 'box'; c.v = 0; if (!P.crew) P.crew = addCrew(c); P.crew.group.position.set(c.mesh.position.x, P.crew.group.position.y, c.mesh.position.z); P.el = 0;
        if (P.comp !== null) startService(c);
      }
    }
    if (P.ph === 'out' && s > PIT.out) vt = VMAX * 0.75;
    pitSpeedCheck(c, s);
    if (c.isPlayer && state === 'race') {
      // The limiter comes on by itself: the car brakes to the limit by the entry line and holds it to the box (and
      // stops there). Brake to go slower. Switch the limiter off (L or the button) and the speed is yours: speeding.
      const thr = keys.KeyW || keys.ArrowUp, brk = keys.KeyS || keys.ArrowDown || keys.Space;
      const top = P.lim ? vt : P.ph === 'out' && s > PIT.out ? VMAX * 0.8 : VMAX * 0.6;
      if (c.v > top) c.v = Math.max(top, c.v - 30 * dt);
      else c.v = clamp(c.v + (brk ? -32 : thr || P.lim ? 14 : -3) * dt, 0, top);
      if (P.ph === 'in' && (boxAt(c.team) - s) * DS < 25) c.v = Math.max(c.v, Math.min(vt, 3));   // always reaches the box
    } else c.v = c.v < vt ? Math.min(vt, c.v + 16 * dt) : Math.max(vt, c.v - 30 * dt);
  }
  c.prog += c.v * dt / DS;
  const sn = relS(c.prog);
  c.d = sn < PIT.in ? P.d0 + (L - P.d0) * smooth(clamp((sn - P.s0) / (PIT.in - P.s0), 0, 1))
    : sn > PIT.out ? L + (exitD - L) * smooth(clamp((sn - PIT.out) / (PIT.end - PIT.out), 0, 1)) : L;
  trackPos(c.prog, c.d, c);
  c.roll *= 0.9; c.steerVis *= 0.9;
  if (c.isPlayer) {
    c.vx = Math.sin(c.th) * c.v; c.vz = Math.cos(c.th) * c.v; c.ti = idx(c.prog); c.sPrev = ((c.prog % N) + N) % N;
    c.onTrack = true; c.steer = 0; c.boost = false; c.ers = clamp(c.ers + 0.05 * dt, 0, 1);
  }
  if (P.ph === 'out' && sn >= PIT.end) { if (c.isPlayer) $('limBtn').classList.add('hidden'); c.pit = null; c.lane = 0; if (c.isPlayer) { camTh = c.th; pitPanel(false); } }
}
// Between the pit entry and exit lines the limit is PIT.v. Over it by more than ~4 km/h: speeding.
function pitSpeedCheck(c, s) {
  const P = c.pit;
  if (c.isPlayer) {
    if (!P.lim && s < PIT.in && !P.warned) { P.warned = true; say('lim', [['ENG', 'Limiter, limiter! Pit limiter on before the line!']], { prio: 3, cool: 2 }); }
    if (P.ph === 'out' && s > PIT.out && P.lim && !P.offSaid) { P.offSaid = true; P.lim = false; say('limOff', [['ENG', 'Past the line, limiter off. Push!']], { prio: 1, cool: 3 }); }
  }
  if (P.lim && s >= PIT.in && s <= PIT.out) c.v = Math.min(c.v, PIT.v);   // a limiter that is on holds the limit exactly
  if (P.sped || s < PIT.in || s > PIT.out || c.v <= PIT.v + 1.2) return;
  P.sped = true;
  const kmh = Math.round(c.v * 3.6), lim = Math.round(PIT.v * 3.6);
  if (state === 'race' && !timed()) { if (c.isPlayer || Math.random() < 0.2) penalise(5, 'PIT LANE SPEEDING', c); }
  else if (c.isPlayer) say('pen', [['ENG', `Pit lane speeding, ${kmh} in an ${lim} zone. That's a fine for the team. Use the limiter!`], ['DRV', 'Sorry guys.']], { prio: 2, cool: 4 });
}
$('limBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); toggleLimiter(); });
function toggleLimiter() {
  const P = player.pit;
  if (!P || P.ph === 'box') return;
  P.lim = !P.lim; $('limBtn').classList.toggle('on', P.lim);
}
function startService(c) {
  const P = c.pit;
  if (P.crew) P.crew.setNew(COMPS[P.comp].col);
  P.total = P.t = 2.1 + Math.random() * 0.7 + (c.isPlayer ? 0 : (1 - c.skill) * 6);
  P.repair = (c.dmg.fw > 0.12 ? 5 : 0) + (c.dmg.rw > 0.2 ? 4 : 0);   // a new nose and/or rear wing
  P.total += P.repair; P.t += P.repair;
  // now and then a wheel nut sticks: one gunner fights it for a few seconds
  if (Math.random() < (c.isPlayer ? 0.07 : 0.05)) {
    P.slow = Math.floor(Math.random() * 4); const extra = 1.8 + Math.random() * 2.2; P.total += extra; P.t += extra;
    if (c.isPlayer) say('slowStop', [['ENG', `Problem on the ${['front left', 'front right', 'rear left', 'rear right'][P.slow]}, stuck wheel nut. Hold, hold...`], ['DRV', 'Come on, come on!']], { prio: 3, cool: 3 });
  }
  if (c.isPlayer && P.repair) say('repair', [['ENG', `Changing the ${c.dmg.fw > 0.12 ? 'nose' : 'rear wing'} too, hold on.`]], { prio: 2, cool: 5 });
}
function choosePitTyre(k) {
  const P = player.pit;
  if (!P || P.comp !== null) return;
  P.comp = k; if (P.ph === 'box') startService(player);
  renderPitPanel();
}
// Player drove onto the pit entry: on the pit side of the track, in the entry zone, moving forwards.
function inPitEntry(c) {
  const s = relS(c.prog);
  return s > PIT.auto - 12 && s < PIT.in - 12 && c.d * PIT.side > HW + 0.6;
}
// Should an AI car stop this time round? Worn tyres, or the wrong tyres for the conditions.
// Two different dry compounds in a dry race, unless wets were used. Applies in the race (not the sprint), 5+ laps.
const twoCompRule = () => !duel && sess === 'race' && !timed() && sessLaps >= 5;
const usedDry = c => { const u = c.used || new Set(); return [0, 1, 2].filter(k => u.has(k)).length; };
const needsSecond = c => twoCompRule() && !(c.used && (c.used.has(INTER) || c.used.has(WET))) && usedDry(c) < 2;
function aiPitChoice(c) {
  const left = sessLaps - c.lapCount - 1, rec = wetTyre(), wet = rec >= 0, onWets = rainTyre(c.tyre.comp);
  if (left < 1) return -1;
  if (wet && !onWets && wx.target > 0.5 && wx.wet > 0.25) return rec;
  if (c.tyre.comp === INTER && rec === WET && wx.wet > 0.8) return WET;                // too much water for the inters
  if (c.dmg.fw > 0.35 || c.dmg.rw > 0.5) return wet ? rec : left > sessLaps / 2 ? 2 : left > 1 ? 1 : 0;
  if (!wet && onWets && wx.wet < 0.25 && wx.target < 0.5) return left > sessLaps / 2 ? 1 : 0;
  const worn = c.tyre.wear > (sc || vsc ? 0.45 : 0.72);
  const other = k => needsSecond(c) && k === c.tyre.comp ? (k === 2 ? 1 : k === 1 ? (left > sessLaps / 3 ? 2 : 0) : 1) : k;
  if (!worn && !wet && needsSecond(c) && left <= Math.max(2, Math.round(sessLaps * 0.3))) return other(left > sessLaps / 3 ? 2 : 1);   // must stop
  return worn && !onWets ? other(left > sessLaps / 2 ? 2 : left > 1 ? 1 : 0) : worn ? (wet ? rec : INTER) : -1;
}
// ───────────────────────── tyre temperatures ─────────────────────────
// Four tyres, front-left, front-right, rear-left, rear-right. Each one heats from rolling, cornering (the outside
// tyres most), braking (the fronts) and accelerating (the rears), and sliding off the track; it cools in the air
// (faster at speed) and much faster on a wet track. Fresh tyres come off the blankets at BLANKET °C.
const temps = c => c.tyre.t || (c.tyre.t = Array(4).fill(BLANKET[c.tyre.comp]));
function tyreHeat(c, dt) {
  if (c.isSC || c.gone || dt <= 0) return;
  const T = temps(c), w = TWIN[c.tyre.comp], v = Math.abs(c.v);
  const yaw = c.tthPrev === undefined ? 0 : wrapPi(c.th - c.tthPrev) / dt;
  const lat = clamp(v * yaw, -50, 50), lon = c.tvPrev === undefined ? 0 : clamp((c.v - c.tvPrev) / dt, -60, 40);
  c.tthPrev = c.th; c.tvPrev = c.v;
  const amb = 30 - 12 * wx.wet, slide = c.isPlayer && !c.onTrack ? 6 : 0;
  for (let i = 0; i < 4; i++) {
    const right = i & 1, front = i < 2, outer = lat > 0 ? right : !right;
    const heat = (0.03 * v + 0.16 * Math.abs(lat) * (outer ? 1.5 : 0.5)
      + (lon < 0 ? 0.12 * -lon * (front ? 1.3 : 0.7) : 0.06 * lon * (front ? 0.2 : 1.2)) + slide + (c.lock && front ? 4 : 0)) * w.heat;
    const cool = (T[i] - amb) * (0.006 + 0.0011 * v + 0.02 * wx.wet);
    T[i] += (heat - cool) * 0.5 * dt;
  }
}
// grip from temperature: up to 16% down when stone cold, 14% when cooked
function tempGrip(c) {
  if (!c.tyre?.t) return 1;
  const w = TWIN[c.tyre.comp]; let g = 0;
  for (const t of c.tyre.t) g += t < w.lo ? Math.max(0.84, 1 - 0.0045 * (w.lo - t)) : t > w.hi ? Math.max(0.86, 1 - 0.004 * (t - w.hi)) : 1;
  return g / 4;
}
const avgTemp = c => { const T = temps(c); return (T[0] + T[1] + T[2] + T[3]) / 4; };
// Tyre wear: COMPS.rate = 1 means worn out after one race distance; wets on a dry track and locked wheels eat them faster.
function wearTyres(c, dt) {
  const k = COMPS[c.tyre.comp], dist = clamp(raceLaps(), 3, 22) * TRACK_LEN;   // in long races a soft lasts ~14 laps, a hard ~29
  const f = (c.tyre.comp === WET ? 1 + 2.5 * (1 - wx.wet) : c.tyre.comp === INTER ? 1 + 1.8 * Math.max(0, 1 - 2 * wx.wet) : 1) * (c.lock ? 4 : 1) * (1 + 0.03 * Math.max(0, avgTemp(c) - TWIN[c.tyre.comp].hi));   // overheating eats them
  c.tyre.wear = Math.min(1, c.tyre.wear + adv('wear') * k.rate * f * Math.abs(c.v) * dt / dist);
}

// ───────────────────────── safety car ─────────────────────────
function deployVSC(why = null) {
  if (duel || !opts.adv.sc || vsc || sc || red || vscN >= 2 || timed() || state !== 'race') return;
  const lead = order()[0];
  if (lead.finished || lead.prog > (sessLaps - 1) * N - 40) return;
  vscN++; vsc = { t: 0, end: 22 + Math.random() * 20, ending: false };
  fia('RACE CONTROL', why ? `VIRTUAL SAFETY CAR DEPLOYED · ${why}` : 'VIRTUAL SAFETY CAR DEPLOYED');
  say('vsc', [['ENG', `${why ? 'Debris on track. ' : ''}VSC, VSC. Virtual safety car. Slow down, stay above the delta, no overtaking.`], ['DRV', 'Copy.']], { prio: 3, cool: 5 });
}
// A wing coming off leaves carbon on the track: the pieces lie there, and in a race the virtual safety car comes
// out while the marshals clear them. They are gone when the VSC ends (or after a while without one).
const debris = [];
const debrisG = new THREE.BoxGeometry(0.42, 0.05, 0.22), debrisM = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.5, metalness: 0.3 });
function dropDebris(c) {
  for (let k = 0; k < 7; k++) {
    const m = new THREE.Mesh(k % 3 ? debrisG : debrisG, k % 3 ? debrisM : paintOf(c));
    const a = Math.random() * 6.3, r = 1 + Math.random() * 5;
    m.position.set(c.x + Math.cos(a) * r, 0.04, c.z + Math.sin(a) * r); m.rotation.y = a * 3; m.scale.setScalar(0.6 + Math.random());
    scene.add(m); debris.push({ m, t: 0 });
  }
  if (vscN < 1) deployVSC('DEBRIS ON TRACK');             // once a race: after that the marshals just sweep it up
}
function updateDebris(dt) {
  for (let k = debris.length - 1; k >= 0; k--) {
    const d = debris[k]; d.t += dt;
    if ((d.t > 6 && !vsc) || d.t > 60) { scene.remove(d.m); debris.splice(k, 1); }
  }
}
const paintCache = new Map();
const paintOf = c => { if (!paintCache.has(c.css)) paintCache.set(c.css, new THREE.MeshStandardMaterial({ color: c.own ? c.css : c.team.primary, roughness: 0.4 })); return paintCache.get(c.css); };
function updateVSC(dt) {
  vsc.t += dt;
  if (!vsc.ending && vsc.t > vsc.end - 8) { vsc.ending = true; say('vscEnd', [['ENG', 'VSC ending. Be ready, green flag any moment.']], { prio: 2, cool: 4 }); }
  if (vsc.t > vsc.end) { vsc = null; say('green', [['ENG', 'Green flag! Go, go!']], { prio: 2, cool: 5 }); return; }
  // the player keeps to the VSC delta: too fast for too long is a penalty
  const p = player;
  if (!p.pit && !p.finished && !p.dnf) {
    p.vscOver = p.v > VSC_V + 3 ? (p.vscOver || 0) + dt : Math.max(0, (p.vscOver || 0) - dt * 0.5);
    if (p.vscOver > 1.2 && !p.vscWarn) { p.vscWarn = true; say('vscDelta', [['ENG', 'Slow down! You are below the VSC delta.']], { prio: 3, cool: 3 }); }
    if (p.vscOver > 4) { p.vscOver = -6; penalise(5, 'VSC SPEEDING'); }
  }
}
function deploySC(quiet = false) {
  if (duel || !opts.adv.sc || sc || scUsed || timed() || state !== 'race') return;
  const lead = order()[0];
  if (lead.finished || lead.prog > (sessLaps - 1) * N - 40) return;   // never on the final lap
  scUsed = true;
  const car = newCar(SC_TEAM, lead.prog + 30, 0, false, 1);
  car.isSC = true; car.v = 45;
  sc = { car, dist: 0, ending: false, ahead: relGap(car, player) > 0 };
  if (quiet) return;
  showMsg('SAFETY CAR', 2.6, true);
  say('sc', [['ENG', 'Safety car, safety car. No overtaking, keep the tyres warm.']], { prio: 3, cool: 5 });
}
// Red flag: a heavy accident stops the race. Everything waits (the field is frozen, as if parked in the pit
// lane), every car may change tyres, the wrecks are cleared, and the race restarts behind the safety car.
function redFlag(why) {
  if (duel || !opts.adv.sc || red || redUsed || timed() || state !== 'race' || player.finished) return;
  const lead = order()[0];
  if (lead.finished || lead.prog > (sessLaps - 1) * N - 40) return;    // not on the final lap
  redUsed = true;
  if (sc) { scene.remove(sc.car.mesh); sc = null; }
  red = { t: 0, comp: player.tyre.comp };
  $('rfWhy').textContent = `The race is suspended after a heavy accident${why ? ' involving ' + why : ''}. The cars wait in the pit lane while the barrier is repaired.`;
  const box = $('rfTyres'); box.innerHTML = '';
  COMPS.forEach((t, k) => {
    const b = document.createElement('button'); b.innerHTML = `<i style="border-color:${t.col}"></i>${t.n}`;
    b.className = k === red.comp ? 'on' : '';
    b.onclick = () => { red.comp = k; [...box.children].forEach((x, j) => x.className = j === k ? 'on' : ''); };
    box.appendChild(b);
  });
  show('redFlag', true); showMsg('RED FLAG', 3, true);
  const left = Math.max(1, sessLaps - player.lapCount - 1), rec = wetTyre() >= 0 ? wetTyre() : left >= 15 ? 2 : left >= 6 ? 1 : 0;
  red.rec = rec;
  radio.clear();                                            // the red flag call replaces any chatter
  say('red', [['ENG', 'Red flag, red flag. The race is stopped. Slow down and come into the pit lane.'], ['DRV', 'Copy. Is everyone OK?'],
    ['ENG', `${why ? why.split(' ').pop() + ' is out of the car and OK.' : 'The driver is out of the car and OK.'} It was a heavy hit, they need to repair the barrier.`]], { prio: 3, cool: 5 });
  say('redTyre', [['ENG', `We can change tyres for free. ${left} laps to go after the restart, we suggest the ${COMPS[rec].n}.`], ['DRV', pick(['Sounds good.', 'Whatever is fastest.', 'Copy. Fresh tyres, nice.'])]], { prio: 2, cool: 5 });
}
function updateRed(dt) {
  red.t += dt;
  const left = Math.max(0, 30 - red.t);
  $('rfTime').textContent = left > 0 ? `Restart in ${Math.ceil(left)} s` : '';
  if (red.t > 19 && !red.mid) { red.mid = true; say('redMid', [['ENG', 'Barrier repairs are almost done. The restart will be behind the safety car, no standing start.'], ['DRV', 'Copy.']], { prio: 2, cool: 5 }); }
  if (left <= 0) endRed();
}
function endRed() {
  if (!red) return;
  const p = player;
  if (red.comp !== p.tyre.comp || p.tyre.wear > 0.15) p.tyre = { comp: red.comp, wear: 0 };
  for (const c of cars) {
    if (c.dnf) { c.gone = true; c.mesh.visible = false; continue; }
    if (!c.isPlayer && c.tyre.wear > 0.3) c.tyre = { comp: wetTyre() >= 0 ? wetTyre() : c.tyre.comp === 0 ? 1 : c.tyre.comp, wear: 0 };
  }
  const comp = p.tyre.comp;
  red = null; show('redFlag', false);
  scUsed = false; deploySC(true);
  say('redGo', [['ENG', `We're going again. Restart behind the safety car, ${COMPS[comp].n} tyres on. Get some heat in them, they'll be cold.`], ['DRV', pick(["Let's go.", 'Copy. Ready.', 'Understood. Time to fight back.'])]], { prio: 3, cool: 5 });
  showMsg('RESTART · SAFETY CAR', 2.6, true);
}
$('rfGo').onclick = () => endRed();

// ───────────────────────── team radio: race events ─────────────────────────
const rr = { pos: 0, startPos: 0, start: false, posT: 0, rain: false, tyre: false, fast: 0 };
// ───────────────────────── pit strategy on the radio ─────────────────────────
// The strategist plans the race from the tyre model (Plan A), calls the pit window with where we would rejoin,
// "box this lap", reacts to undercut threats and chances, safety cars and VSCs (cheap stops), tyres dropping
// off faster than planned (Plan B), and gives the plan to the end after every stop.
const stintLaps = (k, wear = 0) => Math.max(0, Math.floor((0.72 - wear) * clamp(sessLaps, 3, 22) / COMPS[k].rate / Math.max(0.05, adv('wear'))));
const lapNow = p => Math.max(1, p.lapCount + 1);                      // the lap we are on, 1-based
const stratOn = () => sess !== 'quali' && !SESS[sess].fp && !timed() && sessLaps >= 3 && state === 'race';
function makePlan(p) {
  const now = lapNow(p), rem = sessLaps - now + 1, cur = p.tyre.comp, wet = wx.wet > 0.4 || rainTyre(cur);
  if (wet || rem <= 1) return null;
  const curLeft = stintLaps(cur, p.tyre.wear);
  if (curLeft >= rem && !needsSecond(p)) return { stops: 0 };
  // when to stop: as late as the tyres allow, or (only for the second compound) so the next set just lasts
  let pit = now + Math.max(0, Math.min(curLeft, rem - 2));
  const pick = after => { for (const k of [0, 1, 2]) if (!(needsSecond(p) && k === cur) && stintLaps(k) >= after) return k; return 2; };
  let next = pick(sessLaps - pit);
  if (curLeft >= rem) { next = [0, 1, 2].find(k => k !== cur) ?? 1; pit = Math.max(now, sessLaps - Math.max(2, stintLaps(next) - 1)); next = pick(sessLaps - pit); }
  const stops = sessLaps - pit > stintLaps(next) + 1 ? 2 : 1;
  return { stops, pit: Math.max(now, Math.min(pit, sessLaps - 1)), next };
}
const pitLoss = () => { const L = (PIT.end - PIT.auto) * DS; return L / PIT.v + 2.6 - L / 55; };   // seconds lost by stopping
// where we would come out if we stopped now: position, the car ahead and the gap to the one behind
function rejoin(p) {
  const loss = pitLoss(), ord = order().filter(c => !c.dnf), me = ord.indexOf(p);
  const behind = ord.slice(me + 1).map(c => ({ c, g: (p.prog - c.prog) * DS / 55 })).filter(o => o.g > 0);
  const passed = behind.filter(o => o.g < loss), clear = behind.find(o => o.g >= loss);
  const ahead = passed.length ? passed[passed.length - 1].c : ord[me - 1];
  return { pos: me + 1 + passed.length, ahead, clear: clear ? { c: clear.c, gap: clear.g - loss } : null };
}
function rejoinTxt(p) {
  const r = rejoin(p);
  return ` Box now and we come out P${r.pos}${r.ahead ? `, behind ${surname(r.ahead)}` : ''}${r.clear && r.clear.gap < 4 ? `, ${r.clear.gap.toFixed(1)} clear of ${surname(r.clear.c)}` : ''}.`;
}
const planTxt = (p, pl) => !pl ? '' : pl.stops === 0 ? `No stop planned, these ${COMPS[p.tyre.comp].n}s go to the end. Look after them.`
  : `${pl.stops === 2 ? 'Two stops' : 'One stop'}. ${COMPS[p.tyre.comp].n}s to around lap ${pl.pit}, then ${COMPS[pl.next].n}s${pl.stops === 2 ? ', and one more stop later' : ' to the end'}.`;
function boxCall(p, why) {
  const pl = p.strat?.plan; if (!pl || p.pit) return;
  p.boxWarned = true; p.strat.called = lapNow(p);
  say('stratBox', [['ENG', `${why}Box this lap, box this lap. ${COMPS[pl.next].n} tyres.`], ['DRV', 'Copy, box this lap.']], { prio: 3, cool: 5 });
}
function strategy(dt) {
  const p = player;
  if (!stratOn() || p.finished || p.dnf) return;
  if (!p.strat && raceT > 14) {                        // Plan A, early on lap 1
    p.strat = { plan: makePlan(p), stops: p.stops };
    if (p.strat.plan) say('planA', [['ENG', `Strategy: Plan A is ${planTxt(p, p.strat.plan).replace(/^./, m => m.toLowerCase())}`], ['DRV', 'Copy.']], { prio: 2, cool: 999 });
    return;
  }
  const S = p.strat; if (!S) return;
  if (p.stops !== S.stops && !p.pit) {                   // just rejoined from a stop: the plan from here
    S.stops = p.stops; S.plan = makePlan(p); S.called = 0; S.windowSaid = 0; p.boxWarned = false;
    if (S.plan) say('planAfter', [['ENG', `From here: ${planTxt(p, S.plan)}`]], { prio: 2, cool: 4 });
  }
  // safety car or VSC: a cheap stop if one is due in the next few laps
  const neutral = sc && !sc.ending ? 'Safety car' : vsc && !vsc.ending ? 'VSC' : null;
  if (neutral && S.neutral !== neutral) {
    S.neutral = neutral;
    const pl = S.plan, left = sessLaps - lapNow(p);
    if (pl && pl.stops > 0 && left >= 2 && !p.pit && lapNow(p) >= pl.pit - 7) boxCall(p, `${neutral}! It's a cheap stop, we lose half the time. `);
    else if (pl) say('stratStay', [['ENG', `${neutral}. We stay out and keep track position.`]], { prio: 2, cool: 20 });
  }
  if (!neutral) S.neutral = null;
}
// at every new lap: the pit window, box calls, Plan B, and the undercut when we are stuck behind someone
function stratLap() {
  const p = player, S = p.strat;
  if (!S || !stratOn() || p.finished || p.dnf || p.pit) return;
  const pl = S.plan, now = lapNow(p);
  if (!pl || pl.stops === 0) return;
  // tyres dropping off faster than planned
  const curLeft = stintLaps(p.tyre.comp, p.tyre.wear);
  if (now + curLeft < pl.pit - 1) {
    S.plan = makePlan(p);
    if (S.plan && S.plan.stops) say('planB', [['ENG', `The tyres are dropping off faster than we expected. Plan B: box lap ${S.plan.pit} for ${COMPS[S.plan.next].n}s.`], ['DRV', 'Yeah, the rears are gone.']], { prio: 2, cool: 30 });
    return;
  }
  if (S.called && now > S.called) {                    // we were told to box and stayed out
    S.plan = makePlan(p); S.called = 0;
    if (S.plan && S.plan.stops) say('stayedOut', [['ENG', `We stayed out. OK, Plan B, box lap ${S.plan.pit}.`]], { prio: 2, cool: 20 });
    return;
  }
  if (now === pl.pit - 2 && !S.windowSaid) { S.windowSaid = now; say('window', [['ENG', `Pit window is open. Target lap ${pl.pit} for ${COMPS[pl.next].n}s.${rejoinTxt(p)}`]], { prio: 2, cool: 20 }); return; }
  if (now >= pl.pit && !S.called) { boxCall(p, ''); return; }
  // stuck within a second of the car ahead for two laps, near the window: try the undercut
  const ord = order(), a = ord[ord.indexOf(p) - 1];
  const g = a ? (a.prog - p.prog) * DS / 55 : 99;
  S.stuck = g < 1.2 && a && !a.pit ? (S.stuck || 0) + 1 : 0;
  if (S.stuck >= 2 && now >= pl.pit - 3 && now < pl.pit) { S.stuck = 0; S.plan.pit = now; boxCall(p, `We can't get past ${surname(a)} on track. Let's try the undercut, push hard on the out-lap. `); }
}
// an AI car near us pits: undercut threat or overcut chance
function stratRival(c) {
  const p = player, S = p.strat;
  if (!S || !stratOn() || p.finished || p.pit || c.dnf) return false;
  const pl = S.plan, ord = order(), i = ord.indexOf(c), me = ord.indexOf(p), now = lapNow(p);
  const g = Math.abs(c.prog - p.prog) * DS / 55;
  if (!pl || pl.stops === 0 || g > 3.5) return false;
  if (i === me + 1 && now >= pl.pit - 5 && sessLaps - now >= 2) { pl.pit = now; boxCall(p, `${surname(c)} behind has boxed, that's the undercut. We cover it. `); return true; }
  if (i === me - 1) { say('overcut', [['ENG', `${surname(c)} ahead has pitted. Stay out and push, we go for the overcut. Fast laps now!`], ['DRV', 'Copy, pushing.']], { prio: 2, cool: 20 }); return true; }
  return false;
}
function raceRadio(dt) {
  const p = player, ord = order(), pos = ord.indexOf(p) + 1;
  if (p.finished) return;
  strategy(dt);
  if (!rr.start && raceT > 7) {
    rr.start = true;
    const d = rr.startPos - pos;
    say('start', [['ENG', d > 0 ? `Great start! Up ${d} to P${pos}.` : d < 0 ? `Tough start, down to P${pos}. Long race, settle in.` : `Clean start. P${pos}, keep it tidy.`]], { prio: 1 });
    rr.pos = pos; return;
  }
  if (rr.start && pos !== rr.pos && (rr.posT -= dt) <= 0 && !p.pit) {
    if (pos < rr.pos) say('pos', [['ENG', pos === 1 ? "P1! You're leading the race!" : `Good move. P${pos}.`]], { prio: pos === 1 ? 2 : 1, cool: 6 });
    else if (!ord[pos - 2]?.pit) say('pos', [['ENG', `${ord[pos - 2].name} got past. P${pos}, stay with them.`]], { prio: 1, cool: 6 });
    rr.pos = pos; rr.posT = 4;
  }
  if (!rr.tyre && p.tyre.wear > 0.6) { rr.tyre = true; say('tyre', [['DRV', 'Tyres are starting to go.'], ['ENG', `Copy, about ${Math.round((1 - p.tyre.wear) * 100)} percent left. We're looking at the stop.`]], { prio: 1 }); }
  if (p.tyre.wear < 0.3) rr.tyre = false;
  if (!rr.rain && wx.target > 0.55 && wx.wet < 0.25) { rr.rain = true; say('rain', [['ENG', 'Rain is coming in the next few minutes. We will call you in for wets.']], { prio: 1 }); }
  if (wx.target < 0.3) rr.rain = false;
  // fastest lap of the race
  if (p.best && p.best !== rr.fast && cars.every(c => c === p || !c.best || c.best > p.best)) { rr.fast = p.best; if (p.lapCount >= 2) say('fast', [['ENG', `Purple! Fastest lap of the race, ${fmt(p.best)}.`]], { prio: 1, cool: 30 }); }
}
// on each new lap: last-lap call, or a gap report every other lap
function lapRadio() {
  stratLap();
  const p = player, ord = order(), i = ord.indexOf(p), v = 62;
  if (p.lapCount === 1 && needsSecond(p)) say('twoComp', [['ENG', 'Reminder: dry race, we have to use two different compounds. At least one stop.']], { prio: 1, cool: 999 });
  if (mustStop(p) && !p.pit && !p.strat?.called) say('mustStop', [['ENG', `Box this lap, box this lap. We still need a second compound or we are disqualified. ${COMPS[recTyre(p)].n} tyres are ready.`], ['DRV', 'Copy, boxing.']], { prio: 3, cool: 60 });
  if (p.lapCount === sessLaps - 1) { say('final', [['ENG', i === 0 ? "Last lap and you're leading. Bring it home!" : `Last lap. P${i + 1}, give it everything.`]], { prio: 2 }); return; }
  if (p.lapCount % 2) return;
  const a = ord[i - 1], b = ord[i + 1], gap = c => (Math.abs(c.prog - p.prog) * DS / v).toFixed(1);
  const t = i === 0 ? (b ? `You're leading by ${gap(b)} seconds. Manage the tyres.` : "You're leading.")
    : `Gap to ${a.name} is ${gap(a)}.` + (b ? ` ${b.name} is ${gap(b)} behind.` : '');
  say('gap', [['ENG', t]], { prio: 0, cool: 30 });
}
// now and then an AI car picks up damage on its own and has to pit for a new nose
let nextIncident = Infinity;
// ───────────────────────── retirements (DNF) ─────────────────────────
const FAILURES = ['ENGINE', 'GEARBOX', 'HYDRAULICS', 'POWER UNIT', 'BRAKES', 'OIL LEAK', 'ELECTRICS'];
// Races only: a few AI cars get a mechanical failure somewhere in the race (more likely the longer it is).
function planFailures() {
  if (timed() || duel || !opts.adv.fail) return;
  const chance = Math.min(0.2, 0.015 + 0.008 * sessLaps);
  for (const c of cars) if (!c.isPlayer && Math.random() < chance) c.failAt = (0.1 + 0.85 * Math.random()) * sessLaps * N;
}
// Gravel traps (scenery.js): outside of corners, from the run-off to just short of the barrier, away from the pits.
function inGravel(i, d) {
  const a = Math.abs(d), r = relS(i);
  return a > HW + 6.2 && a < HW + WALL - 0.7 && KAP[i] * Math.sign(d) < -0.003 && !(r > PIT.auto - 25 && r < PIT.end + 10);
}
// ───────────────────────── DRS and overtake mode ─────────────────────────
// DRS zones: the two longest straights. Within 1 s of the car ahead at the detection point (60 m before the
// zone), the rear wing opens through the zone: less drag, higher top speed. Races: from lap 2, dry, no safety
// car. Practice and qualifying: free use in the zones. Overtake mode (2026 style, automatic): within 1 s of the
// car ahead on a straight there is extra electric power.
let drsZones = [];
function findDrsZones() {
  const runs = [];
  let k0 = 0; while (k0 < N && Math.abs(KAP[k0]) < 0.0012) k0++;     // start the scan in a corner so no straight is split
  let start = -1;
  for (let k = k0; k <= k0 + N; k++) {
    const str = k < k0 + N && Math.abs(KAP[k % N]) < 0.0012;
    if (str && start < 0) start = k;
    if (!str && start >= 0) { runs.push([start, k]); start = -1; }
  }
  // 2026 rules: every long straight is a straight-mode zone; its detection point (60 m before) arms overtake mode
  drsZones = runs.filter(([a, b]) => b - a > 40)
    .map(([a, b]) => ({ det: idx(a + 6 - Math.round(60 / DS)), s0: idx(a + 6), len: b - a - 24 }));
}
const inSpan = (i, a, len) => ((i - a) % N + N) % N < len;
function gapAheadSec(c) {
  let g = Infinity;
  for (const o of cars) if (o !== c && !o.pit && !o.gone && !o.dnf) { const d = relGap(o, c); if (d > 0 && d < g) g = d; }
  return g * DS / Math.max(c.v, 30);
}
function updateAids(c) {
  if (c.pit || c.dnf || c.isSC) { c.drsOpen = c.otm = false; return; }
  // 2026 rules, no DRS. Straight mode (active aero, wings flattened) for every car on every straight zone.
  // Overtake mode: within 1 s of the car ahead at the detection point, extra electric power down the straight.
  const i = idx(c.prog), T = timed(), live = state === 'race' && !sc && !vsc && wx.wet < 0.4 && c.lapCount >= 0;
  let open = false, ot = false;
  for (const z of drsZones) {
    if (inSpan(i, z.det, 4) && !c.drsChecked) { c.drsChecked = true; c.drsArm = live && !T && c.lapCount >= 1 && gapAheadSec(c) < 1; }
    if (inSpan(i, z.s0, z.len)) { open = live; ot = live && c.drsArm; }
    else if (inSpan(i, z.s0 + z.len, 20)) { c.drsArm = false; c.drsChecked = false; }
  }
  c.drsOpen = open; c.otm = ot;
}

// The player hits the barrier hard: debris, the car stops, and the race (or the session) is over.
// ───────────────────────── crash physics ─────────────────────────
// A car in a crash is a sliding, spinning body: it keeps its momentum, slides with friction that depends on the
// surface, bounces off the barriers (losing most of the speed into them), and a big enough hit throws it into the
// air and tears off its front wing and wheels, which fly, bounce and come to rest on their own.
const parts = [];
const partMats = { tyre: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }) };
const partGeo = { tyre: new THREE.CylinderGeometry(0.34, 0.34, 0.36, 14).rotateZ(Math.PI / 2), wing: new THREE.BoxGeometry(1.7, 0.07, 0.45), shard: new THREE.BoxGeometry(0.5, 0.05, 0.3) };
function throwPart(c, kind, vx, vz, vy) {
  const mat = kind === 'tyre' ? partMats.tyre : (partMats[c.css] ||= new THREE.MeshStandardMaterial({ color: c.css, roughness: 0.5, metalness: 0.3 }));
  const m = new THREE.Mesh(partGeo[kind], mat); m.castShadow = true;
  m.position.set(c.x + (Math.random() - 0.5) * 1.5, 0.5, c.z + (Math.random() - 0.5) * 1.5); scene.add(m);
  addPart({ m, v: new THREE.Vector3(vx, vy, vz), w: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18), t: 0, r: kind === 'tyre' ? 0.34 : 0.05, flat: kind !== 'tyre' });
}
const PARTS_MAX = PHONE ? 36 : 90;
function addPart(q) { parts.push(q); while (parts.length > PARTS_MAX) scene.remove(parts.shift().m); }
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.t += dt;
    if (q.t > 45) { scene.remove(q.m); parts.splice(i, 1); continue; }
    if (q.m.position.y < 0.5 && q.t > 0.5) for (const c of cars) {        // a car runs over it: it is kicked away
      if (c.gone || Math.abs(c.v) < 8) continue;
      const dx = q.m.position.x - c.x, dz = q.m.position.z - c.z, f0 = Math.sin(c.th), f1 = Math.cos(c.th);
      if (Math.abs(dx * f0 + dz * f1) > 2.6 || Math.abs(dx * f1 - dz * f0) > 0.95) continue;
      const sd = Math.sign(dx * f1 - dz * f0) || 1, k = 3 + Math.random() * 4; q.rest = false; q.t = Math.max(q.t, 0.6);
      q.v.set(f0 * c.v * 0.5 + f1 * sd * k, 1.5 + Math.random() * 3, f1 * c.v * 0.5 - f0 * sd * k); q.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      if (c.isPlayer) crashSound(0.12); break;
    }
    if (q.rest) continue;
    q.v.y -= 9.81 * dt; q.m.position.addScaledVector(q.v, dt);
    q.m.rotation.x += q.w.x * dt; q.m.rotation.y += q.w.y * dt; q.m.rotation.z += q.w.z * dt;
    if (q.m.position.y < q.r) {                              // hits the ground: bounce, lose speed, spin less
      q.m.position.y = q.r; if (q.v.y < 0) q.v.y *= -0.38;
      q.v.x *= 0.72; q.v.z *= 0.72; q.w.multiplyScalar(0.7);
      if (q.flat) for (const a of ['x', 'z']) { const e = q.m.rotation[a]; q.m.rotation[a] += (Math.round(e / Math.PI) * Math.PI - e) * 0.35; }   // settles flat
      if (Math.abs(q.v.y) < 0.6 && Math.hypot(q.v.x, q.v.z) < 0.4) q.rest = true;
    }
  }
}
function clearParts() { for (const q of parts) scene.remove(q.m); parts.length = 0; }
// nearest track point and the offset from the centre line, for any car moving freely
function locate(c) {
  let best = c.ti ?? idx(c.prog), bd = 1e18;
  for (let k = -30; k <= 30; k++) { const j = (best + k + N) % N, dx = c.x - PX[j], dz = c.z - PZ[j], q = dx * dx + dz * dz; if (q < bd) { bd = q; best = j; } }
  const loc = idx(best); c.ti = loc; c.d = (c.x - PX[loc]) * LX[loc] + (c.z - PZ[loc]) * LZ[loc];
  const lap = Math.floor(c.prog / N), s = loc + clamp(((c.x - PX[loc]) * TX[loc] + (c.z - PZ[loc]) * TZ[loc]) / DS, -0.5, 0.5);
  let np = lap * N + s; if (np - c.prog > N / 2) np -= N; else if (c.prog - np > N / 2) np += N; c.prog = np;
  return loc;
}
// Start a crash: speed and direction from the car (or given), a spin from the hit. A car that is not out of the race
// spins to a stop and drives on (endSpin).
function startCrash(c, hard, w = null, lift = 0) {         // lift: wheel over wheel, the car is thrown up
  if (c.crash && !c.crash.done) return;
  const own = c.isPlayer, hx = own ? c.vx : Math.sin(c.th) * c.v + LX[idx(c.prog)] * (c.kd || 0), hz = own ? c.vz : Math.cos(c.th) * c.v + LZ[idx(c.prog)] * (c.kd || 0);
  const v = Math.hypot(hx, hz);
  if (!own) c.ti = idx(c.prog);                              // rivals do not track their nearest point while on their line
  const sg = w ? Math.sign(w) : Math.random() < 0.5 ? -1 : 1;
  c.crash = { vx: hx, vz: hz, w: sg * Math.max(Math.abs(w || 0), (3.5 + Math.random() * 3.5) * Math.min(1, v / 35)), t: 0, y: 0, vy: hard ? 4 + Math.random() * 3 : lift, flip: 0, wf: hard && v > 15 ? sg * (4 + Math.random() * 4) : lift * sg * 0.35 };
  c.kd = c.kw = c.yawV = 0;
  crashSound(clamp(v / 60, 0.3, 1));
}
// Two cars touch and one of them spins: its race is over (in practice and qualifying it spins and carries on).
function spinOut(c, w = null, lift = 0) {
  if (c.isSC || c.net || c.finished || c.gone) return;
  startCrash(c, false, w, lift);
  if (!c.dnf && !timed() && adv('damage')) retire(c, 'COLLISION');
}
let pileT = [];                                    // when the latest collisions were: three close together bring out the safety car
function crashStep(c, dt) {
  const k = c.crash; k.t += dt;
  const loc = locate(c), off = Math.abs(c.d) > HW + KERB + 0.4, grav = off && inGravel(loc, c.d), air = k.y > 0.05;
  const sp = Math.hypot(k.vx, k.vz), side = sp > 1 ? Math.abs(Math.sin(c.th - Math.atan2(k.vx, k.vz))) : 1;
  const dec = air ? 0.5 : grav ? 20 : off ? 9 : 6 + 9 * side;               // tyres scrub hard sideways, roll when in line
  if (sp > 0) { const ns = Math.max(0, sp - dec * dt); k.vx *= ns / sp; k.vz *= ns / sp; }
  c.x += k.vx * dt; c.z += k.vz * dt;
  c.th += k.w * dt; k.w *= Math.exp(-(air ? 0.2 : grav ? 2.5 : 0.9) * dt);
  // airborne: up, over and down again
  if (k.vy || k.y > 0) {
    k.vy -= 9.81 * dt; k.y += k.vy * dt; k.flip += k.wf * dt;
    if (k.y <= 0) {
      k.y = 0;
      if (k.vy < -3) { sparksAt(c, 14); if (c.dnf && sp > 10) throwPart(c, 'shard', k.vx * 0.6, k.vz * 0.6, 3); k.vy *= -0.35; k.wf *= 0.6; k.vx *= 0.9; k.vz *= 0.9; crashSound(0.5); }
      else { k.vy = 0; k.wf = 0; }
    }
  } else if (k.flip) { const to = Math.round(k.flip / Math.PI) * Math.PI; k.flip += (to - k.flip) * Math.min(1, 9 * dt); }   // settles on its wheels or its halo
  // the barrier
  const lim = HW + WALL - 1.1;
  if (Math.abs(c.d) > lim) {
    const sg = Math.sign(c.d), over = Math.abs(c.d) - lim, vn = (k.vx * LX[loc] + k.vz * LZ[loc]) * sg;
    c.x -= LX[loc] * sg * over; c.z -= LZ[loc] * sg * over;
    if (vn > 0) {
      k.vx -= LX[loc] * sg * vn * 1.3; k.vz -= LZ[loc] * sg * vn * 1.3; k.vx *= 0.75; k.vz *= 0.75;   // the barrier soaks up a lot of it
      const head = (Math.sin(c.th) * LX[loc] + Math.cos(c.th) * LZ[loc]) * sg;                           // nose first (+1), side on (0), tail first (−1)
      k.w = clamp(k.w - sg * head * vn * 0.28 + (Math.random() - 0.5) * vn * 0.2, -9, 9);                 // the end that hits is stopped, the rest swings round
      if (vn > 5) addDamageHit(c, head, vn);
      if (vn > 3) { crashSound(Math.min(1, vn / 25)); sparksAt(c, vn); if (c.isPlayer) buzz(200); }
      if (vn > 9) { throwPart(c, 'shard', k.vx * 0.5, k.vz * 0.5, 3 + Math.random() * 3); if (c.dnf) k.vy = Math.max(k.vy, vn * 0.16); bendWheel(c, sg); }
      if (vn > 13 && c.dnf && !k.lostWheel) { k.lostWheel = true; detachWheel(c, k); }
    }
  }
  // a sliding car takes others with it
  for (const o of cars) {
    if (o === c || o.gone || o.pit || k.y > 1 || o.crash?.y > 1) continue;
    const ok = o.crash && !o.crash.done ? o.crash : null;                                            // also sliding
    const dx = o.x - c.x, dz = o.z - c.z, q = Math.hypot(dx, dz);
    if (q > 3.6 || q < 0.01) continue;
    const nx = dx / q, nz = dz / q, ov = ok ? [ok.vx, ok.vz] : o.isPlayer ? [o.vx, o.vz] : [Math.sin(o.th) * o.v, Math.cos(o.th) * o.v];
    const vn = (k.vx - ov[0]) * nx + (k.vz - ov[1]) * nz;
    c.x -= nx * (3.6 - q) * 0.5; c.z -= nz * (3.6 - q) * 0.5;
    if (vn <= 0.5) continue;
    const J = vn * 0.65; k.vx -= nx * J; k.vz -= nz * J; k.w += (Math.random() - 0.5) * vn * 0.3;
    if (ok) { ok.vx += nx * J; ok.vz += nz * J; ok.w = clamp(ok.w + (Math.random() - 0.5) * vn * 0.3, -9, 9); }
    if (o.crash) { if (vn > 5) { sparksAt(c, vn); crashSound(Math.min(1, vn / 25)); if (c.dnf && vn > 9) bendWheel(c, Math.random() < 0.5 ? 1 : -1); } continue; }
    knock(o, nx * J, nz * J, (Math.random() - 0.5) * vn * 0.12);
    if (vn > 3) { crashSound(Math.min(1, vn / 25)); sparksAt(o, vn); }
    if (vn > 5) addDamage(o, o.isPlayer || Math.random() < 0.5 ? 'fw' : 'floor', Math.min(0.5, (vn - 4) / 28));
    if (vn > (o.isPlayer ? 14 : 12) && state === 'race' && !o.dnf && !o.finished) spinOut(o, null, vn > 20 ? vn * 0.11 : 0);
    if (vn > 7 && state === 'race' && !c.dnf && !c.finished && !timed()) retire(c, 'COLLISION');          // it was spinning and has now hit a car
  }
  c.v = Math.hypot(k.vx, k.vz);
  if (c.isPlayer) { c.vx = k.vx; c.vz = k.vz; }
  c.roll = air ? 0 : clamp((k.vx * Math.cos(c.th) - k.vz * Math.sin(c.th)) * 0.004, -0.07, 0.07);          // leans on its outside wheels
  if (!c.dnf && !c.crashed && k.y <= 0 && !k.vy && k.t > 0.9 && c.v < 7) { k.done = true; k.flip = 0; }       // a spin: catch it and go again
  else if (c.v < 0.4 && Math.abs(k.w) < 0.25 && k.y <= 0 && !k.vy) { c.v = 0; k.done = true; }
}
// A knock that does not end in a spin: speed and a twist, passed to whichever way the car is driven.
function knock(o, ix, iz, w) {
  if (o.isPlayer) { o.vx += ix; o.vz += iz; o.yawV = clamp((o.yawV || 0) + w, -2.5, 2.5); return; }
  if (o.isSC || o.net) return;
  const i = idx(o.prog);
  o.v = Math.max(0, o.v + ix * TX[i] + iz * TZ[i]);
  o.kd = clamp((o.kd || 0) + ix * LX[i] + iz * LZ[i], -12, 12); o.kw = clamp((o.kw || 0) + w, -2.5, 2.5);
}
// Rivals after a hit: pushed sideways, twisted, then gathered up again. Called at the end of updateAI.
function aiKnock(c, dt) {
  if (c.kd) {
    c.d += c.kd * dt; c.kd *= Math.exp(-2.6 * dt); if (Math.abs(c.kd) < 0.05) c.kd = 0;
    const lim = HW + WALL - 1.2;
    if (Math.abs(c.d) > lim) { c.d = Math.sign(c.d) * lim; sparksAt(c, 8); crashSound(0.3); c.kd *= -0.4; c.v *= 0.8; }
  }
  if (c.kw || c.thOff) {
    c.thOff = (c.thOff || 0) + (c.kw || 0) * dt; c.kw = (c.kw || 0) * Math.exp(-3.5 * dt); c.thOff *= Math.exp(-2.4 * dt);
    if (Math.abs(c.thOff) < 0.004 && Math.abs(c.kw) < 0.02) c.thOff = c.kw = 0;
  }
}
function sparksAt(c, vn) {
  for (let e = 0; e < Math.min(30, vn * 2); e++) fx.emit(true, c.x, 0.4, c.z, (Math.random() - 0.5) * 12, 1 + Math.random() * 4, (Math.random() - 0.5) * 12, 0.35, 0.14, 0.05, 6, 3.4, 1, 1, 3, 9);
}
function bendWheel(c, sg) {                            // a wheel on the side that hit is left hanging at an angle
  const k = c.wheels.findIndex((w, k) => Math.sign(w.pivot.position.x) === sg && !((c.lost | c.bent) >> k & 1)); if (k >= 0) c.bent = (c.bent || 0) | 1 << k;
}
function addDamageHit(c, head, vn) {                  // whichever end meets the barrier is the end that breaks
  if (state !== 'race') return;
  const part = head > 0.4 ? 'fw' : head < -0.4 ? 'rw' : 'floor', amt = (vn - 4) / 22;
  if (c.dnf || c.crashed) { if (part !== 'floor') c.dmg[part] = Math.min(1, c.dmg[part] + amt); } else addDamage(c, part, part === 'floor' ? amt * 0.5 : amt);
}
function detachWheel(c, k) {
  const i = c.wheels.findIndex((w, j) => !((c.lost || 0) >> j & 1)); if (i < 0) return;
  c.lost = (c.lost || 0) | 1 << i;
  throwPart(c, 'tyre', k.vx * 0.6 + (Math.random() - 0.5) * 10, k.vz * 0.6 + (Math.random() - 0.5) * 10, 4 + Math.random() * 5);
}
let hitShake = 0;                                  // camera jolt from a crash, decays in a fraction of a second

function crashOut(p, vn) {
  if (!adv('damage')) { startCrash(p, false); p.valid = false; return; }                // damage off: a spin, and on you go
  const fx0 = Math.sin(p.th), fz0 = Math.cos(p.th), v = Math.hypot(p.vx, p.vz);
  for (let e = 0; e < 60; e++) {
    const r = () => (Math.random() - 0.5) * 10;
    if (e % 2) fx.emit(false, p.x + r() * 0.2, 0.5, p.z + r() * 0.2, fx0 * v * 0.3 + r(), 1 + Math.random() * 5, fz0 * v * 0.3 + r(), 1.4, 0.08, 0.08, 0.09, 0.07, 0.08, 1, 1.6, 9);
    else fx.emit(true, p.x, 0.4, p.z, fx0 * v * 0.4 + r(), 1 + Math.random() * 4, fz0 * v * 0.4 + r(), 0.35, 0.14, 0.05, 6, 3.4, 1, 1, 3, 9);
  }
  p.dmg.fw = Math.max(p.dmg.fw, 1); p.dmg.floor = Math.max(p.dmg.floor, 0.8);
  // the front wing breaks off and flies (see showWings); the car itself spins on along the barrier
  for (let e = 0; e < 4; e++) throwPart(p, 'shard', p.vx * 0.5 + (Math.random() - 0.5) * 12, p.vz * 0.5 + (Math.random() - 0.5) * 12, 2 + Math.random() * 5);
  if (vn > 24) detachWheel(p, { vx: p.vx, vz: p.vz });
  p.vx *= 0.55; p.vz *= 0.55; p.crash = null; startCrash(p, true);
  if (!timed()) { retire(p, 'ACCIDENT'); return; }
  p.crashed = true;                                  // practice / qualifying: no more laps for you
  showMsg('CRASHED · SESSION OVER', 3.5, true, 'Are you OK? That was a big one. Our session is over.');
  say('crashT', [['ENG', `Are you OK, ${p.driver.first}? ... Copy. That's the end of our session.`]], { prio: 3, cool: 0 });
  setTimeout(() => { if (state === 'race') endSession(); }, 4000);
}
function retire(c, why) {
  if (c.dnf || c.finished || c.isSC || timed() || state !== 'race') return;
  c.dnf = true; c.why = why; c.dnfT = raceT; c.dnfLap = clamp(c.lapCount + 1, 1, sessLaps);
  c.wantPit = false; c.boost = false; c.offSide = Math.sign(c.d) || 1;
  const hit = why === 'COLLISION', acc = hit || why === 'ACCIDENT';
  if (why === 'ACCIDENT' && !c.isPlayer && !c.net && c.v > 15 && (!c.crash || c.crash.done)) {        // an AI crash: it spins off at speed, losing its wing
    c.crash = null; startCrash(c, c.v > 45);
    const a = c.th + (Math.random() < 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.5); c.crash.vx = Math.sin(a) * c.v; c.crash.vz = Math.cos(a) * c.v;
    c.dmg.fw = 1;
  }
  if (hit) {
    pileT = pileT.filter(t => raceT - t < 6); pileT.push(raceT);
    if (pileT.length >= 3 && !c.isPlayer) deploySC();
    for (let e = 0; e < 3; e++) throwPart(c, 'shard', Math.sin(c.th) * c.v * 0.5 + (Math.random() - 0.5) * 10, Math.cos(c.th) * c.v * 0.5 + (Math.random() - 0.5) * 10, 2 + Math.random() * 4);
  }
  if (c.isPlayer) {
    say('dnfMe', [['ENG', why === 'DAMAGE' ? `That's it, ${c.driver.first}. Too much damage, we have to retire the car. Sorry.`
      : hit ? `${c.driver.first}, are you OK? ... Copy. The car is broken after that contact. Switch it off, we are out of the race.`
      : why === 'ACCIDENT' ? `${c.driver.first}, are you OK? ... Copy. Big impact, that's the end of our race.`
      : `Stop the car, stop the car. We've lost the ${why.toLowerCase()}. I'm sorry, ${c.driver.first}.`], ['DRV', hit ? "I'm OK. We touched and I was just a passenger. Sorry guys." : why === 'ACCIDENT' ? "I'm OK. I lost it, sorry guys." : 'No! Unbelievable.']], { prio: 3, cool: 0 });
    showMsg(acc ? 'CRASHED OUT · DNF' : 'RETIRED · DNF', 3.5, true);
    setTimeout(() => { if (state === 'race') endSession(); }, 4500);
    return;
  }
  showMsg(`${c.name.toUpperCase()} OUT · ${why}`, 2.4, true);
  if (c.net) return;
  const ord = order(), gap = ord.indexOf(c) - ord.indexOf(player);
  say('dnf' + c.code, [['ENG', hit ? `${c.name} is out after contact. Car stopped, debris on track, be careful.` : why === 'ACCIDENT' ? `${c.name} has crashed out. Debris on track, be careful.` : why === 'DAMAGE' ? `${c.name} retires with damage. One less car to fight.`
    : `${c.name} is out, ${why.toLowerCase()} failure.${Math.abs(gap) <= 3 ? ' That helps us.' : ''}`]], { prio: 2, cool: 0 });
}
// A retired AI car slows (trailing smoke unless it crashed), pulls onto the grass, stops, and is later cleared away.
function updateRetired(c, dt) {
  if (c.gone) return;
  if (c.crash && !c.crash.done) { crashStep(c, dt); return; }
  if (c.crash && !c.stopSaid) { c.stopSaid = true; if (c.why === 'COLLISION' && Math.abs(c.d) < HW + KERB) deployVSC('CAR STOPPED ON TRACK'); }
  if (c.crash) { if (raceT - c.dnfT > 14) { c.gone = true; c.mesh.visible = false; } return; }
  const crash = c.why === 'ACCIDENT';
  c.v = Math.max(0, c.v - (crash ? 28 : 8) * dt);
  if (c.v > 0.3) {
    c.prog += c.v * dt / DS;
    c.d += clamp(c.offSide * (HW + KERB + 2.5) - c.d, -2.8 * dt, 2.8 * dt);
    trackPos(c.prog, c.d, c);
  } else if (raceT - c.dnfT > 14) { c.gone = true; c.mesh.visible = false; return; }
  c.steerVis *= 0.9; c.roll *= 0.9;
  if (!crash && raceT - c.dnfT < 9 && Math.random() < 0.6) {
    const fx0 = Math.sin(c.th), fz0 = Math.cos(c.th);
    fx.emit(false, c.x - fx0 * 2, 0.6, c.z - fz0 * 2, -fx0 * c.v * 0.3 + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, -fz0 * c.v * 0.3 + (Math.random() - 0.5) * 2, 1.6, 0.16, 0.12, 0.12, 0.13, 0.5, 1, 1.6, 9);
  }
}
function aiIncident() {
  nextIncident = raceT + 70 + Math.random() * 120;
  if (!adv('damage')) return;
  const pool = cars.filter(c => !c.isPlayer && !c.pit && !c.finished && !c.dnf && c.dmg.fw < 0.3);
  // now and then two rivals racing each other closely touch, and both are out
  if (Math.random() < 0.16 && !sc && !vsc) for (const a of pool) {
    const b = pool.find(o => { const g = relGap(o, a) * DS; return o !== a && g > 0 && g < 14 && Math.abs(o.d - a.d) < 4.5; });
    if (!b || a.v < 25 || Math.abs(relGap(a, player) * DS) < 45) continue;                                 // (not right in front of the player)
    const sd = Math.sign(b.d - a.d) || 1; a.dmg.fw = Math.max(a.dmg.fw, 0.9); b.dmg.rw = Math.max(b.dmg.rw, 0.85); a.fwSide = sd;
    sparksAt(b, 20); spinOut(b, -sd * (4 + Math.random() * 2), a.v > 60 ? 3 : 0); spinOut(a, sd * (3 + Math.random() * 2)); return;
  }
  // otherwise the only incident is a car going off on its own (a spin into the wall)
  if (!pool.length || Math.random() < 0.9) return;
  const v = pool[Math.floor(Math.random() * pool.length)]; retire(v, 'ACCIDENT'); const r = Math.random(); if (r < 0.2) redFlag(v.name); else if (r < 0.55) deploySC(); else deployVSC();
}
// a car that is a lap down on the leader (it may unlap itself behind the safety car, once)
function lapped(c) {
  if (c.dnf || c.pit || c.unlapped || c.isSC) return false;
  const lead = order()[0];
  return lead !== c && lead.prog - c.prog > N * 0.5;
}
function updateSC(dt) {
  const c = sc.car, s = relS(c.prog);
  // after most of a lap behind the safety car, lapped cars are waved past to unlap themselves; then, as the SC
  // crosses the line, "safety car in this lap": it pulls into the pits at the end of that lap.
  if (!sc.unlap && sc.dist > 0.7 * TRACK_LEN) {
    sc.unlap = true;
    say('unlap', lapped(player) ? [['ENG', 'Lapped cars may now overtake. That includes us, go past the safety car and catch the back of the queue.'], ['DRV', 'Copy, going.']]
      : [['ENG', 'Lapped cars may now overtake. Let them through, they will rejoin at the back.']], { prio: 2, cool: 5 });
  }
  if (!sc.ending && sc.unlap && sc.dist > 1.2 * TRACK_LEN && s > 5 && s < 40) { sc.ending = true; say('scin', [['ENG', 'Safety car in this lap. Get ready for the restart, the leader controls the pace.']], { prio: 2, cool: 5 }); }
  if (sc.ending && s >= PIT.auto && s < PIT.auto + 10) {
    scene.remove(c.mesh); sc = null; showMsg('GREEN FLAG', 1.8); say('green', [['ENG', 'Green flag! Go, go!']], { prio: 2, cool: 5 }); return;
  }
  const vt = cornerSpeed(idx(c.prog), 17, 20, 54);
  c.v = c.v < vt ? Math.min(vt, c.v + 10 * dt) : Math.max(vt, c.v - 20 * dt);
  c.prog += c.v * dt / DS; sc.dist += c.v * dt;
  c.d += clamp(-c.d, -3 * dt, 3 * dt);
  trackPos(c.prog, c.d, c); c.steerVis = clamp(KAP[idx(c.prog)] * 2.7, -0.4, 0.4);
  // overtaking the safety car is a penalty
  if (!player.pit && !player.finished) {
    const g = relGap(c, player), ahead = g > 0;
    if (sc.ahead && !ahead && Math.abs(g) < 30) penalise(5, 'PASSING THE SAFETY CAR');
    sc.ahead = ahead;
  }
  place(c, dt);
}
function resetPlayer() {
  const p = player, s = p.sPrev; trackPos(p.ti, 0, p); p.sPrev = s; p.vx = p.vz = p.v = 0; p.steer = 0; camTh = p.th;
}

// ───────────────────────── physics ─────────────────────────
// Energy store for boost, shared rules for every car: a full store gives ~8 s of boost; braking harvests it back.
const ERS_RATE = (boosting, braking) => boosting ? -0.12 : braking ? 0.3 : 0.05;
function updatePlayer(p, dt, live) {
  if (p.crash) {
    if (!p.crash.done) { crashStep(p, dt); p.onTrack = Math.abs(p.d) < HW + KERB + 0.4; p.steerVis *= 0.9; return; }
    if (p.dnf || p.crashed) { p.vx = p.vz = p.v = 0; return; }
    p.crash = null; p.roll = 0; p.recT = 1.4; p.sPrev = ((p.prog % N) + N) % N;            // a spin: the car is turned back to face the right way
    if (live) say('spun', [['ENG', 'Spun around. Wait for a gap, then rejoin carefully.']], { prio: 2, cool: 10 });
  }
  if (p.recT > 0) {
    p.recT -= dt;
    const e = wrapPi(Math.atan2(TX[p.ti], TZ[p.ti]) - p.th); p.th += clamp(e, -3.4 * dt, 3.4 * dt);
    if (Math.abs(p.d) > HW + WALL - 4) { const q = Math.sign(p.d) * 2.5 * dt; p.x -= LX[p.ti] * q; p.z -= LZ[p.ti] * q; }
  }
  if (p.yawV) { p.th += p.yawV * dt; p.yawV *= Math.exp(-4 * dt); if (Math.abs(p.yawV) < 0.01) p.yawV = 0; }   // the twist from a hit
  const A = opts.assist, grip = gripOf(p) * carPerf(p) * adv('grip'), wl = wingLoss(p, Math.abs(p.v));
  let thr = live && (keys.KeyW || keys.ArrowUp) ? 1 : 0;
  let brkIn = live && (keys.KeyS || keys.ArrowDown || keys.Space) ? 1 : 0;
  let sIn = live ? ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) - ((keys.KeyD || keys.ArrowRight) ? 1 : 0) : 0;
  if (live && (wheelIn || padSteer)) sIn = wheelIn || padSteer;                                  // on-screen steering wheel (analogue)
  // Phones and tablets (Options → Cornering help): thumbs are less exact than keys, so the car turns in harder, and slows
  // itself when it is going too fast to make the corner.
  const help = live && !p.finished && opts.help !== false && touchOn();
  if (help) {
    if (p.v > aeroCornerSpeed(p.ti, 0.92 * grip * wl.front * (1 - 0.18 * wl.rear) * (0.67 + 0.33 * setupOf().w.aero), 999, setupOf().b.dec) + 0.5) { brkIn = 1; thr = 0; }
    if (Math.abs(sIn) > 0.12 && p.v > 4) {                     // turning the right way: a hand to reach the line
      const la = idx(p.ti + 3 + p.v / 9), a = clamp(wrapPi(Math.atan2(TX[la], TZ[la]) - p.th) * 2.2 - (p.d - LD[la]) * 0.07, -1, 1);
      if (a * sIn > 0) sIn = Math.sign(sIn) * Math.min(1, Math.abs(sIn) + 0.35 * Math.abs(a));
    }
  }
  if (live && !p.finished) {
    if (A.brake && p.v > aeroCornerSpeed(p.ti, 0.8 * grip * wl.front * (1 - 0.18 * wl.rear) * (0.67 + 0.33 * setupOf().w.aero), 999, setupOf().b.dec) + 0.5) { brkIn = 1; thr = 0; }      // braking assist
    if (A.steer && p.v > 4) {                                                                            // steering assist: nudge towards the racing line
      const la = idx(p.ti + 3 + p.v / 9), a = clamp(wrapPi(Math.atan2(TX[la], TZ[la]) - p.th) * 2.2 - (p.d - LD[la]) * 0.07, -1, 1);
      sIn = clamp(sIn + a * 0.9 * (1 - Math.abs(sIn)), -1, 1);      // your own steering always comes first: full lock is full lock
    }
  }
  p.steer += (sIn - p.steer) * Math.min(1, (wheelIn || padSteer ? 22 : sIn * p.steer < 0 ? 13 : sIn ? 8 : 12) * dt);   // the touch wheel answers faster
  p.brk += (brkIn - p.brk) * Math.min(1, (brkIn ? 5 : 14) * dt);       // brake pressure builds over ~0.3 s
  const brk = brkIn;

  let fx = Math.sin(p.th), fz = Math.cos(p.th);
  let vf = p.vx * fx + p.vz * fz;
  const sp = Math.abs(vf);
  // without ABS, full pressure at lower speed (less downforce) or in the wet locks the wheels: longer stop, little steering, flat-spotted tyres
  p.lock = !A.abs && brk && vf > 6 && p.brk > 0.5 + 0.5 * Math.min(1, sp / 55) - 0.2 * wx.wet;
  // without traction control, full throttle out of slow corners spins the rears
  const spin = !A.tc && thr && p.onTrack && sp < 34 ? (1 - sp / 34) * (0.3 + Math.abs(p.steer)) * (1 + 0.6 * wx.wet) : 0;
  // slipstream: tucked in behind another car there is less drag; dirty air: close behind in a corner, less downforce
  let tow = 0, dirty = 0;
  for (const o of cars) {
    if (o === p || o.pit) continue;
    const rx = o.x - p.x, rz = o.z - p.z, lon = rx * fx + rz * fz, lat = rx * fz - rz * fx;
    if (lon > 3 && lon < 42 && Math.abs(lat) < 1.6) tow = Math.max(tow, 1 - lon / 42);
    if (lon > 2 && lon < 25 && Math.abs(lat) < 2.5) dirty = Math.max(dirty, 1 - lon / 25);
  }
  p.tow = sp > 30 ? tow : 0; p.dirty = dirty;

  p.boost = thr && (keys.ShiftLeft || keys.ShiftRight) && p.ers > 0.02 && p.onTrack;
  p.ers = clamp(p.ers + ERS_RATE(p.boost, brkIn > 0) * dt, 0, 1);
  const top = state === 'formation' ? formationTop(p) : p.cool ? 34 : ((p.boost ? VMAX + 7 : VMAX) * (1 + 0.045 * p.tow) * (p.drsOpen ? 1.06 : 1) + (p.otm ? 2.5 : 0)) * (p.finished ? 0.5 : 1);   // cool-down: ~120 km/h

  // Yellow flag: the car is slowed automatically to YEL_V through the zone (and no overtaking, see flags).
  const yCap = yellowCap(p), yel = p.flag === 'yellow' && yCap < Infinity;
  if (yel && !p.yelSaid) { p.yelSaid = true; say('yel', [['ENG', 'Yellow flag ahead. The car slows itself down, no overtaking.']], { prio: 2, cool: 12 }); }
  if (!yel) p.yelSaid = false;
  // Cornering: the steering turns the car as hard as the grip allows (full lock = all of it), and the grip comes
  // from the tyres plus the downforce, so it grows with speed. Heavy braking takes a little of it.
  const su = setupOf();
  const mu = (p.onTrack ? latGrip(sp, dirty, su.w.aero) * grip : p.gravel ? 8 : 11) * (p.lock ? 0.35 : 1);
  const latAvail = mu * (brk ? 1 - su.b.turn * Math.max(0.35, p.brk) : 1);
  p.th += p.steer * wl.front * (1 + 0.06 * su.bal) * (help ? 1.4 : 1) * (latAvail / Math.max(sp, 9)) * Math.min(1, sp / 4) * (vf >= 0 ? 1 : -1) * dt;
  if (wl.rear > 0.05 && p.onTrack) p.th += p.steer * wl.rear * (thr || brk ? 0.3 : 0.16) * dt;                              // no rear wing: the back comes round
  if (p.dmg.fw >= 0.45 && p.dmg.fw < 0.8 && sp > 15) p.th -= (p.fwSide || 1) * 0.012 * Math.min(1, sp / 60) * dt;            // half a front wing: pulls to the side that still has one
  if (spin > 0.3) p.th += p.steer * spin * 0.9 * dt;

  fx = Math.sin(p.th); fz = Math.cos(p.th);
  const lx = fz, lz = -fx;
  vf = p.vx * fx + p.vz * fz;
  let vl = p.vx * lx + p.vz * lz;

  const pTop = state === 'formation' || p.cool || p.finished ? top : ((p.boost ? VMAX + 7 : VMAX) + (p.otm ? 2.5 : 0)) * (0.5 + 0.5 * carPerf(p));   // engine power, as the top speed it gives
  if (thr && (!p.finished || p.cool)) vf += Math.max(0, Math.min(driveAcc(vf, pTop), top > pTop ? Infinity : driveAcc(vf, top))) * dt * (p.onTrack ? 1 : p.gravel ? 0.75 : 0.45) * (spin > 0.3 ? 1 - 0.5 * Math.min(1, spin) : 1) * Math.min(1, 0.55 + 0.45 * grip + sp / 60);
  if (brk || p.finished && vf > top) {
    if (vf > 0.5) vf = Math.max(0, vf - brakeDecel(vf) * setupOf().b.dec * (p.onTrack ? grip : 0.6) * (p.lock ? 0.7 : 1) * (brk ? Math.max(0.35, p.brk) : 1) * dt);
    else if (brk) vf = Math.max(-14, vf - 9 * dt);
  }
  vf -= dragOf(vf, p.tow, p.drsOpen) * setupOf().w.drag * (1 - 0.14 * p.dmg.rw + 0.05 * p.dmg.fw) * dt;
  if (vf > yCap) vf = Math.max(yCap, vf - 30 * dt);        // automatic braking: yellow flag, VSC speed, no passing
  if (!thr && !brk && Math.abs(vf) < 0.3) vf = 0;
  if (!p.onTrack && sp > 22) vf -= vf * 1.5 * dt;        // grass is slow
  if (p.gravel) vf -= (vf * 0.32 + Math.sign(vf) * 1.5) * dt; // gravel drags: flat out you settle near 90 km/h and can drive back on
  // the tyres pull any sideways slip back in, harder at speed (downforce), so the car goes where it points
  vl *= Math.exp(-(p.onTrack ? ((10 + sp * 0.25) * Math.min(1, grip + 0.1) - 7 * Math.min(1, spin)) * (1 - 0.72 * wl.rear) * (1 - 0.3 * su.bal) : p.gravel ? 3 : 4) * dt);
  p.slip = Math.abs(vl);

  p.vx = fx * vf + lx * vl; p.vz = fz * vf + lz * vl;
  p.x += p.vx * dt; p.z += p.vz * dt; p.v = vf;

  // where are we on the circuit?
  let best = p.ti, bd = 1e18;
  for (let k = -24; k <= 24; k++) {
    const j = (p.ti + k + N) % N, dx = p.x - PX[j], dz = p.z - PZ[j], q = dx * dx + dz * dz;
    if (q < bd) { bd = q; best = j; }
  }
  if (p.ti !== best) { (p.trace ||= new Float32Array(N).fill(-1))[best] = raceT - p.lapT; }   // lap time at each point (for the delta)
  p.ti = best;
  const rx = p.x - PX[best], rz = p.z - PZ[best];
  p.d = rx * LX[best] + rz * LZ[best];
  if (live && Math.abs(p.d) > HW && Math.abs(p.d) < HW + KERB && Math.abs(p.v) > 15 && (p.kerbBz = (p.kerbBz || 0) - dt) < 0) { p.kerbBz = 0.14; buzz(16); }   // kerb rumble
  const sNow = best + clamp((rx * TX[best] + rz * TZ[best]) / DS, -0.5, 0.5);
  let dl = sNow - p.sPrev; if (dl > N / 2) dl -= N; if (dl < -N / 2) dl += N;
  p.prog += dl; p.sPrev = sNow;
  p.onTrack = Math.abs(p.d) < HW + KERB + 0.4 || inPitEntry(p);
  p.gravel = inGravel(best, p.d);

  const lim = HW + WALL - 1.1;
  if (Math.abs(p.d) > lim) {                             // barrier
    const s = Math.sign(p.d), over = Math.abs(p.d) - lim;
    p.x -= LX[best] * s * over; p.z -= LZ[best] * s * over;
    const vn = (p.vx * LX[best] + p.vz * LZ[best]) * s;
    if (vn > 0) {
      const head = (fx * LX[best] + fz * LZ[best]) * s;        // nose first, side on or tail first
      p.vx -= LX[best] * s * vn * 1.35; p.vz -= LZ[best] * s * vn * 1.35; const keep = 1 - Math.min(0.45, vn * 0.025); p.vx *= keep; p.vz *= keep;
      if (head > 0) p.yawV = clamp((p.yawV || 0) - s * vn * 0.1, -2.5, 2.5);   // the wall turns the nose away
      if (vn > 2.5 && live) { sparksAt(p, vn * 1.5); crashSound(clamp(vn / 22, 0.08, 1)); buzz(Math.min(250, vn * 12)); }
      if (vn > 5 && live && !p.finished) {
        if (vn > 12) say('wall', [['DRV', "I'm in the wall!"]], { prio: 3, cool: 8 });
        if (vn > 24 && !p.dnf && !p.crashed) { crashOut(p, vn); deploySC(); }   // a very hard hit ends the race (or session)
        else {
          addDamage(p, head > 0.45 ? 'fw' : head < -0.45 ? 'rw' : 'floor', (vn - 5) / (head > 0.45 ? 22 : 28), s);
          if (vn > 14 && !p.dnf) {                              // a hard one: bits fly and the car spins back across the track
            for (let e = 0; e < 3; e++) throwPart(p, 'shard', p.vx * 0.6 + (Math.random() - 0.5) * 8, p.vz * 0.6 + (Math.random() - 0.5) * 8, 2 + Math.random() * 4);
            startCrash(p, false, -s * (2.5 + vn * 0.25));
          }
        }
      }
    }
  }
  p.dmgCool -= dt;
  p.roll += (-p.steer * Math.min(1, sp / 40) * 0.03 - p.roll) * Math.min(1, 8 * dt);
  p.steerVis = p.steer * (0.34 - 0.2 * Math.min(1, sp / VMAX));
}

// ───────────────────────── flags for every car ─────────────────────────
// Yellow: in a marshal's yellow zone. Slow down, no overtaking (passing the stricken car itself is allowed).
// Blue: a car a lap ahead is closing in behind. Lapped AI cars move off the racing line and lift to let it by.
// The player is held to the same rules: overtaking under yellow, or holding up a leader under blue for too
// long, is a 5 second penalty.
const blocking = o => !o.dnf && !o.gone && !o.pit && !o.isSC && Math.abs(o.v) > 6;
function carFlags(dt) {
  if (duel) return;
  const Y = trackside.yellow, race = !timed();
  for (const c of cars) {
    if (c.isSC || c.gone || c.dnf) { c.flag = null; continue; }
    c.flag = !sc && Y[idx(c.prog)] ? 'yellow' : null;
    c.blueBy = null;
    if (race && !c.pit) for (const o of cars) { const d = o.prog - c.prog; if (o !== c && !o.dnf && !o.pit && d > N - 60 && d < N) { c.flag = 'blue'; c.blueBy = o; break; } }
    // no overtaking under yellow or behind the safety car, for anyone: a running car that was ahead (within
    // ~250 m) and is now behind is a 5 s penalty. Passing a stopped, crashed or pitting car is allowed.
    const rule = sc ? (sc.unlap && !sc.ending && lapped(c) ? null : 'SC') : vsc ? 'VSC' : c.flag === 'yellow' ? 'Y' : null;   // the SC rule holds until it is in the pits; lapped cars may unlap
    if (rule && !c.pit && !c.finished) {
      const ok = o => o !== c && !o.isSC && !o.dnf && !o.gone && !o.pit && Math.abs(o.v) > (sc ? 2 : 6);   // only a stopped car may be passed
      if (c.noPass !== rule) { c.noPass = rule; c.npAhead = new Set(); }
      for (const o of cars) {
        if (!ok(o)) { c.npAhead.delete(o); continue; }
        const g = relGap(o, c) * DS;
        if (g > 1 && g < 250) c.npAhead.add(o);
        else if (g < -2 && c.npAhead.has(o)) {
          c.npAhead.delete(o);
          if (c.isPlayer && raceT - c.lastPen > 6) penalise(5, rule === 'SC' ? 'OVERTAKING UNDER SAFETY CAR' : rule === 'VSC' ? 'OVERTAKING UNDER VSC' : 'OVERTAKING UNDER YELLOW', c);
        } else if (g <= -2 || g >= 250) c.npAhead.delete(o);
      }
    } else c.noPass = c.npAhead = null;
    if (c.isPlayer && state === 'race') {
      c.blueT = c.flag === 'blue' ? (c.blueT || 0) + dt : 0;
      if (c.blueT > 5 && c.blueBy) say('blue', [['ENG', `Blue flags. ${surname(c.blueBy)} is a lap ahead, let them through or it's a penalty.`]], { prio: 2, cool: 30 });
      if (c.flag === 'yellow' && !c.wasYellow) say('yellow', [['ENG', pick(['Yellow flag ahead, car stopped. Lift, no overtaking.', 'Yellow, yellow. There is a car in the barrier. Careful.', 'Double waved yellows ahead. Be ready to slow down.'])]], { prio: 2, cool: 25 });
      c.wasYellow = c.flag === 'yellow';
      if (c.blueT > 14) { c.blueT = 0; penalise(5, 'IGNORING BLUE FLAGS'); }
    }
  }
}

function updateAI(c, dt) {
  if (c.net) { updateNet(c, dt); return; }
  if (c.dnf) { updateRetired(c, dt); return; }
  if (c.crash) {
    if (!c.crash.done) { crashStep(c, dt); return; }
    c.crash = null; c.thOff = wrapPi(c.th - Math.atan2(TX[idx(c.prog)], TZ[idx(c.prog)])); c.v = Math.min(c.v, 4);   // spun: turn round and rejoin
  }
  const i = idx(c.prog);
  const g = clamp(gripOf(c), 0.5, 1.1);
  const ag = adv('aggro'), bold = Math.min(1.5, (c.entry ? ((c.driver.num * 37) % 10) / 10 : 0.5) * ag + 0.4 * Math.max(0, ag - 1));                        // how hard this driver attacks (always the same)
  let sLat = c.skill * c.skill * g * 0.98, sBrk = c.skill * g * 0.9;    // the same car model, scaled by skill
  let top = ((VMAX - 3) * (0.9 + 0.1 * c.skill) * (c.drsOpen ? 1.06 : 1) + (c.otm ? 2.5 : 0)) * (c.finished ? 0.45 : 1);
  if (sc) top = Math.min(top, 62);
  if (c.flag === 'yellow') top = Math.min(top, YEL_V);       // yellow flag: slowed automatically (and before it, below)
  if (vsc) top = Math.min(top, VSC_V - 1);
  let vt = Math.min(aeroCornerSpeed(i, sLat, top), yellowCap(c)), tow = 0;
  let target = sc ? 0 : clamp(KAP[(i + 6) % N] * 260 + c.lane, -(HW - 1.6), HW - 1.6);
  if (c.finished) { top = Math.min(top, 34); target = Math.abs(KAP[i]) < 0.002 ? Math.sin(raceT * 0.9 + c.skill * 9) * 3.5 : 0; }   // cool-down lap: easy pace, weaving to pick up rubber
  if (c.flag === 'blue') {                                 // move over to the side the leader is not on, and lift
    const L = c.blueBy, side = L && Math.abs(L.d - c.d) > 0.5 ? Math.sign(c.d - L.d) : (c.d >= 0 ? 1 : -1);
    target = side * (HW - 1.7);
    const behind = L ? -relGap(L, c) * DS : 99; vt *= behind < 35 ? 0.78 : 0.92;   // back right off once it is close
  }
  const unlapping = sc && sc.unlap && !sc.ending && lapped(c);
  if (unlapping) {                                         // waved past: up the side of the queue at a steady pace
    vt = Math.min(vt, aeroCornerSpeed(i, sLat, 46)); target = (c.slotLane >= 0 ? 1 : -1) * (HW - 2.2);
    if (relGap(sc.car, c) * DS < -25) c.unlapped = true;   // past the safety car: from here on it queues like everyone
  }
  // bold rivals brake later and carry more speed when there is a car to catch (set before the loop: braking for a car ahead always wins)
  if (ag > 1.05 && !sc && !vsc && !c.flag && !c.finished && cars.some(o => { const q = o !== c && !o.pit && !o.gone && !o.dnf ? relGap(o, c) * DS : 0; return q > 0 && q < 30; })) {
    sBrk *= 1 + 0.12 * (ag - 1); top *= 1 + 0.012 * (ag - 1); vt = Math.min(aeroCornerSpeed(i, sLat * (1 + 0.05 * (ag - 1)), top), yellowCap(c));
  }
  for (const o of (unlapping ? [] : sc ? [...cars, sc.car] : cars)) {
    if (o === c || o.pit || o.gone) continue;
    const gap = relGap(o, c) * DS;
    // behind the safety car: hold station, no overtaking (a stranded car may still be passed)
    // queue behind every running car, however slow, braking in time to keep ~10 m
    if (sc && gap > 0 && gap < 120 && (o.isSC || (!o.dnf && o.v > 2))) {
      vt = Math.min(vt, Math.sqrt(Math.max(0, o.v * o.v + 2 * 24 * (gap - 11))), gap < 30 ? Math.max(0, o.v + (gap - 10) * 0.6) : Infinity);
      continue;
    }
    if (gap > 4 && gap < 36 && Math.abs(o.d - c.d) < 1.5) tow = Math.max(tow, 1 - gap / 36);
    // under yellow: no overtaking, just follow (a stopped or crashed car may be passed)
    if ((c.flag === 'yellow' || vsc) && blocking(o) && gap > 0 && gap < 16) { vt = Math.min(vt, Math.max(o.v - 0.5 + (gap - 9) * 0.5, 4)); continue; }
    if (c.flag === 'blue' && o === c.blueBy) continue;      // it's lapping us: let it go
    if (o.flag === 'blue' && o.blueBy === c && gap > 0) continue;   // lapping them: they're moving aside
    // the player, or a car in trouble, much slower in front: move over early, and brake rather than ram it
    if ((o.isPlayer || o.dnf || o.crash) && gap > 0 && gap < 80 && c.v > o.v + 4 && Math.abs(o.d - c.d) < 2.6) {
      const side = Math.abs(c.d - o.d) > 0.3 ? Math.sign(c.d - o.d) : o.d > 0 ? -1 : 1, sd = Math.abs(o.d + side * 3.2) > HW - 1.3 ? -side : side;
      target = o.d + sd * 3.2;
      if (Math.abs(o.d - c.d) < 2.2) vt = Math.min(vt, Math.sqrt(Math.max(0, o.v * Math.abs(o.v) + 2 * 13 * Math.max(0, gap - 8))) + 2);
      continue;
    }
    if (ag < 0.95 && gap > 2 && gap < 18 && o.v > 8) vt = Math.min(vt, Math.max(o.v + (gap - 6 - 6 * (1 - ag)) * 0.5 + 6 * ag * ag, 6));   // careful rivals hold station instead of attacking
    if (gap > -2 && gap < 16 && Math.abs(o.d - c.d) < 2.5) {
      const room = 2.9 - 0.4 * clamp(ag - 1, -0.5, 1);                                      // bold ones leave less room
      let side = c.d >= o.d ? 1 : -1;
      if (gap > 5 && Math.abs(o.d - c.d) < 0.8) { const K = KAP[(i + 40) % N]; if (Math.abs(K) > 0.004) side = Math.sign(K); }   // right behind: go for the inside of the next corner
      if (gap > 2 && !vsc && c.flag !== 'yellow') sBrk = Math.max(sBrk, c.skill * g * (0.92 + 0.07 * bold));                     // and brake a little later
      if (Math.abs(o.d + side * room) > HW - 1.3) side = -side;
      target = o.d + side * room;
      if (gap > 0 && gap < 8.5 && Math.abs(o.d - c.d) < 2.1) vt = Math.min(vt, Math.max(o.v - 1, 6));
    }
  }
  if (tow && vt >= top) vt = top * (1 + 0.03 * tow);
  // Boost (ERS) by the same rules as the player: on straights while the store lasts, recharged under braking.
  const live = state === 'race' && !c.finished && !sc && !vsc && c.flag !== 'yellow';
  c.boost = live && vt >= top * 0.97 && c.v > 40 && c.ers > (c.boost ? 0.02 : 0.3);
  if (c.boost) { top += 7; vt = Math.max(vt, top); }
  c.ers = clamp(c.ers + ERS_RATE(c.boost, c.v > vt + 1) * dt, 0, 1);
  if (Math.abs(c.thOff || 0) > 0.4) vt = Math.min(vt, 5);     // pointing the wrong way: turn round first
  const lat = Math.min(4.5, 1 + c.v * 0.3) * dt; c.d += clamp(target - c.d, -lat, lat);
  aiKnock(c, dt);
  if (c.v < vt) c.v = Math.min(vt, c.v + Math.max(0.3, driveAcc(c.v, top + 2) - dragOf(c.v)) * c.skill * dt);
  else c.v = Math.max(vt, c.v - brakeDecel(c.v) * sBrk * dt);
  c.prog += c.v * dt / DS;
  const before = c.th;
  trackPos(c.prog, c.d, c);
  const yaw = wrapPi(c.th + (c.thOff || 0) - before) / dt; c.th += c.thOff || 0;
  c.roll += (clamp(-yaw * 0.05, -0.03, 0.03) - c.roll) * Math.min(1, 8 * dt);
  c.steerVis += (clamp(yaw * 3.6 / Math.max(c.v, 6), -0.4, 0.4) - c.steerVis) * Math.min(1, 10 * dt);
}

// Contact between the player and another car: both are bodies of the same weight, so the hit is shared. Each takes
// half the closing speed, a push along the line of contact and a twist that depends on where it was hit; a hard
// enough hit spins either car, and a very hard one ends the other car's race.
function collide(p) {
  const fx = Math.sin(p.th), fz = Math.cos(p.th), lx = fz, lz = -fx;
  if (p.crash && !p.crash.done) return;                  // (crashStep does its own)
  const caution = sc || vsc || p.flag === 'yellow', racing = state === 'race' && !p.finished;
  for (const o of (sc ? [...cars, sc.car] : cars)) {
    if (o === p || o.pit || o.gone || o.inPit || o.crash?.y > 1) continue;
    const rx = o.x - p.x, rz = o.z - p.z;
    const lon = rx * fx + rz * fz, lat = rx * lx + rz * lz;
    const pl = CAR_LEN * 0.94 - Math.abs(lon), pw = 1.95 - Math.abs(lat);
    if (pl <= 0 || pw <= 0) continue;
    const side = pw < pl, sg = side ? Math.sign(lat) || 1 : Math.sign(lon) || 1;
    const nx = side ? lx * sg : fx * sg, nz = side ? lz * sg : fz * sg;       // from us to them
    const sliding = o.crash && !o.crash.done, i = idx(o.prog);
    const ox = sliding ? o.crash.vx : Math.sin(o.th) * o.v + LX[i] * (o.kd || 0), oz = sliding ? o.crash.vz : Math.cos(o.th) * o.v + LZ[i] * (o.kd || 0);
    const hit = o.net?.hit, fade = hit ? Math.exp(-(raceT - hit.t) / (0.12 + (duel?.net?.rtt || 100) / 1000)) : 0;   // online: their bounce only reaches us a moment later, so count it now
    const dv = (p.vx - ox) * nx + (p.vz - oz) * nz - (hit ? (hit.x * nx + hit.z * nz) * fade : 0);                        // closing speed
    if (side) { p.x -= nx * pw * 0.6; p.z -= nz * pw * 0.6; if (!sliding) o.d += (Math.sign(o.d - p.d) || sg) * pw * 0.4; }
    else if (sg > 0) { p.x -= fx * pl; p.z -= fz * pl; }
    else if (!sliding) o.prog -= pl / DS;
    if (dv <= 0) continue;
    const J = dv * (o.net ? 0.52 : 0.62);
    if (o.net) o.net.hit = { x: (hit?.x || 0) * fade + nx * J, z: (hit?.z || 0) * fade + nz * J, t: raceT };
    const soft = side && dv < 5 ? 0.4 : sg < 0 && !side ? 0.6 : 0.8, a = clamp(lon / 2, -2.4, 2.4);
    p.vx -= nx * J * soft; p.vz -= nz * J * soft;          // (the player's car is a little sturdier)
    const wp = side ? -sg * a * J * 0.11 : sg * lat * J * 0.07, wo = side ? -sg * a * J * 0.11 : sg * lat * J * 0.07;
    const rub = o.net && side && dv < 8 && raceT - (o.net.twistT ?? -9) < 0.4; if (o.net && !rub) o.net.twistT = raceT;   // online: leaning on each other for a while is one touch, not sixty a second
    const twist = rub ? 0 : dv > 5 ? 0.6 : 0.3, yMax = dv > 5 ? 1.4 : 0.5; p.yawV = clamp((p.yawV || 0) + wp * twist, -yMax, yMax);   // light touches barely turn you
    if (sliding) { o.crash.vx += nx * J; o.crash.vz += nz * J; } else if (!o.dnf) knock(o, nx * J, nz * J, wo);
    if (dv > 1.5 && raceT - (p.hitT ?? -9) > 0.12) {
      p.hitT = raceT; crashSound(clamp(dv / 22, 0.08, 1)); buzz(Math.min(250, 30 + dv * 12));
      const cx = (p.x + o.x) / 2, cz = (p.z + o.z) / 2; sparksAt({ x: cx, z: cz }, 4 + dv * 1.5);
    }
    if (!racing) continue;
    if (dv > 4 && p.dmgCool <= 0) {
      p.dmgCool = 1;
      if (side) { addDamage(p, 'floor', Math.min(0.12, (dv - 6) / 60)); addDamage(o, 'floor', Math.min(0.2, (dv - 6) / 40)); }   // rubbing wheels is free
      else if (sg > 0) { addDamage(p, 'fw', (dv - 5) / 20, Math.sign(lat)); addDamage(o, 'rw', (dv - 4) / 20); }
      else { addDamage(p, 'rw', (dv - 6) / 26); addDamage(o, 'fw', (dv - 4) / 20); }
      if (dv > 8) for (let e = 0; e < 3; e++) throwPart(e % 2 ? o : p, 'shard', p.vx * 0.6 + (Math.random() - 0.5) * 9, p.vz * 0.6 + (Math.random() - 0.5) * 9, 2 + Math.random() * 4);
    }
    if (sliding || o.isSC) continue;
    const ours = side || sg > 0;
    if (dv > 26 && ours && !timed() && !o.dnf) { if (sg > 0 && !side && raceT - p.lastPen > 10) penalise(5, 'CAUSING A COLLISION'); spinOut(o, wo * 3, dv * 0.12); }
    else if (!o.dnf && !o.finished && dv > (side ? 9 : 12)) spinOut(o, wo * 3);
    if (!p.dnf && !p.crashed && !caution && dv > (side ? 16 : sg > 0 ? 22 : 18)) spinOut(p, wp * 3, dv > 30 ? dv * 0.1 : 0);
  }
}

// ───────────────────────── audio ─────────────────────────
let actx, master, eng = null, pass = null, noiseBuf = null;
// The engine is modelled on a 1.6 litre V6 turbo hybrid: the crank turns at up to ~12,000 rpm in the race, the six
// cylinders fire three times per turn, so the note is strongest at 3× the crank rate, with the rasp of the
// other crank orders around it. Two exhaust banks slightly apart, an intake roar, the turbo whistle, the electric
// motor's whine, ignition cuts on upshifts, and pops and crackles on the overrun.
function v6Wave(ctx) {
  const n = 40, re = new Float32Array(n), im = new Float32Array(n);
  for (let h = 1; h < n; h++) {
    const fire = h % 3 === 0 ? 1 : 0.32;                           // firing orders dominate, odd crank orders give the rasp
    im[h] = fire * Math.pow(h, -0.72) * (1 + 0.25 * Math.sin(h * 1.7));
  }
  return ctx.createPeriodicWave(re, im);
}
function engineVoice(ctx, out, wave) {
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.setPeriodicWave(wave); o2.setPeriodicWave(wave);
  const shaper = ctx.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.2); }
  shaper.curve = curve;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.8;
  const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 900; body.gain.value = 5; body.Q.value = 1.2;
  const g1 = ctx.createGain(), g2 = ctx.createGain(), gain = ctx.createGain(); g1.gain.value = 0.55; g2.gain.value = 0.45; gain.gain.value = 0;
  o1.connect(g1).connect(shaper); o2.connect(g2).connect(shaper); shaper.connect(body).connect(lp).connect(gain).connect(out);
  o1.start(); o2.start();
  return { o1, o2, lp, gain };
}
function noiseSource(ctx) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.start(); return src;
}
function initAudio() {
  if (actx) { actx.resume(); return; }
  try {
    actx = new AudioContext(); master = actx.createGain(); master.gain.value = 0;
    const comp = actx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const wave = v6Wave(actx);
    eng = engineVoice(actx, master, wave);
    // intake and mechanical roar: band-passed noise that follows the revs
    const ns = noiseSource(actx), nbp = actx.createBiquadFilter(); nbp.type = 'bandpass'; nbp.Q.value = 0.9;
    const ng = actx.createGain(); ng.gain.value = 0; ns.connect(nbp).connect(ng).connect(master);
    // turbo whistle and the MGU-K whine
    const tb = actx.createOscillator(), tg = actx.createGain(); tb.type = 'sine'; tg.gain.value = 0; tb.connect(tg).connect(master); tb.start();
    const kw = actx.createOscillator(), kg = actx.createGain(); kw.type = 'triangle'; kg.gain.value = 0; kw.connect(kg).connect(master); kw.start();
    // tyres and air: squeal when they slide, rumble over the kerbs, wind with speed, and a broken wing scraping the road
    const loop = (type, f, q) => { const n = noiseSource(actx), b = actx.createBiquadFilter(), g = actx.createGain(); n.playbackRate.value = 0.8 + Math.random() * 0.4; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; n.connect(b).connect(g).connect(master); return { b, g: g.gain }; };
    eng.skid = loop('bandpass', 1150, 7); eng.skid2 = loop('bandpass', 1900, 5); eng.kerb = loop('lowpass', 130, 2); eng.wind = loop('bandpass', 600, 0.5); eng.scrape = loop('bandpass', 3400, 1.5);
    Object.assign(eng, { nbp, ng, tb, tg, kw, kg, gear: 0, lastThr: 0, pop: 0 });
    // another car passing: its own engine, heard by distance and pitched by the Doppler effect
    const pg = actx.createGain(); pg.gain.value = 1; pg.connect(master);
    pass = engineVoice(actx, pg, wave);
  } catch (e) { actx = null; }
}
// a short burst: shift cuts, overrun pops, impacts
function burst(dur, vol, freq, q = 1, type = 'bandpass') {
  if (!actx || muted) return;
  const t = actx.currentTime, src = actx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = 0.7 + Math.random() * 0.6;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  src.connect(f).connect(g).connect(master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
}
function crashSound(k) {
  if (!actx || muted || paused) return;
  burst(0.5 + k * 0.6, 0.5 * k + 0.1, 500, 0.6, 'lowpass');                  // the impact
  burst(0.25 + k * 0.4, 0.25 * k, 3200, 0.8);                                  // carbon fibre breaking
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();   // the thump
  o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.35);
  g.gain.setValueAtTime(0.6 * k + 0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.45);
}
// A hidden tab stops drawing frames, so silence the engine directly instead of waiting for the next frame.
// The radio voice is the phone's own speech: it would carry on reading queued messages after the game is closed or
// switched away from, so stop it, drop the queue, and pause a session that is running.
function goneAway() {
  if (duel) for (const k in keys) keys[k] = false;
  try { window.speechSynthesis?.cancel(); } catch {}
  radio.clear();
  if (!duel && (state === 'race' || state === 'countdown' || state === 'formation')) setPaused(true);
  if (actx) { master.gain.cancelScheduledValues(actx.currentTime); master.gain.value = 0; actx.suspend(); }
}
addEventListener('pagehide', goneAway);
addEventListener('blur', goneAway);                    // switching app or locking the phone
document.addEventListener('freeze', goneAway);
addEventListener('focus', () => { if (actx && !document.hidden) actx.resume(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) goneAway();
  if (!actx) return;
  if (document.hidden) { master.gain.cancelScheduledValues(actx.currentTime); master.gain.value = 0; actx.suspend(); } else actx.resume();
});
function updateAudio(rpm, thr) {
  if (!actx || !eng) return;
  // Only while actually driving: never in the menu, on the podium, on the results screen, paused, or with the tab hidden.
  const driving = state === 'race' || state === 'countdown' || state === 'formation' || (state === 'finished' && $('results').classList.contains('hidden') && $('brief').classList.contains('hidden'));
  const t = actx.currentTime, on = !muted && !paused && !document.hidden && driving && !replay;
  const p = player, crashed = p && (p.dnf || p.crashed || (p.crash && !p.crash.done));
  // crank speed: ~4,000 rpm idle, 10,500–12,000 through the gears
  const erpm = crashed ? 3000 : state === 'countdown' ? 4200 + thr * 5800 : 4000 + rpm * 8200, rev = erpm / 60;
  const tc = 0.025;
  eng.o1.frequency.setTargetAtTime(rev, t, tc); eng.o2.frequency.setTargetAtTime(rev * 1.006, t, tc);
  eng.lp.frequency.setTargetAtTime(900 + rpm * 4200 * (0.55 + 0.45 * thr), t, 0.04);
  eng.nbp.frequency.setTargetAtTime(rev * 3 * 1.5, t, 0.05);
  eng.ng.gain.setTargetAtTime(on ? 0.012 + 0.03 * thr * rpm : 0, t, 0.06);
  const spd = p ? Math.abs(p.v) : 0;
  eng.tb.frequency.setTargetAtTime(2200 + rpm * 4200, t, 0.08); eng.tg.gain.setTargetAtTime(on ? 0.004 * thr * rpm : 0, t, 0.15);
  eng.kw.frequency.setTargetAtTime(500 + spd * 11, t, 0.05); eng.kg.gain.setTargetAtTime(on && spd > 3 ? 0.0025 + (p.boost ? 0.004 : 0) : 0, t, 0.1);
  const cr = p && p.crash && !p.crash.done ? p.crash : null, road = p && Math.abs(p.d) < HW + KERB;
  const sk = !on || !p || !road || spd < 5 ? 0 : cr ? (cr.y > 0.05 ? 0 : 1) : clamp(Math.max(p.lock ? 0.8 : 0, ((p.slip || 0) - 2.2) / 5, Math.abs(p.steer) > 0.92 && spd > 14 ? 0.22 : 0), 0, 1);
  const dry = 1 - 0.7 * wx.wet;
  eng.skid.g.setTargetAtTime(sk * 0.16 * dry, t, 0.05); eng.skid2.g.setTargetAtTime(sk * 0.07 * dry, t, 0.05); eng.skid.b.frequency.setTargetAtTime(950 + spd * 5, t, 0.08);
  const onKerb = on && p && !p.pit && !cr && Math.abs(p.d) > HW - 0.2 && road && spd > 8;
  eng.kerb.g.setTargetAtTime(onKerb ? 0.5 * (0.6 + 0.4 * Math.sign(Math.sin(t * spd * 2.2))) : 0, t, 0.01);
  eng.wind.g.setTargetAtTime(on ? 0.05 * (spd / VMAX) ** 2 : 0, t, 0.1); eng.wind.b.frequency.setTargetAtTime(400 + spd * 9, t, 0.1);
  eng.scrape.g.setTargetAtTime(on && p && spd > 6 && (cr && cr.y <= 0.05 && p.dnf || p.dmg.fw > 0.45) ? 0.05 * Math.min(1, spd / 30) * (0.5 + Math.random() * 0.5) : 0, t, 0.03);
  // gearshifts: the ignition cut makes a short gap on the way up; the way down blips and crackles
  const gear = p && state === 'race' ? Math.floor(clamp(spd / (VMAX + 8), 0, 0.999) * 8) : 0;
  let cut = 1;
  if (on && gear !== eng.gear) {
    if (gear > eng.gear && thr) { cut = 0.25; eng.cutT = 0.05; } else if (gear < eng.gear) { burst(0.09, 0.05, 1800, 1.5); }
    eng.gear = gear;
  }
  if (eng.cutT > 0) { eng.cutT -= 1 / 60; cut = 0.25; }
  // lifting off at high revs: pops and bangs on the overrun
  if (on && eng.lastThr && !thr && rpm > 0.6) eng.pop = 0.7;
  eng.lastThr = thr;
  if (on && eng.pop > 0) { eng.pop -= 1 / 60; if (Math.random() < 0.18) burst(0.05 + Math.random() * 0.05, 0.04 + Math.random() * 0.05, 700 + Math.random() * 1500, 1.2); }
  eng.gain.gain.setTargetAtTime(on ? (0.05 + 0.07 * thr) * cut * (crashed ? 0.4 : 1) : 0, t, cut < 1 ? 0.008 : 0.05);
  // the nearest other car within ~80 m: louder as it gets close, higher when it comes towards us (Doppler)
  let near = null, nd = 80;
  if (on && p && state === 'race') for (const c of cars) {
    if (c === p || c.dnf || c.gone || c.pit) continue;
    const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < nd) { nd = d; near = c; }
  }
  if (near) {
    const dx = near.x - p.x, dz = near.z - p.z, dl = Math.max(1, Math.hypot(dx, dz));
    const vr = ((Math.sin(near.th) * near.v - p.vx) * dx + (Math.cos(near.th) * near.v - p.vz) * dz) / dl;   // >0 moving away
    const dop = 343 / (343 + clamp(vr, -120, 120)), crev = (4000 + clamp(Math.abs(near.v) / VMAX, 0.2, 1) * 8000) / 60 * dop;
    pass.o1.frequency.setTargetAtTime(crev, t, 0.04); pass.o2.frequency.setTargetAtTime(crev * 1.007, t, 0.04);
    pass.lp.frequency.setTargetAtTime(1200 + 2400 * (1 - nd / 80), t, 0.05);
    pass.gain.gain.setTargetAtTime(0.09 * Math.pow(1 - nd / 80, 2), t, 0.05);
  } else pass.gain.gain.setTargetAtTime(0, t, 0.1);
  master.gain.setTargetAtTime(on ? 1 : 0, t, 0.06);
}

// ───────────────────────── HUD ─────────────────────────
const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
let msgTimer = 0;
// No big text over the track: events reach the driver as team radio. `line` is what the engineer says; when
// it is left out the event already has its own radio call (or the HUD shows it), so nothing more is said.
function showMsg(text, dur = 1.6, warn = false, line = null) {
  msgTimer = dur; $('msg').dataset.last = text;          // kept for tests and the wrong-way check
  if (line) say('msg:' + text.slice(0, 14), [['ENG', line]], { prio: warn ? 2 : 1, cool: 4 });
}
const radio = makeRadio({ $, getCtx: () => actx, muted: () => muted, voiceOn: () => opts.radio === 2 });
const say = (key, lines, o) => { if (!watch && opts.radio && state !== 'menu') radio.say(key, lines, o); };
const podium = makePodium({ scene, fx, canvasTex });
// Race order counts time penalties once cars have finished.
const order = () => timed() ? [...cars].sort((a, b) => (!!a.qOut - !!b.qOut) || (a.qOut ? (b.qOut - a.qOut) || (a.qPos - b.qPos) : (a.best || 1e9) - (b.best || 1e9))) : [...cars].sort((a, b) => (a.dnf - b.dnf) || (a.dnf ? b.prog - a.prog
  : (a.finished && b.finished) ? (a.finishT + a.pen) - (b.finishT + b.pen) : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));

const mm = $('minimap'), mg = mm.getContext('2d');
let mmPath = null, mmS = 1, mmOx = 0, mmOz = 0;
function drawMinimap() {
  if (!mmPath) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
    mmS = Math.min((mm.width - 28) / (x1 - x0), (mm.height - 28) / (z1 - z0));
    mmOx = (mm.width - (x1 - x0) * mmS) / 2 - x0 * mmS; mmOz = (mm.height - (z1 - z0) * mmS) / 2 - z0 * mmS;
    mmPath = new Path2D();
    for (let i = 0; i < N; i += 2) mmPath[i ? 'lineTo' : 'moveTo'](PX[i] * mmS + mmOx, PZ[i] * mmS + mmOz);
    mmPath.closePath();
  }
  mg.clearRect(0, 0, mm.width, mm.height);
  mg.lineJoin = 'round'; mg.strokeStyle = 'rgba(255,255,255,.9)'; mg.lineWidth = 4; mg.stroke(mmPath);
  mg.fillStyle = '#fff'; mg.fillRect(PX[0] * mmS + mmOx - 1, PZ[0] * mmS + mmOz - 6, 2, 12);
  for (const c of cars) {
    if (c.gone) continue;
    mg.beginPath(); mg.arc(c.x * mmS + mmOx, c.z * mmS + mmOz, c.isPlayer ? 5 : 3.5, 0, 7);
    mg.fillStyle = c.css; mg.fill();
    if (c.isPlayer) { mg.lineWidth = 2; mg.strokeStyle = '#fff'; mg.stroke(); } else { mg.lineWidth = 1; mg.strokeStyle = '#000'; mg.stroke(); }
  }
  if (sc) { mg.beginPath(); mg.arc(sc.car.x * mmS + mmOx, sc.car.z * mmS + mmOz, 4.5, 0, 7); mg.fillStyle = '#ffb300'; mg.fill(); mg.lineWidth = 1.5; mg.strokeStyle = '#000'; mg.stroke(); }
}
let hudT = 0;
const leds = $('leds'); leds.innerHTML = '<i></i>'.repeat(15);
const ledEls = [...leds.children];
const tyreEls = [...$('tyreCar').querySelectorAll('i')];
const wearCol = w => w > 0.8 ? '#e10600' : w > 0.55 ? '#ffd23c' : '#2bd66b';
const gapTxt = g => g >= 60 ? '1 LAP' : g.toFixed(1) + 's';   // the caller adds the + or −
const prevGap = { a: 0, b: 0 };
function tyreRadio(p, dt) {
  if (state !== 'race' || p.pit || p.finished || p.dnf) return;
  const w = TWIN[p.tyre.comp], a = avgTemp(p);
  p.hotT = a > w.hi + 10 ? (p.hotT || 0) + dt : 0;
  if (p.hotT > 5) { p.hotT = -20; say('hot', [['ENG', pick(['Tyres are overheating. Manage them, smooth on the throttle.', 'The tyres are too hot, back off a little in the corners.'])], ['DRV', 'Copy.']], { prio: 1, cool: 45 }); }
  const cold = a < w.lo - 15 && p.v > 15 && (!sc || sc.ending);
  p.coldT = cold ? (p.coldT || 0) + dt : 0;
  if (p.coldT > 4) { p.coldT = -25; say('cold', [['ENG', sc ? 'Tyres are cold for the restart. Weave, get heat in them.' : 'Tyres are still cold, careful, there is not much grip yet.']], { prio: 1, cool: 40 }); }
}
function updateHUD(dt) {
  if (player) { sectorHUD(player); tyreRadio(player, dt); }
  const p = player, kmh = Math.abs(p.v) * 3.6, mph = opts.units === 1;
  const gf = clamp(Math.abs(p.v) / (VMAX + 8), 0, 0.999) * 8, gear = Math.floor(gf) + 1, rpm = 0.3 + 0.7 * (gf - Math.floor(gf));
  $('speed').textContent = Math.round(mph ? kmh * 0.6214 : kmh);
  $('gear').textContent = p.v < -0.5 ? 'R' : kmh < 1 ? 'N' : gear;
  // rev lights: 5 green, 5 red, 5 blue; all flash blue at the limiter
  const lit = Math.round(clamp((rpm - 0.35) / 0.6, 0, 1) * 15);
  leds.classList.toggle('flash', rpm > 0.96 && gear < 8 && Math.floor(performance.now() / 70) % 2 === 0);
  ledEls.forEach((el, i) => { el.className = i < lit ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''; });
  if (touchOn()) { $('wGear').textContent = $('gear').textContent; wLeds.forEach((el, i) => el.classList.toggle('on', i < Math.round(lit / 2.5))); }
  $('ers').firstElementChild.style.width = (p.ers * 100).toFixed(0) + '%';
  $('ers').className = p.boost ? 'on' : '';
  $('drsBadge').className = p.drsOpen ? 'open' : p.drsArm ? 'arm' : '';
  $('otmBadge').className = p.otm ? 'on' : '';
  const aid = $('aidTag'); aid.className = p.otm ? 'otm' : p.drsOpen ? 'drs' : p.drsArm ? 'arm' : ''; aid.textContent = p.otm ? 'OVERTAKE MODE' : p.drsOpen ? 'STRAIGHT MODE' : p.drsArm ? 'OVERTAKE READY' : '';
  const thrHeld = keys.KeyW || keys.ArrowUp;
  updateAudio(state === 'countdown' ? 0.25 + (thrHeld ? 0.5 : 0) : rpm, thrHeld ? 1 : 0);
  const T = timed();
  if (state === 'race') $('tNow').textContent = T && p.lapCount < 0 ? 'OUT LAP' : fmt(raceT - p.lapT);
  // live delta to your best lap: green when you are up on it, red when down
  const bt = p.bestTrace?.[p.ti], dEl = $('delta');
  if (state === 'race' && bt > 0 && p.lapCount >= 0 && raceT - p.lapT > 2 && !p.pit) { const dl = raceT - p.lapT - bt; dEl.textContent = (dl < 0 ? '−' : '+') + Math.abs(dl).toFixed(2); dEl.className = dl < 0 ? 'up' : 'down'; }
  else dEl.className = 'off';
  // a car alongside or right behind: an arrow on that side of the screen (no mirrors in the chase view)
  let nl = 0, nr = 0;
  if (state === 'race' && !p.pit) for (const c of cars) {
    if (c === p || c.dnf || c.gone || c.pit || c.isSC) continue;
    const dx = c.x - p.x, dz = c.z - p.z; if (dx * dx + dz * dz > 400) continue;
    const fw = dx * Math.sin(p.th) + dz * Math.cos(p.th), rt = dx * Math.cos(p.th) - dz * Math.sin(p.th);
    if (fw < -16 || fw > 3) continue;
    const k = clamp(1 - Math.max(0, -fw - 3) / 13, 0, 1) * (Math.abs(rt) < 6 ? 1 : 0);
    if (rt > 0.6) nl = Math.max(nl, k); else if (rt < -0.6) nr = Math.max(nr, k); else { nl = Math.max(nl, k * 0.6); nr = Math.max(nr, k * 0.6); }
  }
  $('nearL').style.opacity = nl.toFixed(2); $('nearR').style.opacity = nr.toFixed(2);
  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
  if (camStripT > 0 && (camStripT -= dt) <= 0) $('camStrip').classList.add('hidden');
  if ((hudT -= dt) > 0) return;
  hudT = 0.15;
  $('unit').textContent = mph ? 'MPH' : 'KM/H';
  const ord = order(), pi = ord.indexOf(p), pos = pi + 1;
  $('pos').textContent = pos; $('posOf').textContent = '/' + (duel ? 2 : cars.length);
  $('lapLabel').textContent = T ? 'TIME LEFT' : 'LAP';
  if (sess === 'trial') { $('lapLabel').textContent = 'LAP'; $('lap').textContent = p.lapCount < 0 ? 'OUT' : String(p.lapCount + 1); }
  else if (T) { const left = Math.max(0, sessDur - raceT); $('lap').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; }
  else $('lap').textContent = `${clamp(p.lapCount + 1, 1, sessLaps)}/${sessLaps}`;
  $('tLast').textContent = p.last ? fmt(p.last) : '–';
  $('tBest').textContent = p.best ? fmt(p.best) : '–';
  // gaps to the cars either side (races) or to the session best (timed)
  const gA = $('gapA'), gB = $('gapB');
  if (T) {
    const best = ord[0].best, rec = ghost.record(TRACK.name);
    gA.innerHTML = best && ord[0] !== p ? `<small>P1</small>${fmt(best)}` : ''; gB.innerHTML = p.best && best && ord[0] !== p ? `<small>DELTA</small>+${(p.best - best).toFixed(3)}` : '';
    if (sess === 'trial' && rec) gA.innerHTML = `<small>RECORD</small>${fmt(rec.t)}`;
    gA.className = gB.className = '';
  } else if (state === 'race' && raceT > 2 && !p.finished && !p.dnf) {
    const v = Math.max(Math.abs(p.v), 30), ahead = ord[pi - 1], behind = ord[pi + 1] && !ord[pi + 1].dnf ? ord[pi + 1] : null;
    const a = ahead && !ahead.finished ? (ahead.prog - p.prog) * DS / v : 0, b = behind ? (p.prog - behind.prog) * DS / v : 0;
    gA.innerHTML = ahead && !ahead.finished ? `<small>AHEAD</small>${ahead.name.toUpperCase()} −${gapTxt(a)}` : '';
    gB.innerHTML = behind ? `<small>BEHIND</small>${behind.name.toUpperCase()} +${gapTxt(b)}` : '';
    gA.className = a < prevGap.a - 0.01 ? 'closing' : ''; gB.className = b < prevGap.b - 0.01 ? 'closing' : '';
    prevGap.a = a; prevGap.b = b;
  } else gA.innerHTML = gB.innerHTML = '';
  // standings: the leaders and the cars around you
  const tyreTag = c => `<em style="color:${COMPS[c.tyre.comp].col}">${COMPS[c.tyre.comp].l}</em>`;
  const rows = new Set([0, 1, 2, pi - 2, pi - 1, pi, pi + 1, pi + 2].filter(i => i >= 0 && i < ord.length));
  let html = '', prev = -1;
  for (const i of [...rows].sort((x, y) => x - y)) {
    const c = ord[i];
    if (prev >= 0 && i > prev + 1) html += '<div class="gap">···</div>';
    html += `<div class="${c.isPlayer ? 'me' : ''}"><b>${i + 1}</b><i style="background:${c.css}"></i>${c.driver.last}`
      + (T ? (c.qOut ? `<span class="out">Q${c.qOut}</span>` : `<span>${c.best ? fmt(c.best) : '–'}</span>`) : (c.dnf ? '<span class="out">OUT</span>' : `<span>${c.pit ? 'PIT' : c.pen ? `+${c.pen}s` : ''}${tyreTag(c)}</span>`)) + '</div>';
    prev = i;
  }
  $('tower').innerHTML = html;
  // tyres: compound in the middle, wear on the four corners (fronts wear a little faster)
  const k = COMPS[p.tyre.comp], wear = p.tyre.wear;
  $('tyreC').textContent = k.l; $('tyreC').style.color = k.col; $('tyreC').style.borderColor = k.col;
  tyreEls.forEach((el, i) => { el.style.background = wearCol(Math.min(1, wear * (i < 2 ? 1.06 : 0.96))); });
  $('tyreP').textContent = Math.round((1 - wear) * 100) + '%';
  const dc = x => x > 0.45 ? '#e10600' : x > 0.15 ? '#ffd23c' : '';
  $('dmgFW').style.background = dc(p.dmg.fw); $('dmgRW').style.background = dc(p.dmg.rw);
  $('tyreCar').classList.toggle('floorDmg', p.dmg.floor > 0.15);
  const info = [];
  if (p.pit) info.push(p.pit.ph === 'box' ? 'PIT STOP' : `PIT LANE · ${mph ? '50 MPH' : '80 KM/H'}`);
  else if (p.wantPit) info.push(`BOX THIS LAP · ${COMPS[p.pitReq].n.toUpperCase()}`);
  if (!T && p.tl) info.push(`TRACK LIMITS ${Math.min(p.tl, 5)}/5`);
  if (p.pen) info.push(`+${p.pen}s PENALTY`);
  const worst = Object.entries(p.dmg).sort((a, b) => b[1] - a[1])[0];
  if (worst[1] > 0.15 && !p.pit) info.push(worst[0] !== 'floor' && worst[1] >= 0.45 ? `${PART[worst[0]].toUpperCase()} ${worst[1] >= 0.8 ? 'GONE' : 'BROKEN'} · BOX` : `${PART[worst[0]].toUpperCase()} DAMAGE ${Math.round(worst[1] * 100)}%`);
  $('info').textContent = info.join(' · ');
  const vscTxt = vsc ? (vsc.ending ? 'VSC ENDING' : `VIRTUAL SAFETY CAR · MAX ${Math.round(VSC_V * (opts.units === 1 ? 2.237 : 3.6))} ${opts.units === 1 ? 'MPH' : 'KM/H'}`) : '';
  $('flagBar').textContent = sc ? (sc.ending ? 'SAFETY CAR IN THIS LAP' : sc.unlap ? 'LAPPED CARS MAY OVERTAKE' : 'SAFETY CAR · NO OVERTAKING') : vscTxt || marshalFlag;
  $('flagBar').className = !sc && !vsc && marshalFlag.startsWith('BLUE') ? 'blue' : !sc && !vsc && !marshalFlag ? 'hidden' : '';
  $('wxIcon').textContent = wx.rain > 0.5 ? 'RAIN' : wx.rain > 0.05 ? 'DRIZZLE' : wx.wet > 0.3 ? 'DAMP' : 'DRY';
  $('wxIcon').className = wx.rain > 0.05 || wx.wet > 0.3 ? 'wet' : '';
  updatePitPanel(); updatePitHint();
  drawMinimap();
}

// ───────────────────────── pit panel ─────────────────────────
function pitPanel(on) { $('pitPanel').classList.toggle('hidden', !on); if (on) renderPitPanel(); }
function renderPitPanel() {
  const P = player.pit; if (!P) return;
  const rec = recTyre(player), cur = player.tyre;
  $('ppTyres').innerHTML = COMPS.map((k, i) => `<button data-k="${i}" class="${P.comp === i ? 'on' : ''}${P.comp === null && i === rec ? ' rec' : ''}" ${P.comp !== null ? 'disabled' : ''}>
    <i style="border-color:${k.col}">${k.l}</i><b>${k.n}</b><small>${i === rec ? 'SUGGESTED' : i === cur.comp ? 'CURRENT' : '&nbsp;'}</small><kbd>${i + 1}</kbd></button>`).join('');
  $('ppTyres').querySelectorAll('button').forEach(b => { b.onpointerdown = e => { e.preventDefault(); choosePitTyre(+b.dataset.k); }; });
}
function updatePitPanel() {
  const P = player.pit;
  if (!P) return;
  const st = P.ph === 'in' ? (P.comp === null ? 'CHOOSE TYRES · HEADING TO BOX' : `${COMPS[P.comp].n.toUpperCase()} READY · HEADING TO BOX`)
    : P.ph === 'box' ? (P.comp === null ? `CHOOSE TYRES · ${Math.max(0, Math.ceil(6 - P.wait))}` : P.repair ? 'TYRES + NEW WING' : 'CHANGING TYRES') : 'RELEASED';
  $('ppStatus').textContent = st;
  $('ppBar').firstElementChild.style.width = (P.ph === 'box' && P.comp !== null ? (1 - P.t / P.total) * 100 : P.ph === 'out' ? 100 : 0) + '%';
  $('ppFoot').textContent = !P.lim && P.ph !== 'box' ? 'PIT LIMITER OFF · PRESS L OR THE LIMITER BUTTON' : P.ph === 'out' ? `STOP TIME ${P.total.toFixed(1)}s · LIMITER ON UNTIL THE EXIT LINE` : P.comp === null ? '1–5 or click · Q takes the suggested tyre' : 'PIT LIMITER ON';
}
// Approaching the pit entry with a reason to stop (or a stop requested): show which side and how far.
function updatePitHint() {
  const p = player, s = relS(p.prog), dist = (PIT.auto - s) * DS;
  const want = p.wantPit || p.boxWarned || p.tyre.wear > 0.55 || mustStop(p);
  const show = state === 'race' && !p.pit && !p.finished && want && dist < 450 && s < PIT.in - 12 && dist > -100;
  $('pitHint').classList.toggle('hidden', !show);
  if (!show) return;
  const left = PIT.side > 0;
  $('pitHintArrow').textContent = left ? '◀' : '▶';
  $('pitHintTxt').textContent = p.wantPit ? `BOX REQUESTED · ${COMPS[p.pitReq].n.toUpperCase()}` : `KEEP ${left ? 'LEFT' : 'RIGHT'} TO PIT`;
  $('pitHintDist').textContent = dist > 36 ? `${Math.round((dist - 36) / 10) * 10} m` : 'NOW';
  $('pitHint').classList.toggle('now', dist <= 100);
}
addEventListener('keydown', e => {
  if (!player?.pit || player.pit.comp !== null) return;
  const k = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
  if (k >= 0) choosePitTyre(k);
});

// ───────────────────────── touch controls ─────────────────────────
const touchOn = () => opts.touch === 1 || (opts.touch === 0 && matchMedia('(pointer: coarse)').matches);
function applyTouch() { $('touch').classList.toggle('hidden', !touchOn() || watch); $('touch').dataset.steer = ['wheel', 'buttons', 'tilt'][opts.steerBy] || 'wheel'; $('hud').classList.toggle('touch', touchOn()); }
// On-screen steering wheel. The whole lower left of the screen is the wheel: put a thumb down anywhere there. Slide it
// sideways, or hold a grip and turn it like a real wheel (pull the right side down to go right): both steer. Past full
// lock the starting point follows the thumb, so turning back answers at once. Let go and it springs back to straight.
// Options → Wheel sets how far the thumb travels to full lock.
let wheelIn = 0;
const wLeds = [...document.querySelectorAll('#wheel .wLeds circle')];
{
  const Z = $('wheelZone'), W = $('wheel'), svg = W.querySelector('svg'), LOCK = 110, TRAVEL = [0.32, 0.22, 0.16];
  let id = null, x0 = 0, y0 = 0, grip = 0, range = 50;
  const set = k => { svg.style.transform = `rotate(${k * LOCK}deg)`; wheelIn = -Math.sign(k) * Math.abs(k); };
  const down = (n, x, y) => {
    const b = W.getBoundingClientRect(), off = (x - b.left - b.width / 2) / (b.width / 2);
    id = n; x0 = x; y0 = y; range = Math.max(30, b.width * (TRAVEL[opts.wheel] ?? TRAVEL[1])); W.classList.add('held');
    grip = Math.abs(off) < 1.25 ? clamp(off * 1.8, -1, 1) : 0;                        // which side of the wheel is held
  };
  const move = (x, y) => {
    const dx = x - x0, dy = y - y0, up = clamp((Math.abs(dy) / (Math.abs(dx) + 1) - 1) / 0.8, 0, 1);   // mostly up or down: turning, not sliding
    let t = dx + Math.sign(dy) * Math.max(0, Math.abs(dy) - 8) * grip * up;
    if (Math.abs(t) > range) { x0 += t - Math.sign(t) * range; t = Math.sign(t) * range; }
    set(t / range);
  };
  const end = () => { id = null; W.classList.remove('held'); set(0); };
  // fingers: touch events, which stay with the wheel until that finger lifts, whatever the other thumb does
  const mine = e => [...e.changedTouches].find(t => t.identifier === id);
  Z.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); const t = e.changedTouches[0]; if (id === null || ![...e.touches].some(q => q.identifier === id)) down(t.identifier, t.clientX, t.clientY); }, { passive: false });
  Z.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); const t = mine(e); if (t) move(t.clientX, t.clientY); }, { passive: false });
  for (const n of ['touchend', 'touchcancel']) Z.addEventListener(n, e => { if (mine(e)) end(); });
  // mouse or pen (touch controls switched on on a computer)
  // (some browsers hold back the first few pixels of a touchmove but not of the pointer, so fingers are read from both)
  let pid = null;
  Z.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { if (id === null) pid = e.pointerId; return; } if (id !== null) return; try { Z.setPointerCapture(e.pointerId); } catch (_) { /* not a real pointer */ } down('m', e.clientX, e.clientY); });
  Z.addEventListener('pointermove', e => { if (id !== null && (e.pointerType === 'touch' ? e.pointerId === pid : id === 'm')) move(e.clientX, e.clientY); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) Z.addEventListener(n, e => { if (e.pointerType !== 'touch' && id === 'm') end(); });
}
// Tilt: turn the phone itself like a steering wheel. The angle comes from where gravity points across the screen, so it
// works either way up in landscape; 24° is full lock. iPhones ask permission, and only from a tap.
let tilt = null;
{
  let up = 1, sm = 0, heard = 0;
  const onMotion = e => {
    const g = e.accelerationIncludingGravity; if (!g || g.x == null) return; heard = performance.now();
    if (opts.steerBy !== 2 || !touchOn()) return;
    const a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180, sx = g.x * Math.cos(a) - g.y * Math.sin(a), sy = g.x * Math.sin(a) + g.y * Math.cos(a);
    if (Math.abs(sy) > 1) up = Math.sign(sy);                  // (Android and iOS give opposite signs)
    const roll = Math.atan2(sx * up, Math.max(2.5, Math.hypot(sy, (g.z || 0) * 0.7))), k = clamp(roll / 0.42, -1, 1), z = Math.abs(k) < 0.05 ? 0 : k - Math.sign(k) * 0.05;
    sm += (z / 0.95 - sm) * 0.45; wheelIn = Math.abs(sm) < 0.01 ? 0 : sm;
  };
  tilt = { on: false, async start() {
    if (this.on) return true;
    try { if (typeof DeviceMotionEvent === 'undefined') return false; if (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') return false; } catch (e) { return false; }
    addEventListener('devicemotion', onMotion); this.on = true;
    setTimeout(() => { if (!heard && opts.steerBy === 2) { opts.steerBy = 0; saveOpts(); applyTouch(); } }, 2500);   // no sensor: back to the wheel
    return true;
  } };
}
// asked again on the tap that starts a race (a page keeps the permission only while it is open)
addEventListener('click', () => { if (opts.steerBy === 2 && touchOn() && !tilt.on) tilt.start().then(ok => { if (!ok) { opts.steerBy = 0; saveOpts(); applyTouch(); } }); }, true);
// Controller: left stick or d-pad steers, right trigger gas, left trigger brake, A boost, X pit, Y camera, B look back, Start pause.
let padSteer = 0; const padWas = {};
function readPad() {
  const g = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected); if (!g) { padSteer = 0; return; }
  const b = i => (g.buttons[i]?.value || 0), x = g.axes[0] || 0;
  padSteer = b(14) > 0.5 ? 1 : b(15) > 0.5 ? -1 : Math.abs(x) > 0.08 ? -Math.sign(x) * ((Math.abs(x) - 0.08) / 0.92) ** 1.3 : 0;
  const hold = (n, on, key) => { if (on !== !!padWas[n]) { padWas[n] = on; keys[key] = on; } };
  hold('gas', b(7) > 0.15, 'ArrowUp'); hold('brk', b(6) > 0.15, 'ArrowDown'); hold('boost', b(0) > 0.5, 'ShiftLeft'); hold('back', b(1) > 0.5, 'KeyB');
  const tap = (n, on, f) => { if (on && !padWas[n]) f(); padWas[n] = on; };
  tap('pit', b(2) > 0.5, cyclePit); tap('cam', b(3) > 0.5, () => nextCam()); tap('lim', b(5) > 0.5, () => { if (state === 'race' && !watch) toggleLimiter(); });
  tap('start', b(9) > 0.5, () => { if (state === 'race' || state === 'countdown' || state === 'formation') setPaused(!paused); });
}
for (const b of $('touch').querySelectorAll('button')) {
  const k = b.dataset.key, act = b.dataset.act;
  const up = e => { e.preventDefault(); b.classList.remove('down'); if (k) keys[k] = false; };
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add('down');
    if (k) keys[k] = true;
    else if (act === 'cam') nextCam(); else if (act === 'pit') cyclePit();
    else if (act === 'pause' && (state === 'race' || state === 'countdown' || state === 'formation')) setPaused(!paused);
  });
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
}
addEventListener('contextmenu', e => { if (state !== 'menu') e.preventDefault(); });

// ───────────────────────── flow ─────────────────────────
function show(id, on) { $(id).classList.toggle('hidden', !on); }
function toMenu() {
  if (duel) leaveDuel();
  watch = false; show('watchBar', false);
  if (state === 'podium') { podium.hide(); crowd(false); }
  state = 'menu'; paused = false; garageView = false; wk = null; season = null; sess = 'race'; setWeather(); buildGrid();
  show('podiumUI', false); radio.clear(); fireworksT = 0;
  show('menu', true); show('hud', false); show('results', false); show('pause', false); menu.open(); showContinue();
  setLights(0); if (ONE_MODEL && TEAMS[opts.team].glb) lowMemNote();
}
function beginPlay() { boot('race weekend starting'); if (ONE_MODEL) show('modelsNote', false); if (ONE_MODEL) loadTeamModels(onModel, TEAMS[opts.team], [], true, true, CAR_TEX); initAudio(); saveOpts(); }
const fullWeekend = () => opts.mode === 0 || opts.mode === 2 || opts.mode === 3;
function startWeekend() { beginPlay(); newWeekend(fullWeekend()); startSession(); }

// ───────────────────────── saved progress ─────────────────────────
// A Grand Prix weekend or a championship is saved when each session starts and when it ends, so going back to the
// menu or closing the page never loses it. CONTINUE in the main menu carries on from the next session (or replays
// one that was left unfinished). Quick races are not saved.
const SAVE = 'gp-progress', SAVE_MAX = 5;       // up to five saved weekends / championships, newest first
const loadSaves = () => {
  try { const v = JSON.parse(ls(SAVE) || '[]'); return Array.isArray(v) ? v : v ? [{ ...v, sid: 'old', at: 0 }] : []; } catch (e) { return []; }
};
const sidNow = () => (season ? season : wk).sid;
function saveProgress(i) {                         // i: the session to carry on from
  if (!wk || !wk.full) return;
  const sid = sidNow(), saves = loadSaves().filter(v => v.sid !== sid);
  let sv = null;
  if (i < wk.list.length) sv = { wk: { ...wk, i, grid: wk.grid.map(e => e.id) }, season, track: opts.track };
  else if (season && season.round < rounds() - 1) sv = { wk: null, season: { ...season, round: season.round + 1 }, track: roundTrack(season, season.round + 1) };
  if (sv) {                                        // (null: the weekend, or the whole championship, is over)
    sv.sid = sid; sv.at = Date.now();
    sv.opts = { mode: opts.mode, team: opts.team, driver: opts.driver, laps: opts.laps, diff: opts.diff, weather: opts.weather, ver: 2 };
    saves.unshift(sv);
  }
  ls(SAVE, JSON.stringify(saves.slice(0, SAVE_MAX)));
}
function resumeProgress(sid) {
  const sv = loadSaves().find(v => v.sid === sid); if (!sv) return;
  Object.assign(opts, upgrade({ ...sv.opts }), { track: clamp(sv.track | 0, 0, TRACKS.length - 1) });
  setTrack(opts.track); season = sv.season;
  if (sv.wk) wk = { ...sv.wk, grid: sv.wk.grid.map(id => ENTRIES.find(e => e.id === id)).filter(Boolean) };
  if (!sv.wk || wk.grid.length !== NCARS) newWeekend(true);
  wk.sid = sv.sid; if (season) season.sid = sv.sid;
  beginPlay(); show('menu', false); showBrief();
}
function progressLabel(sv) {
  const t = TRACKS[sv.track]?.name || '', team = TEAMS[sv.opts?.team]?.name || '';
  const drv = DRIVERS[TEAMS[sv.opts?.team]?.id]?.[sv.opts?.driver | 0];
  const where = sv.wk ? SESS[sv.wk.list[sv.wk.i]]?.name : 'PRACTICE 1';
  return (sv.season ? `${sv.season.career ? `Career · Season ${sv.season.career.year}` : 'Championship'} · Round ${sv.season.round + 1}/${rounds(sv.season)}` : 'Grand Prix weekend') + ` · ${where} · ${t} · ${drv ? drv.last + ', ' : ''}${team}`;
}
function showContinue() {
  const box = $('contList'), saves = loadSaves().slice(0, 3);
  box.innerHTML = '';
  for (const sv of saves) {
    const b = document.createElement('button'); b.className = 'tile cont';
    b.innerHTML = '<b>CONTINUE ›</b><small></small>'; b.querySelector('small').textContent = progressLabel(sv);
    b.onclick = () => resumeProgress(sv.sid); box.appendChild(b);
  }
}
// Championship: a full weekend at every circuit in turn, points carried between rounds.
function startSeason() {
  season = opts.mode === 2 || opts.mode === 3 ? newSeason() : null;
  if (season && opts.mode === 3) season.career = { year: 1, h2h: { q: [0, 0], r: [0, 0] }, history: [] };
  startWeekend();
}
// ───────────────────────── online duel ─────────────────────────
// Two players, one race. Each phone drives its own car and tells the other where it is 15 times a second; the other car is
// drawn where it should be by now. Each phone decides about damage, retirement and finish time for its own car only.
// Room: the host picks circuit, laps and weather. START → both build the track → both report ready → the lights, on one clock.
const DUEL_V = 2, word = (s, d) => String(s ?? '').replace(/[^\p{L} '\-]/gu, '').trim().slice(0, 12) || d, int = (v, a, b, d) => Number.isFinite(+v) ? clamp(Math.round(+v), a, b) : d;
const colour = (s, d) => /^#[0-9a-f]{6}$/i.test(s) ? s : d;
const duelSetup = () => ({ track: opts.track, laps: [3, 5, 10].includes(opts.laps) ? opts.laps : 3, wx: opts.weather === 2 ? 2 : 0 });
const duelUI = () => { if (state === 'menu') menu.duel(); };
function openDuel(code) {
  initAudio();
  const d = duel = { phase: 'lobby', note: '', mate: null, mateLobby: false, setup: duelSetup(), opp: null, startAt: 0, ready: false, mateReady: false, n: 0, sentAt: 0 };
  d.net = connect(code, { state: (s, why) => { if (duel === d) duelState(s, why); }, msg: m => { if (duel === d) duelMsg(m); } });
  duelUI();
}
function leaveDuel() { duel?.net?.close(); duel = null; }
function toLobby() {                                 // after a race: back to the room, still connected
  const d = duel; duel = null; toMenu(); duel = d;
  if (!d.net) duel = null; else { Object.assign(d, { phase: 'lobby', opp: null, startAt: 0, ready: false, mateReady: false }); d.net.freeze(false); sayHi(); }
  menu.duel(true);
}
function sayHi() {
  const t = TEAMS[opts.team], my = opts.my; if (!duel?.net) return;
  duel.net.send({ t: 'hi', v: DUEL_V, lobby: duel.phase === 'lobby', team: t.id, k: opts.driver | 0, my: my.on ? { c1: my.c1, c2: my.c2, c3: my.c3, pat: my.pat, num: my.num, first: my.first, last: my.last } : null });
  if (duel.net.host) duel.net.send({ t: 'setup', ...duel.setup });
}
function duelState(s, why) {
  const d = duel, racing = d.phase === 'race', say1 = t => { if (racing && state === 'race') say('net', [['ENG', t]], { prio: 2, cool: 0 }); };
  if (s === 'ready') { d.note = ''; sayHi(); }
  else if (s === 'lost') { d.note = 'Connection lost, trying again…'; say1('We have lost the connection to the other car. Keep going, we are trying to get it back.'); }
  else if (s === 'back') { d.note = ''; say1('Connection is back.'); }
  else if (s === 'gone' || s === 'failed') {
    d.mate = null; d.mateLobby = false; const guest = !d.net?.host;
    if (s === 'failed' || guest) { d.net?.close(); d.net = null; }
    d.note = s === 'failed' ? why : guest ? 'The host closed the race.' : 'The other driver left.';
    if (racing) {
      if (state === 'race' && d.opp && !d.opp.finished) retire(d.opp, s === 'failed' ? 'CONNECTION LOST' : 'LEFT THE RACE');
      else if (state === 'countdown') { const note = d.note; toLobby(); if (duel) duel.note = note; else menu.duel(true, note); }
    }
  }
  duelUI();
}
function duelMsg(m) {
  const d = duel;
  if (m.t === 'hi') {
    if (m.v !== DUEL_V) { d.note = 'One of you has an older version of the game. Reload the page on both phones.'; duelUI(); return; }
    const t = TEAMS.find(q => q.id === m.team) || TEAMS[0]; let k = int(m.k, 0, 1, 0);
    const own = m.my && typeof m.my === 'object' ? { c1: colour(m.my.c1, '#e10600'), c2: colour(m.my.c2, '#ffffff'), c3: colour(m.my.c3, '#111318'), pat: int(m.my.pat, 0, PATTERNS.length - 1, 0), num: int(m.my.num, 1, 99, 7), first: word(m.my.first, 'Other'), last: word(m.my.last, 'Driver') } : null;
    if (!own && !opts.my.on && t === TEAMS[opts.team] && k === (opts.driver | 0)) k = 1 - k;              // both picked the same driver: the other one is shown as the teammate
    const drv = own ? { ...DRIVERS[t.id][k], first: own.first, last: own.last, num: own.num, code: own.last.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'OPP', nat: '' } : DRIVERS[t.id][k];
    d.mate = { net: true, id: 'net', team: t, k, driver: drv, own }; d.mateLobby = !!m.lobby;
  } else if (m.t === 'setup' && !d.net.host) d.setup = { track: int(m.track, 0, TRACKS.length - 1, 0), laps: int(m.laps, 1, 20, 3), wx: m.wx === 2 ? 2 : 0 };
  else if (m.t === 'start' && !d.net.host && d.mate && d.phase === 'lobby' || m.t === 'start' && !d.net.host && d.mate && state === 'finished') { d.setup = { track: int(m.track, 0, TRACKS.length - 1, 0), laps: int(m.laps, 1, 20, 3), wx: m.wx === 2 ? 2 : 0 }; d.n = int(m.n, 0, 1e6, 0); runDuel(); return; }
  else if (m.t === 'ready' && m.n === d.n) { d.mateReady = true; duelGo(); return; }
  else if (m.t === 'go' && !d.net.host && m.n === d.n && Number.isFinite(m.at) && d.phase === 'race') { d.startAt = m.at; goAt = clamp(+m.goAt || 6, 5, 9); d.net.freeze(true); $('lights').classList.add('show'); return; }
  else if (m.t === 's' && m.n === d.n && d.opp) { oppState(m); return; }
  duelUI();
}
function startDuel() {                               // host only
  const d = duel; if (!d?.net?.host || !d.mate || !d.mateLobby || d.phase !== 'lobby') return;
  d.n++; d.net.send({ t: 'start', n: d.n, ...d.setup }); runDuel();
}
function runDuel() {
  const d = duel; Object.assign(d, { phase: 'race', mateReady: false, ready: false, startAt: 0, over: 0, opp: null, mateLobby: false, note: '' });
  opts.mode = 1; opts.laps = d.setup.laps; opts.weather = d.setup.wx; opts.tyre = d.setup.wx === 2 ? WET : rainTyre(opts.tyre) ? 1 : opts.tyre; season = null;
  if (replay) endReplay();
  if (TRACK !== TRACKS[d.setup.track]) setTrack(d.setup.track); opts.track = d.setup.track;
  beginPlay(); newWeekend(false); wk.grid = d.net.host ? [myEntry(), d.mate] : [d.mate, myEntry()];
  startSession();
  setTimeout(() => { if (duel === d && d.net) { d.ready = true; d.net.send({ t: 'ready', n: d.n }); duelGo(); } }, 400);     // (after the first frames of the new track)
}
function duelGo() {
  const d = duel; if (!d.net?.host || !d.ready || !d.mateReady || d.startAt) return;
  d.startAt = d.net.now() + 2500; goAt = 5.2 + Math.random() * 2.8; d.net.freeze(true); $('lights').classList.add('show');
  d.net.send({ t: 'go', n: d.n, at: d.startAt, goAt });
}
const r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 1e4) / 1e4;
function sendCar(now) {
  const d = duel, p = player; if (now - d.sentAt < 66 || !d.startAt || !p || p.net) return; d.sentAt = now;
  const k = p.crash && !p.crash.done ? p.crash : null, pit = p.pit ? 1 : 0, s = Math.sin(p.th) * p.v, c = Math.cos(p.th) * p.v;
  d.net.send({ t: 's', n: d.n, T: d.net.now(), a: [p.x, p.z, p.th, pit ? s : p.vx, pit ? c : p.vz, p.prog].map(r4), v: r2(p.v), st: r4(p.steerVis), y: r2(p.crash?.y || 0), f: r2(p.crash?.flip || 0), w: k ? r2(k.w) : 0,
    g: [p.dmg.fw, p.dmg.rw].map(r2), sd: p.fwSide || 0, l: p.lost || 0, b: p.bent || 0, c: p.tyre.comp, pit, pen: p.pen, best: r4(p.best || 0), fin: p.finished ? r4(p.finishT) : 0, out: p.dnf ? p.why : '' });
}
function oppState(m) {
  const c = duel.opp, q = c.net, a = m.a;
  if (!Array.isArray(a) || a.length !== 6 || ![...a, m.T, m.v].every(Number.isFinite) || a.some(q => Math.abs(q) > 1e5) || q.m && m.T <= q.m.T) return;
  const dT = q.m ? (m.T - q.m.T) / 1000 : 0;
  q.w = m.w ? clamp(+m.w || 0, -9, 9) : dT > 0.01 && dT < 0.5 ? clamp(wrapPi(a[2] - q.m.a[2]) / dT, -2, 2) : 0;
  q.m = m;
  if (m.out && !c.dnf && state === 'race') retire(c, word(m.out, 'OUT').toUpperCase());
  if (m.fin > 0 && !c.finished && !c.dnf) { c.finished = true; c.finishT = +m.fin; if (state === 'race' && !player.finished) say('oppFin', [['ENG', `${c.name} has crossed the line. Bring it home.`]], { prio: 2, cool: 0 }); }
}
function updateNet(c, dt) {
  const q = c.net, m = q.m; if (!m) return;
  const num = (v, a, b) => clamp(+v || 0, a, b), age = duel?.net ? clamp((duel.net.now() - m.T) / 1000, 0, 0.6) : 0.6, stale = age >= 0.6;
  const h = m.w ? 0 : q.w * age / 2, vx = m.a[3] * Math.cos(h) + m.a[4] * Math.sin(h), vz = m.a[4] * Math.cos(h) - m.a[3] * Math.sin(h);    // along the arc it was turning on
  const tx = m.a[0] + vx * age, tz = m.a[1] + vz * age, tth = m.a[2] + q.w * age, far = Math.hypot(tx - c.x, tz - c.z) > 20, e = far ? 1 : Math.min(1, 11 * dt);
  if (!stale) { c.x += vx * dt; c.z += vz * dt; c.th += q.w * dt; }
  c.x += (tx - c.x) * e; c.z += (tz - c.z) * e; c.th += wrapPi(tth - c.th) * e;
  c.v = stale ? 0 : num(m.v, -20, 130); c.steerVis = num(m.st, -0.6, 0.6); c.kd = 0;
  const i = idx(m.a[5]); c.prog = m.a[5] + (vx * TX[i] + vz * TZ[i]) * age / DS; c.ti = idx(c.prog); locate(c);
  c.crash = m.y || m.f ? { y: num(m.y, 0, 30), flip: num(m.f, -60, 60), vx, vz, done: true } : null;
  c.dmg.fw = num(m.g?.[0], 0, 1); c.dmg.rw = num(m.g?.[1], 0, 1); c.fwSide = Math.sign(+m.sd || 0); c.lost = m.l & 15; c.bent = m.b & 15;
  c.tyre.comp = int(m.c, 0, COMPS.length - 1, 1); c.inPit = !!m.pit; c.pen = num(m.pen, 0, 60); c.lag = stale;
}
function duelStep() {
  const d = duel, p = player, o = d.opp; if (state !== 'race' || d.over || !o) return;
  if (o.best !== undefined && o.net.m?.best > 0) o.best = +o.net.m.best;
  const end = s => { d.over = raceT; setTimeout(() => { if (duel === d && state === 'race') endSession(); }, s * 1000); };
  if (p.dnf) return;                                  // (retire ends the session)
  if (o.dnf) end(4); else if (p.finished && (o.finished || raceT - p.finishT > 45)) end(3);
}
let watch = false;
function watchCar(d) {
  const run = order().filter(c => !c.gone); player = run[(Math.max(0, run.indexOf(player)) + d + run.length) % run.length]; camTh = player.th;
  $('watchName').innerHTML = `<i style="background:${player.css}"></i>P${order().indexOf(player) + 1} · ${player.driver.last.toUpperCase()}`;
}
function startWatch() {
  for (const c of cars) if (c.isPlayer) { c.isPlayer = false; c.skill = skillAt(8) * DIFFS[opts.diff].k; if (c.drv3d) c.drv3d.visible = true; }
  watch = true; camMode = 4; endFormation(); show('watchBar', true); show('touch', false); $('hud').classList.add('watching'); watchCar(1 - 1);
  player = order()[0]; watchCar(0);
}
$('watchPrev').onclick = () => watchCar(-1); $('watchNext').onclick = () => watchCar(1);
$('watchCam').onclick = () => { camMode = (camMode + 1) % CAMS.length; }; $('watchPause').onclick = () => setPaused(!paused);
function startSession() {
  watch = false; show('watchBar', false); $('hud').classList.remove('watching'); camMode = opts.cam;
  garageView = false;
  saveProgress(wk.i); REC.f.length = 0;
  for (const d of debris) scene.remove(d.m); debris.length = 0; clearParts(); clearSkids();
  sess = wk.list[wk.i]; sessDur = SESS[sess].timed || 0; flag = false;
  qs = sess === 'quali' ? { seg: 1 } : null;
  secBest = [0, 0, 0];
  sessLaps = sess === 'sprint' ? sprintLaps() : raceLaps();
  if (!sessDur && !duel) applyGridPens();
  setWeather();
  buildGrid(sess); ghost.session(TRACK.name, Math.round(TRACK_LEN), player.team); planFailures(); findDrsZones(); paused = false;
  red = null; redUsed = false; show('redFlag', false); vsc = null; vscN = 0;
  scUsed = false; scAt = !duel && opts.adv.sc && !timed() && sessLaps >= 3 && Math.random() < 0.35 ? (0.25 + 0.4 * Math.random()) * sessLaps * TRACK_LEN / 62 : Infinity;
  show('menu', false); show('results', false); show('pause', false); show('hud', true); applyTouch(); pitPanel(false); $('pitHint').classList.add('hidden'); prevGap.a = prevGap.b = 0;
  $('sess').textContent = qs ? qLabel() : (season ? `ROUND ${season.round + 1}/${rounds()} · ` : '') + SESS[sess].name + (wk.full ? ` · ${wk.i + 1}/${wk.list.length}` : '') + ' · ' + TRACK.name.toUpperCase();
  $('endBtn').classList.toggle('hidden', !timed());
  $('tNow').textContent = fmt(0); hudT = 0; setLights(0);
  podium.hide(); show('podiumUI', false); radio.clear(); radio.setCar(player.team, player.driver);
  Object.assign(rr, { pos: 0, startPos: 0, start: false, posT: 0, rain: false, tyre: false, fast: 0 });
  nextIncident = timed() || duel ? Infinity : 45 + Math.random() * 90;
  if (timed()) { state = 'race'; $('lights').classList.remove('show'); showMsg(qs ? 'QUALIFYING · Q1' : SESS[sess].name, 2); say('out', [['ENG', qs ? `Okay ${player.driver.first}, Q1. Slowest six are out. Out lap, then push.` : `Okay ${player.driver.first}, out lap. Bring the tyres in, then push.`]], { prio: 1 }); }
  else if (duel) { startFormation(); endFormation(); radio.clear(); $('lights').classList.remove('show'); say('duel', [['ENG', `${duel.opp.driver.first} ${duel.opp.driver.last} is alongside you. ${sessLaps} laps, just the two of you. Good luck!`]], { prio: 2, cool: 0 }); }
  else if (opts.mode === 4) { startFormation(); startWatch(); }
  else {
    startFormation();
    say('grid', [['ENG', `Radio check, ${player.driver.first}. P${order().indexOf(player) + 1} on the grid. Formation lap: warm the tyres and brakes, no overtaking.`], ['DRV', 'Loud and clear.']], { prio: 1 });
  }
}
// ───────────────────────── formation lap ─────────────────────────
// One slow lap from the grid back to the grid: the AI weave to warm their tyres, nobody may overtake, and each
// car stops in its own grid box. The player drives it (speed held to the car in front) and is parked in the
// slot for the last 120 m. Then the start lights. "Skip" (button or Enter) jumps straight to the lights.
let form = null;
const FORM_V = 42;
function startFormation() {
  state = 'formation'; form = { t: 0 }; $('lights').classList.remove('show');
  $('skipForm').textContent = 'SKIP FORMATION LAP ›'; $('skipForm').classList.remove('hidden');
}
function formationTop(c) {                       // slow lap, and never faster than the car just ahead
  let top = FORM_V;
  for (const o of cars) { if (o === c || o.isSC) continue; const g = relGap(o, c) * DS; if (g > 0 && g < 30) top = Math.min(top, o.v + (g - 7) * 0.9); }
  return Math.max(0.5, top);                     // never 0: the throttle maths divides by it
}
function parkStep(c, dt) {                       // into the grid box: brake to a stop exactly at the slot
  const target = c.slotProg + N, r = (target - c.prog) * DS;
  if (r <= 0.3) { c.v = 0; c.parked = true; return; }
  const vt = Math.min(18, Math.sqrt(2 * 4 * r) + 0.4);   // roll in at up to 65 km/h, brake to stop on the mark
  c.v += clamp(vt - c.v, -9 * dt, 5 * dt);
  c.prog = Math.min(target, c.prog + c.v * dt / DS);
  c.d += clamp(c.slotLane - c.d, -2 * dt, 2 * dt);
  trackPos(c.prog, c.d, c);
  if (c.isPlayer) { c.vx = Math.sin(c.th) * c.v; c.vz = Math.cos(c.th) * c.v; c.ti = idx(c.prog); c.sPrev = c.ti; }
}
function formationAI(c, dt) {
  if (c.parked) return;
  if ((c.slotProg + N - c.prog) * DS < 140) { parkStep(c, dt); return; }
  const i = idx(c.prog);
  const vt = Math.min(cornerSpeed(i, 16, 14, FORM_V), formationTop(c));
  c.v = c.v < vt ? Math.min(vt, c.v + 9 * dt) : Math.max(vt, c.v - 14 * dt);
  // weave on the straights to put heat in the tyres, back to the grid lane at the end
  const lap = (c.prog - c.slotProg) / N, weave = Math.abs(KAP[i]) < 0.002 && lap > 0.05 && lap < 0.8 ? Math.sin(form.t * 2.4 + c.slotProg) * 2.2 : 0;
  c.d += clamp(c.slotLane * 0.4 + weave - c.d, -3 * dt, 3 * dt);
  c.prog += c.v * dt / DS; trackPos(c.prog, c.d, c);
}
function updateFormation(dt) {
  const p = player;
  form.t += dt;
  if (!p.parked && (p.slotProg + N - p.prog) * DS < 120) { p.autoPark = true; }
  if (p.autoPark) parkStep(p, dt); else updatePlayer(p, dt, true);
  for (const c of cars) { if (!c.isPlayer) formationAI(c, dt); tyreHeat(c, dt); }
  if (!p.autoPark) collide(p);
  if (form.t > 6 && !form.said) { form.said = true; say('form', [['ENG', 'Formation lap. Weave to get heat in the tyres, do some practice starts. No overtaking.'], ['DRV', 'Copy.']], { prio: 1 }); }
  if (p.autoPark && !form.parkSaid) { form.parkSaid = true; say('formPark', [['ENG', 'Line up in your grid box. We take it from here.']], { prio: 1 }); }
  if (cars.every(c => c.parked || c.isSC) || form.t > 180) endFormation();
}
function endFormation() {
  if (state !== 'formation') return;
  for (const c of cars) {                          // everyone exactly on their slot, back on lap "-1"
    c.prog = c.slotProg; c.d = c.slotLane; c.v = 0; c.vx = c.vz = 0; c.parked = false; c.autoPark = false;
    trackPos(c.prog, c.d, c); c.ti = idx(c.prog); c.sPrev = ((c.prog % N) + N) % N; c.lapCount = Math.floor(c.prog / N); c.sRel = relS(c.prog);
    place(c, 0);
  }
  camTh = player.th; form = null; $('skipForm').classList.add('hidden');
  state = 'countdown'; cdT = 0; goAt = 5.2 + Math.random() * 2.8;   // five lights a second apart, then out after 0.2–3 s
  $('lights').classList.add('show');
  say('formEnd', [['ENG', 'All cars in their boxes. Lights coming on. Good luck!']], { prio: 2, cool: 5 });
}
$('skipForm').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (state === 'formation') endFormation(); else if (player?.cool && state === 'race') endSession(); });
addEventListener('keydown', e => { if (e.code !== 'Enter' || duel) return; if (state === 'formation') endFormation(); else if (player?.cool && state === 'race') endSession(); });
// ───────────────────────── cool-down lap ─────────────────────────
// After the chequered flag the player drives one slow lap back round (the others finish behind), then parc fermé.
function startCoolDown() {
  const p = player, pos = order().indexOf(p) + 1;
  p.cool = { t: 0, s0: p.prog };
  if (duel) { finishRadio(false, pos); if (pos === 1) celebrate(); return; }
  finishRadio(false, pos); if (pos <= 3) celebrate();
  say('coolDown', [['ENG', 'Cool-down lap now. Easy on the car, let the tyre and brake temperatures come down. Pick up some rubber, then bring it to parc fermé.'], ['DRV', 'Copy. Thanks, everyone!']], { prio: 1, cool: 999 });
  const b = $('skipForm'); b.textContent = 'SKIP COOL-DOWN LAP ›'; b.classList.remove('hidden');
}
function updateCoolDown(dt) {
  const p = player; p.cool.t += dt;
  if (duel) return;
  if (!p.cool.said && p.cool.t > 30) { p.cool.said = true; const a = avgTemp(p); say('coolT', [['ENG', `Tyres are down to ${Math.round(a)} degrees, brakes are cooling nicely. All good.`]], { prio: 1, cool: 999 }); }
  if ((p.prog - p.cool.s0) * DS > TRACK_LEN * 0.85 || p.cool.t > 100) endSession();
}

// The flag the marshal on the start/finish stand waves: red, chequered, yellow (safety car, VSC or a yellow at the
// line), green for the first seconds after the start.
function lineFlag() {
  if (state === 'menu' || state === 'podium') return null;
  if (red) return 'red';
  if ((timed() && flag) || (!timed() && cars.some(c => c.finished && !c.isSC)) || state === 'finished' || state === 'parc') return 'chequered';
  if (sc || vsc || trackside?.yellow[0] || trackside?.yellow[idx(-20)]) return 'yellow';
  if (state === 'race' && !timed() && raceT < 6) return 'green';
  return null;
}
function setLights(n) {
  [...$('lights').children].forEach((el, i) => el.classList.toggle('on', i < n));
  startLights.forEach((m, i) => { m.emissiveIntensity = i < n ? 3 : 0; });
}
function setPaused(v) {
  $('pauseT').textContent = duel ? 'THE RACE IS STILL RUNNING' : 'PAUSED';
  if (duel) { v = v && $('pause').classList.contains('hidden'); show('pause', v); if (v) renderPauseCams(); return; }   // nobody can stop a duel
  paused = v; show('pause', v); if (v) renderPauseCams(); }
function qLabel() { return (season ? `ROUND ${season.round + 1}/${rounds()} · ` : '') + 'QUALIFYING · Q' + qs.seg + (wk.full ? ` · ${wk.i + 1}/${wk.list.length}` : '') + ' · ' + TRACK.name.toUpperCase(); }
function knockOut() {
  const seg = qs.seg, n = cars.filter(c => !c.isSC).length, keep = seg === 1 ? Math.max(2, n - 6) : Math.min(10, n - 1);
  const live = order().filter(c => !c.qOut && !c.isSC), outs = live.slice(keep);
  outs.forEach((c, k) => { c.qOut = seg; c.qPos = keep + k + 1; if (!c.isPlayer) { c.gone = true; c.mesh.visible = false; } });
  const pos = live.indexOf(player) + 1;
  if (player.qOut) {                                    // we're out: the rest is decided on the times so far
    showMsg(`KNOCKED OUT IN Q${seg} · P${player.qPos}`, 3, true);
    say('qout', [['ENG', `That's P${player.qPos}, we're out in Q${seg}. Not enough today, sorry.`], ['DRV', pick(['Copy. I gave it everything.', 'Frustrating. The car had more.', 'Understood.'])]], { prio: 3, cool: 5 });
    const rest = order().filter(c => !c.qOut && !c.isSC);
    if (seg === 1) rest.slice(10).forEach((c, k) => { c.qOut = 2; c.qPos = 11 + k; });
    qs.seg = 3; endSession(); return;
  }
  // through: fresh times for the next part
  for (const c of live.slice(0, keep)) c.best = 0;
  qs.seg++; flag = false; sessDur = raceT + Q_SEGS[qs.seg - 1];
  $('sess').textContent = qLabel();
  showMsg(`Q${seg} OVER · ${outs.map(c => c.code).join(' ')} OUT`, 3.2);
  say('qthru', [['ENG', qs.seg === 3 ? `We're through to Q3! P${pos} in Q2. Times are reset, this is for pole. Give it everything.` : `Through to Q2, P${pos}. ${outs.length} cars are out. Times reset, go again.`], ['DRV', pick(["Let's go.", 'Copy. There is more time in the last sector.', 'Okay, pushing.'])]], { prio: 3, cool: 5 });
}
function endSession() {
  if (state === 'finished') return;
  if (qs && qs.seg < 3 && state === 'race') { knockOut(); return; }
  if (twoCompRule()) for (const c of cars) if (!c.dnf && !c.isSC && needsSecond(c)) { c.dnf = true; c.why = 'DSQ · ONE COMPOUND'; c.dnfLap = sessLaps; }
  state = 'finished';
  const T = timed(), ord = order(), pos = ord.indexOf(player) + 1;
  $('skipForm').classList.add('hidden');
  if (watch) { showMsg(`${fullName(ord[0].driver).toUpperCase()} WINS`, 3); show('watchBar', false); }
  else if (player.dnf) { showMsg('DNF · ' + player.why, 3, true); if (player.why.startsWith('DSQ')) say('dsq', [['ENG', "Bad news. We're disqualified, we never used a second compound. I'm sorry."], ['DRV', 'No! Why did nobody tell me?']], { prio: 3, cool: 0 }); }
  else { showMsg(T ? sess === 'trial' ? player.best ? `BEST LAP ${fmt(player.best)}` : 'NO LAP SET' : 'SESSION OVER' : pos === 1 ? 'YOU WIN!' : `FINISHED P${pos}`, 3); if (!player.cool) { finishRadio(T, pos); if (!T && pos <= (duel ? 1 : 3)) celebrate(); } }
  setTimeout(() => {
    if (state !== 'finished') return;
    if (!T && sess === 'race' && !duel) startParc(); else showResults();
    watch = false;
  }, T ? 1800 : 3600);
}
function finishRadio(T, pos) {
  const d = player.driver, gp = `${TRACK.name} Grand Prix`;
  let l;
  if (duel) l = pos === 1 ? [['ENG', `YES! You win the duel, ${d.first}! Brilliant drive!`], ['DRV', 'Yes! Who is next?']] : [['ENG', 'They got us this time. Ask for a rematch.'], ['DRV', 'Oh, we are going again.']];
  else if (sess === 'trial') l = [['ENG', player.best ? `Nice work. Best lap ${fmt(player.best)}.` : 'Okay, bring it in.']];
  else if (T) l = sess === 'quali' ? (pos === 1 ? [['ENG', 'POLE POSITION! What a lap!'], ['DRV', 'Yes! The car was on rails!']] : [['ENG', `P${pos} in qualifying. Good job, we go again tomorrow.`]])
    : [['ENG', `Session over. P${pos}. Good data, thanks ${d.first}.`]];
  else if (sess === 'sprint') l = [['ENG', `Chequered flag. P${pos} in the sprint.${pos <= 8 ? ' Points!' : ''}`]];
  else if (pos === 1) l = [['ENG', `YES! YES! P1! You've won the ${gp}! Fantastic job!`], ['DRV', 'Woo-hoo! Thank you guys! What a car, what a team!']];
  else if (pos <= 3) l = [['ENG', `P${pos}! That's a podium, brilliant drive!`], ['DRV', 'Yes! Great job everyone, thank you!']];
  else if (pos <= 10) l = [['ENG', `P${pos}. Good points today, well done.`], ['DRV', "Thanks guys. We'll get them next time."]];
  else l = [['ENG', `P${pos}. Not our day, we'll regroup.`], ['DRV', 'Copy. Sorry guys.']];
  say('finish', l, { prio: 4, cool: 0 });
}
// fireworks over the finish line when the player finishes on the podium
let fireworksT = 0;
function celebrate() { fireworksT = 8; }
function fireworks(dt) {
  if (fireworksT <= 0) return;
  fireworksT -= dt;
  if (Math.random() > dt * 2.2) return;
  const i = idx(Math.random() * 20), side = Math.random() < 0.5 ? 1 : -1, c = new THREE.Color().setHSL(Math.random(), 1, 0.6);
  const x = PX[i] + LX[i] * side * (HW + WALL + 15), z = PZ[i] + LZ[i] * side * (HW + WALL + 15), y = 25 + Math.random() * 15;
  for (let e = 0; e < 80; e++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), sp = 9 + Math.random() * 4;
    fx.emit(true, x, y, z, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp, 1.4 + Math.random() * 0.6, 0.7, 0.2, c.r * 3, c.g * 3, c.b * 3, 1, 1.5, 3);
  }
}
// ───────────────────────── podium ─────────────────────────
// After the race: the top three on the podium beside the start straight, their cars parked in front, everyone else in the garages.
let podiumAt = new THREE.Vector3(), crowdSnd = null;
// ───────────────────────── parc fermé ─────────────────────────
// The top three park on the pit straight behind "1", "2" and "3" boards (parc fermé: the cars are impounded for
// scrutineering). A few seconds of TV shot, then the podium. Any key or tap moves on.
let parc = null;
function numberBoard(n) {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#111317'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = n === 1 ? '#ffd400' : '#ffffff'; g.font = 'italic 800 190px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 10);
  }, false);
  const b = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); face.position.y = 1.9; b.add(face);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0x888888 })); pole.position.y = 0.65; b.add(pole);
  return b;
}
function placeTop3() {
  const top = order().slice(0, 3), ps = PIT.side, sP = PIT.end + 26;
  for (const o of crewsOut) scene.remove(o.crew.group); crewsOut.length = 0; for (const c of cars) { if (c.pit?.crew) scene.remove(c.pit.crew.group); c.pit = null; }
  if (sc) { scene.remove(sc.car.mesh); sc = null; }
  cars.forEach(c => {
    const k = top.indexOf(c);
    if (k >= 0) trackPos(sP + [0, -3.2, 3.2][k], ps * (HW - 3.2), c);
    else trackPos(boxAt(c.team), ps * PIT.d, c);
    c.v = 0; c.steerVis = 0; c.roll = 0; place(c, 0);
  });
  return { top, sP, ps };
}
function startParc() {
  state = 'parc'; show('hud', false); pitPanel(false);
  const { top, sP, ps } = placeTop3();
  const g = new THREE.Group(); scene.add(g);
  top.forEach((c, k) => { const b = numberBoard(k + 1), pos = {}, at = sP + [0, -3.2, 3.2][k] + 3.9 / DS, i = idx(at); trackPos(at, ps * (HW - 2.4), pos); b.position.set(pos.x, 0, pos.z); b.rotation.y = Math.atan2(-ps * LX[i], -ps * LZ[i]); g.add(b); });
  parc = { t: 0, g, top, sP, ps };
  const me = top.indexOf(player);
  say('parc', me >= 0 ? [['ENG', `Bring it into parc fermé, park behind the number ${me + 1} board. Then straight to the weigh-in.`], ['DRV', pick(['Copy. What a race!', 'On my way. Thank you guys!'])]]
    : [['ENG', `The top three are in parc fermé. ${surname(top[0])} wins it.`]], { prio: 2, cool: 5 });
  const skip = e => { if (state === 'parc') { e.preventDefault?.(); endParc(); } };
  parc.skip = skip; addEventListener('keydown', skip); addEventListener('pointerdown', skip);
}
function endParc() {
  if (!parc) return;
  removeEventListener('keydown', parc.skip); removeEventListener('pointerdown', parc.skip);
  scene.remove(parc.g); parc = null; startPodium();
}
function parcCamera(cam) {                       // low TV shot sliding along the three cars and their boards
  const { sP, ps, t } = parc, u = Math.min(1, t / 6), a = {}, b = {};
  trackPos(sP - 4 + 6 * u, ps * (HW - 3.2) - ps * 14, a); trackPos(sP + 0.5, ps * (HW - 3.2), b);
  cam.position.set(a.x, 2.4 + 0.6 * u, a.z); cam.lookAt(b.x, 1.0, b.z); cam.fov = 48; cam.updateProjectionMatrix();
}
function startPodium() {
  state = 'podium';
  show('hud', false); pitPanel(false);
  const { top, ps } = placeTop3(), sP = PIT.out - 8, i = idx(sP);
  if (myBox) myBox.visible = false;
  trackPos(sP, ps * (B_GARAGE + 0.2), podiumAt);
  podiumAt = new THREE.Vector3(podiumAt.x, 7.05, podiumAt.z);      // on top of the garages, in front of the paddock club glass
  // fans on the track below: from just past the pit wall to the far side of the track (podium-local z, metres)
  const zw = B_GARAGE + 0.2 - (HW + 3.2), fanArea = { n: LIGHT >= 2 ? 160 : 420, y: -7.05, z0: zw, z1: zw + 2 * HW + 1, w: 40 };
  podium.show(podiumAt, Math.atan2(-ps * LX[i], -ps * LZ[i]), top.map(c => ({ team: c.team, driver: c.driver })), TRACK.name, fanArea);
  $('podSub').textContent = `${TRACK.name.toUpperCase()} GRAND PRIX`;
  $('podList').innerHTML = top.map((c, k) => `<div class="${c.isPlayer ? 'me' : ''}"><b>${k + 1}</b><i style="background:${c.css}"></i><span><strong>${fullName(c.driver)}</strong><small>${c.team.name}</small></span></div>`).join('');
  show('podiumUI', true);
  crowd(true);
}
function endPodium() {
  if (state !== 'podium') return;
  podium.hide(); show('podiumUI', false); crowd(false);
  state = 'finished'; showResults();
}
// crowd cheering: filtered noise that swells and fades
function crowd(on) {
  if (crowdSnd) { try { crowdSnd.g.gain.setTargetAtTime(0, actx.currentTime, 0.4); const s0 = crowdSnd.s; setTimeout(() => s0.stop(), 1500); } catch (e) { /* ignore */ } crowdSnd = null; }
  if (!on || !actx || muted) return;
  const n = actx.sampleRate * 2, buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain();
  s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.4;
  g.gain.value = 0; g.gain.setTargetAtTime(0.09, actx.currentTime, 0.6);
  lfo.frequency.value = 0.23; lg.gain.value = 0.03; lfo.connect(lg).connect(g.gain); lfo.start();
  s.connect(f).connect(g).connect(actx.destination); s.start();
  crowdSnd = { s, g };
}
function showResults() {
  {
    const T = timed(), ord = order(), pos = ord.indexOf(player) + 1;
    const o2 = T ? ord : order(), lead = o2[0], pts = PTS[sess], score = wk.full && pts;
    if (sess === 'quali') wk.grid = o2.map(c => c.entry);
    if (score) o2.forEach((c, i) => { wk.pts[c.entry.id] = (wk.pts[c.entry.id] || 0) + (c.dnf ? 0 : pts[i] || 0); });   // no points for a DNF
    const last = wk.i === wk.list.length - 1, next = wk.list[wk.i + 1];
    wk.last = { name: SESS[sess].name, pos, dnf: player.dnf, best: player.best };
    $('resTitle').textContent = sess === 'trial' ? `TIME TRIAL · ${TRACK.name.toUpperCase()}` : `${SESS[sess].name} · ${player.dnf ? 'DNF' : 'P' + pos}` + (sess === 'quali' && pos === 1 ? ' · POLE' : '');
    const lt = lead.finishT + lead.pen;
    let html = o2.map((c, i) => {
      let t, mid = c.isPlayer ? 'YOU' : '';
      if (T) t = c.qOut ? `${c.best ? fmt(c.best) : 'NO TIME'} <small>OUT IN Q${c.qOut}</small>` : c.best ? (c === lead ? fmt(c.best) : '+' + (c.best - lead.best).toFixed(3)) : 'NO TIME';
      else {
        t = c.dnf ? `DNF <small>${c.why} · lap ${c.dnfLap}</small>`
          : c.finished ? (c === lead ? fmt(lt) : '+' + (c.finishT + c.pen - lt).toFixed(3))
          : !lead.finished ? (c === lead ? 'LEADING' : '+' + ((lead.prog - c.prog) * DS / Math.max(lead.v, 40)).toFixed(1))   // you retired mid-race
          : '+' + (((sessLaps * N - c.prog) * DS) / Math.max(c.v, 40) + (raceT - lt)).toFixed(1) + ' est.';
        if (c.pen) t += ` <small>(${c.pen}s pen)</small>`;
        if (score) mid = (last ? (wk.pts[c.entry.id] || 0) + ' pts total' : pts[i] && !c.dnf ? '+' + pts[i] + ' pts' : '') + (c.isPlayer ? ' · YOU' : '');
        if (c.stops) mid += ` · ${c.stops} stop${c.stops > 1 ? 's' : ''}`;
      }
      return `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${c.css}"></i>${fullName(c.driver)} <small class="tm">${c.team.name}</small></td><td>${mid}</td><td>${t}</td></tr>`;
    }).join('') + `<tr><td></td><td colspan="2">Your best lap</td><td>${player.best ? fmt(player.best) : '–'}</td></tr>`;
    const rec = ghost.record(TRACK.name); if (rec && !duel) html += `<tr><td></td><td colspan="2">Lap record here <small class="tm">${rec.who || ''}</small></td><td>${fmt(rec.t)}</td></tr>`;
    if (!T) {
      // race summary: fastest lap, driver of the day (most places gained), and your own race
      const run = o2.filter(c => !c.isSC), fl = run.filter(c => c.best).sort((a, b) => a.best - b.best)[0];
      const gain = c => c.dnf || !c.startPos ? -99 : c.startPos - (o2.indexOf(c) + 1) + (o2.indexOf(c) < 3 ? 1.5 : 0);
      const dotd = run.slice().sort((a, b) => gain(b) - gain(a))[0], my = player.startPos ? player.startPos - pos : 0;
      const row = (c, a, b) => `<tr class="${c?.isPlayer ? 'me' : ''}"><td></td><td>${c ? `<i style="background:${c.css}"></i>${fullName(c.driver)}` : ''}</td><td>${a}</td><td>${b}</td></tr>`;
      html += `<tr class="head"><td colspan="4">RACE SUMMARY</td></tr>`
        + (fl ? row(fl, 'FASTEST LAP', fmt(fl.best)) : '')
        + (dotd && gain(dotd) > 0 && !duel ? row(dotd, 'DRIVER OF THE DAY', `P${dotd.startPos} → P${o2.indexOf(dotd) + 1}`) : '')
        + (player.dnf || duel ? '' : row(player, 'YOUR RACE', `P${player.startPos || '?'} → P${pos}` + (my > 0 ? ` (+${my})` : my < 0 ? ` (${my})` : '')))
        + (player.react > 0 ? row(player, 'START REACTION', player.react.toFixed(2) + ' s') : '');
      if (!duel) { const notes = stewards(), myLic = licence[player.entry.id] || 0;
      html += `<tr class="head"><td colspan="4">STEWARDS' DECISIONS</td></tr>`
        + (notes.length ? notes.map(({ c, n, why }) => `<tr class="${c.isPlayer ? 'me' : ''}"><td></td><td><i style="background:${c.css}"></i>${fullName(c.driver)}</td><td>${why}</td><td>${n >= 99 ? 'BACK OF GRID' : `+${n} PLACES`}</td></tr>`).join('')
          : `<tr><td></td><td colspan="3">No grid penalties</td></tr>`)
        + `<tr class="me"><td></td><td colspan="2">Your licence: penalty points (12 = back of the grid)</td><td>${myLic} / 12</td></tr>`; }
    }
    const cr = season?.career, mate = cars.find(c => !c.isPlayer && !c.isSC && c.team === player.team);
    if (duel) $('resTitle').textContent = player.dnf ? 'DUEL · YOU ARE OUT' : pos === 1 ? 'DUEL · YOU WIN' : 'DUEL · YOU LOSE';
    if (cr && mate && (sess === 'quali' || sess === 'race')) {
      const k = sess === 'quali' ? 'q' : 'r', ahead = ord.indexOf(player) < ord.indexOf(mate) && !player.dnf;
      cr.h2h[k][ahead ? 0 : 1]++;
      html += `<tr class="head"><td colspan="4">TEAMMATE BATTLE · ${fullName(mate.driver).toUpperCase()}</td></tr>`
        + `<tr class="me"><td></td><td>${ahead ? 'You beat your teammate' : 'Your teammate was ahead'}</td><td>Qualifying ${cr.h2h.q[0]}–${cr.h2h.q[1]}</td><td>Races ${cr.h2h.r[0]}–${cr.h2h.r[1]}</td></tr>`;
    }
    if (season && last) {
      for (const e of ENTRIES) season.pts[e.id] = (season.pts[e.id] || 0) + (wk.pts[e.id] || 0);
      const final = season.round === rounds() - 1, me = myEntry();
      const drivers = [...ENTRIES].sort((a, b) => season.pts[b.id] - season.pts[a.id]);
      const teamPts = t => season.pts[`${t.id}-0`] + season.pts[`${t.id}-1`];
      const teams = [...TEAMS].sort((a, b) => teamPts(b) - teamPts(a));
      if (final && drivers[0] === me) {                      // world champion: fireworks and the radio
        fireworksT = 14;
        say('champ', [['ENG', `${player.driver.first}, you are the WORLD CHAMPION! World champion! Incredible season!`], ['DRV', 'Yes! YES! Thank you everyone, we did it together!']], { prio: 5, cool: 0 });
      }
      html += `<tr class="head"><td colspan="4">${final ? 'FINAL DRIVERS’ STANDINGS' : `DRIVERS · AFTER ROUND ${season.round + 1}/${rounds()}`}</td></tr>`
        + drivers.map((e, i) => `<tr class="${e === me ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${e.team.chip}"></i>${fullName(driverOf(e.team, e.k))} <small class="tm">${e.team.name}</small></td><td>${i === 0 && final ? 'CHAMPION' : ''}</td><td>${season.pts[e.id]} pts</td></tr>`).join('')
        + `<tr class="head"><td colspan="4">CONSTRUCTORS</td></tr>`
        + teams.map((t, i) => `<tr class="${t === me.team ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${t.chip}"></i>${t.name}</td><td>${i === 0 && final ? 'CHAMPIONS' : ''}</td><td>${teamPts(t)} pts</td></tr>`).join('');
    }
    // career, end of the season: contract offers depend on where you finished and whether you beat your teammate
    let offers = [];
    if (cr && last && season.round === rounds() - 1) {
      const me = myEntry(), drivers = [...ENTRIES].sort((a, b) => season.pts[b.id] - season.pts[a.id]), fin = drivers.indexOf(me) + 1;
      const beat = cr.h2h.q[0] + cr.h2h.r[0] > cr.h2h.q[1] + cr.h2h.r[1];
      const r = clamp(Math.floor((fin - 1) / 2) - (beat ? 1 : 0), 0, TEAMS.length - 1);
      offers = [r, r + 1, r + 2].filter(i => i < TEAMS.length).map(i => TEAMS[i]).filter(t => t !== me.team).slice(0, 2);
      cr.history.push({ year: cr.year, team: me.team.name, pos: fin, pts: season.pts[me.id] || 0 });
      html += `<tr class="head"><td colspan="4">CAREER · END OF SEASON ${cr.year}</td></tr>`
        + `<tr class="me"><td></td><td>${me.team.name} · P${fin} in the championship</td><td>${beat ? 'Beat your teammate' : 'Lost to your teammate'}</td><td>${season.pts[me.id] || 0} pts</td></tr>`
        + cr.history.slice(0, -1).map(h => `<tr><td></td><td>Season ${h.year}: ${h.team}</td><td>P${h.pos}</td><td>${h.pts} pts</td></tr>`).join('')
        + `<tr><td></td><td colspan="3">${offers.length ? 'Contract offers below. Sign one, or stay with your team.' : 'No other team made an offer. You stay.'}</td></tr>`;
    }
    $('resTable').innerHTML = html;
    $('offers').innerHTML = offers.map(t => `<button data-t="${TEAMS.indexOf(t)}" class="ghost"><i style="background:${t.chip}"></i>SIGN FOR ${t.name.toUpperCase()}</button>`).join('');
    $('offers').querySelectorAll('button').forEach(b => b.onclick = () => { opts.team = +b.dataset.t; opts.driver = 0; saveOpts(); nextSession(); });
    $('againBtn').textContent = next ? 'NEXT: ' + SESS[next].name
      : season ? (season.round < rounds() - 1 ? 'NEXT ROUND: ' + TRACKS[roundTrack(season, season.round + 1)].name.toUpperCase() : 'NEW SEASON')
      : wk.full ? 'NEW WEEKEND' : duel ? 'BACK TO THE DUEL ROOM' : sess === 'trial' ? 'DRIVE AGAIN' : 'RACE AGAIN';
    show('results', true);
    saveProgress(wk.i + 1);
  }
}
function nextSession() {
  if (duel) { toLobby(); return; }
  if (sess === 'trial') { startSession(); return; }
  if (wk && wk.i < wk.list.length - 1) { wk.i++; showBrief(); return; }
  if (season) {
    if (season.round < rounds() - 1) { season.round++; opts.track = roundTrack(season, season.round); setTrack(opts.track); }
    else {
      opts.track = season.start; setTrack(opts.track);
      const cr = season.career;
      season = newSeason();
      if (cr) season.career = { year: cr.year + 1, h2h: { q: [0, 0], r: [0, 0] }, history: cr.history };
    }
  }
  initAudio(); saveOpts(); newWeekend(fullWeekend()); showBrief();
}

// ───────────────────────── between sessions: a slide, then the tyre choice ─────────────────────────
const TYRE_NOTES = ['Most grip, wears fastest. Best for a single quick lap.', 'The all-rounder: good grip, lasts well.',
  'Least grip until warm, lasts the longest.', 'For a damp or drying track.', 'For a soaked track. Slow and overheats in the dry.'];
let brStep = 0, brTyre = 1;
function recTyreFor(s) { return opts.weather === 2 ? WET : SESS[s].timed || s === 'sprint' ? 0 : raceLaps() >= 10 ? 2 : 1; }
function showBrief() {
  const s = wk.list[wk.i], S = SESS[s], me = myEntry();
  const laps = s === 'sprint' ? sprintLaps() : raceLaps();
  state = 'finished'; podium.hide(); crowd(false); radio.clear();
  // between sessions the car waits in its pit box in front of the garage, the crew lined up beside it
  if (player) {
    if (player.pit?.crew) { scene.remove(player.pit.crew.group); player.pit = null; }
    trackPos(boxAt(player.team), PIT.side * PIT.d, player); player.v = player.vx = player.vz = 0; player.steerVis = 0;
    player.mesh.visible = true; place(player, 0); buildMyBox(player.team); garageView = true;
  }
  $('brKicker').textContent = (season ? `ROUND ${season.round + 1}/${rounds()} · ` : '') + `${TRACK.name.toUpperCase()} GRAND PRIX`
    + (wk.full ? ` · SESSION ${wk.i + 1} OF ${wk.list.length}` : '');
  $('brTitle').textContent = S.name;
  $('brFormat').textContent = s === 'quali'
    ? 'Knockout qualifying. Q1 (1:30): the slowest six are out. Q2 (1:15): six more are out. Q3 (1:10): the top ten fight for pole. Times reset each part, and the result sets the grid for the sprint and the race.'
    : S.timed
    ? `${Math.floor(S.timed / 60)}:${String(S.timed % 60).padStart(2, '0')} on track. Your fastest lap counts` + (s === 'quali' ? ' and sets the grid for the sprint and the race.' : '. ' + S.fp)
    : `${laps} lap${laps > 1 ? 's' : ''}. Points for the top ${PTS[s].length}` + (wk.full ? ', starting from your qualifying position.' : '.');
  const info = [['WEATHER', WEATHERS[opts.weather], ['Dry all session', 'Rain may come and go', 'Wet track, rain expected'][opts.weather]]];
  if (!S.timed) {
    applyGridPens();
    const g = wk.grid.indexOf(me) + 1, mine = gridApplied.find(a => a.e === me);
    info.push(['GRID', g ? 'P' + g : '–', mine ? `${mine.places >= 99 ? 'Back of the grid' : mine.places + '-place penalty'} (${mine.why.toLowerCase()})` : g === 1 ? 'Pole position' : `of ${wk.grid.length} cars`]);
    const others = gridApplied.filter(a => a.e !== me);
    if (others.length) info.push(['GRID PENALTIES', String(others.length), others.map(a => `${driverOf(a.e.team, a.e.k).code} P${a.from}→P${a.to}`).join(' · ')]);
  }
  else if (s === 'quali') info.push(['FORMAT', 'Q1 · Q2 · Q3', '22 → 16 → 10 cars']);
  else info.push(['TRACK TIME', `${Math.floor(S.timed / 60)}:${String(S.timed % 60).padStart(2, '0')}`, 'Fastest lap counts']);
  if (wk.last) info.push(['LAST SESSION', wk.last.dnf ? 'DNF' : 'P' + wk.last.pos, wk.last.name + (wk.last.best ? ' · best ' + fmt(wk.last.best) : '')]);
  if (!S.timed && wk.full) info.push(['PARC FERMÉ', 'ON', 'Car locked since qualifying']);
  if (season?.career) {
    const cr = season.career, tr = TEAMS.indexOf(me.team), goal = Math.min(ENTRIES.length, tr * 2 + 3);
    info.push(['CAREER', `SEASON ${cr.year}`, `${me.team.name} · team target: top ${goal} in the championship`]);
    info.push(['TEAMMATE', `Q ${cr.h2h.q[0]}–${cr.h2h.q[1]} · R ${cr.h2h.r[0]}–${cr.h2h.r[1]}`, 'Beat them to earn offers from bigger teams']);
  }
  info.push(['LICENCE', `${licence[me.id] || 0} / 12`, 'Penalty points']);
  if (wk.full) info.push(['POINTS', String(wk.pts[me.id] || 0), season ? `${season.pts[me.id] || 0} in the championship` : 'this weekend']);
  $('brInfo').innerHTML = info.map(([k, v, n]) => `<div><small>${k}</small><b>${v}</b><span>${n}</span></div>`).join('');
  brTyre = recTyreFor(s);
  $('brTyres').innerHTML = COMPS.map((c, i) => `<button data-k="${i}">${i === brTyre ? '<em>RECOMMENDED</em>' : ''}<div class="ring" style="border-color:${c.col}">${c.l}</div><b>${c.n.toUpperCase()}</b>`
    + `<small>GRIP</small><div class="bar"><i style="width:${Math.round((c.g - 0.8) / 0.25 * 100)}%"></i></div>`
    + `<small>DURABILITY</small><div class="bar"><i style="width:${Math.round(Math.min(1, 0.6 / c.rate) * 100)}%"></i></div><p>${TYRE_NOTES[i]}</p></button>`).join('');
  [...$('brTyres').children].forEach(b => b.onclick = () => { brTyre = +b.dataset.k; if (player) player.tyre.comp = brTyre; briefStep(1); });
  // car setup: free in practice, locked by parc fermé once qualifying has started
  const locked = wk.full && !S.timed;
  $('brSetup').innerHTML = `<b>CAR SETUP${locked ? ' · LOCKED (PARC FERMÉ)' : ''}</b><div id="brSu"></div>`;
  sliders($('brSu'), SETUP, opts.su, saveOpts, locked);
  show('results', false); show('hud', false); show('pause', false); show('brief', true);
  if (player) player.tyre.comp = brTyre;                       // the car in the garage wears the tyre you pick
  briefStep(0);
}
function briefStep(k) {
  const first = brStep !== k || k === 0;
  brStep = k;
  $('brInfo').classList.toggle('hidden', k !== 0); $('brFormat').classList.toggle('hidden', k !== 0);
  $('brTyres').classList.toggle('hidden', k !== 1); $('brSetup').classList.toggle('hidden', k !== 1);
  [...$('brTyres').children].forEach(b => b.classList.toggle('on', +b.dataset.k === brTyre));
  $('brNext').textContent = k ? 'GO TO TRACK ›' : 'TYRES & SETUP ›';
  $('brBack').textContent = k ? '‹ BACK' : 'MENU';
  if (first) { const c = $('brCard'); c.classList.remove('slide'); void c.offsetWidth; c.classList.add('slide'); }
}
$('brNext').onclick = () => {
  if (brStep === 0) return briefStep(1);
  opts.tyre = brTyre; saveOpts(); show('brief', false); startSession();
};
$('brBack').onclick = () => { if (brStep === 1) briefStep(0); else { show('brief', false); toMenu(); } };
addEventListener('keydown', e => { if (e.code === 'Enter' && !$('brief').classList.contains('hidden')) $('brNext').click(); });

const LAPS = [3, 5, 10, 15, 25, 50, 0];        // 0 = full Grand Prix distance (305 km)
const fullLaps = ti => Math.ceil(305000 / TRACK_INFO[ti].len);
const raceLaps = () => opts.laps || fullLaps(opts.track);
const sprintLaps = () => opts.laps ? Math.max(1, Math.round(opts.laps / 3)) : Math.ceil(100000 / TRACK_INFO[opts.track].len);   // a real sprint is 100 km
function setTrack(k) { loadTrack(k); buildWorld(); mmPath = null; }
// Outline and length of each circuit for the menu cards (without building its world).
const TRACK_INFO = TRACKS.map(t => {
  const curve = new THREE.CatmullRomCurve3(t.cp.map(q => new THREE.Vector3(q[0] * TRACK_SCALE, 0, q[1] * TRACK_SCALE)), true, 'centripetal');
  return { len: curve.getLength(), pts: curve.getSpacedPoints(120).map(v => [v.x, v.z]) };
});
const menu = initMenu({
  opts, TUNE0, applyPicture, record: name => ghost.record(name), fmt,
  art: { has: () => !!ls('gp-art'), set: async url => { await setCarArt(url); ls('gp-art', url); if (url && ls('gp-art') !== url) throw new Error('full'); } },
  gear: { get: k => ls('gp-art-' + k), set: async (k, url) => { await setGearArt(k, url); ls('gp-art-' + k, url); if (url && ls('gp-art-' + k) !== url) throw new Error('full'); } },
  account: { logout: () => { account.logout(); askLogin(); } }, PATTERNS, TEAMS, TRACKS, TRACK_INFO, COMPS, DIFFS, WEATHERS, ASSISTS, LAPS, fullLaps, CAMS, DRIVERS, saveOpts,
  setTrack, buildGrid, setWeather, showTyre: () => { if (player) player.tyre.comp = opts.tyre; }, start: startSeason,
  setDim: on => { menuDim = on; }, setSide: on => { menuSide = on; },
  duel: DUEL_SERVER ? { get d() { return duel; }, cleanCode, open: openDuel, leave: leaveDuel, start: startDuel, hi: sayHi, link: () => `${location.origin}${location.pathname}?duel=${duel.net.code}`,
    set(k, v) { duel.setup[k] = v; sayHi(); } } : null,
  startTilt: () => tilt.start(), applyOptions: () => { applyGfx(); applyTouch(); muted = !opts.sound; camMode = opts.cam; },
});
$('againBtn').onclick = nextSession;
$('podBtn').onclick = endPodium;
$('endBtn').onclick = () => { setPaused(false); if (timed() && state === 'race') endSession(); };
$('menuBtn').onclick = toMenu; $('quitBtn').onclick = toMenu; $('resumeBtn').onclick = () => setPaused(false);

// ───────────────────────── camera ─────────────────────────
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
let shakeT = 0;
let menuSide = false;                              // My car: the car stands to the right of the panel
function updateCamera(dt) {
  const sideOn = menuSide && state === 'menu' && !intro.active;
  if (sideOn) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.24, 0, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
  if (window.__freeCam) return;                        // tests point the camera themselves
  if (replay) { replayCamera(); return; }
  if (garageView && player && !$('brief').classList.contains('hidden')) {   // the car in its box, seen from the pit lane
    const p = player, fx = Math.sin(p.th), fz = Math.cos(p.th), rx = Math.cos(p.th), rz = -Math.sin(p.th), sd = -PIT.side;
    const t = performance.now() / 9000;
    camera.position.set(p.x + fx * (6.5 + Math.sin(t) * 1.5) + rx * sd * 5.5, 2.1, p.z + fz * (6.5 + Math.sin(t) * 1.5) + rz * sd * 5.5);
    camera.lookAt(p.x - rx * sd * 1.2, 0.9, p.z - rz * sd * 1.2);
    sky.position.copy(camera.position); sun.target.position.set(p.x, 0, p.z); sun.position.set(p.x + SUN_OFF.x, SUN_OFF.y, p.z + SUN_OFF.z);
    return;
  }
  const p = player;
  // the cockpit camera sits where the player's own helmet is, so hide that driver while driving on it
  if (p && p.drv3d) p.drv3d.visible = camMode !== 2 || state === 'menu' || state === 'podium';
  if (state === 'parc' && parc) { parcCamera(camera); sky.position.copy(camera.position); return; }
  if (state === 'podium') {
    podium.camera(camera); sky.position.copy(camera.position);
    sun.target.position.set(podiumAt.x, 0, podiumAt.z); sun.position.set(podiumAt.x + SUN_OFF.x, SUN_OFF.y, podiumAt.z + SUN_OFF.z);
    return;
  }
  if (state === 'menu' && intro.active) intro.camera(camera, p);
  else if (state === 'menu') {
    const a = menuT * 0.25 + p.th + 2.4, r = menuDim ? 13 : 9.5;
    camera.position.set(p.x + Math.sin(a) * r, 2.3 + Math.sin(menuT * 0.2) * 0.4, p.z + Math.cos(a) * r);
    camera.fov = 42; camera.updateProjectionMatrix();
    camera.lookAt(p.x, -1.5, p.z);
  } else {
    const onboard = camMode === 2 || camMode === 3 || camMode === 5;
    // in a crash the outside cameras follow the way the car is travelling, so you see it spin
    const spinning = p.crash && !onboard, camTo = !spinning ? p.th : !p.crash.done && Math.hypot(p.vx, p.vz) > 4 ? Math.atan2(p.vx, p.vz) : camTh;
    camTh += wrapPi(camTo - camTh) * Math.min(1, (onboard ? 30 : camMode === 6 ? 3 : 6.5) * dt);
    const fx = Math.sin(camTh), fz = Math.cos(camTh), sp = clamp(Math.abs(p.v) / VMAX, 0, 1.1);
    let fov = 60 + 17 * sp + (p.boost ? 4 : 0);
    const back = keys.KeyB && camMode !== 4 && !(p.pit && p.pit.ph === 'box');
    if (back) {                                           // look behind
      camPos.set(p.x + fx * (onboard ? 0.4 : 7.5), onboard ? 1.25 : 2.6, p.z + fz * (onboard ? 0.4 : 7.5)); look.set(p.x - fx * 25, 0.8, p.z - fz * 25); fov = 62;
    } else if (p.pit && p.pit.ph === 'box' && camMode !== 4) {
      const lx = Math.cos(camTh), lz = -Math.sin(camTh), side = -PIT.side;   // towards the track
      camPos.set(p.x + fx * 7 + lx * side * 3.6, 3.4, p.z + fz * 7 + lz * side * 3.6); look.set(p.x - fx * 0.5 - lx * side * 2.5, 1.5, p.z - fz * 0.5 - lz * side * 2.5); fov = 58;
    } else if (camMode === 2) { camPos.set(p.x - fx * 0.32, 1.1, p.z - fz * 0.32); look.set(p.x + fx * 30, 0.55, p.z + fz * 30); }
    else if (camMode === 3) { camPos.set(p.x - fx * 1.3, 1.62, p.z - fz * 1.3); look.set(p.x + fx * 30, 1.0, p.z + fz * 30); fov = 64 + 10 * sp; }
    else if (camMode === 5) { camPos.set(p.x + fx * 2.0, 0.78, p.z + fz * 2.0); look.set(p.x + fx * 30, 0.5, p.z + fz * 30); fov = 72 + 10 * sp; }
    else if (camMode === 6) { camPos.set(p.x - fx * 16, 21, p.z - fz * 16); look.set(p.x + fx * 12, 0, p.z + fz * 12); fov = 52; }
    else if (camMode === 4) {
      // TV: fixed trackside cameras every ~180 m; zoom keeps the car a similar size on screen
      const j = (Math.floor((p.ti + 22) / 60) * 60) % N, side = Math.floor(j / 60) % 2 ? 1 : -1, off = HW + WALL + 3;
      camPos.set(PX[j] + LX[j] * side * off, 6.5, PZ[j] + LZ[j] * side * off); look.set(p.x, 0.8, p.z);
      fov = clamp(2 * Math.atan(9 / camPos.distanceTo(look)) * 180 / Math.PI, 8, 55);
      camera.fov = fov;
    } else {
      const back = camMode ? 13 : 8.2, up = camMode ? 4.6 : 2.7;
      camPos.set(p.x - fx * (back + sp * 1.2), up, p.z - fz * (back + sp * 1.2)); look.set(p.x + fx * 7, 1.0, p.z + fz * 7);
    }
    // a little shake at speed and a lot more on the kerbs (not for the TV cameras)
    if (camMode !== 4 && camMode !== 6 && !paused) {
      const kerb = Math.abs(p.d) > HW - 0.3 && Math.abs(p.d) < HW + KERB + 0.3 && !p.pit;
      const amp = (sp * sp * 0.012 + (kerb ? 0.05 * sp : 0)) * (onboard ? 0.6 : 1);
      shakeT += dt;
      void amp;                                          // (no camera shake: the view stays steady at any speed)
    }
    camera.position.copy(camPos); camera.lookAt(look);
    camera.fov += (fov - camera.fov) * Math.min(1, 5 * dt); camera.updateProjectionMatrix();
  }
  sky.position.copy(camera.position);
  sun.target.position.set(p.x, 0, p.z); sun.position.set(p.x + SUN_OFF.x, SUN_OFF.y, p.z + SUN_OFF.z);
}

// ───────────────────────── main loop ─────────────────────────
function step(dt) {
  intro.update(dt);
  if (trackside && player) { marshalFlag = trackside.update(dt, { cars, sc, player, race: state === 'race' && !timed(), racing: state === 'race' && raceT > 8, lineFlag: lineFlag() }); if (state === 'race' && !paused) carFlags(dt); }
  if (state === 'menu') { menuT += dt; return; }
  if (state === 'podium') { podium.update(dt); return; }
  if (state === 'parc') { parc.t += dt; if (parc.t > 7) endParc(); return; }
  if (paused) return;
  if (red) { updateRed(dt); return; }
  const p = player;
  if (state === 'formation') { updateFormation(dt); for (const c of cars) place(c, dt); return; }
  if (state === 'countdown') {
    cdT = duel ? (duel.startAt ? (duel.net.now() - duel.startAt) / 1000 : -1) : cdT + dt;
    const thrNow = !!(keys.KeyW || keys.ArrowUp);
    if (cdT < goAt) {
      setLights(clamp(Math.floor(cdT), 0, 5));
      // a fresh press of the gas once all five lights are on is a jump start (holding it from before is just revving)
      if (cdT >= 5 && thrNow && !p.thrCd && !timed()) p.jumped = true;
    }
    p.thrCd = thrNow;
    if (cdT >= goAt) { setLights(0); buzz(60);
      if (p.jumped) { p.jumped = false; penalise(5, 'JUMP START'); }
      p.react = thrNow ? 0 : -1; setTimeout(() => { if (state !== 'countdown') $('lights').classList.remove('show'); }, 1600); state = 'race'; raceT = 0; showMsg('GO!', 1.1, false, 'Lights out! Go, go, go!'); rr.startPos = order().indexOf(p) + 1; rr.pos = rr.startPos; order().forEach((c, i) => { c.startPos = i + 1; }); rr.start = false; }
    if (!watch) updatePlayer(p, dt, false);
  } else {
    raceT = duel && duel.net ? Math.max(raceT, (duel.net.now() - duel.startAt) / 1000 - goAt) : raceT + dt;      // a duel runs on the shared clock
    if (state === 'race') recFrame(dt);
    if (duel) duelStep();
    if (p.react === -1 && (keys.KeyW || keys.ArrowUp)) {           // reaction time off the line
      p.react = raceT; const r = raceT.toFixed(2);
      say('react', [['ENG', raceT < 0.35 ? `Great launch! Reaction ${r}.` : raceT < 0.7 ? `Reaction ${r}, good start.` : `Slow getaway, reaction ${r}.`]], { prio: 2, cool: 0 });
    }
    const T = timed();
    if (!watch) { if (p.pit) updatePit(p, dt); else updatePlayer(p, dt, state === 'race' && !p.dnf && !p.crashed); }
    for (const c of cars) if (!c.isPlayer && !(c.gone && c.qOut)) { if (c.pit) updatePit(c, dt); else updateAI(c, dt); }
    if (!watch && !p.pit) collide(p);
    if (watch) { p.ti = idx(p.prog); p.vx = Math.sin(p.th) * p.v; p.vz = Math.cos(p.th) * p.v; if (hudT <= 0) $('watchName').innerHTML = `<i style="background:${p.css}"></i>P${order().indexOf(p) + 1} · ${p.driver.last.toUpperCase()}`;
      if (state === 'race') { const run = cars.filter(c => !c.dnf && !c.isSC), l = run.filter(c => c.finished); if (p.gone) watchCar(1); if (l.length && (l.length === run.length || raceT > Math.min(...l.map(c => c.finishT)) + 45)) endSession(); } }
    if (sc) updateSC(dt);
    if (vsc) updateVSC(dt);
    updateDebris(dt); updateParts(dt);
    if (player.cool && state === 'race') updateCoolDown(dt);
    if (!T && state === 'race' && raceT > scAt) {   // the safety car comes out for a car that crashed out
      scAt = Infinity;
      const pool = cars.filter(c => !c.isPlayer && !c.pit && !c.dnf && !c.finished);
      const v = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      if (v) retire(v, 'ACCIDENT');
      const r = Math.random(); if (v && r < 0.2) redFlag(v.name); else if (r < 0.65) deploySC(); else deployVSC();
    }
    for (const c of cars) updateAids(c);
    for (const c of cars) {
      if (!T && state === 'race' && !c.dnf && !c.pit && c.prog >= c.failAt) retire(c, FAILURES[Math.floor(Math.random() * FAILURES.length)]);
      wearTyres(c, dt); tyreHeat(c, dt); if (!c.isSC) (c.used || (c.used = new Set())).add(c.tyre.comp);
      // pit entry: the car is taken over as it passes the pit entry point with a stop requested
      const s = relS(c.prog);
      if (c.isPlayer && !c.pit && !c.finished && !c.dnf && state === 'race' && c.v > 1 && inPitEntry(c)) enterPit(c, c.wantPit ? c.pitReq : null);
      else if ((!T || c.isPlayer) && !c.net && !c.pit && !c.finished && !c.dnf && c.sRel < PIT.auto && s >= PIT.auto && s < PIT.auto + 20 && (T || c.prog + 120 < sessLaps * N)) {
        if (!c.isPlayer && !c.wantPit) { const k = aiPitChoice(c); if (k >= 0) { c.wantPit = true; c.pitReq = k; } }
        if (c.wantPit && c.pitReq >= 0) enterPit(c, c.pitReq);
      }
      c.sRel = s;
    }
    if (!watch && !T && state === 'race' && !p.pit && !p.finished && !p.dnf) {
      // track limits: three warnings, then 5 s for every further offence
      if (Math.abs(p.d) > HW + KERB + 1.2 && !inPitEntry(p)) {   // the whole car past the kerb
        if (p.tlCool <= 0) {
          p.tl++;
          if (p.tl < 5) showMsg(`TRACK LIMITS · WARNING ${p.tl}`, 1.6, true, `Track limits, that's warning number ${p.tl}.`);
          else if (p.tl === 5) fia('RACE CONTROL', `BLACK AND WHITE FLAG FOR ${fiaWho(p)} · TRACK LIMITS`), showMsg('BLACK & WHITE FLAG · TRACK LIMITS', 2, true, 'Black and white flag for track limits. One more and it is a penalty.');
          if (p.tl === 4) say('tl2', [['ENG', "Careful with track limits, that's four warnings."]], { prio: 2, cool: 999 });
          if (p.tl === 5) say('tl3', [['ENG', 'Black and white flag. One more and we get a penalty.']], { prio: 2, cool: 999 });
          if (p.tl > 5) penalise(5, 'TRACK LIMITS');           // (the first five are only warnings)
        }
        p.tlCool = 1;
      } else p.tlCool -= dt;
      if (!p.boxWarned && !p.wantPit && (p.tyre.wear > 0.8 || (wx.wet > 0.4 && !rainTyre(p.tyre.comp)) || (wx.wet > 0.85 && p.tyre.comp === INTER && wx.target > 0.75) || (wx.wet < 0.2 && rainTyre(p.tyre.comp) && wx.target < 0.5))) {
        p.boxWarned = true; showMsg('BOX BOX', 2.2, true);
        say('boxbox', [['ENG', wx.wet > 0.4 && !rainTyre(p.tyre.comp) ? `The track is wet. Box, box for ${wetTyre() === WET ? 'full wets' : 'inters'}.` : wx.wet > 0.85 && p.tyre.comp === INTER ? 'Too much water for the inters. Box, box for full wets.' : rainTyre(p.tyre.comp) && wx.wet < 0.2 ? 'Track is drying. Box, box for slicks.' : 'Box, box. Box, box. The tyres are finished.'], ['DRV', 'Copy.']], { prio: 3, cool: 40 });
      }
    }
    if (!T) for (const c of cars) if (!c.finished && !c.net && c.prog >= sessLaps * N) { c.finished = true; c.finishT = raceT; }
    let crossed = false;
    for (const c of cars) { if (c.qOut && !c.isPlayer) continue; if (!c.isSC && !c.gone) sectorCheck(c); const x = lapCheck(c); if (c.isPlayer) crossed = x; }
    if (state === 'race' && T) {
      if (p.lapCount >= 0) ghost.log(raceT - p.lapT, p); if (p.pit) p.pitLap = true;
      if (Math.abs(p.d) > HW + KERB + 1.2 && !inPitEntry(p) && p.valid && p.lapCount >= 0) { p.valid = false; fia('RACE CONTROL', `${fiaWho(p)} · LAP TIME DELETED · TRACK LIMITS`); showMsg('LAP INVALID · TRACK LIMITS', 1.8, true, 'That lap is deleted, track limits. Finish it and go again.'); }
      if (crossed && p.lapCount >= 1) {
        showMsg(p.last ? fmt(p.last) + (p.record ? ' · NEW LAP RECORD' : p.last === p.best ? ' · BEST' : '') : 'LAP DELETED', 2, !p.last);
        const pos = order().indexOf(p) + 1;
        say('lap', p.last && sess === 'trial' ? [['ENG', p.record ? `${fmt(p.last)}. That is a new lap record!` : p.last === p.best ? `${fmt(p.last)}, your best today.` : `${fmt(p.last)}. Go again.`]] : p.last ? [['ENG', `That's P${pos}, ${fmt(p.last)}.${pos === 1 ? ' Top of the times!' : ''}`]] : [['ENG', 'Lap deleted, track limits. Go again.']], { prio: 1, cool: 3 });
      }
      if (flag && (crossed || raceT > sessDur + 150)) endSession();
      else if (!flag && raceT >= sessDur) { flag = true; if (p.lapCount < 0 || Math.abs(p.v) < 3) endSession(); else showMsg('CHEQUERED FLAG · FINISH YOUR LAP', 2.6, false, qs && qs.seg < 3 ? `Chequered flag for Q${qs.seg}. Finish this lap, it still counts.` : 'Chequered flag. Finish this lap, it still counts.'); }
    } else if (!watch && state === 'race' && crossed) {
      if (p.finished && !p.cool) startCoolDown();
      else if (p.cool) {}
      else if (p.lapCount >= 1) { showMsg(p.lapCount === sessLaps - 1 ? 'FINAL LAP' : `LAP ${p.lapCount + 1}`, 1.6, false, p.lapCount === sessLaps - 1 ? 'Final lap! Bring it home.' : null); lapRadio(); }
    }
    if (state === 'race' && !T) raceRadio(dt);
    if (state === 'race' && !T && raceT > nextIncident) aiIncident();
    if (state === 'race' && msgTimer <= 0 && p.v > 6 && Math.sin(p.th) * TX[p.ti] + Math.cos(p.th) * TZ[p.ti] < -0.4) showMsg('WRONG WAY', 3, true, "You're going the wrong way! Turn around.");
  }
  for (const c of cars) place(c, dt);
}
// ───────────────────────── car details ─────────────────────────
// Every car: a rear light (flashes while harvesting under braking, in the wet and on the pit limiter), front brake discs
// that glow when used hard, flames from the exhaust on shifts and lift-off, wheelspin smoke off the line, and tyre
// marks left on the road by lock-ups and spins. Geometry is shared; marks are one instanced mesh that reuses the oldest.
const litMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.1) }), dimMat = new THREE.MeshBasicMaterial({ color: 0x3a0606 });
const lightGeo = new THREE.BoxGeometry(0.13, 0.2, 0.04), discGeo = new THREE.RingGeometry(0.07, 0.155, 20);
const SKIDS = PHONE ? 350 : 900, skidGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const skids = new THREE.InstancedMesh(skidGeo, new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), SKIDS);
skids.count = 0; skids.frustumCulled = false; scene.add(skids);
let skidN = 0; const skM = new THREE.Object3D();
function clearSkids() { skids.count = 0; skidN = 0; }
function layMarks(c) {                                    // from where each wheel was to where it is now
  const f0 = Math.sin(c.th), f1 = Math.cos(c.th), was = c.skid, now = [];
  for (const [sd, fw] of [[0.8, 1.75], [-0.8, 1.75], [0.78, -1.85], [-0.78, -1.85]]) now.push([c.x + f0 * fw + f1 * sd, c.z + f1 * fw - f0 * sd]);
  if (!was) { c.skid = now; return; }
  if (Math.hypot(now[0][0] - was[0][0], now[0][1] - was[0][1]) + Math.hypot(now[3][0] - was[3][0], now[3][1] - was[3][1]) < 0.9) return;
  c.skid = now;
  for (let k = 0; k < 4; k++) {
    if (c.lock && !c.crash && k > 1) break;                 // a lock-up is the fronts only
    const [x0, z0] = was[k], [x1, z1] = now[k], l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.05 || l > 6) continue;
    skM.position.set((x0 + x1) / 2, 0.052, (z0 + z1) / 2); skM.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0); skM.scale.set(0.26, 1, l + 0.1); skM.updateMatrix();
    skids.setMatrixAt(skidN % SKIDS, skM.matrix); skidN++;
  }
  skids.count = Math.min(SKIDS, skidN); skids.instanceMatrix.needsUpdate = true;
}
function carDetails(c, dt) {
  if (c.isSC) return;
  const dist = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
  if (c.detailOn !== c.mesh) {                             // (again when the detailed model replaces the built-in one)
    c.detailOn = c.mesh; c.discMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.3, 0.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    c.rear = new THREE.Mesh(lightGeo, dimMat); c.rear.position.set(0, 0.42, -2.79); c.body.add(c.rear); c.discs = [];
    for (const w of c.wheels) if (w.front) { const m = new THREE.Mesh(discGeo, c.discMat); m.rotation.y = Math.PI / 2; m.position.x = Math.sign(w.pivot.position.x) * 0.185; m.visible = false; w.pivot.add(m); c.discs.push(m); }
  }
  const harvest = c.acc < -8, on = !c.dnf && (harvest || wx.wet > 0.25 || c.pit) && performance.now() % 250 < 140;
  c.rear.material = on ? litMat : dimMat;
  const hot = (c.heat || 0) > 0.08 && dist < 70;
  for (const m of c.discs) m.visible = hot; if (hot) c.discMat.opacity = Math.min(0.95, c.heat * 1.1);
  const k = c.crash && !c.crash.done ? c.crash : null, road = Math.abs(c.d) < HW + KERB && !c.pit;
  if ((k && k.y < 0.05 || c.lock) && road && c.v > 4) layMarks(c); else c.skid = null;
  if (dist > 110) return;
  const f0 = Math.sin(c.th), f1 = Math.cos(c.th), r = () => Math.random() - 0.5;
  if (k && k.y < 0.1 && c.v > 5 && wx.wet < 0.4) for (let e = 0; e < 2; e++)         // tyre smoke in a spin
    fx.emit(false, c.x + r() * 3, 0.3, c.z + r() * 3, k.vx * 0.25 + r() * 2, 0.8 + Math.random(), k.vz * 0.25 + r() * 2, 1.5, 0.6, 3.8, 0.9, 0.9, 0.92, 0.3, 1.6, -0.4);
  if (state === 'race' && !timed() && raceT < 3.5 && c.v > 0.5 && c.v < 22 && c.acc > 4 && wx.wet < 0.4 && Math.random() < dt * 40) for (const sd of [1, -1])   // off the line
    fx.emit(false, c.x - f0 * 1.9 + f1 * sd * 0.8, 0.25, c.z - f1 * 1.9 - f0 * sd * 0.8, -f0 * 2 + r(), 0.7 + Math.random(), -f1 * 2 + r(), 1.3, 0.5, 2.8, 0.92, 0.92, 0.94, 0.26, 1.6, -0.3);
  // exhaust flames: a shift up, or coming off the power at speed
  const gear = Math.floor(clamp(Math.abs(c.v) / (VMAX + 8), 0, 0.999) * 8), power = c.acc > -3;
  if (!k && !c.dnf && c.v > 20 && dist < 60 && c.gearWas !== undefined && (gear < c.gearWas && Math.random() < 0.7 || gear > c.gearWas && Math.random() < 0.35 || c.powWas && !power)) c.flame = 0.12;
  c.gearWas = gear; c.powWas = power;
  if (c.flame > 0) { c.flame -= dt; for (let e = 0; e < 3; e++)
    fx.emit(true, c.x - f0 * (2.75 + e * 0.12), 0.6, c.z - f1 * (2.75 + e * 0.12), f0 * c.v * 0.93 + r(), 0.3 + Math.random() * 0.5, f1 * c.v * 0.93 + r(), 0.09, 0.26, 0.08, 5, 1.7 + e * 0.4, 0.4 + e * 0.6, 0.9, 1, 0); }
}
// Spray, smoke, dust and sparks for every car near the camera, and the radial blur at speed.
function updateEffects(dt) {
  if (dt > 0 && state !== 'menu' && state !== 'podium') for (const c of cars) if (!c.gone) carDetails(c, dt);
  if (dt > 0 && state !== 'menu') for (const c of cars) {
    const ad = Math.abs(c.d);
    fx.forCar(c, { wet: wx.wet, lock: c.lock, offTrack: !c.pit && ad > HW + KERB + 0.2, kerb: !c.pit && ad > HW - 0.4 && ad < HW + KERB,
      ground: ad > HW + 6 ? [0.78, 0.68, 0.5] : groundRGB, dist: Math.hypot(c.x - camera.position.x, c.z - camera.position.z) }, dt);
  }
  if (dt > 0 && (state === 'race' || state === 'finished')) for (const c of cars) {
    if (c.dnf && !c.gone && c.crash && raceT - c.dnfT < 12 && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 160) {   // a wreck smokes, and after a hard one it burns for a moment
      const q = () => Math.random() - 0.5, f0 = Math.sin(c.th), f1 = Math.cos(c.th), y = 0.6 + (c.crash.y || 0);
      if (Math.random() < dt * 22) fx.emit(false, c.x - f0 * 1.4 + q(), y, c.z - f1 * 1.4 + q(), q() * 1.5, 1.6 + Math.random() * 1.5, q() * 1.5, 2.4, 0.5, 3.6, 0.16, 0.16, 0.17, 0.42, 0.8, -0.5);
      if (c.lost && raceT - c.dnfT < 6 && Math.random() < dt * 40) fx.emit(true, c.x - f0 * 1.6 + q(), y, c.z - f1 * 1.6 + q(), q(), 1.5 + Math.random() * 1.5, q(), 0.45, 0.7, 0.15, 4, 1.3, 0.25, 0.8, 1, -1);
    }
    const fl = Math.max(c.dmg.floor, c.dmg.rw), fw = c.dmg.fw;
    if (Math.abs(c.v) < 5 || Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 120) continue;
    const f0 = Math.sin(c.th), f1 = Math.cos(c.th);
    if (fl > 0.55 && Math.random() < dt * 30 * fl) fx.emit(false, c.x - f0 * 2.3, 0.7, c.z - f1 * 2.3, f0 * c.v * 0.3, 0.6, f1 * c.v * 0.3, 1.6, 0.4, 2.6, 0.32, 0.32, 0.34, 0.3, 1.5, -0.3);
    if (fw > 0.6 && c.v > 20 && Math.random() < dt * 14) fx.emit(true, c.x + f0 * 2.6, 0.05, c.z + f1 * 2.6, f0 * c.v * 0.7 + (Math.random() - 0.5) * 4, 1 + Math.random() * 2, f1 * c.v * 0.7 + (Math.random() - 0.5) * 4, 0.25, 0.12, 0.04, 6, 3.2, 1, 1, 3, 9);
  }
  for (let i = crewsOut.length - 1; i >= 0; i--) {
    const o = crewsOut[i]; o.el += dt; o.crew.update(o.el, o.total, o.slow);
    if (o.el > o.total + 2.6) { scene.remove(o.crew.group); crewsOut.splice(i, 1); }
  }
  fx.update(dt, camera, renderer);
  const sp = player && state !== 'menu' ? Math.abs(player.v) / VMAX : 0;
  const target = camMode === 4 ? 0 : Math.max(0, sp - 0.5) * 1.6 + (player?.boost ? 0.35 : 0);
  const G = post.grade.uniforms.blur; G.value += (target - G.value) * Math.min(1, 4 * dt);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'loading') return;
  readPad(); if (duel?.net && duel.phase === 'race') sendCar(now);
  const sub = dt > 0.02 ? 2 : 1;
  for (const c of cars) showTyres(c);
  ghost.show(player ? raceT - player.lapT : 0, opts.ghost !== false && state === 'race' && !replay && !watch && timed() && player.lapCount >= 0);
  if (replay) updateReplay(dt); else if (!garageView) for (let i = 0; i < sub; i++) step(dt / sub);
  if (replay) updateAudio(0, 0);
  else if (state !== 'menu' && state !== 'podium') { updateHUD(dt); updateMyBox(now / 1000); } else updateAudio(0, 0);
  radio.update(dt, paused);
  if (!paused) fireworks(dt);
  updateCamera(dt);
  updateWeather(paused ? 0 : dt, state === 'race' || state === 'finished');
  if (lineMesh) lineMesh.visible = opts.assist.line && state !== 'menu' && !watch;
  updateEffects(paused ? 0 : dt);
  post.render();
  if (!bootT) { bootT = now; boot('first frame drawn'); } else if (now - bootT > bootN * 1000 && !document.hidden) { boot(`running ${bootN}s (${state} · ${TRACK.name}${state === 'race' ? ' · ' + sess : ''})`); bootN += 5; }
}
let bootT = 0, bootN = 5;

opts.track = clamp(opts.track | 0, 0, TRACKS.length - 1); opts.team = clamp(opts.team | 0, 0, TEAMS.length - 1);
boot('game code loaded'); loadTrack(opts.track); boot('track built'); buildWorld(); boot('world built');
show('loading', false); toMenu(); boot('menu shown');
// opening titles over the grid (any key skips); ?nointro leaves them out
const intro = makeIntro();
const invited = DUEL_SERVER && cleanCode(Q.get('duel'));                  // opened from a friend's link: straight to the duel page
// nobody gets past the log-in page without an account (src/account.js); after it, the titles or the friend's duel
const account = makeAccount({ onUser: name => { $('whoName').textContent = name; } });
const askLogin = why => { show('menu', false); account.ask(() => show('menu', true), why); };
show('menu', false);
account.enter(() => {
  if (invited) { show('menu', true); menu.duel(true, '', invited); history.replaceState(null, '', location.pathname); }
  else if (!Q.has('nointro')) intro.start(() => show('menu', true)); else show('menu', true);
}, () => { ended = true; });
let ended = false;                                                        // the server no longer knows this log-in: ask again, but never in the middle of a race
setInterval(() => { if (ended && state === 'menu' && !intro.active) { ended = false; askLogin('Please log in again.'); } }, 500);
// Car models stream in behind the menu; each team's cars switch from the built-in design as its model arrives.
function onModel(team, done, total) {
  boot(`car model ${team.id} ${team.glb ? 'loaded' : 'failed'} (${done}/${total})`);
  if (done >= total && !ONE_MODEL) ls('gp-loadfail', null);   // a full load of every car clears any earlier failure
  const swap = sc && sc.car.team === team ? [...cars, sc.car] : cars;
  for (const c of swap) if (team.glb && (c.own ? team.id === 'audi' : c.team === team)) {
    scene.remove(c.mesh);
    const built = buildCar(c.team, c.driver, c.own);
    c.mesh = built.group; c.body = built.body; c.wheels = built.wheels; c.wings = built.wings; c.wst = undefined; c.drv3d = built.driver; c.sw = built.steerWheel;
    scene.add(c.mesh); place(c, 0);
  }
  const n = $('modelsNote'); n.textContent = `Loading car models ${done}/${total}`; n.classList.toggle('hidden', done >= total);
  if (done >= total && ONE_MODEL) lowMemNote();
}
// Low-memory mode is never silent: the menu says so and one tap tries every model again.
function lowMemNote() {
  const n = $('modelsNote');
  n.innerHTML = 'Low-memory mode: only your car is detailed. <u>Load every car</u>';
  n.style.pointerEvents = 'auto'; n.style.cursor = 'pointer';
  n.onclick = () => { ls('gp-loadfail', null); location.replace(location.pathname + '?allcars'); };
  n.classList.toggle('hidden', state !== 'menu');
}
// On phones only the player's own team gets its detailed model; the rest keep the built-in design.
// The steering wheel model comes first (every car shares it); phones wait for it, to keep the memory peak low.
boot('loading steering wheel');
const wheelLoad = loadSteeringWheel(PHONE, CAR_TEX[0]).then(() => boot('steering wheel loaded'));
(PHONE ? wheelLoad : Promise.resolve()).then(() => {
  boot(ONE_MODEL ? 'loading own car model only' : 'loading all car models'); loadTeamModels(onModel, TEAMS[opts.team], [SC_TEAM], ONE_MODEL, PHONE, CAR_TEX);
});
requestAnimationFrame(frame);
// your own picture for My car, kept in this browser only
if (ls('gp-art')) setCarArt(ls('gp-art')).then(() => { if (opts.my.on && opts.my.art && state === 'menu') buildGrid(); }, () => ls('gp-art', null));
for (const k of ['helmet', 'suit']) if (ls('gp-art-' + k)) setGearArt(k, ls('gp-art-' + k)).then(() => { if (opts.my.on && state === 'menu') buildGrid(); }, () => ls('gp-art-' + k, null));

// small hook so the game can be driven from automated tests
window.__gp = { ghost, get duel() { return duel; }, step: dt => step(dt), startWeekend, startCrash, crashOut, spinOut, place, get wheelIn() { return wheelIn; }, get watch() { return watch; }, watchCar, TRACKS, startReplay, endReplay, aiIncident, updateEffects, skids, get parts() { return parts; }, initAudio, makePlan, rejoin, stratLap, get rr() { return rr; }, get vsc() { return vsc; }, deployVSC, lapped, needsSecond, startCoolDown, temps, tempGrip, get secBest() { return secBest; }, get form() { return form; }, endFormation, get parc() { return parc; }, endParc, get qs() { return qs; }, knockOut, penalise, licence, get gridApplied() { return gridApplied; }, get KAP() { return KAP; }, redFlag, endRed, get red() { return red; }, setTrack, camera, retire, get trackside() { return trackside; }, trackPos, get drsZones() { return drsZones; }, get state() { return state; }, get player() { return player; }, get cars() { return cars; }, keys, opts, get sess() { return sess; }, get wk() { return wk; }, get raceT() { return raceT; }, get N() { return N; }, get DS() { return DS; }, get TRACK_LEN() { return TRACK_LEN; }, order, wx, get sc() { return sc; }, get season() { return season; }, deploySC, skipCountdown() { goAt = cdT = 0; }, PIT, relS, COMPS, endSession, endPodium, addDamage, radio, setCam, get camMode() { return camMode; }, podium, startPodium, get engineVol() { return master ? master.gain.value : 0; } };
