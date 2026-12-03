import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TEAMS, buildCar, loadTeamModels, WHEEL_RADIUS } from './car.js';

// ───────────────────────── config ─────────────────────────
const CAR_LEN = 5.6;            // metres, nose to tail
const HW = 7;                   // track half-width
const KERB = 1.4;
const WALL = 11;                // run-off width from track edge to barrier
const VMAX = 92;                // m/s  (~330 km/h)
const NCARS = TEAMS.length;   // one car per team
const SKILLS = [0.985, 0.975, 0.965, 0.955, 0.945, 0.935, 0.925, 0.915, 0.905, 0.895];
const DIFFS = [{ n: 'Easy', k: 0.9 }, { n: 'Medium', k: 0.955 }, { n: 'Hard', k: 1.0 }];
const opts = { team: 0, track: 0, laps: 3, diff: 1, mode: 0 };
// A grand prix weekend: timed practice and qualifying, then a short sprint and the race (both gridded by qualifying).
const SESS = { practice: { name: 'PRACTICE', timed: 180 }, quali: { name: 'QUALIFYING', timed: 210 }, sprint: { name: 'SPRINT' }, race: { name: 'RACE' } };
const PTS = { sprint: [8, 7, 6, 5, 4, 3, 2, 1], race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] };

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ───────────────────────── renderer / scene ─────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9dcf0, 350, 2200);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 5000);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

