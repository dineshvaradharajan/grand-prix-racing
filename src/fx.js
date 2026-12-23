// Visual effects: sky dome with sun and clouds, post-processing, and particles (spray, smoke, dust, sparks).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ───────────────────────── sky ─────────────────────────
// Colours are linear (THREE.Color), so the horizon matches the fog exactly once both are tone mapped.
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunCol: { value: new THREE.Color(1, 0.95, 0.85) },
      sunDir: { value: new THREE.Vector3(0.5, 0.6, 0.3).normalize() }, cover: { value: 0.35 }, overcast: { value: 0 }, time: { value: 0 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top, low, sunCol, sunDir; uniform float cover, overcast, time; varying vec3 vP;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ v += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main(){
        vec3 d = normalize(vP); float h = d.y;
        vec3 c = mix(low, top, pow(smoothstep(0.0, 0.55, h), 0.6));
        float sd = max(dot(d, sunDir), 0.0), clear = 1.0 - overcast;
        c += sunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 64.0) * 0.6) * clear;
        c += sunCol * smoothstep(0.9993, 0.9997, sd) * 30.0 * clear;            // sun disc (blooms)
        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.12) * 0.9 + vec2(time * 0.006, time * 0.0025);
          float n = fbm(uv * 1.6);
          float th = mix(0.62, 0.18, cover);
          float cl = smoothstep(th, th + 0.22, n) * smoothstep(0.0, 0.16, h);
          float shade = smoothstep(th, th + 0.45, fbm(uv * 1.6 + sunDir.xz * 0.06));
          vec3 lit = mix(vec3(1.25), sunCol * 1.35, 0.35), dark = mix(vec3(0.62, 0.66, 0.74), low, 0.3);
          vec3 cc = mix(lit, dark, shade * 0.9);
          cc = mix(cc, vec3(0.42, 0.44, 0.48), overcast * 0.85);
          cc += sunCol * pow(sd, 10.0) * 0.6 * clear;
          c = mix(c, cc, cl * 0.95);
        }
        if (h < 0.0) c = low;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  return sky;
}

// ───────────────────────── post-processing ─────────────────────────
// MSAA scene → bloom → tone map/sRGB → grade (contrast, saturation, vignette, radial speed blur).
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, sat: { value: 1.2 }, contrast: { value: 1.06 }, bright: { value: 1 }, vig: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float blur, sat, contrast, vig, bright; varying vec2 vUv;
    void main(){
      vec2 dir = vUv - vec2(0.5, 0.52); float r = length(dir);
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (blur > 0.001) {
        float k = blur * smoothstep(0.12, 0.7, r); vec3 acc = c;
        for (int i = 1; i < 8; i++) acc += texture2D(tDiffuse, vUv - dir * k * float(i) * 0.012).rgb;
        c = acc / 8.0;
      }
      c = (c * bright - 0.5) * contrast + 0.5;
      float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, sat);
      c *= 1.0 - vig * smoothstep(0.35, 0.95, r);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
export function makePost(renderer, scene, camera, samples = 4) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  return {
    composer, bloom, grade,
    resize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); },
    render() { composer.render(); },
  };
}

