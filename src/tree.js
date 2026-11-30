import * as THREE from 'three';
import { glowTexture, raysTexture, streakTexture } from './textures.js';

export const TREE = { H: 5.55, Y0: 0.92, R: 2.26, TIERS: 10 };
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

/** Architectural 10-tier layout: broad crystal blades, foliage cluster leaves, diamond gems & slender icicles. */
function buildArchitecture() {
  const blades = [], leaves = [], gems = [], icicles = [], boughs = [];
  const subCount = [4, 4, 4, 3, 3, 3, 3, 2, 2, 2];

  for (let k = 0; k < TIERS; k++) {
    const tk = k / TIERS;
    const E = envelope(tk, 0);
    const trunkR = THREE.MathUtils.lerp(0.23, 0.055, tk);
    const nBoughs = Math.round(11 - k * 0.65);
    const tierOffset = k * 0.52;
    const tierY = Y0 + tk * H;

    for (let b = 0; b < nBoughs; b++) {
      const a0 = tierOffset + (b / nBoughs) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
      const rStart = trunkR * (0.55 + 0.35 * rnd());
      const yJitter = k === 0 ? -0.02 + rnd() * 0.14 : (rnd() - 0.5) * 0.24;
      const y0 = tierY + yJitter;
      const p0 = new THREE.Vector3(Math.cos(a0) * rStart, y0, Math.sin(a0) * rStart);

      const pitch0 = k <= 2 ? -0.14 + rnd() * 0.10 : k <= 6 ? -0.04 + rnd() * 0.12 : 0.10 + rnd() * 0.18;
      const dir0 = new THREE.Vector3(Math.cos(a0), pitch0, Math.sin(a0)).normalize();
      const targetReach = E * (0.94 + 0.12 * rnd()) - rStart;
      const len0 = Math.max(0.45, targetReach / 0.68);
      const thick0 = (1.06 + 0.30 * rnd()) * (1.0 - 0.32 * tk);
      const birth0 = tk * 0.88 + rnd() * 0.04;
      blades.push({ p: p0, dir: dir0, len: len0, thick: thick0, birth: birth0 });

      const tip = p0.clone().addScaledVector(dir0, len0 * 0.66);
      boughs.push({ tip, p0, a0, E, t: tk, tier: k, birth: birth0 });

      // Feathered lateral crystal sub-blades branching from trunk collar out along each primary bough
      const ns = subCount[k];
      for (let sIdx = 0; sIdx < ns; sIdx++) {
        const f = 0.14 + (sIdx / Math.max(1, ns - 1)) * 0.64 + (rnd() - 0.5) * 0.08;
        const base = p0.clone().lerp(tip, THREE.MathUtils.clamp(f, 0.12, 0.84));
        const side = (sIdx % 2 === 0 ? 1 : -1) * (0.38 + rnd() * 0.56);
        const a = a0 + side;
        const pitch = -0.20 + rnd() * 0.56;
        const dSub = jitter(new THREE.Vector3(Math.cos(a), pitch, Math.sin(a)), 0.14);
        const lenSub = len0 * (0.44 + 0.32 * (1 - f)) * (0.76 + 0.34 * rnd());
        blades.push({
          p: base, dir: dSub, len: lenSub,
          thick: thick0 * (0.68 + 0.24 * rnd()),
          birth: birth0 + 0.015 + f * 0.025,
        });
      }

      // Broad crystal cluster leaves fanning up & down along the bough spine for rich interlocking volume
      const nLeaves = k < 5 ? 3 : 2;
      for (let lIdx = 0; lIdx < nLeaves; lIdx++) {
        const f = 0.14 + (lIdx / Math.max(1, nLeaves - 1)) * 0.68 + (rnd() - 0.5) * 0.08;
        const base = p0.clone().lerp(tip, THREE.MathUtils.clamp(f, 0.12, 0.82));
        const side = (lIdx % 2 === 0 ? 1 : -1) * (0.28 + rnd() * 0.62);
        const a = a0 + side;
        const upOrDown = lIdx % 2 === 0 ? 0.20 + rnd() * 0.35 : -0.25 + rnd() * 0.20;
        const dLeaf = jitter(new THREE.Vector3(Math.cos(a), upOrDown, Math.sin(a)), 0.16);
        const lenLeaf = (0.58 + 0.42 * (1 - tk)) * (0.78 + 0.36 * rnd());
        leaves.push({
          p: base, dir: dLeaf, len: lenLeaf,
          thick: (0.86 + 0.30 * rnd()) * (1.02 - 0.28 * tk),
          birth: birth0 + 0.018 + f * 0.022,
        });
      }

      // Inner structural crystal clusters anchored right around the central trunk column
      if (b % 2 === 0) {
        const ri = THREE.MathUtils.lerp(trunkR * 0.85, E * 0.42, rnd());
        const ai = a0 + (rnd() - 0.5) * 0.65;
        blades.push({
          p: new THREE.Vector3(Math.cos(ai) * ri, tierY + (rnd() - 0.5) * 0.18, Math.sin(ai) * ri),
          dir: jitter(new THREE.Vector3(Math.cos(ai) * 0.72, 0.46, Math.sin(ai) * 0.72), 0.24),
          len: (0.48 + 0.36 * (1 - tk)) * (0.8 + 0.36 * rnd()),
          thick: 0.84 + 0.28 * rnd(),
          birth: tk * 0.88 + rnd() * 0.03,
        });
      }
    }

    // Extra mid-tier filler blades between primary boughs
    const extraN = Math.round(7 - k * 0.55);
    for (let eIdx = 0; eIdx < extraN; eIdx++) {
      const a = tierOffset + ((eIdx + 0.5) / extraN) * Math.PI * 2 + (rnd() - 0.5) * 0.20;
      const rr = E * (0.28 + 0.36 * rnd());
      const yy = tierY + (rnd() - 0.5) * 0.18;
      blades.push({
        p: new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr),
        dir: jitter(new THREE.Vector3(Math.cos(a), 0.04 + rnd() * 0.24, Math.sin(a)), 0.2),
        len: (0.52 + 0.42 * (1 - tk)) * (0.75 + 0.4 * rnd()),
        thick: (0.88 + 0.28 * rnd()) * (1 - 0.28 * tk),
        birth: tk * 0.88 + 0.02 + rnd() * 0.03,
      });
    }
  }

  // Tightly tapered top crown below star finial (stops cleanly below Y0 + H + 0.06)
  for (let i = 0; i < 16; i++) {
    const t = 0.90 + (i / 16) * 0.075;
    const a = i * 2.39996;
    const rr = 0.035 + 0.10 * (1 - (t - 0.90) / 0.075);
    const y = Math.min(Y0 + t * H, Y0 + H - 0.06);
    blades.push({
      p: new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr),
      dir: jitter(new THREE.Vector3(Math.cos(a) * 0.52, 0.84, Math.sin(a) * 0.52), 0.14),
      len: 0.36 + 0.22 * rnd(),
      thick: 0.78 + 0.24 * rnd(),
      birth: 0.90 + rnd() * 0.05,
    });
  }

  // Chunky faceted diamond gem accents (~120) along branch nodes and rims
  for (let i = 0; i < 120; i++) {
    const bg = boughs[Math.floor(rnd() * boughs.length)];
    const f = 0.34 + 0.56 * rnd();
    const gp = bg.p0.clone().lerp(bg.tip, f).add(new THREE.Vector3((rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12));
    gems.push({
      p: gp,
      dir: jitter(new THREE.Vector3(Math.cos(bg.a0), 0.22 + rnd() * 0.42, Math.sin(bg.a0)), 0.38),
      len: (0.76 + 0.54 * rnd()) * (1.04 - 0.32 * bg.t),
      thick: (0.78 + 0.44 * rnd()) * (1.04 - 0.32 * bg.t),
      birth: bg.birth + 0.02,
    });
  }

  // Dedicated slender needle icicles (~62) hanging from outer boughs (trunk kept clear)
  const icicleBoughs = boughs.filter((b) => b.tier <= 6);
  for (let i = 0; i < icicleBoughs.length && icicles.length < 62; i++) {
    const bg = icicleBoughs[i];
    const skip = bg.tier === 0 ? rnd() < 0.15 : bg.tier >= 4 ? rnd() < 0.52 : rnd() < 0.34;
    if (skip) continue;
    const f = 0.68 + 0.26 * rnd();
    const anchor = bg.p0.clone().lerp(bg.tip, f);
    if (Math.hypot(anchor.x, anchor.z) < 0.68) continue;
    const maxLen = Math.max(0.18, anchor.y - 0.14);
    const len = Math.min((0.46 + 0.36 * rnd()) * (1.05 - 0.48 * bg.t), maxLen);
    icicles.push({
      p: anchor,
      dir: new THREE.Vector3((rnd() - 0.5) * 0.04, -1, (rnd() - 0.5) * 0.04).normalize(),
      len,
      thick: 0.74 + 0.32 * rnd(),
      birth: bg.birth + 0.035,
    });
    if (bg.tier <= 2 && icicles.length < 62 && rnd() < 0.42) {
      const f2 = THREE.MathUtils.clamp(f - 0.16, 0.52, 0.9);
      const anchor2 = bg.p0.clone().lerp(bg.tip, f2);
      if (Math.hypot(anchor2.x, anchor2.z) >= 0.68) {
        const len2 = Math.min(len * (0.62 + 0.25 * rnd()), Math.max(0.16, anchor2.y - 0.14));
        icicles.push({
          p: anchor2,
          dir: new THREE.Vector3((rnd() - 0.5) * 0.04, -1, (rnd() - 0.5) * 0.04).normalize(),
          len: len2,
          thick: 0.62 + 0.24 * rnd(),
          birth: bg.birth + 0.042,
        });
      }
    }
  }

  return { blades, leaves, gems, icicles, boughs };
}

