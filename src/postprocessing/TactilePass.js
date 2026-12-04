import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Tactile analog post-processing pass:
 * - Organic animated film grain (removes sterile CGI look)
 * - Subtle radial chromatic aberration
 * - Soft optical vignette & warm print-like contrast
 */
export function createTactilePass() {
  const shader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uGrainAmount: { value: 0.028 },
      uAberration: { value: 0.0014 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uGrainAmount;
      uniform float uAberration;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered);

        // Subtle radial chromatic aberration toward edges
        vec2 offset = centered * dist * uAberration;
        float r = texture2D(tDiffuse, vUv + offset).r;
        float g = texture2D(tDiffuse, vUv).g;
        float b = texture2D(tDiffuse, vUv - offset).b;
        vec3 col = vec3(r, g, b);

        // Organic film grain (finer in highlights, richer in shadows)
        float grain = hash12(vUv * 1200.0 + fract(uTime * 17.3) * 100.0) - 0.5;
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        col += grain * uGrainAmount * (1.15 - lum * 0.55);

        // Gentle optical vignette
        float vig = smoothstep(0.95, 0.25, dist);
        col *= mix(0.68, 1.0, vig);

        // Subtle warm paper lift in the deepest blacks
        col = max(col, vec3(0.018, 0.004, 0.007));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };

  return new ShaderPass(shader);
}