scene.add(new THREE.HemisphereLight(0xdfeeff, 0x4a6a3a, 1.1));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Vector3(0.16, 0.42, 0.86) }, low: { value: new THREE.Vector3(0.79, 0.87, 0.95) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(low, top, pow(max(h, 0.0), 0.5)); gl_FragColor = vec4(c, 1.0); }',
}));
scene.add(sky);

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
  { name: 'Silverlake', ground: '#4f8a3c', trees: 520, leaf: 0.31, skyTop: [0.16, 0.42, 0.86], skyLow: [0.79, 0.87, 0.95], fog: 0xc9dcf0, sun: 0xfff2dc,
    cp: [[100, -200], [250, -200], [350, -200], [450, -140], [470, -20], [380, 60], [250, 30], [180, 110], [260, 220], [150, 300],
      [0, 240], [-80, 120], [-200, 90], [-260, 200], [-400, 220], [-480, 100], [-460, -100], [-350, -200], [-200, -200], [-50, -200]] },
  { name: 'Monte Verde', ground: '#3d7a37', trees: 900, leaf: 0.34, skyTop: [0.12, 0.38, 0.8], skyLow: [0.82, 0.9, 0.93], fog: 0xcfe3e6, sun: 0xfff6e6,
    cp: [[0, -250], [200, -250], [400, -250], [560, -200], [620, -60], [560, 80], [400, 130], [300, 90], [200, 150], [60, 130],
      [-80, 180], [-260, 160], [-420, 200], [-560, 120], [-620, -40], [-560, -190], [-400, -250], [-200, -250]] },
  { name: 'Harbour', ground: '#5c6a61', trees: 140, leaf: 0.28, skyTop: [0.1, 0.15, 0.4], skyLow: [0.98, 0.64, 0.44], fog: 0xe3ad8e, sun: 0xffc995,
    cp: [[0, -150], [120, -150], [220, -150], [290, -110], [300, -30], [240, 20], [150, 10], [100, 60], [130, 140], [220, 170], [250, 250], [180, 310],
      [80, 290], [20, 220], [-60, 200], [-120, 260], [-220, 270], [-290, 200], [-270, 110], [-190, 70], [-180, -10], [-250, -60], [-240, -130], [-140, -150]] },
  { name: 'Desert Ridge', ground: '#c7a16c', trees: 110, leaf: 0.2, skyTop: [0.2, 0.5, 0.92], skyLow: [0.96, 0.89, 0.76], fog: 0xead9b9, sun: 0xfff0d0,
    cp: [[0, -300], [200, -300], [380, -300], [480, -240], [480, -140], [400, -80], [250, -90], [120, -40], [100, 60], [180, 130], [340, 120], [460, 180],
      [480, 300], [380, 370], [200, 360], [0, 360], [-200, 360], [-380, 330], [-460, 230], [-400, 130], [-280, 120], [-200, 40], [-240, -60], [-360, -100],
      [-430, -200], [-360, -290], [-200, -300]] },
];
let TRACK = TRACKS[0], TRACK_LEN = 0, N = 0, DS = 3, PX, PZ, TX, TZ, LX, LZ, KAP;
function loadTrack(k) {
  TRACK = TRACKS[k];
  const curve = new THREE.CatmullRomCurve3(TRACK.cp.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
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
}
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
let world = null;
function buildWorld() {
  if (world) {
    scene.remove(world);
    world.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } });
  }
  world = new THREE.Group(); scene.add(world); startLights.length = 0;
  sky.material.uniforms.top.value.set(...TRACK.skyTop); sky.material.uniforms.low.value.set(...TRACK.skyLow);
  scene.fog.color.set(TRACK.fog); sun.color.set(TRACK.sun);
  const add = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = !!shadow; world.add(m); return m; };

  const grassTex = canvasTex(256, 256, (g, w, h) => noise(g, w, h, TRACK.ground, 26, 9000)); grassTex.repeat.set(400, 400);
  const grass = add(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, envMapIntensity: 0.2 }), true);
  grass.rotation.x = -Math.PI / 2;

  const tarTex = canvasTex(512, 512, (g, w, h) => {
    noise(g, w, h, '#3a3c41', 22, 30000);
    const gr = g.createLinearGradient(0, 0, w, 0); [[0, 0], [.2, 0], [.32, .22], [.44, 0], [.56, 0], [.68, .22], [.8, 0], [1, 0]].forEach(([o, a]) => gr.addColorStop(o, `rgba(12,12,15,${a})`)); g.fillStyle = gr; g.fillRect(0, 0, w, h);   // rubbered-in line
  });
  add(ribbon(-HW, HW, 0.03, 0.03, 12), new THREE.MeshStandardMaterial({ map: tarTex, roughness: 0.82, envMapIntensity: 0.35 }), true);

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

  const wallTex = canvasTex(256, 16, (g, w, h) => {
    ['#dcdcdc', '#c21a1a', '#dcdcdc', '#1d4fa3'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * h / 4, w, h / 4); });
  });
  wallTex.rotation = 0;
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    const w = add(ribbon(s * (HW + WALL), s * (HW + WALL), 0, 1.2, 16), wallMat, true);
    w.castShadow = true;
    const fence = add(ribbon(s * (HW + WALL + 0.1), s * (HW + WALL + 0.1), 1.2, 3.6, 2),
      new THREE.MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    fence.renderOrder = 2;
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
  for (let k = 0; k < 5; k++) {
    const m = new THREE.MeshStandardMaterial({ color: 0x220505, emissive: 0xff1a0d, emissiveIntensity: 0 });
    const bulb = add(new THREE.SphereGeometry(0.34, 16, 12), m);
    bulb.position.set(PX[0] + LX[0] * (k - 2) * 1.3 - TX[0] * 0.4, 7.2, PZ[0] + LZ[0] * (k - 2) * 1.3 - TZ[0] * 0.4);
    startLights.push(m);
  }

  // grandstands along the pit straight
  const crowd = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#2b2f38'; g.fillRect(0, 0, w, h);
    const cols = ['#e33', '#fff', '#fc3', '#39f', '#eee', '#f80', '#3c6', '#d9d9d9'];
    for (let i = 0; i < 2600; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.random() * w, 6 + Math.random() * (h - 12), 2, 2); }
  });
  crowd.repeat.set(3, 1);
  const standMat = [new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.9 })];
  for (let s = -110; s <= 30; s += 22) for (const side of [1, -1]) {
    const i = idx(s);
    if (Math.abs(KAP[i]) > 0.0015 || Math.abs(KAP[idx(s - 9)]) > 0.0015 || Math.abs(KAP[idx(s + 9)]) > 0.0015) continue;
    const g = new THREE.BoxGeometry(12, 9, 58);
    const st = add(g, [standMat[0], standMat[0], standMat[1], standMat[1], standMat[1], standMat[1]]); st.castShadow = true;
    st.rotation.y = Math.atan2(TX[i], TZ[i]);
    st.position.set(PX[i] + LX[i] * side * (HW + WALL + 9), 4.5, PZ[i] + LZ[i] * side * (HW + WALL + 9));
    const roof = add(new THREE.BoxGeometry(15, 0.4, 60), standMat[1]); roof.castShadow = true;
    roof.rotation.y = st.rotation.y; roof.position.set(st.position.x, 10.6, st.position.z);
  }

  // trackside boards
  const ad = canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#e10600'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'italic 800 118px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('GRAND PRIX RACING', w / 2, h / 2 + 6);
  }, false);
  const adMat = new THREE.MeshBasicMaterial({ map: ad });
  for (let i = 60, k = 0; i < N - 150; i += 55, k++) {
    if (Math.abs(KAP[i]) > 0.004) continue;
    const side = k % 2 ? 1 : -1;
    const b = add(new THREE.PlaneGeometry(18, 3.4), adMat);
    b.position.set(PX[i] + LX[i] * side * (HW + WALL + 0.6), 3.1, PZ[i] + LZ[i] * side * (HW + WALL + 0.6));
    b.rotation.y = Math.atan2(-side * LX[i], -side * LZ[i]);
  }

  // trees
  const spots = [];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
  for (let tries = 0; spots.length < TRACK.trees && tries < 12000; tries++) {
    const x = x0 - 240 + Math.random() * (x1 - x0 + 480), z = z0 - 240 + Math.random() * (z1 - z0 + 480);
    let ok = true;
    for (let i = 0; i < N; i += 3) { const dx = x - PX[i], dz = z - PZ[i]; if (dx * dx + dz * dz < 34 * 34) { ok = false; break; } }
    if (ok) spots.push([x, z, 0.8 + Math.random() * 0.9]);
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 3, 6), new THREE.MeshStandardMaterial({ color: 0x5a4130, roughness: 1 }), spots.length);
  const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 9, 7), new THREE.MeshStandardMaterial({ color: 0x2f6b34, roughness: 1, flatShading: true }), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  spots.forEach(([x, z, s], i) => {
    m4.compose(new THREE.Vector3(x, 1.5 * s, z), q, new THREE.Vector3(s, s, s)); trunks.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, 7 * s, z), q, new THREE.Vector3(s, s, s)); leaves.setMatrixAt(i, m4);
    leaves.setColorAt(i, col.setHSL(TRACK.leaf + Math.random() * 0.05, 0.45, 0.24 + Math.random() * 0.1));
  });
  world.add(trunks, leaves);
}
function gridProg(k) { return -(3 + k * 3.2); }
function gridLane(k) { return k % 2 ? -3 : 3; }

