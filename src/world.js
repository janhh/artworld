// world.js – terreng, bekk, himmel, lys og vegetasjon.
// Alt genereres prosedyrisk med deterministisk støy, slik at verden er lik hver gang.

import * as THREE from 'three';
import { DEFAULT_SEASON, getSeason } from './seasons.js';

export const WORLD_SIZE = 420;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WATER_LEVEL = 0.4;
export const WALK_LIMIT = WORLD_HALF - 16;

const RIVER_WIDTH = 8.5;
const RIVER_BED = WATER_LEVEL - 2.2;
const TERRAIN_SEGMENTS = 180;

// All trees are currently pines. The kind is stored on every tree object so
// future tree types can be told apart (and styled separately) later.
const TREE_KIND_PINE = 'pine';

// Shared tint source for the seasonal waterfall/flow colours.
const WHITE = new THREE.Color(0xffffff);

// River ends. The river is fed by a rock massif with a waterfall at the +Z end
// (behind spawn) and drains over the map edge as a waterfall at the -Z end
// (ahead of spawn). Swapping the two ends only means flipping these signs and
// the z ranges below; the terrain, the river course and spawn stay untouched.
const SOURCE_Z_SIGN = 1;
const OUTFLOW_Z_SIGN = -1;
// Cliff face and landing point of the source waterfall. The walk limit is a
// circle with radius 194, so the whole massif sits comfortably out of reach.
const SOURCE_CLIFF_Z = 201;
const SOURCE_FALLS_Z = 197.5;
const SOURCE_FALLS_TOP = WATER_LEVEL + 8.6; // well over 6 m above the water
// The outflow ribbon hangs at the outer rim of the water plane (~|z| 210.8),
// so the river visibly drops off the edge of the map.
const OUTFLOW_FALLS_Z = WORLD_HALF + 0.8;
const OUTFLOW_FALLS_BOTTOM = WATER_LEVEL - 7;
// Source massif (Revision 2): one procedural flat-shaded cliff strip closes the
// valley at the river head, with a notch the waterfall emerges from.
const CLIFF_HALF_WIDTH = 36;
const CLIFF_COLUMN_STEP = 3;
const CLIFF_Z_ROWS = [197.6, 199.2, 201, 203, 206];
const NOTCH_HALF = 3.2; // half-width of the waterfall notch in the cliff face
const NOTCH_SILL_Y = SOURCE_FALLS_TOP; // water pours over this lip
const CLIFF_COLLIDER_Z = 198.6;
const CLIFF_COLLIDER_RADIUS = 3.5;
const CLIFF_COLLIDER_OFFSETS = [-32, -25, -18, -11, 11, 18, 25, 32];
// Distant backdrop ridges beyond the map edge (no colliders).
// Revision 4: bigger peaks, pushed much further behind the cliff with wide
// spacing so the layers give real parallax depth when the player moves.
const RIDGE_SPECS = [
  { z: 252, peak: 48, peakX: -70 },
  { z: 300, peak: 62, peakX: 25 },
  { z: 352, peak: 78, peakX: -15 },
];
const RIDGE_HALF_WIDTH = 240;
const RIDGE_COLUMN_STEP = 8;
// Farther layers sit closer to the fog colour (they are not fogged per-pixel, see
// buildRiverEnds: fog is disabled so autumn/winter fog cannot swallow them).
// Revision 5: darker in front, medium in the middle, lightest at the back, so the
// three layers separate clearly against each other in every season.
const RIDGE_FADE = [0.22, 0.48, 0.74];
// Flow strip: streaks laid over the river from the source towards the outflow.
const FLOW_Z_SOURCE = WORLD_HALF - 14;
const FLOW_Z_OUTFLOW = -WORLD_HALF + 3;
const FLOW_SEGMENTS = 96;
const FLOW_MIN_HALF_WIDTH = 1.5;
const FLOW_WIDTH_FRACTION = 0.9; // of the locally wetted river width
const FLOW_SPEED = 0.25; // texture units per second (halved in revision 3)
const FALLS_SPEED = 0.55; // texture units per second, keeps the round 1 look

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

