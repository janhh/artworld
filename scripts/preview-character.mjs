#!/usr/bin/env node
// preview-character.mjs – visual review of manifest characters.
//
// Generates a disposable static page showing the original drawing, the exact
// normalized crop from src/characters.json, and (when present) an interactive
// Three.js preview built from the manifest's model recipe. Without a character
// id, every manifest entry is shown as a card in manifest order. The page is
// served locally with Python's http.server and deleted on Ctrl+C unless --keep
// is set.
//
// Usage: node scripts/preview-character.mjs [<character-id>] [--id <id>] [--keep]

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const MANIFEST_PATH = path.join(REPO_ROOT, 'src', 'characters.json');
const DRAWINGS_ROOT = path.join(REPO_ROOT, 'assets', 'drawings');
// Approved disposable area under /tmp/opencode/, never inside the repository.
const PREVIEW_ROOT = '/tmp/opencode';
const MODEL_MODULE = path.join(REPO_ROOT, 'src', 'character-models.js');
const THREE_MODULE = path.join(REPO_ROOT, 'src', 'vendor', 'three.module.min.js');
const PNG_PATTERN = /^\.\/assets\/drawings\/[A-Za-z0-9._-]+\.png$/;
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function die(message) {
  console.error(`Feil: ${message}`);
  process.exit(1);
}

function usage() {
  console.log(`Bruk: node scripts/preview-character.mjs [<character-id>] [--id <id>] [--keep]

Uten id vises alle karakterene fra src/characters.json som kort, i samme
rekkefølge som i manifestet. Med id vises bare den ene karakteren.

Hver visning inneholder:
  - originaltegningen fra assets/drawings/,
  - det nøyaktige, normaliserte utsnittet fra src/characters.json,
  - en interaktiv Three.js-modell når oppføringen har en gyldig "model".
    I oversikten bygges modellen først når modellpanelet åpnes.

Siden serveres lokalt på en ledig 127.0.0.1-port. Ctrl+C stopper serveren og
sletter forhåndsvisningen. --keep beholder mappen etter avslutning.

I utsnittspanelet kan du endre x, y, width og height for å teste nye
crop-verdier. Gyldige verdier tegner utsnittet på nytt og oppdaterer
metadataen med en gang. Ugyldige verdier gir en feilmelding, og det siste
gyldige utsnittet blir stående. Nullstill setter alle fire tilbake til
verdiene fra src/characters.json. Kopier crop som JSON legger de gyldige
verdiene på utklippstavlen som et objekt du kan lime inn i manifestet.
Endringene lagres ikke; oppdater manifestet manuelt når du er fornøyd.

Eksempler:
  node scripts/preview-character.mjs
  node scripts/preview-character.mjs giant-chick
  node scripts/preview-character.mjs --id rainbow-cat --keep`);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseArgs(argv) {
  let id = null;
  let keep = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      usage();
      process.exit(0);
    } else if (arg === '--keep') {
      keep = true;
    } else if (arg === '--id') {
      index += 1;
      if (index >= argv.length) die('mangler verdi etter --id');
      if (id !== null) die('karakter-id er angitt mer enn én gang');
      id = argv[index];
    } else if (arg.startsWith('-')) {
      die(`ukjent argument: ${arg} (bruk --help)`);
    } else if (id === null) {
      id = arg;
    } else {
      die(`uventet ekstra argument: ${arg}`);
    }
  }
  // A missing id means overview mode; an empty id is still an error.
  if (id !== null && !id) die('mangler karakter-id etter --id');
  if (id !== null && !ID_PATTERN.test(id)) {
    die(`ugyldig karakter-id "${id}": bruk små bokstaver, tall og bindestrek`);
  }
  return { id, keep };
}

function readManifest() {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (error) {
    die(`kunne ikke lese ${path.relative(REPO_ROOT, MANIFEST_PATH)}: ${error.message}`);
  }
  if (!Array.isArray(manifest)) die('src/characters.json må være en JSON-liste');
  return manifest;
}

function loadEntries(id) {
  const manifest = readManifest();
  if (id === null) {
    if (manifest.length === 0) die('src/characters.json inneholder ingen karakterer');
    return manifest;
  }
  const matches = manifest.filter((entry) => entry && entry.id === id);
  if (matches.length === 0) die(`fant ingen karakter med id "${id}"`);
  if (matches.length > 1) die(`id "${id}" finnes flere ganger i manifestet`);
  return [matches[0]];
}

