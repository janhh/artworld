// character-models.js – opt-in, reviewed primitive models for characters.
//
// A manifest entry may carry a small declarative recipe:
//
//   "model": {
//     "version": 1,
//     "parts": [
//       { "type": "sphere", "color": "#f3ead2",
//         "position": [0, 1.35, 0], "scale": [0.95, 1.05, 0.78] }
//     ]
//   }
//
// Recipes are human/AI-reviewed stylized interpretations, not reconstructions
// of hidden geometry. Supported primitives are scaled unit shapes with y-up
// coordinates; the assembled model is normalized to the character height and
// grounded at y = 0. Invalid recipes return null so the caller can fall back
// to the existing framed-crop card.

import * as THREE from 'three';

export const MODEL_VERSION = 1;
export const MAX_MODEL_PARTS = 40;
export const MODEL_TYPES = ['sphere', 'box', 'cylinder', 'cone'];

const TYPE_SET = new Set(MODEL_TYPES);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_POSITION = 20;
const MAX_SCALE = 10;
const MAX_ROTATION = 4 * Math.PI;

// Unit geometries are immutable and shared by every model for the lifetime of
// the page. characters.js skips disposal for geometry marked as shared.
const geometryCache = new Map();

function unitGeometry(type) {
  if (geometryCache.has(type)) return geometryCache.get(type);
  let geometry;
  switch (type) {
    case 'sphere':
      geometry = new THREE.SphereGeometry(1, 20, 14);
      break;
    case 'box':
      geometry = new THREE.BoxGeometry(1, 1, 1);
      break;
    case 'cylinder':
      geometry = new THREE.CylinderGeometry(1, 1, 1, 18);
      break;
    case 'cone':
      geometry = new THREE.ConeGeometry(1, 1, 18);
      break;
    default:
      return null;
  }
  geometry.userData.sharedGeometry = true;
  geometryCache.set(type, geometry);
  return geometry;
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validVec3(value, { min, max, positive = false }) {
  if (!Array.isArray(value) || value.length !== 3) return false;
  return value.every(
    (component) =>
      isFiniteNumber(component) &&
      (positive ? component > 0 : component >= min) &&
      component <= max,
  );
}

/** Mirrors scripts/validate-characters.mjs; returns false on any bad recipe. */
export function isValidModelRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object' || Array.isArray(recipe)) return false;
  if (recipe.version !== MODEL_VERSION) return false;
  if (!Array.isArray(recipe.parts)) return false;
  if (recipe.parts.length === 0 || recipe.parts.length > MAX_MODEL_PARTS) return false;

  return recipe.parts.every((part) => {
    if (!part || typeof part !== 'object' || Array.isArray(part)) return false;
    if (!TYPE_SET.has(part.type)) return false;
    if (typeof part.color !== 'string' || !HEX_COLOR.test(part.color)) return false;
    if (part.position !== undefined && !validVec3(part.position, { min: -MAX_POSITION, max: MAX_POSITION })) {
      return false;
    }
    if (
      part.scale !== undefined &&
      !validVec3(part.scale, { min: 0, max: MAX_SCALE, positive: true })
    ) {
      return false;
    }
    if (
      part.rotation !== undefined &&
      !validVec3(part.rotation, { min: -MAX_ROTATION, max: MAX_ROTATION })
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Builds a grounded model from a reviewed recipe.
 * Returns { group, size, dispose } or null when the recipe is invalid.
 * Geometry is shared; only the per-model materials are disposed.
 */
export function buildCharacterModel(recipe, { height = 6.8 } = {}) {
  if (!isValidModelRecipe(recipe)) return null;
  if (!isFiniteNumber(height) || height <= 0) return null;

  const group = new THREE.Group();
  group.name = 'character-model';
  const materials = new Map();

  for (const part of recipe.parts) {
    const geometry = unitGeometry(part.type);
    if (!geometry) {
      for (const material of materials.values()) material.dispose();
      return null;
    }

    const colorKey = part.color.toLowerCase();
    let material = materials.get(colorKey);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorKey),
        roughness: 0.82,
        metalness: 0,
      });
      materials.set(colorKey, material);
    }

    const mesh = new THREE.Mesh(geometry, material);
    if (part.position) mesh.position.fromArray(part.position);
    if (part.scale) mesh.scale.fromArray(part.scale);
    if (part.rotation) mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
    mesh.castShadow = true;
    group.add(mesh);
  }

  group.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(group);
  const initialSize = new THREE.Vector3();
  initialBox.getSize(initialSize);
  if (!isFiniteNumber(initialSize.y) || initialSize.y <= 1e-6) {
    for (const material of materials.values()) material.dispose();
    return null;
  }

  // Normalize to the character height, then place the lowest point on y = 0.
  group.scale.setScalar(height / initialSize.y);
  group.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(group);
  group.position.y -= scaledBox.min.y;
  group.updateMatrixWorld(true);

  const finalSize = new THREE.Vector3();
  new THREE.Box3().setFromObject(group).getSize(finalSize);

  return {
    group,
    size: { x: finalSize.x, y: finalSize.y, z: finalSize.z },
    dispose() {
      for (const material of materials.values()) material.dispose();
      materials.clear();
    },
  };
}
