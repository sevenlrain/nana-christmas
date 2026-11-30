import * as THREE from 'three';
import { TREE } from './tree.js';
import { POINT_FRAG } from './glsl.js';

export const HEART_CENTER = new THREE.Vector3(0, 3.4, 0);

export function createStory(N = 6000) {
  const pos = new Float32Array(N * 3), heart = new Float32Array(N * 3), tree = new Float32Array(N * 3);
  const rand = new Float32Array(N * 4), seq = new Float32Array(N), strand = new Float32Array(N);
  const TURNS = 5.2;
  for (let i = 0; i < N; i++) {
    let x, y, z;
    do {
      x = (Math.random() - 0.5) * 15; y = 0.4 + Math.random() * 10.5; z = (Math.random() - 0.5) * 11 - 0.5;
    } while (Math.hypot(x, y - HEART_CENTER.y, z) < 2.4);
    pos.set([x, y, z], i * 3);

    const tt = Math.random() * Math.PI * 2;
    const sr = Math.pow(Math.random(), 0.25);
    const hx = 16 * Math.pow(Math.sin(tt), 3);
    const hy = 13 * Math.cos(tt) - 5 * Math.cos(2 * tt) - 2 * Math.cos(3 * tt) - Math.cos(4 * tt);
    const k = 0.072 * sr;
    const thick = 0.42 * Math.sqrt(Math.max(0, 1 - sr * sr * 0.85));
    heart.set([hx * k, hy * k + 0.18, (Math.random() * 2 - 1) * thick], i * 3);

    const dust = Math.random() < 0.16;
    const st = i % 2;
    const sq = Math.random() < 0.7 ? 1 - Math.sqrt(Math.random()) : Math.random();
    const rr = TREE.R * (1 - sq) * 1.08 + 0.2;
    const ang = sq * TURNS * Math.PI * 2 + st * Math.PI;
    const jr = dust ? 0.35 : 0.06;
    tree.set([
      Math.cos(ang) * rr + (Math.random() - 0.5) * jr * 2,
      TREE.Y0 + sq * (TREE.H + 0.05) + (Math.random() - 0.5) * jr * 1.5,
      Math.sin(ang) * rr + (Math.random() - 0.5) * jr * 2,
    ], i * 3);
    seq[i] = sq;
    strand[i] = dust ? 2 : st;
    rand.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aHeart', new THREE.BufferAttribute(heart, 3));
  geo.setAttribute('aTree', new THREE.BufferAttribute(tree, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  geo.setAttribute('aSeq', new THREE.BufferAttribute(seq, 1));
  geo.setAttribute('aStrand', new THREE.BufferAttribute(strand, 1));

  const uniforms = {
    uTime: { value: 0 }, uP1: { value: 0 }, uP2: { value: 0 }, uBeat: { value: 0 },
    uPR: { value: 1 }, uFade: { value: 0 }, uFlow: { value: 0 }, uSettle: { value: 0 }, uHeartCenter: { value: HEART_CENTER },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aHeart; attribute vec3 aTree; attribute vec4 aRand; attribute float aSeq; attribute float aStrand;
      uniform float uTime, uP1, uP2, uBeat, uPR, uFade, uFlow, uSettle;
      uniform vec3 uHeartCenter;
      varying vec3 vColor; varying float vAlpha;
      void main(){
        vec3 sc = position;
        sc.x += sin(uTime * 0.35 + aRand.x * 6.2831) * 0.35;
        sc.y += sin(uTime * 0.5 + aRand.y * 6.2831) * 0.3;
        sc.z += cos(uTime * 0.3 + aRand.z * 6.2831) * 0.35;

        float l1 = clamp(uP1 * 1.45 - aRand.x * 0.45, 0.0, 1.0);
        float e1 = l1 * l1 * (3.0 - 2.0 * l1);
        vec3 hp = aHeart * (1.0 + uBeat * 0.08) + uHeartCenter;
        hp += vec3(sin(uTime * 1.3 + aRand.z * 20.0), cos(uTime * 1.1 + aRand.w * 20.0), sin(uTime * 0.9 + aRand.y * 20.0)) * 0.025;
        vec3 p = mix(sc, hp, e1);
        float sw = (1.0 - e1) * e1 * 3.0;
        float cs = cos(sw), sn = sin(sw);
        vec2 rel = p.xz - uHeartCenter.xz;
        p.xz = uHeartCenter.xz + mat2(cs, -sn, sn, cs) * rel;

        float l2 = clamp(uP2 * 1.7 - aSeq * 0.7, 0.0, 1.0);
        float e2 = l2 * l2 * (3.0 - 2.0 * l2);
        vec3 q = mix(p, aTree, e2);
        float ang = (1.0 - e2) * e2 * 7.0 * (0.6 + 0.4 * aRand.y);
        cs = cos(ang); sn = sin(ang);
        q.xz = mat2(cs, -sn, sn, cs) * q.xz;
        q.y += sin(e2 * 3.14159) * 0.9 * aRand.z;

        vec4 mv = modelViewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.6 + 0.4 * sin(uTime * (2.0 + aRand.w * 3.0) + aRand.x * 40.0);
        float flow = 0.5 + 0.5 * sin(aSeq * 70.0 - uTime * 3.2);
        float size = (2.2 + aRand.z * 2.6) * mix(1.0, 0.8, e2);
        gl_PointSize = clamp(size * uPR * (11.0 / max(-mv.z, 0.5)) * (0.75 + 0.35 * tw), 0.0, 22.0);

        vec3 cSc = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.84, 0.6), aRand.y);
        vec3 cH = mix(vec3(1.0, 0.5, 0.6), vec3(1.0, 0.8, 0.55), aRand.y * 0.8);
        vec3 cT = aStrand < 0.5 ? vec3(1.0, 0.76, 0.40) : (aStrand < 1.5 ? vec3(0.78, 0.9, 1.0) : mix(vec3(1.0, 0.8, 0.5), vec3(0.8, 0.9, 1.0), aRand.w));
        vec3 col = mix(mix(cSc, cH, e1), cT, e2);
        float density = mix(mix(1.0, 0.2 + 0.06 * uBeat, e1), aStrand > 1.5 ? 0.18 : 0.45, e2);
        density *= 1.0 - uSettle * e2;
        float bright = (1.2 + 1.2 * tw) * density * mix(1.0, 0.85 + 0.3 * flow, e2 * uFlow);
        vColor = col * bright;
        vAlpha = uFade * (0.5 + 0.5 * tw);
      }`,
    fragmentShader: POINT_FRAG,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  return { points, uniforms };
}
