import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import '@fontsource/great-vibes/400.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './style.css';
import { createSky } from './sky.js';
import { createGround } from './ground.js';
import { createSnow, createBokeh } from './snow.js';
import { createTree, TREE } from './tree.js';
import { createStory } from './story.js';
import { createFireworks } from './fireworks.js';
import { MusicBox } from './music.js';

const $ = (s) => document.querySelector(s);
const sm = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const params = new URLSearchParams(location.search);
const canvas = $('#scene');

/* ---------- renderer & post ---------- */
const isMobile = /Mobi|Android|iPhone|iPad|iPod|HarmonyOS|MicroMessenger/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
let PR = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.setClearColor(0x03060f);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 300);
scene.add(camera);

const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.background = new THREE.Color(0x07132b);
const panel = (hex, k, x, y, z, w, h) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
};
// crisp luxury jewelry studio: deep luminous sapphire vs gleaming silver-white & diamond glints
panel(0xffffff, 4.2, 0, 9.5, 0, 3.8, 0.85);
panel(0xffffff, 3.8, -2.5, 8.8, 2.8, 0.85, 3.2);
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.14 : -0.1);
  const el = -0.12 + ((i * 7) % 14) / 13 * 1.27;
  const d = 8.4, x = Math.cos(a) * Math.cos(el) * d, y = Math.sin(el) * d, z = Math.sin(a) * Math.cos(el) * d;
  panel(i % 3 === 0 ? 0xe0f0ff : 0xffffff, 2.5 + (i % 5) * 0.36, x, y, z, 0.42 + (i % 3) * 0.18, 0.36 + (i % 4) * 0.16);
}
panel(0x5ae2bc, 1.7, -5.5, 6.2, -5.2, 2.2, 0.75);
panel(0x889aff, 1.7, 5.5, 6.8, -4.8, 2.2, 0.75);
for (let i = 0; i < 5; i++) {
  const a = (i / 5) * Math.PI * 2 + 0.32;
  panel(0xffc06a, 2.5 + (i % 3) * 0.25, Math.cos(a) * 8.0, -0.1 + (i % 3) * 1.2, Math.sin(a) * 8.0, 0.36, 1.05);
}
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2;
  panel(0xa6c4f0, 1.15, Math.cos(a) * 5.2, -4.2, Math.sin(a) * 5.2, 4.4, 2.4);
}
const envMap = pmrem.fromScene(envScene, 0.008).texture;
scene.environment = envMap;

scene.add(new THREE.HemisphereLight(0x6e94e4, 0x263a62, 0.30));
const moon = new THREE.DirectionalLight(0xbcd4ff, 1.12);
moon.position.set(-5, 9, -4);
scene.add(moon);
const key = new THREE.DirectionalLight(0xfff4e6, 0.85);
key.position.set(5, 7, 10);
scene.add(key);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: isMobile ? 0 : 4 }));
composer.setPixelRatio(PR);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.30, 0.24, 1.00);
bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
  'vec4 texel = texture2D( tDiffuse, vUv );',
  `vec4 texel = texture2D( tDiffuse, vUv );
   texel.r = (texel.r >= 0.0 && texel.r < 65000.0) ? min(texel.r, 12.0) : 0.0;
   texel.g = (texel.g >= 0.0 && texel.g < 65000.0) ? min(texel.g, 12.0) : 0.0;
   texel.b = (texel.b >= 0.0 && texel.b < 65000.0) ? min(texel.b, 12.0) : 0.0;`
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- world ---------- */
const sky = createSky(); scene.add(sky.mesh);
const ground = createGround(); scene.add(ground.mesh);
const snow = createSnow(isMobile ? 800 : 1500); scene.add(snow.points);
const bokeh = createBokeh(camera);
const tree = createTree(envMap); scene.add(tree.group);
const story = createStory(isMobile ? 2000 : 4800); scene.add(story.points);
const fw = createFireworks(); scene.add(fw.points);
const music = new MusicBox();

const PALETTE = [[1.0, 0.74, 0.36], [1.0, 0.48, 0.62], [0.55, 0.82, 1.0], [1.0, 0.9, 0.72], [0.76, 0.52, 1.0]].map((a) => new THREE.Vector3(...a));
const TREE_TOP = TREE.Y0 + TREE.H + 0.65;