// ───────────────────────── particles ─────────────────────────
// One pool of soft round billboards. Smoke-like particles blend normally; sparks add light (and bloom).
const MAXP = 4000;
function pool(additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAXP * 3), col = new Float32Array(MAXP * 4), size = new Float32Array(MAXP);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { scale: { value: 600 }, hard: { value: additive ? 1 : 0 } },
    vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float scale; varying vec4 vC;
      void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float hard; varying vec4 vC;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
        float a = hard > 0.5 ? 1.0 - r * r : (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3;
  return { pts, pos, col, size, geo, n: 0,
    p: new Float32Array(MAXP * 3), v: new Float32Array(MAXP * 3), life: new Float32Array(MAXP), max: new Float32Array(MAXP),
    s0: new Float32Array(MAXP), s1: new Float32Array(MAXP), c: new Float32Array(MAXP * 4), drag: new Float32Array(MAXP), grav: new Float32Array(MAXP) };
}
export function makeParticles(scene) {
  const soft = pool(false), glow = pool(true);
  scene.add(soft.pts, glow.pts);
  function emit(P, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag = 1, grav = 0) {
    if (P.n >= MAXP) return;
    const i = P.n++;
    P.p[i * 3] = x; P.p[i * 3 + 1] = y; P.p[i * 3 + 2] = z;
    P.v[i * 3] = vx; P.v[i * 3 + 1] = vy; P.v[i * 3 + 2] = vz;
    P.life[i] = 0; P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.drag[i] = drag; P.grav[i] = grav;
    P.c[i * 4] = r; P.c[i * 4 + 1] = g; P.c[i * 4 + 2] = b; P.c[i * 4 + 3] = a;
  }
  function stepPool(P, dt) {
    for (let i = 0; i < P.n; i++) {
      if ((P.life[i] += dt) >= P.max[i]) {           // swap-remove
        const j = --P.n;
        if (i !== j) {
          for (let k = 0; k < 3; k++) { P.p[i * 3 + k] = P.p[j * 3 + k]; P.v[i * 3 + k] = P.v[j * 3 + k]; }
          for (let k = 0; k < 4; k++) P.c[i * 4 + k] = P.c[j * 4 + k];
          P.life[i] = P.life[j]; P.max[i] = P.max[j]; P.s0[i] = P.s0[j]; P.s1[i] = P.s1[j]; P.drag[i] = P.drag[j]; P.grav[i] = P.grav[j];
        }
        i--; continue;
      }
      const f = Math.exp(-P.drag[i] * dt);
      P.v[i * 3] *= f; P.v[i * 3 + 1] = P.v[i * 3 + 1] * f - P.grav[i] * dt; P.v[i * 3 + 2] *= f;
      P.p[i * 3] += P.v[i * 3] * dt; P.p[i * 3 + 1] += P.v[i * 3 + 1] * dt; P.p[i * 3 + 2] += P.v[i * 3 + 2] * dt;
      if (P.p[i * 3 + 1] < 0.02) { P.p[i * 3 + 1] = 0.02; P.v[i * 3 + 1] *= -0.3; }
    }
    for (let i = 0; i < P.n; i++) {
      const t = P.life[i] / P.max[i];
      P.pos[i * 3] = P.p[i * 3]; P.pos[i * 3 + 1] = P.p[i * 3 + 1]; P.pos[i * 3 + 2] = P.p[i * 3 + 2];
      P.size[i] = P.s0[i] + (P.s1[i] - P.s0[i]) * t;
      P.col[i * 4] = P.c[i * 4]; P.col[i * 4 + 1] = P.c[i * 4 + 1]; P.col[i * 4 + 2] = P.c[i * 4 + 2];
      P.col[i * 4 + 3] = P.c[i * 4 + 3] * Math.min(1, t * 8) * (1 - t);
    }
    P.geo.setDrawRange(0, P.n);
    for (const a of ['position', 'aCol', 'aSize']) P.geo.attributes[a].needsUpdate = true;
  }
  const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
  // Per-car effects. `c` has x, z, th, v (m/s); `k` = { wet, lock, offTrack, ground:[r,g,b], dist }.
  function forCar(c, k, dt) {
    if (k.dist > 160 || Math.abs(c.v) < 2) return;
    const fx = Math.sin(c.th), fz = Math.cos(c.th), rx = fz, rz = -fx, v = c.v;
    const vx = fx * v, vz = fz * v;
    const wheel = (side, fwd) => [c.x + rx * side * 0.8 + fx * fwd, c.z + rz * side * 0.8 + fz * fwd];
    // spray off the rear tyres and the diffuser in the wet: a rooster tail that grows with speed
    if (k.wet > 0.12 && v > 12) {
      const n = Math.min(6, (v / 18) * k.wet * 3 * dt * 60);
      for (let e = 0; e < n; e++) {
        const [x, z] = wheel(e % 2 ? 1 : -1, -2.2);
        emit(soft, x + rnd(0.3), 0.35, z + rnd(0.3), vx * 0.55 + rnd(2), 1.2 + Math.random() * 2.5, vz * 0.55 + rnd(2),
          0.9 + Math.random() * 0.6, 0.5, 3.6 + v / 25, 0.86, 0.89, 0.93, 0.16 * k.wet, 2.2, 1.5);
      }
    }
    // tyre smoke under a lock-up
    if (k.lock && v > 8) for (let e = 0; e < 2; e++) {
      const [x, z] = wheel(e ? 1 : -1, 1.75);
      emit(soft, x, 0.3, z, vx * 0.3 + rnd(1), 0.8 + Math.random(), vz * 0.3 + rnd(1), 1.4, 0.4, 3.2, 0.93, 0.93, 0.93, 0.35, 1.8, -0.4);
    }
    // dust and grass kicked up off the track
    if (k.offTrack && v > 8 && k.wet < 0.5) {
      const n = Math.min(5, v / 12 * dt * 60);
      for (let e = 0; e < n; e++) {
        const [x, z] = wheel(e % 2 ? 1 : -1, -1.9);
        emit(soft, x, 0.3, z, vx * 0.35 + rnd(2), 1 + Math.random() * 2.5, vz * 0.35 + rnd(2), 1.1 + Math.random() * 0.8, 0.6, 3.5,
          k.ground[0], k.ground[1], k.ground[2], 0.45, 1.4, 0.6);
      }
    }
    // sparks off the plank when the car bottoms out at speed (and over kerbs)
    const sparkChance = (v > 68 ? (v - 68) / 30 : 0) + (k.kerb && v > 30 ? 0.35 : 0);
    if (Math.random() < sparkChance * dt * 60 * 0.35) {
      const n = 4 + Math.floor(Math.random() * 8);
      for (let e = 0; e < n; e++) {
        const x = c.x - fx * (1.2 + Math.random() * 1.2) + rx * rnd(0.4), z = c.z - fz * (1.2 + Math.random() * 1.2) + rz * rnd(0.4);
        emit(glow, x, 0.06, z, vx * 0.7 + rnd(5), 0.5 + Math.random() * 3, vz * 0.7 + rnd(5), 0.18 + Math.random() * 0.25,
          0.14, 0.05, 6, 3.2, 1.0, 1, 3.5, 9);
      }
    }
  }
  return {
    forCar,
    // raw emitters for one-off effects (confetti, champagne, fireworks, debris): glow = additive
    emit(glowing, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag, grav) { emit(glowing ? glow : soft, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag, grav); },
    clear() { soft.n = glow.n = 0; },
    update(dt, camera, renderer) {
      const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
      const s = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      soft.pts.material.uniforms.scale.value = glow.pts.material.uniforms.scale.value = s;
      stepPool(soft, dt); stepPool(glow, dt);
    },
  };
}