// ───────────────────────── cars / race state ─────────────────────────
let cars = [], player = null;
let state = 'loading', raceT = 0, cdT = 0, goAt = 0, camMode = 0, camTh = 0, menuT = 0;
let paused = false, muted = false;
let wk = null, sess = 'race', sessLaps = 3, sessDur = 0, flag = false;
const timed = () => !!SESS[sess].timed;

function newWeekend(full) {
  const k = DIFFS[opts.diff].k, me = TEAMS[opts.team], rivals = TEAMS.filter(t => t !== me);
  for (let i = rivals.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rivals[i], rivals[j]] = [rivals[j], rivals[i]]; }
  wk = { full, list: full ? ['practice', 'quali', 'sprint', 'race'] : ['race'], i: 0, skill: {}, pts: {}, grid: [...rivals, me] };
  rivals.forEach((t, i) => { wk.skill[t.id] = SKILLS[i] * k; });
}
// kind: 'menu' (showroom grid) or a session id. Timed sessions spread the cars round the lap; races use the grid order.
function buildGrid(kind = 'menu') {
  for (const c of cars) scene.remove(c.mesh);
  cars = [];
  const me = TEAMS[opts.team], menu = kind === 'menu' || !wk;
  const lineup = menu ? [...TEAMS.filter(t => t !== me), me] : wk.grid;
  const spread = !menu && !!SESS[kind].timed;
  let ai = 0;
  lineup.forEach((t, slot) => {
    const isP = t === me;
    let prog = gridProg(slot), lane = gridLane(slot);
    if (spread) { if (isP) { prog = -3; lane = 0; } else { ai++; prog = -3 - ai * N / NCARS; lane = ai % 2 ? 2 : -2; } }
    const skill = isP ? 1 : (menu ? 0.9 : wk.skill[t.id]) * (spread ? 1 + (Math.random() - 0.5) * 0.016 : 1);
    const c = newCar(t, prog, lane, isP, skill);
    cars.push(c); if (isP) player = c;
  });
  camTh = player.th; raceT = 0;
}
function newCar(team, prog, lane, isPlayer, skill) {
  const built = buildCar(team);
  const c = { name: team.name, team, isPlayer, skill, mesh: built.group, body: built.body, wheels: built.wheels, css: team.chip,
    prog, d: lane, lane: lane * 0.5, v: 0, x: 0, z: 0, th: 0, vx: 0, vz: 0, steer: 0, steerVis: 0,
    ti: 0, sPrev: 0, finished: false, finishT: 0, ers: 1, boost: false, onTrack: true, roll: 0,
    lapCount: Math.floor(prog / N), lapT: 0, last: 0, best: 0, valid: true };
  trackPos(c.prog, c.d, c);
  c.ti = idx(c.prog); c.sPrev = ((c.prog % N) + N) % N;
  scene.add(c.mesh); place(c, 0);
  return c;
}
// Called every step; returns true when the car has just crossed the line.
function lapCheck(c) {
  const ln = Math.floor(c.prog / N);
  if (ln <= c.lapCount) return false;
  const prev = c.lapCount; c.lapCount = ln;
  const bank = () => { c.last = raceT - c.lapT; if (!c.best || c.last < c.best) c.best = c.last; };
  if (timed()) { if (prev >= 0) { if (c.valid) bank(); else c.last = 0; } c.lapT = raceT; c.valid = true; }
  else if (ln >= 1) { bank(); c.lapT = raceT; }
  return true;
}
function place(c, dt) {
  c.mesh.position.set(c.x, 0.03, c.z); c.mesh.rotation.y = c.th; c.body.rotation.z = c.roll;
  const spin = c.v * dt / WHEEL_RADIUS;
  for (const w of c.wheels) { w.mesh.rotation.x += spin; if (w.front) w.pivot.rotation.y = c.steerVis; }
}