/* ---------- framing ---------- */
let D = 13.1;
function applyPR() {
  const k = PR * (innerHeight / 820);
  snow.uniforms.uPR.value = k; story.uniforms.uPR.value = k; fw.uniforms.uPR.value = k; tree.setPR(k);
}
function frame() {
  const a = innerWidth / innerHeight;
  if (a < 1) { D = 13.1; camera.fov = THREE.MathUtils.clamp((2 * Math.atan(3.35 / D / a) * 180) / Math.PI, 46, 68); }
  else { D = 13.2; camera.fov = 44; }
  camera.aspect = a;
  camera.updateProjectionMatrix();
}
let lastW = 0, lastH = 0, lastPR = 0, needResize = true;
function applyResize() {
  needResize = false;
  lastW = innerWidth; lastH = innerHeight; lastPR = PR;
  frame();
  renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(PR); composer.setSize(innerWidth, innerHeight);
  if (isMobile) bloom.setSize(Math.max(1, Math.round(innerWidth * PR * 0.5)), Math.max(1, Math.round(innerHeight * PR * 0.5)));
  applyPR();
  controls.minDistance = D * 0.65; controls.maxDistance = D * 1.3;
}

const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enabled: false, enableDamping: true, dampingFactor: 0.06, enablePan: false, enableZoom: false, rotateSpeed: 0.55, minPolarAngle: 0.95, maxPolarAngle: 1.74, autoRotateSpeed: 0.5 });
let resumeTimer;
controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(resumeTimer); });
controls.addEventListener('end', () => { resumeTimer = setTimeout(() => (controls.autoRotate = true), 3500); });
frame(); applyResize();
window.addEventListener('resize', () => { needResize = true; });
document.addEventListener('touchmove', (e) => { e.preventDefault(); }, { passive: false });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });

const target = new THREE.Vector3();
function scriptCamera(T, time, started) {
  const k = sm(0, 16.5, T), kr = sm(5.5, 15.5, T);
  const theta = -0.45 + 0.75 * k + (started ? 0 : Math.sin(time * 0.1) * 0.08);
  const r = D * (0.72 + 0.16 * kr);
  const isPortrait = camera.aspect < 1;
  const camY = THREE.MathUtils.lerp(2.25, isPortrait ? 1.15 : 1.35, kr);
  const tgtY = THREE.MathUtils.lerp(3.4, isPortrait ? 2.85 : 3.2, sm(6.5, 14.5, T));
  camera.position.set(Math.sin(theta) * r, camY, Math.cos(theta) * r);
  target.set(0, tgtY, 0);
  camera.lookAt(target);
}
scriptCamera(-1, 0, false);
tree.setPrecompileVisible(true);
renderer.compile(scene, camera);
tree.setPrecompileVisible(false);

/* ---------- fireworks helpers ---------- */
const tmpV = new THREE.Vector3();
function launchFramed(x01, y01, ci, time) {
  const dist = camera.position.distanceTo(target);
  const halfH = dist * Math.tan((camera.fov * Math.PI) / 360);
  const halfW = halfH * camera.aspect;
  const top = target.y + halfH * 0.9;
  const room = Math.max(0.6, top - TREE_TOP);
  const right = tmpV.subVectors(target, camera.position).cross(camera.up).normalize();
  const o = new THREE.Vector3(0, TREE_TOP + room * y01, 0).addScaledVector(right, x01 * halfW * 0.85);
  fw.launch(o, PALETTE[ci], time, THREE.MathUtils.clamp(room / 2.0, 0.8, 1.1));
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3();
function tapFirework(cx, cy, time) {
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const n = new THREE.Vector3().subVectors(camera.position, target); n.y = 0; n.normalize();
  plane.setFromNormalAndCoplanarPoint(n, new THREE.Vector3());
  if (!ray.ray.intersectPlane(plane, hit)) return;
  hit.y = Math.max(hit.y, 4.2);
  fw.launch(hit.clone(), PALETTE[Math.floor(Math.random() * PALETTE.length)], time, 0.8);
  music.chime(0.5);
}

/* ---------- story state ---------- */
const FW_PLAN = [
  { t: 13.1, x: -0.62, y: 0.45, c: 0 }, { t: 13.7, x: 0.6, y: 0.62, c: 1 }, { t: 14.4, x: 0.05, y: 0.85, c: 2 },
  { t: 15.3, x: -0.66, y: 0.7, c: 3 }, { t: 16.1, x: 0.66, y: 0.5, c: 4 },
];
let started = false, t0 = 0, controlsOn = false, revealed = false;
const fired = new Set();
const plaque = $('#plaque'), hint = $('#hint');
const heartbeat = (T) => { const f = (T - 4.0) % 1.05; return Math.exp(-Math.pow((f - 0.08) / 0.06, 2)) + 0.6 * Math.exp(-Math.pow((f - 0.3) / 0.07, 2)); };

function enableControls() {
  controlsOn = true;
  controls.target.copy(target);
  controls.enabled = true;
  controls.autoRotate = true;
  controls.update();
  hint.classList.add('show');
  setTimeout(() => hint.classList.remove('show'), 6500);
}

function start() {
  if (started) return;
  started = true;
  t0 = performance.now() / 1000 - (parseFloat(params.get('t')) || 0);
  $('#intro').classList.add('hide');
  $('#ctrl').classList.remove('hidden');
  if (!params.has('mute')) music.start();
}

function replay() {
  const f = $('#fade');
  f.classList.add('on');
  setTimeout(() => {
    t0 = performance.now() / 1000;
    controlsOn = false; controls.enabled = false; controls.autoRotate = false;
    revealed = false; fired.clear(); fw.reset();
    plaque.classList.add('instant'); plaque.classList.remove('show');
    hint.classList.remove('show');
    void plaque.offsetWidth;
    plaque.classList.remove('instant');
    f.classList.remove('on');
  }, 650);
}

$('#intro').addEventListener('click', start);
$('#btnReplay').addEventListener('click', (e) => { e.stopPropagation(); replay(); });
$('#btnMusic').addEventListener('click', (e) => { e.stopPropagation(); $('#btnMusic').classList.toggle('muted', music.toggle()); });

let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), held = performance.now() - down.t;
  down = null;
  const now = performance.now() / 1000;
  if (!started || moved > 10 || held > 350 || now - t0 < 12.8) return;
  tapFirework(e.clientX, e.clientY, now);
});

