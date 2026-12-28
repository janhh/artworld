// characters.js – karakterer fra manifestet: utvalg, plassering, oppførsel og nærhet.
//
// Each drawing becomes a character on the terrain. By default it is a card
// billboard that always faces the camera (classic DOOM feel) using the `crop`
// region from the manifest; an opt-in reviewed `model` recipe renders a real
// primitive mesh that can be viewed from all sides. The proximity window
// always shows the full original drawing. Some stand still, others slowly
// roam around their home spot. Once a character is found, a green check mark
// floats above it.

import * as THREE from 'three';
import { mulberry32, riverCenterX } from './world.js';
import { buildCharacterModel } from './character-models.js';

export const CHARACTER_PICK_COUNT = 10;
export const NEAR_RADIUS = 16; // the window opens, and the character counts as found
// The window only closes once the distance has passed HIDE_RADIUS. Hysteresis
// between the open and close radius keeps the window from flickering at the edge.
export const HIDE_RADIUS = 18;

const PLACEMENT_RADIUS = 172;
const SPAWN_CLEAR_RADIUS = 32;
const START_SPACING = 46;
const MIN_ALLOWED_SPACING = 18;

/**
 * Originaltegningene er store PNG-filer. I `assets/drawings/web/` ligger lette
 * JPEG-kopier laget for nettleseren. Vi bruker dem først og faller tilbake til
 * originalen dersom kopien skulle mangle.
 */
export function optimizedImagePath(file) {
  if (file.includes('/drawings/web/')) return file;
  const webPath = file.replace('/drawings/', '/drawings/web/').replace(/\.png$/i, '.jpg');
  return webPath === file ? file : webPath;
}

