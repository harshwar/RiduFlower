import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import './style.css';
import { createGlyphAtlas } from './typography/GlyphAtlas.js';
import { createTypographicMesh } from './typography/TypographicSculpture.js';
import { generateTypographicRose } from './flowers/roseGenerator.js';
import { generateTypographicSpiderLily } from './flowers/spiderLilyGenerator.js';
import { createTactilePass } from './postprocessing/TactilePass.js';

const canvas = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
const isMobile = window.innerWidth < 768;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();

// Soft warm-rose / oxblood studio gradient backdrop (no pot, no window, no room)
const bgGeo = new THREE.SphereGeometry(22, 32, 24);
const bgMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      float up = vDir.y * 0.5 + 0.5;
      vec3 softRose = vec3(0.24, 0.045, 0.075);
      vec3 deepOxblood = vec3(0.08, 0.015, 0.025);
      vec3 warmMist = vec3(0.32, 0.075, 0.095);
      vec3 col = mix(deepOxblood, softRose, smoothstep(0.15, 0.75, up));
      float centerGlow = pow(max(0.0, 1.0 - abs(vDir.y)), 2.2);
      col = mix(col, warmMist, centerGlow * 0.35);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(bgGeo, bgMat));

const aspect = window.innerWidth / window.innerHeight;
const camera = new THREE.PerspectiveCamera(38, aspect, 0.1, 45);
camera.position.set(0.2, 0.42, aspect < 1 ? 4.85 : 3.65);

// Camera anchored to the active flower so you can freely spin & inspect it
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, -0.18, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 1.15;
controls.maxDistance = 5.5;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = Math.PI - 0.15;
controls.update();

// Post-processing: restrained bloom + tactile film grain / chromatic aberration
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.22,
  0.42,
  0.76
);
composer.addPass(bloomPass);

const tactilePass = createTactilePass();
composer.addPass(tactilePass);
composer.addPass(new OutputPass());

// Build procedural glyph atlas & both 3D typographic flowers
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const atlasTexture = createGlyphAtlas(Math.min(8, maxAniso));
const sunDir = new THREE.Vector3(-0.65, 0.65, 0.45).normalize();

const roseData = generateTypographicRose({ seed: 2026 });
const lilyData = generateTypographicSpiderLily({ seed: 7077 });

const roseMesh = createTypographicMesh(roseData.instances, atlasTexture, sunDir);
const lilyMesh = createTypographicMesh(lilyData.instances, atlasTexture, sunDir);

lilyMesh.visible = false;
scene.add(roseMesh);
scene.add(lilyMesh);

const flowerMeta = {
  rose: {
    mesh: roseMesh,
    title: 'Rose Bouquet',
    count: roseData.instances.length,
    targetY: -0.10,
  },
  lily: {
    mesh: lilyMesh,
    title: 'Red Spider Lily',
    count: lilyData.instances.length,
    targetY: -0.10,
  },
};

const titleEl = document.getElementById('flower-title');
const countEl = document.getElementById('glyph-count');

function setActiveFlower(key) {
  const meta = flowerMeta[key];
  if (!meta) return;

  roseMesh.visible = key === 'rose';
  lilyMesh.visible = key === 'lily';

  if (titleEl) titleEl.textContent = meta.title;
  if (countEl) countEl.textContent = meta.count.toLocaleString();

  controls.target.set(0, meta.targetY, 0);
  controls.update();
}

setActiveFlower('rose');

// 2-button flower switcher
document.querySelectorAll('[data-flower]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-flower]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    setActiveFlower(btn.dataset.flower);
  });
});

// Pause / Resume & Hide UI controls
let paused = false;
const pauseBtn = document.getElementById('toggle-pause');
pauseBtn?.addEventListener('click', () => {
  paused = !paused;
  pauseBtn.textContent = paused ? '▶' : '❚❚';
});

const hud = document.getElementById('hud');
const hideBtn = document.getElementById('toggle-hud');
const restoreBtn = document.getElementById('restore-hud');

function setHudHidden(hidden) {
  hud?.classList.toggle('hidden', hidden);
  restoreBtn?.classList.toggle('visible', hidden);
}

hideBtn?.addEventListener('click', () => setHudHidden(true));
restoreBtn?.addEventListener('click', () => setHudHidden(false));
window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') {
    setHudHidden(!hud?.classList.contains('hidden'));
  }
});

// Resize handler
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
});

// Seamless ambient animation loop
let simTime = 0;
let lastNow = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastNow) * 0.001);
  lastNow = now;

  if (!paused) {
    simTime += dt;
    roseMesh.material.uniforms.uTime.value = simTime;
    lilyMesh.material.uniforms.uTime.value = simTime;
    tactilePass.uniforms.uTime.value = simTime;
  }

  controls.update();
  composer.render();
}

requestAnimationFrame(animate);