if (document.fonts) { document.fonts.load('60px "Great Vibes"'); document.fonts.load('italic 500 20px "Cormorant Garamond"'); }
if (params.has('auto')) start();

/* ---------- loop ---------- */
let last = performance.now() / 1000;
const perf = { n: 0, acc: 0, stage: 0 };
const st = {};
function loop() {
  requestAnimationFrame(loop);
  const time = performance.now() / 1000;
  const dt = Math.min(0.05, time - last);
  last = time;
  const T = started ? time - t0 : -1;

  st.fade = started ? sm(0, 1.4, T) : 0;
  st.aurora = started ? 0.4 + 0.5 * sm(0.5, 6.5, T) : 0.4;
  st.p1 = sm(0.4, 4.2, T);
  st.beat = T > 4 && T < 7.2 ? heartbeat(T) * sm(4.0, 4.5, T) * (1 - sm(6.7, 7.2, T)) : 0;
  st.p2 = sm(6.6, 12.2, T);
  st.grow = THREE.MathUtils.clamp((1.7 * st.p2 - 1) / 0.7, 0, 1);
  st.star = sm(0.93, 1.0, st.grow);
  st.ignite = sm(12.35, 12.85, T);
  st.flash = started ? Math.exp(-Math.pow((T - 12.55) / 0.22, 2)) : 0;
  st.glow = sm(10.0, 13.6, T);

  sky.uniforms.uTime.value = time;
  sky.uniforms.uAurora.value = st.aurora;
  ground.uniforms.uTime.value = time;
  ground.uniforms.uGlow.value = st.glow;
  ground.uniforms.uRipple.value = started && T > 12.4 ? sm(12.4, 16.0, T) : 0;
  snow.uniforms.uTime.value = time;
  story.uniforms.uTime.value = time;
  story.uniforms.uP1.value = st.p1;
  story.uniforms.uP2.value = st.p2;
  story.uniforms.uBeat.value = st.beat;
  story.uniforms.uFade.value = st.fade;
  story.uniforms.uFlow.value = st.grow;
  story.uniforms.uSettle.value = sm(12.5, 16.0, T);
  fw.uniforms.uTime.value = time;
  tree.update(time, dt, st);
  bokeh.update(dt, time, started ? sm(0.5, 3.0, T) : 0);

  if (!controlsOn) scriptCamera(T, time, started);

  if (started) {
    FW_PLAN.forEach((f, i) => {
      if (!fired.has(i) && T >= f.t) {
        fired.add(i);
        if (T - f.t < 1.5) { launchFramed(f.x, f.y, f.c, time); music.chime(0.6); }
      }
    });
    if (!revealed && T >= 14.3) { revealed = true; plaque.classList.add('show'); }
    if (!controlsOn && T >= 16.8) enableControls();

    if (perf.stage < 2 && T > 17.5) {
      perf.n++; perf.acc += dt;
      if (perf.n >= 120) {
        const avg = perf.acc / perf.n;
        if (avg > 0.021 && PR > 0.85) { PR = Math.max(0.85, PR * 0.72); needResize = true; }
        perf.n = 0; perf.acc = 0; perf.stage++;
      }
    }
  }

  if (controlsOn) controls.update(dt);
  sky.mesh.position.copy(camera.position);
  if (needResize || Math.abs(innerWidth - lastW) > 1 || Math.abs(innerHeight - lastH) > 1 || PR !== lastPR) applyResize();

  composer.render();
}
loop();
