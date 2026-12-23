// Lap records and the ghost car. The best lap at every circuit is kept in this browser with the path the car took, and a
// see-through car drives that lap next to you in practice, qualifying and time trials.
import * as THREE from 'three';

const KEY = 'gp-records', EVERY = 0.1;                    // seconds between points on the path
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage full or private mode: the record lasts until the page closes */ } };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function makeGhost(scene, buildCar) {
  const recs = load(); let path = [], best = null, mesh = null, team = null, track = '', k = 0;
  const mat = new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.3, depthWrite: false });
  const valid = r => r && r.t > 0 && Array.isArray(r.p) && r.p.length > 40 ? r : null;
  return {
    record: name => valid(recs[name]),
    // a new session: race against the record at this circuit, if there is one
    session(name, length, t) {
      const r = valid(recs[name]);
      track = name; path = []; best = r && Math.abs((r.len || 0) - length) < 1 ? r : null; k = 0; this.length = length;
      if (mesh && team !== t) { scene.remove(mesh); mesh = null; }
      team = t; if (mesh) mesh.visible = false;
    },
    // every step of a timed lap: [time, x, z, heading], stored as whole numbers to stay small
    log(t, c) { if (path.length < 4 || t - path[path.length - 4] / 100 >= EVERY) path.push(Math.round(t * 100), Math.round(c.x * 20), Math.round(c.z * 20), Math.round(wrap(c.th) * 1000)); },
    // lap done (t = its time, 0 if it does not count). Returns true for a new record at this circuit.
    lap(t, counts, who) {
      const p = path; path = []; k = 0;
      if (!(t > 0) || p.length < 40 || p[0] > 50) return false;
      const lap = { t, len: this.length, p, who };
      if (!best || t < best.t) best = lap;
      const old = valid(recs[track]);
      if (!counts || old && Math.abs(old.len - this.length) < 1 && old.t <= t) return false;
      recs[track] = { ...lap, t: Math.round(t * 1000) / 1000 }; save(recs); return true;
    },
    show(t, on) {
      if (!on || !best || t > best.t + 0.5) { if (mesh) mesh.visible = false; return; }
      if (!mesh) { mesh = buildCar({ ...team, glb: null }).group; mesh.traverse(n => { if (n.isMesh) { n.material = mat; n.castShadow = false; n.renderOrder = 2; } }); scene.add(mesh); }
      const p = best.p, q = t * 100; if (k * 4 >= p.length || p[k * 4] > q) k = 0;
      while ((k + 2) * 4 < p.length && p[(k + 1) * 4] <= q) k++;
      const i = k * 4, j = Math.min(i + 4, p.length - 4), f = j > i ? Math.min(1, Math.max(0, (q - p[i]) / (p[j] - p[i]))) : 0;
      mesh.position.set((p[i + 1] + (p[j + 1] - p[i + 1]) * f) / 20, 0.03, (p[i + 2] + (p[j + 2] - p[i + 2]) * f) / 20);
      mesh.rotation.y = p[i + 3] / 1000 + wrap((p[j + 3] - p[i + 3]) / 1000) * f; mesh.visible = true;
    },
    get best() { return best; }, get mesh() { return mesh; },
  };
}
