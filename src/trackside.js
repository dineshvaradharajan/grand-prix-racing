// Trackside life: advertising (fictional brands), marshal posts that wave real flags, and fans filling the
// grandstands who get up and cheer as the cars come by. Everything repeated is instanced or merged into one
// mesh, so the whole lot costs a handful of draw calls.
import * as THREE from 'three';

// Made-up sponsors: [name, background, text colour, accent]
const BRANDS = [
  ['GRAND PRIX RACING', '#e10600', '#ffffff', '#111111'],
  ['VOLTARIS ENERGY', '#0b1d3a', '#36d1ff', '#36d1ff'],
  ['KESTREL AIR', '#ffffff', '#c8102e', '#0b1d3a'],
  ['NOVALUBE', '#ffcc00', '#111111', '#e10600'],
  ['ORBITA TIMING', '#0f3d2e', '#e8d9a0', '#e8d9a0'],
  ['ZENTRO BANK', '#5a1fa8', '#ffffff', '#ffd400'],
  ['QUANTA CLOUD', '#111111', '#9cff3a', '#9cff3a'],
  ['RIVOLI CAFFE', '#6b3a1e', '#fff3d6', '#e0a050'],
];
const ROWS = BRANDS.length;

const SKIN = ['#f1c9a5', '#e0ac85', '#c68a62', '#8d5a3b', '#5b3a26', '#f6d7bd'].map(c => new THREE.Color(c));
const SHIRTS = ['#e10600', '#ff8000', '#1e41ff', '#00a19c', '#ffffff', '#ffd400', '#229971', '#111111', '#64c4ff', '#b6babd', '#e33', '#2b4562', '#ff87bc'].map(c => new THREE.Color(c));
const FAN_FLAGS = ['#e10600', '#ff8000', '#1e41ff', '#00d2be', '#229971', '#0093cc', '#ffffff', '#ffd400'].map(c => new THREE.Color(c));
const FLAG = { yellow: new THREE.Color('#ffd400'), blue: new THREE.Color('#1a6dff'), green: new THREE.Color('#16c35a') };

