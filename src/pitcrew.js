// A full pit crew for one stop, in team kit: a gunner, a tyre-off and a tyre-on man at each wheel, front and
// rear jack men, two men steadying the car, and a release light. update() plays the stop: jacks in and the car
// lifted, guns on, old tyres off, new tyres on, guns again, car dropped, light to green.
import * as THREE from 'three';
import { suitMaterials, suitUV } from './suits.js?v=2';

let G = null;
const geo = () => G || (G = {
  leg: suitUV(new THREE.CapsuleGeometry(0.1, 0.62, 3, 8)), shin: suitUV(new THREE.CapsuleGeometry(0.1, 0.34, 3, 8)),
  torso: suitUV(new THREE.CapsuleGeometry(0.19, 0.42, 3, 10)), arm: suitUV(new THREE.CapsuleGeometry(0.06, 0.5, 3, 6)),
  head: new THREE.SphereGeometry(0.14, 12, 10), visor: new THREE.BoxGeometry(0.2, 0.06, 0.08),
  tyre: new THREE.CylinderGeometry(0.33, 0.33, 0.34, 18).rotateZ(Math.PI / 2), band: new THREE.TorusGeometry(0.27, 0.025, 6, 20).rotateY(Math.PI / 2),
  gun: new THREE.BoxGeometry(0.09, 0.12, 0.34), bar: new THREE.BoxGeometry(0.08, 0.08, 1.3), pole: new THREE.CylinderGeometry(0.04, 0.05, 2.4, 8),
  lamp: new THREE.SphereGeometry(0.11, 12, 10),
});
const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.85 });
const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.7 });
const visorM = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.1, metalness: 0.6 });
const bandM = new Map();
const band = col => bandM.get(col) || bandM.set(col, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })).get(col);

// One crew member. kneel: down on one knee at a wheel. Faces local +z.
function person(m, helm, kneel) {
  const g = geo(), p = new THREE.Group();
  const add = (geom, mat, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geom, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; p.add(o); return o; };
  if (kneel) {
    add(g.shin, m.leg, -0.12, 0.12, -0.2, Math.PI / 2);   // shin flat on the ground
    add(g.shin, m.leg, -0.12, 0.38, 0.02, 0.2);             // thigh up from the knee
    add(g.shin, m.leg, 0.12, 0.28, 0.25, -0.15);            // other leg, foot forward
    add(g.torso, m.torso, 0, 0.9, 0.05, 0.25);
    add(g.head, helm, 0, 1.38, 0.15); add(g.visor, visorM, 0, 1.38, 0.27);
  } else {
    for (const x of [-0.12, 0.12]) add(g.leg, m.leg, x, 0.45, 0);
    add(g.torso, m.torso, 0, 1.2, 0);
    add(g.head, helm, 0, 1.72, 0.02); add(g.visor, visorM, 0, 1.72, 0.14);
  }
  // arms reach forward (towards the car)
  const y = kneel ? 1.05 : 1.38;
  for (const x of [-0.22, 0.22]) add(g.arm, m.arm, x, y - 0.12, 0.25, 1.2);
  return p;
}
function tyre(col) { const t = new THREE.Group(); t.add(new THREE.Mesh(geo().tyre, black)); for (const x of [-0.175, 0.175]) { const b = new THREE.Mesh(geo().band, band(col)); b.position.x = x; t.add(b); } return t; }

