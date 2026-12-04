import * as THREE from 'three';
import { GLYPH_COUNT } from '../typography/GlyphAtlas.js';
import {
  createRng,
  quatFromTangentNormal,
  sampleTubeCharacters,
} from '../typography/surfaceSampler.js';

/**
 * Generates an unmistakable, sculptural 3D typographic Red Spider Lily
 * (Lycoris radiata) centered at (0,0,0):
 * - Slender bare botanical-green scape rising from -1.25 to +0.08
 * - Umbel of 6 star-like florets
 * - Each floret has 6 narrow, strongly recurved/curling red tepals
 *   and 6 long sweeping upward-curving stamens tipped with golden-amber anthers
 */
export function generateTypographicSpiderLily({ seed = 7077 } = {}) {
  const rng = createRng(seed);
  const instances = [];

  const deepCrimson = new THREE.Color('#660211');
  const vividScarlet = new THREE.Color('#f51428');
  const coralHighlight = new THREE.Color('#ff5e62');
  const antherGold = new THREE.Color('#ffd873');

  const deepGreen = new THREE.Color('#0c3314');
  const midGreen = new THREE.Color('#1d5e24');
  const leafHighlight = new THREE.Color('#7da832');

  // 1. Slender Bare Scape (Stem)
  const apex = new THREE.Vector3(0, 0.08, 0);
  const scapeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.03, -1.25, -0.02),
    new THREE.Vector3(-0.02, -0.78, 0.02),
    new THREE.Vector3(0.02, -0.32, -0.01),
    apex,
  ]);

  sampleTubeCharacters({
    instances,
    curve: scapeCurve,
    lengthSteps: 64,
    radialStepsFn: () => 10,
    radiusFn: (t) => 0.030 - t * 0.007,
    charSizeFn: (_t, r) => 0.033 + r() * 0.007,
    colorFn: (t, radialDir) => {
      const sun = Math.max(0, -radialDir.x * 0.5 + radialDir.y * 0.4 + 0.35);
      return deepGreen
        .clone()
        .lerp(midGreen, 0.4 + t * 0.35)
        .lerp(leafHighlight, sun * 0.42);
    },
    swayAmpFn: (t) => Math.pow(t, 1.4) * 0.45,
    exposureFn: (_t, radialDir) => 0.42 + Math.max(0, -radialDir.x * 0.4 + 0.3) * 0.45,
    glowFn: () => 0.1,
    phaseBase: 1.7,
    rng,
  });

  // 2. Lush Umbel of 7 Florets radiating symmetrically around the apex
  const floretCount = 7;
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let f = 0; f < floretCount; f++) {
    const fAzim = (f / floretCount) * Math.PI * 2 + 0.18;
    const outDir = new THREE.Vector3(Math.cos(fAzim), 0, Math.sin(fAzim));
    // Floret faces outward & slightly upward (~46 deg from vertical)
    const floretAxis = outDir
      .clone()
      .multiplyScalar(0.72)
      .addScaledVector(worldUp, 0.69)
      .normalize();

    const pedicelEnd = apex.clone().addScaledVector(floretAxis, 0.15);

    const pedicelCurve = new THREE.CatmullRomCurve3([apex, pedicelEnd]);
    sampleTubeCharacters({
      instances,
      curve: pedicelCurve,
      lengthSteps: 8,
      radialStepsFn: () => 6,
      radiusFn: () => 0.012,
      charSizeFn: () => 0.025,
      colorFn: () => midGreen.clone().lerp(deepCrimson, 0.35),
      swayAmpFn: () => 0.45,
      exposureFn: () => 0.55,
      glowFn: () => 0.15,
      phaseBase: fAzim,
      rng,
    });

    const fRight = new THREE.Vector3().crossVectors(worldUp, floretAxis).normalize();
    const fUp = new THREE.Vector3().crossVectors(floretAxis, fRight).normalize();

    // 2a. 6 Long, Narrow, Strongly Recurved Tepals (Petals) per Floret
    const tepalCount = 6;
    for (let tp = 0; tp < tepalCount; tp++) {
      const tpAngle = (tp / tepalCount) * Math.PI * 2 + f * 0.32;
      const radialLocal = fRight
        .clone()
        .multiplyScalar(Math.cos(tpAngle))
        .addScaledVector(fUp, Math.sin(tpAngle))
        .normalize();
      const sideLocal = new THREE.Vector3().crossVectors(floretAxis, radialLocal).normalize();

      const tepalLen = 0.82 + rng() * 0.14;

      // Iconic Lycoris radiata C-hook recurve: larger, bolder curling petals
      const evalTepalCenter = (u) => {
        const theta = u * Math.PI * 1.15;
        const forward = Math.sin(theta * 0.72) * tepalLen * 0.46 - Math.pow(u, 2.5) * 0.28;
        const outward = Math.pow(u, 0.78) * tepalLen * 0.66 - Math.pow(Math.max(0, u - 0.6), 2.0) * 0.26;
        const drop = -Math.pow(u, 2.2) * 0.34;
        return pedicelEnd
          .clone()
          .addScaledVector(floretAxis, forward)
          .addScaledVector(radialLocal, outward)
          .add(new THREE.Vector3(0, drop, 0));
      };

      // Dense, bigger tepal ribbons (optimized count with crisp larger scale)
      const uSteps = 34;
      const charSize = 0.036;

      for (let iu = 1; iu <= uSteps; iu++) {
        const u = iu / uSteps;
        const center = evalTepalCenter(u);
        const nextC = evalTepalCenter(Math.min(1, u + 0.03));
        const prevC = evalTepalCenter(Math.max(0, u - 0.03));
        const tangent = nextC.sub(prevC).normalize();
        const normal = new THREE.Vector3().crossVectors(sideLocal, tangent).normalize();

        const halfW = 0.088 * Math.sin(Math.pow(u, 0.5) * Math.PI * 0.96);
        const vCount = u > 0.88 ? 3 : 5;

        for (let iv = 0; iv < vCount; iv++) {
          const vFrac = vCount === 1 ? 0 : (iv / (vCount - 1)) * 2 - 1;
          const ruffle = Math.sin(u * Math.PI * 6.5 + tp * 1.7) * 0.015 * Math.abs(vFrac) * u;

          const pos = center
            .clone()
            .addScaledVector(sideLocal, vFrac * halfW)
            .addScaledVector(normal, ruffle);

          const quat = quatFromTangentNormal(tangent, normal, 0.08, rng);

          const edge = Math.abs(vFrac);
          const isRim = edge > 0.72 || u > 0.85;
          const color = deepCrimson
            .clone()
            .lerp(vividScarlet, Math.min(1, u * 0.9 + edge * 0.25))
            .lerp(coralHighlight, Math.pow(u, 1.3) * 0.45 + (isRim ? 0.35 : 0));

          const s = charSize * (1.02 - u * 0.18 + rng() * 0.12);

          instances.push({
            pos,
            quat,
            scale: [s, s * 1.05],
            color,
            glyph: Math.floor(rng() * GLYPH_COUNT),
            swayAmp: 0.45 + u * 0.42,
            swayPhase: fAzim + tpAngle * 0.5 + u * 1.4,
            exposure: isRim ? 1.0 : 0.28 + u * 0.65,
            glow: isRim ? 0.68 : 0.12,
          });
        }
      }
    }

    // 2b. 6 Long, Sweeping, Upward-Curving Stamens + 1 Central Pistil
    const stamenCount = 7;
    for (let st = 0; st < stamenCount; st++) {
      const isStyle = st === stamenCount - 1;
      const stAngle = (st / (stamenCount - 1)) * Math.PI * 2 + f * 0.4;
      const spreadDir = isStyle
        ? floretAxis.clone()
        : fRight
            .clone()
            .multiplyScalar(Math.cos(stAngle))
            .addScaledVector(fUp, Math.sin(stAngle))
            .normalize();

      // Long sweeping filaments extending far past the curled tepals
      const stLen = (isStyle ? 1.12 : 0.94 + rng() * 0.16) * 0.95;

      const p0 = pedicelEnd.clone();
      const p1 = pedicelEnd
        .clone()
        .addScaledVector(floretAxis, stLen * 0.36)
        .addScaledVector(spreadDir, isStyle ? 0.02 : 0.16);
      const p2 = pedicelEnd
        .clone()
        .addScaledVector(floretAxis, stLen * 0.72)
        .addScaledVector(spreadDir, isStyle ? 0.04 : 0.28)
        .add(new THREE.Vector3(0, 0.26, 0));
      const p3 = pedicelEnd
        .clone()
        .addScaledVector(floretAxis, stLen * 0.85)
        .addScaledVector(spreadDir, isStyle ? 0.05 : 0.30)
        .add(new THREE.Vector3(0, 0.56, 0));

      const stamenCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const stSteps = 34;

      for (let k = 1; k <= stSteps; k++) {
        const u = k / stSteps;
        const pos = stamenCurve.getPointAt(u);
        const tangent = stamenCurve.getTangentAt(u).normalize();
        const normal = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
        if (normal.lengthSq() < 1e-4) normal.set(0, 0, 1);

        const quat = quatFromTangentNormal(tangent, normal, 0.14, rng);
        const color = vividScarlet.clone().lerp(coralHighlight, Math.pow(u, 0.7) * 0.85);
        const s = 0.024 * (1.0 - u * 0.18);

        instances.push({
          pos,
          quat,
          scale: [s, s],
          color,
          glyph: Math.floor(rng() * GLYPH_COUNT),
          swayAmp: 0.45 + Math.pow(u, 1.3) * 0.65,
          swayPhase: fAzim + stAngle + u * 2.0,
          exposure: 0.72 + u * 0.28,
          glow: 0.42 + u * 0.48,
        });
      }

      // Bright golden-amber anther cluster at filament tip
      const antherCount = isStyle ? 5 : 8;
      for (let a = 0; a < antherCount; a++) {
        const aPos = p3.clone().add(
          new THREE.Vector3(
            (rng() - 0.5) * 0.022,
            (rng() - 0.5) * 0.018,
            (rng() - 0.5) * 0.022
          )
        );
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rng() * 0.6, rng() * Math.PI, rng() * 0.6)
        );
        instances.push({
          pos: aPos,
          quat: q,
          scale: [0.025, 0.025],
          color: antherGold.clone().lerp(coralHighlight, rng() * 0.25),
          glyph: Math.floor(rng() * GLYPH_COUNT),
          swayAmp: 1.1,
          swayPhase: fAzim + stAngle + 2.0,
          exposure: 1.0,
          glow: 0.95,
        });
      }
    }
  }

  return { instances };
}