// ───────────────────────── input ─────────────────────────
const keys = {};
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyC') camMode = (camMode + 1) % 3;
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'KeyR' && state === 'race') resetPlayer();
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state === 'race' || state === 'countdown')) setPaused(!paused);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function resetPlayer() {
  const p = player, s = p.sPrev; trackPos(p.ti, 0, p); p.sPrev = s; p.vx = p.vz = p.v = 0; p.steer = 0; camTh = p.th;
}

// ───────────────────────── physics ─────────────────────────
function updatePlayer(p, dt, live) {
  const thr = live && (keys.KeyW || keys.ArrowUp) ? 1 : 0;
  const brk = live && (keys.KeyS || keys.ArrowDown || keys.Space) ? 1 : 0;
  const sIn = live ? ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) - ((keys.KeyD || keys.ArrowRight) ? 1 : 0) : 0;
  p.steer += (sIn - p.steer) * Math.min(1, (sIn ? 7 : 10) * dt);

  let fx = Math.sin(p.th), fz = Math.cos(p.th);
  let vf = p.vx * fx + p.vz * fz;
  const sp = Math.abs(vf);
  const aLat = p.onTrack ? 20 + 0.22 * sp : 11;
  p.th += p.steer * (aLat / Math.max(sp, 9)) * Math.min(1, sp / 4) * (vf >= 0 ? 1 : -1) * dt;

  fx = Math.sin(p.th); fz = Math.cos(p.th);
  const lx = fz, lz = -fx;
  vf = p.vx * fx + p.vz * fz;
  let vl = p.vx * lx + p.vz * lz;

  p.boost = thr && (keys.ShiftLeft || keys.ShiftRight) && p.ers > 0.02 && p.onTrack;
  p.ers = clamp(p.ers + (p.boost ? -0.22 : 0.05) * dt, 0, 1);
  const top = (p.boost ? VMAX + 7 : VMAX) * (p.finished ? 0.5 : 1);
  if (thr && !p.finished) vf += Math.max(0, (p.boost ? 34 : 25) * (1 - (vf / top) ** 2)) * dt * (p.onTrack ? 1 : 0.45);
  if (brk || p.finished && vf > top) {
    if (vf > 0.5) vf = Math.max(0, vf - (28 + 0.3 * vf) * (p.onTrack ? 1 : 0.6) * dt);
    else if (brk) vf = Math.max(-14, vf - 9 * dt);
  }
  vf -= (0.0016 * vf * Math.abs(vf) + Math.sign(vf) * 1.2) * dt;
  if (!thr && !brk && Math.abs(vf) < 0.3) vf = 0;
  if (!p.onTrack && sp > 22) vf -= vf * 1.5 * dt;        // grass is slow
  vl *= Math.exp(-(p.onTrack ? 10 : 4) * dt);

  p.vx = fx * vf + lx * vl; p.vz = fz * vf + lz * vl;
  p.x += p.vx * dt; p.z += p.vz * dt; p.v = vf;

  // where are we on the circuit?
  let best = p.ti, bd = 1e18;
  for (let k = -24; k <= 24; k++) {
    const j = (p.ti + k + N) % N, dx = p.x - PX[j], dz = p.z - PZ[j], q = dx * dx + dz * dz;
    if (q < bd) { bd = q; best = j; }
  }
  p.ti = best;
  const rx = p.x - PX[best], rz = p.z - PZ[best];
  p.d = rx * LX[best] + rz * LZ[best];
  const sNow = best + clamp((rx * TX[best] + rz * TZ[best]) / DS, -0.5, 0.5);
  let dl = sNow - p.sPrev; if (dl > N / 2) dl -= N; if (dl < -N / 2) dl += N;
  p.prog += dl; p.sPrev = sNow;
  p.onTrack = Math.abs(p.d) < HW + KERB + 0.4;

  const lim = HW + WALL - 1.1;
  if (Math.abs(p.d) > lim) {                             // barrier
    const s = Math.sign(p.d), over = Math.abs(p.d) - lim;
    p.x -= LX[best] * s * over; p.z -= LZ[best] * s * over;
    const vn = (p.vx * LX[best] + p.vz * LZ[best]) * s;
    if (vn > 0) { p.vx -= LX[best] * s * vn * 1.3; p.vz -= LZ[best] * s * vn * 1.3; p.vx *= 0.8; p.vz *= 0.8; }
  }
  p.roll += (-p.steer * Math.min(1, sp / 40) * 0.03 - p.roll) * Math.min(1, 8 * dt);
  p.steerVis = p.steer * (0.34 - 0.2 * Math.min(1, sp / VMAX));
}