export function createWorld(scene, initialSeason = getSeason(DEFAULT_SEASON)) {
  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);

  // Colours are filled in by applySeason() before the first frame is rendered.
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 90, 320);

  const spawn = findSpawnPoint();
  const obstacles = [];

  const { hemi, sun: sunLight, fill: fillLight } = buildLights(scene);
  const sky = buildSky(group);
  const sunSprite = buildSun(group);
  const water = buildWater(group);
  const terrain = buildTerrain(group);
  const { trunkMaterial, leafMaterials } = buildTrees(group, spawn, obstacles);
  buildRocks(group, spawn, obstacles);
  const river = buildRiverEnds(group, obstacles);
  const { clouds, material: cloudMaterial } = buildClouds(group);

  const sunDirection = new THREE.Vector3(0, 1, 0);
  // Filled in by applySeason() (winter freezes the flowing water).
  let frozen = false;

  /** Restyles the existing scene in place; no geometry is rebuilt. */
  function applySeason(season) {
    paintTerrain(terrain.geometry, season.terrain);

    water.material.color.set(season.water.color);
    water.material.opacity = season.water.opacity;
    water.material.roughness = season.water.roughness;
    water.material.metalness = season.water.metalness;

    sky.material.uniforms.topColor.value.set(season.sky.top);
    sky.material.uniforms.bottomColor.value.set(season.sky.bottom);

    scene.fog.color.set(season.fog.color);
    scene.fog.near = season.fog.near;
    scene.fog.far = season.fog.far;
    scene.background.set(season.fog.color);

    hemi.color.set(season.light.hemiSky);
    hemi.groundColor.set(season.light.hemiGround);
    hemi.intensity = season.light.hemiIntensity;

    sunLight.color.set(season.light.sunColor);
    sunLight.intensity = season.light.sunIntensity;
    sunDirection.set(...season.light.sunDirection).normalize();
    sunLight.position.copy(sunDirection).multiplyScalar(140);

    sunSprite.material.color.set(season.light.sunSpriteColor);

    trunkMaterial.color.set(season.trees.trunk);
    leafMaterials.forEach((material, index) => {
      material.color.set(season.trees.leaves[index] ?? season.trees.leaves[0]);
    });

    cloudMaterial.color.set(season.clouds.color);

    // Flowing water (river ends, flow strip, foam) is still in winter: hide the
    // motion layer and recolour the ribbons so snow/ice reads as frozen water.
    frozen = season.water.frozen === true;
    const waterColor = new THREE.Color(season.water.color);
    river.fallsMaterial.color.copy(waterColor).lerp(WHITE, 0.55);
    river.fallsMaterial.opacity = Math.min(0.95, season.water.opacity + 0.06);
    river.flowMaterial.color.copy(waterColor).lerp(WHITE, 0.7);
    river.flow.visible = !frozen;
    for (const mesh of river.foamMeshes) mesh.visible = !frozen;

    // The cliff is repainted with the terrain's grass/rock rule (snow on the
    // tops in winter); the backdrop ridges fade towards the season fog colour.
    paintTerrain(river.cliff.geometry, season.terrain);
    paintRiverHead(river.cliff.geometry, river.centreX, waterColor);
    const ridgeRock = new THREE.Color(season.terrain.rock);
    const fogColor = new THREE.Color(season.fog.color);
    river.ridgeMaterials.forEach((material, index) => {
      material.color.copy(ridgeRock).lerp(fogColor, RIDGE_FADE[index] ?? RIDGE_FADE[0]);
    });
  }

  applySeason(initialSeason);

  return {
    group,
    spawn,
    waterLevel: WATER_LEVEL,
    walkLimit: WALK_LIMIT,
    worldHalf: WORLD_HALF,
    obstacles,
    heightAt: terrainHeightAt,
    riverDistance: (x, z) => Math.abs(x - riverCenterX(z)),
    riverEnds: river.riverEnds,
    sourceOpening: river.sourceOpening,
    // The outdoor lights are dimmed while the player is inside the secret cave
    // (F013) and restored on exit.
    lights: { hemi, sun: sunLight, fill: fillLight },
    applySeason,
    // True while the season freezes water; read by the harness and any code
    // that wants to know whether the flow animation is running.
    get frozen() {
      return frozen;
    },

    update(elapsed, dt, camera) {
      // Vannet «puster» litt, og skyene driver sakte forbi.
      if (frozen) {
        // Still, level water under the ice: no bob and no texture scrolling.
        water.position.y = WATER_LEVEL;
      } else {
        water.position.y = WATER_LEVEL + Math.sin(elapsed * 0.9) * 0.025;
        // Ribbons scroll downwards; the strip scrolls from the source (+z)
        // towards the outflow (-z). See buildFlowStrip() for the UV mapping.
        river.fallsTexture.offset.y = (river.fallsTexture.offset.y + dt * FALLS_SPEED) % 1;
        river.flowTexture.offset.y = (river.flowTexture.offset.y + dt * FLOW_SPEED) % 1;
      }
      for (const cloud of clouds) {
        cloud.position.x += cloud.userData.speed * dt;
        if (cloud.position.x > WORLD_HALF + 40) cloud.position.x = -WORLD_HALF - 40;
      }
      if (camera) {
        sky.position.copy(camera.position);
        sunSprite.position.copy(camera.position).addScaledVector(sunDirection, 640);
      }
    },
  };
}

