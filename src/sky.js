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
        gl_Position = vec4(p.xy, p.w * 0.9999, p.w);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAurora;
      varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 horizon = vec3(0.012, 0.036, 0.095);
        vec3 mid = vec3(0.007, 0.020, 0.062);
        vec3 zen = vec3(0.003, 0.008, 0.026);
        vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.24, y));
        col = mix(col, zen, smoothstep(0.24, 0.85, y));
        col += vec3(0.015, 0.032, 0.072) * exp(-abs(y) * 14.0);

        vec3 sc = d * 165.0; vec3 id = floor(sc); vec3 f = fract(sc) - 0.5;
        float h = hash13(id);
        vec3 o = (hash33(id) - 0.5) * 0.55;
        float star = smoothstep(0.16, 0.0, length(f - o)) * step(0.992, h);
        float tw = 0.55 + 0.45 * sin(uTime * (0.8 + h * 2.5) + h * 120.0);
        col += vec3(0.80, 0.88, 1.0) * star * tw * smoothstep(0.02, 0.22, y) * 1.75;

        if (y > 0.05 && uAurora > 0.001) {
          vec3 fw = normalize(vec3(-0.30, 0.0, -0.95));
          vec3 rt = normalize(vec3(0.95, 0.0, -0.30));
          float az = atan(dot(d, rt), dot(d, fw));
          vec2 azCircle = vec2(cos(az), sin(az));

          float w1 = sin(az) * 0.26 + sin(az * 2.0 + uTime * 0.10) * 0.05;
          float n1 = fbm3(azCircle * 1.6 + vec2(uTime * 0.025, -uTime * 0.015)) - 0.5;
          float tiltY = 0.35 + w1 + 0.055 * n1;
          float tiltY2 = tiltY + 0.09 + 0.04 * cos(az * 2.0 - uTime * 0.08);

          float h1 = y - tiltY;
          float arc1 = smoothstep(-0.04, 0.02, h1) * exp(-max(h1, 0.0) * 7.2);
          float arc2 = exp(-abs(y - tiltY2) * 14.0) * 0.55;

          float curtain = 0.28 + 0.72 * pow(max(smoothstep(0.18, 0.88, fbm3(azCircle * 7.2 + vec2(uTime * 0.04, y * 1.1))), 1e-4), 1.35);
          float frontMask = 0.45 + 0.55 * smoothstep(-0.5, 0.85, cos(az));

          vec3 cGreen = vec3(0.12, 0.94, 0.54);
          vec3 cTeal = vec3(0.12, 0.72, 0.86);
          vec3 cViolet = vec3(0.62, 0.32, 0.98);
          vec3 aurCol = mix(cGreen, cTeal, smoothstep(0.0, 0.08, h1));
          aurCol = mix(aurCol, cViolet, smoothstep(0.08, 0.22, h1));

          float intensity = (arc1 + arc2) * curtain * frontMask;
          col += aurCol * intensity * 0.36 * uAurora * smoothstep(0.05, 0.16, y);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
