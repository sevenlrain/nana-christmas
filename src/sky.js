import * as THREE from 'three';
import { NOISE } from './glsl.js';

export function createSky() {
  const uniforms = { uTime: { value: 0 }, uAurora: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAurora;
      varying vec3 vDir;
      ${NOISE}
      float band(vec2 p, float t){
        float L = length(p);
        vec2 n = p / max(L, 1e-4);
        float wob = fbm3(n * 1.7 + vec2(t * 0.035, -t * 0.028));
        float w = L - (3.3 + 1.7 * (wob - 0.5) + 0.25 * sin(n.x * 5.0 + t * 0.15));
        float b = exp(-w * w * 1.5);
        float streak = 0.55 + 0.45 * smoothstep(0.2, 0.9, fbm3(n * 11.0 + vec2(t * 0.06, 0.0)));
        float side = 0.22 + 0.78 * smoothstep(-0.7, 0.9, -n.y * 0.9 + 0.35 * sin(n.x * 2.0 + t * 0.08));
        return b * streak * side;
      }
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 horizon = vec3(0.012, 0.03, 0.075);
        vec3 mid = vec3(0.004, 0.012, 0.038);
        vec3 zen = vec3(0.0015, 0.004, 0.015);
        vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.22, y));
        col = mix(col, zen, smoothstep(0.22, 0.85, y));
        col += vec3(0.02, 0.035, 0.07) * exp(-abs(y) * 14.0);

        vec3 sc = d * 160.0; vec3 id = floor(sc); vec3 f = fract(sc) - 0.5;
        float h = hash13(id);
        vec3 o = (hash33(id) - 0.5) * 0.55;
        float star = smoothstep(0.16, 0.0, length(f - o)) * step(0.993, h);
        float tw = 0.55 + 0.45 * sin(uTime * (0.8 + h * 2.5) + h * 120.0);
        col += vec3(0.75, 0.82, 1.0) * star * tw * smoothstep(0.03, 0.25, y) * 1.6;

        if (y > 0.03 && uAurora > 0.001) {
          vec3 acc = vec3(0.0);
          for (int i = 0; i < 12; i++) {
            float fi = float(i);
            vec2 p = d.xz * ((0.9 + fi * 0.11) / y);
            float b = band(p, uTime);
            vec3 c = mix(vec3(0.12, 1.0, 0.55), vec3(0.10, 0.80, 0.95), smoothstep(0.0, 5.0, fi));
            c = mix(c, vec3(0.62, 0.30, 1.0), smoothstep(5.0, 11.0, fi));
            acc += c * b * (1.15 - fi / 12.0);
          }
          col += acc * 0.075 * uAurora * smoothstep(0.03, 0.15, y);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
