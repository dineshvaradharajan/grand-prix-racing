// Podium ceremony after a race, as at a real grand prix: the podium is a balcony on the pit building, up at the
// paddock club level above the garages, looking down on the pit straight where the fans gather on the track.
// The top three wave and lift their trophies, champagne spray, confetti and fireworks; the camera starts down
// in the crowd and rises to the balcony. All built in code.
import * as THREE from 'three';
import { suitFor, helmetArt, suitUV } from './suits.js?v=3';


export function makePodium({ scene, fx, canvasTex }) {
  let group = null, people = [], t = 0, fwT = 0, fans = null;
  const tmp = new THREE.Vector3();

  function person(team, driver, k) {
    const g = new THREE.Group();
    const { torso: suit, arm: sleeve, leg: trim, glove } = suitFor(team, driver);   // team race suit (src/suits.js)
    const pic = helmetArt(driver), helm = pic || new THREE.MeshStandardMaterial({ color: driver.helmet[0], roughness: 0.3, metalness: 0.1 });
    const visor = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.1, metalness: 0.6 });
    const stripe = new THREE.MeshStandardMaterial({ color: driver.helmet[1], roughness: 0.4 });
    const leg = suitUV(new THREE.CapsuleGeometry(0.11, 0.62, 4, 10));
    for (const sx of [-0.12, 0.12]) { const l = new THREE.Mesh(leg, trim); l.position.set(sx, 0.42, 0); l.castShadow = true; g.add(l); }
    const torso = new THREE.Mesh(suitUV(new THREE.CapsuleGeometry(0.22, 0.5, 4, 12)), suit); torso.position.y = 1.18; torso.castShadow = true; g.add(torso);
    // helmet in the driver's colours, with a dark visor and a stripe
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), helm); head.position.y = 1.74; head.scale.set(1, 1.05, 1.1); head.castShadow = true; g.add(head);
    const vis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.1), visor); vis.position.set(0, 1.75, 0.15); g.add(vis);
    const str = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 6, 24), stripe); str.position.y = 1.83; str.rotation.x = Math.PI / 2; if (!pic) g.add(str);
    const arms = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 0.3, 1.5, 0);
      const arm = new THREE.Mesh(suitUV(new THREE.CapsuleGeometry(0.075, 0.5, 4, 8)), sleeve); arm.position.y = -0.3; arm.castShadow = true; pivot.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), glove); hand.position.y = -0.62; pivot.add(hand);
      g.add(pivot); arms.push(pivot);
    }
    // trophy in the right hand, champagne bottle in the left
    const metal = [0xd4af37, 0xc0c4c8, 0xb0703a][k];
    const pts = [[0, 0], [0.09, 0], [0.09, 0.03], [0.03, 0.06], [0.03, 0.16], [0.06, 0.2], [0.13, 0.3], [0.15, 0.42], [0.0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ color: metal, metalness: 0.9, roughness: 0.22, side: THREE.DoubleSide }));
    cup.scale.setScalar(k ? 1.1 : 1.45); cup.position.set(0, -0.7, 0); cup.rotation.x = Math.PI; arms[1].add(cup);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 10), new THREE.MeshStandardMaterial({ color: 0x0f3b22, roughness: 0.3, metalness: 0.2 }));
    bottle.position.set(0, -0.74, 0.05); bottle.visible = false; arms[0].add(bottle);
    return { g, arms, cup, bottle, k, phase: k * 1.3 };
  }

  function stepTex(n, h) {
    return canvasTex(256, Math.round(256 * h / 2.4), (g, w, hh) => {
      g.fillStyle = '#f4f5f7'; g.fillRect(0, 0, w, hh);
      g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, 10);
      g.fillStyle = '#16191d'; g.font = `italic 900 ${Math.min(150, hh * 0.8)}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(n, w / 2, hh / 2 + 6);
    }, false);
  }
  function backdropTex(name) {
    return canvasTex(1024, 448, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0f1724'); gr.addColorStop(1, '#1d2b45'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) for (let y = h - 64; y < h; y += 32) { g.fillStyle = ((x + y) / 32) % 2 ? '#ffffff' : '#111111'; g.fillRect(x, y, 32, 32); }
      g.fillStyle = '#c8102e'; g.fillRect(0, h - 72, w, 8);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'italic 900 92px Arial, sans-serif'; g.fillText(name.toUpperCase(), w / 2, 150);
      g.font = '800 54px Arial, sans-serif'; g.fillStyle = '#ffd400'; g.fillText('GRAND PRIX', w / 2, 250);
    }, false);
  }

  function fascia(trackName) {
    return canvasTex(1024, 96, (g, w, h) => {
      g.fillStyle = '#0f1724'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8102e'; g.fillRect(0, h - 8, w, 8);
      g.fillStyle = '#ffffff'; g.font = 'italic 900 50px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`PADDOCK CLUB  ·  ${trackName.toUpperCase()} GRAND PRIX`, w / 2, h / 2 - 2);
    }, false);
  }
  // fans on the track below the balcony: simple instanced people in all colours, jumping and waving
  function makeFans(f) {
    const n = f.n, body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.75, 3, 8), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe0b18f, roughness: 0.7 }), n);
    const arm = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.05, 0.5, 2, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const cols = ['#e10600', '#ff8000', '#1e41ff', '#00a19c', '#ffffff', '#ffd400', '#229971', '#111111', '#64c4ff', '#e33', '#ff87bc'].map(c => new THREE.Color(c));
    const spots = [];
    for (let k = 0; k < n; k++) {
      // denser towards the front, right under the balcony
      const z = f.z0 + Math.pow(Math.random(), 1.6) * (f.z1 - f.z0), x = (Math.random() - 0.5) * f.w * (0.55 + 0.45 * (z - f.z0) / (f.z1 - f.z0));
      const c = cols[k % cols.length]; body.setColorAt(k, c); arm.setColorAt(k, c);
      spots.push({ x, z, ph: Math.random() * 6, jump: Math.random() < 0.4, wave: Math.random() < 0.6 });
    }
    const g = new THREE.Group(); g.add(body, head, arm); g.position.y = f.y;
    return { g, body, head, arm, spots, m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), one: new THREE.Vector3(1, 1, 1), v: new THREE.Vector3() };
  }
  function updateFans(F, t) {
    const { body, head, arm, spots, m, q, e, one, v } = F;
    spots.forEach((s, k) => {
      const y = s.jump ? Math.max(0, Math.sin(t * 6 + s.ph)) * 0.25 : 0.02 * Math.sin(t * 3 + s.ph);
      const yaw = Math.atan2(-s.x, -s.z);                                  // everyone looks at the podium
      q.setFromEuler(e.set(0, yaw, 0)); m.compose(v.set(s.x, 0.6 + y, s.z), q, one); body.setMatrixAt(k, m);
      m.compose(v.set(s.x, 1.3 + y, s.z), q, one); head.setMatrixAt(k, m);
      // one arm up, waving
      q.setFromEuler(e.set(0, yaw, s.wave ? 2.7 + 0.35 * Math.sin(t * 7 + s.ph) : 0.2));
      m.compose(v.set(s.x + Math.cos(yaw) * 0.25, 1.15 + y + (s.wave ? 0.3 : 0), s.z - Math.sin(yaw) * 0.25), q, one); arm.setMatrixAt(k, m);
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = arm.instanceMatrix.needsUpdate = true;
  }
  function show(pos, yaw, top3, trackName, fanArea) {
    hide();
    group = new THREE.Group(); group.position.copy(pos); group.rotation.y = yaw; scene.add(group);
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.8 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 9), dark); base.position.set(0, 0.15, 1.5); base.receiveShadow = true; group.add(base);
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(10, 0.04, 7), new THREE.MeshStandardMaterial({ color: 0xa3101f, roughness: 0.9 }));
    carpet.position.set(0, 0.32, 2); carpet.receiveShadow = true; group.add(carpet);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(16, 5.2), new THREE.MeshBasicMaterial({ map: backdropTex(trackName) }));
    back.position.set(0, 2.9, -1.6); group.add(back);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(16.4, 5.6, 0.3), dark); frame.position.set(0, 2.9, -1.8); group.add(frame);
    // the balcony: a glass balustrade with a steel rail, a deep fascia under the floor, and a roof canopy
    const glass = new THREE.Mesh(new THREE.BoxGeometry(16, 1.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x9fc6e6, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 }));
    glass.position.set(0, 0.85, 5.95); group.add(glass);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(16.1, 0.07, 0.12), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.8, roughness: 0.25 }));
    rail.position.set(0, 1.4, 5.95); group.add(rail);
    for (const sx of [-8, 8]) { const side = glass.clone(); side.scale.set(9 / 16, 1, 1); side.rotation.y = Math.PI / 2; side.position.set(sx, 0.85, 1.5); group.add(side); }
    const fas = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.3, 0.35), [dark, dark, dark, dark, new THREE.MeshBasicMaterial({ map: fascia(trackName) }), dark]);
    fas.position.set(0, -0.5, 6.05); group.add(fas);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(17, 0.25, 4), dark); canopy.position.set(0, 6.0, 0.2); canopy.castShadow = true; group.add(canopy);
    if (fanArea) { fans = makeFans(fanArea); group.add(fans.g); updateFans(fans, 0); }
    const steps = [[0, 1.5, '1'], [-2.5, 1.0, '2'], [2.5, 0.65, '3']];
    people = [];
    steps.forEach(([x, h, n], k) => {
      const top = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.6 }), front = new THREE.MeshBasicMaterial({ map: stepTex(n, h) });
      const blk = new THREE.Mesh(new THREE.BoxGeometry(2.4, h, 2), [top, top, top, top, front, top]);
      blk.position.set(x, 0.32 + h / 2, 0); blk.castShadow = blk.receiveShadow = true; group.add(blk);
      if (!top3[k]) return;
      const p = person(top3[k].team, top3[k].driver, k);
      p.g.position.set(x, 0.32 + h, 0.1); group.add(p.g); people.push(p);
      // name plate in front of each step
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.42), new THREE.MeshBasicMaterial({ map: canvasTex(512, 96, (g, w, hh) => {
        g.fillStyle = top3[k].team.primary; g.fillRect(0, 0, w, hh); g.fillStyle = top3[k].team.accent; g.fillRect(0, hh - 10, w, 10);
        const d = top3[k].driver, light = new THREE.Color(top3[k].team.primary).getHSL({}).l > 0.6;
        g.fillStyle = light ? '#111' : '#fff'; g.font = '900 52px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(d.last.toUpperCase(), w / 2, hh / 2 - 2);
      }, false) }));
      plate.position.set(x, 0.32 + h + 0.02, 1.02); plate.rotation.x = -0.35; group.add(plate);
    });
    // flagpoles behind
    for (const x of [-6.5, -5.5, 5.5, 6.5]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 9, 6), new THREE.MeshStandardMaterial({ color: 0xbfc3c8, metalness: 0.7, roughness: 0.3 }));
      pole.position.set(x, 4.5, -2.4); group.add(pole);
    }
    t = 0; fwT = 1.5;
    group.updateMatrixWorld(true);
  }
  function hide() { if (group) { scene.remove(group); group = null; people = []; fans = null; } }

  const world = (x, y, z) => tmp.set(x, y, z).applyMatrix4(group.matrixWorld);
  const vdir = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z)).sub(group.position);
  function update(dt) {
    if (!group) return;
    t += dt;
    if (fans) updateFans(fans, t);
    for (const p of people) {
      const [L, R] = p.arms, wave = Math.sin(t * 5 + p.phase);
      // 0–4 s waving · 4–9 s trophy lifted high · then champagne
      if (t < 4) { L.rotation.z = -2.5 - 0.3 * wave; R.rotation.z = 2.5 + 0.3 * Math.sin(t * 5 + p.phase + 1); p.cup.visible = false; }
      else if (t < 9) { p.cup.visible = true; const up = Math.min(1, (t - 4) * 2); R.rotation.z = 0.6 + up * 2.3 + 0.1 * wave; L.rotation.z = -0.4 - 0.2 * wave; }
      else {
        p.cup.visible = false; p.bottle.visible = true;
        L.rotation.z = -1.9 - 0.25 * Math.sin(t * 9 + p.phase); L.rotation.x = -0.6; R.rotation.z = 0.9 + 0.3 * wave;
        // champagne: a foamy stream from the bottle neck, sprayed at the others and the crowd
        if (t < 22) {
          const hand = world(0, 0, 0); p.bottle.getWorldPosition(hand);
          const aim = vdir(-0.4 * Math.sin(t * 1.7 + p.phase) + (p.k === 1 ? 0.5 : p.k === 2 ? -0.5 : 0), 0.9, 0.9);
          for (let e = 0; e < 4; e++) fx.emit(e % 2 === 0, hand.x, hand.y + 0.25, hand.z, aim.x * 7 + (Math.random() - 0.5) * 1.5, aim.y * 7 + Math.random(), aim.z * 7 + (Math.random() - 0.5) * 1.5,
            0.9 + Math.random() * 0.5, 0.08, 0.35, 1, 0.95, 0.78, 0.55, 0.6, 9);
        }
      }
    }
    // confetti over the podium
    if (t < 25) for (let e = 0; e < 3; e++) {
      const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.6), q = world((Math.random() - 0.5) * 12, 9 + Math.random() * 2, (Math.random() - 0.2) * 6);
      fx.emit(false, q.x, q.y, q.z, (Math.random() - 0.5) * 1.5, -0.6, (Math.random() - 0.5) * 1.5, 6, 0.14, 0.12, c.r, c.g, c.b, 1, 1.4, 0.35);
    }
    // fireworks above the backdrop
    if ((fwT -= dt) <= 0 && t < 30) {
      fwT = 0.5 + Math.random() * 0.9;
      const c = new THREE.Color().setHSL(Math.random(), 1, 0.6), q = world((Math.random() - 0.5) * 30, 18 + Math.random() * 10, -10 - Math.random() * 10);
      for (let e = 0; e < 70; e++) {
        const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), sp = 7 + Math.random() * 3;
        fx.emit(true, q.x, q.y, q.z, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp, 1.3 + Math.random() * 0.6, 0.5, 0.15, c.r * 3, c.g * 3, c.b * 3, 1, 1.6, 3);
      }
    }
  }
  // camera: starts wide and drifts in, swinging gently from side to side
  function camera(cam) {
    if (!group) return;
    // starts down among the fans on the track, looking up at the balcony, then rises to the drivers
    const u = Math.min(1, Math.max(0, (t - 2.5) / 7)), rise = u * u * (3 - 2 * u);
    const r = 20 - 8 * rise, a = Math.sin(t * 0.18) * 0.45, h = -5.4 + 8.8 * rise;
    cam.position.copy(world(Math.sin(a) * r, h, Math.cos(a) * r + 1));
    cam.lookAt(world(0, 2.3, 0));
    cam.fov = 45; cam.updateProjectionMatrix();
  }
  return { show, hide, update, camera, get active() { return !!group; }, get t() { return t; } };
}
