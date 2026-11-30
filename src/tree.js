import * as THREE from 'three';
import { glowTexture, raysTexture, streakTexture } from './textures.js';

export const TREE = { H: 5.55, Y0: 0.92, R: 2.24, TIERS: 7 };
const { H, Y0, R, TIERS } = TREE;
export const envelope = (t, phase) => R * (1 - t) * (0.62 + 0.48 * Math.pow(1 - phase, 1.55)) + 0.08;

const rnd = Math.random;
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const growScale = (grow, birth, span = 0.05) => { const g = THREE.MathUtils.clamp((grow - birth) / span, 0, 1); return g >= 1 ? 1 : Math.max(0, easeOutBack(g)); };
const jitter = (v, amt) => { v.x += (rnd() - 0.5) * amt; v.y += (rnd() - 0.5) * amt; v.z += (rnd() - 0.5) * amt; return v.normalize(); };

/**
 * Convert geometry to flat-shaded triangles and tag true crystal ridge edges
 * while suppressing coplanar quad diagonals.
 */
function addCrystalEdges(geo, angleDeg = 16) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.computeVertexNormals();
  const pos = g.attributes.position;
  const count = pos.count;
  const triCount = Math.floor(count / 3);
  const faceNormals = new Array(triCount);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  const qKey = (v) => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
  const edgeMap = new Map();

  for (let ti = 0; ti < triCount; ti++) {
    const i0 = ti * 3;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i0 + 1);
    c.fromBufferAttribute(pos, i0 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    faceNormals[ti] = new THREE.Vector3().crossVectors(ab, ac).normalize();

    const ka = qKey(a), kb = qKey(b), kc = qKey(c);
    const pairs = [[kb, kc, 0], [kc, ka, 1], [ka, kb, 2]];
    for (const [p1, p2, opp] of pairs) {
      const ek = p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
      let arr = edgeMap.get(ek);
      if (!arr) { arr = []; edgeMap.set(ek, arr); }
      arr.push({ ti, opp });
    }
  }

  const cosThresh = Math.cos((angleDeg * Math.PI) / 180);
  const triMask = new Float32Array(triCount * 3);
  for (const arr of edgeMap.values()) {
    let ridge = 1.0;
    if (arr.length === 2) {
      const dot = faceNormals[arr[0].ti].dot(faceNormals[arr[1].ti]);
      if (dot >= cosThresh) ridge = 0.0;
    }
    for (const { ti, opp } of arr) triMask[ti * 3 + opp] = ridge;
  }

  const bary = new Float32Array(count * 3);
  const edgeMask = new Float32Array(count * 3);
  for (let ti = 0; ti < triCount; ti++) {
    const m0 = triMask[ti * 3], m1 = triMask[ti * 3 + 1], m2 = triMask[ti * 3 + 2];
    const base = ti * 9;
    bary[base] = 1; bary[base + 1] = 0; bary[base + 2] = 0;
    bary[base + 3] = 0; bary[base + 4] = 1; bary[base + 5] = 0;
    bary[base + 6] = 0; bary[base + 7] = 0; bary[base + 8] = 1;
    for (let v = 0; v < 3; v++) {
      edgeMask[base + v * 3] = m0;
      edgeMask[base + v * 3 + 1] = m1;
      edgeMask[base + v * 3 + 2] = m2;
    }
  }
  g.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
  g.setAttribute('aEdgeMask', new THREE.BufferAttribute(edgeMask, 3));
  return g;
}

