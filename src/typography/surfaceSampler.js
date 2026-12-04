import * as THREE from 'three';
import { GLYPH_COUNT } from './GlyphAtlas.js';

export function createRng(seed = 1337) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _m4 = new THREE.Matrix4();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();

/**
 * Builds a quaternion that aligns a character quad with a 3D surface:
 * - local X follows `tangent` (row direction)
 * - local Z faces `normal` (outward from surface)
 * - local Y follows `normal x tangent`
 */
export function quatFromTangentNormal(tangent, normal, jitterAngle = 0, rng = Math.random) {
  _zAxis.copy(normal).normalize();
  _xAxis.copy(tangent);
  // Gram-Schmidt orthogonalize tangent against normal
  _xAxis.addScaledVector(_zAxis, -_xAxis.dot(_zAxis));
  if (_xAxis.lengthSq() < 1e-6) {
    _xAxis.set(1, 0, 0);
    if (Math.abs(_xAxis.dot(_zAxis)) > 0.9) _xAxis.set(0, 1, 0);
    _xAxis.addScaledVector(_zAxis, -_xAxis.dot(_zAxis));
  }
  _xAxis.normalize();
  _yAxis.crossVectors(_zAxis, _xAxis).normalize();

  _m4.makeBasis(_xAxis, _yAxis, _zAxis);
  const q = new THREE.Quaternion().setFromRotationMatrix(_m4);

  if (jitterAngle > 0) {
    const tilt = new THREE.Quaternion().setFromAxisAngle(
      _zAxis,
      (rng() - 0.5) * jitterAngle
    );
    q.premultiply(tilt);
  }
  return q;
}

/**
 * Samples characters along a 3D curve (stem, scape, or stamen filament)
 * arranged in tight cylindrical rings so the stem reads as pure 3D typography.
 */
export function sampleTubeCharacters({
  instances,
  curve,
  lengthSteps,
  radialStepsFn,
  radiusFn,
  charSizeFn,
  colorFn,
  swayAmpFn,
  exposureFn,
  glowFn,
  phaseBase = 0,
  rng,
}) {
  const frames = curve.computeFrenetFrames(lengthSteps, false);

  for (let i = 0; i <= lengthSteps; i++) {
    const t = i / lengthSteps;
    const center = curve.getPointAt(t);
    const tangent = frames.tangents[i];
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    const r = radiusFn(t);
    const radCount = Math.max(3, Math.round(radialStepsFn(t)));
    const rowOffset = (i % 2) * (Math.PI / radCount);

    for (let j = 0; j < radCount; j++) {
      const theta = (j / radCount) * Math.PI * 2 + rowOffset;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const radialDir = new THREE.Vector3()
        .addScaledVector(normal, cosT)
        .addScaledVector(binormal, sinT)
        .normalize();

      const pos = center.clone().addScaledVector(radialDir, r);
      const circumTangent = new THREE.Vector3()
        .crossVectors(tangent, radialDir)
        .normalize();

      // Orient character upright along stem or wrapped around cylinder
      const quat = quatFromTangentNormal(circumTangent, radialDir, 0.14, rng);
      const size = charSizeFn(t, rng);

      instances.push({
        pos,
        quat,
        scale: [size, size * (0.95 + rng() * 0.2)],
        color: colorFn(t, radialDir, rng),
        glyph: Math.floor(rng() * GLYPH_COUNT),
        swayAmp: swayAmpFn(t),
        swayPhase: phaseBase + t * 2.2,
        exposure: exposureFn(t, radialDir),
        glow: glowFn(t, radialDir),
      });
    }
  }
}

/**
 * Samples characters on a curved botanical leaf blade along a central midrib curve.
 */
export function sampleLeafCharacters({
  instances,
  midribCurve,
  uSteps = 20,
  widthFn,
  archFn,
  charSize = 0.048,
  baseColor,
  highlightColor,
  swayBase = 0.15,
  swayTip = 0.65,
  phaseBase = 0,
  rng,
  dropletAnchors = null,
}) {
  const upRef = new THREE.Vector3(0, 1, 0);

  for (let i = 1; i <= uSteps; i++) {
    const u = i / uSteps; // 0 = base, 1 = tip
    const center = midribCurve.getPointAt(u);
    const tangent = midribCurve.getTangentAt(u).normalize();

    // Sideways vector across the leaf blade
    let side = new THREE.Vector3().crossVectors(tangent, upRef);
    if (side.lengthSq() < 1e-4) {
      side.set(1, 0, 0);
    }
    side.normalize();
    const leafNormal = new THREE.Vector3().crossVectors(side, tangent).normalize();

    const halfWidth = widthFn(u);
    const vCount = Math.max(2, Math.round((halfWidth * 2) / (charSize * 0.54)));

    for (let j = 0; j < vCount; j++) {
      const vFrac = vCount === 1 ? 0 : (j / (vCount - 1)) * 2 - 1; // -1..1
      const across = vFrac * halfWidth;

      // Subtle V-fold & downward curl at margins
      const fold = archFn(u, vFrac);
      const pos = center
        .clone()
        .addScaledVector(side, across)
        .addScaledVector(leafNormal, fold);

      // Approximate tilted normal across the V-fold
      const tiltNormal = leafNormal
        .clone()
        .addScaledVector(side, -vFrac * 0.25)
        .normalize();

      const quat = quatFromTangentNormal(side, tiltNormal, 0.14, rng);
      const edgeFactor = Math.abs(vFrac);
      const sunFactor = Math.max(0, tiltNormal.x * -0.5 + tiltNormal.y * 0.5 + 0.35);
      const color = baseColor
        .clone()
        .lerp(highlightColor, Math.min(1, u * 0.4 + edgeFactor * 0.32 + sunFactor * 0.35));

      const s = charSize * (0.98 + (1 - u * 0.2) * 0.18 + rng() * 0.15);

      instances.push({
        pos,
        quat,
        scale: [s, s * 1.08],
        color,
        glyph: Math.floor(rng() * GLYPH_COUNT),
        swayAmp: swayBase + (swayTip - swayBase) * Math.pow(u, 1.3),
        swayPhase: phaseBase + u * 1.8 + vFrac * 0.5,
        exposure: 0.45 + 0.45 * Math.max(edgeFactor, u * 0.7),
        glow: edgeFactor > 0.7 || u > 0.85 ? 0.52 : 0.15,
      });

      if (dropletAnchors && i === Math.floor(uSteps * 0.65) && j === Math.floor(vCount / 2)) {
        const tipPos = midribCurve.getPointAt(1.0);
        dropletAnchors.push({
          pos: pos.clone(),
          tipPos,
          slideDir: tipPos.clone().sub(pos).normalize(),
          normal: tiltNormal.clone(),
          flex: 0.9,
          radius: Math.max(0.24, halfWidth * 2.4),
        });
      }
    }
  }
}
