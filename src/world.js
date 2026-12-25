// world.js – terreng, bekk, himmel, lys og vegetasjon.
// Alt genereres prosedyrisk med deterministisk støy, slik at verden er lik hver gang.

import * as THREE from 'three';

export const WORLD_SIZE = 420;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WATER_LEVEL = 0.4;
export const WALK_LIMIT = WORLD_HALF - 16;

const RIVER_WIDTH = 8.5;
const RIVER_BED = WATER_LEVEL - 2.2;
const TERRAIN_SEGMENTS = 180;

// Solretning (peker fra verden og opp mot sola).
const SUN_DIRECTION = new THREE.Vector3(0.42, 0.6, 0.34).normalize();
const FOG_COLOR = 0xd2e7f7;
const SKY_TOP = new THREE.Color(0x3f8fd6);
const SKY_BOTTOM = new THREE.Color(FOG_COLOR);

const GRASS_A = new THREE.Color(0x6cad49);
const GRASS_B = new THREE.Color(0x93c95a);
const GRASS_DARK = new THREE.Color(0x4f8f3f);
const SAND = new THREE.Color(0xcdb887);
const ROCK = new THREE.Color(0x8a8d7c);
const MUD = new THREE.Color(0x6d7f5a);

/* ------------------------------------------------------------------ */
/* Hjelpere                                                            */
/* ------------------------------------------------------------------ */

/** Liten deterministisk PRNG (mulberry32). Returnerer tall i [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz;
}

function fbm(x, z, octaves = 4) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/* ------------------------------------------------------------------ */
/* Terreng                                                             */
/* ------------------------------------------------------------------ */

/** Breddeposisjon (x) til bekken ved en gitt z. */
export function riverCenterX(z) {
  return (
    Math.sin(z * 0.017) * 36 +
    Math.sin(z * 0.0065 + 1.3) * 16 +
    Math.sin(z * 0.051 + 0.7) * 3
  );
}

/** Terrengets høyde i punktet (x, z). Brukes av både mesh, spillere og karakterer. */
export function terrainHeightAt(x, z) {
  const r = Math.hypot(x, z) / WORLD_HALF;
  const rim = Math.pow(smoothstep(0.7, 1.04, r), 1.5) * 16;
  const hills = (fbm(x * 0.0085, z * 0.0085, 4) - 0.5) * 12;
  const bumps = (fbm(x * 0.035 + 31.4, z * 0.035 - 17.2, 3) - 0.5) * 2.4;
  let h = 6.2 + hills + bumps + rim;

  // Grav ut en bekk langs elvelinjen.
  const d = Math.abs(x - riverCenterX(z));
  const w = RIVER_WIDTH * (0.9 + 0.4 * valueNoise(z * 0.02, 7.7));
  const carve = Math.exp(-(d * d) / (2 * w * w));
  h += (RIVER_BED - h) * Math.min(1, carve * 1.1);
  return h;
}

/** Finner et trygt startpunkt nær midten, på land og et stykke fra bekken. */
export function findSpawnPoint() {
  for (let radius = 0; radius <= 80; radius += 4) {
    const steps = Math.max(1, Math.round(radius * 0.5) + 1);
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const h = terrainHeightAt(x, z);
      if (h > WATER_LEVEL + 2.5 && Math.abs(x - riverCenterX(z)) > 24) {
        return new THREE.Vector3(x, h, z);
      }
    }
  }
  return new THREE.Vector3(-40, terrainHeightAt(-40, 0), 0);
}

/* ------------------------------------------------------------------ */
/* Bygging                                                             */
/* ------------------------------------------------------------------ */

export function createWorld(scene) {
  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);

  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.Fog(FOG_COLOR, 90, 320);

  const spawn = findSpawnPoint();
  const obstacles = [];

  buildLights(scene);
  const sky = buildSky(group);
  const sun = buildSun(group);
  const water = buildWater(group);
  buildTerrain(group);
  buildTrees(group, spawn, obstacles);
  buildRocks(group, spawn, obstacles);
  const clouds = buildClouds(group);

  return {
    spawn,
    waterLevel: WATER_LEVEL,
    walkLimit: WALK_LIMIT,
    worldHalf: WORLD_HALF,
    obstacles,
    heightAt: terrainHeightAt,
    riverDistance: (x, z) => Math.abs(x - riverCenterX(z)),

    update(elapsed, dt, camera) {
      // Vannet «puster» litt, og skyene driver sakte forbi.
      water.position.y = WATER_LEVEL + Math.sin(elapsed * 0.9) * 0.025;
      for (const cloud of clouds) {
        cloud.position.x += cloud.userData.speed * dt;
        if (cloud.position.x > WORLD_HALF + 40) cloud.position.x = -WORLD_HALF - 40;
      }
      if (camera) {
        sky.position.copy(camera.position);
        sun.position.copy(camera.position).addScaledVector(SUN_DIRECTION, 640);
      }
    },
  };
}

