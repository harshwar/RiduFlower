import * as THREE from 'three';
import { MAX_DROPLET_IMPACTS } from '../typography/TypographicSculpture.js';

/**
 * Physical water droplet system:
 * - Droplets fall onto rose petals/leaves and spider lily tepals/leaves.
 * - Impact triggers a damped spring bend & gentle shake on the underlying typography.
 * - Droplets collect briefly, merge/swell, slide along the surface toward the edge,
 *   and detach into natural freefall while the petal/leaf settles back.
 */
export function createWaterDroplets(scene, anchors) {
  if (!anchors || anchors.length === 0) {
    return { update() {} };
  }

  const poolSize = MAX_DROPLET_IMPACTS;
  const dropletGeo = new THREE.SphereGeometry(0.015, 12, 12);

  const slots = [];
  for (let i = 0; i < poolSize; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe4b8'),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(dropletGeo, mat);
    mesh.visible = false;
    scene.add(mesh);

    const anchorIdx = (i * 5) % anchors.length;
    slots.push({
      mesh,
      anchorIdx,
      state: 'waiting', // 'waiting' | 'falling_to_leaf' | 'collecting' | 'sliding' | 'edge_fall'
      timer: i * 0.72,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      mass: 1.0,
      slideT: 0,
      // Damped harmonic spring state for the petal/leaf surface
      springPos: new THREE.Vector3(),
      springDisp: 0,
      springVel: 0,
      springFlex: 1.0,
      springRadius: 0.26,
      shakePhase: 0,
    });
  }

  function spawnDroplet(slot, nextIdx) {
    const anchor = anchors[nextIdx % anchors.length];
    slot.anchorIdx = nextIdx % anchors.length;
    slot.state = 'falling_to_leaf';
    slot.mass = 0.75 + Math.random() * 0.35;
    slot.slideT = 0;
    slot.pos.copy(anchor.pos).add(new THREE.Vector3(0, 0.55 + Math.random() * 0.4, 0));
    slot.vel.set((Math.random() - 0.5) * 0.04, -0.55 - Math.random() * 0.25, 0);
    slot.springPos.copy(anchor.pos);
    slot.springFlex = anchor.flex ?? 1.0;
    slot.springRadius = anchor.radius ?? 0.26;
  }

  return {
    update(dt, time, uniforms) {
      const gravity = 2.6;

      for (let i = 0; i < poolSize; i++) {
        const s = slots[i];
        const anchor = anchors[s.anchorIdx];

        // 1. Update damped harmonic spring for petal/leaf recovery
        const stiffness = 26.0 / Math.max(0.5, s.springFlex * 0.85);
        const damping = 4.6;
        const accel = -stiffness * s.springDisp - damping * s.springVel;
        s.springVel += accel * dt;
        s.springDisp += s.springVel * dt;

        // 2. State machine
        if (s.state === 'waiting') {
          s.mesh.visible = false;
          s.timer -= dt;
          if (s.timer <= 0) {
            spawnDroplet(s, s.anchorIdx + 3);
          }
        } else if (s.state === 'falling_to_leaf') {
          s.vel.y -= gravity * 0.55 * dt;
          s.pos.addScaledVector(s.vel, dt);
          s.mesh.visible = true;
          s.mesh.position.copy(s.pos);
          s.mesh.scale.set(0.65 * s.mass, 1.35 * s.mass, 0.65 * s.mass);
          s.mesh.material.opacity = 0.8;

          if (s.pos.y <= anchor.pos.y) {
            // Impact on petal/leaf!
            s.pos.copy(anchor.pos);
            s.state = 'collecting';
            s.timer = 0.55 + Math.random() * 0.45;
            s.springVel -= (0.28 + s.mass * 0.14);
            s.shakePhase = time * 14.0;

            // Check if another droplet is already collecting nearby to merge
            for (let j = 0; j < poolSize; j++) {
              if (j === i) continue;
              const other = slots[j];
              if (
                (other.state === 'collecting' || other.state === 'sliding') &&
                other.pos.distanceTo(s.pos) < 0.14
              ) {
                other.mass = Math.min(1.65, other.mass + s.mass * 0.55);
                other.springVel -= 0.18;
                s.state = 'waiting';
                s.timer = 1.6 + Math.random() * 1.4;
                s.mesh.visible = false;
                break;
              }
            }
          }
        } else if (s.state === 'collecting') {
          // Swell slightly & weigh down the surface
          s.timer -= dt;
          s.mass = Math.min(1.5, s.mass + dt * 0.18);
          s.springDisp -= 0.018 * s.mass * dt;
          s.springPos.copy(anchor.pos);

          s.mesh.visible = true;
          s.mesh.position.copy(anchor.pos);
          s.mesh.position.y += s.springDisp * s.springFlex;
          const r = 0.85 * s.mass;
          s.mesh.scale.set(r, r * 0.85, r);
          s.mesh.material.opacity = 0.9;

          if (s.timer <= 0) {
            s.state = 'sliding';
            s.slideT = 0;
          }
        } else if (s.state === 'sliding') {
          // Slide along petal/leaf slope toward the edge/tip
          s.slideT += dt * (0.75 + s.mass * 0.35);
          const eased = s.slideT * s.slideT;
          s.pos.lerpVectors(anchor.pos, anchor.tipPos, Math.min(1, eased));
          s.springPos.copy(s.pos);
          s.springDisp -= 0.022 * s.mass * dt;

          s.mesh.visible = true;
          s.mesh.position.copy(s.pos);
          s.mesh.position.y += s.springDisp * s.springFlex;
          const r = 0.82 * s.mass;
          s.mesh.scale.set(r * 0.9, r * 1.15, r * 0.9);

          if (s.slideT >= 1.0) {
            // Reached the edge: detach into freefall & release petal weight
            s.state = 'edge_fall';
            s.vel.copy(anchor.slideDir).multiplyScalar(0.18);
            s.vel.y = -0.15;
            s.springVel += 0.16; // gentle upward rebound
          }
        } else if (s.state === 'edge_fall') {
          s.vel.y -= gravity * dt;
          s.pos.addScaledVector(s.vel, dt);

          if (s.pos.y <= 0.02) {
            s.mesh.visible = false;
            s.state = 'waiting';
            s.timer = 1.4 + Math.random() * 2.0;
          } else {
            s.mesh.visible = true;
            s.mesh.position.copy(s.pos);
            s.mesh.scale.set(0.68 * s.mass, 1.55 * s.mass, 0.68 * s.mass);
            s.mesh.material.opacity = 0.88 * Math.min(1, (s.pos.y - 0.02) * 3.5);
          }
        }

        // 3. Push spring deformation to shader uniforms
        if (uniforms && uniforms.uImpactPos && uniforms.uImpactState) {
          const isActive = Math.abs(s.springDisp) > 0.0004 || Math.abs(s.springVel) > 0.001;
          const shake = Math.sin(time * 16.0 + s.shakePhase) * s.springVel * 0.14;
          uniforms.uImpactPos.value[i].set(
            s.springPos.x,
            s.springPos.y,
            s.springPos.z,
            s.springRadius
          );
          uniforms.uImpactState.value[i].set(
            THREE.MathUtils.clamp(s.springDisp, -0.14, 0.06),
            shake,
            s.springFlex,
            isActive ? 1.0 : 0.0
          );
        }
      }
    },
  };
}
