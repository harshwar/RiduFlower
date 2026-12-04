import * as THREE from 'three';
import { GLYPH_COUNT } from '../typography/GlyphAtlas.js';
import { createRng, quatFromTangentNormal } from '../typography/surfaceSampler.js';

/**
 * Generates a tapered terracotta flowerpot with natural weathered imperfections
 * and visible dark typographic soil, constructed purely from 3D characters.
 */
export function generateTypographicPot({
  centerX = 0,
  centerZ = 0,
  baseY = 0,
  height = 1.15,
  bottomRadius = 0.35,
  topRadius = 0.46,
  rimHeight = 0.14,
  rimOverhang = 0.052,
  seed = 101,
}) {
  const rng = createRng(seed);
  const instances = [];

  const terracottaDark = new THREE.Color('#472013');
  const terracottaMid = new THREE.Color('#8c3f22');
  const terracottaWarm = new THREE.Color('#b85630');
  const earthyBrown = new THREE.Color('#33190f');
  const soilColor = new THREE.Color('#1e110a');
  const soilWarm = new THREE.Color('#301b10');

  const charSize = 0.048;
  const rows = Math.round(height / (charSize * 0.68));

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = baseY + v * height;

    let radius = THREE.MathUtils.lerp(bottomRadius, topRadius, Math.pow(v, 0.92));
    const rimStart = 1 - rimHeight / height;
    let isRim = false;
    let isRimEdge = false;

    if (v >= rimStart) {
      isRim = true;
      const rimT = (v - rimStart) / (1 - rimStart);
      const bulge = Math.sin(rimT * Math.PI) * 0.018;
      radius += rimOverhang + bulge;
      if (rimT > 0.72 || rimT < 0.18) isRimEdge = true;
    }

    const circumference = Math.PI * 2 * radius;
    const cols = Math.max(32, Math.round(circumference / (charSize * 0.62)));
    const stagger = (r % 2) * (Math.PI / cols);

    for (let c = 0; c < cols; c++) {
      const theta = (c / cols) * Math.PI * 2 + stagger;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle natural clay imperfection / weathering
      const imperfection =
        Math.sin(theta * 3.0 + v * 7.0 + seed) * 0.005 + (rng() - 0.5) * 0.004;
      const rLocal = radius + imperfection;

      const pos = new THREE.Vector3(
        centerX + cosT * rLocal,
        y,
        centerZ + sinT * rLocal
      );

      const normal = new THREE.Vector3(cosT, isRim ? 0.06 : -0.1, sinT).normalize();
      const tangent = new THREE.Vector3(-sinT, 0, cosT).normalize();
      const quat = quatFromTangentNormal(tangent, normal, 0.07, rng);

      const sunSide = Math.max(0, -cosT * 0.65 + sinT * 0.25 + 0.35);
      const patch = Math.sin(theta * 2.0 + v * 5.0 + seed) * 0.5 + 0.5;

      const color = earthyBrown.clone().lerp(terracottaDark, 0.3 + v * 0.45);
      color.lerp(terracottaMid, 0.32 + sunSide * 0.48 + patch * 0.12);
      if (isRim) {
        color.lerp(terracottaWarm, 0.42 + sunSide * 0.42);
      }
      color.offsetHSL((rng() - 0.5) * 0.02, (rng() - 0.5) * 0.07, (rng() - 0.5) * 0.05);

      const s = charSize * (0.94 + rng() * 0.2);

      instances.push({
        pos,
        quat,
        scale: [s, s * 1.06],
        color,
        glyph: Math.floor(rng() * GLYPH_COUNT),
        swayAmp: 0.0,
        swayPhase: 0.0,
        exposure: isRim ? 0.72 + sunSide * 0.28 : 0.32 + v * 0.42,
        glow: isRimEdge && sunSide > 0.45 ? 0.45 : 0.06,
      });
    }
  }

  // Top rim lip
  const lipRadius = topRadius + rimOverhang * 0.45;
  const lipCols = 52;
  for (let c = 0; c < lipCols; c++) {
    const theta = (c / lipCols) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const pos = new THREE.Vector3(
      centerX + cosT * lipRadius,
      baseY + height + 0.008,
      centerZ + sinT * lipRadius
    );
    const normal = new THREE.Vector3(cosT * 0.2, 0.98, sinT * 0.2).normalize();
    const tangent = new THREE.Vector3(-sinT, 0, cosT).normalize();
    const quat = quatFromTangentNormal(tangent, normal, 0.1, rng);

    instances.push({
      pos,
      quat,
      scale: [0.048, 0.05],
      color: terracottaWarm.clone().lerp(terracottaMid, rng() * 0.5),
      glyph: Math.floor(rng() * GLYPH_COUNT),
      swayAmp: 0,
      swayPhase: 0,
      exposure: 0.85,
      glow: 0.35,
    });
  }

  // Visible dark typographic soil mounded slightly inside the pot
  const soilY = baseY + height - 0.05;
  const soilRings = 9;
  for (let ring = 1; ring <= soilRings; ring++) {
    const rFrac = ring / soilRings;
    const r = topRadius * 0.94 * rFrac;
    const count = Math.max(8, Math.round(r * 72));
    for (let k = 0; k < count; k++) {
      const theta = (k / count) * Math.PI * 2 + ring * 0.7;
      const mound = (1 - rFrac * rFrac) * 0.025;
      const pos = new THREE.Vector3(
        centerX + Math.cos(theta) * r,
        soilY + mound + (rng() - 0.5) * 0.025,
        centerZ + Math.sin(theta) * r
      );
      const normal = new THREE.Vector3(
        (rng() - 0.5) * 0.35,
        1,
        (rng() - 0.5) * 0.35
      ).normalize();
      const tangent = new THREE.Vector3(1, 0, 0);
      const quat = quatFromTangentNormal(tangent, normal, 0.9, rng);
      instances.push({
        pos,
        quat,
        scale: [0.046, 0.046],
        color: soilColor.clone().lerp(soilWarm, rng() * 0.6),
        glyph: Math.floor(rng() * GLYPH_COUNT),
        swayAmp: 0,
        swayPhase: 0,
        exposure: 0.32,
        glow: 0.02,
      });
    }
  }

  return instances;
}