export async function loadCharacters(url = './src/characters.json') {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Kunne ikke laste ${url} (HTTP ${response.status})`);
  const data = await response.json();
  return Array.isArray(data) ? data.filter((entry) => entry && entry.id && entry.file) : [];
}

/* ------------------------------------------------------------------ */
/* Utvalg og plassering                                                */
/* ------------------------------------------------------------------ */

function pickEntries(manifest, count, random) {
  const pool = manifest.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

// Characters stay in their habitat: "water" means the river/pond surface or its
// shallow edge, while anything else (missing or unknown) counts as dry land.
const WATER_EDGE_MARGIN = 0.55;
const LAND_ABOVE_WATER = 1.2;
const LAND_RIVER_CLEARANCE = 18;

function habitatOf(entry) {
  return entry?.habitat === 'water' ? 'water' : 'land';
}

function isHabitatValid(x, z, world, habitat) {
  const height = world.heightAt(x, z);
  if (habitat === 'water') {
    return height <= world.waterLevel + WATER_EDGE_MARGIN;
  }
  return height >= world.waterLevel + LAND_ABOVE_WATER && Math.abs(x - riverCenterX(z)) >= LAND_RIVER_CLEARANCE;
}

/** Water characters ride the surface/edge; land characters stand on the terrain. */
function groundHeightFor(x, z, world, habitat) {
  const height = world.heightAt(x, z);
  return habitat === 'water' ? Math.max(height, world.waterLevel) : height;
}

function isSpotFree(x, z, world, placed, minSpacing, habitat) {
  if (!isHabitatValid(x, z, world, habitat)) return false;
  if (Math.hypot(x - world.spawn.x, z - world.spawn.z) < SPAWN_CLEAR_RADIUS) return false;
  if (Math.hypot(x, z) > PLACEMENT_RADIUS) return false;
  if (world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 4)) return false;
  if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < minSpacing)) return false;
  return true;
}

function sampleLandCandidate(random) {
  const angle = random() * Math.PI * 2;
  const radius = SPAWN_CLEAR_RADIUS + Math.sqrt(random()) * (PLACEMENT_RADIUS - SPAWN_CLEAR_RADIUS);
  return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
}

function sampleWaterCandidate(random) {
  // Follow the river centreline, then let the height check pick water or edge.
  const z = (random() * 2 - 1) * PLACEMENT_RADIUS;
  const center = riverCenterX(z);
  return { x: center + (random() * 2 - 1) * 22, z };
}

function tryPlace(entries, world, random, minSpacing) {
  const placed = [];
  for (const entry of entries) {
    const habitat = habitatOf(entry);
    let spot = null;
    for (let attempt = 0; attempt < 1200; attempt += 1) {
      const { x, z } = habitat === 'water' ? sampleWaterCandidate(random) : sampleLandCandidate(random);
      if (isSpotFree(x, z, world, placed, minSpacing, habitat)) {
        spot = { x, z, entry, habitat };
        break;
      }
    }
    if (!spot) return null;
    placed.push(spot);
  }
  return placed;
}

/** Last-resort placement that still respects the habitat. */
function findFallbackSpot(entry, world, placed) {
  const habitat = habitatOf(entry);

  if (habitat === 'water') {
    for (let z = -PLACEMENT_RADIUS; z <= PLACEMENT_RADIUS; z += 4) {
      for (const offset of [0, 5, -5, 10, -10, 15, -15, 20, -20]) {
        const x = riverCenterX(z) + offset;
        if (isSpotFree(x, z, world, placed, MIN_ALLOWED_SPACING, habitat)) {
          return { x, z, entry, habitat };
        }
      }
    }
    for (let z = -PLACEMENT_RADIUS; z <= PLACEMENT_RADIUS; z += 2) {
      for (let offset = -24; offset <= 24; offset += 2) {
        const x = riverCenterX(z) + offset;
        if (isSpotFree(x, z, world, placed, 0, habitat)) {
          return { x, z, entry, habitat };
        }
      }
    }
    return null;
  }

  for (let radius = 40; radius <= PLACEMENT_RADIUS; radius += 4) {
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (isSpotFree(x, z, world, placed, MIN_ALLOWED_SPACING, habitat)) {
        return { x, z, entry, habitat };
      }
    }
  }
  return null;
}

/**
 * Places the characters randomly with good spacing, each inside its habitat.
 * Tries a large spacing first and relaxes it gradually if needed.
 */
function placeCharacters(entries, world, random) {
  let spacing = START_SPACING;
  while (spacing >= MIN_ALLOWED_SPACING) {
    const spots = tryPlace(entries, world, random, spacing);
    if (spots) return spots;
    spacing *= 0.9;
  }

  // Fallback: place one by one in the right habitat, honouring spacing if possible.
  const placed = [];
  return entries.map((entry) => {
    const habitat = habitatOf(entry);
    const spot =
      findFallbackSpot(entry, world, placed) ??
      findFallbackSpot(entry, world, []) ?? {
        x: habitat === 'water' ? riverCenterX(world.spawn.z) : world.spawn.x + 20,
        z: world.spawn.z,
        entry,
        habitat,
      };
    placed.push(spot);
    return spot;
  });
}

/* ------------------------------------------------------------------ */
/* Teksturer                                                           */
/* ------------------------------------------------------------------ */

function loadImageWithFallback(urls) {
  return new Promise((resolve, reject) => {
    let index = 0;
    const next = () => {
      if (index >= urls.length) {
        reject(new Error(`Kunne ikke laste bilde: ${urls[0]}`));
        return;
      }
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => next();
      image.src = urls[index];
      index += 1;
    };
    next();
  });
}

/** Loads (and caches) the full image once per file, regardless of how many crops use it. */
function loadBaseImage(file, cache) {
  if (cache.has(file)) return cache.get(file);
  const promise = loadImageWithFallback([optimizedImagePath(file), file]);
  cache.set(file, promise);
  return promise;
}

/** Converts a normalized `crop` region from the manifest into pixel coordinates. */
function cropToPixels(crop, imageWidth, imageHeight) {
  const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));
  if (!crop || typeof crop !== 'object') {
    return { x: 0, y: 0, width: imageWidth, height: imageHeight };
  }

  const x = clamp01(crop.x);
  const y = clamp01(crop.y);
  const width = Math.min(1 - x, Math.max(0.001, Number(crop.width) || 1));
  const height = Math.min(1 - y, Math.max(0.001, Number(crop.height) || 1));

  return {
    x: Math.round(x * imageWidth),
    y: Math.round(y * imageHeight),
    width: Math.max(1, Math.round(width * imageWidth)),
    height: Math.max(1, Math.round(height * imageHeight)),
  };
}

/**
 * Crops the drawing according to `crop` from the manifest and builds the texture
 * for the 3D card. Adds a little contrast so the crayon strokes read from afar,
 * and keeps GPU memory small.
 */
function createCardTexture(image, crop) {
  const source = cropToPixels(crop, image.width, image.height);
  const canvas = document.createElement('canvas');

  const maxSize = 1024;
  const scale = Math.min(1, maxSize / Math.max(source.width, source.height));
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D-canvas er ikke tilgjengelig');

  ctx.filter = 'contrast(1.06) saturate(1.08)';
  ctx.drawImage(
    image,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

/* ------------------------------------------------------------------ */
/* Kort og entiteter                                                   */
/* ------------------------------------------------------------------ */

function seededUnit(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

/** Størrelse i verden. Store landemerker (festning, tre, kylling) blir større. */
function cardHeightFor(entry) {
  const text = `${entry.name} ${entry.description}`;
  if (/festning|fjelltopp|i treet|i et høyt tre|den store kyllingen|kjempe/i.test(text)) return 6.8;
  return 2.8 + seededUnit(entry.id) * 1.6;
}

function createShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 4, half, half, half);
  gradient.addColorStop(0, 'rgba(18, 32, 20, 0.55)');
  gradient.addColorStop(0.6, 'rgba(18, 32, 20, 0.22)');
  gradient.addColorStop(1, 'rgba(18, 32, 20, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Green check mark that floats above characters the player has already found. */
function createCheckTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Soft shadow keeps the mark legible against both sky and grass.
  ctx.beginPath();
  ctx.arc(64, 68, 46, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 40, 30, 0.22)';
  ctx.fill();

  // Green circle with a light rim.
  ctx.beginPath();
  ctx.arc(64, 60, 45, 0, Math.PI * 2);
  ctx.fillStyle = '#2f9e6e';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#fffdf6';
  ctx.stroke();

  // The check mark.
  ctx.beginPath();
  ctx.moveTo(42, 61);
  ctx.lineTo(57, 77);
  ctx.lineTo(88, 42);
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Lager alle karakterene for en runde og returnerer et «felt» med
 * oppdatering, nærhetssøk og opprydding.
 */
export async function createCharacterField(scene, world, manifest, seed = 1) {
  const random = mulberry32((seed >>> 0) || 1);
  const entries = pickEntries(manifest, CHARACTER_PICK_COUNT, random);
  const spots = placeCharacters(entries, world, random);

  const group = new THREE.Group();
  group.name = 'characters';
  scene.add(group);

  const imageCache = new Map();
  const loadedTextures = await Promise.all(
    entries.map(async (entry) => {
      try {
        const image = await loadBaseImage(entry.file, imageCache);
        return createCardTexture(image, entry.crop);
      } catch {
        return null; // a missing image must not take down the whole world
      }
    }),
  );

  const shadowTexture = createShadowTexture();
  const checkTexture = createCheckTexture();
  const checkMaterial = new THREE.SpriteMaterial({
    map: checkTexture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const rimMaterial = new THREE.MeshBasicMaterial({
    color: 0x46523f,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const frameMaterial = new THREE.MeshBasicMaterial({
    color: 0xf6ecd7,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const shadowGeometry = new THREE.CircleGeometry(1, 28);
  shadowGeometry.rotateX(-Math.PI / 2);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });

  const materials = [rimMaterial, frameMaterial, shadowMaterial, checkMaterial];
  const modelDisposers = [];
  const entities = [];

  entries.forEach((entry, index) => {
    const spot = spots[index];
    const habitat = spot.habitat ?? habitatOf(entry);
    const texture = loadedTextures[index];
    const cardHeight = cardHeightFor(entry);
    // The crop decides the card shape, not the full original image.
    const aspect = texture?.image ? texture.image.width / texture.image.height : 1.25;
    const cardWidth = cardHeight * THREE.MathUtils.clamp(aspect, 0.25, 2.2);

    // Opt-in reviewed model. Any problem falls back to the framed crop card.
    let model = null;
    if (entry.model) {
      try {
        model = buildCharacterModel(entry.model, { height: cardHeight });
      } catch {
        model = null;
      }
    }

    const entityGroup = new THREE.Group();
    entityGroup.name = `character-${entry.id}`;
    entityGroup.position.set(spot.x, groundHeightFor(spot.x, spot.z, world, habitat), spot.z);

    // Pivot carries the bob/wobble. Cards also rotate it toward the camera;
    // model entries keep their own yaw so they can be seen from all sides.
    const pivot = new THREE.Group();

    let entityHeight = cardHeight;
    let entityWidth = cardWidth;

    if (model) {
      entityHeight = model.size.y;
      entityWidth = Math.max(0.5, model.size.x);
      pivot.add(model.group);
      modelDisposers.push(model.dispose);
    } else {
      const rim = new THREE.Mesh(new THREE.PlaneGeometry(cardWidth + 0.5, cardHeight + 0.5), rimMaterial);
      rim.position.set(0, cardHeight / 2 + 0.18, -0.015);

      const frame = new THREE.Mesh(new THREE.PlaneGeometry(cardWidth + 0.3, cardHeight + 0.3), frameMaterial);
      frame.position.y = cardHeight / 2 + 0.18;

      const faceMaterial = new THREE.MeshBasicMaterial({
        map: texture || null,
        color: texture ? 0xffffff : 0xb9c6c9,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(cardWidth, cardHeight), faceMaterial);
      face.position.set(0, cardHeight / 2 + 0.18, 0.02);

      pivot.add(rim, frame, face);
      materials.push(faceMaterial);
    }

    // Green check mark floating above the character once it is found.
    const indicator = new THREE.Sprite(checkMaterial);
    const indicatorBaseScale = 1 + entityHeight * 0.06;
    indicator.scale.setScalar(indicatorBaseScale);
    indicator.position.set(0, entityHeight + 0.95, 0);
    indicator.visible = false;
    pivot.add(indicator);

    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.scale.set(entityWidth * 0.55, 1, entityWidth * 0.36);
    shadow.position.y = 0.04;
    entityGroup.add(shadow);

    entityGroup.add(pivot);
    group.add(entityGroup);

    const unit = seededUnit(entry.id);
    const roaming = entry.behavior === 'roaming';

    entities.push({
      id: entry.id,
      entry,
      group: entityGroup,
      pivot,
      indicator,
      indicatorBaseScale,
      indicatorPop: 0,
      height: entityHeight,
      width: entityWidth,
      habitat,
      isModel: Boolean(model),
      desiredYaw: 0,
      home: new THREE.Vector3(spot.x, entityGroup.position.y, spot.z),
      target: new THREE.Vector3(spot.x, entityGroup.position.y, spot.z),
      behavior: roaming ? 'roaming' : 'static',
      roamRadius: 8 + unit * 7,
      speed: 0.85 + unit * 0.75,
      wanderTimer: 1 + unit * 4,
      phase: unit * Math.PI * 2,
      bob: roaming ? 0.13 : 0.055,
      radius: THREE.MathUtils.clamp(entityWidth * 0.4, 1, 2.4),
      discovered: false,
    });
  });

  // One PRNG per entity gives varied but reproducible wandering.
  const entityRandoms = entries.map((_entry, index) => mulberry32((seed ^ Math.imul(index + 1, 2654435761)) >>> 0));

  function chooseWanderTarget(entity, entityRandom) {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const angle = entityRandom() * Math.PI * 2;
      const radius = 3 + entityRandom() * entity.roamRadius;
      const x = entity.home.x + Math.cos(angle) * radius;
      const z = entity.home.z + Math.sin(angle) * radius;
      const height = world.heightAt(x, z);

      // Water roamers stay on the water/edge; land roamers stay on dry ground.
      if (entity.habitat === 'water') {
        if (height > world.waterLevel + WATER_EDGE_MARGIN) continue;
      } else {
        if (height < world.waterLevel + 0.9) continue;
        if (Math.abs(x - riverCenterX(z)) < 12) continue;
      }
      if (Math.hypot(x - world.spawn.x, z - world.spawn.z) < 10) continue;
      if (world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5)) continue;
      if (
        entities.some(
          (other) =>
            other !== entity && Math.hypot(other.group.position.x - x, other.group.position.z - z) < 6,
        )
      ) {
        continue;
      }

      entity.target.set(x, groundHeightFor(x, z, world, entity.habitat), z);
      entity.wanderTimer = 5 + entityRandom() * 7;
      return;
    }
    entity.target.copy(entity.home);
    entity.wanderTimer = 3;
  }

  function update(dt, elapsed, camera) {
    entities.forEach((entity, index) => {
      if (entity.behavior === 'roaming') {
        entity.wanderTimer -= dt;
        const dx = entity.target.x - entity.group.position.x;
        const dz = entity.target.z - entity.group.position.z;
        const distance = Math.hypot(dx, dz);

        if (entity.wanderTimer <= 0 || distance < 0.5) {
          chooseWanderTarget(entity, entityRandoms[index]);
        } else {
          const step = Math.min(entity.speed * dt, distance);
          const nx = entity.group.position.x + (dx / distance) * step;
          const nz = entity.group.position.z + (dz / distance) * step;
          const nextHeight = world.heightAt(nx, nz);

          // Do not let roamers step out of their habitat, even if a target is
          // valid but the straight path crosses the shoreline.
          const insideHabitat =
            entity.habitat === 'water'
              ? nextHeight <= world.waterLevel + WATER_EDGE_MARGIN
              : nextHeight >= world.waterLevel + 0.9;

          if (!insideHabitat) {
            entity.wanderTimer = 0; // pick a new target on the next frame
          } else {
            entity.group.position.x = nx;
            entity.group.position.z = nz;
            entity.group.position.y = groundHeightFor(nx, nz, world, entity.habitat);
          }
        }
      }

      const bobSpeed = entity.behavior === 'roaming' ? 2.1 : 1.3;
      entity.pivot.position.y = Math.sin(elapsed * bobSpeed + entity.phase) * entity.bob;
      entity.pivot.rotation.z = Math.sin(elapsed * 0.8 + entity.phase) * 0.012;

      // Cards billboard toward the camera around Y. Models keep their own yaw:
      // roamers turn toward their travel direction, static models stay put.
      if (entity.isModel) {
        if (entity.behavior === 'roaming') {
          const dx = entity.target.x - entity.group.position.x;
          const dz = entity.target.z - entity.group.position.z;
          if (Math.hypot(dx, dz) > 0.35) entity.desiredYaw = Math.atan2(dx, dz);
        }
        const twoPi = Math.PI * 2;
        let delta = (entity.desiredYaw - entity.pivot.rotation.y + Math.PI) % twoPi;
        if (delta < 0) delta += twoPi;
        delta -= Math.PI;
        entity.pivot.rotation.y += delta * Math.min(1, dt * 4);
      } else {
        entity.pivot.rotation.y = Math.atan2(
          camera.position.x - entity.group.position.x,
          camera.position.z - entity.group.position.z,
        );
      }

      // The check mark pops in and then stays above the character.
      if (entity.indicator.visible) {
        entity.indicatorPop = Math.min(1, entity.indicatorPop + dt * 3.5);
        const pop = 1 - Math.pow(1 - entity.indicatorPop, 3);
        entity.indicator.scale.setScalar(entity.indicatorBaseScale * (0.4 + 0.6 * pop));
        entity.indicator.position.y =
          entity.height + 0.95 + Math.sin(elapsed * 2 + entity.phase) * 0.06;
      }
    });
  }

  /**
   * Nearest entity within NEAR_RADIUS. With keepEntityId the already-shown
   * entity stays on screen until it has left HIDE_RADIUS, so the window does
   * not flicker when the distance oscillates around the open radius.
   */
  function nearest(point, keepEntityId = null) {
    let best = null;
    let bestDistance = NEAR_RADIUS;
    for (const entity of entities) {
      const distance = Math.hypot(
        entity.group.position.x - point.x,
        entity.group.position.z - point.z,
      );
      if (distance <= bestDistance) {
        best = entity;
        bestDistance = distance;
      }
    }
    if (best || keepEntityId === null) {
      return best ? { entity: best, distance: bestDistance } : null;
    }

    const kept = entities.find((entity) => entity.id === keepEntityId);
    if (!kept) return null;
    const keptDistance = Math.hypot(
      kept.group.position.x - point.x,
      kept.group.position.z - point.z,
    );
    return keptDistance <= HIDE_RADIUS ? { entity: kept, distance: keptDistance } : null;
  }

  /**
   * Discovery follows the proximity window: only the nearest character within
   * NEAR_RADIUS counts as found, not every character inside the radius at once
   * (the window only shows one drawing at a time).
   */
  function checkDiscoveries(point) {
    const near = nearest(point);
    if (!near || near.entity.discovered) return 0;

    near.entity.discovered = true;
    near.entity.indicator.visible = true;
    near.entity.indicatorPop = 0;
    return 1;
  }

  function getColliders() {
    return entities.map((entity) => ({
      x: entity.group.position.x,
      z: entity.group.position.z,
      r: entity.radius,
    }));
  }

  function dispose() {
    group.removeFromParent();
    for (const disposeModel of modelDisposers) disposeModel();
    group.traverse((object) => {
      // Unit geometries are shared between models and must not be disposed here.
      if (object.isMesh && !object.geometry?.userData?.sharedGeometry) {
        object.geometry?.dispose();
      }
    });
    for (const material of materials) material.dispose();
    shadowGeometry.dispose();
    shadowTexture.dispose();
    checkTexture.dispose();
    for (const texture of loadedTextures) texture?.dispose();
  }

  return {
    group,
    entities,
    total: entities.length,
    get foundCount() {
      return entities.filter((entity) => entity.discovered).length;
    },
    update,
    nearest,
    checkDiscoveries,
    getColliders,
    dispose,
  };
}