function updateAI(c, dt) {
  const i = idx(c.prog);
  const lat = 27 * c.skill * c.skill, brake = 34 * c.skill, top = (VMAX - 3) * (0.9 + 0.1 * c.skill) * (c.finished ? 0.45 : 1);
  let vt = top;
  for (let k = 0; k < 70; k++) {
    const kap = Math.abs(KAP[(i + k) % N]);
    if (kap < 0.002) continue;
    const allowed = Math.sqrt(lat / kap + 2 * brake * k * DS);
    if (allowed < vt) vt = allowed;
  }
  let target = clamp(KAP[(i + 6) % N] * 260 + c.lane, -(HW - 1.6), HW - 1.6);
  for (const o of cars) {
    if (o === c) continue;
    let da = ((o.prog - c.prog) % N + N) % N; if (da > N / 2) da -= N;
    const gap = da * DS;
    if (gap > -2 && gap < 16 && Math.abs(o.d - c.d) < 2.5) {
      let side = c.d >= o.d ? 1 : -1;
      if (Math.abs(o.d + side * 2.9) > HW - 1.3) side = -side;
      target = o.d + side * 2.9;
      if (gap > 0 && gap < 8.5 && Math.abs(o.d - c.d) < 2.1) vt = Math.min(vt, Math.max(o.v - 1, 6));
    }
  }
  c.d += clamp(target - c.d, -4.5 * dt, 4.5 * dt);
  if (c.v < vt) c.v = Math.min(vt, c.v + 25 * c.skill * Math.max(0.05, 1 - (c.v / (top + 2)) ** 2) * dt);
  else c.v = Math.max(vt, c.v - brake * dt);
  c.prog += c.v * dt / DS;
  const before = c.th;
  trackPos(c.prog, c.d, c);
  const yaw = wrapPi(c.th - before) / dt;
  c.roll += (clamp(-yaw * 0.05, -0.03, 0.03) - c.roll) * Math.min(1, 8 * dt);
  c.steerVis += (clamp(yaw * 3.6 / Math.max(c.v, 6), -0.4, 0.4) - c.steerVis) * Math.min(1, 10 * dt);
}

function collide(p) {
  const fx = Math.sin(p.th), fz = Math.cos(p.th), lx = fz, lz = -fx;
  for (const o of cars) {
    if (o === p) continue;
    const rx = o.x - p.x, rz = o.z - p.z;
    const lon = rx * fx + rz * fz, lat = rx * lx + rz * lz;
    const pl = CAR_LEN * 0.94 - Math.abs(lon), pw = 1.95 - Math.abs(lat);
    if (pl <= 0 || pw <= 0) continue;
    if (pw < pl) {                                       // wheel to wheel
      const s = Math.sign(lat) || 1;
      p.x -= lx * s * pw * 0.6; p.z -= lz * s * pw * 0.6;
      o.d += Math.sign(o.d - p.d || s) * pw * 0.4;
      p.vx *= 0.995; p.vz *= 0.995;
    } else if (lon > 0) {                                // we ran into the back of them
      p.x -= fx * pl; p.z -= fz * pl;
      const vf = p.vx * fx + p.vz * fz, nv = Math.min(vf, o.v * 0.93);
      p.vx += fx * (nv - vf); p.vz += fz * (nv - vf); o.v += 1.2;
    } else {                                             // they ran into us
      o.prog -= pl / DS; o.v = Math.min(o.v, Math.max(p.v, 0) * 0.95 + 1);
    }
  }
}

// ───────────────────────── audio ─────────────────────────
let actx, o1, o2, master, lp;
function initAudio() {
  if (actx) { actx.resume(); return; }
  try {
    actx = new AudioContext(); master = actx.createGain(); master.gain.value = 0;
    lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
    o1 = actx.createOscillator(); o1.type = 'sawtooth'; o2 = actx.createOscillator(); o2.type = 'square';
    const g2 = actx.createGain(); g2.gain.value = 0.45;
    o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(master).connect(actx.destination); o1.start(); o2.start();
  } catch (e) { actx = null; }
}
function updateAudio(rpm, thr) {
  if (!actx) return;
  const t = actx.currentTime, on = !muted && !paused && (state === 'race' || state === 'countdown' || state === 'finished');
  const f = 85 + rpm * 340;
  o1.frequency.setTargetAtTime(f, t, 0.03); o2.frequency.setTargetAtTime(f * 0.502, t, 0.03);
  lp.frequency.setTargetAtTime(700 + rpm * 2600, t, 0.05);
  master.gain.setTargetAtTime(on ? 0.035 + 0.05 * thr : 0, t, 0.06);
}

