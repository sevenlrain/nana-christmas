import * as THREE from 'three';
import { glowTexture, raysTexture, streakTexture } from './textures.js';

export const TREE = { H: 5.6, Y0: 0.75, R: 2.35, TIERS: 7 };
const { H, Y0, R, TIERS } = TREE;
export const envelope = (t, phase) => R * (1 - t) * (0.74 + 0.36 * (1 - phase)) + 0.06;

const rnd = Math.random;
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const jitter = (v, amt) => { v.x += (rnd() - 0.5) * amt; v.y += (rnd() - 0.5) * amt; v.z += (rnd() - 0.5) * amt; return v.normalize(); };
const randomUnit = () => { const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u); return new THREE.Vector3(Math.cos(a) * s, u, Math.sin(a) * s); };

function buildShards() {
  const list = [];
  for (let i = 0; i < 1900; i++) {
    const t = 1 - Math.sqrt(rnd());
    const phase = (t * TIERS) % 1;
    const E = envelope(t, phase);
    const a = rnd() * Math.PI * 2;
    const rr = E * (0.35 + 0.65 * Math.pow(rnd(), 0.4));
    const p = new THREE.Vector3(Math.cos(a) * rr, Y0 + t * H, Math.sin(a) * rr);
    const dir = rr / E < 0.6 ? randomUnit() : jitter(new THREE.Vector3(Math.cos(a), -(0.15 + 0.5 * rnd()), Math.sin(a)), 0.5);
    list.push({ p, dir, len: (0.55 + 0.7 * rnd()) * (0.6 + 0.8 * (1 - t)), thick: (0.55 + 0.55 * rnd()) * (0.7 + 0.5 * (1 - t)), birth: t * 0.9 + rnd() * 0.06 });
  }
  for (let k = 0; k < TIERS; k++) {
    const tk = k / TIERS + 0.002;
    const E = envelope(tk, 0);
    const n = Math.round(34 * (1 - k / TIERS)) + 6;
    for (let j = 0; j < n; j++) {
      const a = rnd() * Math.PI * 2, rr = E * (0.82 + 0.18 * rnd());
      list.push({
        p: new THREE.Vector3(Math.cos(a) * rr, Y0 + tk * H - 0.02, Math.sin(a) * rr),
        dir: new THREE.Vector3((rnd() - 0.5) * 0.12, -1, (rnd() - 0.5) * 0.12).normalize(),
        len: (0.45 + 0.55 * rnd()) * (1 - 0.5 * k / TIERS), thick: 0.45 + 0.25 * rnd(), birth: tk * 0.9 + 0.04,
      });
    }
  }
  for (let i = 0; i < 45; i++) {
    const t = 0.9 + rnd() * 0.1, a = rnd() * Math.PI * 2, rr = rnd() * 0.15;
    list.push({ p: new THREE.Vector3(Math.cos(a) * rr, Y0 + t * H, Math.sin(a) * rr), dir: jitter(new THREE.Vector3(0, 1, 0), 0.9), len: 0.5 + 0.4 * rnd(), thick: 0.5 + 0.2 * rnd(), birth: 0.93 + rnd() * 0.05 });
  }
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    list.push({ p: new THREE.Vector3((rnd() - 0.5) * 0.1, Y0 + t * H, (rnd() - 0.5) * 0.1), dir: jitter(new THREE.Vector3(0, 1, 0), 0.15), len: 1.4, thick: 1.1, birth: t * 0.9 });
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    list.push({ p: new THREE.Vector3(Math.cos(a) * 0.12, -0.05, Math.sin(a) * 0.12), dir: new THREE.Vector3(Math.cos(a) * 0.18, 1, Math.sin(a) * 0.18).normalize(), len: 1.5 + rnd() * 0.3, thick: 1.6, birth: rnd() * 0.02 });
  }
  return list;
}

