import * as THREE from 'three';
import { NOISE } from './glsl.js';

function ihash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = ihash(xi, yi), b = ihash(xi + 1, yi), c = ihash(xi, yi + 1), d = ihash(xi + 1, yi + 1);
  const ab = a + (b - a) * u, cd = c + (d - c) * u;
  return ab + (cd - ab) * v;
}
function fbm(x, y) {
  let s = 0, a = 0.5;
  for (let i = 0; i < 5; i++) { s += a * vnoise(x, y); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; a *= 0.5; }
  return s / 0.96875;
}

export function createGround() {
  const geo = new THREE.PlaneGeometry(100, 100, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const m = THREE.MathUtils.smoothstep(r, 4.5, 18.0);
    const h = (fbm(x * 0.11 + 10, z * 0.11 + 4) - 0.5) * 1.05 * m + (vnoise(x * 1.1, z * 1.1) - 0.5) * 0.04 - 0.02;
    pos.setY(i, h);
  }
  geo.computeVertexNormals();

  const uniforms = { uTime: { value: 0 }, uGlow: { value: 0 }, uRipple: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vN;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uGlow; uniform float uRipple;
      varying vec3 vWorld; varying vec3 vN;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 L = normalize(vec3(-0.45, 0.75, -0.5));
        float diff = clamp(dot(n, L), 0.0, 1.0);
        float r = length(vWorld.xz);
        vec3 col = vec3(0.46, 0.55, 0.72) * (0.46 + 0.54 * diff);
        col += vec3(0.07, 0.11, 0.22) * pow(max(1.0 - clamp(dot(n, V), 0.0, 1.0), 1e-4), 4.0);
        col *= 0.94 + 0.12 * vnoise(vWorld.xz * 6.0);

        vec3 warm = vec3(1.0, 0.62, 0.24);
        col += warm * uGlow * (0.65 * exp(-r * r / 3.2) + 0.14 * exp(-r / 4.2));
        float ring = exp(-pow((r - uRipple * 9.0) / 0.35, 2.0)) * (1.0 - uRipple) * step(0.001, uRipple);
        col += vec3(1.0, 0.78, 0.45) * ring * 0.9;

        vec2 g = vWorld.xz * 38.0; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float h = hash12(id);
        vec2 o = (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.6;
        float sp = step(0.986, h) * smoothstep(0.2, 0.0, length(f - o));
        float tw = 0.35 + 0.65 * pow(max(0.5 + 0.5 * sin(uTime * 0.9 + h * 90.0 + (V.x * 7.0 + V.z * 5.0) * 3.0), 1e-4), 4.0);
        vec3 sc = mix(vec3(0.88, 0.95, 1.0), vec3(1.0, 0.82, 0.52), uGlow * exp(-r / 4.5));
        col += sc * sp * tw * 1.2 * smoothstep(22.0, 2.0, r);

        col = mix(col, vec3(0.020, 0.052, 0.125), smoothstep(14.0, 44.0, r));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, uniforms };
}
