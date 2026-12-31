// time-machine.js – fixed time-machine installation and hyperspeed streaks.
//
// The machine is a permanent landmark built from the same primitive style as
// the rest of the world. It also owns the camera-attached streak field used by
// the season transition, so main.js only starts and stops the effect.

import * as THREE from 'three';

export const TIME_MACHINE_TRIGGER_RADIUS = 6;
export const TIME_MACHINE_ARM_DISTANCE = 10;

const STREAK_COUNT = 300;
const STREAK_NEAR_Z = -3;
const STREAK_FAR_Z = -92;

// Seconds for the off→on (and on→off) visual ease. Kept well under one second
// so the machine looks fully active by the time the completion dialog is read.
const STATE_EASE_SECONDS = 0.8;
// Time constant for settling the ring back to a full turn when switched off.
const RING_SETTLE_TAU = 0.12;
// Below this distance to a full turn the ring snaps to exactly 0 (flat).
const RING_SNAP_RAD = 0.01;
const TAU = Math.PI * 2;

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'rgba(210, 246, 255, 1)');
  gradient.addColorStop(0.28, 'rgba(120, 220, 255, 0.75)');
  gradient.addColorStop(0.62, 'rgba(60, 160, 255, 0.22)');
  gradient.addColorStop(1, 'rgba(40, 120, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Finds a dry spot ~6 m from spawn, preferring the +X side. */
function findMachineSpot(world) {
  const spawn = world.spawn;
  const offsets = [
    [6, 0],
    [0, 6],
    [-6, 0],
    [0, -6],
  ];
  // Sample a full ring so the machine still fits when +X is over water.
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    offsets.push([Math.cos(angle) * 6, Math.sin(angle) * 6]);
  }

  for (const [dx, dz] of offsets) {
    const x = spawn.x + dx;
    const z = spawn.z + dz;
    const height = world.heightAt(x, z);
    if (height < world.waterLevel + 1.2) continue;
    if (world.riverDistance(x, z) < 12) continue;
    return { x, z, y: height };
  }

  // Fallback: the spawn point itself is guaranteed to be dry land.
  const x = spawn.x + 6;
  const z = spawn.z;
  return { x, z, y: world.heightAt(x, z) };
}

