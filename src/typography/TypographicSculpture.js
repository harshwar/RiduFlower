import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS, GLYPH_COUNT } from './GlyphAtlas.js';

export const MAX_DROPLET_IMPACTS = 8;

const vertexShader = /* glsl */ `
  #define MAX_IMPACTS 8

  uniform float uTime;
  uniform float uSwaySpeed;
  uniform float uBloom; // 0.0 -> 1.0 one-time bloom-in progress
  uniform vec4 uImpactPos[MAX_IMPACTS];   // xyz: world pos, w: radius
  uniform vec4 uImpactState[MAX_IMPACTS]; // x: vertical dip, y: shake, z: flex, w: active

  attribute vec3 aPos;
  attribute vec4 aQuat;
  attribute vec2 aScale;
  attribute vec3 aColor;
  attribute float aGlyph;
  attribute vec4 aMeta; // x: swayAmp/flex, y: swayPhase, z: exposure, w: glow

  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vGlyph;
  varying vec4 vMeta;

  vec3 rotateByQuat(vec3 v, vec4 q) {
    vec3 t = 2.0 * cross(q.xyz, v);
    return v + q.w * t + cross(q.xyz, t);
  }

  void main() {
    float t = uTime * uSwaySpeed;
    float swayAmp = aMeta.x;
    float phase = aMeta.y;

    // Gentle ambient breathing & breeze sway
    vec3 swayOffset = vec3(
      sin(t * 0.8 + phase + aPos.y * 0.45) * 0.024 + sin(t * 1.35 + phase * 1.7) * 0.009,
      cos(t * 0.65 + phase * 0.8) * 0.011,
      cos(t * 0.7 + phase + aPos.x * 0.35) * 0.021
    ) * swayAmp;

    // Physical water-droplet impact & weight deformation on petals/leaves
    vec3 dropOffset = vec3(0.0);
    if (swayAmp > 0.05) {
      for (int i = 0; i < MAX_IMPACTS; i++) {
        vec4 imp = uImpactPos[i];
        vec4 st = uImpactState[i];
        if (st.w > 0.5) {
          float dist = distance(aPos, imp.xyz);
          if (dist < imp.w) {
            float falloff = smoothstep(imp.w, 0.0, dist);
            falloff = falloff * falloff;
            float flex = clamp(swayAmp, 0.25, 1.55) * st.z;
            dropOffset.y += st.x * falloff * flex;
            dropOffset.x += st.y * falloff * flex * 0.45;
            dropOffset.z += st.y * falloff * flex * 0.35;
          }
        }
      }
    }

    // One-time organic bloom-into-existence unfold (stem/center first -> outer petals)
    float bloomOrder = clamp((aPos.y + 1.3) * 0.25 + aMeta.z * 0.45, 0.0, 0.85);
    float b = clamp((uBloom * 1.45 - bloomOrder) / 0.6, 0.0, 1.0);
    float bEase = 1.0 - pow(max(0.0, 1.0 - b), 3.0);

    vec3 localPos = vec3(position.xy * aScale * bEase, 0.0);
    vec3 rotatedPos = rotateByQuat(localPos, aQuat);
    vec3 bloomPos = mix(vec3(aPos.x * 0.15, aPos.y - 0.18, aPos.z * 0.15), aPos, bEase);
    vec3 worldPos = bloomPos + (swayOffset + dropOffset) * bEase + rotatedPos;

    vec3 worldNormal = rotateByQuat(vec3(0.0, 0.0, 1.0), aQuat);

    vUv = uv;
    vColor = aColor;
    vNormal = normalize(worldNormal);
    vWorldPos = (modelMatrix * vec4(worldPos, 1.0)).xyz;
    vGlyph = aGlyph;
    vMeta = aMeta;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uAtlasCols;
  uniform float uAtlasRows;

  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vGlyph;
  varying vec4 vMeta;

  void main() {
    float idx = floor(vGlyph + 0.5);
    float col = mod(idx, uAtlasCols);
    float row = floor(idx / uAtlasCols);

    vec2 cellUv = vec2(
      (col + vUv.x) / uAtlasCols,
      1.0 - (row + (1.0 - vUv.y)) / uAtlasRows
    );

    float rawAlpha = texture2D(uAtlas, cellUv).a;
    float alpha = smoothstep(0.18, 0.52, rawAlpha);
    if (alpha < 0.12) discard;

    vec3 N = gl_FrontFacing ? normalize(vNormal) : -normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float exposure = vMeta.z;
    float glow = vMeta.w;

    // Strong directional wrap diffuse for clear 3D petal separation
    float ndl = dot(N, L);
    float wrapDiff = clamp(ndl * 0.65 + 0.35, 0.0, 1.0);

    // Subtle cool-rose fill from behind + warm bounce
    float skyFill = clamp(dot(N, normalize(vec3(-0.3, 0.4, -0.8))) * 0.5 + 0.5, 0.0, 1.0);
    float bounce = clamp(dot(N, normalize(vec3(0.4, -0.7, 0.5))) * 0.5 + 0.5, 0.0, 1.0);

    // Crisp luminous rim light along petal edges (guard against negative base in pow)
    float fresnel = pow(max(0.0, 1.0 - abs(dot(N, V))), 2.2);
    float backLit = pow(clamp(dot(-V, L) * 0.5 + 0.5, 0.0, 1.0), 2.8);
    float sunRim = (fresnel * 0.75 + backLit * 0.4) * (0.2 + 0.8 * exposure);

    // Vibrant, saturated color response
    vec3 ambient = vColor * (0.14 + 0.24 * exposure)
                 + vColor * skyFill * 0.08
                 + vColor * bounce * 0.08;

    vec3 direct = vColor * (0.85 + 0.85 * wrapDiff) * mix(vec3(1.0), uSunColor, 0.10 * wrapDiff);
    vec3 rimGlow = mix(vColor * 1.55, uSunColor, 0.38) * sunRim * (0.55 + glow * 0.85);

    vec3 finalColor = ambient + direct * (0.32 + 0.68 * exposure) + rimGlow;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export function createTypographicMesh(instances, atlasTexture, sunDir) {
  const count = instances.length;
  const basePlane = new THREE.PlaneGeometry(1, 1);

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = basePlane.index;
  geometry.attributes.position = basePlane.attributes.position;
  geometry.attributes.uv = basePlane.attributes.uv;
  geometry.instanceCount = count;

  const aPos = new Float32Array(count * 3);
  const aQuat = new Float32Array(count * 4);
  const aScale = new Float32Array(count * 2);
  const aColor = new Float32Array(count * 3);
  const aGlyph = new Float32Array(count);
  const aMeta = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const item = instances[i];
    const i3 = i * 3;
    const i4 = i * 4;
    const i2 = i * 2;

    aPos[i3] = item.pos.x;
    aPos[i3 + 1] = item.pos.y;
    aPos[i3 + 2] = item.pos.z;

    aQuat[i4] = item.quat.x;
    aQuat[i4 + 1] = item.quat.y;
    aQuat[i4 + 2] = item.quat.z;
    aQuat[i4 + 3] = item.quat.w;

    aScale[i2] = item.scale[0];
    aScale[i2 + 1] = item.scale[1];

    aColor[i3] = item.color.r;
    aColor[i3 + 1] = item.color.g;
    aColor[i3 + 2] = item.color.b;

    aGlyph[i] = item.glyph % GLYPH_COUNT;

    aMeta[i4] = item.swayAmp;
    aMeta[i4 + 1] = item.swayPhase;
    aMeta[i4 + 2] = item.exposure;
    aMeta[i4 + 3] = item.glow;
  }

  geometry.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 3));
  geometry.setAttribute('aQuat', new THREE.InstancedBufferAttribute(aQuat, 4));
  geometry.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 2));
  geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(aColor, 3));
  geometry.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(aGlyph, 1));
  geometry.setAttribute('aMeta', new THREE.InstancedBufferAttribute(aMeta, 4));

  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 12);

  const impactPosArr = Array.from({ length: MAX_DROPLET_IMPACTS }, () => new THREE.Vector4());
  const impactStateArr = Array.from({ length: MAX_DROPLET_IMPACTS }, () => new THREE.Vector4());

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uSwaySpeed: { value: 1.0 },
      uBloom: { value: 1.0 },
      uAtlas: { value: atlasTexture },
      uSunDir: { value: sunDir.clone().normalize() },
      uSunColor: { value: new THREE.Color('#ffd082') },
      uAtlasCols: { value: ATLAS_COLS },
      uAtlasRows: { value: ATLAS_ROWS },
      uImpactPos: { value: impactPosArr },
      uImpactState: { value: impactStateArr },
    },
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
