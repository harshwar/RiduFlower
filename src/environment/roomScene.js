import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS, GLYPH_COUNT } from '../typography/GlyphAtlas.js';

/**
 * Builds the uncluttered room interior (wooden surface, warm textured plaster wall,
 * detailed window frame), rain-covered window glass, softly blurred Mumbai
 * neighbourhood exterior, volumetric sunbeams, dust motes, and floating characters.
 */
export function createRoomEnvironment(scene, atlasTexture) {
  const updatables = [];

  scene.background = new THREE.Color('#0c0808');
  scene.fog = new THREE.FogExp2('#100a09', 0.045);

  // 1. Natural Wooden Surface / Sill
  const tableGeo = new THREE.PlaneGeometry(18, 12, 1, 1);
  const tableMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // Natural wooden plank grain
        float grain = noise(vec2(vWorldPos.x * 1.2, vWorldPos.z * 16.0));
        float fine = noise(vec2(vWorldPos.x * 7.0, vWorldPos.z * 52.0));
        float plank = smoothstep(0.0, 0.03, abs(fract(vWorldPos.z * 1.35) - 0.5));
        vec3 woodDark = vec3(0.055, 0.028, 0.018);
        vec3 woodWarm = vec3(0.115, 0.062, 0.036);
        vec3 wood = mix(woodDark, woodWarm, (grain * 0.7 + fine * 0.3) * plank);

        // Warm golden window light pool + subtle wet reflection near window
        float sunShift = 0.88 + 0.12 * sin(uTime * 0.22);
        float sunPool = exp(-length(vWorldPos.xz - vec2(-0.3, -0.35)) * 0.45) * sunShift;
        float windowBounce = exp(-abs(vWorldPos.z + 1.2) * 1.1) * exp(-abs(vWorldPos.x + 0.35) * 0.38);

        // Contact shadows under the two close pots (-0.60, 0.05) and (0.60, -0.04)
        float pot1Shadow = smoothstep(0.28, 0.62, length(vWorldPos.xz - vec2(-0.60, 0.05)));
        float pot2Shadow = smoothstep(0.28, 0.62, length(vWorldPos.xz - vec2(0.60, -0.04)));

        vec3 amber = vec3(1.0, 0.68, 0.32);
        vec3 coolSky = vec3(0.22, 0.28, 0.36);
        vec3 col = wood + amber * sunPool * 0.18 + coolSky * windowBounce * 0.04;
        col *= mix(0.24, 1.0, pot1Shadow * pot2Shadow);

        float distFade = exp(-length(vWorldPos.xz) * 0.12);
        gl_FragColor = vec4(col * distFade, 1.0);
      }
    `,
  });
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.rotation.x = -Math.PI / 2;
  table.position.y = 0;
  scene.add(table);
  updatables.push((t) => {
    tableMat.uniforms.uTime.value = t;
  });

  // 2. Warm Textured Plaster Wall with Rectangular Window Cutout
  const winCenterX = -0.35;
  const winCenterY = 2.15;
  const winW = 3.7;
  const winH = 3.6;
  const winZ = -1.35;

  const wallShape = new THREE.Shape();
  wallShape.moveTo(-10, -0.5);
  wallShape.lineTo(10, -0.5);
  wallShape.lineTo(10, 8.0);
  wallShape.lineTo(-10, 8.0);
  wallShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(winCenterX - winW * 0.5, winCenterY - winH * 0.5);
  hole.lineTo(winCenterX + winW * 0.5, winCenterY - winH * 0.5);
  hole.lineTo(winCenterX + winW * 0.5, winCenterY + winH * 0.5);
  hole.lineTo(winCenterX - winW * 0.5, winCenterY + winH * 0.5);
  hole.closePath();
  wallShape.holes.push(hole);

  const wallGeo = new THREE.ShapeGeometry(wallShape);
  const wallMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float plaster = noise(vWorldPos.xy * 3.5) * 0.6 + noise(vWorldPos.xy * 14.0) * 0.4;
        vec3 baseWall = mix(vec3(0.06, 0.038, 0.032), vec3(0.11, 0.072, 0.056), plaster);
        float glow = exp(-length(vWorldPos.xy - vec2(-0.35, 2.15)) * 0.28);
        vec3 warmFill = vec3(0.28, 0.16, 0.08) * glow * (0.85 + 0.15 * sin(uTime * 0.22));
        gl_FragColor = vec4(baseWall + warmFill, 1.0);
      }
    `,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.z = winZ;
  scene.add(wall);
  updatables.push((t) => {
    wallMat.uniforms.uTime.value = t;
  });

  // 3. Detailed Wooden Window Frame & Sill
  const frameGroup = new THREE.Group();
  frameGroup.position.set(winCenterX, winCenterY, winZ);

  const woodFrameMat = new THREE.MeshStandardMaterial({
    color: '#2a1811',
    roughness: 0.72,
    metalness: 0.05,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#b88b4a',
    roughness: 0.35,
    metalness: 0.75,
  });

  // Outer frame bars
  const frameThick = 0.12;
  const frameDepth = 0.18;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(winW + frameThick * 2, frameThick, frameDepth), woodFrameMat);
  topBar.position.set(0, winH * 0.5 + frameThick * 0.5, 0.02);
  frameGroup.add(topBar);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + frameThick * 2.8, 0.09, 0.32), woodFrameMat);
  sill.position.set(0, -winH * 0.5 - 0.03, 0.08);
  frameGroup.add(sill);

  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, winH, frameDepth), woodFrameMat);
  leftBar.position.set(-winW * 0.5 - frameThick * 0.5, 0, 0.02);
  frameGroup.add(leftBar);

  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, winH, frameDepth), woodFrameMat);
  rightBar.position.set(winW * 0.5 + frameThick * 0.5, 0, 0.02);
  frameGroup.add(rightBar);

  // Inner mullions (3x2 Mumbai colonial/modern casement grid)
  for (const mx of [-winW * 0.17, winW * 0.17]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, winH, 0.08), woodFrameMat);
    mullion.position.set(mx, 0, 0.01);
    frameGroup.add(mullion);
  }
  for (const my of [-winH * 0.16, winH * 0.18]) {
    const transom = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.05, 0.08), woodFrameMat);
    transom.position.set(0, my, 0.01);
    frameGroup.add(transom);
  }

  // Subtle brass window latch
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.04), brassMat);
  latch.position.set(-winW * 0.17 + 0.04, -0.02, 0.055);
  frameGroup.add(latch);

  scene.add(frameGroup);

  // Subtle warm directional light for the wooden window frame & brass latch
  const frameLight = new THREE.DirectionalLight('#ffbe70', 1.2);
  frameLight.position.set(-2.5, 3.8, 2.2);
  scene.add(frameLight);
  scene.add(new THREE.AmbientLight('#2b1e1a', 0.8));

  // 4. Softly Blurred Mumbai Neighbourhood Exterior (Procedural Shader Backdrop)
  // Placed behind the window glass so it's framed by the window & softly blurred
  const mumbaiGeo = new THREE.PlaneGeometry(10.5, 7.5);
  const mumbaiMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      float hash(float n) { return fract(sin(n) * 43758.5453123); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      // Softly blurred rectangle for DOF building silhouettes
      float softBox(vec2 uv, vec2 c, vec2 s, float blur) {
        vec2 d = abs(uv - c) - s * 0.5;
        return 1.0 - smoothstep(-blur, blur, max(d.x, d.y));
      }

      // Draws a mid-rise Mumbai apartment block with rooftop water tank, balconies & warm windows
      vec4 mumbaiBuilding(vec2 uv, float xCenter, float width, float height, float seed, float blur) {
        float b = softBox(uv, vec2(xCenter, height * 0.5), vec2(width, height), blur);
        // Rooftop parapet & Sintex-style overhead water tank
        float tank = softBox(uv, vec2(xCenter + width * 0.18, height + 0.032), vec2(width * 0.24, 0.055), blur);
        float stairHead = softBox(uv, vec2(xCenter - width * 0.2, height + 0.025), vec2(width * 0.22, 0.045), blur);
        float mask = clamp(b + tank + stairHead, 0.0, 1.0);

        // Weathered Mumbai concrete / pastel ochre / pale terracotta facade
        vec3 concrete = mix(vec3(0.24, 0.25, 0.28), vec3(0.36, 0.31, 0.27), hash(seed));
        // Horizontal balcony / chajja bands
        float floorStep = fract((uv.y / max(0.05, height)) * floor(height * 16.0));
        float balconyBand = smoothstep(0.15, 0.25, floorStep) * smoothstep(0.45, 0.35, floorStep);
        concrete *= (1.0 - balconyBand * 0.28 * b);

        // Warm & cool apartment windows softly glowing in the rainy afternoon
        float winGridX = floor((uv.x - (xCenter - width * 0.42)) / (width * 0.22));
        float winGridY = floor(uv.y * 16.0);
        float winRand = hash2(vec2(winGridX + seed * 13.0, winGridY + seed * 7.0));
        float inWinX = smoothstep(0.18, 0.32, fract((uv.x - (xCenter - width * 0.42)) / (width * 0.22)))
                     * smoothstep(0.82, 0.68, fract((uv.x - (xCenter - width * 0.42)) / (width * 0.22)));
        float inWinY = smoothstep(0.35, 0.48, floorStep) * smoothstep(0.85, 0.72, floorStep);
        float isLit = step(0.66, winRand) * inWinX * inWinY * b;
        vec3 winCol = mix(vec3(1.0, 0.74, 0.38), vec3(0.65, 0.82, 0.95), step(0.88, winRand));
        concrete = mix(concrete, winCol, isLit * 0.55);

        return vec4(concrete, mask);
      }

      void main() {
        vec2 uv = vUv;
        float sunBreak = 0.85 + 0.15 * sin(uTime * 0.22);

        // Cool rainy monsoon sky + warm golden sunlight breaking through upper-left
        vec3 coolRainSky = vec3(0.24, 0.30, 0.38);
        vec3 slateCloud = vec3(0.16, 0.20, 0.26);
        float cloudNoise = noise(vec2(uv.x * 3.5 + uTime * 0.015, uv.y * 5.0));
        vec3 sky = mix(slateCloud, coolRainSky, uv.y * 0.7 + cloudNoise * 0.35);

        float sunGlow = exp(-length(uv - vec2(0.24, 0.82)) * 2.2) * sunBreak;
        vec3 goldenSun = vec3(1.15, 0.78, 0.42);
        sky = mix(sky, goldenSun, clamp(sunGlow * 0.88, 0.0, 0.92));

        // Distant softly blurred Mumbai skyline (mid-rise residential blocks)
        vec3 col = sky;
        float blurFar = 0.022;
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          float xc = 0.12 + fi * 0.155;
          float w = 0.11 + hash(fi + 1.0) * 0.05;
          float h = 0.36 + hash(fi + 11.0) * 0.24;
          vec4 bld = mumbaiBuilding(uv, xc, w, h, fi + 3.0, blurFar);
          // Atmospheric haze & golden rim on roofs
          vec3 hazyBld = mix(bld.rgb * 0.65, sky, 0.45);
          col = mix(col, hazyBld, bld.a * 0.88);
        }

        // Mid-ground closer Mumbai apartment buildings with balconies & chajjas
        float blurMid = 0.015;
        vec4 m1 = mumbaiBuilding(uv, 0.18, 0.19, 0.46, 21.0, blurMid);
        vec4 m2 = mumbaiBuilding(uv, 0.44, 0.21, 0.39, 34.0, blurMid);
        vec4 m3 = mumbaiBuilding(uv, 0.72, 0.22, 0.48, 47.0, blurMid);
        vec4 m4 = mumbaiBuilding(uv, 0.90, 0.16, 0.35, 59.0, blurMid);

        vec3 midHaze = mix(coolRainSky, goldenSun * 0.7, sunGlow * 0.5);
        col = mix(col, mix(m1.rgb, midHaze, 0.26), m1.a);
        col = mix(col, mix(m2.rgb, midHaze, 0.28), m2.a);
        col = mix(col, mix(m3.rgb, midHaze, 0.25), m3.a);
        col = mix(col, mix(m4.rgb, midHaze, 0.30), m4.a);

        // Lush rain-tree & palm canopy silhouettes between buildings
        float treeLine = 0.22 + 0.05 * sin(uv.x * 19.0) + 0.03 * noise(uv * 16.0);
        float treeMask = smoothstep(treeLine + 0.025, treeLine - 0.025, uv.y);
        vec3 treeCol = mix(vec3(0.08, 0.14, 0.11), vec3(0.24, 0.22, 0.12), sunGlow * 0.5);
        col = mix(col, treeCol, treeMask * 0.82);

        // Soft falling rain streaks outside
        float rain1 = noise(vec2(uv.x * 130.0 + uv.y * 12.0, uv.y * 8.0 + uTime * 4.5));
        float rain2 = noise(vec2(uv.x * 85.0 + uv.y * 8.0, uv.y * 6.0 + uTime * 3.4));
        float rainStreak = pow(max(rain1, rain2), 5.0) * (0.28 + sunGlow * 0.55);
        col += mix(vec3(0.65, 0.78, 0.9), goldenSun, sunGlow * 0.7) * rainStreak * 0.35;

        // Soft afternoon mist near lower rooftops
        float mist = exp(-uv.y * 4.5) * 0.25;
        col = mix(col, mix(coolRainSky, goldenSun, 0.35), mist);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mumbaiBackdrop = new THREE.Mesh(mumbaiGeo, mumbaiMat);
  mumbaiBackdrop.position.set(winCenterX, winCenterY + 0.15, winZ - 2.6);
  scene.add(mumbaiBackdrop);
  updatables.push((t) => {
    mumbaiMat.uniforms.uTime.value = t;
  });

  // 5. Rain-Covered Window Glass (Streaks, Droplets & Golden Moisture Reflections)
  const glassGeo = new THREE.PlaneGeometry(winW, winH);
  const glassMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      // Procedural raindrop + vertical trail on window glass
      float rainLayer(vec2 uv, float scale, float t) {
        vec2 st = uv * vec2(scale, scale * 0.45);
        float colId = floor(st.x);
        float shift = hash2(vec2(colId, 1.0));
        st.y += t * (0.45 + shift * 0.35) + shift * 6.28;

        vec2 cell = floor(st);
        vec2 f = fract(st) - 0.5;
        float rnd = hash2(cell);
        float dropPosY = sin(t * 1.2 + rnd * 6.28) * 0.12;
        float d = length(vec2(f.x * 1.4, (f.y - dropPosY) * 0.9));
        float drop = smoothstep(0.18, 0.04, d) * step(0.45, rnd);

        // Faint wet trail above the drop
        float trail = smoothstep(0.11, 0.01, abs(f.x)) * smoothstep(-0.1, 0.45, f.y) * step(0.45, rnd) * 0.35;
        return max(drop, trail);
      }

      void main() {
        float r1 = rainLayer(vUv, 22.0, uTime * 0.55);
        float r2 = rainLayer(vUv + vec2(0.37, 0.19), 36.0, uTime * 0.38);
        float drops = clamp(r1 + r2 * 0.7, 0.0, 1.0);

        // Condensation mist near corners of the glass
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float condensation = smoothstep(0.18, 0.0, edgeDist) * 0.22;

        // Golden sunlight glint on the wet droplets
        float sunArea = exp(-length(vUv - vec2(0.28, 0.75)) * 1.8);
        vec3 dropCol = mix(vec3(0.55, 0.68, 0.82), vec3(1.0, 0.78, 0.45), 0.35 + sunArea * 0.65);

        float alpha = drops * 0.34 + condensation;
        gl_FragColor = vec4(dropCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(winCenterX, winCenterY, winZ + 0.01);
  scene.add(glass);
  updatables.push((t) => {
    glassMat.uniforms.uTime.value = t;
  });

  // 6. Soft Volumetric Sunbeams Entering Through the Window
  const rayMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffbd66') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float along = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float across = pow(max(0.0, sin(vUv.x * 3.14159265)), 2.0);
        float shimmer = 0.86 + 0.14 * sin(uTime * 0.3 + vUv.x * 6.0 + vUv.y * 2.5);
        float alpha = along * across * shimmer * 0.055;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const rayConfigs = [
    { pos: [-0.85, 2.3, -0.55], rot: [0.22, 0.25, -0.45], size: [2.0, 5.2] },
    { pos: [-0.15, 2.45, -0.45], rot: [0.2, 0.32, -0.42], size: [1.7, 5.4] },
    { pos: [-1.35, 2.05, -0.65], rot: [0.24, 0.18, -0.48], size: [2.2, 4.8] },
  ];
  for (const rc of rayConfigs) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(rc.size[0], rc.size[1]), rayMat);
    ray.position.set(...rc.pos);
    ray.rotation.set(...rc.rot);
    scene.add(ray);
  }
  updatables.push((t) => {
    rayMat.uniforms.uTime.value = t;
  });

  // 7. Occasional Floating Glowing Characters & Dust Motes in the Sunbeams
  const floatCharCount = 130;
  const charPlane = new THREE.PlaneGeometry(1, 1);
  const floatGeo = new THREE.InstancedBufferGeometry();
  floatGeo.index = charPlane.index;
  floatGeo.attributes.position = charPlane.attributes.position;
  floatGeo.attributes.uv = charPlane.attributes.uv;
  floatGeo.instanceCount = floatCharCount;

  const fOrigin = new Float32Array(floatCharCount * 3);
  const fSeed = new Float32Array(floatCharCount * 4);
  for (let i = 0; i < floatCharCount; i++) {
    fOrigin[i * 3] = -1.9 + Math.random() * 3.6;
    fOrigin[i * 3 + 1] = 0.35 + Math.random() * 3.1;
    fOrigin[i * 3 + 2] = -1.1 + Math.random() * 2.2;
    fSeed[i * 4] = 0.1 + Math.random() * 0.18;
    fSeed[i * 4 + 1] = Math.random() * Math.PI * 2;
    fSeed[i * 4 + 2] = 0.02 + Math.random() * 0.02;
    fSeed[i * 4 + 3] = Math.floor(Math.random() * GLYPH_COUNT);
  }
  floatGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(fOrigin, 3));
  floatGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fSeed, 4));
  floatGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 0), 10);

  const floatMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAtlas: { value: atlasTexture },
      uAtlasCols: { value: ATLAS_COLS },
      uAtlasRows: { value: ATLAS_ROWS },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec3 aOrigin;
      attribute vec4 aSeed;
      varying vec2 vUv;
      varying float vGlyph;
      varying float vFade;
      void main() {
        float t = uTime * aSeed.x + aSeed.y;
        vec3 center = aOrigin + vec3(
          sin(t * 0.7) * 0.18 + fract(t * 0.05) * 0.35 - 0.17,
          fract(t * 0.07) * 0.65 - 0.32,
          cos(t * 0.6) * 0.14
        );
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 worldPos = center + (right * position.x + up * position.y) * aSeed.z;
        vUv = uv;
        vGlyph = aSeed.w;
        vFade = 0.22 + 0.38 * (0.5 + 0.5 * sin(t * 1.2));
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uAtlasCols;
      uniform float uAtlasRows;
      varying vec2 vUv;
      varying float vGlyph;
      varying float vFade;
      void main() {
        float idx = floor(vGlyph + 0.5);
        float col = mod(idx, uAtlasCols);
        float row = floor(idx / uAtlasCols);
        vec2 cellUv = vec2((col + vUv.x) / uAtlasCols, 1.0 - (row + (1.0 - vUv.y)) / uAtlasRows);
        float a = smoothstep(0.2, 0.6, texture2D(uAtlas, cellUv).a);
        if (a < 0.05) discard;
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.44), a * vFade);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const floatingChars = new THREE.Mesh(floatGeo, floatMat);
  floatingChars.frustumCulled = false;
  scene.add(floatingChars);
  updatables.push((t) => {
    floatMat.uniforms.uTime.value = t;
  });

  // Floating Golden Dust Motes
  const moteCount = 220;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = -2.0 + Math.random() * 4.0;
    motePos[i * 3 + 1] = 0.2 + Math.random() * 3.3;
    motePos[i * 3 + 2] = -1.1 + Math.random() * 2.4;
    motePhase[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));

  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aPhase;
      varying float vAlpha;
      void main() {
        float t = uTime * 0.22 + aPhase;
        vec3 p = position + vec3(
          sin(t * 0.8) * 0.12,
          mod(uTime * 0.05 + aPhase, 1.0) - 0.5,
          cos(t * 0.7) * 0.12
        );
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(18.0 / -mv.z, 1.2, 4.5);
        vAlpha = 0.2 + 0.35 * (0.5 + 0.5 * sin(t * 2.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d) * vAlpha;
        gl_FragColor = vec4(1.0, 0.8, 0.48, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);
  updatables.push((t) => {
    moteMat.uniforms.uTime.value = t;
  });

  return {
    update(time) {
      for (const fn of updatables) fn(time);
    },
  };
}