function buildLights(scene) {
  const hemi = new THREE.HemisphereLight(0xe4f4ff, 0x5d7b47, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4d8, 1.75);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(140);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xbcd9ff, 0.35);
  fill.position.set(-80, 50, -70);
  scene.add(fill);
}

function buildSky(parent) {
  const geometry = new THREE.SphereGeometry(800, 24, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      topColor: { value: SKY_TOP },
      bottomColor: { value: SKY_BOTTOM },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 1.35 + 0.22, 0.0, 1.0);
        vec3 color = mix(bottomColor, topColor, pow(h, 0.85));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const sky = new THREE.Mesh(geometry, material);
  sky.name = 'sky';
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  parent.add(sky);
  return sky;
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'rgba(255,255,245,1)');
  gradient.addColorStop(0.22, 'rgba(255,249,214,0.9)');
  gradient.addColorStop(0.55, 'rgba(255,241,190,0.28)');
  gradient.addColorStop(1, 'rgba(255,241,190,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildSun(parent) {
  const material = new THREE.SpriteMaterial({
    map: makeGlowTexture(),
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sun = new THREE.Sprite(material);
  sun.scale.setScalar(150);
  sun.name = 'sun';
  sun.renderOrder = -900;
  parent.add(sun);
  return sun;
}

function makeGrassDetailTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // Myke flekker + fint korn, holdt lyst slik at det bare gir tekstur.
      const patches = fbm(x * 0.055, y * 0.055, 3);
      const grain = hash2(x, y);
      const shade = 0.84 + patches * 0.16 + (grain - 0.5) * 0.06;
      const value = Math.round(Math.min(255, Math.max(0, shade * 255)));
      const i = (y * size + x) * 4;
      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.repeat.set(56, 56);
  texture.anisotropy = 4;
  return texture;
}

function buildTerrain(parent) {
  const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  geometry.rotateX(-Math.PI / 2);

  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, terrainHeightAt(x, z));
  }
  geometry.computeVertexNormals();

  // Farger per vertex: gress, sand ved vannkanten, fjell på bratte partier.
  const normal = geometry.attributes.normal;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const normalY = normal.getY(i);

    const patch = valueNoise(x * 0.09 + 11, z * 0.09 - 5);
    color.copy(GRASS_A).lerp(GRASS_B, patch);
    color.lerp(GRASS_DARK, smoothstep(0.15, 0.6, valueNoise(x * 0.03, z * 0.03 + 40)) * 0.35);

    const shore = 1 - smoothstep(WATER_LEVEL + 0.5, WATER_LEVEL + 2.6, y);
    color.lerp(SAND, shore * 0.8);

    const steep = 1 - smoothstep(0.62, 0.88, normalY);
    color.lerp(ROCK, Math.min(1, steep + smoothstep(13, 22, y)) * 0.75);

    if (y < WATER_LEVEL) color.lerp(MUD, 0.55);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: makeGrassDetailTexture(),
    roughness: 0.96,
    metalness: 0,
  });

  const terrain = new THREE.Mesh(geometry, material);
  terrain.name = 'terrain';
  parent.add(terrain);
  return terrain;
}

function buildWater(parent) {
  const geometry = new THREE.PlaneGeometry(WORLD_SIZE + 2, WORLD_SIZE + 2);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    color: 0x4a9fd0,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.84,
  });

  const water = new THREE.Mesh(geometry, material);
  water.name = 'water';
  water.position.y = WATER_LEVEL;
  parent.add(water);
  return water;
}

function createContactShadow() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 4, half, half, half);
  gradient.addColorStop(0, 'rgba(18, 32, 20, 0.5)');
  gradient.addColorStop(0.6, 'rgba(18, 32, 20, 0.2)');
  gradient.addColorStop(1, 'rgba(18, 32, 20, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const geometry = new THREE.CircleGeometry(1, 24);
  geometry.rotateX(-Math.PI / 2);
  return { geometry, material };
}