/** Build double-beveled 3D 5-pointed crystal star geometry with outward winding. */
function buildStarGeometry() {
  const rOut = 0.48, rIn = 0.21, zRim = 0.032, zApex = 0.135;
  const ringF = [], ringB = [];
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
    ringF.push(x, y, zRim);
    ringB.push(x, y, -zRim);
  }
  const verts = [];
  const pushTri = (a, b, c) => { verts.push(...a, ...b, ...c); };
  const frontApex = [0, 0, zApex], backApex = [0, 0, -zApex];
  for (let i = 0; i < 10; i++) {
    const ni = (i + 1) % 10;
    const f0 = ringF.slice(i * 3, i * 3 + 3), f1 = ringF.slice(ni * 3, ni * 3 + 3);
    const b0 = ringB.slice(i * 3, i * 3 + 3), b1 = ringB.slice(ni * 3, ni * 3 + 3);
    pushTri(f0, f1, frontApex);
    pushTri(b1, b0, backApex);
    pushTri(f0, b0, b1);
    pushTri(f0, b1, f1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return addCrystalEdges(g, 14);
}

/** Architectural tiered layout: crystal blades, diamond gem accents, and slender hanging icicles. */
function buildArchitecture() {
  const blades = [], gems = [], icicles = [], boughs = [];
  const subCount = [4, 4, 3, 3, 2, 2, 2];

  for (let k = 0; k < TIERS; k++) {
    const tk = k / TIERS;
    const E = envelope(tk, 0);
    const nBoughs = Math.round(11 - k * 0.9);
    const tierOffset = k * 0.48;
    const tierY = Y0 + tk * H;

    for (let b = 0; b < nBoughs; b++) {
      const a0 = tierOffset + (b / nBoughs) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
      const rStart = E * (0.24 + 0.12 * rnd());
      const y0 = tierY + (rnd() - 0.5) * 0.08;
      const p0 = new THREE.Vector3(Math.cos(a0) * rStart, y0, Math.sin(a0) * rStart);
      const dir0 = new THREE.Vector3(Math.cos(a0), -0.04 + rnd() * 0.10, Math.sin(a0)).normalize();
      const targetReach = E * (0.94 + 0.12 * rnd()) - rStart;
      const len0 = Math.max(0.45, targetReach / 0.64);
      const thick0 = (1.02 + 0.30 * rnd()) * (0.98 - 0.32 * tk);
      const birth0 = tk * 0.88 + rnd() * 0.04;
      blades.push({ p: p0, dir: dir0, len: len0, thick: thick0, birth: birth0 });

      const tip = p0.clone().addScaledVector(dir0, len0 * 0.62);
      boughs.push({ tip, p0, a0, E, t: tk, tier: k, birth: birth0 });

      // Secondary feathered crystal sub-shards creating tiered fir boughs with dark-sky gaps
      const ns = subCount[k];
      for (let sIdx = 0; sIdx < ns; sIdx++) {
        const f = 0.22 + (sIdx / Math.max(1, ns - 1)) * 0.56 + (rnd() - 0.5) * 0.08;
        const base = p0.clone().lerp(tip, THREE.MathUtils.clamp(f, 0.16, 0.84));
        const side = (sIdx % 2 === 0 ? 1 : -1) * (0.30 + rnd() * 0.42);
        const a = a0 + side;
        const pitch = -0.14 + rnd() * 0.40;
        const dSub = jitter(new THREE.Vector3(Math.cos(a), pitch, Math.sin(a)), 0.14);
        const lenSub = len0 * (0.42 + 0.32 * (1 - f)) * (0.76 + 0.34 * rnd());
        blades.push({
          p: base, dir: dSub, len: lenSub,
          thick: thick0 * (0.64 + 0.24 * rnd()),
          birth: birth0 + 0.015 + f * 0.025,
        });
      }

      // Inner structural facets around the trunk/spine for core refraction depth
      if (b % 2 === 0) {
        const ri = E * (0.08 + 0.18 * rnd());
        const ai = a0 + (rnd() - 0.5) * 0.6;
        blades.push({
          p: new THREE.Vector3(Math.cos(ai) * ri, tierY + 0.16 * rnd(), Math.sin(ai) * ri),
          dir: jitter(new THREE.Vector3(Math.cos(ai) * 0.7, 0.55, Math.sin(ai) * 0.7), 0.22),
          len: (0.44 + 0.34 * (1 - tk)) * (0.8 + 0.4 * rnd()),
          thick: 0.78 + 0.28 * rnd(),
          birth: tk * 0.88 + rnd() * 0.03,
        });
      }
    }

    // Extra mid-tier filler blades between primary boughs (still leaving vertical inter-tier gaps)
    const extraN = Math.round(10 - k * 1.1);
    for (let eIdx = 0; eIdx < extraN; eIdx++) {
      const a = tierOffset + ((eIdx + 0.5) / extraN) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      const rr = E * (0.30 + 0.36 * rnd());
      const yy = tierY + 0.04 + rnd() * 0.16;
      blades.push({
        p: new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr),
        dir: jitter(new THREE.Vector3(Math.cos(a), 0.06 + rnd() * 0.2, Math.sin(a)), 0.2),
        len: (0.55 + 0.45 * (1 - tk)) * (0.75 + 0.45 * rnd()),
        thick: (0.85 + 0.3 * rnd()) * (1 - 0.28 * tk),
        birth: tk * 0.88 + 0.02 + rnd() * 0.03,
      });
    }
  }

  // Tightly tapered top crown below star finial (stops cleanly below Y0 + H + 0.06)
  for (let i = 0; i < 14; i++) {
    const t = 0.89 + (i / 14) * 0.08;
    const a = i * 2.39996;
    const rr = 0.04 + 0.10 * (1 - (t - 0.89) / 0.08);
    const y = Math.min(Y0 + t * H, Y0 + H - 0.06);
    blades.push({
      p: new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr),
      dir: jitter(new THREE.Vector3(Math.cos(a) * 0.55, 0.82, Math.sin(a) * 0.55), 0.15),
      len: 0.38 + 0.24 * rnd(),
      thick: 0.72 + 0.25 * rnd(),
      birth: 0.90 + rnd() * 0.05,
    });
  }

  // Cut-crystal diamond gem accents (~110) catching faceted prism glints
  for (let i = 0; i < 110; i++) {
    const bg = boughs[Math.floor(rnd() * Math.min(boughs.length, boughs.length))];
    const f = 0.38 + 0.52 * rnd();
    const gp = bg.p0.clone().lerp(bg.tip, f).add(new THREE.Vector3((rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12));
    gems.push({
      p: gp,
      dir: jitter(new THREE.Vector3(Math.cos(bg.a0), 0.25 + rnd() * 0.4, Math.sin(bg.a0)), 0.35),
      len: (0.72 + 0.55 * rnd()) * (1.05 - 0.35 * bg.t),
      thick: (0.75 + 0.45 * rnd()) * (1.05 - 0.35 * bg.t),
      birth: bg.birth + 0.02,
    });
  }

  // Dedicated slender needle icicles (~58) hanging from outer boughs (trunk kept completely clear)
  const icicleBoughs = boughs.filter((b) => b.tier <= 4);
  for (let i = 0; i < icicleBoughs.length && icicles.length < 58; i++) {
    const bg = icicleBoughs[i];
    const skip = bg.tier === 0 ? rnd() < 0.15 : bg.tier >= 3 ? rnd() < 0.48 : rnd() < 0.3;
    if (skip) continue;
    const f = 0.68 + 0.26 * rnd();
    const anchor = bg.p0.clone().lerp(bg.tip, f);
    if (Math.hypot(anchor.x, anchor.z) < 0.65) continue;
    const maxLen = Math.max(0.18, anchor.y - 0.14);
    const len = Math.min((0.46 + 0.38 * rnd()) * (1.05 - 0.5 * bg.t), maxLen);
    icicles.push({
      p: anchor,
      dir: new THREE.Vector3((rnd() - 0.5) * 0.04, -1, (rnd() - 0.5) * 0.04).normalize(),
      len,
      thick: 0.72 + 0.32 * rnd(),
      birth: bg.birth + 0.035,
    });
    // Occasional twin icicle pair on lower major boughs
    if (bg.tier <= 2 && icicles.length < 58 && rnd() < 0.45) {
      const f2 = THREE.MathUtils.clamp(f - 0.16, 0.52, 0.9);
      const anchor2 = bg.p0.clone().lerp(bg.tip, f2);
      if (Math.hypot(anchor2.x, anchor2.z) >= 0.65) {
        const len2 = Math.min(len * (0.62 + 0.25 * rnd()), Math.max(0.16, anchor2.y - 0.14));
        icicles.push({
          p: anchor2,
          dir: new THREE.Vector3((rnd() - 0.5) * 0.04, -1, (rnd() - 0.5) * 0.04).normalize(),
          len: len2,
          thick: 0.6 + 0.25 * rnd(),
          birth: bg.birth + 0.042,
        });
      }
    }
  }

  return { blades, gems, icicles, boughs };
}

