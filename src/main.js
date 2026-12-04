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
  antialias: false,
  powerPreference: 'high-performance',
});
const isMobile = window.innerWidth < 768;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5));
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
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.75;
controls.zoomSpeed = 0.85;
controls.enablePan = false;
controls.minDistance = 1.15;
controls.maxDistance = 6.2;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = Math.PI - 0.15;
controls.update();

// Post-processing: skip multi-pass bloom on mobile for smooth 60fps; quarter-res bloom on desktop
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(
    Math.max(1, Math.floor(window.innerWidth * 0.35)),
    Math.max(1, Math.floor(window.innerHeight * 0.35))
  ),
  0.22,
  0.42,
  0.76
);
if (!isMobile) {
  composer.addPass(bloomPass);
}

const tactilePass = createTactilePass();
composer.addPass(tactilePass);
composer.addPass(new OutputPass());

// Build procedural glyph atlas & both 3D typographic flowers
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const atlasTexture = createGlyphAtlas(Math.min(4, maxAniso));
const sunDir = new THREE.Vector3(-0.65, 0.65, 0.45).normalize();

const roseData = generateTypographicRose({ seed: 2026 });
const lilyData = generateTypographicSpiderLily({ seed: 7077 });

const roseMesh = createTypographicMesh(roseData.instances, atlasTexture, sunDir);
const lilyMesh = createTypographicMesh(lilyData.instances, atlasTexture, sunDir);

roseMesh.material.uniforms.uBloom.value = 0.0;
lilyMesh.material.uniforms.uBloom.value = 0.0;

lilyMesh.visible = false;
scene.add(roseMesh);
scene.add(lilyMesh);

// Ambient glowing particles & floating dust aura around the flowers
const particleCount = 180;
const pPositions = new Float32Array(particleCount * 3);
const pSeeds = new Float32Array(particleCount * 3); // speed, phase, size
for (let i = 0; i < particleCount; i++) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 0.55 + Math.random() * 1.35;
  pPositions[i * 3] = Math.cos(angle) * radius;
  pPositions[i * 3 + 1] = -1.1 + Math.random() * 2.1;
  pPositions[i * 3 + 2] = Math.sin(angle) * radius;

  pSeeds[i * 3] = 0.18 + Math.random() * 0.28;
  pSeeds[i * 3 + 1] = Math.random() * Math.PI * 2;
  pSeeds[i * 3 + 2] = 0.6 + Math.random() * 1.4;
}
const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeeds, 3));

const particleMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    uniform float uTime;
    attribute vec3 aSeed;
    varying float vAlpha;
    varying float vTint;
    void main() {
      float t = uTime * aSeed.x + aSeed.y;
      vec3 p = position + vec3(
        sin(t * 0.85) * 0.14,
        mod(uTime * 0.07 + aSeed.y, 2.2) - 1.1,
        cos(t * 0.75) * 0.14
      );
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp((22.0 * aSeed.z) / -mv.z, 1.5, 5.5);
      vAlpha = 0.25 + 0.5 * (0.5 + 0.5 * sin(t * 1.9));
      vTint = fract(aSeed.y * 1.7);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    varying float vAlpha;
    varying float vTint;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.04, d) * vAlpha;
      vec3 roseGold = vec3(1.0, 0.76, 0.58);
      vec3 softCrimson = vec3(1.0, 0.32, 0.44);
      vec3 col = mix(roseGold, softCrimson, vTint);
      gl_FragColor = vec4(col, a * 0.75);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const ambientParticles = new THREE.Points(particleGeo, particleMat);
ambientParticles.frustumCulled = false;
scene.add(ambientParticles);

// Pre-compile both flower shaders upfront to eliminate first-switch stutter
lilyMesh.visible = true;
renderer.compile(scene, camera);
lilyMesh.visible = false;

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

// One-time bloom state per flower
const bloomState = {
  rose: { started: false, done: false, progress: 0 },
  lily: { started: false, done: false, progress: 0 },
};

const introOverlay = document.getElementById('intro-overlay');
if (introOverlay) {
  introOverlay.addEventListener(
    'animationend',
    () => {
      bloomState.rose.started = true;
    },
    { once: true }
  );
}

function setActiveFlower(key) {
  const meta = flowerMeta[key];
  if (!meta) return;

  roseMesh.visible = key === 'rose';
  lilyMesh.visible = key === 'lily';

  if (key === 'lily' && !bloomState.lily.started) {
    bloomState.lily.started = true;
  }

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
  const mobile = w < 768;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.25 : 1.5));
  renderer.setSize(w, h);
  composer.setSize(w, h);
  if (!isMobile) {
    bloomPass.setSize(Math.max(1, Math.floor(w * 0.35)), Math.max(1, Math.floor(h * 0.35)));
  }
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

    // Fallback trigger if CSS animationend hasn't fired yet
    if (!bloomState.rose.started && simTime >= 3.6) {
      bloomState.rose.started = true;
    }
    if (bloomState.rose.started && !bloomState.rose.done) {
      bloomState.rose.progress = Math.min(1, bloomState.rose.progress + dt * 0.24);
      roseMesh.material.uniforms.uBloom.value = bloomState.rose.progress;
      if (bloomState.rose.progress >= 1) bloomState.rose.done = true;
    }
    if (bloomState.lily.started && !bloomState.lily.done) {
      bloomState.lily.progress = Math.min(1, bloomState.lily.progress + dt * 0.24);
      lilyMesh.material.uniforms.uBloom.value = bloomState.lily.progress;
      if (bloomState.lily.progress >= 1) bloomState.lily.done = true;
    }

    if (roseMesh.visible) roseMesh.material.uniforms.uTime.value = simTime;
    if (lilyMesh.visible) lilyMesh.material.uniforms.uTime.value = simTime;
    particleMat.uniforms.uTime.value = simTime;
    tactilePass.uniforms.uTime.value = simTime;
  }

  controls.update();
  composer.render();
}

requestAnimationFrame(animate);
