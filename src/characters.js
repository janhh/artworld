// characters.js – karakterer fra manifestet: utvalg, plassering, oppførsel og nærhet.
//
// Hver tegning blir en «kort»-billboard som står på terrenget og alltid vender
// mot kameraet (klassisk DOOM-følelse). Noen står i ro, andre vandrer rolig
// rundt hjemstedet sitt.

import * as THREE from 'three';
import { mulberry32, riverCenterX } from './world.js';

export const CHARACTER_PICK_COUNT = 10;
export const NEAR_RADIUS = 16; // vinduet åpnes
export const DISCOVER_RADIUS = NEAR_RADIUS; // når vinduet vises, regnes karakteren som funnet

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

function isSpotFree(x, z, world, placed, minSpacing) {
  const height = world.heightAt(x, z);
  if (height < world.waterLevel + 1.2) return false;
  if (Math.abs(x - riverCenterX(z)) < 18) return false;
  if (Math.hypot(x - world.spawn.x, z - world.spawn.z) < SPAWN_CLEAR_RADIUS) return false;
  if (Math.hypot(x, z) > PLACEMENT_RADIUS) return false;
  if (world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 4)) return false;
  if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < minSpacing)) return false;
  return true;
}

function tryPlace(entries, world, random, minSpacing) {
  const placed = [];
  for (const entry of entries) {
    let spot = null;
    for (let attempt = 0; attempt < 900; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const radius = SPAWN_CLEAR_RADIUS + Math.sqrt(random()) * (PLACEMENT_RADIUS - SPAWN_CLEAR_RADIUS);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (isSpotFree(x, z, world, placed, minSpacing)) {
        spot = { x, z, entry };
        break;
      }
    }
    if (!spot) return null;
    placed.push(spot);
  }
  return placed;
}

/**
 * Plasserer karakterene tilfeldig, men med god avstand, slik at spilleren må
 * lete. Prøver først med stor avstand og slakker kravet gradvis ved behov.
 */
function placeCharacters(entries, world, random) {
  let spacing = START_SPACING;
  while (spacing >= MIN_ALLOWED_SPACING) {
    const spots = tryPlace(entries, world, random, spacing);
    if (spots) return spots;
    spacing *= 0.9;
  }

  // Nødløsning: fordel dem på en ring og bruk første ledige punkt.
  return entries.map((entry, index) => {
    const angle = (index / entries.length) * Math.PI * 2;
    for (let radius = 60; radius <= PLACEMENT_RADIUS; radius += 4) {
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (isSpotFree(x, z, world, [], MIN_ALLOWED_SPACING)) return { x, z, entry };
    }
    return { x: world.spawn.x + 20, z: world.spawn.z + 20, entry };
  });
}

/* ------------------------------------------------------------------ */
/* Teksturer                                                           */
/* ------------------------------------------------------------------ */

function loadTextureWithFallback(urls) {
  return new Promise((resolve, reject) => {
    let index = 0;
    const next = () => {
      if (index >= urls.length) {
        reject(new Error(`Kunne ikke laste bilde: ${urls[0]}`));
        return;
      }
      const url = urls[index];
      index += 1;
      new THREE.TextureLoader().load(
        url,
        (texture) => resolve(texture),
        undefined,
        () => next(),
      );
    };
    next();
  });
}

function loadCardTexture(file, cache) {
  if (cache.has(file)) return cache.get(file);
  const promise = loadTextureWithFallback([optimizedImagePath(file), file]).then((source) => {
    const texture = toCardTexture(source);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  });
  cache.set(file, promise);
  return promise;
}

/**
 * Skalerer ned tegningen og gir den litt mer kontrast, slik at fargestift-
 * strekene synes bedre på avstand. Holder GPU-minnet lite.
 */
