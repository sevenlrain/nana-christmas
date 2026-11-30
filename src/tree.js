import * as THREE from 'three';
import { glowTexture, raysTexture, streakTexture } from './textures.js';

export const TREE = { H: 5.6, Y0: 0.75, R: 2.35, TIERS: 7 };
const { H, Y0, R, TIERS } = TREE;
// layered fir silhouette: each tier flares out at its bottom and tucks in towards the next tier
export const envelope = (t, phase) => R * (1 - t) * (0.6 + 0.5 * Math.pow(1 - phase, 1.6)) + 0.06;

const rnd = Math.random;
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const growScale = (grow, birth, span = 0.05) => { const g = THREE.MathUtils.clamp((grow - birth) / span, 0, 1); return g >= 1 ? 1 : Math.max(0, easeOutBack(g)); };
const jitter = (v, amt) => { v.x += (rnd() - 0.5) * amt; v.y += (rnd() - 0.5) * amt; v.z += (rnd() - 0.5) * amt; return v.normalize(); };

function buildShards() {
  const list = [];
  // outer shell of blade-like crystals radiating almost horizontally, leaving the core open for lights
  for (let i = 0; i < 820; i++) {
    const tier = Math.min(TIERS - 1, Math.floor((1 - Math.sqrt(rnd())) * TIERS));
    const phase = Math.pow(rnd(), 1.5) * 0.92;
    const t = (tier + phase) / TIERS;
    const E = envelope(t, phase);
    const a = rnd() * Math.PI * 2;
    const inner = rnd() < 0.1;
    const rr = inner ? E * (0.15 + 0.35 * rnd()) : E * (0.3 + 0.45 * Math.pow(rnd(), 0.6));
    const p = new THREE.Vector3(Math.cos(a) * rr, Y0 + t * H, Math.sin(a) * rr);
    const dir = inner
      ? jitter(new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)), 1.2)
      : jitter(new THREE.Vector3(Math.cos(a), -(0.02 + 0.2 * rnd()), Math.sin(a)), 0.32);
    const big = 0.55 + 0.75 * (1 - t);
    list.push({ kind: 'branch', t, out: (rr + 0.3) / E, p, dir, len: (0.95 + 0.75 * rnd()) * big * (inner ? 0.7 : 1), thick: (1.3 + 0.6 * rnd()) * (0.8 + 0.4 * (1 - t)), birth: t * 0.9 + rnd() * 0.05 });
  }
  // long icicles hanging from each tier rim
  for (let k = 0; k < TIERS; k++) {
    const tk = k / TIERS + 0.002;
    const E = envelope(tk, 0);
    const n = Math.round(16 * (1 - k / TIERS)) + 4;
    for (let j = 0; j < n; j++) {
      const a = rnd() * Math.PI * 2, rr = E * (0.72 + 0.16 * rnd());
      const y = Y0 + tk * H - 0.02;
      const len = Math.min((0.9 + 0.7 * rnd()) * (1 - 0.55 * k / TIERS), (y - 0.12) / 0.56);
      list.push({
        kind: 'icicle', t: tk, p: new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr),
        dir: new THREE.Vector3((rnd() - 0.5) * 0.06, -1, (rnd() - 0.5) * 0.06).normalize(),
        len, thick: 1.0 + 0.4 * rnd(), birth: tk * 0.9 + 0.04,
      });
    }
  }
  for (let i = 0; i < 18; i++) {
    const t = 0.9 + rnd() * 0.1, a = rnd() * Math.PI * 2, rr = rnd() * 0.12;
    list.push({ kind: 'crown', t, p: new THREE.Vector3(Math.cos(a) * rr, Y0 + t * H, Math.sin(a) * rr), dir: jitter(new THREE.Vector3(0, 1, 0), 0.7), len: 0.7 + 0.4 * rnd(), thick: 1.3 + 0.3 * rnd(), birth: 0.93 + rnd() * 0.05 });
  }
  for (let i = 0; i < 8; i++) {
    const t = i / 8;
    list.push({ kind: 'spine', t, p: new THREE.Vector3((rnd() - 0.5) * 0.08, Y0 + t * H, (rnd() - 0.5) * 0.08), dir: jitter(new THREE.Vector3(0, 1, 0), 0.1), len: 1.6, thick: 1.8, birth: t * 0.9 });
  }
  return list;
}