function buildTrees(parent, spawn, obstacles) {
  const trunkGeometry = new THREE.CylinderGeometry(0.26, 0.44, 3, 6);
  trunkGeometry.translate(0, 1.5, 0);
  const coneGeometryA = new THREE.ConeGeometry(2.4, 3.4, 8);
  const coneGeometryB = new THREE.ConeGeometry(1.8, 3, 8);

  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 1, flatShading: true });
  const leafMaterials = [0x3f7d3a, 0x4a8c3f, 0x347033].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
  );

  const shadow = createContactShadow();
  const random = mulberry32(20240419);
  const placed = [];
  let guard = 0;

  while (placed.length < 62 && guard < 6000) {
    guard += 1;
    const angle = random() * Math.PI * 2;
    const radius = 18 + Math.sqrt(random()) * (WORLD_HALF - 30);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = terrainHeightAt(x, z);

    if (height < WATER_LEVEL + 1) continue;
    if (Math.abs(x - riverCenterX(z)) < 12) continue;
    if (Math.hypot(x - spawn.x, z - spawn.z) < 16) continue;
    if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 49)) continue;

    const scale = 0.85 + random() * 0.8;
    const tree = new THREE.Group();
    tree.position.set(x, height, z);
    tree.rotation.y = random() * Math.PI * 2;
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    tree.add(trunk);

    const leafMaterial = leafMaterials[Math.floor(random() * leafMaterials.length)];
    const lower = new THREE.Mesh(coneGeometryA, leafMaterial);
    lower.position.y = 4.6;
    lower.rotation.y = random() * Math.PI;
    tree.add(lower);

    const upper = new THREE.Mesh(coneGeometryB, leafMaterial);
    upper.position.y = 6.2;
    upper.rotation.y = random() * Math.PI;
    tree.add(upper);

    const ground = new THREE.Mesh(shadow.geometry, shadow.material);
    ground.scale.setScalar(2.1);
    ground.position.y = 0.04;
    tree.add(ground);

    parent.add(tree);
    placed.push({ x, z });
    obstacles.push({ x, z, r: 1 * scale });
  }
}

function buildRocks(parent, spawn, obstacles) {
  const geometry = new THREE.DodecahedronGeometry(1, 0);
  const materials = [0x9aa096, 0x868d84, 0xa8ad9f].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }),
  );
  const shadow = createContactShadow();
  const random = mulberry32(424242);

  for (let i = 0; i < 16; i += 1) {
    let x = 0;
    let z = 0;
    let height = 0;
    let ok = false;

    for (let attempt = 0; attempt < 200; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 20 + Math.sqrt(random()) * (WORLD_HALF - 36);
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      height = terrainHeightAt(x, z);
      ok =
        height > WATER_LEVEL + 1.2 &&
        Math.abs(x - riverCenterX(z)) > 12 &&
        Math.hypot(x - spawn.x, z - spawn.z) > 12;
      if (ok) break;
    }
    if (!ok) continue;

    const scale = 0.7 + random() * 1.5;
    const rock = new THREE.Mesh(geometry, materials[Math.floor(random() * materials.length)]);
    rock.position.set(x, height + 0.35 * scale, z);
    rock.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    rock.scale.set(scale, scale * 0.7, scale * 0.9);
    parent.add(rock);

    const ground = new THREE.Mesh(shadow.geometry, shadow.material);
    ground.position.set(x, height + 0.04, z);
    ground.scale.setScalar(scale * 1.4);
    parent.add(ground);

    obstacles.push({ x, z, r: scale * 1.1 });
  }
}

function buildClouds(parent) {
  const geometry = new THREE.SphereGeometry(1, 7, 5);
  const material = new THREE.MeshBasicMaterial({
    color: 0xfafdff,
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  });
  const random = mulberry32(777);
  const clouds = [];

  for (let i = 0; i < 9; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(random() * 3);

    for (let p = 0; p < puffs; p += 1) {
      const puff = new THREE.Mesh(geometry, material);
      puff.position.set((random() - 0.5) * 14, (random() - 0.5) * 2, (random() - 0.5) * 9);
      const size = 5 + random() * 5;
      puff.scale.set(size, size * 0.55, size * 0.8);
      cloud.add(puff);
    }

    cloud.position.set((random() - 0.5) * 420, 58 + random() * 22, (random() - 0.5) * 420);
    cloud.userData.speed = 0.8 + random() * 0.9;
    parent.add(cloud);
    clouds.push(cloud);
  }

  return clouds;
}
