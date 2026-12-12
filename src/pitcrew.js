// A full pit crew for one stop, in team kit: a gunner, a tyre-off and a tyre-on man at each wheel, front and
// rear jack men, two men steadying the car, and a release light. Every person has jointed hips, knees,
// shoulders and elbows, so they crouch, carry tyres, walk, lean on the jacks and signal like real people.
// update() plays the stop: crew ready before the car arrives, jacks in and the car lifted, guns on, old tyres
// pulled off and carried away, new tyres pushed on, guns again, each gunner's hand up when his wheel is done,
// car dropped, light to green, front jack man steps aside, everyone stands up.
import * as THREE from 'three';
import { suitMaterials, suitUV } from './suits.js?v=2';

let G = null;
const geo = () => G || (G = {
  thigh: suitUV(new THREE.CapsuleGeometry(0.085, 0.3, 3, 8)), shin: suitUV(new THREE.CapsuleGeometry(0.075, 0.32, 3, 8)),
  torso: suitUV(new THREE.CapsuleGeometry(0.18, 0.32, 3, 10)), upper: suitUV(new THREE.CapsuleGeometry(0.06, 0.2, 3, 6)),
  fore: suitUV(new THREE.CapsuleGeometry(0.052, 0.2, 3, 6)), hand: new THREE.SphereGeometry(0.06, 8, 6),
  boot: new THREE.BoxGeometry(0.11, 0.08, 0.25), head: new THREE.SphereGeometry(0.14, 12, 10), visor: new THREE.BoxGeometry(0.2, 0.06, 0.08),
  tyre: new THREE.CylinderGeometry(0.33, 0.33, 0.34, 18).rotateZ(Math.PI / 2), band: new THREE.TorusGeometry(0.27, 0.025, 6, 20).rotateY(Math.PI / 2),
  gun: new THREE.BoxGeometry(0.1, 0.12, 0.34), bar: new THREE.BoxGeometry(0.08, 0.08, 1.3), pole: new THREE.CylinderGeometry(0.04, 0.05, 2.4, 8),
  lamp: new THREE.SphereGeometry(0.11, 12, 10),
});
const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.85 });
const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.7 });
const visorM = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.1, metalness: 0.6 });
const bandM = new Map();
const band = col => bandM.get(col) || bandM.set(col, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })).get(col);