// ───────────────────────── HUD ─────────────────────────
const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
let msgTimer = 0;
function showMsg(text, dur = 1.6, warn = false) { const m = $('msg'); m.textContent = text; m.className = 'show' + (warn ? ' warn' : ''); msgTimer = dur; }
const order = () => timed() ? [...cars].sort((a, b) => (a.best || 1e9) - (b.best || 1e9)) : [...cars].sort((a, b) => (a.finished && b.finished) ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog);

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
    mg.beginPath(); mg.arc(c.x * mmS + mmOx, c.z * mmS + mmOz, c.isPlayer ? 5 : 3.5, 0, 7);
    mg.fillStyle = c.css; mg.fill();
    if (c.isPlayer) { mg.lineWidth = 2; mg.strokeStyle = '#fff'; mg.stroke(); } else { mg.lineWidth = 1; mg.strokeStyle = '#000'; mg.stroke(); }
  }
}
let hudT = 0;
function updateHUD(dt) {
  const p = player, kmh = Math.abs(p.v) * 3.6;
  const gf = clamp(Math.abs(p.v) / (VMAX + 8), 0, 0.999) * 8, gear = Math.floor(gf) + 1, rpm = 0.3 + 0.7 * (gf - Math.floor(gf));
  $('speed').textContent = Math.round(kmh);
  $('gear').textContent = p.v < -0.5 ? 'R' : kmh < 1 ? 'N' : gear;
  $('revs').firstElementChild.style.width = (rpm * 100).toFixed(0) + '%';
  $('ers').firstElementChild.style.width = (p.ers * 100).toFixed(0) + '%';
  $('ers').className = p.boost ? 'on' : '';
  updateAudio(state === 'countdown' ? 0.25 + ((keys.KeyW || keys.ArrowUp) ? 0.5 : 0) : rpm, (keys.KeyW || keys.ArrowUp) ? 1 : 0);
  const T = timed();
  if (state === 'race') $('tNow').textContent = T && p.lapCount < 0 ? 'OUT LAP' : fmt(raceT - p.lapT);
  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
  if ((hudT -= dt) > 0) return;
  hudT = 0.15;
  const ord = order(), pos = ord.indexOf(p) + 1;
  $('pos').textContent = `${pos}/${NCARS}`;
  $('lapLabel').textContent = T ? 'LEFT' : 'LAP';
  if (T) { const left = Math.max(0, sessDur - raceT); $('lap').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; }
  else $('lap').textContent = `${clamp(p.lapCount + 1, 1, sessLaps)}/${sessLaps}`;
  $('tLast').textContent = p.last ? fmt(p.last) : '–';
  $('tBest').textContent = p.best ? fmt(p.best) : '–';
  $('tower').innerHTML = ord.map((c, i) => `<div class="${c.isPlayer ? 'me' : ''}"><b>${i + 1}</b><i style="background:${c.css}"></i>${c.name}${c.isPlayer && !T ? ' ·YOU' : ''}${T ? `<span>${c.best ? fmt(c.best) : '–'}</span>` : ''}</div>`).join('');
  drawMinimap();
}