function buildLights(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(60, 80, 45);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xbcd9ff, 0.35);
  fill.position.set(-80, 50, -70);
  scene.add(fill);

  return { hemi, sun, fill };
}

function buildSky(parent) {
  const geometry = new THREE.SphereGeometry(800, 24, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0xffffff) },
      bottomColor: { value: new THREE.Color(0xffffff) },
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
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(position.count * 3), 3));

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

/**
 * Recomputes the terrain vertex colours from a seasonal palette: grass/snow,
 * sand or ice at the shore, rock on steep or high ground, and mud underwater.
 */
function paintTerrain(geometry, palette) {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const colorAttribute = geometry.attributes.color;
  if (!position || !normal || !colorAttribute) return;

  const grassA = new THREE.Color(palette.grassA);
  const grassB = new THREE.Color(palette.grassB);
  const grassDark = new THREE.Color(palette.grassDark);
  const sand = new THREE.Color(palette.sand);
  const rock = new THREE.Color(palette.rock);
  const mud = new THREE.Color(palette.mud);

  const color = new THREE.Color();
  const colors = colorAttribute.array;

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const normalY = normal.getY(i);

    const patch = valueNoise(x * 0.09 + 11, z * 0.09 - 5);
    color.copy(grassA).lerp(grassB, patch);
    color.lerp(grassDark, smoothstep(0.15, 0.6, valueNoise(x * 0.03, z * 0.03 + 40)) * 0.35);

    const shore = 1 - smoothstep(WATER_LEVEL + 0.5, WATER_LEVEL + 2.6, y);
    color.lerp(sand, shore * 0.8);

    const steep = 1 - smoothstep(0.62, 0.88, normalY);
    color.lerp(rock, Math.min(1, steep + smoothstep(13, 22, y)) * 0.75);

    if (y < WATER_LEVEL) color.lerp(mud, 0.55);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  colorAttribute.needsUpdate = true;
}

/**
 * Paints the waterfall notch (sill lip, side walls and the rock directly behind
 * and above the ribbon top) with a wet, water-tinted rock colour, so the river
 * reads as pouring out of the notch. Runs after paintTerrain(), which must not
 * colour this spot greens.
 */
function paintRiverHead(geometry, centreX, waterColor) {
  const position = geometry.attributes.position;
  const colorAttribute = geometry.attributes.color;
  if (!position || !colorAttribute) return;

  const wetRock = new THREE.Color(0x2a3634);
  const wet = waterColor.clone().lerp(wetRock, 0.5);
  const colors = colorAttribute.array;

  for (let i = 0; i < position.count; i += 1) {
    if (Math.abs(position.getX(i) - centreX) > NOTCH_HALF + 0.9) continue;
    if (position.getY(i) < WATER_LEVEL) continue;
    // Only the spring and the wall directly behind/above the ribbon top; the
    // upper cleft stays rock so the notch reads as a cleft, not a blue door.
    if (position.getY(i) > NOTCH_SILL_Y + 4.5) continue;
    colors[i * 3] = wet.r;
    colors[i * 3 + 1] = wet.g;
    colors[i * 3 + 2] = wet.b;
  }
  colorAttribute.needsUpdate = true;
}