// ── one person: a jointed rig. Faces local +z. Limbs hang down; a negative x rotation swings them forward.
function rig(m, helm) {
  const g = geo(), root = new THREE.Group(), hips = new THREE.Group();
  hips.position.y = 0.92; root.add(hips);
  const mesh = (geom, mat, parent, x, y, z) => { const o = new THREE.Mesh(geom, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };
  const legs = [-1, 1].map(s => {
    const hip = joint(hips, s * 0.11, 0, 0); mesh(g.thigh, m.leg, hip, 0, -0.22, 0);
    const knee = joint(hip, 0, -0.44, 0); mesh(g.shin, m.leg, knee, 0, -0.22, 0); mesh(g.boot, black, knee, 0, -0.46, 0.06);
    return { hip, knee };
  });
  const torso = joint(hips, 0, 0, 0); mesh(g.torso, m.torso, torso, 0, 0.32, 0);
  const arms = [-1, 1].map(s => {
    const sh = joint(torso, s * 0.25, 0.56, 0); mesh(g.upper, m.arm, sh, 0, -0.15, 0);
    const el = joint(sh, 0, -0.3, 0); mesh(g.fore, m.arm, el, 0, -0.14, 0); mesh(g.hand, black, el, 0, -0.3, 0);
    return { sh, el, s };
  });
  const head = joint(torso, 0, 0.8, 0); mesh(g.head, helm, head, 0, 0, 0); mesh(g.visor, visorM, head, 0, 0, 0.11);
  return { root, hips, legs, torso, arms, head, ph: Math.random() * 6 };
}

// Poses: hip height, torso lean, and joint angles [left, right].
const P0 = { y: 0.92, lean: 0, hip: [0, 0], knee: [0, 0], sh: [0.05, 0.05], el: [-0.25, -0.25], spread: 0.12, turn: 0 };
const pose = o => ({ ...P0, ...o });
const STAND = pose({});
const READY = pose({ y: 0.86, lean: 0.25, hip: [-0.35, -0.35], knee: [0.55, 0.55], sh: [-0.5, -0.5], el: [-0.6, -0.6] });
const CROUCH = pose({ y: 0.55, lean: 0.55, hip: [-1.5, -1.5], knee: [2.0, 2.0], sh: [-0.95, -0.95], el: [-0.2, -0.2], spread: 0.25 });
const CARRY = pose({ y: 0.9, lean: 0.08, sh: [-0.55, -0.55], el: [-1.0, -1.0], spread: 0.3 });
const KNEEL = pose({ y: 0.5, lean: 0.3, hip: [-1.45, 0.05], knee: [1.45, 1.5], sh: [-1.2, -1.25], el: [-0.35, -0.3] });
const JACK = pose({ y: 0.9, lean: 0.12, sh: [-0.75, -0.75], el: [-0.45, -0.45] });
const HEAVE = pose({ y: 0.84, lean: -0.3, hip: [-0.5, 0.35], knee: [0.6, 0.2], sh: [-0.95, -0.95], el: [-0.15, -0.15] });
const HOLD = pose({ y: 0.88, lean: 0.35, hip: [-0.25, -0.25], knee: [0.35, 0.35], sh: [-1.1, -1.1], el: [-0.2, -0.2] });

const cl = u => Math.max(0, Math.min(1, u));
const lerp = (a, b, u) => a + (b - a) * cl(u);
const ease = u => { u = cl(u); return u * u * (3 - 2 * u); };
function mix(a, b, u) {
  u = ease(u); const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * u) : a[k] + (b[k] - a[k]) * u;
  return o;
}
// walk: legs swing and the body bobs; amp 0..1
function walk(p, ph, amp) {
  if (amp <= 0) return p;
  const s = Math.sin(ph), o = { ...p, hip: [...p.hip], knee: [...p.knee] };
  o.hip[0] += -0.45 * s * amp; o.hip[1] += 0.45 * s * amp;
  o.knee[0] += 0.7 * Math.max(0, s) * amp; o.knee[1] += 0.7 * Math.max(0, -s) * amp;
  o.y -= 0.035 * Math.abs(Math.cos(ph)) * amp;
  return o;
}
function apply(R, o, t) {
  const br = Math.sin(t * 1.7 + R.ph);                 // breathing and a little sway: nobody stands perfectly still
  R.hips.position.y = o.y + 0.006 * br; R.torso.rotation.x = o.lean + 0.02 * br; R.torso.rotation.z = 0.02 * Math.sin(t * 0.6 + R.ph);
  R.legs.forEach((l, i) => { l.hip.rotation.x = o.hip[i]; l.knee.rotation.x = o.knee[i]; });
  R.arms.forEach((a, i) => { a.sh.rotation.x = o.sh[i]; a.sh.rotation.z = a.s * o.spread; a.el.rotation.x = o.el[i]; });
  R.head.rotation.y = o.turn + 0.15 * Math.sin(t * 0.4 + R.ph * 2); R.head.rotation.x = -o.lean * 0.5;
}
function tyre(col) { const t = new THREE.Group(); t.add(new THREE.Mesh(geo().tyre, black)); for (const x of [-0.175, 0.175]) { const b = new THREE.Mesh(geo().band, band(col)); b.position.x = x; t.add(b); } return t; }

