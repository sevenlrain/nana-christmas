import * as THREE from 'three';
import { bokehTexture, flakeTexture } from './textures.js';

export function createSnow(count = 1800) {
  const pos = new Float32Array(count * 3), rnd = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 32;
    pos[i * 3 + 1] = Math.random() * 16;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    rnd[i * 3] = Math.random(); rnd[i * 3 + 1] = Math.random(); rnd[i * 3 + 2] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 3));
  const uniforms = { uTime: { value: 0 }, uPR: { value: 1 }, uFade: { value: 0.85 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aRand; uniform float uTime, uPR, uFade; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y - uTime * (0.28 + aRand.x * 0.42), 16.0);
        p.x += sin(uTime * 0.55 + aRand.y * 6.2831) * 0.38;
        p.z += cos(uTime * 0.42 + aRand.z * 6.2831) * 0.38;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.1 + aRand.z * 1.7) * uPR * (12.0 / max(-mv.z, 0.6)), 0.0, 26.0);
        vA = uFade * (0.35 + 0.5 * aRand.y) * smoothstep(0.0, 1.1, p.y) * smoothstep(16.0, 14.0, p.y);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(0.90, 0.94, 1.0), smoothstep(0.5, 0.06, d) * vA);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return { points, uniforms };
}

export function createBokeh(camera) {
  const group = new THREE.Group();
  camera.add(group);
  const tB = bokehTexture(), tF = flakeTexture();
  const geo = new THREE.PlaneGeometry(1, 1);
  const lanes = [-0.88, 0.86, -0.78, 0.82];
  const initY = [-0.15, 0.25, 0.72, -0.55];
  const isFlake = [true, true, false, false];
  const items = [];
  for (let i = 0; i < 4; i++) {
    const flake = isFlake[i];
    const mat = new THREE.MeshBasicMaterial({
      map: flake ? tF : tB, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, opacity: 0, color: new THREE.Color(flake ? 0xeaf2ff : 0xd4e4ff),
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 20;
    group.add(m);
    items.push({
      m, lane: lanes[i], nx: lanes[i], ny: initY[i], z: -(2.4 + i * 0.45),
      s: flake ? 0.52 + (i % 2) * 0.12 : 0.24 + (i % 2) * 0.08,
      sp: 0.025 + i * 0.008, ph: i * 1.7,
      op: flake ? 0.22 : 0.11, rot: (i % 2 === 0 ? 1 : -1) * 0.14,
    });
  }
  function update(dt, time, fade) {
    const t = Math.tan((camera.fov * Math.PI) / 360);
    for (const it of items) {
      it.ny -= it.sp * dt;
      if (it.ny < -1.25) { it.ny = 1.25; it.nx = it.lane + (Math.random() - 0.5) * 0.06; }
      const hh = -it.z * t, hw = hh * camera.aspect;
      it.m.position.set(it.nx * hw + Math.sin(time * 0.35 + it.ph) * 0.04, it.ny * hh, it.z);
      it.m.scale.setScalar(it.s);
      it.m.rotation.z += it.rot * dt;
      it.m.material.opacity = it.op * fade;
    }
  }
  return { update };
}