// ───────────────────────── flow ─────────────────────────
function show(id, on) { $(id).classList.toggle('hidden', !on); }
function toMenu() {
  state = 'menu'; paused = false; wk = null; sess = 'race'; buildGrid();
  show('menu', true); show('hud', false); show('results', false); show('pause', false);
  setLights(0);
}
function startWeekend() { initAudio(); newWeekend(opts.mode === 0); startSession(); }
function startSession() {
  sess = wk.list[wk.i]; sessDur = SESS[sess].timed || 0; flag = false;
  sessLaps = sess === 'sprint' ? Math.max(1, Math.round(opts.laps / 3)) : opts.laps;
  buildGrid(sess); paused = false;
  show('menu', false); show('results', false); show('pause', false); show('hud', true);
  $('sess').textContent = SESS[sess].name + (wk.full ? ` · ${wk.i + 1}/${wk.list.length}` : '') + ' · ' + TRACK.name.toUpperCase();
  $('endBtn').classList.toggle('hidden', !timed());
  $('tNow').textContent = fmt(0); hudT = 0; setLights(0);
  if (timed()) { state = 'race'; $('lights').classList.remove('show'); showMsg(SESS[sess].name, 2); }
  else { state = 'countdown'; cdT = 0; goAt = 5.6 + Math.random() * 1.2; $('lights').classList.add('show'); }
}
function setLights(n) {
  [...$('lights').children].forEach((el, i) => el.classList.toggle('on', i < n));
  startLights.forEach((m, i) => { m.emissiveIntensity = i < n ? 3 : 0; });
}
function setPaused(v) { paused = v; show('pause', v); }
function endSession() {
  if (state === 'finished') return;
  state = 'finished';
  const T = timed(), ord = order(), pos = ord.indexOf(player) + 1;
  showMsg(T ? 'SESSION OVER' : pos === 1 ? 'YOU WIN!' : `FINISHED P${pos}`, 3);
  setTimeout(() => {
    if (state !== 'finished') return;
    const o2 = T ? ord : order(), lead = o2[0], pts = PTS[sess], score = wk.full && pts;
    if (sess === 'quali') wk.grid = o2.map(c => c.team);
    if (score) o2.forEach((c, i) => { wk.pts[c.team.id] = (wk.pts[c.team.id] || 0) + (pts[i] || 0); });
    const last = wk.i === wk.list.length - 1, next = wk.list[wk.i + 1];
    $('resTitle').textContent = `${SESS[sess].name} · P${pos}` + (sess === 'quali' && pos === 1 ? ' · POLE' : '');
    $('resTable').innerHTML = o2.map((c, i) => {
      let t, mid = c.isPlayer ? 'YOU' : '';
      if (T) t = c.best ? (c === lead ? fmt(c.best) : '+' + (c.best - lead.best).toFixed(3)) : 'NO TIME';
      else {
        t = c.finished ? (c === lead ? fmt(c.finishT) : '+' + (c.finishT - lead.finishT).toFixed(3))
          : '+' + (((sessLaps * N - c.prog) * DS) / Math.max(c.v, 40) + (raceT - lead.finishT)).toFixed(1) + ' est.';
        if (score) mid = (last ? (wk.pts[c.team.id] || 0) + ' pts total' : pts[i] ? '+' + pts[i] + ' pts' : '') + (c.isPlayer ? ' · YOU' : '');
      }
      return `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${c.css}"></i>${c.name}</td><td>${mid}</td><td>${t}</td></tr>`;
    }).join('') + `<tr><td></td><td colspan="2">Your best lap</td><td>${player.best ? fmt(player.best) : '–'}</td></tr>`;
    $('againBtn').textContent = next ? 'NEXT: ' + SESS[next].name : wk.full ? 'NEW WEEKEND' : 'RACE AGAIN';
    show('results', true);
  }, T ? 1800 : 3200);
}
function nextSession() { if (wk && wk.i < wk.list.length - 1) { wk.i++; startSession(); } else startWeekend(); }

function choiceRow(el, items, get, set, swatch) {
  return () => {
    $(el).innerHTML = '';
    items().forEach((it, i) => {
      const b = document.createElement('button');
      if (swatch) { b.className = 'sw'; b.style.background = it.bg; b.title = it.title; } else b.textContent = it;
      if (get() === i) b.classList.add('on');
      b.onclick = () => { set(i); redrawMenu(); buildGrid(); };
      $(el).appendChild(b);
    });
  };
}
const LAPS = [3, 5, 10];
const menuRows = [
  choiceRow('teamChoices', () => TEAMS.map(t => ({ title: t.name, bg: `linear-gradient(135deg, ${t.primary} 0 58%, ${t.secondary} 58% 80%, ${t.accent} 80%)` })), () => opts.team, i => { opts.team = i; }, true),
  () => { $('teamName').textContent = TEAMS[opts.team].name; },
  choiceRow('trackChoices', () => TRACKS.map(t => t.name), () => opts.track, i => { opts.track = i; setTrack(i); }),
  () => { $('trackInfo').textContent = (TRACK_LEN / 1000).toFixed(2) + ' km'; },
  choiceRow('modeChoices', () => ['Grand Prix weekend', 'Quick race'], () => opts.mode, i => { opts.mode = i; }),
  choiceRow('lapChoices', () => LAPS.map(String), () => LAPS.indexOf(opts.laps), i => { opts.laps = LAPS[i]; }),
  choiceRow('diffChoices', () => DIFFS.map(d => d.n), () => opts.diff, i => { opts.diff = i; }),
];
function setTrack(k) { loadTrack(k); buildWorld(); mmPath = null; }
function redrawMenu() { menuRows.forEach(f => f()); }
$('startBtn').onclick = startWeekend; $('againBtn').onclick = nextSession;
$('endBtn').onclick = () => { setPaused(false); if (timed() && state === 'race') endSession(); };
$('menuBtn').onclick = toMenu; $('quitBtn').onclick = toMenu; $('resumeBtn').onclick = () => setPaused(false);