// team: whose crew. oldCol / newCol: compound colours of the tyres coming off and going on. emit(x, y, z): sparks.
export function makePitCrew(team, oldCol, newCol, emit) {
  const m = suitMaterials(team), helm = new THREE.MeshStandardMaterial({ color: team.secondary === '#141414' ? team.primary : team.secondary, roughness: 0.3, metalness: 0.1 });
  const g = new THREE.Group(), wheels = [];
  const put = (R, x, z, yaw) => { R.root.position.set(x, 0, z); R.root.rotation.y = yaw; };
  // wheel order: front-left, front-right, rear-left, rear-right (+x is the car's left)
  for (const [sx, wz] of [[1, 1.75], [-1, 1.75], [1, -1.85], [-1, -1.85]]) {
    const face = sx > 0 ? -Math.PI / 2 : Math.PI / 2;                 // looking in at the car
    const gun = rig(m, helm); put(gun, sx * 1.32, wz, face); g.add(gun.root);
    const gb = new THREE.Mesh(geo().gun, steel); gb.position.set(0, -0.32, 0.12); gb.rotation.x = Math.PI / 2; gun.arms[1].el.add(gb);
    const off = rig(m, helm), on = rig(m, helm); g.add(off.root, on.root);
    const tOld = tyre(oldCol), tNew = tyre(newCol); g.add(tOld, tNew);
    wheels.push({ sx, wz, sz: Math.sign(wz), gun, gb, off, on, tOld, tNew, late: Math.random() * 0.22 });
  }
  wheels[Math.floor(Math.random() * 4)].late = 0.25;                  // one wheel is always the last one
  const jacks = [];
  for (const [z, dir] of [[4.0, Math.PI], [-3.8, 0]]) {
    const R = rig(m, helm); put(R, 0, z, dir); g.add(R.root);
    const bar = new THREE.Mesh(geo().bar, steel); bar.position.set(0, 0.5, 0.78); bar.rotation.x = -0.35; R.root.add(bar);
    jacks.push({ R, z, bar });
  }
  const steady = [1, -1].map(sx => { const R = rig(m, helm); put(R, sx * 1.15, 0.25, sx > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(R.root); return R; });
  // release light on a pole beside the nose, facing the driver
  const pole = new THREE.Mesh(geo().pole, steel); pole.position.set(1.9, 1.2, 3.1); g.add(pole);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xff1a10 }), lamp = new THREE.Mesh(geo().lamp, lampMat); lamp.position.set(1.9, 2.45, 3.1); g.add(lamp);

  const tmp = new THREE.Vector3(), fired = new Set();
  const spark = w => { if (!emit) return; tmp.set(w.sx * 0.95, 0.35, w.wz); g.localToWorld(tmp); emit(tmp.x, tmp.y, tmp.z); };
  // A tyre man holds the tyre from beside it: crouched at hub height, standing to carry it. Walks while it moves.
  function carrier(R, tx, ty, tz, ox, oz, moving, t) {
    const x = tx + ox, z = tz + oz;
    R.root.position.set(x, 0, z); R.root.rotation.y = Math.atan2(tx - x, tz - z);
    const k = (ty - 0.33) / (0.8 - 0.33);
    apply(R, walk(mix(CROUCH, CARRY, k), t * 9 + R.ph, moving ? 0.6 * cl(k * 2) : 0), t);
  }
  // el: seconds since the car stopped (negative: the car is still coming); total: length of the service;
  // slow: index of a wheel with a stuck nut (its gun runs until the end). Returns how far the car is lifted (0..1).
  function update(el, total, slow = -1) {
    const t = performance.now() / 1000;
    const tyresEnd = Math.min(total - 0.35, 2.0), done = el >= total - 0.15, after = el - total;
    const offU = (el - 0.35) / 0.4;
    for (let k = 0; k < 4; k++) {
      const w = wheels[k], out = w.sx, sz = w.sz;
      const doneAt = k === slow ? total - 0.35 : Math.min(total - 0.35, tyresEnd - 0.25 + w.late);
      const onEnd = Math.min(doneAt - 0.2, tyresEnd - 0.3 + w.late * 0.6), onU = (el - 0.85) / Math.max(0.3, onEnd - 0.85);
      // old tyre: pulled off the hub, lifted and carried out behind
      const oU = ease(offU);
      const ox = lerp(out * 0.86, out * 2.3, oU), oy = lerp(0.33, 0.8, oU), oz = lerp(w.wz, w.wz + sz * 0.9, oU);
      w.tOld.position.set(ox, oy, oz); w.tOld.visible = el > 0.3;
      carrier(w.off, ox, oy, oz, out * 0.42, sz * 0.42, offU > 0 && offU < 1, t);
      // new tyre: held ready at waist height, then crouched and pushed onto the hub
      const nU = ease(onU);
      const nx = lerp(out * 2.0, out * 0.86, nU), ny = lerp(0.8, 0.33, (onU - 0.4) / 0.6), nz = lerp(w.wz - sz * 0.9, w.wz, nU);
      w.tNew.position.set(nx, ny, nz); w.tNew.visible = !done || onU < 1;
      if (onU < 1) carrier(w.on, nx, ny, nz, out * 0.42, -sz * 0.42, onU > 0, t);
      else if (after > 0.2) { w.on.root.position.x = out * lerp(1.28, 2.4, (after - 0.2) / 0.8); apply(w.on, walk(STAND, t * 9 + w.on.ph, after < 1 ? 0.6 : 0), t); }
      else apply(w.on, mix(CROUCH, STAND, (el - doneAt) / 0.5), t);
      // gunner: kneeling at the hub, leaning in on the gun; his hand goes up the moment his wheel is secure
      const gunning = (el > 0.3 && el < 0.45) || (el > onEnd - 0.05 && el < doneAt);
      let p = { ...KNEEL, lean: KNEEL.lean + (gunning ? 0.12 : 0) };
      if (el > doneAt + 0.05) p = { ...p, sh: [-2.9, p.sh[1]], el: [0, p.el[1]] };
      if (after > 0.35) p = mix(p, STAND, (after - 0.35) / 0.5);
      apply(w.gun, p, t);
      w.gb.rotation.z = gunning ? Math.sin(t * 90) * 0.06 : 0;
      if (el > 0.3 && !fired.has('a' + k)) { fired.add('a' + k); spark(w); }
      if (el > onEnd - 0.05 && el > 0.85 && !fired.has('b' + k)) { fired.add('b' + k); spark(w); }
      if (k === slow && el > onEnd + 0.3 && el < doneAt && Math.random() < 0.06) spark(w);   // the gun fighting a stuck nut
    }
    // jack men: ready, heave the car up, hold, drop it; the front one then swings out of the car's way
    const lift = el < 0 ? 0 : el < 0.3 ? el / 0.3 : el > total - 0.3 ? Math.max(0, (total - el) / 0.3) : 1;
    for (const J of jacks) {
      let p = el < 0 ? READY : el < 0.3 ? mix(JACK, HEAVE, el / 0.3) : lift > 0.5 ? HEAVE : JACK;
      J.bar.rotation.x = -0.35 + 0.25 * lift;
      if (J.z > 0 && after > -0.25) {                                  // front jack man steps aside to let the car out
        const u = (after + 0.25) / 0.6;
        J.R.root.position.x = lerp(0, 1.8, u); p = walk(JACK, t * 10 + J.R.ph, u < 1 ? 0.7 : 0);
      }
      apply(J.R, p, t);
    }
    for (const R of steady) apply(R, el < 0 ? READY : after > 0.2 ? mix(HOLD, STAND, (after - 0.2) / 0.5) : HOLD, t);
    lampMat.color.set(done ? 0x22ff44 : 0xff1a10);
    return lift;
  }
  update(-1, 3);
  // the tyre choice can come after the car has stopped: recolour the new tyres' compound bands
  const setNew = col => { for (const w of wheels) w.tNew.children.forEach((b, i) => { if (i) b.material = band(col); }); };
  return { group: g, update, setNew };
}