function toCardTexture(source) {
  const image = source.image;
  const canvas = document.createElement('canvas');
  if (!image || !image.width || !image.height) return source;

  const maxSize = 1024;
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  ctx.filter = 'contrast(1.06) saturate(1.08)';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  source.dispose();
  return new THREE.CanvasTexture(canvas);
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

  const textureCache = new Map();
  const loadedTextures = await Promise.all(
    entries.map(async (entry) => {
      try {
        return await loadCardTexture(entry.file, textureCache);
      } catch {
        return null; // manglende bilde skal ikke stoppe hele verdenen
      }
    }),
  );

  const shadowTexture = createShadowTexture();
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

  const materials = [rimMaterial, frameMaterial, shadowMaterial];
  const entities = [];

  entries.forEach((entry, index) => {
    const spot = spots[index];
    const texture = loadedTextures[index];
    const height = cardHeightFor(entry);
    const aspect = texture?.image ? texture.image.width / texture.image.height : 1.25;
    const width = height * THREE.MathUtils.clamp(aspect, 0.7, 1.6);

    const entityGroup = new THREE.Group();
    entityGroup.name = `character-${entry.id}`;
    entityGroup.position.set(spot.x, world.heightAt(spot.x, spot.z), spot.z);

    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.scale.set(width * 0.55, 1, width * 0.36);
    shadow.position.y = 0.04;
    entityGroup.add(shadow);

    // Pivot roteres mot kameraet hver frame (billboard rundt Y-aksen).
    const pivot = new THREE.Group();

    const rim = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.5, height + 0.5), rimMaterial);
    rim.position.set(0, height / 2 + 0.18, -0.015);

    const frame = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.3, height + 0.3), frameMaterial);
    frame.position.y = height / 2 + 0.18;

    const faceMaterial = new THREE.MeshBasicMaterial({
      map: texture || null,
      color: texture ? 0xffffff : 0xb9c6c9,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMaterial);
    face.position.set(0, height / 2 + 0.18, 0.02);

    pivot.add(rim, frame, face);
    entityGroup.add(pivot);
    group.add(entityGroup);
    materials.push(faceMaterial);

    const unit = seededUnit(entry.id);
    const roaming = entry.behavior === 'roaming';

    entities.push({
      id: entry.id,
      entry,
      group: entityGroup,
      pivot,
      height,
      width,
      home: new THREE.Vector3(spot.x, entityGroup.position.y, spot.z),
      target: new THREE.Vector3(spot.x, entityGroup.position.y, spot.z),
      behavior: roaming ? 'roaming' : 'static',
      roamRadius: 8 + unit * 7,
      speed: 0.85 + unit * 0.75,
      wanderTimer: 1 + unit * 4,
      phase: unit * Math.PI * 2,
      bob: roaming ? 0.13 : 0.055,
      radius: THREE.MathUtils.clamp(width * 0.4, 1, 2.4),
      discovered: false,
    });
  });

  // Egen PRNG per entitet gir variert, men reproduserbar vandring.
  const entityRandoms = entries.map((_entry, index) => mulberry32((seed ^ Math.imul(index + 1, 2654435761)) >>> 0));

  function chooseWanderTarget(entity, entityRandom) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const angle = entityRandom() * Math.PI * 2;
      const radius = 3 + entityRandom() * entity.roamRadius;
      const x = entity.home.x + Math.cos(angle) * radius;
      const z = entity.home.z + Math.sin(angle) * radius;
      const height = world.heightAt(x, z);

      if (height < world.waterLevel + 0.9) continue;
      if (Math.abs(x - riverCenterX(z)) < 12) continue;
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

      entity.target.set(x, height, z);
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
          entity.group.position.x = nx;
          entity.group.position.z = nz;
          entity.group.position.y = world.heightAt(nx, nz);
        }
      }

      const bobSpeed = entity.behavior === 'roaming' ? 2.1 : 1.3;
      entity.pivot.position.y = Math.sin(elapsed * bobSpeed + entity.phase) * entity.bob;
      entity.pivot.rotation.z = Math.sin(elapsed * 0.8 + entity.phase) * 0.012;

      // Billboarding rundt Y-aksen (alltid synlig for kameraet).
      entity.pivot.rotation.y = Math.atan2(
        camera.position.x - entity.group.position.x,
        camera.position.z - entity.group.position.z,
      );
    });
  }

  function nearest(point) {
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
    return best ? { entity: best, distance: bestDistance } : null;
  }

  function checkDiscoveries(point) {
    let found = 0;
    for (const entity of entities) {
      if (entity.discovered) continue;
      const distance = Math.hypot(
        entity.group.position.x - point.x,
        entity.group.position.z - point.z,
      );
      if (distance <= DISCOVER_RADIUS) {
        entity.discovered = true;
        found += 1;
      }
    }
    return found;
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
    group.traverse((object) => {
      if (object.isMesh) object.geometry?.dispose();
    });
    for (const material of materials) material.dispose();
    shadowGeometry.dispose();
    shadowTexture.dispose();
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
