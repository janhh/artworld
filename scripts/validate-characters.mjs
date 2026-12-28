#!/usr/bin/env node
// validate-characters.mjs – validates src/characters.json before deploy.
//
// Checks unique ids, required fields, relative PNG/web-JPEG paths that exist
// on disk, normalized crop bounds, and the bounded 3D-model recipe schema.
// Uses only Node built-ins so it can run in the Pages workflow without a
// package install.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RELATIVE_PNG = /^\.\/assets\/drawings\/[A-Za-z0-9._-]+\.png$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const BEHAVIORS = new Set(['roaming', 'static']);
const HABITATS = new Set(['land', 'water']);
const MODEL_TYPES = new Set(['sphere', 'box', 'cylinder', 'cone']);
const MODEL_VERSION = 1;
const MAX_MODEL_PARTS = 40;
const EPSILON = 1e-6;

const manifestArg = process.argv[2];
const manifestPath = manifestArg
  ? path.resolve(process.cwd(), manifestArg)
  : path.join(REPO_ROOT, 'src', 'characters.json');

const errors = [];

function fail(message) {
  errors.push(message);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateVec3(value, label, { min, max, positive = false } = {}) {
  if (!Array.isArray(value) || value.length !== 3) {
    fail(`${label} må være en liste med tre tall`);
    return false;
  }
  let ok = true;
  value.forEach((component, index) => {
    if (!isFiniteNumber(component)) {
      fail(`${label}[${index}] må være et endelig tall`);
      ok = false;
      return;
    }
    if (positive ? component <= 0 : component < min) {
      fail(`${label}[${index}] må være ${positive ? 'større enn 0' : `≥ ${min}`}`);
      ok = false;
    }
    if (component > max) {
      fail(`${label}[${index}] må være ≤ ${max}`);
      ok = false;
    }
  });
  return ok;
}

function validateModel(model, entryLabel) {
  const label = `${entryLabel} model`;
  if (!model || typeof model !== 'object' || Array.isArray(model)) {
    fail(`${label} må være et objekt`);
    return;
  }
  if (model.version !== MODEL_VERSION) {
    fail(`${label}.version må være ${MODEL_VERSION}`);
  }
  if (!Array.isArray(model.parts) || model.parts.length === 0) {
    fail(`${label}.parts må være en ikke-tom liste`);
    return;
  }
  if (model.parts.length > MAX_MODEL_PARTS) {
    fail(`${label}.parts har ${model.parts.length} deler; maks er ${MAX_MODEL_PARTS}`);
  }

  model.parts.forEach((part, index) => {
    const partLabel = `${label}.parts[${index}]`;
    if (!part || typeof part !== 'object' || Array.isArray(part)) {
      fail(`${partLabel} må være et objekt`);
      return;
    }
    if (!MODEL_TYPES.has(part.type)) {
      fail(`${partLabel}.type må være en av: ${[...MODEL_TYPES].join(', ')}`);
    }
    if (typeof part.color !== 'string' || !HEX_COLOR.test(part.color)) {
      fail(`${partLabel}.color må være en hex-farge som "#rrggbb"`);
    }

    if (part.position !== undefined) {
      validateVec3(part.position, `${partLabel}.position`, { min: -20, max: 20 });
    }
    if (part.scale !== undefined) {
      validateVec3(part.scale, `${partLabel}.scale`, { min: 0, max: 10, positive: true });
    }
    if (part.rotation !== undefined) {
      validateVec3(part.rotation, `${partLabel}.rotation`, {
        min: -4 * Math.PI,
        max: 4 * Math.PI,
      });
    }
  });
}

function webCopyOf(file) {
  return file.replace('/drawings/', '/drawings/web/').replace(/\.png$/i, '.jpg');
}

function validateEntry(entry, index) {
  const label = `Oppføring ${index + 1}`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    fail(`${label} må være et objekt`);
    return;
  }
  const entryLabel = `${label} (${typeof entry.id === 'string' ? entry.id : 'uten id'})`;

  if (!isNonEmptyString(entry.id)) {
    fail(`${label}: "id" mangler eller er tom`);
  } else if (!ID_PATTERN.test(entry.id)) {
    fail(`${entryLabel}: "id" må være små bokstaver, tall og bindestrek`);
  }
  if (!isNonEmptyString(entry.name)) {
    fail(`${entryLabel}: "name" mangler eller er tom`);
  }
  if (typeof entry.description !== 'string') {
    fail(`${entryLabel}: "description" må være en tekst`);
  }
  if (!BEHAVIORS.has(entry.behavior)) {
    fail(`${entryLabel}: "behavior" må være roaming eller static`);
  }
  if (!HABITATS.has(entry.habitat)) {
    fail(`${entryLabel}: "habitat" må være land eller water`);
  }

  if (typeof entry.file !== 'string' || !RELATIVE_PNG.test(entry.file)) {
    fail(`${entryLabel}: "file" må være en relativ sti som "./assets/drawings/<navn>.png"`);
  } else {
    const pngPath = path.join(REPO_ROOT, entry.file);
    const webPath = path.join(REPO_ROOT, webCopyOf(entry.file));
    if (!existsSync(pngPath)) fail(`${entryLabel}: PNG mangler på disk: ${entry.file}`);
    if (!existsSync(webPath)) {
      fail(`${entryLabel}: web-JPEG mangler på disk: ${webCopyOf(entry.file)}`);
    }
  }

  const crop = entry.crop;
  if (!crop || typeof crop !== 'object' || Array.isArray(crop)) {
    fail(`${entryLabel}: "crop" mangler`);
  } else {
    const { x, y, width, height } = crop;
    if (![x, y, width, height].every(isFiniteNumber)) {
      fail(`${entryLabel}: crop.x, crop.y, crop.width og crop.height må være endelige tall`);
    } else {
      if (x < 0 || y < 0 || width <= 0 || height <= 0) {
        fail(`${entryLabel}: crop må ha x/y ≥ 0 og width/height > 0`);
      }
      if (x + width > 1 + EPSILON || y + height > 1 + EPSILON) {
        fail(`${entryLabel}: crop strekker seg utenfor [0,1]`);
      }
    }
  }

  if (entry.model !== undefined) {
    validateModel(entry.model, entryLabel);
  }
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (error) {
  console.error(`Kunne ikke lese manifestet ${manifestPath}: ${error.message}`);
  process.exit(1);
}

if (!Array.isArray(manifest)) {
  console.error(`Manifestet ${manifestPath} må være en JSON-liste.`);
  process.exit(1);
}
if (manifest.length === 0) {
  console.error('Manifestet inneholder ingen karakterer.');
  process.exit(1);
}

const seenIds = new Map();
manifest.forEach((entry, index) => {
  validateEntry(entry, index);
  if (typeof entry?.id === 'string') {
    if (seenIds.has(entry.id)) {
      fail(`Duplikat id "${entry.id}" i oppføring ${seenIds.get(entry.id) + 1} og ${index + 1}`);
    } else {
      seenIds.set(entry.id, index);
    }
  }
});

if (errors.length > 0) {
  console.error(`Fant ${errors.length} feil i ${path.relative(process.cwd(), manifestPath) || manifestPath}:`);
  for (const message of errors) console.error(`- ${message}`);
  process.exit(1);
}

const modeled = manifest.filter((entry) => entry.model !== undefined).length;
console.log(
  `OK: ${manifest.length} karakterer, ${seenIds.size} unike id-er, ${modeled} med 3D-modell.`,
);