/** Lead-crystal material: midnight-clear interior, razor-sharp ridge highlights & prismatic grazing glints. */
function makeCrystalMaterial(envMap, uniforms, { instanced = false, back = false, solidTint = false } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: back ? 0x0a1c3c : (solidTint ? 0x091a3a : 0x020612),
    metalness: 0.0,
    roughness: back ? 0.05 : 0.02,
    ior: 1.85,
    specularIntensity: 1.0,
    specularColor: new THREE.Color(0xffffff),
    clearcoat: back ? 0.35 : 1.0,
    clearcoatRoughness: 0.02,
    envMap,
    envMapIntensity: back ? 1.25 : 1.75,
    flatShading: true,
    transparent: true,
    opacity: back ? (solidTint ? 0.34 : 0.24) : (solidTint ? 0.28 : 0.22),
    depthWrite: false,
    side: back ? THREE.BackSide : THREE.FrontSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrow = uniforms.uGrow;
    shader.uniforms.uWarm = uniforms.uWarm;
    let vs = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float aBirth; attribute vec3 aBary; attribute vec3 aEdgeMask;
      uniform float uGrow;
      varying vec3 vBary; varying vec3 vEdgeMask;
      varying float vAge; varying float vInner; varying float vSeed; varying vec3 vLocalP;`);
    if (instanced) {
      vs = vs
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vInner = exp(-length(instanceMatrix[3].xz) * 0.95);
          vSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          vLocalP = transformed;
          vBary = aBary; vEdgeMask = aEdgeMask;
          float age = (uGrow - aBirth) / 0.05;
          float g = clamp(age, 0.0, 1.0);
          float gm = g - 1.0;
          float gb = g >= 1.0 ? 1.0 : max(0.0, 1.0 + 2.70158 * gm * gm * gm + 1.70158 * gm * gm);
          transformed *= gb;
          vAge = age;`);
    } else {
      vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>
        vLocalP = transformed;
        vBary = aBary; vEdgeMask = aEdgeMask;
        vInner = 0.0; vAge = 100.0;
        vSeed = fract(position.y * 1.9 + position.x * 2.7);`);
    }
    shader.vertexShader = vs;

    const fsExtra = back
      ? `
          float band = 0.5 + 0.5 * sin(vLocalP.x * 24.0 + vLocalP.z * 18.0 + ndv * 4.0);
          vec3 coolRefract = mix(vec3(0.24, 0.52, 0.94), vec3(0.95, 0.85, 0.65), band * (0.35 + 0.65 * uWarm));
          totalEmissiveRadiance += edgeCol * edge * (0.20 + 0.34 * fres)
            + coolRefract * fres * (0.14 + 0.18 * band)
            + vec3(1.0, 0.72, 0.36) * uWarm * 0.12 * (1.0 - smoothstep(-0.6, 0.4, vLocalP.y));
        `
      : `
          totalEmissiveRadiance += edgeCol * edge * (0.11 + 0.28 * fres + 0.12 * uWarm * vInner)
            + vec3(0.68, 0.84, 1.0) * fres * 0.12
            + vec3(1.0, 0.66, 0.28) * uWarm * (0.02 + 0.16 * vInner) * (0.25 + 0.75 * fres)
            + vec3(0.6, 0.88, 1.0) * exp(-max(vAge, 0.0) * 1.5) * 0.28;
        `;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWarm;
        varying vec3 vBary; varying vec3 vEdgeMask;
        varying float vAge; varying float vInner; varying float vSeed; varying vec3 vLocalP;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float ndv = abs(dot(normalize(normal), normalize(vViewPosition)));
          float fres = pow(1.0 - ndv, 2.4);
          vec3 fwB = fwidth(vBary);
          vec3 a3 = smoothstep(vec3(0.0), max(fwB * 1.15, vec3(1e-5)), vBary);
          vec3 masked = mix(vec3(1.0), a3, vEdgeMask);
          float edge = 1.0 - min(masked.x, min(masked.y, masked.z));
          vec3 prism = 0.5 + 0.5 * cos(6.28318 * (ndv * 1.3 + vSeed + vec3(0.0, 0.33, 0.67)));
          vec3 edgeCol = mix(vec3(0.92, 0.96, 1.0), mix(vec3(1.0), prism, 0.45), fres);
          diffuseColor.a = clamp(diffuseColor.a + fres * 0.42 + edge * 0.24, 0.0, 0.86);
          diffuseColor.rgb *= diffuseColor.a;
          ${fsExtra}
        }`);
  };
  mat.customProgramCacheKey = () => `crystal-v6-${instanced ? 'i' : 's'}-${back ? 'b' : 'f'}-${solidTint ? 't' : 'n'}`;
  return mat;
}