/** Resolves the drawing inside assets/drawings and refuses any path escape. */
function resolveDrawing(entry) {
  if (!entry || typeof entry !== 'object') die('manifestet inneholder en ugyldig oppføring');
  const label = typeof entry.id === 'string' ? entry.id : '(uten id)';
  if (typeof entry.id !== 'string' || !ID_PATTERN.test(entry.id)) {
    die(`"${label}" har en ugyldig "id"`);
  }
  if (typeof entry.file !== 'string' || !PNG_PATTERN.test(entry.file)) {
    die(`"${entry.id}" har en ugyldig eller ikke-relativ "file"-sti`);
  }
  const absolute = path.resolve(REPO_ROOT, entry.file);
  const drawingsReal = fs.realpathSync(DRAWINGS_ROOT);
  let fileReal;
  try {
    fileReal = fs.realpathSync(absolute);
  } catch {
    die(`originaltegningen mangler på disk: ${entry.file}`);
  }
  if (!fileReal.startsWith(drawingsReal + path.sep)) {
    die(`"file" peker utenfor assets/drawings: ${entry.file}`);
  }
  return fileReal;
}

function findPython() {
  for (const candidate of ['python3', 'python']) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (probe.status === 0) return candidate;
  }
  die('mangler python3/python for å starte http.server');
}

/** Validates every selected entry and resolves its drawing before serving. */
function prepareRecords(entries) {
  const seen = new Map();
  return entries.map((entry) => {
    const drawing = resolveDrawing(entry);
    const pngName = path.basename(drawing);
    if (seen.has(pngName) && seen.get(pngName) !== drawing) {
      die(`to ulike kilder bruker samme filnavn: ${pngName}`);
    }
    seen.set(pngName, drawing);
    return { entry, drawing, pngName };
  });
}

function cropDefaults(entry) {
  const crop = entry.crop && typeof entry.crop === 'object' ? entry.crop : {};
  const defaults = { x: 0, y: 0, width: 1, height: 1 };
  for (const key of ['x', 'y', 'width', 'height']) {
    if (Number.isFinite(Number(crop[key]))) defaults[key] = Number(crop[key]);
  }
  return defaults;
}

function cropText(entry) {
  const defaults = cropDefaults(entry);
  return ['x', 'y', 'width', 'height']
    .map((key) => `${key}: ${defaults[key].toFixed(4)}`)
    .join(' · ');
}

function cropInput(key, value) {
  return `<label>${key}<input class="crop-input" data-key="${key}" name="${key}" type="number" step="0.001" inputmode="decimal" value="${escapeHtml(String(value))}" /></label>`;
}

function originalPanel(entry, pngName, name) {
  return `<section class="panel original-panel">
      <h2>Originaltegning</h2>
      <div class="frame"><img class="original" alt="Originaltegning: ${name}" /></div>
      <p class="note original-meta">${escapeHtml(entry.file)}</p>
    </section>`;
}

function cropPanel(entry) {
  const defaults = cropDefaults(entry);
  return `<section class="panel crop-panel">
      <h2>Utsnitt (forhåndsvisning)</h2>
      <div class="frame"><canvas class="crop-canvas"></canvas></div>
      <p class="note crop-meta">${escapeHtml(cropText(entry))}</p>
      <form class="crop-form" novalidate>
        ${cropInput('x', defaults.x)}
        ${cropInput('y', defaults.y)}
        ${cropInput('width', defaults.width)}
        ${cropInput('height', defaults.height)}
        <div class="crop-actions">
          <button type="button" class="crop-reset">Nullstill</button>
          <button type="button" class="crop-copy">Kopier crop som JSON</button>
        </div>
      </form>
      <p class="crop-error" role="alert" hidden></p>
      <p class="crop-status" role="status" aria-live="polite"></p>
      <p class="note">Standardverdiene er hentet fra <code>src/characters.json</code>. Endringer her gjelder bare denne forhåndsvisningen – oppdater manifestet manuelt når du er fornøyd.</p>
    </section>`;
}

function modelPanel(mode) {
  const body = `<div class="model-stage">
        <canvas class="model-canvas hidden"></canvas>
        <div class="empty model-empty hidden"></div>
      </div>
      <div class="controls model-controls hidden">
        <button type="button" data-view="front">Front</button>
        <button type="button" data-view="side">Side</button>
        <button type="button" data-view="back">Bak</button>
      </div>
      <p class="note model-meta">${mode === 'single' ? 'Laster …' : 'Åpne panelet for å bygge modellen.'}</p>`;
  if (mode === 'single') {
    return `<section class="panel model-panel">
      <h2>3D-modell</h2>
      ${body}
    </section>`;
  }
  return `<details class="panel model-panel">
      <summary>3D-modell</summary>
      <div class="model-body">${body}</div>
    </details>`;
}

