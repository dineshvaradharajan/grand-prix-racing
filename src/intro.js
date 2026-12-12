// Opening titles: a short film over the grid before the menu, with title cards and the start lights.
// Any key, click or tap skips it. The game's camera follows intro.camera() while it runs.
import * as THREE from 'three';

const LEN = 15;                                   // seconds
const CARDS = [
  [0.8, 4.2, '<div class="inBrand"><span>GRAND PRIX</span> RACING</div>'],
  [4.6, 8.0, '<div class="inKick">THE 2026 SEASON</div><div class="inBig">11 TEAMS · 22 DRIVERS</div>'],
  [8.3, 11.0, '<div class="inKick">EVERY CIRCUIT · EVERY SESSION</div><div class="inBig">PRACTICE · QUALIFYING · SPRINT · RACE</div>'],
  [12.6, 14.6, '<div class="inBig red">LIGHTS OUT AND AWAY WE GO</div>'],
];

export function makeIntro() {
  const el = document.createElement('div');
  el.id = 'intro';
  el.innerHTML = '<div class="inBar top"></div><div class="inBar bot"></div><div id="inCard"></div>'
    + '<div id="inLights">' + '<i></i>'.repeat(5) + '</div><div id="inSkip">PRESS ANY KEY TO SKIP</div><div id="inFade"></div>';
  const card = el.querySelector('#inCard'), lights = [...el.querySelectorAll('#inLights i')], fade = el.querySelector('#inFade');
  let t = 0, active = false, shown = -1, done = null, ending = 0;
  const f = new THREE.Vector3(), l = new THREE.Vector3(), c = new THREE.Vector3(), look = new THREE.Vector3();

  function skip(e) {
    if (!active) return;
    e.stopPropagation(); e.preventDefault();      // the key or tap that skips must not also press a menu button
    if (ending || e.repeat) return;
    ending = performance.now();                   // quick fade to black (real time, so slow frames can't stall it), then the menu
  }
  function finish() {
    active = false; el.classList.add('gone');
    removeEventListener('keydown', skip, true); removeEventListener('pointerdown', skip, true);
    setTimeout(() => el.remove(), 600);
    if (done) done();
  }
  return {
    get active() { return active; },
    start(onDone) {
      done = onDone; active = true; t = 0; document.body.appendChild(el);
      addEventListener('keydown', skip, true); addEventListener('pointerdown', skip, true);
    },
    update(dt) {
      if (!active) return;
      t += dt;
      if (ending) { const k = (performance.now() - ending) / 450; fade.style.opacity = String(Math.min(1, k)); if (k >= 1) finish(); return; }
      if (t >= LEN) { finish(); return; }
      // title cards
      const k = CARDS.findIndex(([a, b]) => t >= a && t < b);
      if (k !== shown) { shown = k; card.className = ''; if (k >= 0) { card.innerHTML = CARDS[k][2]; void card.offsetWidth; card.className = 'on'; } }
      // start lights: one red light every 0.45 s, then all out
      const n = t < 9.8 ? 0 : t < 12.4 ? Math.min(5, Math.floor((t - 9.8) / 0.45) + 1) : 0;
      el.querySelector('#inLights').classList.toggle('on', t > 9.6 && t < 12.6);
      lights.forEach((li, i) => li.classList.toggle('lit', i < n));
      // fade in from black at the start, out at the end
      fade.style.opacity = String(t < 1 ? 1 - t : t > LEN - 0.8 ? (t - (LEN - 0.8)) / 0.8 : 0);
    },
    // Three shots: a low orbit round the player's car, a slow push in on its nose, then a rising crane shot.
    camera(cam, p) {
      f.set(Math.sin(p.th), 0, Math.cos(p.th)); l.set(f.z, 0, -f.x);
      const base = new THREE.Vector3(p.x, 0, p.z);
      if (t < 4.5) {                              // low orbit from behind the car round to its side
        const u = t / 4.5, a = Math.PI * (1.15 - 0.62 * u), r = 6.2 - 1.2 * u;
        c.copy(base).addScaledVector(f, Math.cos(a) * r).addScaledVector(l, Math.sin(a) * r); c.y = 0.45 + 0.25 * u;
        look.copy(base).addScaledVector(f, 0.6 * u); look.y = 0.55;
        cam.fov = 40;
      } else if (t < 9.5) {                       // slow push in on the nose
        const u = (t - 4.5) / 5;
        c.copy(base).addScaledVector(f, 8.5 - 4 * u).addScaledVector(l, 2.4 - 3.2 * u); c.y = 0.55 + 0.35 * u;
        look.copy(base).addScaledVector(f, 0.5); look.y = 0.55;
        cam.fov = 40 - 6 * u;
      } else {                                    // crane up behind the car, looking down the straight
        const u = Math.min(1, (t - 9.5) / 5.5), e = u * u * (3 - 2 * u);
        c.copy(base).addScaledVector(f, -(7 + 5 * e)); c.y = 1.1 + 16 * e;
        look.copy(base).addScaledVector(f, 30 + 70 * e); look.y = 0.5;
        cam.fov = 48 + 8 * e;
      }
      cam.position.copy(c); cam.lookAt(look); cam.updateProjectionMatrix();
    },
  };
}