function buildWater(parent) {
  const geometry = new THREE.PlaneGeometry(WORLD_SIZE + 2, WORLD_SIZE + 2);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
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
    tree.name = `tree-${TREE_KIND_PINE}-${placed.length}`;
    tree.userData.kind = TREE_KIND_PINE;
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

  // Shared materials, restyled by applySeason().
  return { trunkMaterial, leafMaterials };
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

/* ------------------------------------------------------------------ */
/* River ends: source massif, source waterfall and outflow waterfall    */
/* ------------------------------------------------------------------ */

/**
 * White streaks on a transparent canvas, used by the waterfall ribbons and the
 * flow strip. Only CanvasTextures are used, so no extra network resources load.
 * `seed` keeps the pattern deterministic; `alphaScale` softens the streaks.
 */
export function makeStreakTexture(seed, repeatX, repeatY, alphaScale = 1) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  for (let i = 0; i < 44; i += 1) {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * size);
    const height = 10 + Math.floor(random() * 34);
    const width = 1 + Math.floor(random() * 3);
    const alpha = (0.18 + random() * 0.4) * alphaScale;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    // Drawn twice so streaks wrap cleanly across the texture edge.
    ctx.fillRect(x, y, width, height);
    ctx.fillRect(x, y - size, width, height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

/** Soft radial alpha disc used by the foam, so its rim fades out. */
export function makeFoamTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, half * 0.15, half, half, half);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  gradient.addColorStop(0.55, 'rgba(240, 250, 255, 0.45)');
  gradient.addColorStop(1, 'rgba(235, 248, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A vertical waterfall ribbon spanning bottomY..topY; the caller places it. */
function buildRibbon(width, bottomY, topY, material) {
  const height = topY - bottomY;
  const geometry = new THREE.PlaneGeometry(width, height, 1, 4);
  // Bounding box is needed by the browser harness for the height checks.
  geometry.computeBoundingBox();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = (topY + bottomY) / 2;
  mesh.renderOrder = 2;
  return mesh;
}

/** Flat foam disc lying just above the water surface. */
function buildFoamDisc(radius, material) {
  const geometry = new THREE.CircleGeometry(radius, 20);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Flat-shaded heightfield strip with a vertical front skirt, used by the source
 * cliff and the backdrop ridges. Positions are written in world space (the mesh
 * keeps the identity transform), so flipping SOURCE_Z_SIGN needs no rebuild.
 * `heightAt(dx, row, x, z)` returns the top height; `baseY` closes the front.
 */
function buildStripGeometry({ columns, zValues, centreX, heightAt, baseY }) {
  const positions = [];
  const indices = [];
  const width = columns.length;
  const rows = zValues.length;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < width; c += 1) {
      const x = centreX + columns[c];
      positions.push(x, heightAt(columns[c], r, x, zValues[r]), zValues[r]);
    }
  }
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < width - 1; c += 1) {
      const a = r * width + c;
      indices.push(a, a + width, a + 1, a + 1, a + width, a + width + 1);
    }
  }

  // Vertical front skirt from the front row down to baseY, so no rock floats.
  const skirtStart = positions.length / 3;
  for (let c = 0; c < width; c += 1) {
    const x = centreX + columns[c];
    const top = heightAt(columns[c], 0, x, zValues[0]);
    positions.push(x, top, zValues[0], x, baseY, zValues[0]);
  }
  for (let c = 0; c < width - 1; c += 1) {
    const a = skirtStart + c * 2;
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setIndex(indices);
  // Non-indexed triangles give true flat shading once normals are computed.
  const geometry = indexed.toNonIndexed();
  indexed.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

/** Distance from the river centre to the shore where the terrain leaves water. */
function wettedHalfWidth(centerX, z, maxDistance = 14) {
  const scan = (direction) => {
    for (let d = 0.5; d <= maxDistance; d += 0.5) {
      if (terrainHeightAt(centerX + direction * d, z) >= WATER_LEVEL) return d - 0.5;
    }
    return maxDistance;
  };
  return Math.min(scan(-1), scan(1));
}

/**
 * Streak strip following riverCenterX(z) over the whole river. The strip spans
 * most of the locally wetted river width (measured, never the banks) and its UV
 * v increases towards the source (+z), so an increasing texture offset moves the
 * streaks from the source towards the outflow (-z), the direction the player
 * faces at the start of a game.
 */
function buildFlowStrip(parent) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const span = FLOW_Z_SOURCE - FLOW_Z_OUTFLOW;

  for (let i = 0; i <= FLOW_SEGMENTS; i += 1) {
    const t = i / FLOW_SEGMENTS;
    const z = FLOW_Z_SOURCE - span * t;
    const center = riverCenterX(z);
    const halfWidth = Math.max(
      FLOW_MIN_HALF_WIDTH,
      wettedHalfWidth(center, z) * FLOW_WIDTH_FRACTION,
    );
    positions.push(center - halfWidth, 0, z, center + halfWidth, 0, z);
    const v = (z - FLOW_Z_OUTFLOW) / span;
    uvs.push(0, v, 1, v);
    if (i < FLOW_SEGMENTS) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  // Soft, low-contrast streaks: only an impression of current, not white stripes.
  const texture = makeStreakTexture(8123, 1, 26, 0.55);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: 0xffffff,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const flow = new THREE.Mesh(geometry, material);
  flow.name = 'river-flow';
  flow.position.y = WATER_LEVEL + 0.03;
  flow.renderOrder = 1;
  parent.add(flow);
  return { flow, texture, material };
}

/**
 * Builds the two river ends: a solid cliff massif with a source waterfall behind
 * spawn (+z), backdrop ridges beyond the map edge and an outflow waterfall at the
 * map edge ahead of spawn (-z). The massif registers circle colliders along its
 * foot and around every talus boulder.
 */
function buildRiverEnds(parent, obstacles) {
  const sourceMountain = new THREE.Group();
  sourceMountain.name = 'source-mountain';
  parent.add(sourceMountain);

  // Centre the whole massif on the river centre at the waterfall z, so the notch,
  // the sill lip and the ribbon all share one axis.
  const centreX = riverCenterX(SOURCE_FALLS_Z * SOURCE_Z_SIGN);
  const columns = [];
  for (let dx = -CLIFF_HALF_WIDTH; dx <= CLIFF_HALF_WIDTH; dx += CLIFF_COLUMN_STEP) {
    columns.push(dx);
  }
  const zRows = CLIFF_Z_ROWS.map((z) => z * SOURCE_Z_SIGN);
  const random = mulberry32(31337);
  // Relief: per-column and per-row height jitter plus a per-column front inset,
  // so the face reads as rock instead of a flat dam wall.
  const relief = columns.map(() => CLIFF_Z_ROWS.map(() => (random() - 0.5) * 3.2));
  const columnInset = columns.map((dx) => (Math.abs(dx) <= NOTCH_HALF ? 0 : (random() - 0.5) * 2.6));
  // A stepped face (foot, ledge, crest) instead of one flat wall.
  const stepFactor = [0.55, 0.8, 1, 1.06, 1.02];
  const columnOf = (dx) => Math.round((dx + CLIFF_HALF_WIDTH) / CLIFF_COLUMN_STEP);

  /** Cliff top height for a column offset `dx` at a given row. */
  const cliffHeight = (dx, row) => {
    const a = Math.abs(dx);
    const crest = WATER_LEVEL + 24 - 6 * smoothstep(18, CLIFF_HALF_WIDTH, a);
    const facet = relief[columnOf(dx)][row];
    if (a <= NOTCH_HALF) {
      // Notch: the sill lip, a short rising ledge, then the rock face that closes
      // the cleft above the ribbon so no sky or backdrop shows through.
      if (row === 0) return NOTCH_SILL_Y;
      if (row === 1) return NOTCH_SILL_Y + 0.4;
      if (row === 2) return NOTCH_SILL_Y + 3.5;
      return crest + facet * 0.4;
    }
    const rise = smoothstep(NOTCH_HALF, 6.5, a);
    const stepped = (NOTCH_SILL_Y + (crest - NOTCH_SILL_Y) * rise) * stepFactor[row];
    return stepped + facet + row * 0.25;
  };

  const cliffGeometry = buildStripGeometry({
    columns,
    zValues: zRows,
    centreX,
    heightAt: (dx, row) => cliffHeight(dx, row),
    baseY: RIVER_BED,
  });

  // Push every column in or out along z so the front face is irregular. The
  // notch columns keep their exact z so the ribbon always sits inside the slot.
  {
    const position = cliffGeometry.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      const dx = position.getX(i) - centreX;
      if (Math.abs(dx) <= NOTCH_HALF) continue;
      position.setZ(i, position.getZ(i) + columnInset[columnOf(dx)] * SOURCE_Z_SIGN);
    }
  }
  const vertexCount = cliffGeometry.attributes.position.count;
  cliffGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));

  // Vertex colours are repainted by applySeason() with the terrain palette.
  const cliffMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.96,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const cliff = new THREE.Mesh(cliffGeometry, cliffMaterial);
  cliff.name = 'source-cliff';
  sourceMountain.add(cliff);

  // Collider row along the cliff foot: keeps the massif solid while leaving the
  // river channel (|dx| < 11) wadeable.
  for (const offset of CLIFF_COLLIDER_OFFSETS) {
    obstacles.push({
      x: centreX + offset,
      z: CLIFF_COLLIDER_Z * SOURCE_Z_SIGN,
      r: CLIFF_COLLIDER_RADIUS,
    });
  }

  // Four grounded talus boulders at the foot, sunk 40 % into the terrain.
  const talusGeometry = new THREE.DodecahedronGeometry(1, 0);
  const talusMaterials = [0x8f958c, 0x7c847b, 0x9aa091].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }),
  );
  // Boulders sit in front of the wall foot so they clearly protrude from it.
  const talusSpecs = [
    { dx: -12, z: 196.4, scale: [2.9, 2.6, 2.6], rot: [0.3, 0.7, 0.2] },
    { dx: 13, z: 196.6, scale: [2.8, 2.5, 2.5], rot: [0.5, 0.2, 0.4] },
    { dx: -20, z: 197, scale: [3.2, 2.6, 2.9], rot: [0.7, 0.9, 0.1] },
    { dx: 20, z: 196.8, scale: [3, 2.5, 2.7], rot: [0.2, 0.6, 0.8] },
  ];
  talusSpecs.forEach((spec, index) => {
    const z = spec.z * SOURCE_Z_SIGN;
    const x = centreX + spec.dx;
    // Ground on the lowest terrain sample under the footprint, so no edge of a
    // boulder hangs over the slope as a floating shard.
    const ground = Math.min(
      terrainHeightAt(x, z),
      terrainHeightAt(x - spec.scale[0] * 0.7, z),
      terrainHeightAt(x + spec.scale[0] * 0.7, z),
      terrainHeightAt(x, z - spec.scale[2] * 0.7 * SOURCE_Z_SIGN),
      terrainHeightAt(x, z + spec.scale[2] * 0.7 * SOURCE_Z_SIGN),
    );
    // 28 % of the body is buried, so it clearly protrudes from the wall foot.
    const y = ground + spec.scale[1] * 0.72;

    const boulder = new THREE.Mesh(talusGeometry, talusMaterials[index % talusMaterials.length]);
    boulder.name = `source-talus-${index}`;
    boulder.position.set(x, y, z);
    boulder.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    boulder.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
    sourceMountain.add(boulder);

    obstacles.push({ x, z, r: Math.max(spec.scale[0], spec.scale[2]) * 1.1 });
  });

  // Backdrop ridges: wide tent-shaped silhouettes beyond the map edge. They are
  // pure backdrop, so they have no colliders and fade towards the season fog.
  const sourceRidges = new THREE.Group();
  sourceRidges.name = 'source-ridges';
  parent.add(sourceRidges);
  const ridgeMaterials = [];

  RIDGE_SPECS.forEach((spec, index) => {
    const z = spec.z * SOURCE_Z_SIGN;
    const ridgeColumns = [];
    for (let x = -RIDGE_HALF_WIDTH; x <= RIDGE_HALF_WIDTH; x += RIDGE_COLUMN_STEP) {
      ridgeColumns.push(x);
    }
    // Tents rise from y = -6 to the requested peak height above the water plane.
    const heightAt = (x) =>
      -6 + (spec.peak + 6) * Math.max(0, 1 - Math.abs(x - spec.peakX) / RIDGE_HALF_WIDTH);
    const geometry = buildStripGeometry({
      columns: ridgeColumns,
      zValues: [z],
      centreX: 0,
      heightAt: (dx, row, x) => heightAt(x),
      baseY: -6,
    });
    // Fog is disabled locally: the per-layer fog-colour mix already gives the
    // haze, and scene fog (far 235 m in winter) would otherwise erase the ridges.
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      fog: false,
    });
    const ridge = new THREE.Mesh(geometry, material);
    ridge.name = `ridge-${index + 1}`;
    sourceRidges.add(ridge);
    ridgeMaterials.push(material);
  });

  // Shared waterfall material: both ribbons scroll with one map.
  const fallsTexture = makeStreakTexture(4711, 2, 3);
  const fallsMaterial = new THREE.MeshBasicMaterial({
    map: fallsTexture,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const foamMaterial = new THREE.MeshBasicMaterial({
    map: makeFoamTexture(),
    color: 0xf2fbff,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  const sourceFalls = new THREE.Group();
  sourceFalls.name = 'source-falls';
  parent.add(sourceFalls);

  const sourceZ = SOURCE_FALLS_Z * SOURCE_Z_SIGN;
  const sourceX = riverCenterX(sourceZ);
  const sourceRibbon = buildRibbon(4.6, WATER_LEVEL, SOURCE_FALLS_TOP, fallsMaterial);
  sourceRibbon.name = 'source-falls-ribbon';
  sourceRibbon.position.x = sourceX;
  sourceRibbon.position.z = sourceZ;
  // Face the ribbon back towards spawn, where the player comes from.
  sourceRibbon.rotation.y = SOURCE_Z_SIGN > 0 ? Math.PI : 0;
  sourceFalls.add(sourceRibbon);

  const sourceFoam = buildFoamDisc(3.4, foamMaterial);
  sourceFoam.name = 'source-foam';
  sourceFoam.position.set(sourceX, WATER_LEVEL + 0.04, sourceZ);
  sourceFalls.add(sourceFoam);

  // F013: a dark, unlit opening drawn just behind the lower part of the ribbon
  // (and in front of the rock face), so the waterfall reads as falling in front
  // of a cave mouth. Visual only: no collider or channel change.
  const openingMaterial = new THREE.MeshBasicMaterial({
    color: 0x05070a,
    fog: false,
    toneMapped: false,
  });
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), openingMaterial);
  opening.name = 'source-cave-opening';
  opening.position.set(sourceX, WATER_LEVEL + 2.1, sourceZ + SOURCE_Z_SIGN * 0.06);
  opening.rotation.y = SOURCE_Z_SIGN > 0 ? Math.PI : 0;
  sourceFalls.add(opening);

  const outflowFalls = new THREE.Group();
  outflowFalls.name = 'outflow-falls';
  parent.add(outflowFalls);

  const outflowZ = OUTFLOW_FALLS_Z * OUTFLOW_Z_SIGN;
  const outflowX = riverCenterX(outflowZ);
  const outflowRibbon = buildRibbon(6.4, OUTFLOW_FALLS_BOTTOM, WATER_LEVEL, fallsMaterial);
  outflowRibbon.name = 'outflow-falls-ribbon';
  outflowRibbon.position.x = outflowX;
  outflowRibbon.position.z = outflowZ;
  // Face the ribbon towards the map interior, where the player comes from.
  outflowRibbon.rotation.y = OUTFLOW_Z_SIGN > 0 ? Math.PI : 0;
  outflowFalls.add(outflowRibbon);

  const outflowFoam = buildFoamDisc(4.2, foamMaterial);
  outflowFoam.name = 'outflow-foam';
  outflowFoam.position.set(
    riverCenterX(outflowZ - OUTFLOW_Z_SIGN * 2),
    WATER_LEVEL + 0.04,
    outflowZ - OUTFLOW_Z_SIGN * 2,
  );
  outflowFalls.add(outflowFoam);

  const flow = buildFlowStrip(parent);

  return {
    riverEnds: {
      source: { x: sourceX, z: sourceZ },
      outflow: { x: outflowX, z: outflowZ },
    },
    cliff,
    centreX,
    ridgeMaterials,
    flow: flow.flow,
    flowTexture: flow.texture,
    flowMaterial: flow.material,
    fallsTexture,
    fallsMaterial,
    sourceOpening: opening,
    foamMeshes: [sourceFoam, outflowFoam],
  };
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

  return { clouds, material };
}