export function makeTrackside(T, lite, crowd = 1) {
  const { PX, PZ, TX, TZ, LX, LZ, KAP, N, DS, HW, WALL, PIT, track, canvasTex, idx, world } = T;
  const B = HW + WALL;
  let seed = track.name.length * 104729 + 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rel = i => (i > N / 2 ? i - N : i);
  const inPit = i => { const r = rel(i); return r > PIT.auto - 25 && r < PIT.end + 10; };
  const straightAt = (i, half = 4, lim = 0.002) => { for (let k = -half; k <= half; k++) if (Math.abs(KAP[idx(i + k)]) > lim) return false; return true; };
  // a point is usable if it is outside the barrier of every part of the circuit
  const clear = (x, z, m = 1) => { for (let i = 0; i < N; i += 2) { const dx = x - PX[i], dz = z - PZ[i]; if (dx * dx + dz * dz < (B + m) ** 2) return false; } return true; };
  const at = (i, d) => [PX[i] + LX[i] * d, PZ[i] + LZ[i] * d];
  const outsideOf = i => { let k = 0; for (let j = -30; j <= 30; j++) k += KAP[idx(i + j)]; return k > 0 ? -1 : 1; };

  // ── advertising: one texture with all the brands, every board in one merged mesh
  const atlas = canvasTex(1024, 1024, (g, w, h) => {
    const rh = h / ROWS;
    BRANDS.forEach(([name, bg, fg, acc], k) => {
      const y = k * rh;
      g.fillStyle = bg; g.fillRect(0, y, w, rh);
      g.fillStyle = acc; g.fillRect(0, y, 22, rh); g.fillRect(w - 22, y, 22, rh);
      g.fillStyle = fg; g.font = `italic 800 ${Math.round(rh * 0.62)}px "Arial Narrow", Arial, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, w / 2, y + rh / 2 + 4, w - 90);
    });
  }, false);
  const pos = [], uv = [], ind = [];
  // a board centred on track sample i at offset d, facing the track; w × h metres, bottom at y0
  const board = (i, d, y0, w, h, brand) => {
    const side = Math.sign(d), [cx, cz] = at(i, d), nx = -side * LX[i], nz = -side * LZ[i], rx = nz, rz = -nx;
    const v0 = 1 - (brand + 1) / ROWS + 0.004, v1 = 1 - brand / ROWS - 0.004, b = pos.length / 3;
    for (const [u, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push(cx + rx * (u - 0.5) * w + nx * 0.01, y0 + y * h, cz + rz * (u - 0.5) * w + nz * 0.01);
      uv.push(u, y ? v1 : v0);
    }
    ind.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  let brand = 0;
  // panels on the concrete wall along the straights, both sides, 8 m each, brands in runs of three
  for (const s of [1, -1]) {
    let run = 0;
    for (let i = 0; i < N; i += 3) {
      if (!straightAt(i, 2, 0.0045) || (s === PIT.side && inPit(i))) { run = 0; continue; }
      if (run++ % 3 === 0) brand = (brand + 1) % ROWS;
      board(i, s * (B - 0.03), 0.18, 3 * DS - 0.15, 0.78, brand);
    }
  }
  // big boards above the fence every ~165 m, alternating sides
  for (let i = 30, k = 0; i < N; i += 55, k++) {
    const s = k % 2 ? 1 : -1;
    if (!straightAt(i, 6) || (s === PIT.side && inPit(i))) continue;
    board(i, s * (B + 0.5), 4.5, 16, 2, (k * 3) % ROWS);
  }
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
    world.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas, side: THREE.DoubleSide })));
  }

  // ── marshal posts: a booth behind the fence with two marshals, one holding a flag
  const inv = new THREE.Matrix4(), pt = new THREE.Vector3();
  const inStand = (x, z) => (T.stands || []).some(st => { pt.set(x, 0, z).applyMatrix4(inv.copy(st.g.matrixWorld).invert()); return Math.abs(pt.x) < st.len / 2 + 3 && pt.z < 3 && pt.z > -st.deep - 3; });
  const posts = [];
  for (let i = 15; i < N; i += Math.round(130 / DS)) {
    const j = idx(i), s = inPit(j) ? -PIT.side : outsideOf(i);      // along the pit straight: on the far side
    const [x, z] = at(j, s * (B + 2.4));
    if (!clear(x, z, 1.6) || inStand(x, z)) continue;
    posts.push({ i: j, s, x, z, yaw: Math.atan2(-s * LX[j], -s * LZ[j]), flag: null, t: rnd() * 10 });
  }
  const P = posts.length;
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, n, shadow) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = !!shadow; world.add(m); return m; };
  const boothM = inst(new THREE.BoxGeometry(1.8, 2.3, 1.6).translate(0, 1.15, -1.2), new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.7 }), P, true);
  const roofM = inst(new THREE.BoxGeometry(2.2, 0.18, 2.0).translate(0, 2.4, -1.2), new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.6 }), P);
  const orange = new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.75 });
  const bodyGeo = new THREE.CapsuleGeometry(0.2, 1.05, 3, 8).translate(0, 0.73, 0), headGeo = new THREE.SphereGeometry(0.13, 10, 8).translate(0, 1.6, 0);
  const mBody = inst(bodyGeo, orange, P * 2, true), mHead = inst(headGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), P * 2);
  const poleM = inst(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 5).translate(0, 0.65, 0), new THREE.MeshStandardMaterial({ color: 0x333333 }), P);
  const clothGeo = new THREE.PlaneGeometry(0.95, 0.65, 6, 1).translate(0.475, 0.95, 0);
  const clothM = inst(clothGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), P);
  posts.forEach((p, k) => {
    dummy.position.set(p.x, 0, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    boothM.setMatrixAt(k, dummy.matrix); roofM.setMatrixAt(k, dummy.matrix);
    for (let m = 0; m < 2; m++) {
      const lx = m ? -0.7 : 0.75;
      dummy.position.set(p.x + Math.cos(p.yaw) * lx, 0, p.z - Math.sin(p.yaw) * lx); dummy.updateMatrix();
      mBody.setMatrixAt(k * 2 + m, dummy.matrix); mHead.setMatrixAt(k * 2 + m, dummy.matrix);
      mHead.setColorAt(k * 2 + m, SKIN[Math.floor(rnd() * SKIN.length)]);
    }
    p.hx = p.x + Math.cos(p.yaw) * 0.75 + Math.sin(p.yaw) * 0.2; p.hz = p.z - Math.sin(p.yaw) * 0.75 + Math.cos(p.yaw) * 0.2;
    clothM.setColorAt(k, FLAG.yellow);
  });

  // ── fans: every grandstand seat area filled with people, seated in rows facing the track. They stand up and
  // jump when cars come past: that motion runs in the vertex shader, so thousands of fans cost two draw calls.
  const seats = [], m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();
  for (const st of T.stands || []) {
    const rows = Math.round(Math.hypot(st.deep, st.high) / 0.95), per = Math.floor((st.len - 1.2) / 0.62);
    for (let r = 0; r < rows; r++) for (let c = 0; c < per; c++) {
      const u = (r + 0.5) / rows, x = -st.len / 2 + 0.6 + (c + 0.5) * (st.len - 1.2) / per;
      v3.set(x + (rnd() - 0.5) * 0.12, 1.2 + u * st.high, -u * st.deep - 0.25).applyMatrix4(st.g.matrixWorld);
      seats.push({ x: v3.x, y: v3.y, z: v3.z, yaw: st.g.rotation.y, i: idx(st.i + Math.round(x / DS) * (st.side > 0 ? -1 : 1)) });
    }
  }
  const cap = (lite ? 6000 : 15000) * crowd, keep = Math.min(1, cap / Math.max(1, seats.length));
  const fans = seats.filter(() => rnd() < keep);
  const F = fans.length;
  const fanBodyGeo = new THREE.CapsuleGeometry(0.24, 0.42, 1, 6).translate(0, 0.5, 0), fanHeadGeo = new THREE.IcosahedronGeometry(0.15, 0).translate(0, 1.07, 0);
  const aPh = new THREE.InstancedBufferAttribute(new Float32Array(F), 1), aExc = new THREE.InstancedBufferAttribute(new Float32Array(F), 1);
  aExc.setUsage(THREE.DynamicDrawUsage);
  for (let k = 0; k < F; k++) aPh.array[k] = rnd() * 6.283;
  for (const g of [fanBodyGeo, fanHeadGeo]) { g.setAttribute('aPh', aPh); g.setAttribute('aExc', aExc); }
  const uTime = { value: 0 };
  const cheer = m => { m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aPh;\nattribute float aExc;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  transformed.y += aExc * (0.38 + 0.22 * max(0.0, sin(uTime * 9.0 + aPh))) + 0.02 * sin(uTime * 1.7 + aPh);');
  }; return m; };
  const fBody = inst(fanBodyGeo, cheer(new THREE.MeshLambertMaterial()), F), fHead = inst(fanHeadGeo, cheer(new THREE.MeshLambertMaterial()), F);
  fans.forEach((f, k) => {
    dummy.position.set(f.x, f.y, f.z); dummy.rotation.set(0, f.yaw, 0); dummy.scale.setScalar(1.12); dummy.updateMatrix();
    fBody.setMatrixAt(k, dummy.matrix); fHead.setMatrixAt(k, dummy.matrix);
    fBody.setColorAt(k, SHIRTS[Math.floor(rnd() * SHIRTS.length)]); fHead.setColorAt(k, SKIN[Math.floor(rnd() * SKIN.length)]);
  });
  // the whole crowd is one object: keep three.js from culling it by the first fan's bounds
  fBody.frustumCulled = fHead.frustumCulled = false;
  // a few fans wave team flags above their heads
  const flagFans = fans.filter(() => rnd() < 0.05).slice(0, lite ? 120 : 400);
  const fFlag = inst(new THREE.PlaneGeometry(0.9, 0.6).translate(0.45, 1.75, 0), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), flagFans.length);
  fFlag.frustumCulled = false;
  flagFans.forEach((f, k) => fFlag.setColorAt(k, FAN_FLAGS[Math.floor(rnd() * FAN_FLAGS.length)]));
  for (const m of [mHead, clothM, fBody, fHead, fFlag]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  // how excited each part of the circuit is: rises as cars pass, decays
  const heat = new Float32Array(N);
  // the stretches of track under a waved yellow: from each yellow post to ~200 m past it (cars read this)
  const yellow = new Uint8Array(N);
  let t = 0, tick = 0;
  const near = (a, b, span) => ((a - b) % N + N) % N < span;

  // ── the flag marshal on a stand at the start/finish line, across from the pits: green at the start, yellow,
  // red, and the chequered flag at the end. Waved in a figure of eight; rolled up and held down otherwise.
  const fsd = -PIT.side, [fx, fz] = at(0, fsd * (B + 2.4)), toTrack = [-fsd * LX[0], -fsd * LZ[0]];
  const stand = new THREE.Group(); stand.position.set(fx, 0, fz); stand.rotation.y = Math.atan2(-toTrack[1], toTrack[0]); world.add(stand);
  const steelM = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.6, metalness: 0.5 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 2.2), steelM); deck.position.y = 2.6; stand.add(deck);
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), steelM); leg.position.set(a, 1.3, b); stand.add(leg); }
  for (const b of [-1.05, 1.05]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.06), steelM); rail.position.set(0, 3.6, b); stand.add(rail); }
  const rail2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.2), steelM); rail2.position.set(1.05, 3.6, 0); stand.add(rail2);
  const suitM = new THREE.MeshStandardMaterial({ color: 0xff7a00, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.9, 4, 10), suitM); body.position.set(0.1, 3.4, 0); stand.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })); head.position.set(0.1, 4.25, 0); stand.add(head);
  const arm = new THREE.Group(); arm.position.set(0.2, 3.85, 0.3); stand.add(arm);           // shoulder; +y up the pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), steelM); pole.position.y = 1.2; arm.add(pole);
  const chequer = canvasTex(256, 176, (g, w, h) => { const q = 32; for (let y = 0; y < h; y += q) for (let x = 0; x < w; x += q) { g.fillStyle = ((x + y) / q) % 2 ? '#111' : '#fff'; g.fillRect(x, y, q, q); } });
  const flagMats = { green: '#16c35a', yellow: '#ffd400', red: '#e10600' };
  for (const k in flagMats) flagMats[k] = new THREE.MeshLambertMaterial({ color: flagMats[k], side: THREE.DoubleSide });
  flagMats.chequered = new THREE.MeshLambertMaterial({ map: chequer, side: THREE.DoubleSide });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15, 6, 1).translate(0.85, 0, 0), flagMats.yellow); cloth.position.y = 1.9; arm.add(cloth);
  let lineT = 0;
  function waveLine(dt, f) {
    lineT += dt;
    cloth.visible = !!f; if (f) cloth.material = flagMats[f];
    if (f) { arm.rotation.set(Math.sin(lineT * 4.2) * 0.85, 0, Math.sin(lineT * 8.4) * 0.25); cloth.rotation.y = Math.PI / 2 + Math.sin(lineT * 11) * 0.35; }
    else arm.rotation.set(0, 0, 2.7);
  }

  function update(dt, ctx) {
    t += dt; tick++;
    const { cars, sc, player } = ctx;
    waveLine(dt, ctx.lineFlag || null);
    // ── crowd: cars passing raise the heat round them; the fans there get up and jump (in the shader)
    for (let i = 0; i < N; i++) heat[i] *= Math.exp(-dt * 0.7);
    for (const c of cars) if (!c.gone && !c.pit) { const ci = idx(c.prog); for (let k = -30; k <= 30; k += 5) { const j = idx(ci + k); heat[j] = Math.min(1, heat[j] + dt * (c.isPlayer ? 3 : 1.2)); } }
    uTime.value = t;
    if (tick % 3 === 0) { for (let k = 0; k < F; k++) aExc.array[k] = Math.max(0, heat[fans[k].i] - 0.15); aExc.needsUpdate = true; }
    if (!(lite && tick % 2)) {
      flagFans.forEach((f, k) => {
        const h = 0.3 + heat[f.i];
        dummy.position.set(f.x, f.y + heat[f.i] * 0.4, f.z); dummy.rotation.set(0, f.yaw + Math.sin(t * 6 + k) * 0.5 * h, Math.sin(t * 7 + k * 1.3) * 0.25 * h); dummy.scale.setScalar(1.12); dummy.updateMatrix();
        fFlag.setMatrixAt(k, dummy.matrix);
      });
      fFlag.instanceMatrix.needsUpdate = true;
    }
    // ── marshals: yellow for a stopped or crashed car in the next ~200 m, blue for a car about to be lapped
    let playerFlag = '';
    yellow.fill(0);
    const stopped = cars.filter(c => !c.gone && !c.pit && !c.finished && !c.isSC && (c.dnf || c.crashed || (ctx.racing && Math.abs(c.v) < 6)));
    posts.forEach((p, k) => {
      let flag = null;
      if (sc || stopped.some(c => near(idx(c.prog), p.i, Math.round(200 / DS)))) flag = 'yellow';
      else if (ctx.race) {
        for (const c of cars) {
          if (c.gone || c.pit || c.dnf || c.isSC || !near(idx(c.prog), idx(p.i - 8), 24)) continue;
          if (cars.some(o => o !== c && !o.pit && !o.dnf && o.prog - c.prog > N - 70 && o.prog - c.prog < N)) { flag = 'blue'; if (c === player) p.forPlayer = true; break; }
        }
      }
      if (flag !== 'blue') p.forPlayer = false;
      if (flag === 'yellow') for (let k = 0, n = Math.round(200 / DS); k < n; k++) yellow[(p.i + k) % N] = 1;
      if (flag !== p.flag) { p.flag = flag; if (flag) { clothM.setColorAt(k, FLAG[flag]); clothM.instanceColor.needsUpdate = true; } }
      // flag out and waving (arm sweeps the pole), or rolled up and held down
      const wave = flag ? Math.sin(t * 7 + p.t) * 0.7 : 0;
      dummy.position.set(p.hx, 1.15, p.hz); dummy.rotation.set(0, p.yaw + Math.PI / 2, flag ? -0.25 + wave : 2.6); dummy.scale.setScalar(1); dummy.updateMatrix();
      poleM.setMatrixAt(k, dummy.matrix);
      dummy.scale.set(1, flag ? 1 : 0, flag ? 1 : 0); dummy.updateMatrix();   // the cloth hangs from the top of the pole
      clothM.setMatrixAt(k, dummy.matrix);
      // the flag the player is about to drive past
      if (player && !playerFlag && flag && near(p.i, idx(player.prog), Math.round(120 / DS))) {
        if (flag === 'yellow' && !sc) playerFlag = 'YELLOW FLAG · SLOW DOWN, NO OVERTAKING';
        if (flag === 'blue' && p.forPlayer) playerFlag = 'BLUE FLAG · LET THE LEADERS THROUGH';
      }
    });
    poleM.instanceMatrix.needsUpdate = clothM.instanceMatrix.needsUpdate = true;
    return playerFlag;
  }
  update(0, { cars: [], sc: null, player: null });
  return { update, posts, yellow, side: outsideOf, counts: { posts: P, fans: F, seats: seats.length, stands: (T.stands || []).length, boards: ind.length / 6 } };
}