/** Build 2 helical draped fairy-light strands + 12 inner branch-hung runs anchored to real boughs. */
function buildFairyStrands(boughs) {
  const strands = [];
  const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  // 2 continuous helical catenary garlands tucked inside outer-mid branch tips (r ~ 0.66..0.86 * E)
  const steps = 28;
  const turns = 4.8;
  for (let g = 0; g < 2; g++) {
    const anchors = [];
    for (let s = 0; s < steps; s++) {
      const frac = s / (steps - 1);
      const t = 0.05 + frac * 0.83;
      const ang = g * Math.PI + frac * turns * Math.PI * 2;
      const E = envelope(t, 0.2);
      let best = null, bestScore = Infinity;
      for (const bg of boughs) {
        if (Math.abs(bg.t - t) > 0.12) continue;
        const sc = Math.abs(angleDiff(bg.a0, ang)) + Math.abs(bg.t - t) * 4.5;
        if (sc < bestScore) { bestScore = sc; best = bg; }
      }
      let pt;
      if (best && Math.abs(angleDiff(best.a0, ang)) < 0.42) {
        pt = best.p0.clone().lerp(best.tip, 0.66 + 0.20 * rnd());
        pt.y -= 0.035;
      } else {
        const rr = E * (0.68 + 0.16 * rnd());
        pt = new THREE.Vector3(Math.cos(ang) * rr, Y0 + t * H - 0.035, Math.sin(ang) * rr);
      }
      anchors.push({ p: pt, t });
    }

    const poly = [];
    for (let i = 0; i < anchors.length - 1; i++) {
      const A = anchors[i], B = anchors[i + 1];
      const tMid = (A.t + B.t) * 0.5;
      const sag = 0.10 + 0.08 * (1 - tMid);
      const sub = 6;
      for (let m = 0; m < sub; m++) {
        if (i > 0 && m === 0) continue;
        const u = m / (sub - 1);
        const p = A.p.clone().lerp(B.p, u);
        p.y -= sag * Math.sin(u * Math.PI);
        poly.push({ p, t: THREE.MathUtils.lerp(A.t, B.t, u) });
      }
    }
    strands.push({ poly, spacing: 0.26 });
  }

  // ~12 short inner branch-underside light runs hanging directly beneath lower/mid boughs
  const candBoughs = boughs.filter((b) => b.tier <= 6);
  const picked = [];
  for (let i = 0; i < 12 && candBoughs.length > 0; i++) {
    const targetT = (i / 12) * 0.65;
    const targetAng = i * 2.39996;
    let best = null, bestScore = Infinity;
    for (const bg of candBoughs) {
      if (picked.includes(bg)) continue;
      const sc = Math.abs(angleDiff(bg.a0, targetAng)) + Math.abs(bg.t - targetT) * 3.5;
      if (sc < bestScore) { bestScore = sc; best = bg; }
    }
    if (!best) break;
    picked.push(best);
    const pA = best.p0.clone().lerp(best.tip, 0.44); pA.y -= 0.03;
    const pB = best.p0.clone().lerp(best.tip, 0.84); pB.y -= 0.04;
    const poly = [];
    const sag = 0.035 + 0.03 * (1 - best.t);
    for (let m = 0; m < 5; m++) {
      const u = m / 4;
      const p = pA.clone().lerp(pB, u);
      p.y -= sag * Math.sin(u * Math.PI);
      poly.push({ p, t: best.t + u * 0.03 });
    }
    strands.push({ poly, spacing: 0.21 });
  }

  // Sample rhythmic bulb attachment points (~225 bulbs total) along the strands
  const bulbs = [];
  for (const st of strands) {
    const { poly, spacing } = st;
    let carry = spacing * 0.35;
    for (let i = 0; i < poly.length - 1; i++) {
      const A = poly[i], B = poly[i + 1];
      const segLen = A.p.distanceTo(B.p);
      if (segLen < 1e-4) continue;
      let d = carry;
      while (d <= segLen) {
        const u = d / segLen;
        const p = A.p.clone().lerp(B.p, u);
        const t = THREE.MathUtils.lerp(A.t, B.t, u);
        bulbs.push({ p, birth: t * 0.88 + 0.03, r: rnd() });
        d += spacing;
      }
      carry = d - segLen;
    }
  }

  return { strands, bulbs };
}