// ───────────────────────── camera ─────────────────────────
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
function updateCamera(dt) {
  const p = player;
  if (state === 'menu') {
    const a = menuT * 0.25 + p.th + 2.4;
    camera.position.set(p.x + Math.sin(a) * 9.5, 2.3 + Math.sin(menuT * 0.2) * 0.4, p.z + Math.cos(a) * 9.5);
    camera.fov = 42; camera.updateProjectionMatrix();
    camera.lookAt(p.x, -1.5, p.z);
  } else {
    camTh += wrapPi(p.th - camTh) * Math.min(1, (camMode === 2 ? 30 : 6.5) * dt);
    const fx = Math.sin(camTh), fz = Math.cos(camTh), sp = clamp(Math.abs(p.v) / VMAX, 0, 1.1);
    if (camMode === 2) { camPos.set(p.x - fx * 0.32, 1.1, p.z - fz * 0.32); look.set(p.x + fx * 30, 0.55, p.z + fz * 30); }
    else {
      const back = camMode ? 13 : 8.2, up = camMode ? 4.6 : 2.7;
      camPos.set(p.x - fx * (back + sp * 1.2), up, p.z - fz * (back + sp * 1.2)); look.set(p.x + fx * 7, 1.0, p.z + fz * 7);
    }
    camera.position.copy(camPos); camera.lookAt(look);
    const fov = 60 + 17 * sp + (p.boost ? 4 : 0);
    camera.fov += (fov - camera.fov) * Math.min(1, 5 * dt); camera.updateProjectionMatrix();
  }
  sky.position.copy(camera.position);
  sun.target.position.set(p.x, 0, p.z); sun.position.set(p.x + 60, 110, p.z + 35);
}

// ───────────────────────── main loop ─────────────────────────
function step(dt) {
  if (state === 'menu') { menuT += dt; return; }
  if (paused) return;
  const p = player;
  if (state === 'countdown') {
    cdT += dt;
    if (cdT < goAt) setLights(clamp(Math.floor(cdT), 0, 5));
    else { setLights(0); $('lights').classList.remove('show'); state = 'race'; raceT = 0; showMsg('GO!', 1.1); }
    updatePlayer(p, dt, false);
  } else {
    raceT += dt;
    const T = timed();
    updatePlayer(p, dt, state === 'race');
    for (const c of cars) if (!c.isPlayer) updateAI(c, dt);
    collide(p);
    if (!T) for (const c of cars) if (!c.finished && c.prog >= sessLaps * N) { c.finished = true; c.finishT = raceT; }
    let crossed = false;
    for (const c of cars) { const x = lapCheck(c); if (c.isPlayer) crossed = x; }
    if (state === 'race' && T) {
      if (!p.onTrack && p.valid && p.lapCount >= 0) { p.valid = false; showMsg('LAP INVALID · TRACK LIMITS', 1.8, true); }
      if (crossed && p.lapCount >= 1) showMsg(p.last ? fmt(p.last) + (p.last === p.best ? ' · BEST' : '') : 'LAP DELETED', 2, !p.last);
      if (flag && (crossed || raceT > sessDur + 150)) endSession();
      else if (!flag && raceT >= sessDur) { flag = true; if (p.lapCount < 0 || Math.abs(p.v) < 3) endSession(); else showMsg('CHEQUERED FLAG · FINISH YOUR LAP', 2.6); }
    } else if (state === 'race' && crossed) {
      if (p.finished) endSession();
      else if (p.lapCount >= 1) showMsg(p.lapCount === sessLaps - 1 ? 'FINAL LAP' : `LAP ${p.lapCount + 1}`, 1.6);
    }
    if (state === 'race' && msgTimer <= 0 && p.v > 6 && Math.sin(p.th) * TX[p.ti] + Math.cos(p.th) * TZ[p.ti] < -0.4) showMsg('WRONG WAY', 0.6, true);
  }
  for (const c of cars) place(c, dt);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'loading') return;
  const sub = dt > 0.02 ? 2 : 1;
  for (let i = 0; i < sub; i++) step(dt / sub);
  if (state !== 'menu') updateHUD(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}

loadTrack(0); buildWorld();
show('loading', false); redrawMenu(); toMenu();
// Car models stream in behind the menu; each team's cars switch from the built-in design as its model arrives.
loadTeamModels((team, done, total) => {
  for (const c of cars) if (c.team === team && team.glb) {
    scene.remove(c.mesh);
    const built = buildCar(team);
    c.mesh = built.group; c.body = built.body; c.wheels = built.wheels;
    scene.add(c.mesh); place(c, 0);
  }
  const n = $('modelsNote'); n.textContent = `Loading car models ${done}/${total}`; n.classList.toggle('hidden', done >= total);
}, TEAMS[opts.team]);
requestAnimationFrame(frame);

// small hook so the game can be driven from automated tests
window.__gp = { trackPos, get state() { return state; }, get player() { return player; }, get cars() { return cars; }, keys, opts, get sess() { return sess; }, get wk() { return wk; }, get raceT() { return raceT; }, get N() { return N; }, get DS() { return DS; }, get TRACK_LEN() { return TRACK_LEN; }, order };