function cardHead(entry, index) {
  return `<div class="card-head">
      <h2 class="entry-title" id="entry-${index}">${escapeHtml(entry.name ?? entry.id)}</h2>
      <p class="entry-meta"><code class="entry-id">${escapeHtml(entry.id)}</code> · ${escapeHtml(entry.behavior ?? '')} · ${escapeHtml(entry.habitat ?? '')}</p>
      <p class="model-status" data-status="pending" hidden></p>
      <p class="entry-description">${escapeHtml(entry.description ?? '')}</p>
    </div>`;
}

function buildOverviewCard(record, index) {
  const { entry, pngName } = record;
  const name = escapeHtml(entry.name ?? entry.id);
  return `<article class="card" data-entry-index="${index}" aria-labelledby="entry-${index}">
      ${cardHead(entry, index)}
      <div class="card-panels">
        ${originalPanel(entry, pngName, name)}
        ${cropPanel(entry)}
        ${modelPanel('overview')}
      </div>
    </article>`;
}

function buildPage(records, mode) {
  const isOverview = mode === 'overview';
  const serialized = JSON.stringify(
    records.map((record) => ({ entry: record.entry, png: record.pngName })),
  )
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');

  const header = isOverview
    ? `<header>
    <h1>Alle karakterer (${records.length})</h1>
    <p class="meta">Forhåndsvisning av alle oppføringene i <code>src/characters.json</code>, i manifestrekkefølge.</p>
    <p class="description">Juster utsnittet per kort og kopier de gyldige verdiene manuelt inn i manifestet. Åpne et modellpanel for å bygge 3D-modellen på nytt.</p>
    <p class="model-summary" id="model-summary" hidden></p>
  </header>`
    : (() => {
        const { entry, pngName } = records[0];
        return `<header>
    <h1>${escapeHtml(entry.name ?? entry.id)}</h1>
    <p class="meta"><code>${escapeHtml(entry.id)}</code> · ${escapeHtml(entry.behavior ?? '')} · ${escapeHtml(entry.habitat ?? '')}</p>
    <p class="description">${escapeHtml(entry.description ?? '')}</p>
  </header>`;
      })();

  const mainContent = isOverview
    ? records.map((record, index) => buildOverviewCard(record, index)).join('\n    ')
    : (() => {
        const { entry, pngName } = records[0];
        const name = escapeHtml(entry.name ?? entry.id);
        return `${originalPanel(entry, pngName, name)}
    ${cropPanel(entry)}
    ${modelPanel('single')}`;
      })();

  const clientScript = `
    import * as THREE from 'three';
    import { buildCharacterModel, isValidModelRecipe } from './src/character-models.js';

    const ENTRIES = ${serialized};
    const MODE = ${JSON.stringify(mode)};
    const CROP_KEYS = ['x', 'y', 'width', 'height'];
    const EPSILON = 1e-6;

    // Same normalized -> pixel mapping as src/characters.js.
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

    function frozenCrop(entry) {
      const base = { x: 0, y: 0, width: 1, height: 1 };
      const source = entry.crop && typeof entry.crop === 'object' ? entry.crop : {};
      for (const key of CROP_KEYS) {
        if (Number.isFinite(Number(source[key]))) base[key] = Number(source[key]);
      }
      return Object.freeze(base);
    }

    // Copy the parsed crop as a JSON object that can replace the manifest value.
    function cropAsJson(crop) {
      return JSON.stringify({ x: crop.x, y: crop.y, width: crop.width, height: crop.height });
    }

    // Fallback for browsers without the async Clipboard API (or when it is denied).
    function legacyCopy(text) {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        area.setSelectionRange(0, area.value.length);
        const copied = document.execCommand('copy');
        document.body.removeChild(area);
        return copied;
      } catch {
        return false;
      }
    }

    function copyWithFallback(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(text).then(
          () => true,
          () => legacyCopy(text),
        );
      }
      return Promise.resolve(legacyCopy(text));
    }

    function createCropController(card, record) {
      const entry = record.entry;
      const original = card.querySelector('.original');
      const cropCanvas = card.querySelector('.crop-canvas');
      const cropMeta = card.querySelector('.crop-meta');
      const cropError = card.querySelector('.crop-error');
      const cropReset = card.querySelector('.crop-reset');
      const cropCopy = card.querySelector('.crop-copy');
      const cropStatus = card.querySelector('.crop-status');
      const form = card.querySelector('.crop-form');
      const cropInputs = {};
      for (const key of CROP_KEYS) {
        cropInputs[key] = card.querySelector('.crop-input[data-key="' + key + '"]');
      }

      // Immutable generation-time defaults. Reset must never use edited state.
      const originalCrop = frozenCrop(entry);
      let currentCrop = { ...originalCrop };
      let sourceReady = false;
      let activated = false;

      function renderCrop(crop) {
        // Keep the last valid rendering while the source loads or input is invalid.
        if (!sourceReady) return;
        const region = cropToPixels(crop, original.naturalWidth, original.naturalHeight);
        const maxSize = 900;
        const scale = Math.min(1, maxSize / Math.max(region.width, region.height));
        cropCanvas.width = Math.max(1, Math.round(region.width * scale));
        cropCanvas.height = Math.max(1, Math.round(region.height * scale));
        const context = cropCanvas.getContext('2d');
        if (!context) {
          cropMeta.textContent = '2D-canvas er ikke tilgjengelig i denne nettleseren.';
          return;
        }
        context.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
        context.drawImage(
          original,
          region.x, region.y, region.width, region.height,
          0, 0, cropCanvas.width, cropCanvas.height,
        );
        cropMeta.textContent =
          'Normalisert: ' + CROP_KEYS.map((key) => key + '=' + Number(crop[key]).toFixed(4)).join(', ') +
          ' · kilde: ' + region.width + '×' + region.height + ' px' +
          ' · visning: ' + cropCanvas.width + '×' + cropCanvas.height + ' px';
      }

      function setInputs(crop) {
        for (const key of CROP_KEYS) cropInputs[key].value = String(Number(crop[key]));
      }

      function showError(message) {
        cropError.textContent = message;
        cropError.hidden = false;
      }

      function clearError() {
        cropError.textContent = '';
        cropError.hidden = true;
      }

      function setStatus(message) {
        cropStatus.textContent = message;
      }

      // Mirrors the crop rules in scripts/validate-characters.mjs.
      function parseCropInputs() {
        const values = {};
        for (const key of CROP_KEYS) {
          const raw = cropInputs[key].value.trim();
          if (raw === '') return { error: 'Alle fire verdiene må fylles ut.' };
          const value = Number(raw);
          if (!Number.isFinite(value)) return { error: '"' + key + '" må være et endelig tall.' };
          values[key] = value;
        }
        if (values.x < 0 || values.y < 0 || values.width <= 0 || values.height <= 0) {
          return { error: 'x/y må være ≥ 0 og width/height må være > 0.' };
        }
        if (values.x + values.width > 1 + EPSILON || values.y + values.height > 1 + EPSILON) {
          return { error: 'Utsnittet må ligge innenfor [0,1].' };
        }
        return { crop: values };
      }

      function applyInputs() {
        setStatus('');
        const parsed = parseCropInputs();
        if (parsed.error) {
          // Leave the last valid canvas and metadata untouched.
          showError(parsed.error);
          return;
        }
        currentCrop = parsed.crop;
        clearError();
        renderCrop(currentCrop);
      }

      for (const key of CROP_KEYS) {
        cropInputs[key].addEventListener('input', applyInputs);
      }
      cropReset.addEventListener('click', () => {
        currentCrop = { ...originalCrop };
        setInputs(originalCrop);
        clearError();
        setStatus('');
        renderCrop(currentCrop);
      });
      cropCopy.addEventListener('click', () => {
        const parsed = parseCropInputs();
        if (parsed.error) {
          showError(parsed.error);
          setStatus('Kunne ikke kopiere: rett opp verdiene først.');
          return;
        }
        const text = cropAsJson(parsed.crop);
        copyWithFallback(text).then((copied) => {
          if (copied) {
            clearError();
            setStatus('Kopiert: ' + text);
          } else {
            setStatus('Kunne ikke kopiere automatisk. Merk og kopier manuelt: ' + text);
          }
        });
      });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
      });

      function activate() {
        if (activated) return;
        activated = true;
        const finish = () => {
          if (sourceReady) return;
          sourceReady = true;
          renderCrop(currentCrop);
        };
        original.addEventListener('load', finish, { once: true });
        original.addEventListener('error', () => {
          cropMeta.textContent = 'Kunne ikke laste originalbildet.';
        }, { once: true });
        original.decoding = 'async';
        original.src = './assets/drawings/' + record.png;
        if (original.complete && original.naturalWidth > 0) finish();
      }

      return { activate };
    }

    function createModelController(card, entry) {
      const stage = card.querySelector('.model-stage');
      const canvas = card.querySelector('.model-canvas');
      const empty = card.querySelector('.model-empty');
      const controls = card.querySelector('.model-controls');
      const modelMeta = card.querySelector('.model-meta');
      let started = false;
      let paused = false;
      let frameHandle = 0;
      let lastTime = performance.now();
      let renderer = null;
      let camera = null;
      let scene = null;
      let updateCamera = null;

      function showFallback(message, meta) {
        canvas.classList.add('hidden');
        controls.classList.add('hidden');
        empty.textContent = message;
        empty.classList.remove('hidden');
        modelMeta.textContent = meta;
      }

      function frame(now) {
        frameHandle = 0;
        if (paused || !renderer) return;
        const delta = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        if (!paused && !interacted) yaw += delta * 0.28;
        updateCamera();
        renderer.render(scene, camera);
        frameHandle = requestAnimationFrame(frame);
      }

      // Camera state is shared by the drag handlers and the render loop.
      let yaw = 0.55;
      let pitch = 0.22;
      let distance = 1;
      let interacted = false;
      let dragging = false;
      let lastX = 0;
      let lastY = 0;

      function resize() {
        if (!renderer) return;
        const width = Math.max(1, Math.round(stage.clientWidth));
        const height = Math.max(1, Math.round(canvas.clientHeight || 420));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }

      function start() {
        if (started) return;
        started = true;

        if (!entry.model) {
          showFallback(
            'Ingen 3D-modell er definert for denne karakteren. Spillet bruker bildeutsnittet i bilderammen som fallback.',
            'Ingen “model”-oppskrift i src/characters.json.',
          );
          return;
        }

        const built = buildCharacterModel(entry.model, { height: 4 });
        if (!built) {
          showFallback(
            'Modelloppskriften er ugyldig. Spillet faller tilbake til bildeutsnittet i bilderammen.',
            'Ugyldig “model”-oppskrift – ingen modell ble bygget.',
          );
          return;
        }

        try {
          renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        } catch {
          renderer = null;
        }
        if (!renderer) {
          showFallback(
            'WebGL er ikke tilgjengelig i denne nettleseren. Modellen kan ikke forhåndsvises her.',
            'Kunne ikke starte WebGL-forhåndsvisning.',
          );
          return;
        }

        canvas.classList.remove('hidden');
        controls.classList.remove('hidden');
        modelMeta.textContent =
          entry.model.parts.length + ' deler · ' +
          built.size.x.toFixed(2) + ' × ' + built.size.y.toFixed(2) + ' × ' + built.size.z.toFixed(2) +
          ' enheter (forhåndsvisning 4 enheter høy).';

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0x557744, 2.4));
        const sun = new THREE.DirectionalLight(0xffffff, 2.2);
        sun.position.set(5, 9, 7);
        scene.add(sun);

        const ground = new THREE.Mesh(
          new THREE.CircleGeometry(60, 48),
          new THREE.MeshStandardMaterial({ color: 0x7fb356, roughness: 1 }),
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.01;
        scene.add(ground);

        scene.add(built.group);

        const centerY = built.size.y / 2;
        const span = Math.max(built.size.x, built.size.y, built.size.z);
        const baseDistance = span * 1.45;
        distance = baseDistance;
        camera = new THREE.PerspectiveCamera(38, 1, 0.05, 500);

        updateCamera = () => {
          const horizontal = Math.cos(pitch) * distance;
          camera.position.set(
            Math.sin(yaw) * horizontal,
            centerY + Math.sin(pitch) * distance,
            Math.cos(yaw) * horizontal,
          );
          camera.lookAt(0, centerY, 0);
        };

        if (typeof ResizeObserver === 'function') {
          new ResizeObserver(resize).observe(stage);
        }
        window.addEventListener('resize', resize);

        canvas.addEventListener('pointerdown', (event) => {
          dragging = true;
          interacted = true;
          lastX = event.clientX;
          lastY = event.clientY;
          canvas.setPointerCapture?.(event.pointerId);
        });
        canvas.addEventListener('pointermove', (event) => {
          if (!dragging) return;
          yaw -= (event.clientX - lastX) * 0.012;
          pitch = Math.min(1.25, Math.max(-0.15, pitch + (event.clientY - lastY) * 0.012));
          lastX = event.clientX;
          lastY = event.clientY;
        });
        const endDrag = () => { dragging = false; };
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);
        canvas.addEventListener('wheel', (event) => {
          event.preventDefault();
          interacted = true;
          distance = Math.min(baseDistance * 3.5, Math.max(baseDistance * 0.55, distance * (1 + event.deltaY * 0.0012)));
        }, { passive: false });

        controls.addEventListener('click', (event) => {
          const button = event.target.closest('button[data-view]');
          if (!button) return;
          interacted = true;
          yaw = { front: 0, side: Math.PI / 2, back: Math.PI }[button.dataset.view] ?? yaw;
          pitch = 0.22;
        });

        resize();
        updateCamera();
        resume();
      }

      function resume() {
        if (!renderer || frameHandle) return;
        paused = false;
        lastTime = performance.now();
        frameHandle = requestAnimationFrame(frame);
      }

      function pause() {
        paused = true;
        if (frameHandle) cancelAnimationFrame(frameHandle);
        frameHandle = 0;
      }

      return { start, resume, pause };
    }

    // Always-visible model status uses the same recipe validator as the builder
    // but never constructs geometry, a renderer or an animation loop.
    const MODEL_STATUS_LABELS = {
      valid: '3D-modell: gyldig',
      missing: '3D-modell: mangler',
      invalid: '3D-modell: ugyldig oppskrift',
    };
    function modelStatus(entry) {
      if (entry.model === undefined) return 'missing';
      return isValidModelRecipe(entry.model) ? 'valid' : 'invalid';
    }
    const statusCounts = { valid: 0, missing: 0, invalid: 0 };
    for (const record of ENTRIES) statusCounts[modelStatus(record.entry)] += 1;
    if (MODE === 'overview') {
      const summary = document.getElementById('model-summary');
      if (summary) {
        summary.textContent =
          statusCounts.valid + ' med gyldig 3D-modell · ' +
          statusCounts.missing + ' uten 3D-modell · ' +
          statusCounts.invalid + ' med ugyldig oppskrift';
        summary.hidden = false;
      }
    }

    const singleRoot = MODE === 'single' ? document.querySelector('main') : null;
    const controllers = ENTRIES.map((record, index) => {
      const card = MODE === 'single' ? singleRoot : document.querySelector('[data-entry-index="' + index + '"]');
      const status = modelStatus(record.entry);
      const badge = card.querySelector('.model-status');
      if (badge) {
        badge.dataset.status = status;
        badge.textContent = MODEL_STATUS_LABELS[status];
        badge.hidden = false;
      }
      return {
        card,
        crops: createCropController(card, record),
        model: createModelController(card, record.entry),
      };
    });

    if (MODE === 'single') {
      controllers[0].crops.activate();
      controllers[0].model.start();
    } else {
      // Only near-viewport cards decode their drawing and paint the crop.
      if (typeof IntersectionObserver === 'function') {
        const observer = new IntersectionObserver((items) => {
          for (const item of items) {
            if (!item.isIntersecting) continue;
            const controller = controllers[Number(item.target.dataset.entryIndex)];
            controller.crops.activate();
            observer.unobserve(item.target);
          }
        }, { rootMargin: '300px 0px' });
        for (const controller of controllers) observer.observe(controller.card);
      } else {
        for (const controller of controllers) controller.crops.activate();
      }

      // Models are built on first expansion and paused while collapsed.
      for (const controller of controllers) {
        const details = controller.card.querySelector('.model-panel');
        if (!details) continue;
        details.addEventListener('toggle', () => {
          if (details.open) {
            controller.model.start();
            controller.model.resume();
          } else {
            controller.model.pause();
          }
        });
      }
    }
  `;

  return `<!doctype html>
<html lang="nb">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:," />
  <title>ArtWorld-visning – ${isOverview ? `alle karakterer (${records.length})` : escapeHtml(records[0].entry.name ?? records[0].entry.id)}</title>
  <style>
    :root { color-scheme: light; --ink: #24382f; --muted: #5d6f65; --line: #d8e3da; --card: #fffdf6; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #eef4ea; color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
    header { padding: 24px clamp(16px, 4vw, 48px) 8px; }
    header h1 { margin: 0 0 4px; font-size: clamp(1.5rem, 3vw, 2.2rem); }
    header .meta { margin: 0; color: var(--muted); font-size: 0.95rem; }
    header .description { max-width: 70ch; margin: 12px 0 0; }
    main { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); padding: 16px clamp(16px, 4vw, 48px) 48px; }
    main.overview { grid-template-columns: 1fr; align-items: start; }
    .panel { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px; box-shadow: 0 8px 24px rgba(36, 56, 47, 0.06); min-width: 0; }
    .panel h2 { margin: 0 0 10px; font-size: 1.05rem; }
    .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 16px; box-shadow: 0 8px 24px rgba(36, 56, 47, 0.06); min-width: 0; display: flex; flex-direction: column; gap: 16px; }
    .card-head h2 { margin: 0 0 4px; font-size: 1.25rem; }
    .card-head .entry-meta { margin: 0; color: var(--muted); font-size: 0.9rem; }
    .card-head .entry-description { margin: 8px 0 0; }
    .model-summary { margin: 10px 0 0; color: var(--muted); font-size: 0.92rem; overflow-wrap: anywhere; }
    .model-summary[hidden] { display: none; }
    .model-status { display: inline-flex; align-items: center; gap: 6px; margin: 8px 0 0; padding: 3px 10px; border: 1px solid var(--line); border-radius: 999px; font-size: 0.82rem; font-weight: 600; }
    .model-status::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: currentColor; flex: none; }
    .model-status[data-status="valid"] { color: #256b3d; background: #e6f4e9; border-color: #b7dcc0; }
    .model-status[data-status="missing"] { color: #5d6f65; background: #f1f4f2; }
    .model-status[data-status="invalid"] { color: #a12f1f; background: #fbece9; border-color: #efc4bc; }
    .model-status[hidden] { display: none; }
    .card-panels { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
    .card-panels .panel { background: #fff; }
    .frame { display: grid; place-items: center; min-height: 220px; border-radius: 10px; background: #f4f1e8; overflow: hidden; }
    .frame img, .frame canvas { display: block; max-width: 100%; height: auto; }
    .crop-canvas { background: #fff; }
    .note { margin: 10px 0 0; color: var(--muted); font-size: 0.86rem; }
    .model-stage { position: relative; min-height: 420px; border-radius: 10px; overflow: hidden; background: linear-gradient(#d8ecf9, #eef4ea); }
    .model-canvas { display: block; width: 100%; height: 420px; touch-action: none; cursor: grab; }
    .model-canvas:active { cursor: grabbing; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .controls button { border: 1px solid var(--line); background: #fff; color: var(--ink); border-radius: 999px; padding: 6px 14px; font: inherit; font-size: 0.9rem; cursor: pointer; }
    .controls button:hover { background: #eef4ea; }
    .crop-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 8px; margin-top: 14px; align-items: end; }
    .crop-form label { display: flex; flex-direction: column; gap: 4px; min-width: 0; color: var(--muted); font-size: 0.8rem; }
    .crop-form input { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: #fff; color: var(--ink); font: inherit; font-size: 0.95rem; }
    .crop-form button { border: 1px solid var(--line); background: #fff; color: var(--ink); border-radius: 999px; padding: 6px 14px; font: inherit; font-size: 0.9rem; cursor: pointer; }
    .crop-form button:hover { background: #eef4ea; }
    .crop-actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; }
    .crop-error { margin: 10px 0 0; color: #a12f1f; font-size: 0.9rem; }
    .crop-error[hidden] { display: none; }
    .crop-status { margin: 8px 0 0; color: var(--ink); font-size: 0.9rem; overflow-wrap: anywhere; }
    .crop-status:empty { display: none; }
    details.model-panel summary { cursor: pointer; font-weight: 600; font-size: 1.05rem; list-style: none; }
    details.model-panel summary::-webkit-details-marker { display: none; }
    details.model-panel summary::before { content: '▸ '; }
    details.model-panel[open] summary::before { content: '▾ '; }
    details.model-panel .model-body { margin-top: 12px; }
    .empty { display: grid; place-items: center; padding: 24px; text-align: center; color: var(--muted); }
    .hidden { display: none !important; }
    code { background: #eef4ea; border-radius: 4px; padding: 1px 5px; }
  </style>
</head>
<body>
  ${header}
  <main class="${isOverview ? 'overview' : 'single'}">
    ${mainContent}
  </main>
  <script type="importmap">
    { "imports": { "three": "./src/vendor/three.module.min.js" } }
  </script>
  <script type="module">${clientScript}</script>
</body>
</html>
`;
}

