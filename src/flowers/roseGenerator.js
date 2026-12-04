import * as THREE from 'three';
import { GLYPH_COUNT } from '../typography/GlyphAtlas.js';
import {
  createRng,
  quatFromTangentNormal,
  sampleLeafCharacters,
  sampleTubeCharacters,
} from '../typography/surfaceSampler.js';

/**
 * Helper to generate a single 3D typographic rose bloom + stem + calyx
 * oriented along `tiltQuat` at `bloomPos`, with stem converging through
 * the bouquet waist and flaring out at the bottom.
 */
function addRoseToBouquet({
  instances,
  bloomPos,
  tiltEuler,
  bloomScale = 1.0,
  stemWaist = new THREE.Vector3(0, -0.55, 0),
  stemEnd,
  seed,
  vStepsBase = 20,
}) {
  const rng = createRng(seed);

  const pocketShadow = new THREE.Color('#140002');
  const deepCrimson = new THREE.Color('#5c010b');
  const richRuby = new THREE.Color('#9e0415');
  const vividScarlet = new THREE.Color('#d90f22');
  const naturalHighlight = new THREE.Color('#ff3d4d');

  const deepGreen = new THREE.Color('#0a2910');
  const midGreen = new THREE.Color('#194d1e');
  const leafHighlight = new THREE.Color('#668c2b');

  const tiltQuat = new THREE.Quaternion().setFromEuler(tiltEuler);
  const localDown = new THREE.Vector3(0, -1, 0).applyQuaternion(tiltQuat);
  const stemTop = bloomPos.clone().addScaledVector(localDown, 0.04 * bloomScale);

  // 1. Converging Rose Stem (bloom -> bouquet waist -> flared base)
  const midUpper = stemTop.clone().lerp(stemWaist, 0.5).add(
    new THREE.Vector3((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.04)
  );
  const stemCurve = new THREE.CatmullRomCurve3([
    stemEnd,
    stemWaist.clone().add(new THREE.Vector3((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.04)),
    midUpper,
    stemTop,
  ]);

  sampleTubeCharacters({
    instances,
    curve: stemCurve,
    lengthSteps: 48,
    radialStepsFn: () => 10,
    radiusFn: (t) => (0.032 - t * 0.006) * Math.max(0.85, bloomScale),
    charSizeFn: () => 0.030,
    colorFn: (t, radialDir) => {
      const sun = Math.max(0, -radialDir.x * 0.55 + radialDir.y * 0.4 + 0.35);
      return deepGreen
        .clone()
        .lerp(midGreen, 0.35 + t * 0.35)
        .lerp(leafHighlight, sun * 0.42);
    },
    swayAmpFn: (t) => Math.pow(t, 1.4) * 0.24,
    exposureFn: (_t, radialDir) => 0.4 + Math.max(0, -radialDir.x * 0.4 + 0.3) * 0.5,
    glowFn: () => 0.08,
    phaseBase: seed * 0.1,
    rng,
  });

  // 2. Calyx Sepals hugging the bloom base
  for (let s = 0; s < 5; s++) {
    const theta = (s / 5) * Math.PI * 2 + 0.25;
    const outDir = new THREE.Vector3(Math.cos(theta), 0.15, Math.sin(theta))
      .normalize()
      .applyQuaternion(tiltQuat);
    const sStart = stemTop.clone().addScaledVector(outDir, 0.04 * bloomScale);
    const sMid = stemTop
      .clone()
      .addScaledVector(outDir, 0.17 * bloomScale)
      .add(new THREE.Vector3(0, 0.04, 0).applyQuaternion(tiltQuat));
    const sTip = stemTop
      .clone()
      .addScaledVector(outDir, 0.28 * bloomScale)
      .add(new THREE.Vector3(0, -0.04, 0).applyQuaternion(tiltQuat));
    const sepalCurve = new THREE.CatmullRomCurve3([sStart, sMid, sTip]);

    sampleLeafCharacters({
      instances,
      midribCurve: sepalCurve,
      uSteps: 10,
      widthFn: (u) => 0.048 * bloomScale * Math.sin((1 - u * 0.85) * Math.PI * 0.75),
      archFn: () => 0.008,
      charSize: 0.027,
      baseColor: deepGreen,
      highlightColor: leafHighlight,
      swayBase: 0.24,
      swayTip: 0.34,
      phaseBase: theta,
      rng,
    });
  }

  // 3. Deep 3D Goblet Rose Bloom (transformed by tiltQuat & bloomScale)
  const layers = [
    { count: 4, r0: 0.016, rStep: 0.004, y0: 0.12, h: 0.36, halfArc: 1.55, cupMid: 0.040, cupTop: 0.022, curlOut: 0.008, pointOut: 0.00, twist: 0.52, layer: 0.05 },
    { count: 5, r0: 0.042, rStep: 0.005, y0: 0.09, h: 0.39, halfArc: 1.32, cupMid: 0.075, cupTop: 0.058, curlOut: 0.028, pointOut: 0.012, twist: 0.30, layer: 0.22 },
    { count: 6, r0: 0.078, rStep: 0.006, y0: 0.05, h: 0.40, halfArc: 1.12, cupMid: 0.120, cupTop: 0.102, curlOut: 0.058, pointOut: 0.028, twist: 0.15, layer: 0.44 },
    { count: 7, r0: 0.118, rStep: 0.006, y0: 0.01, h: 0.39, halfArc: 0.96, cupMid: 0.172, cupTop: 0.155, curlOut: 0.092, pointOut: 0.046, twist: 0.05, layer: 0.68 },
    { count: 7, r0: 0.155, rStep: 0.006, y0: -0.02, h: 0.35, halfArc: 0.86, cupMid: 0.225, cupTop: 0.215, curlOut: 0.132, pointOut: 0.062, twist: 0.02, layer: 0.88 },
    { count: 6, r0: 0.182, rStep: 0.005, y0: -0.04, h: 0.29, halfArc: 0.78, cupMid: 0.260, cupTop: 0.270, curlOut: 0.160, pointOut: 0.070, twist: 0.00, layer: 1.00 },
  ];

  layers.forEach((L, lIdx) => {
    const layerOffset = lIdx * 0.62;

    for (let p = 0; p < L.count; p++) {
      const azim = (p / L.count) * Math.PI * 2 + layerOffset + (rng() - 0.5) * 0.18;
      const hVar = L.h * bloomScale * (0.92 + rng() * 0.16);
      const arcVar = L.halfArc * (0.90 + rng() * 0.20);
      const curlVar = L.curlOut * bloomScale * (0.80 + rng() * 0.40);
      const wavePhase = rng() * Math.PI * 2;
      const asym = (rng() - 0.5) * 0.12;

      const rStart = (L.r0 + p * L.rStep) * bloomScale;
      const vSteps = Math.round(vStepsBase + L.layer * 5);
      const charSize = (0.025 + L.layer * 0.004) * Math.max(0.88, bloomScale);

      const evalLocalPetal = (uFrac, v) => {
        const arcEnv = 0.32 + 0.68 * Math.sin(Math.pow(v, 0.5) * Math.PI * 0.60);
        const theta = azim + uFrac * arcVar * arcEnv + L.twist * v;

        const gobletCurve =
          (L.cupMid * Math.sin(v * Math.PI * 0.85) + L.cupTop * Math.pow(v, 1.35)) * bloomScale;
        const lipCurl =
          Math.pow(Math.max(0, v - 0.66) / 0.34, 1.8) *
          curlVar *
          (0.45 + 0.55 * Math.cos(uFrac * Math.PI * 0.5));
        const centerPoint =
          Math.pow(v, 2.6) * Math.exp(-(uFrac - asym) * (uFrac - asym) * 4.5) * L.pointOut * bloomScale;
        const marginWave =
          Math.sin(uFrac * Math.PI * 2.0 + wavePhase) * 0.01 * Math.pow(v, 1.6) * L.layer * bloomScale;
        const imbricate = uFrac * 0.01 * v * bloomScale;

        const r = rStart + gobletCurve + lipCurl + centerPoint + marginWave + imbricate;

        const sideDrop = -uFrac * uFrac * 0.05 * hVar * v;
        const lipDrop = -Math.pow(Math.max(0, v - 0.76) / 0.24, 2.0) * curlVar * 0.38;
        const y = L.y0 * bloomScale + v * hVar + sideDrop + lipDrop;

        return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r)
          .applyQuaternion(tiltQuat)
          .add(bloomPos);
      };

      for (let iv = 1; iv <= vSteps; iv++) {
        const v = iv / vSteps;
        const arcEnv = 0.32 + 0.68 * Math.sin(Math.pow(v, 0.5) * Math.PI * 0.60);
        const approxArcLen = (rStart + L.cupTop * bloomScale * v) * (arcVar * 2 * arcEnv);
        const uCount = Math.max(7, Math.round(approxArcLen / (charSize * 0.52)));

        for (let iu = 0; iu < uCount; iu++) {
          const uFrac = uCount === 1 ? 0 : (iu / (uCount - 1)) * 2 - 1;
          const pos = evalLocalPetal(uFrac, v);

          const eps = 0.035;
          const pU = evalLocalPetal(Math.min(1, uFrac + eps), v);
          const pV = evalLocalPetal(uFrac, Math.min(1, v + eps));
          const dU = pU.sub(pos);
          const dV = pV.sub(pos);

          const outRadial = pos.clone().sub(bloomPos).normalize();
          const normal = new THREE.Vector3().crossVectors(dV, dU);
          if (normal.lengthSq() < 1e-8) {
            normal.copy(outRadial);
          } else {
            normal.normalize();
            if (normal.dot(outRadial) < 0) normal.negate();
          }
          const tangent = dU.lengthSq() > 1e-8 ? dU.normalize() : new THREE.Vector3(-outRadial.z, 0, outRadial.x);
          const quat = quatFromTangentNormal(tangent, normal, 0.0, rng);

          const isTopLip = v > 0.87;
          const isSideEdge = Math.abs(uFrac) > 0.88 && v > 0.35;
          const isRim = isTopLip || isSideEdge;

          const color = pocketShadow
            .clone()
            .lerp(deepCrimson, Math.min(1, v * 1.4))
            .lerp(richRuby, Math.pow(v, 1.1) * 0.85 + L.layer * 0.2);

          if (v > 0.55) {
            color.lerp(vividScarlet, Math.pow((v - 0.55) / 0.45, 1.2) * (0.5 + L.layer * 0.45));
          }
          if (isRim) {
            color.lerp(naturalHighlight, isTopLip ? 0.62 : 0.35);
          }

          const exposure = isRim
            ? 0.98
            : THREE.MathUtils.clamp(0.05 + Math.pow(v, 1.4) * 0.72 + L.layer * 0.18, 0.05, 0.92);
          const glow = isRim ? 0.55 + L.layer * 0.22 : 0.03;

          const s = charSize * (0.96 + 0.08 * Math.sin(v * Math.PI));

          instances.push({
            pos,
            quat,
            scale: [s, s * 1.04],
            color,
            glyph: Math.floor(rng() * GLYPH_COUNT),
            swayAmp: 0.24 + L.layer * 0.18 * v,
            swayPhase: azim + seed + v * 1.2,
            exposure,
            glow,
          });
        }
      }
    }
  });
}

/**
 * Generates a lush 6-rose hand-tied bouquet constructed entirely from
 * 3D typography, with converging stems, framing compound rose leaves,
 * and a subtle typographic crimson ribbon binding the stems.
 */
export function generateTypographicRose({ seed = 2026 } = {}) {
  const rng = createRng(seed);
  const instances = [];

  const deepGreen = new THREE.Color('#0a2910');
  const midGreen = new THREE.Color('#194d1e');
  const leafHighlight = new THREE.Color('#668c2b');
  const ribbonDark = new THREE.Color('#47020c');
  const ribbonBright = new THREE.Color('#c90e26');

  const stemWaist = new THREE.Vector3(0, -0.58, 0);

  // 1. Six Roses arranged in an airy, well-spaced dome bouquet
  const bouquetSpecs = [
    // Center hero rose (elevated slightly above the outer ring)
    {
      bloomPos: new THREE.Vector3(0.0, 0.48, 0.02),
      tiltEuler: new THREE.Euler(0.05, 0.2, -0.04),
      bloomScale: 0.94,
      stemEnd: new THREE.Vector3(0.02, -1.32, -0.02),
      seed: seed + 1,
    },
    // Front-left rose
    {
      bloomPos: new THREE.Vector3(-0.68, 0.14, 0.42),
      tiltEuler: new THREE.Euler(0.42, 0.4, 0.48),
      bloomScale: 0.84,
      stemEnd: new THREE.Vector3(0.22, -1.28, -0.16),
      seed: seed + 2,
    },
    // Front-right rose
    {
      bloomPos: new THREE.Vector3(0.70, 0.16, 0.36),
      tiltEuler: new THREE.Euler(0.40, -0.3, -0.50),
      bloomScale: 0.85,
      stemEnd: new THREE.Vector3(-0.22, -1.28, -0.14),
      seed: seed + 3,
    },
    // Back-left rose
    {
      bloomPos: new THREE.Vector3(-0.62, 0.22, -0.50),
      tiltEuler: new THREE.Euler(-0.44, 0.8, 0.42),
      bloomScale: 0.82,
      stemEnd: new THREE.Vector3(0.18, -1.26, 0.20),
      seed: seed + 4,
    },
    // Back-right rose
    {
      bloomPos: new THREE.Vector3(0.62, 0.20, -0.52),
      tiltEuler: new THREE.Euler(-0.44, -0.6, -0.44),
      bloomScale: 0.82,
      stemEnd: new THREE.Vector3(-0.20, -1.26, 0.22),
      seed: seed + 5,
    },
    // Lower front-center rose
    {
      bloomPos: new THREE.Vector3(0.02, -0.10, 0.72),
      tiltEuler: new THREE.Euler(0.64, 0.1, 0.02),
      bloomScale: 0.78,
      stemEnd: new THREE.Vector3(-0.04, -1.30, -0.26),
      seed: seed + 6,
    },
  ];

  for (const spec of bouquetSpecs) {
    addRoseToBouquet({
      instances,
      ...spec,
      stemWaist,
      vStepsBase: 19,
    });
  }

  // 2. Framing Collar of Compound Rose Leaves around the bouquet
  const collarCount = 8;
  for (let c = 0; c < collarCount; c++) {
    const angle = (c / collarCount) * Math.PI * 2 + 0.22;
    const dir = new THREE.Vector3(Math.cos(angle), 0.12, Math.sin(angle)).normalize();
    const attachPt = stemWaist.clone().add(new THREE.Vector3(dir.x * 0.08, 0.38, dir.z * 0.08));
    const len = 0.54 + (c % 2) * 0.08;

    const petioleEnd = attachPt.clone().addScaledVector(dir, len * 0.38);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

    const leaflets = [
      {
        start: petioleEnd,
        dir: dir.clone().add(new THREE.Vector3(0, -0.22, 0)).normalize(),
        length: len * 0.72,
        maxWidth: 0.15,
      },
      {
        start: attachPt.clone().lerp(petioleEnd, 0.7),
        dir: dir.clone().multiplyScalar(0.45).addScaledVector(side, 0.85).add(new THREE.Vector3(0, -0.18, 0)).normalize(),
        length: len * 0.52,
        maxWidth: 0.12,
      },
      {
        start: attachPt.clone().lerp(petioleEnd, 0.7),
        dir: dir.clone().multiplyScalar(0.45).addScaledVector(side, -0.85).add(new THREE.Vector3(0, -0.18, 0)).normalize(),
        length: len * 0.52,
        maxWidth: 0.12,
      },
    ];

    for (const lf of leaflets) {
      const mid = lf.start.clone().addScaledVector(lf.dir, lf.length * 0.52).add(new THREE.Vector3(0, 0.04, 0));
      const tip = lf.start.clone().addScaledVector(lf.dir, lf.length).add(new THREE.Vector3(0, -0.07, 0));
      const midrib = new THREE.CatmullRomCurve3([lf.start, mid, tip]);

      sampleLeafCharacters({
        instances,
        midribCurve: midrib,
        uSteps: 22,
        widthFn: (u) => {
          const baseW = lf.maxWidth * Math.sin(Math.pow(u, 0.72) * Math.PI);
          return baseW * (1.0 + 0.06 * Math.sin(u * Math.PI * 14.0));
        },
        archFn: (u, vFrac) => Math.abs(vFrac) * 0.024 * (1 - u * 0.35),
        charSize: 0.032,
        baseColor: deepGreen.clone().lerp(midGreen, 0.45),
        highlightColor: leafHighlight,
        swayBase: 0.18,
        swayTip: 0.32,
        phaseBase: angle + 0.5,
        rng,
      });
    }
  }

  // 3. Typographic Crimson Ribbon Wrap binding the stems at the waist
  const ribbonRows = 5;
  const ribbonCols = 28;
  const ribbonRadius = 0.095;
  for (let r = 0; r < ribbonRows; r++) {
    const y = stemWaist.y - 0.06 + r * 0.03;
    for (let c = 0; c < ribbonCols; c++) {
      const theta = (c / ribbonCols) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const pos = new THREE.Vector3(cosT * ribbonRadius, y, sinT * ribbonRadius);
      const normal = new THREE.Vector3(cosT, 0, sinT);
      const tangent = new THREE.Vector3(-sinT, 0, cosT);
      const quat = quatFromTangentNormal(tangent, normal, 0.0, rng);
      const sun = Math.max(0, -cosT * 0.5 + 0.5);

      instances.push({
        pos,
        quat,
        scale: [0.028, 0.028],
        color: ribbonDark.clone().lerp(ribbonBright, sun * 0.85),
        glyph: Math.floor(rng() * GLYPH_COUNT),
        swayAmp: 0.06,
        swayPhase: theta,
        exposure: 0.55 + sun * 0.4,
        glow: 0.25,
      });
    }
  }

  return { instances };
}