export function createTree(envMap) {
  const group = new THREE.Group();
  const uniforms = { uGrow: { value: 0 }, uTime: { value: 0 }, uWarm: { value: 0 } };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();

  /* ---------- crystal shards ---------- */
  const geo = new THREE.LatheGeometry([new THREE.Vector2(0, -0.18), new THREE.Vector2(0.075, -0.03), new THREE.Vector2(0.06, 0.3), new THREE.Vector2(0, 0.52)], 6);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x8fa8cc, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false,
    envMap, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.03,
    iridescence: 0.85, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 520],
    ior: 1.7, specularIntensity: 1, flatShading: true, side: THREE.DoubleSide,
    emissive: 0x081428, emissiveIntensity: 0.5,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrow = uniforms.uGrow;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWarm = uniforms.uWarm;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aSeed; attribute float aBirth; uniform float uGrow; varying float vSeed; varying float vAge; varying float vInner;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vInner = exp(-length(instanceMatrix[3].xz) * 1.1);`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        float age = (uGrow - aBirth) / 0.05;
        float g = clamp(age, 0.0, 1.0);
        float gm = g - 1.0;
        float gb = g >= 1.0 ? 1.0 : max(0.0, 1.0 + 2.70158 * gm * gm * gm + 1.70158 * gm * gm);
        transformed *= gb;
        vSeed = aSeed; vAge = age;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uWarm; varying float vSeed; varying float vAge; varying float vInner;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vAge > 0.0) {
          float tw = pow(max(0.0, sin(uTime * 1.6 + vSeed * 97.0)), 48.0);
          float facet = pow(max(dot(normal, normalize(vViewPosition)), 0.0), 28.0);
          float flash = exp(-vAge * 0.6);
          totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * tw * 2.6 + vec3(0.85, 0.92, 1.0) * facet * 0.28
            + vec3(0.55, 0.82, 1.0) * flash * 1.1 + vec3(1.0, 0.58, 0.25) * uWarm * (0.06 + 0.85 * vInner);
        }`);
  };
  mat.customProgramCacheKey = () => 'crystal-v1';

  const shards = buildShards();
  const N = shards.length;
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  const seeds = new Float32Array(N), births = new Float32Array(N);
  shards.forEach((it, i) => {
    q.setFromUnitVectors(up, it.dir);
    roll.setFromAxisAngle(up, rnd() * Math.PI * 2);
    q.multiply(roll);
    s.set(it.thick, it.len, it.thick);
    m4.compose(it.p, q, s);
    mesh.setMatrixAt(i, m4);
    seeds[i] = rnd(); births[i] = it.birth;
  });
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  geo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(births, 1));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  group.add(mesh);

  /* ---------- ornaments ---------- */
  const ornGeo = new THREE.SphereGeometry(1, 24, 16);
  const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xf2c46b, metalness: 1, roughness: 0.16, envMap, envMapIntensity: 1.6, clearcoat: 0.6 });
  const pearlMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, metalness: 0, roughness: 0.22, envMap, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 1, sheenColor: new THREE.Color(0xffe8f0), iridescence: 0.4 });
  const makeOrn = (m, count, size) => {
    const im = new THREE.InstancedMesh(ornGeo, m, count);
    const data = [];
    for (let i = 0; i < count; i++) {
      const t = 0.06 + rnd() * 0.78, phase = (t * TIERS) % 1, E = envelope(t, phase) * 0.9, a = rnd() * Math.PI * 2;
      data.push({ p: new THREE.Vector3(Math.cos(a) * E, Y0 + t * H - 0.06, Math.sin(a) * E), s: size * (0.8 + rnd() * 0.4) * (0.7 + 0.5 * (1 - t)), birth: t * 0.9 + 0.05 });
    }
    im.userData.data = data;
    im.frustumCulled = false;
    im.renderOrder = 1;
    return im;
  };
  const gold = makeOrn(goldMat, 24, 0.1), pearl = makeOrn(pearlMat, 20, 0.085);
  group.add(gold, pearl);
  const updateOrn = (im, grow) => {
    im.userData.data.forEach((o, i) => {
      const g = THREE.MathUtils.clamp((grow - o.birth) / 0.05, 0, 1);
      const sc = g >= 1 ? 1 : Math.max(0, easeOutBack(g));
      m4.compose(o.p, q.identity(), s.setScalar(o.s * sc + 1e-5));
      im.setMatrixAt(i, m4);
    });
    im.instanceMatrix.needsUpdate = true;
  };

  /* ---------- fairy lights ---------- */
  const FL = 1100;
  const fpos = new Float32Array(FL * 3), fcol = new Float32Array(FL * 3), frnd = new Float32Array(FL), fb = new Float32Array(FL);
  for (let i = 0; i < FL; i++) {
    const t = (1 - Math.sqrt(rnd())) * 0.97, phase = (t * TIERS) % 1, E = envelope(t, phase), a = rnd() * Math.PI * 2;
    const rr = E * (0.15 + 0.8 * Math.pow(rnd(), 0.7));
    fpos.set([Math.cos(a) * rr, Y0 + t * H, Math.sin(a) * rr], i * 3);
    const ice = rnd() < 0.15;
    fcol.set(ice ? [0.85, 0.93, 1.0] : [1.0, 0.66 + rnd() * 0.14, 0.32 + rnd() * 0.12], i * 3);
    frnd[i] = rnd(); fb[i] = t * 0.9 + 0.03;
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  fgeo.setAttribute('aColor', new THREE.BufferAttribute(fcol, 3));
  fgeo.setAttribute('aRnd', new THREE.BufferAttribute(frnd, 1));
  fgeo.setAttribute('aBirth', new THREE.BufferAttribute(fb, 1));
  const flU = { uGrow: uniforms.uGrow, uTime: uniforms.uTime, uPR: { value: 1 }, uInt: { value: 0.6 } };
  const fmat = new THREE.ShaderMaterial({
    uniforms: flU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aRnd; attribute float aBirth;
      uniform float uGrow, uTime, uPR, uInt; varying vec3 vColor; varying float vAlpha;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float on = smoothstep(aBirth, aBirth + 0.04, uGrow);
        float tw = 0.5 + 0.5 * sin(uTime * (1.2 + aRnd * 3.0) + aRnd * 60.0);
        gl_PointSize = clamp((2.2 + aRnd * 2.6) * uPR * (12.0 / max(-mv.z, 0.5)) * (0.7 + 0.5 * tw) * on, 0.0, 40.0);
        vColor = aColor * (1.0 + 1.6 * tw) * uInt;
        vAlpha = on;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vAlpha;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d), core = smoothstep(0.18, 0.0, d);
        gl_FragColor = vec4(vColor * (a * 0.5 + core), a * vAlpha);
      }`,
  });
  const fairy = new THREE.Points(fgeo, fmat);
  fairy.frustumCulled = false;
  fairy.renderOrder = 3;
  group.add(fairy);

  const inner1 = new THREE.PointLight(0xffb060, 0, 9, 1.2); inner1.position.set(0, 2.4, 0);
  const inner2 = new THREE.PointLight(0xffc880, 0, 6, 1.3); inner2.position.set(0, 4.4, 0);
  group.add(inner1, inner2);

  /* ---------- star ---------- */
  const starGroup = new THREE.Group();
  starGroup.position.set(0, Y0 + H + 0.32, 0);
  group.add(starGroup);
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 === 0 ? 0.42 : 0.18;
    i === 0 ? shape.moveTo(Math.cos(ang) * r, Math.sin(ang) * r) : shape.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  shape.closePath();
  const sgeo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 1, curveSegments: 1 });
  sgeo.center();
  const smat = new THREE.MeshPhysicalMaterial({ color: 0xfff6e6, emissive: 0xffd8a0, emissiveIntensity: 0, roughness: 0.05, clearcoat: 1, envMap, envMapIntensity: 2.6, iridescence: 0.5, flatShading: true });
  const star = new THREE.Mesh(sgeo, smat);
  star.scale.setScalar(0);
  starGroup.add(star);

  const glowT = glowTexture(), raysT = raysTexture(), streakT = streakTexture();
  const spr = (map, hex, k) => {
    const m = new THREE.SpriteMaterial({ map, color: new THREE.Color(hex).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.renderOrder = 5;
    starGroup.add(sp);
    return sp;
  };
  const core = spr(glowT, 0xffe2b0, 1.6); core.scale.setScalar(1.9);
  const halo = spr(glowT, 0xffb070, 0.8); halo.scale.setScalar(5.5);
  const rays = spr(raysT, 0xfff0d0, 1.3); rays.scale.setScalar(3.4);
  const streak = spr(streakT, 0xcfe4ff, 1.0); streak.scale.set(4.6, 0.3, 1);
  const flashS = spr(glowT, 0xffffff, 2.0);
  const starLight = new THREE.PointLight(0xffe0b0, 0, 10, 1.3);
  starGroup.add(starLight);

  let lastGrow = -1;
  function update(time, dt, st) {
    uniforms.uTime.value = time;
    uniforms.uGrow.value = st.grow;
    uniforms.uWarm.value = 0.25 * st.grow + 0.75 * st.glow;
    flU.uInt.value = 0.45 + 0.35 * st.glow;
    if (Math.abs(st.grow - lastGrow) > 1e-4) { updateOrn(gold, st.grow); updateOrn(pearl, st.grow); lastGrow = st.grow; }
    const flick = 0.9 + 0.1 * Math.sin(time * 7.3) * Math.sin(time * 3.1);
    inner1.intensity = 1.8 * st.glow * flick + 0.5 * st.grow;
    inner2.intensity = 1.0 * st.glow * flick + 0.3 * st.grow;

    star.scale.setScalar(st.star >= 1 ? 1 : Math.max(0, easeOutBack(st.star)));
    star.rotation.y += dt * 0.7;
    smat.emissiveIntensity = 0.25 * st.star + 1.1 * st.ignite + 2.5 * st.flash;
    const pulse = 1 + 0.05 * Math.sin(time * 2.2);
    core.material.opacity = st.ignite * 0.8 + st.star * 0.2;
    core.scale.setScalar(1.9 * pulse);
    halo.material.opacity = st.ignite * 0.22;
    rays.material.opacity = st.ignite * 0.6;
    rays.material.rotation += dt * 0.05;
    streak.material.opacity = st.ignite * 0.4;
    flashS.material.opacity = st.flash * 0.8;
    flashS.scale.setScalar(2 + st.flash * 8);
    starLight.intensity = 1.2 * st.ignite + 4 * st.flash;
  }

  return { group, update, setPR: (pr) => { flU.uPR.value = pr; } };
}