function copyIntoPreview(previewDir, records, mode) {
  const drawingsDir = path.join(previewDir, 'assets', 'drawings');
  fs.mkdirSync(drawingsDir, { recursive: true });
  fs.mkdirSync(path.join(previewDir, 'src', 'vendor'), { recursive: true });

  // Stage each distinct source drawing exactly once, even when entries share it.
  const copied = new Set();
  for (const record of records) {
    if (copied.has(record.drawing)) continue;
    copied.add(record.drawing);
    fs.copyFileSync(record.drawing, path.join(drawingsDir, record.pngName));
  }

  fs.copyFileSync(MODEL_MODULE, path.join(previewDir, 'src', 'character-models.js'));
  fs.copyFileSync(THREE_MODULE, path.join(previewDir, 'src', 'vendor', 'three.module.min.js'));
  fs.writeFileSync(path.join(previewDir, 'index.html'), buildPage(records, mode), 'utf8');
}

function main() {
  const { id, keep } = parseArgs(process.argv.slice(2));
  const mode = id === null ? 'overview' : 'single';
  const records = prepareRecords(loadEntries(id));
  const python = findPython();

  fs.mkdirSync(PREVIEW_ROOT, { recursive: true });
  const label = id === null ? 'artworld-preview-all-' : `artworld-preview-${id}-`;
  const previewDir = fs.mkdtempSync(path.join(PREVIEW_ROOT, label));
  if (!path.resolve(previewDir).startsWith(path.resolve(PREVIEW_ROOT) + path.sep)) {
    die('intern feil: forhåndsvisningsmappen ligger utenfor ' + PREVIEW_ROOT);
  }

  let server = null;
  let stopping = false;

  function cleanup(removeDirectory) {
    if (server && server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM');
    }
    if (removeDirectory) {
      try {
        fs.rmSync(previewDir, { recursive: true, force: true });
      } catch (error) {
        console.error(`Advarsel: kunne ikke slette ${previewDir}: ${error.message}`);
      }
    }
  }

  function stop(code) {
    if (stopping) return;
    stopping = true;
    cleanup(!keep);
    if (keep) console.log(`Forhåndsvisningen er beholdt: ${previewDir}`);
    process.exit(code);
  }

  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));

  try {
    copyIntoPreview(previewDir, records, mode);
  } catch (error) {
    cleanup(true);
    die(`kunne ikke lage forhåndsvisningen: ${error.message}`);
  }

  if (mode === 'overview') {
    console.log(`Lager forhåndsvisning av ${records.length} karakterer i manifestrekkefølge …`);
  } else {
    console.log(`Lager forhåndsvisning av "${records[0].entry.id}" (${records[0].entry.name ?? ''}) …`);
  }
  console.log(`Mappe: ${previewDir}`);

  try {
    server = spawn(python, ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1', '--directory', previewDir], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    cleanup(true);
    die(`kunne ikke starte ${python} -m http.server: ${error.message}`);
  }

  let output = '';
  let announced = false;
  const announce = () => {
    if (announced) return;
    const match = output.match(/port (\d+)/i);
    if (!match) return;
    announced = true;
    const url = `http://127.0.0.1:${match[1]}/`;
    console.log(`Server: ${url}`);
    console.log(
      keep
        ? 'Ctrl+C stopper serveren; --keep beholder mappen etter avslutning.'
        : 'Ctrl+C stopper serveren og sletter forhåndsvisningen.',
    );
  };

  server.stdout.on('data', (chunk) => { output += chunk.toString(); announce(); });
  server.stderr.on('data', (chunk) => { output += chunk.toString(); announce(); });
  server.on('error', (error) => {
    cleanup(true);
    die(`kunne ikke starte ${python} -m http.server: ${error.message}`);
  });
  server.on('exit', (code, signal) => {
    if (stopping) return;
    cleanup(!keep);
    die(`http.server stoppet uventet (${signal ?? code})`);
  });

  const timeout = setTimeout(() => {
    if (!announced) {
      cleanup(true);
      die('http.server startet ikke innen 10 sekunder');
    }
  }, 10000);
  timeout.unref?.();
}

main();