/** Merge strand polylines into one smooth thin tube BufferGeometry with per-vertex aBirth. */
function buildWireGeometry(strands, radius = 0.0065, radialSegs = 4) {
  const positions = [], normals = [], births = [], indices = [];
  const tan = new THREE.Vector3(), nrm = new THREE.Vector3(), bin = new THREE.Vector3();
  const prevTan = new THREE.Vector3(), rotQ = new THREE.Quaternion(), worldUp = new THREE.Vector3(0, 1, 0), altAxis = new THREE.Vector3(1, 0, 0);
  const vPos = new THREE.Vector3(), vNrm = new THREE.Vector3();
  let vOffset = 0;

  for (const { poly } of strands) {
    if (poly.length < 2) continue;
    for (let i = 0; i < poly.length; i++) {
      const prev = poly[Math.max(0, i - 1)].p;
      const next = poly[Math.min(poly.length - 1, i + 1)].p;
      tan.subVectors(next, prev).normalize();
      if (i === 0) {
        const ref = Math.abs(tan.dot(worldUp)) > 0.9 ? altAxis : worldUp;
        nrm.crossVectors(tan, ref).normalize();
      } else {
        rotQ.setFromUnitVectors(prevTan, tan);
        nrm.applyQuaternion(rotQ).normalize();
      }
      bin.crossVectors(tan, nrm).normalize();
      prevTan.copy(tan);

      const center = poly[i].p;
      const birth = poly[i].t * 0.88 + 0.05;
      for (let j = 0; j < radialSegs; j++) {
        const ang = (j / radialSegs) * Math.PI * 2;
        const cs = Math.cos(ang), sn = Math.sin(ang);
        vNrm.copy(nrm).multiplyScalar(cs).addScaledVector(bin, sn).normalize();
        vPos.copy(center).addScaledVector(vNrm, radius);
        positions.push(vPos.x, vPos.y, vPos.z);
        normals.push(vNrm.x, vNrm.y, vNrm.z);
        births.push(birth);
      }
    }
    for (let i = 0; i < poly.length - 1; i++) {
      const r0 = vOffset + i * radialSegs;
      const r1 = vOffset + (i + 1) * radialSegs;
      for (let j = 0; j < radialSegs; j++) {
        const jn = (j + 1) % radialSegs;
        indices.push(r0 + j, r1 + j, r1 + jn);
        indices.push(r0 + j, r1 + jn, r0 + jn);
      }
    }
    vOffset += poly.length * radialSegs;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('aBirth', new THREE.Float32BufferAttribute(births, 1));
  g.setIndex(indices);
  return g;
}

/**
 * Water-clear optical Swarovski crystal material: colorless base transparency,
 * reflectance-driven alpha, internal PMREM refraction, and sharp diamond fire.
 */
function makeCrystalMaterial(envMap, uniforms, { instanced = false, baseAlpha = 0.30, solidTint = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x02050e,
    metalness: 0.16,
    roughness: 0.022,
    envMap,
    envMapIntensity: 2.35,
    flatShading: false,
    transparent: true,
    opacity: baseAlpha,
    depthWrite: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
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
          vInner = exp(-length(instanceMatrix[3].xz) * 0.9);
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

    const lpExpr = solidTint ? 'sin(vLocalP * vec3(4.5, 1.4, 4.5)) * 0.35' : 'vLocalP * 0.75';
    const trunkExtra = solidTint
      ? `
          float band = 0.5 + 0.5 * sin(vLocalP.x * 22.0 + vLocalP.z * 16.0 + ndv * 3.5);
          vec3 trunkBand = mix(vec3(0.45, 0.72, 1.0), vec3(1.0, 0.88, 0.64), band * (0.25 + 0.75 * uWarm));
          float baseGlow = 1.0 - smoothstep(0.0, 1.4, vLocalP.y);
          float midWarm = smoothstep(0.5, 1.5, vLocalP.y) * smoothstep(6.4, 4.8, vLocalP.y);
          totalEmissiveRadiance += trunkBand * (0.12 + 0.22 * fres) * band
            + vec3(1.0, 0.76, 0.40) * uWarm * (0.16 * baseGlow + 0.14 * midWarm);
        `
      : '';

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWarm;
        varying vec3 vBary; varying vec3 vEdgeMask;
        varying float vAge; varying float vInner; varying float vSeed; varying vec3 vLocalP;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 Nv = normal * inversesqrt(max(dot(normal, normal), 1e-6));
          vec3 Vv = vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-6));
          if (dot(Nv, Vv) < 0.0) Nv = -Nv;
          float ndv = clamp(dot(Nv, Vv), 0.0, 1.0);
          float fres = pow(max(1.0 - ndv, 1e-4), 2.5);
          vec3 fwB = fwidth(vBary);
          vec3 a3 = smoothstep(vec3(0.0), max(fwB * 1.05, vec3(1e-5)), vBary);
          vec3 masked = mix(vec3(1.0), a3, vEdgeMask);
          float edge = 1.0 - min(masked.x, min(masked.y, masked.z));
          vec3 prism = 0.5 + 0.5 * cos(6.28318 * (ndv * 1.3 + vSeed + vec3(0.0, 0.33, 0.67)));
          vec3 edgeCol = mix(vec3(0.96, 0.98, 1.0), mix(vec3(1.0), prism, 0.34), fres);

          vec3 crystalInterior = vec3(0.0);
          vec3 refrCol = vec3(0.0);
          #ifdef ENVMAP_TYPE_PMREM
            vec3 refrV = refract(-Vv, Nv, 0.605);
            vec3 lp = ${lpExpr};
            vec3 bRaw = refrV + lp + vec3(0.24 * sin(vSeed * 6.2831), 0.16 * cos(vSeed * 9.42), 0.24 * cos(vSeed * 6.2831));
            vec3 refrW = transformDirectionByInverseViewMatrix(bRaw * inversesqrt(max(dot(bRaw, bRaw), 1e-5)), viewMatrix);
            refrCol = textureLod(envMap, envMapRotation * refrW, roughnessToMip(0.025)).rgb;
            crystalInterior = min(refrCol * 0.62 + vec3(0.012, 0.025, 0.055) * ndv, vec3(4.5));
          #endif

          vec3 reflV = reflect(-Vv, Nv);
          float glint = pow(max(dot(reflV, normalize(vec3(0.28, 0.76, 0.58))), 1e-4), 56.0);
          float refrLuma = clamp(dot(refrCol, vec3(0.299, 0.587, 0.114)), 0.0, 2.0);
          float flash = clamp(refrLuma * 0.42 + glint * 1.4, 0.0, 0.56);
          diffuseColor.a = clamp(diffuseColor.a + fres * 0.46 + edge * 0.36 + flash, 0.26, 0.96);

          totalEmissiveRadiance += crystalInterior
            + edgeCol * edge * (0.14 + 0.52 * fres + 0.25 * min(refrLuma, 1.5))
            + vec3(0.88, 0.94, 1.0) * fres * 0.16
            + mix(vec3(1.0, 0.99, 1.0), prism, 0.38) * glint * 1.65
            + vec3(1.0, 0.76, 0.40) * uWarm * (0.04 + 0.30 * vInner) * (0.35 + 0.65 * min(refrLuma + fres, 1.4))
            + vec3(0.85, 0.94, 1.0) * exp(-max(vAge, 0.0) * 1.6) * 0.22;
          ${trunkExtra}
          totalEmissiveRadiance = min(totalEmissiveRadiance, vec3(7.0));
        }`);
  };
  mat.customProgramCacheKey = () => `crystal-clear-v14-${instanced ? 'i' : 's'}-${solidTint ? 't' : 'n'}`;
  return mat;
}

export function createTree(envMap) {
  const group = new THREE.Group();
  const uniforms = { uGrow: { value: 0 }, uTime: { value: 0 }, uWarm: { value: 0 } };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();

  /* ---------- broad crystal blades, foliage cluster leaves, diamond gems & slender icicles ---------- */
  const bladeGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.05),
    new THREE.Vector2(0.082, 0.0),
    new THREE.Vector2(0.070, 0.34),
    new THREE.Vector2(0.044, 0.52),
    new THREE.Vector2(0, 0.68),
  ], 6);
  bladeGeo.scale(1.20, 1.0, 0.72);
  const bladeEdgeGeo = addCrystalEdges(bladeGeo, 16);

  const leafGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.04),
    new THREE.Vector2(0.095, 0.08),
    new THREE.Vector2(0.076, 0.28),
    new THREE.Vector2(0, 0.46),
  ], 6);
  leafGeo.scale(1.30, 1.0, 0.56);
  const leafEdgeGeo = addCrystalEdges(leafGeo, 16);

  const gemGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.17),
    new THREE.Vector2(0.125, -0.045),
    new THREE.Vector2(0.125, 0.045),
    new THREE.Vector2(0, 0.17),
  ], 6);
  gemGeo.scale(1.05, 1.15, 0.88);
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

  const instMat = makeCrystalMaterial(envMap, uniforms, { instanced: true, baseAlpha: 0.30 });
  const { blades, leaves, gems, icicles, boughs } = buildArchitecture();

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
  buildInstanced(leafEdgeGeo, leaves);
  buildInstanced(gemEdgeGeo, gems);
  buildInstanced(icicleEdgeGeo, icicles);

  /* ---------- full-height continuous solid hexagonal crystal trunk ---------- */
  const trunkMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, baseAlpha: 0.42, solidTint: true });
  const trunkGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.35, 0.0),
    new THREE.Vector2(0.24, 0.94),
    new THREE.Vector2(0.20, 2.15),
    new THREE.Vector2(0.15, 3.55),
    new THREE.Vector2(0.10, 5.05),
    new THREE.Vector2(0.052, 6.54),
    new THREE.Vector2(0.0, 6.54),
  ], 6);
  const trunkEdgeGeo = addCrystalEdges(trunkGeo, 14);
  const trunk = new THREE.Mesh(trunkEdgeGeo, trunkMat);
  trunk.position.y = -0.02;
  trunk.renderOrder = 3;
  trunk.visible = false;
  group.add(trunk);

  /* ---------- draped fairy-light strands & hanging teardrop bulbs ---------- */
  const { strands, bulbs: fl } = buildFairyStrands(boughs);
  const FL = fl.length;

  const wireGeo = buildWireGeometry(strands, 0.0065, 4);
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x866734, metalness: 0.85, roughness: 0.32, envMap, envMapIntensity: 1.6, emissive: 0x3e270a, emissiveIntensity: 0.45,
  });
  wireMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrow = uniforms.uGrow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBirth;\nvarying float vBirth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBirth = aBirth;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGrow;\nvarying float vBirth;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vBirth > uGrow) discard;');
  };
  wireMat.customProgramCacheKey = () => 'fairy-wire-v1';
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  wireMesh.frustumCulled = false;
  wireMesh.renderOrder = 1;
  group.add(wireMesh);

  const addGpuGrow = (mat, key) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrow = uniforms.uGrow;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBirth;\nuniform float uGrow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(aBirth, aBirth + 0.03, uGrow);');
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  };

  const socketGeo = new THREE.CylinderGeometry(0.009, 0.012, 0.017, 6);
  socketGeo.translate(0, -0.0085, 0);
  const sockets = new THREE.InstancedMesh(socketGeo, addGpuGrow(new THREE.MeshStandardMaterial({
    color: 0xc2984e, metalness: 0.9, roughness: 0.25, envMap, envMapIntensity: 1.8, emissive: 0x3a2408, emissiveIntensity: 0.35,
  }), 'fairy-socket-v1'), FL);
  sockets.frustumCulled = false;
  sockets.renderOrder = 1;
  group.add(sockets);

  const bulbGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.012, -0.007),
    new THREE.Vector2(0.020, -0.021),
    new THREE.Vector2(0.016, -0.034),
    new THREE.Vector2(0, -0.043),
  ], 8);
  const bulbs = new THREE.InstancedMesh(bulbGeo, addGpuGrow(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'fairy-bulb-v1'), FL);
  const warmA = new THREE.Color().setRGB(2.3, 1.50, 0.52), warmB = new THREE.Color().setRGB(2.1, 1.30, 0.40);
  const flBirths = new Float32Array(FL);
  fl.forEach((b, i) => {
    flBirths[i] = b.birth;
    bulbs.setColorAt(i, rnd() < 0.72 ? warmA : warmB);
    m4.makeTranslation(b.p.x, b.p.y, b.p.z);
    sockets.setMatrixAt(i, m4);
    m4.makeTranslation(b.p.x, b.p.y - 0.013, b.p.z);
    bulbs.setMatrixAt(i, m4);
  });
  const flBirthAttr = new THREE.InstancedBufferAttribute(flBirths, 1);
  socketGeo.setAttribute('aBirth', flBirthAttr);
  bulbGeo.setAttribute('aBirth', flBirthAttr);
  sockets.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  bulbs.frustumCulled = false;
  bulbs.renderOrder = 1;
  group.add(bulbs);

  const hpos = new Float32Array(FL * 3), hb = new Float32Array(FL), hr = new Float32Array(FL);
  fl.forEach((b, i) => { hpos.set([b.p.x, b.p.y - 0.032, b.p.z], i * 3); hb[i] = b.birth; hr[i] = b.r; });
  const hgeo = new THREE.BufferGeometry();
  hgeo.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
  hgeo.setAttribute('aBirth', new THREE.BufferAttribute(hb, 1));
  hgeo.setAttribute('aRnd', new THREE.BufferAttribute(hr, 1));
  const haloU = { uGrow: uniforms.uGrow, uTime: uniforms.uTime, uPR: { value: 1 }, uInt: { value: 0.6 } };
  const halo = new THREE.Points(hgeo, new THREE.ShaderMaterial({
    uniforms: haloU, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aBirth; attribute float aRnd;
      uniform float uGrow, uTime, uPR, uInt; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float on = smoothstep(aBirth, aBirth + 0.03, uGrow);
        gl_PointSize = clamp((3.4 + aRnd * 1.6) * uPR * (11.5 / max(-mv.z, 0.5)) * on, 0.0, 28.0);
        vA = on * uInt * (0.76 + 0.24 * sin(uTime * (1.2 + aRnd * 1.3) + aRnd * 40.0));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float g = 0.85 * exp(-d * d * 13.0) + 0.16 * exp(-d * d * 3.0);
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.34) * g * 0.82, g * vA);
      }`,
  }));
  halo.frustumCulled = false;
  halo.renderOrder = 2;
  group.add(halo);

  /* ---------- crisp hanging gold & pearl baubles ---------- */
  const anchors = [];
  const tipCands = boughs.filter((b) => b.tier >= 1 && b.tier <= 7).map((b) => ({
    tip: b.p0.clone().lerp(b.tip, 0.82 + rnd() * 0.14),
    t: b.t,
    a: b.a0,
  }));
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
    new THREE.MeshStandardMaterial({ color: 0xf0be59, metalness: 1.0, roughness: 0.08, envMap, envMapIntensity: 2.4, emissive: 0x4a2c06, emissiveIntensity: 0.36 }),
    new THREE.MeshStandardMaterial({ color: 0xf7f2ea, metalness: 0.12, roughness: 0.18, envMap, envMapIntensity: 1.5, emissive: 0x3a342e, emissiveIntensity: 0.36 }),
  ];
  const ornData = anchors.map((a, i) => ({
    ...a, kind: i % 2, L: 0.05 + rnd() * 0.04, rb: (0.105 + rnd() * 0.03) * (0.88 + 0.24 * (1 - a.t)),
    ph: rnd() * 6.28, ph2: rnd() * 6.28, w: 0.9 + rnd() * 0.5, birth: a.t * 0.88 + 0.06,
  }));
  const balls = KINDS.map((m, k) => {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), m, Math.max(1, ornData.filter((o) => o.kind === k).length));
    im.frustumCulled = false; im.renderOrder = 1; group.add(im); return im;
  });
  const threadGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 5); threadGeo.translate(0, -0.5, 0);
  const capGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.035, 12); capGeo.translate(0, -0.0175, 0);
  const threads = new THREE.InstancedMesh(threadGeo, new THREE.MeshBasicMaterial({ color: 0xd4b678 }), Math.max(1, ornData.length));
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: 0xe6be6c, metalness: 1, roughness: 0.22, envMap, envMapIntensity: 2.2 }), Math.max(1, ornData.length));
  threads.frustumCulled = false; caps.frustumCulled = false;
  threads.renderOrder = 1; caps.renderOrder = 1;
  group.add(threads, caps);

  const tmpCap = new THREE.Vector3(), tmpBall = new THREE.Vector3();
  function updateOrnaments(time, grow) {
    const counters = [0, 0];
    ornData.forEach((o, i) => {
      const g = growScale(grow, o.birth);
      const ax = 0.055 * Math.sin(time * o.w + o.ph), az = 0.04 * Math.sin(time * o.w * 0.83 + o.ph2);
      const d = v.set(Math.sin(ax), -1, Math.sin(az)).normalize();
      q.setFromUnitVectors(down, d);
      m4.compose(o.tip, q, s.set(g + 1e-5, o.L * g + 1e-5, g + 1e-5)); threads.setMatrixAt(i, m4);
      tmpCap.copy(o.tip).addScaledVector(d, o.L * g);
      m4.compose(tmpCap, q, s.setScalar(g + 1e-5)); caps.setMatrixAt(i, m4);
      tmpBall.copy(tmpCap).addScaledVector(d, (0.03 + o.rb * 0.97) * g);
      m4.compose(tmpBall, q, s.setScalar(o.rb * g + 1e-5)); balls[o.kind].setMatrixAt(counters[o.kind]++, m4);
    });
    threads.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true;
    balls.forEach((b) => (b.instanceMatrix.needsUpdate = true));
  }
  updateOrnaments(0, 0);

  const inner1 = new THREE.PointLight(0xffbe68, 0, 10, 1.2); inner1.position.set(0, 3.0, 0);
  group.add(inner1);

  /* ---------- solid 3D beveled crystal star on tapered crystal finial ---------- */
  const starGroup = new THREE.Group();
  starGroup.position.set(0, Y0 + H + 0.56, 0);
  starGroup.visible = false;
  group.add(starGroup);

  const finialMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, baseAlpha: 0.40 });
  const finialEdgeGeo = addCrystalEdges(new THREE.CylinderGeometry(0.044, 0.125, 0.44, 6, 1), 20);
  const finial = new THREE.Mesh(finialEdgeGeo, finialMat);
  finial.position.y = -0.36;
  finial.renderOrder = 3;
  starGroup.add(finial);

  const starMat = makeCrystalMaterial(envMap, uniforms, { instanced: false, baseAlpha: 0.34 });
  const star = new THREE.Mesh(buildStarGeometry(), starMat);
  star.renderOrder = 4;
  starGroup.add(star);

  const glowT = glowTexture(), raysT = raysTexture(), streakT = streakTexture();
  const spr = (map, hex, k) => {
    const m = new THREE.SpriteMaterial({ map, color: new THREE.Color(hex).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.renderOrder = 5;
    starGroup.add(sp);
    return sp;
  };
  const core = spr(glowT, 0xfff8e8, 2.1); core.scale.setScalar(0.50);
  const haloS = spr(glowT, 0xffecc8, 0.45); haloS.scale.setScalar(1.8);
  const rays = spr(raysT, 0xffe8c2, 0.85); rays.scale.setScalar(1.4);
  const streak = spr(streakT, 0xd8e8ff, 0.5); streak.scale.set(1.9, 0.11, 1);
  const flashS = spr(glowT, 0xffffff, 1.5);
  const starLight = new THREE.PointLight(0xffe0b0, 0, 8, 1.4);
  starGroup.add(starLight);

  function update(time, dt, st) {
    uniforms.uTime.value = time;
    uniforms.uGrow.value = st.grow;
    uniforms.uWarm.value = 0.25 * st.grow + 0.75 * st.glow;
    haloU.uInt.value = 0.48 + 0.36 * st.glow;

    const tkXZ = growScale(st.grow, 0.0, 0.08);
    const tkY = THREE.MathUtils.clamp(st.grow / 0.92, 0.0, 1.0);
    trunk.visible = tkXZ > 0.001 && tkY > 0.001;
    if (trunk.visible) trunk.scale.set(tkXZ, Math.max(0.001, tkY), tkXZ);

    if (st.grow >= 0.04) updateOrnaments(time, st.grow);

    inner1.intensity = 1.35 * st.glow + 0.35 * st.grow;

    const sg = st.star >= 1 ? 1 : Math.max(0, easeOutBack(st.star));
    starGroup.visible = st.star > 0.001 && sg > 0.001;
    if (starGroup.visible) {
      star.scale.setScalar(sg);
      finial.scale.setScalar(sg);
      star.rotation.y = Math.sin(time * 0.45) * 0.36;
      core.material.opacity = st.ignite * 0.85 + st.star * 0.18;
      core.scale.setScalar(0.50 * (1 + 0.04 * Math.sin(time * 1.6)));
      haloS.material.opacity = st.ignite * 0.18;
      rays.material.opacity = st.ignite * 0.14;
      rays.material.rotation += dt * 0.03;
      streak.material.opacity = st.ignite * 0.08;
      flashS.material.opacity = st.flash * 0.55;
      flashS.scale.setScalar(1.2 + st.flash * 4.8);
    }
    starLight.intensity = 0.9 * st.ignite + 2.5 * st.flash;
  }

  function setPrecompileVisible(on) {
    if (on) {
      trunk.visible = true; trunk.scale.set(1, 1, 1);
      starGroup.visible = true; star.scale.setScalar(1); finial.scale.setScalar(1);
    } else {
      trunk.visible = false;
      starGroup.visible = false;
    }
  }

  return { group, update, setPR: (pr) => { haloU.uPR.value = pr; }, setPrecompileVisible };
}