const lerp = (a, b, u) => a + (b - a) * Math.max(0, Math.min(1, u));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// team: whose crew. oldCol / newCol: compound colours of the tyres coming off and going on. emit(x, y, z): sparks.
export function makePitCrew(team, oldCol, newCol, emit) {
  const m = suitMaterials(team), helm = new THREE.MeshStandardMaterial({ color: team.secondary === '#141414' ? team.primary : team.secondary, roughness: 0.3, metalness: 0.1 });
  const g = new THREE.Group(), wheels = [];
  for (const [sx, wz] of [[1, 1.75], [-1, 1.75], [1, -1.85], [-1, -1.85]]) {
    const face = sx > 0 ? -Math.PI / 2 : Math.PI / 2;                 // looking in at the car
    const gun = person(m, helm, true); gun.position.set(sx * 1.35, 0, wz); gun.rotation.y = face; g.add(gun);
    const gb = new THREE.Mesh(geo().gun, steel); gb.position.set(0, 0.95, 0.55); gun.add(gb);
    const off = person(m, helm, false); off.rotation.y = face; g.add(off);
    const on = person(m, helm, false); on.rotation.y = face; g.add(on);
    const tOld = tyre(oldCol), tNew = tyre(newCol); g.add(tOld, tNew);
    wheels.push({ sx, wz, gun, off, on, tOld, tNew });
  }
  const jacks = [];
  for (const [z, dir] of [[4.0, Math.PI], [-3.8, 0]]) {
    const j = person(m, helm, false); j.position.set(0, 0, z); j.rotation.y = dir; g.add(j);
    const bar = new THREE.Mesh(geo().bar, steel); bar.position.set(0, 0.55, 0.75); bar.rotation.x = -0.35; j.add(bar);
    jacks.push(j);
  }
  for (const sx of [1, -1]) { const s = person(m, helm, false); s.position.set(sx * 1.2, 0, 0.25); s.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(s); }
  // release light on a pole beside the nose, facing the driver
  const pole = new THREE.Mesh(geo().pole, steel); pole.position.set(1.9, 1.2, 3.1); g.add(pole);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xff1a10 }), lamp = new THREE.Mesh(geo().lamp, lampMat); lamp.position.set(1.9, 2.45, 3.1); g.add(lamp);

  const tmp = new THREE.Vector3();
  let gunsOn = [false, false];
  // el: seconds since the car stopped; total: length of the service; returns how far the car is lifted (0..1)
  function update(el, total) {
    const tyresEnd = Math.min(total - 0.35, 2.0), done = el >= total - 0.15;
    const offU = (el - 0.35) / 0.4, onU = (el - 0.85) / Math.max(0.3, tyresEnd - 0.95);
    for (const w of wheels) {
      const out = w.sx;
      // old tyre: pulled off the hub and carried out behind the gunner
      w.tOld.position.set(lerp(out * 0.85, out * 2.25, offU), lerp(0.33, 0.45, offU), lerp(w.wz, w.wz + 0.85, offU));
      w.tOld.visible = el > 0.3;
      w.off.position.set(lerp(out * 1.6, out * 2.6, offU), 0, lerp(w.wz + 0.55, w.wz + 1.05, offU));
      // new tyre: brought in from in front of the gunner and pushed onto the hub
      w.tNew.position.set(lerp(out * 2.0, out * 0.86, onU), lerp(0.45, 0.33, onU), lerp(w.wz - 0.85, w.wz, onU));
      w.on.position.set(lerp(out * 2.5, out * 1.55, onU), 0, lerp(w.wz - 1.0, w.wz - 0.55, onU));
      w.tNew.visible = !done || onU < 1;
    }
    // wheel guns: loosening as the tyres come off, tightening as the new ones go on
    const g0 = el > 0.3 && el < 0.45, g1 = el > tyresEnd - 0.2 && el < tyresEnd;
    if (emit && ((g0 && !gunsOn[0]) || (g1 && !gunsOn[1]))) for (const w of wheels) { tmp.set(w.sx * 0.95, 0.35, w.wz); g.localToWorld(tmp); emit(tmp.x, tmp.y, tmp.z); }
    gunsOn = [g0, g1];
    lampMat.color.set(done ? 0x22ff44 : 0xff1a10);
    return el < 0.3 ? el / 0.3 : el > total - 0.3 ? Math.max(0, (total - el) / 0.3) : 1;
  }
  update(0, 3);
  // the tyre choice can come after the car has stopped: recolour the new tyres' compound bands
  const setNew = col => { for (const w of wheels) w.tNew.children.forEach((b, i) => { if (i) b.material = band(col); }); };
  return { group: g, update, setNew };
}