/** Glass material shared by shards, trunk and star stem: clear body, bright facet edges, warm inner glow. */
function makeCrystalMaterial(envMap, uniforms, instanced) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0.55, roughness: 0.04, transparent: true, opacity: 0.55, depthWrite: true,
    envMap, envMapIntensity: 1.35, clearcoat: 0.8, clearcoatRoughness: 0.03,
    iridescence: 0.0,
    ior: 1.7, specularIntensity: 1, flatShading: true, side: THREE.FrontSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrow = uniforms.uGrow;
    shader.uniforms.uWarm = uniforms.uWarm;
    let vs = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float aBirth; uniform float uGrow; varying float vAge; varying float vInner;`);
    if (instanced) {
      vs = vs
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vInner = exp(-length(instanceMatrix[3].xz) * 1.1);`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          float age = (uGrow - aBirth) / 0.05;
          float g = clamp(age, 0.0, 1.0);
          float gm = g - 1.0;
          float gb = g >= 1.0 ? 1.0 : max(0.0, 1.0 + 2.70158 * gm * gm * gm + 1.70158 * gm * gm);
          transformed *= gb;
          vAge = age;`);
    } else {
      vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>
        vInner = 0.0; vAge = 100.0;`);
    }
    shader.vertexShader = vs;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWarm; varying float vAge; varying float vInner;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float ndv = abs(dot(normal, normalize(vViewPosition)));
          float fres = pow(1.0 - ndv, 2.0);
          diffuseColor.a = clamp(diffuseColor.a + fres * 0.3, 0.0, 1.0);
          totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * fres * 0.28
            + vec3(0.55, 0.82, 1.0) * exp(-max(vAge, 0.0) * 0.8) * 0.3
            + vec3(1.0, 0.64, 0.32) * uWarm * (0.02 + 0.32 * vInner) * (0.45 + 0.55 * ndv);
        }`);
  };
  mat.customProgramCacheKey = () => (instanced ? 'crystal-v4i' : 'crystal-v4');
  return mat;
}

export function createTree(envMap) {
  const group = new THREE.Group();
  const uniforms = { uGrow: { value: 0 }, uTime: { value: 0 }, uWarm: { value: 0 } };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();

  /* ---------- crystal shards: angular glass blades ---------- */
  const geo = new THREE.LatheGeometry([new THREE.Vector2(0, -0.05), new THREE.Vector2(0.085, -0.02), new THREE.Vector2(0.07, 0.28), new THREE.Vector2(0, 0.56)], 6);
  geo.scale(1.15, 1, 0.75); // slightly flattened hexagonal crystal
  const mat = makeCrystalMaterial(envMap, uniforms, true);
  const shards = buildShards();
  const N = shards.length;
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  const births = new Float32Array(N);
  shards.forEach((it, i) => {
    q.setFromUnitVectors(up, it.dir);
    roll.setFromAxisAngle(up, rnd() * Math.PI * 2);
    q.multiply(roll);
    s.set(it.thick, it.len, it.thick);
    m4.compose(it.p, q, s);
    mesh.setMatrixAt(i, m4);
    births[i] = it.birth;
  });
  geo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(births, 1));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  group.add(mesh);

  /* ---------- clear hexagonal crystal trunk ---------- */
  const trunkMat = makeCrystalMaterial(envMap, uniforms, false);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.15, 6, 1), trunkMat);
  trunk.position.y = 0.52;
  trunk.renderOrder = 2;
  group.add(trunk);

  /* ---------- warm fairy lights nestled in the core ---------- */
  const FL = 1400;
  const fl = [];
  for (let i = 0; i < FL; i++) {
    const tier = Math.min(TIERS - 1, Math.floor((1 - Math.sqrt(rnd())) * TIERS)), phase = rnd() * 0.9;
    const t = Math.min(0.95, (tier + phase) / TIERS), E = envelope(t, phase), a = rnd() * Math.PI * 2;
    const rr = E * (0.08 + 0.72 * Math.pow(rnd(), 1.1));
    fl.push({ p: new THREE.Vector3(Math.cos(a) * rr, Y0 + t * H + (rnd() - 0.5) * 0.1, Math.sin(a) * rr), birth: t * 0.9 + 0.03, r: 0.016 + rnd() * 0.012 });
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), FL);
  const warmA = new THREE.Color().setRGB(2.4, 1.45, 0.5), warmB = new THREE.Color().setRGB(2.3, 1.7, 0.9);
  fl.forEach((b, i) => { bulbs.setColorAt(i, rnd() < 0.8 ? warmA : warmB); m4.makeScale(0, 0, 0); bulbs.setMatrixAt(i, m4); });
  bulbs.frustumCulled = false;
  group.add(bulbs);

  const hpos = new Float32Array(FL * 3), hb = new Float32Array(FL), hr = new Float32Array(FL);
  fl.forEach((b, i) => { hpos.set([b.p.x, b.p.y, b.p.z], i * 3); hb[i] = b.birth; hr[i] = rnd(); });
  const hgeo = new THREE.BufferGeometry();
  hgeo.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
  hgeo.setAttribute('aBirth', new THREE.BufferAttribute(hb, 1));
  hgeo.setAttribute('aRnd', new THREE.BufferAttribute(hr, 1));
  const haloU = { uGrow: uniforms.uGrow, uTime: uniforms.uTime, uPR: { value: 1 }, uInt: { value: 0.6 } };
  const halo = new THREE.Points(hgeo, new THREE.ShaderMaterial({
    uniforms: haloU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aBirth; attribute float aRnd;
      uniform float uGrow, uTime, uPR, uInt; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float on = smoothstep(aBirth, aBirth + 0.03, uGrow);
        gl_PointSize = clamp((5.0 + aRnd * 2.5) * uPR * (12.0 / max(-mv.z, 0.5)) * on, 0.0, 40.0);
        vA = on * uInt * (0.85 + 0.15 * sin(uTime * (0.5 + aRnd * 0.7) + aRnd * 40.0));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float g = exp(-d * d * 7.0);
        gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * g * 0.5, g * vA);
      }`,
  }));
  halo.frustumCulled = false;
  halo.renderOrder = 1;
  group.add(halo);

  /* ---------- hanging gold & pearl baubles ---------- */
  const anchors = [];
  const cands = shards.filter((sh) => sh.kind === 'branch' && sh.out > 0.75 && sh.t > 0.04 && sh.t < 0.86);
  for (let tries = 0; tries < 4000 && anchors.length < 18; tries++) {
    const sh = cands[Math.floor(rnd() * cands.length)];
    const tip = sh.p.clone().addScaledVector(sh.dir, sh.len * 0.3);
    if (anchors.some((a) => a.tip.distanceTo(tip) < 0.9)) continue;
    anchors.push({ tip, t: sh.t });
  }
  const KINDS = [
    new THREE.MeshPhysicalMaterial({ color: 0xf2c46a, metalness: 1, roughness: 0.12, envMap, envMapIntensity: 2.6, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x4a2e08, emissiveIntensity: 0.4 }),
    new THREE.MeshPhysicalMaterial({ color: 0xf7f3ec, metalness: 0, roughness: 0.3, envMap, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 1, sheenColor: new THREE.Color(0xffe8ef), iridescence: 0.35, emissive: 0x5a544c, emissiveIntensity: 0.4 }),
  ];
  const ornData = anchors.map((a, i) => ({
    ...a, kind: i % 2, L: 0.06 + rnd() * 0.08, rb: (0.1 + rnd() * 0.035) * (0.85 + 0.3 * (1 - a.t)),
    ph: rnd() * 6.28, ph2: rnd() * 6.28, w: 0.9 + rnd() * 0.5, birth: a.t * 0.9 + 0.06,
  }));
  const balls = KINDS.map((m, k) => {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 22), m, Math.max(1, ornData.filter((o) => o.kind === k).length));
    im.frustumCulled = false; group.add(im); return im;
  });
  const threadGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 5); threadGeo.translate(0, -0.5, 0);
  const capGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.035, 12); capGeo.translate(0, -0.0175, 0);
  const threads = new THREE.InstancedMesh(threadGeo, new THREE.MeshBasicMaterial({ color: 0xbfa36a }), ornData.length);
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: 0xd9b46a, metalness: 1, roughness: 0.3, envMap, envMapIntensity: 2.0 }), ornData.length);
  threads.frustumCulled = false; caps.frustumCulled = false;
  group.add(threads, caps);

  function updateOrnaments(time, grow) {
    const counters = [0, 0];
    ornData.forEach((o, i) => {
      const g = growScale(grow, o.birth);
      const ax = 0.06 * Math.sin(time * o.w + o.ph), az = 0.045 * Math.sin(time * o.w * 0.83 + o.ph2);
      const d = v.set(Math.sin(ax), -1, Math.sin(az)).normalize();
      q.setFromUnitVectors(down, d);
      m4.compose(o.tip, q, s.set(g + 1e-5, o.L * g + 1e-5, g + 1e-5)); threads.setMatrixAt(i, m4);
      const capPos = o.tip.clone().addScaledVector(d, o.L * g);
      m4.compose(capPos, q, s.setScalar(g + 1e-5)); caps.setMatrixAt(i, m4);
      const ballPos = capPos.addScaledVector(d, (0.03 + o.rb * 0.97) * g);
      m4.compose(ballPos, q, s.setScalar(o.rb * g + 1e-5)); balls[o.kind].setMatrixAt(counters[o.kind]++, m4);
    });
    threads.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true;
    balls.forEach((b) => (b.instanceMatrix.needsUpdate = true));
  }

  const inner1 = new THREE.PointLight(0xffb060, 0, 9, 1.2); inner1.position.set(0, 2.2, 0);
  const inner2 = new THREE.PointLight(0xffc880, 0, 6, 1.3); inner2.position.set(0, 4.3, 0);
  group.add(inner1, inner2);

  /* ---------- glass star on a crystal finial ---------- */
  const starGroup = new THREE.Group();
  starGroup.position.set(0, Y0 + H + 0.5, 0);
  group.add(starGroup);
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.42, 6), makeCrystalMaterial(envMap, uniforms, false));
  finial.position.y = -0.38;
  finial.renderOrder = 2;
  starGroup.add(finial);
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 === 0 ? 0.46 : 0.2;
    i === 0 ? shape.moveTo(Math.cos(ang) * r, Math.sin(ang) * r) : shape.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  shape.closePath();
  const sgeo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1, curveSegments: 1 });
  sgeo.center();
  const smat = makeCrystalMaterial(envMap, uniforms, false);
  smat.opacity = 0.5;
  smat.color.set(0xffffff);
  const star = new THREE.Mesh(sgeo, smat);
  star.scale.setScalar(0);
  star.renderOrder = 4;
  starGroup.add(star);

  const glowT = glowTexture(), raysT = raysTexture(), streakT = streakTexture();
  const spr = (map, hex, k) => {
    const m = new THREE.SpriteMaterial({ map, color: new THREE.Color(hex).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.renderOrder = 5;
    starGroup.add(sp);
    return sp;
  };
  const core = spr(glowT, 0xfffaf0, 2.2); core.scale.setScalar(0.8);
  const haloS = spr(glowT, 0xfff0dc, 0.5); haloS.scale.setScalar(2.4);
  const rays = spr(raysT, 0xfff0d8, 0.9); rays.scale.setScalar(1.8);
  const streak = spr(streakT, 0xd8e8ff, 0.6); streak.scale.set(2.2, 0.14, 1);
  const flashS = spr(glowT, 0xffffff, 1.4);
  const starLight = new THREE.PointLight(0xffe0b0, 0, 8, 1.4);
  starGroup.add(starLight);

  let lastGrow = -1;
  function update(time, dt, st) {
    uniforms.uTime.value = time;
    uniforms.uGrow.value = st.grow;
    uniforms.uWarm.value = 0.3 * st.grow + 0.7 * st.glow;
    haloU.uInt.value = 0.55 + 0.45 * st.glow;
    trunk.scale.setScalar(Math.max(1e-5, growScale(st.grow, 0.0, 0.06)));

    if (Math.abs(st.grow - lastGrow) > 1e-4) {
      fl.forEach((b, i) => { const k = growScale(st.grow, b.birth, 0.03) * b.r; m4.makeScale(k, k, k).setPosition(b.p); bulbs.setMatrixAt(i, m4); });
      bulbs.instanceMatrix.needsUpdate = true;
      lastGrow = st.grow;
    }
    updateOrnaments(time, st.grow);

    inner1.intensity = 0.9 * st.glow + 0.3 * st.grow;
    inner2.intensity = 0.5 * st.glow + 0.2 * st.grow;

    const sg = st.star >= 1 ? 1 : Math.max(0, easeOutBack(st.star));
    star.scale.setScalar(sg); finial.scale.setScalar(Math.max(1e-5, sg));
    star.rotation.y = Math.sin(time * 0.5) * 0.4;
    smat.emissiveIntensity = 0.25 * st.star + 0.9 * st.ignite + 1.5 * st.flash;
    core.material.opacity = st.ignite * 0.9 + st.star * 0.2;
    core.scale.setScalar(0.8 * (1 + 0.04 * Math.sin(time * 1.6)));
    haloS.material.opacity = st.ignite * 0.2;
    rays.material.opacity = st.ignite * 0.12;
    rays.material.rotation += dt * 0.03;
    streak.material.opacity = st.ignite * 0.1;
    flashS.material.opacity = st.flash * 0.55;
    flashS.scale.setScalar(1.2 + st.flash * 5);
    starLight.intensity = 0.9 * st.ignite + 2.5 * st.flash;
  }

  return { group, update, setPR: (pr) => { haloU.uPR.value = pr; } };
}