export function createTree(envMap) {
  const group = new THREE.Group();
  const uniforms = { uGrow: { value: 0 }, uTime: { value: 0 }, uWarm: { value: 0 } };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();

  /* ---------- crystal blades, diamond gems & slender icicles ---------- */
  const bladeGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.04),
    new THREE.Vector2(0.062, 0.0),
    new THREE.Vector2(0.052, 0.34),
    new THREE.Vector2(0.032, 0.50),
    new THREE.Vector2(0, 0.64),
  ], 6);
  bladeGeo.scale(1.05, 1, 0.68);
  const bladeEdgeGeo = addCrystalEdges(bladeGeo, 16);

  const gemGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.16),
    new THREE.Vector2(0.11, -0.04),
    new THREE.Vector2(0.11, 0.04),
    new THREE.Vector2(0, 0.16),
  ], 6);
  gemGeo.scale(1.0, 1.15, 0.85);
  const gemEdgeGeo = addCrystalEdges(gemGeo, 16);

  const icicleGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.042, 0.04),
    new THREE.Vector2(0.036, 0.16),
    new THREE.Vector2(0.022, 0.55),
    new THREE.Vector2(0.008, 0.85),
    new THREE.Vector2(0, 1.0),
  ], 6);
  const icicleEdgeGeo = addCrystalEdges(icicleGeo, 16);

  const instMat = makeCrystalMaterial(envMap, uniforms, { instanced: true, back: false });
  const { blades, gems, icicles, boughs } = buildArchitecture();

  const buildInstanced = (edgeGeo, items) => {
    const n = Math.max(1, items.length);
    const im = new THREE.InstancedMesh(edgeGeo, instMat, n);
    const births = new Float32Array(n);
    items.forEach((it, i) => {
      q.setFromUnitVectors(up, it.dir);
      roll.setFromAxisAngle(up, rnd() * Math.PI * 2);
      q.multiply(roll);
      s.set(it.thick, it.len, it.thick);
      m4.compose(it.p, q, s);
      im.setMatrixAt(i, m4);
      births[i] = it.birth;
    });
    edgeGeo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(births, 1));
    im.frustumCulled = false;
    im.renderOrder = 3;
    group.add(im);
    return im;
  };
  buildInstanced(bladeEdgeGeo, blades);
  buildInstanced(gemEdgeGeo, gems);
  buildInstanced(icicleEdgeGeo, icicles);

  /* ---------- prominent clear hexagonal crystal trunk ---------- */
  const frontMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, back: false });
  const backMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, back: true });
  const trunkFrontMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, back: false, solidTint: true });
  const trunkBackMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, back: true, solidTint: true });
  const trunkEdgeGeo = addCrystalEdges(new THREE.CylinderGeometry(0.18, 0.34, 1.08, 6, 1), 20);
  const trunkGroup = new THREE.Group();
  trunkGroup.position.y = 0.52;
  const trunkBack = new THREE.Mesh(trunkEdgeGeo, trunkBackMat); trunkBack.renderOrder = 2;
  const trunkFront = new THREE.Mesh(trunkEdgeGeo, trunkFrontMat); trunkFront.renderOrder = 3;
  trunkGroup.add(trunkBack, trunkFront);
  trunkGroup.visible = false;
  group.add(trunkGroup);

  /* ---------- crisp jewel-like warm fairy lights inside branch corridors ---------- */
  const FL = 720;
  const fl = [];
  for (let i = 0; i < FL; i++) {
    const u = (i + 0.5) / FL;
    const t = Math.min(0.94, (1 - Math.sqrt(1 - u)) * 0.94);
    const tier = Math.min(TIERS - 1, Math.floor(t * TIERS));
    const phase = t * TIERS - tier;
    const E = envelope(t, phase * 0.85);
    const a = i * 2.39996 + (rnd() - 0.5) * 0.55;
    const rr = E * (0.08 + 0.72 * Math.pow(rnd(), 0.85));
    fl.push({
      p: new THREE.Vector3(Math.cos(a) * rr, Y0 + t * H + (rnd() - 0.5) * 0.09, Math.sin(a) * rr),
      birth: t * 0.88 + 0.03,
      r: 0.015 + rnd() * 0.010,
    });
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), FL);
  const warmA = new THREE.Color().setRGB(2.8, 1.85, 0.72), warmB = new THREE.Color().setRGB(2.6, 1.45, 0.42);
  fl.forEach((b, i) => { bulbs.setColorAt(i, rnd() < 0.72 ? warmA : warmB); m4.makeScale(0, 0, 0); bulbs.setMatrixAt(i, m4); });
  bulbs.frustumCulled = false;
  bulbs.renderOrder = 1;
  group.add(bulbs);

  const hpos = new Float32Array(FL * 3), hb = new Float32Array(FL), hr = new Float32Array(FL);
  fl.forEach((b, i) => { hpos.set([b.p.x, b.p.y, b.p.z], i * 3); hb[i] = b.birth; hr[i] = rnd(); });
  const hgeo = new THREE.BufferGeometry();
  hgeo.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
  hgeo.setAttribute('aBirth', new THREE.BufferAttribute(hb, 1));
  hgeo.setAttribute('aRnd', new THREE.BufferAttribute(hr, 1));
  const haloU = { uGrow: uniforms.uGrow, uTime: uniforms.uTime, uPR: { value: 1 }, uInt: { value: 0.7 } };
  const halo = new THREE.Points(hgeo, new THREE.ShaderMaterial({
    uniforms: haloU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aBirth; attribute float aRnd;
      uniform float uGrow, uTime, uPR, uInt; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float on = smoothstep(aBirth, aBirth + 0.03, uGrow);
        gl_PointSize = clamp((3.6 + aRnd * 2.4) * uPR * (11.5 / max(-mv.z, 0.5)) * on, 0.0, 32.0);
        vA = on * uInt * (0.72 + 0.28 * sin(uTime * (1.2 + aRnd * 1.4) + aRnd * 40.0));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float g = 0.85 * exp(-d * d * 12.0) + 0.22 * exp(-d * d * 3.0);
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.32) * g * 0.78, g * vA);
      }`,
  }));
  halo.frustumCulled = false;
  halo.renderOrder = 2;
  group.add(halo);

  /* ---------- crisp hanging gold & pearl baubles ---------- */
  const anchors = [];
  const tipCands = boughs.filter((b) => b.tier >= 1 && b.tier <= 5).map((b) => ({
    tip: b.p0.clone().lerp(b.tip, 0.78 + rnd() * 0.16),
    t: b.t,
    a: b.a0,
  }));
  // Stratified selection across azimuth wedges so ornaments distribute evenly on all sides
  for (let pass = 0; pass < 3 && anchors.length < 22; pass++) {
    for (let w = 0; w < 8 && anchors.length < 22; w++) {
      const aMin = (w / 8) * Math.PI * 2, aMax = ((w + 1) / 8) * Math.PI * 2;
      const pool = tipCands.filter((c) => {
        const an = ((c.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return an >= aMin && an < aMax && !anchors.some((ex) => ex.tip.distanceTo(c.tip) < 0.85);
      });
      if (pool.length) {
        const pick = pool[Math.floor(rnd() * pool.length)];
        anchors.push({ tip: pick.tip, t: pick.t });
      }
    }
  }
  const KINDS = [
    new THREE.MeshPhysicalMaterial({ color: 0xf0be59, metalness: 1.0, roughness: 0.10, envMap, envMapIntensity: 2.6, clearcoat: 1.0, clearcoatRoughness: 0.04, emissive: 0x482c06, emissiveIntensity: 0.40 }),
    new THREE.MeshPhysicalMaterial({ color: 0xfbf7f0, metalness: 0.05, roughness: 0.16, envMap, envMapIntensity: 1.4, clearcoat: 1.0, clearcoatRoughness: 0.05, sheen: 0.9, sheenColor: new THREE.Color(0xfff0e8), iridescence: 0.28, emissive: 0x524c44, emissiveIntensity: 0.42 }),
  ];
  const ornData = anchors.map((a, i) => ({
    ...a, kind: i % 2, L: 0.05 + rnd() * 0.04, rb: (0.105 + rnd() * 0.03) * (0.88 + 0.24 * (1 - a.t)),
    ph: rnd() * 6.28, ph2: rnd() * 6.28, w: 0.9 + rnd() * 0.5, birth: a.t * 0.88 + 0.06,
  }));
  const balls = KINDS.map((m, k) => {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 22), m, Math.max(1, ornData.filter((o) => o.kind === k).length));
    im.frustumCulled = false; im.renderOrder = 1; group.add(im); return im;
  });
  const threadGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 5); threadGeo.translate(0, -0.5, 0);
  const capGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.035, 12); capGeo.translate(0, -0.0175, 0);
  const threads = new THREE.InstancedMesh(threadGeo, new THREE.MeshBasicMaterial({ color: 0xd4b678 }), Math.max(1, ornData.length));
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: 0xe6be6c, metalness: 1, roughness: 0.22, envMap, envMapIntensity: 2.2 }), Math.max(1, ornData.length));
  threads.frustumCulled = false; caps.frustumCulled = false;
  threads.renderOrder = 1; caps.renderOrder = 1;
  group.add(threads, caps);

  function updateOrnaments(time, grow) {
    const counters = [0, 0];
    ornData.forEach((o, i) => {
      const g = growScale(grow, o.birth);
      const ax = 0.055 * Math.sin(time * o.w + o.ph), az = 0.04 * Math.sin(time * o.w * 0.83 + o.ph2);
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

  const inner1 = new THREE.PointLight(0xffb460, 0, 9, 1.2); inner1.position.set(0, 2.3, 0);
  const inner2 = new THREE.PointLight(0xffcc88, 0, 6, 1.3); inner2.position.set(0, 4.5, 0);
  group.add(inner1, inner2);

  /* ---------- 3D beveled crystal star on tapered crystal finial ---------- */
  const starGroup = new THREE.Group();
  starGroup.position.set(0, Y0 + H + 0.56, 0);
  starGroup.visible = false;
  group.add(starGroup);

  const finialEdgeGeo = addCrystalEdges(new THREE.CylinderGeometry(0.042, 0.125, 0.44, 6, 1), 20);
  const finialBack = new THREE.Mesh(finialEdgeGeo, backMat); finialBack.position.y = -0.36; finialBack.renderOrder = 2;
  const finialFront = new THREE.Mesh(finialEdgeGeo, frontMat); finialFront.position.y = -0.36; finialFront.renderOrder = 3;
  starGroup.add(finialBack, finialFront);

  const starEdgeGeo = buildStarGeometry();
  const starHolder = new THREE.Group();
  const starBack = new THREE.Mesh(starEdgeGeo, backMat); starBack.renderOrder = 3;
  const starFront = new THREE.Mesh(starEdgeGeo, frontMat); starFront.renderOrder = 4;
  starHolder.add(starBack, starFront);
  starGroup.add(starHolder);

  const glowT = glowTexture(), raysT = raysTexture(), streakT = streakTexture();
  const spr = (map, hex, k) => {
    const m = new THREE.SpriteMaterial({ map, color: new THREE.Color(hex).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.renderOrder = 4;
    starGroup.add(sp);
    return sp;
  };
  const core = spr(glowT, 0xfff8e8, 2.4); core.scale.setScalar(0.54);
  const haloS = spr(glowT, 0xffecc8, 0.45); haloS.scale.setScalar(1.8);
  const rays = spr(raysT, 0xffe8c2, 0.85); rays.scale.setScalar(1.4);
  const streak = spr(streakT, 0xd8e8ff, 0.5); streak.scale.set(1.9, 0.11, 1);
  const flashS = spr(glowT, 0xffffff, 1.5);
  const starLight = new THREE.PointLight(0xffe0b0, 0, 8, 1.4);
  starGroup.add(starLight);

  let lastGrow = -1;
  function update(time, dt, st) {
    uniforms.uTime.value = time;
    uniforms.uGrow.value = st.grow;
    uniforms.uWarm.value = 0.25 * st.grow + 0.75 * st.glow;
    haloU.uInt.value = 0.58 + 0.42 * st.glow;

    const tkScale = growScale(st.grow, 0.0, 0.06);
    trunkGroup.visible = tkScale > 0.001;
    if (trunkGroup.visible) trunkGroup.scale.setScalar(tkScale);

    if (Math.abs(st.grow - lastGrow) > 1e-4) {
      fl.forEach((b, i) => { const k = growScale(st.grow, b.birth, 0.03) * b.r; m4.makeScale(k, k, k).setPosition(b.p); bulbs.setMatrixAt(i, m4); });
      bulbs.instanceMatrix.needsUpdate = true;
      lastGrow = st.grow;
    }
    updateOrnaments(time, st.grow);

    inner1.intensity = 1.05 * st.glow + 0.3 * st.grow;
    inner2.intensity = 0.65 * st.glow + 0.2 * st.grow;

    const sg = st.star >= 1 ? 1 : Math.max(0, easeOutBack(st.star));
    starGroup.visible = st.star > 0.001 && sg > 0.001;
    if (starGroup.visible) {
      starHolder.scale.setScalar(sg);
      finialBack.scale.setScalar(sg);
      finialFront.scale.setScalar(sg);
      starHolder.rotation.y = Math.sin(time * 0.45) * 0.36;
      core.material.opacity = st.ignite * 0.85 + st.star * 0.18;
      core.scale.setScalar(0.54 * (1 + 0.04 * Math.sin(time * 1.6)));
      haloS.material.opacity = st.ignite * 0.18;
      rays.material.opacity = st.ignite * 0.14;
      rays.material.rotation += dt * 0.03;
      streak.material.opacity = st.ignite * 0.08;
      flashS.material.opacity = st.flash * 0.55;
      flashS.scale.setScalar(1.2 + st.flash * 4.8);
    }
    starLight.intensity = 0.9 * st.ignite + 2.5 * st.flash;
  }

  return { group, update, setPR: (pr) => { haloU.uPR.value = pr; } };
}
