// Trackside scenery: ground, gravel traps, barriers, tyre walls, catch fences, brake boards, pit building,
// grandstands, a bridge over the track, trees and the distant horizon. Everything is built in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// T = { PX, PZ, TX, TZ, LX, LZ, KAP, N, DS, HW, WALL, KERB, PIT, VMAX, track, ribbon, canvasTex, noise, idx, add, world }
export function buildScenery(T) {
  const { PX, PZ, TX, TZ, LX, LZ, KAP, N, DS, HW, WALL, KERB, PIT, track, ribbon, canvasTex, noise, idx, add, world } = T;
  const rnd = mulberry(track.name.length * 7919 + 13);
  const B = HW + WALL;                                       // barrier line
  const at = (i, d, y = 0) => new THREE.Vector3(PX[i] + LX[i] * d, y, PZ[i] + LZ[i] * d);
  const yawAlong = i => Math.atan2(TX[i], TZ[i]);
  const desert = track.flora === 'desert', city = track.flora === 'city';

  // ── ground: mown stripes and patches of colour, tiled every 96 m
  const grassTex = canvasTex(1024, 1024, (g, w, h) => {
    noise(g, w, h, track.ground, 22, 70000);
    if (!desert) for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; g.fillRect(0, k * h / 8, w, h / 8); }
    for (let k = 0; k < 60; k++) {
      const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 120, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rnd() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,240,180,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  grassTex.repeat.set(6000 / 96, 6000 / 96);
  const grass = add(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: grassTex, color: 0xbfc4bb, roughness: 1, envMapIntensity: 0.1 }), true);
  grass.rotation.x = -Math.PI / 2;

  // ── speeds round the lap (same model as the racing line) → corners, braking zones
  const v = new Float32Array(N);
  for (let i = 0; i < N; i++) v[i] = Math.min(T.VMAX, Math.sqrt(24 / Math.max(Math.abs(KAP[i]), 1e-5)));
  for (let r = 2 * N; r >= 0; r--) { const i = r % N, n = (i + 1) % N; v[i] = Math.min(v[i], Math.sqrt(v[n] * v[n] + 2 * 28 * DS)); }
  const inPit = i => { const r = i > N / 2 ? i - N : i; return r > PIT.auto - 25 && r < PIT.end + 10; };
  // the garages open straight onto the pit lane: no barrier or fence on the pit side in front of them
  const atGarages = i => { const r = i > N / 2 ? i - N : i; return r >= PIT.in - 1 && r < PIT.out + 1; };
  const wallKeep = s => s === PIT.side ? i => !atGarages(i) : undefined;

  // ── gravel traps on the outside of corners, between the run-off and the barrier
  const gravelTex = canvasTex(256, 256, (g, w, h) => {
    noise(g, w, h, desert ? '#d8bd8c' : '#cdb48a', 60, 26000);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,70,50' : '250,240,220'},0.35)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  });
  const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 1, envMapIntensity: 0.1 });
  const outside = s => i => KAP[i] * s < -0.003 && !inPit(i);        // turning away from side s
  for (const s of [1, -1]) {
    const d0 = s * (HW + 6.2), d1 = s * (B - 0.7);
    add(ribbon(Math.min(d0, d1), Math.max(d0, d1), 0.025, 0.025, 8, outside(s)), gravelMat, true);
  }

  // ── barriers: concrete wall with painted panels, tyre walls where cars would hit them, catch fence above
  const wallTex = canvasTex(512, 64, (g, w, h) => {
    noise(g, w, h, '#d9dbde', 18, 6000);
    const cols = track.barrier || ['#c8102e', '#f2f2f2', '#1b3f8b', '#f2f2f2'];
    for (let k = 0; k < 4; k++) { g.fillStyle = cols[k % cols.length]; g.fillRect(k * w / 4 + 3, 8, w / 4 - 6, h - 22); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 8, w, 8);
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, side: THREE.DoubleSide });
  const tyreTex = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#16171a'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) {
      const x = k * 32 + 16 + (row % 2) * 16, y = row * 21 + 11;
      g.fillStyle = '#2a2c31'; g.beginPath(); g.arc(x % w, y, 10, 0, 7); g.fill();
      g.fillStyle = '#0c0c0e'; g.beginPath(); g.arc(x % w, y, 4.5, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, h - 10, w / 2, 6); g.fillStyle = 'rgba(200,20,30,0.9)'; g.fillRect(w / 2, h - 10, w / 2, 6);
  });
  const tyreMat = new THREE.MeshStandardMaterial({ map: tyreTex, roughness: 0.95 });
  for (const s of [1, -1]) {
    const w = add(ribbon(s * B, s * B, 0, 1.1, 14, wallKeep(s)), wallMat, true); w.castShadow = true;
    add(ribbon(s * B, s * (B + 0.5), 1.1, 1.1, 14, wallKeep(s)), new THREE.MeshStandardMaterial({ color: 0xbfc3c8, roughness: 0.9 }));
    const tw = add(ribbon(s * (B - 0.45), s * (B - 0.45), 0, 1.0, 3.2, outside(s)), tyreMat, true); tw.castShadow = true;
    add(ribbon(Math.min(s * (B - 0.45), s * B), Math.max(s * (B - 0.45), s * B), 1.0, 1.0, 3, outside(s)), new THREE.MeshStandardMaterial({ color: 0x1b1c20 }));
  }
  // catch fence: wire mesh texture on the barrier top, with posts every 6 m
  const meshTex = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(205,210,215,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
  });
  meshTex.repeat.set(1, 1);
  const fenceMat = new THREE.MeshBasicMaterial({ map: meshTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, opacity: 0.8, fog: true });
  const postGeo = [], railGeo = [];
  for (const s of [1, -1]) {
    const f = add(ribbon(s * (B + 0.25), s * (B + 0.25), 1.1, 4.2, 1.2, wallKeep(s)), fenceMat);
    f.material.map.repeat.set(2.6, 1);
    for (let i = 0; i < N; i += 2) {
      if (s === PIT.side && atGarages(i)) continue;
      const p = at(i, s * (B + 0.3), 2.65), g = new THREE.CylinderGeometry(0.06, 0.06, 3.1, 5);
      g.translate(p.x, p.y, p.z); postGeo.push(g);
    }
  }
  if (postGeo.length) { const m = add(mergeGeometries(postGeo), new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.6, roughness: 0.4 })); m.castShadow = false; }

  // ── skid marks into the big braking zones: continuous rubber streaks that fade in and out
  {
    const pos = [], col = [], ind = [];
    let q = 0;
    const braking = new Float32Array(N);
    for (let i = 0; i < N; i++) { const n = (i + 1) % N; braking[i] = v[i] > v[n] + 0.05 && !inPit(i) ? Math.min(1, (T.VMAX - v[n]) / 40) : 0; }
    const sm = new Float32Array(N);
    for (let i = 0; i < N; i++) { let a = 0; for (let k = -4; k <= 4; k++) a += braking[(i + k + N) % N]; sm[i] = a / 9; }
    for (const [off, w] of [[-0.8, 0.13], [0.8, 0.13], [-1.3, 0.1], [1.3, 0.1], [-0.2, 0.18], [0.35, 0.12]]) {
      const ph = rnd() * 10;
      let start = -1;
      for (let r = 0; r <= N; r++) {
        const i = r % N, a = sm[i] * (0.3 + 0.25 * Math.sin(i * 0.11 + ph));
        if (a < 0.02) { start = -1; continue; }
        const d = T.LD[i] + off + Math.sin(i * 0.05 + ph) * 0.35;
        const L = at(i, d - w, 0.034), R = at(i, d + w, 0.034);
        pos.push(L.x, L.y, L.z, R.x, R.y, R.z);
        for (let k = 0; k < 2; k++) col.push(0.015, 0.015, 0.02, a);
        if (start >= 0) ind.push(q - 2, q, q - 1, q - 1, q, q + 1);
        start = q; q += 2;
      }
    }
    if (q) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ind);
      const m = add(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
      m.renderOrder = 1;
    }
  }

  // ── brake marker boards (300 / 200 / 100 m) before every heavy stop, on the outside of the approach
  {
    const boardMat = d => new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#111'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d, w / 2, h / 2 + 4);
    }, false), roughness: 0.7 });
    const mats = { 300: boardMat('300'), 200: boardMat('200'), 100: boardMat('100') };
    const pole = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.5, roughness: 0.5 });
    for (let i = 0; i < N; i++) {
      const p = (i + N - 1) % N, n = (i + 1) % N;
      if (!(v[p] >= v[i] - 0.01 && v[i] > v[n] + 0.05)) continue;          // braking starts here
      let e = i; while (v[e] > v[(e + 1) % N] + 0.01 && e - i < 200) e++;
      if (T.VMAX - v[e % N] < 25) continue;                                 // only for real stops
      const corner = e % N, side = KAP[(corner + 8) % N] > 0 ? -1 : 1;        // outside of the coming corner
      for (const dist of [300, 200, 100]) {
        const j = idx(corner - dist / DS);
        if (Math.abs(KAP[j]) > 0.004 || inPit(j)) continue;
        const pt = at(j, side * (HW + KERB + 3.2));
        const b = add(new THREE.PlaneGeometry(1.4, 1.4), mats[dist]); b.castShadow = true;
        b.position.set(pt.x, 1.6, pt.z); b.rotation.y = yawAlong(j) + Math.PI;
        const pl = add(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), pole); pl.position.set(pt.x - TX[j] * 0.03, 0.5, pt.z - TZ[j] * 0.03);
      }
    }
  }

  // ── pit building along the pit lane, grandstands on the other side of the straight
  // every point stays outside the barriers of the whole circuit
  const clear = pts => { for (const p of pts) for (let i = 0; i < N; i++) { const dx = p.x - PX[i], dz = p.z - PZ[i]; if (dx * dx + dz * dz < (B + 1) ** 2) return false; } return true; };
  const straight = (s, half) => { for (let k = -half; k <= half; k += 3) if (Math.abs(KAP[idx(s + k)]) > 0.0016) return false; return true; };
  {
    const ps = PIT.side, d = ps * (B + 9);
    const garage = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#e9ecef'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = '#1d2228'; g.fillRect(k * 128 + 10, 34, 108, 94);
        g.fillStyle = 'rgba(255,255,255,0.08)'; for (let y = 38; y < 128; y += 8) g.fillRect(k * 128 + 10, y, 108, 1);
      }
      g.fillStyle = '#20252b'; g.fillRect(0, 0, w, 24);
      g.fillStyle = '#9fd3ff'; for (let k = 0; k < 16; k++) g.fillRect(k * 32 + 4, 6, 24, 12);
    });
    const glass = canvasTex(256, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fc6e6'); gr.addColorStop(1, '#30475e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(20,25,30,0.9)'; for (let k = 0; k <= 8; k++) g.fillRect(k * 32 - 2, 0, 4, h);
    });
    const white = new THREE.MeshStandardMaterial({ color: 0xe3e6ea, roughness: 0.7 });
    const gMat = new THREE.MeshStandardMaterial({ map: garage, roughness: 0.7 }), glMat = new THREE.MeshStandardMaterial({ map: glass, roughness: 0.1, metalness: 0.4 });
    for (let s = PIT.in; s < PIT.out; s += 20) {
      const i = idx(s + 10), len = 20 * DS;
      // box faces: +x points to +L. The garage doors (and the glass above) face the track.
      const face = (m) => ps > 0 ? [white, m, white, white, white, white] : [m, white, white, white, white, white];
      const ground = add(new THREE.BoxGeometry(14, 7, len), face(gMat));
      ground.castShadow = ground.receiveShadow = true;
      const p = at(i, d, 3.5); ground.position.copy(p); ground.rotation.y = yawAlong(i);
      const top = add(new THREE.BoxGeometry(12, 4, len), face(glMat));
      top.castShadow = true; top.position.copy(at(i, d + ps * 1, 9)); top.rotation.y = ground.rotation.y;
      const roof = add(new THREE.BoxGeometry(16, 0.5, len), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.6 }));
      roof.castShadow = true; roof.position.copy(at(i, d, 11.2)); roof.rotation.y = ground.rotation.y;
    }
  }
  {
    const crowd = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#3b4250'; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 16; row++) { g.fillStyle = row % 2 ? '#525a69' : '#474e5c'; g.fillRect(0, row * 16, w, 3); }
      const cols = ['#e33', '#fff', '#fc3', '#39f', '#eee', '#f80', '#3c6', '#d9d9d9', '#c22', '#245', '#fa0'];
      for (let row = 0; row < 16; row++) for (let x = 2; x < w; x += 5 + rnd() * 3) {
        if (rnd() < 0.12) continue;
        g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(x, row * 16 + 5, 3.4, 6);
        g.fillStyle = '#e8c9a6'; g.fillRect(x + 0.6, row * 16 + 3, 2.2, 2.2);
      }
    });
    const crowdMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 });
    const frame = new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.7 });
    const GAP = 1.6;                                        // just behind the fence
    const stand = (i, side, len) => {
      const g = new THREE.Group(); world.add(g);
      const deep = 14, high = 10;
      const seats = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(deep, high)), crowdMat);
      seats.rotation.x = -Math.atan2(high, deep); seats.position.set(0, high / 2 + 1.2, -deep / 2); seats.receiveShadow = true; g.add(seats);
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, high + 2, 0.6), frame); back.position.set(0, (high + 2) / 2, -deep - 0.3); back.castShadow = true; g.add(back);
      for (const sx of [-1, 1]) { const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.6, high + 2, deep), frame); sideW.position.set(sx * len / 2, (high + 2) / 2, -deep / 2); g.add(sideW); }
      const front = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 0.4), dark); front.position.set(0, 0.6, 0); g.add(front);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.5, deep + 4), dark); roof.position.set(0, high + 6, -deep / 2 + 1); roof.castShadow = true; g.add(roof);
      for (let x = -len / 2 + 2; x <= len / 2 - 2; x += 12) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.4, high + 6, 0.4), frame); col.position.set(x, (high + 6) / 2, -deep - 0.3); g.add(col);
      }
      // local +z faces the track; the stand rises away from it
      const corners = [];
      for (const a of [-len / 2, len / 2]) for (const dd of [B + GAP, B + GAP + deep]) corners.push(at(i, side * dd).addScaledVector(new THREE.Vector3(TX[i], 0, TZ[i]), a));
      if (!clear(corners)) { world.remove(g); return; }
      const p = at(i, side * (B + GAP)); g.position.copy(p);
      g.rotation.y = Math.atan2(-side * LX[i], -side * LZ[i]);
      g.updateMatrixWorld(true);
      if (T.stands) T.stands.push({ g, len, deep, high, i, side });          // trackside.js fills the seats with fans
    };
    const other = -PIT.side;
    for (let s = -110; s <= 40; s += 24) if (straight(s, 12)) stand(idx(s), other, 66);
    // more stands at the outside of the slowest corners
    const slow = [];
    for (let i = 0; i < N; i++) if (v[i] < v[(i + N - 1) % N] && v[i] <= v[(i + 1) % N] && v[i] < 40 && !inPit(i)) slow.push(i);
    for (const i of slow.slice(0, 7)) {
      const side = KAP[i] > 0 ? -1 : 1;
      for (const off of [-14, 14]) { const j = idx(i + off); stand(j, side, 40); }
    }
  }

  // ── overhead bridge with sponsor banner on the longest straight away from the pits
  {
    let best = -1, run = 0, bestRun = 0;
    for (let k = 0; k < 2 * N; k++) {
      const i = k % N;
      if (Math.abs(KAP[i]) < 0.0012 && !inPit(i)) { run++; if (run > bestRun) { bestRun = run; best = i - Math.floor(run / 2); } } else run = 0;
    }
    if (best >= 0 && bestRun > 30) {
      const i = idx(best), banner = canvasTex(1024, 128, (g, w, h) => {
        g.fillStyle = '#111317'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#e10600'; g.fillRect(0, 0, 40, h); g.fillRect(w - 40, 0, 40, h);
        g.fillStyle = '#fff'; g.font = 'italic 800 76px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(track.name.toUpperCase() + ' GRAND PRIX', w / 2, h / 2 + 4);
      }, false);
      const span = (B + 1) * 2, steel = new THREE.MeshStandardMaterial({ color: 0x30353c, metalness: 0.6, roughness: 0.45 });
      const deck = add(new THREE.BoxGeometry(span, 1.6, 3), [steel, steel, steel, steel, new THREE.MeshBasicMaterial({ map: banner }), new THREE.MeshBasicMaterial({ map: banner })]);
      deck.castShadow = true; deck.position.copy(at(i, 0, 8)); deck.rotation.y = yawAlong(i) + Math.PI / 2;
      for (const s of [1, -1]) { const t = add(new THREE.BoxGeometry(2, 9, 3), steel); t.castShadow = true; t.position.copy(at(i, s * (B + 1), 4.5)); t.rotation.y = deck.rotation.y; }
    }
  }

  // ── trees: round broadleaf trees and pines (or desert scrub), instanced and shaded per instance
  {
    const spots = [];
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
    const near = (x, z, r) => { for (let i = 0; i < N; i += 3) { const dx = x - PX[i], dz = z - PZ[i]; if (dx * dx + dz * dz < r * r) return true; } return false; };
    const want = Math.round(track.trees * 1.6);
    for (let tries = 0; spots.length < want && tries < 30000; tries++) {
      // clumps: half the trees are placed near an earlier one
      let x, z;
      if (spots.length && rnd() < 0.55) { const o = spots[Math.floor(rnd() * spots.length)]; x = o[0] + (rnd() - 0.5) * 26; z = o[1] + (rnd() - 0.5) * 26; }
      else { x = x0 - 300 + rnd() * (x1 - x0 + 600); z = z0 - 300 + rnd() * (z1 - z0 + 600); }
      if (!near(x, z, 38)) spots.push([x, z, 0.75 + rnd() * 0.8, rnd()]);
    }
    const blob = () => {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const s = 0.85 + rnd() * 0.3; p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); }
      return g;
    };
    const broadleaf = mergeGeometries([blob().scale(3.2, 2.8, 3.2).translate(0, 6.5, 0), blob().scale(2.4, 2.2, 2.4).translate(1.8, 5.4, 0.6),
      blob().scale(2.3, 2.1, 2.3).translate(-1.6, 5.6, -0.8), blob().scale(2, 1.8, 2).translate(0.2, 8.4, 0.3)].map(g => g.toNonIndexed()));
    broadleaf.computeVertexNormals();
    const pine = mergeGeometries([new THREE.ConeGeometry(3.4, 6, 8).translate(0, 5, 0), new THREE.ConeGeometry(2.7, 5, 8).translate(0, 8, 0),
      new THREE.ConeGeometry(1.8, 4, 8).translate(0, 10.8, 0)]);
    const scrub = mergeGeometries([blob().scale(1.6, 1, 1.6).translate(0, 0.8, 0), blob().scale(1.1, 0.8, 1.1).translate(1.2, 0.6, 0.4)].map(g => g.toNonIndexed()));
    scrub.computeVertexNormals();
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4130, roughness: 1 });
    const kinds = desert ? [[scrub, 1, 0.12]] : city ? [[broadleaf, 0.8, 0.3], [pine, 0.2, 0.3]] : [[broadleaf, 0.6, track.leaf], [pine, 0.4, track.leaf + 0.04]];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    let from = 0;
    for (const [geo, share, hue] of kinds) {
      const mine = spots.slice(from, from + Math.round(spots.length * share)); from += mine.length;
      if (!mine.length) continue;
      const leaves = new THREE.InstancedMesh(geo, leafMat, mine.length); leaves.castShadow = true;
      const trunks = desert ? null : new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.45, 4, 6).translate(0, 2, 0), trunkMat, mine.length);
      mine.forEach(([x, z, s, r], k) => {
        q.setFromAxisAngle(up, r * 6.28);
        m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.9 + r * 0.25), s));
        leaves.setMatrixAt(k, m4); if (trunks) trunks.setMatrixAt(k, m4);
        leaves.setColorAt(k, desert ? col.setHSL(0.16 + r * 0.06, 0.25, 0.35 + r * 0.1) : col.setHSL(hue + (r - 0.5) * 0.06, 0.42 + r * 0.15, 0.2 + rnd() * 0.12));
      });
      world.add(leaves); if (trunks) world.add(trunks);
    }
  }

  // ── horizon: a ring of hills (or mesas), plus a city skyline and sea for the harbour
  {
    const R = 1750, seg = 160, pos = [], colr = [], ind = [];
    const base = new THREE.Color(track.hills || '#5a7d5a'), top = base.clone().lerp(new THREE.Color(track.fog), 0.35);
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      let h = 0;
      for (const [f, amp, ph] of [[3, 0.5, 0.3], [7, 0.28, 1.7], [13, 0.14, 4.1], [29, 0.06, 2.2]]) h += amp * (0.5 + 0.5 * Math.sin(a * f + ph + track.name.length));
      h = desert ? (h > 0.55 ? 1 : h * 0.4) : h;                           // mesas: flat tops
      const hh = 60 + h * (desert ? 170 : 260);
      pos.push(x * R, -5, z * R, x * R * 0.98, hh, z * R * 0.98);
      colr.push(base.r * 0.8, base.g * 0.8, base.b * 0.8, top.r, top.g, top.b);
      if (k < seg) { const i = k * 2; ind.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(ind);
    g.computeVertexNormals();
    const hills = add(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    hills.position.set((Math.max(...PX) + Math.min(...PX)) / 2, 0, (Math.max(...PZ) + Math.min(...PZ)) / 2);
    T.horizon = hills;

    if (city) {
      const win = canvasTex(64, 128, (g2, w, h) => {
        g2.fillStyle = '#3c4552'; g2.fillRect(0, 0, w, h);
        for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) { g2.fillStyle = rnd() < 0.35 ? '#ffd9a0' : '#1f2630'; g2.fillRect(x, y, 5, 5); }
      });
      const bm = new THREE.MeshStandardMaterial({ map: win, roughness: 0.6, emissive: 0xffc070, emissiveMap: win, emissiveIntensity: 0.25 });
      const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), n = 180;
      const blocks = new THREE.InstancedMesh(box, bm, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
      for (let k = 0; k < n; k++) {
        const a = Math.PI * (0.15 + rnd() * 1.1), r = 900 + rnd() * 700;
        const w = 30 + rnd() * 60, h = 40 + rnd() * rnd() * 260;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 3);
        m4.compose(new THREE.Vector3(hills.position.x + Math.cos(a) * r, 0, hills.position.z + Math.sin(a) * r), q, new THREE.Vector3(w, h, w));
        blocks.setMatrixAt(k, m4);
      }
      world.add(blocks);
      // the sea, kept clear of the circuit (only beyond 700 m), on the side away from the skyline
      const sea = add(new THREE.RingGeometry(700, 2250, 64, 1, Math.PI * 1.3, Math.PI * 0.9), new THREE.MeshStandardMaterial({ color: 0x24506e, roughness: 0.15, metalness: 0.2 }));
      sea.rotation.x = -Math.PI / 2; sea.position.set(hills.position.x, 0.02, hills.position.z);
    }
  }
}

function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
