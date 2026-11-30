import * as THREE from 'three';
import { POINT_FRAG } from './glsl.js';

export function createFireworks(SLOTS = 8, PER = 380) {
  const N = SLOTS * PER;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), burst = new Float32Array(N), rnd = new Float32Array(N * 2);
  for (let b = 0; b < SLOTS; b++) {
    for (let j = 0; j < PER; j++) {
      const i = b * PER + j;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const sp = (Math.random() < 0.75 ? 1.5 + Math.random() * 0.45 : 0.6 + Math.random() * 0.5);
      vel.set([Math.cos(a) * s * sp, u * sp, Math.sin(a) * s * sp], i * 3);
      burst[i] = b;
      rnd[i * 2] = Math.random(); rnd[i * 2 + 1] = Math.random();
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  geo.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 2));

  const uniforms = {
    uTime: { value: 0 }, uPR: { value: 1 },
    uOrigins: { value: Array.from({ length: SLOTS }, () => new THREE.Vector3()) },
    uColors: { value: Array.from({ length: SLOTS }, () => new THREE.Vector3(1, 1, 1)) },
    uStarts: { value: new Array(SLOTS).fill(-100) },
    uScales: { value: new Array(SLOTS).fill(1) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #define SLOTS ${SLOTS}
      attribute vec3 aVel; attribute float aBurst; attribute vec2 aRnd;
      uniform float uTime, uPR;
      uniform vec3 uOrigins[SLOTS]; uniform vec3 uColors[SLOTS]; uniform float uStarts[SLOTS]; uniform float uScales[SLOTS];
      varying vec3 vColor; varying float vAlpha;
      void main(){
        int b = int(aBurst + 0.5);
        float t = uTime - uStarts[b];
        if (t < 0.0 || t > 2.8) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); gl_PointSize = 0.0; vColor = vec3(0.0); vAlpha = 0.0; return; }
        float k = 1.35;
        vec3 p = uOrigins[b] + aVel * uScales[b] * (1.0 - exp(-k * t)) / k + vec3(0.0, -0.55, 0.0) * t * t * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float fade = 1.0 - smoothstep(1.1, 2.8, t);
        float crackle = t > 1.2 ? (0.4 + 0.6 * step(0.45, fract(t * 11.0 + aRnd.x * 7.0))) : 1.0;
        vAlpha = fade * crackle * smoothstep(0.0, 0.06, t);
        vec3 c = mix(uColors[b], vec3(1.0, 0.96, 0.88), clamp(aRnd.y * 0.35 + max(0.0, 0.3 - t) * 2.0, 0.0, 1.0));
        vColor = c * (1.25 - t * 0.3);
        gl_PointSize = clamp((2.6 + aRnd.x * 2.4) * uPR * (11.0 / max(-mv.z, 0.5)) * (1.0 - 0.3 * t / 2.8), 0.0, 40.0);
      }`,
    fragmentShader: POINT_FRAG,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 7;

  let next = 0;
  return {
    points, uniforms,
    launch(origin, color, time, scale = 1) {
      const i = next++ % SLOTS;
      uniforms.uOrigins.value[i].copy(origin);
      uniforms.uColors.value[i].copy(color);
      uniforms.uStarts.value[i] = time;
      uniforms.uScales.value[i] = scale;
    },
    reset() { uniforms.uStarts.value.fill(-100); },
  };
}