export function createTimeMachine(scene, world) {
  const spot = findMachineSpot(world);

  const group = new THREE.Group();
  group.name = 'time-machine';
  group.position.set(spot.x, spot.y, spot.z);
  // Face the spawn point, so the "entrance" looks toward the player.
  group.rotation.y = Math.atan2(world.spawn.x - spot.x, world.spawn.z - spot.z);

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x3b4a63,
    roughness: 0.62,
    metalness: 0.35,
    flatShading: true,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x7fd8ff,
    emissive: 0x1d6f9a,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.4,
    flatShading: true,
  });
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: 0xe6fbff,
    emissive: 0x65d4ff,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
    flatShading: true,
  });

  // Sample the terrain under the whole pedestal footprint. The pedestal is
  // extended downward past the lowest sampled point, so it stays rooted on a
  // slope instead of hanging in the air. The group origin (and machine top)
  // stays at the spawn-side ground height.
  const footprintRadius = 2.15;
  let terrainMin = world.heightAt(spot.x, spot.z);
  let terrainMax = terrainMin;
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    for (const radius of [footprintRadius * 0.5, footprintRadius]) {
      const height = world.heightAt(
        spot.x + Math.cos(angle) * radius,
        spot.z + Math.sin(angle) * radius,
      );
      terrainMin = Math.min(terrainMin, height);
      terrainMax = Math.max(terrainMax, height);
    }
  }

  const baseTopLocal = 0.5;
  const baseBottomLocal = terrainMin - spot.y - 0.25;
  const baseHeight = baseTopLocal - baseBottomLocal;
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 2.15, baseHeight, 12),
    bodyMaterial,
  );
  base.position.y = (baseTopLocal + baseBottomLocal) / 2;

  const booth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 2.4, 10), bodyMaterial);
  booth.position.y = 1.7;

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.13, 8, 28), trimMaterial);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 3.0;

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), coreMaterial);
  orb.position.y = 3.0;

  const antenna = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 8), trimMaterial);
  antenna.position.y = 3.95;

  const glowTexture = makeGlowTexture();
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const glow = new THREE.Sprite(glowMaterial);
  glow.scale.setScalar(6.5);
  glow.position.y = 2.2;

  // The machine starts switched off: the glow is hidden and the ring lies flat.
  glowMaterial.opacity = 0;
  glow.visible = false;

  group.add(base, booth, ring, orb, antenna, glow);
  scene.add(group);

  // Solid landmark: the player cannot walk through the machine.
  world.obstacles.push({ x: spot.x, z: spot.z, r: 2.2 });

  let streaks = null;
  let streakSpeeds = null;
  let lastElapsed = 0;
  // Machine state: `machineOn` flips immediately, `visualMix` eases the visuals.
  let machineOn = false;
  let visualMix = 0;
  let ringAngle = 0;

  function startHyperspeed(camera) {
    if (streaks || !camera) return;
    const positions = new Float32Array(STREAK_COUNT * 2 * 3);
    streakSpeeds = new Float32Array(STREAK_COUNT);

    for (let i = 0; i < STREAK_COUNT; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.5 + Math.random() * 17;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.72;
      const z = STREAK_NEAR_Z - Math.random() * (STREAK_NEAR_Z - STREAK_FAR_Z);
      const length = 1.5 + Math.random() * 7;
      const index = i * 6;
      positions[index] = x;
      positions[index + 1] = y;
      positions[index + 2] = z;
      positions[index + 3] = x;
      positions[index + 4] = y;
      positions[index + 5] = z + length;
      streakSpeeds[i] = 30 + Math.random() * 70;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xcdeaff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });

    streaks = new THREE.LineSegments(geometry, material);
    streaks.name = 'hyperspeed-streaks';
    streaks.frustumCulled = false;
    streaks.renderOrder = 1000;
    camera.add(streaks);
    lastElapsed = 0;
  }

  function stopHyperspeed() {
    if (!streaks) return;
    streaks.removeFromParent();
    streaks.geometry.dispose();
    streaks.material.dispose();
    streaks = null;
    streakSpeeds = null;
    lastElapsed = 0;
  }

  function setOn(on) {
    // Idempotent: switching to the state the machine already has does nothing.
    if (machineOn === Boolean(on)) return;
    machineOn = Boolean(on);
  }

  function update(elapsed, camera) {
    // One delta per frame, shared by the machine visuals and the streaks.
    const dt = lastElapsed === 0 ? 0 : Math.min(0.05, Math.max(0, elapsed - lastElapsed));
    lastElapsed = elapsed;

    // Ease the visual mix towards the target state (~0.8 s, hard limit 1 s).
    const targetMix = machineOn ? 1 : 0;
    const mixStep = dt / STATE_EASE_SECONDS;
    if (visualMix < targetMix) visualMix = Math.min(targetMix, visualMix + mixStep);
    else if (visualMix > targetMix) visualMix = Math.max(targetMix, visualMix - mixStep);

    // On: pulsing glow, spinning ring and orb pulse. Off: no glow, flat ring.
    glowMaterial.opacity = visualMix * (0.65 + Math.sin(elapsed * 2.2) * 0.18);
    glow.visible = visualMix > 0.01;
    orb.scale.setScalar(1 + Math.sin(elapsed * 3) * 0.08 * visualMix);

    if (machineOn) {
      // The angle accumulates from the flat rest pose, so the ring visibly
      // rises out of the off state instead of jumping to a time-based angle.
      ringAngle += dt * 0.8 * visualMix;
    } else if (visualMix > 0 || ringAngle !== 0) {
      // Settle onto the nearest full turn, then hold exactly 0 (flat).
      const restAngle = Math.round(ringAngle / TAU) * TAU;
      ringAngle += (restAngle - ringAngle) * (1 - Math.exp(-dt / RING_SETTLE_TAU));
      if (Math.abs(ringAngle - restAngle) < RING_SNAP_RAD) ringAngle = 0;
    }
    ring.rotation.y = ringAngle;

    if (!streaks || !streakSpeeds) return;
    if (dt <= 0) return;

    const position = streaks.geometry.attributes.position;
    for (let i = 0; i < STREAK_COUNT; i += 1) {
      const index = i * 6;
      const speed = streakSpeeds[i] * dt;
      position.array[index + 2] += speed;
      position.array[index + 5] += speed;
      // Recycle a streak once its leading end passes the camera.
      if (position.array[index + 5] > STREAK_NEAR_Z + 2) {
        const backZ = STREAK_FAR_Z - Math.random() * 20;
        const length = position.array[index + 5] - position.array[index + 2];
        position.array[index + 2] = backZ;
        position.array[index + 5] = backZ + length;
      }
    }
    position.needsUpdate = true;

    // The streaks live in camera space, so no world transform is needed.
    if (camera) {
      // Keep them attached even if the camera object was re-parented elsewhere.
      if (streaks.parent !== camera) camera.add(streaks);
    }
  }

  return {
    group,
    position: group.position,
    triggerRadius: TIME_MACHINE_TRIGGER_RADIUS,
    grounding: {
      groupY: spot.y,
      terrainMin,
      terrainMax,
      pedestalBottomY: spot.y + baseBottomLocal,
      footprintRadius,
    },
    update,
    setOn,
    get isOn() {
      return machineOn;
    },
    // Exposed for the verification hook and future inspectors.
    parts: { ring, glow },
    startHyperspeed,
    stopHyperspeed,
  };
}
