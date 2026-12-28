#!/usr/bin/env node
// preview-character.mjs – visual review of one manifest character.
//
// Generates a disposable static page showing the original drawing, the exact
// normalized crop from src/characters.json, and (when present) an interactive
// Three.js preview built from the manifest's model recipe. The page is served
// locally with Python's http.server and deleted on Ctrl+C unless --keep is set.
//
// Usage: node scripts/preview-character.mjs <character-id> [--keep]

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
  console.log(`Bruk: node scripts/preview-character.mjs <character-id> [--keep]

Lager en midlertidig nettside under ${PREVIEW_ROOT}/ som viser:
  - originaltegningen fra assets/drawings/,
  - det nøyaktige, normaliserte utsnittet fra src/characters.json,
  - en interaktiv Three.js-modell når oppføringen har en gyldig "model".

Siden serveres lokalt på en ledig 127.0.0.1-port. Ctrl+C stopper serveren og
sletter forhåndsvisningen. --keep beholder mappen etter avslutning.

Eksempel:
  node scripts/preview-character.mjs giant-chick
  node scripts/preview-character.mjs rainbow-cat --keep`);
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
  if (!id) die('mangler karakter-id (bruk --help)');
  if (!ID_PATTERN.test(id)) {
    die(`ugyldig karakter-id "${id}": bruk små bokstaver, tall og bindestrek`);
  }
  return { id, keep };
}

function loadEntry(id) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (error) {
    die(`kunne ikke lese ${path.relative(REPO_ROOT, MANIFEST_PATH)}: ${error.message}`);
  }
  if (!Array.isArray(manifest)) die('src/characters.json må være en JSON-liste');
  const matches = manifest.filter((entry) => entry && entry.id === id);
  if (matches.length === 0) die(`fant ingen karakter med id "${id}"`);
  if (matches.length > 1) die(`id "${id}" finnes flere ganger i manifestet`);
  const entry = matches[0];
  if (typeof entry.file !== 'string' || !PNG_PATTERN.test(entry.file)) {
    die(`"${id}" har en ugyldig eller ikke-relativ "file"-sti`);
  }
  return entry;
}

/** Resolves the drawing inside assets/drawings and refuses any path escape. */
function resolveDrawing(entry) {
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

function buildPage(entry, pngName) {
  const entryJson = JSON.stringify(entry).replaceAll('<', '\\u003c');
  const name = escapeHtml(entry.name ?? entry.id);
  const description = escapeHtml(entry.description ?? '');
  const id = escapeHtml(entry.id);
  const behavior = escapeHtml(entry.behavior ?? '');
  const habitat = escapeHtml(entry.habitat ?? '');
  const crop = entry.crop ?? {};
  const cropText = ['x', 'y', 'width', 'height']
    .map((key) => `${key}: ${Number(crop[key]).toFixed(4)}`)
    .join(' · ');

  return `<!doctype html>
<html lang="nb">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ArtWorld-visning – ${name}</title>
  <style>
    :root { color-scheme: light; --ink: #24382f; --muted: #5d6f65; --line: #d8e3da; --card: #fffdf6; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #eef4ea; color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
    header { padding: 24px clamp(16px, 4vw, 48px) 8px; }
    header h1 { margin: 0 0 4px; font-size: clamp(1.5rem, 3vw, 2.2rem); }
    header .meta { margin: 0; color: var(--muted); font-size: 0.95rem; }
    header .description { max-width: 70ch; margin: 12px 0 0; }
    main { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); padding: 16px clamp(16px, 4vw, 48px) 48px; }
    .panel { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px; box-shadow: 0 8px 24px rgba(36, 56, 47, 0.06); min-width: 0; }
    .panel h2 { margin: 0 0 10px; font-size: 1.05rem; }
    .frame { display: grid; place-items: center; min-height: 220px; border-radius: 10px; background: #f4f1e8; overflow: hidden; }
    .frame img, .frame canvas { display: block; max-width: 100%; height: auto; }
    #crop { background: #fff; }
    .note { margin: 10px 0 0; color: var(--muted); font-size: 0.86rem; }
    .model-stage { position: relative; min-height: 420px; border-radius: 10px; overflow: hidden; background: linear-gradient(#d8ecf9, #eef4ea); }
    #model { display: block; width: 100%; height: 420px; touch-action: none; cursor: grab; }
    #model:active { cursor: grabbing; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .controls button { border: 1px solid var(--line); background: #fff; color: var(--ink); border-radius: 999px; padding: 6px 14px; font: inherit; font-size: 0.9rem; cursor: pointer; }
    .controls button:hover { background: #eef4ea; }
    .empty { display: grid; place-items: center; padding: 24px; text-align: center; color: var(--muted); }
    .hidden { display: none !important; }
    code { background: #eef4ea; border-radius: 4px; padding: 1px 5px; }
  </style>
</head>
<body>
  <header>
    <h1>${name}</h1>
    <p class="meta"><code>${id}</code> · ${behavior} · ${habitat}</p>
    <p class="description">${description}</p>
  </header>
  <main>
    <section class="panel">
      <h2>Originaltegning</h2>
      <div class="frame"><img id="original" src="./assets/drawings/${escapeHtml(pngName)}" alt="Originaltegning: ${name}" /></div>
      <p class="note" id="original-meta">${escapeHtml(entry.file)}</p>
    </section>
    <section class="panel">
      <h2>Utsnitt fra manifestet</h2>
      <div class="frame"><canvas id="crop"></canvas></div>
      <p class="note" id="crop-meta">${cropText}</p>
    </section>
    <section class="panel">
      <h2>3D-modell</h2>
      <div class="model-stage" id="model-stage">
        <canvas id="model" class="hidden"></canvas>
        <div class="empty hidden" id="model-empty"></div>
      </div>
      <div class="controls hidden" id="model-controls">
        <button type="button" data-view="front">Front</button>
        <button type="button" data-view="side">Side</button>
        <button type="button" data-view="back">Bak</button>
      </div>
      <p class="note" id="model-meta">Laster …</p>
    </section>
  </main>
  <script type="importmap">
    { "imports": { "three": "./src/vendor/three.module.min.js" } }
  </script>
  <script type="module">
    import * as THREE from 'three';
    import { buildCharacterModel } from './src/character-models.js';

    const entry = ${entryJson};
    const cropCanvas = document.getElementById('crop');
    const cropMeta = document.getElementById('crop-meta');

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

    const source = new Image();
    source.decoding = 'async';
    source.onload = () => {
      const region = cropToPixels(entry.crop, source.naturalWidth, source.naturalHeight);
      const maxSize = 900;
      const scale = Math.min(1, maxSize / Math.max(region.width, region.height));
      cropCanvas.width = Math.max(1, Math.round(region.width * scale));
      cropCanvas.height = Math.max(1, Math.round(region.height * scale));
      const context = cropCanvas.getContext('2d');
      if (!context) {
        cropMeta.textContent = '2D-canvas er ikke tilgjengelig i denne nettleseren.';
        return;
      }
      context.drawImage(
        source,
        region.x, region.y, region.width, region.height,
        0, 0, cropCanvas.width, cropCanvas.height,
      );
      cropMeta.textContent =
        'Normalisert: ' + ['x', 'y', 'width', 'height']
          .map((key) => key + '=' + Number(entry.crop?.[key]).toFixed(4)).join(', ') +
        ' · kilde: ' + region.width + '×' + region.height + ' px' +
        ' · visning: ' + cropCanvas.width + '×' + cropCanvas.height + ' px';
    };
    source.onerror = () => {
      cropMeta.textContent = 'Kunne ikke laste originalbildet.';
    };
    source.src = './assets/drawings/${escapeHtml(pngName)}';

    const stage = document.getElementById('model-stage');
    const canvas = document.getElementById('model');
    const empty = document.getElementById('model-empty');
    const controls = document.getElementById('model-controls');
    const modelMeta = document.getElementById('model-meta');

    const built = entry.model ? buildCharacterModel(entry.model, { height: 4 }) : null;

    if (!entry.model) {
      empty.textContent = 'Ingen 3D-modell er definert for denne karakteren. Spillet bruker bildeutsnittet i bilderammen som fallback.';
      empty.classList.remove('hidden');
      modelMeta.textContent = 'Ingen “model”-oppskrift i src/characters.json.';
    } else if (!built) {
      empty.textContent = 'Modelloppskriften er ugyldig. Spillet faller tilbake til bildeutsnittet i bilderammen.';
      empty.classList.remove('hidden');
      modelMeta.textContent = 'Ugyldig “model”-oppskrift – ingen modell ble bygget.';
    } else {
      canvas.classList.remove('hidden');
      controls.classList.remove('hidden');
      modelMeta.textContent =
        entry.model.parts.length + ' deler · ' +
        built.size.x.toFixed(2) + ' × ' + built.size.y.toFixed(2) + ' × ' + built.size.z.toFixed(2) +
        ' enheter (forhåndsvisning 4 enheter høy).';

      let renderer = null;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      } catch {
        canvas.classList.add('hidden');
        controls.classList.add('hidden');
        empty.textContent = 'WebGL er ikke tilgjengelig i denne nettleseren. Modellen kan ikke forhåndsvises her.';
        empty.classList.remove('hidden');
        modelMeta.textContent = 'Kunne ikke starte WebGL-forhåndsvisning.';
      }

      if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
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
      const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 500);
      let yaw = 0.55;
      let pitch = 0.22;
      let distance = baseDistance;
      let interacted = false;
      let dragging = false;
      let lastX = 0;
      let lastY = 0;

      function updateCamera() {
        const horizontal = Math.cos(pitch) * distance;
        camera.position.set(
          Math.sin(yaw) * horizontal,
          centerY + Math.sin(pitch) * distance,
          Math.cos(yaw) * horizontal,
        );
        camera.lookAt(0, centerY, 0);
      }

      function resize() {
        const width = Math.max(1, Math.round(stage.clientWidth));
        const height = Math.max(1, Math.round(canvas.clientHeight || 420));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }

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

      let lastTime = performance.now();
      function frame(now) {
        const delta = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        if (!interacted) yaw += delta * 0.28;
        updateCamera();
        renderer.render(scene, camera);
        requestAnimationFrame(frame);
      }

      resize();
      updateCamera();
      requestAnimationFrame(frame);
      }
    }
  </script>
</body>
</html>
`;
}

function copyIntoPreview(previewDir, entry) {
  const drawing = resolveDrawing(entry);
  const pngName = path.basename(drawing);
  fs.mkdirSync(path.join(previewDir, 'assets', 'drawings'), { recursive: true });
  fs.mkdirSync(path.join(previewDir, 'src', 'vendor'), { recursive: true });
  fs.copyFileSync(drawing, path.join(previewDir, 'assets', 'drawings', pngName));
  fs.copyFileSync(MODEL_MODULE, path.join(previewDir, 'src', 'character-models.js'));
  fs.copyFileSync(THREE_MODULE, path.join(previewDir, 'src', 'vendor', 'three.module.min.js'));
  fs.writeFileSync(path.join(previewDir, 'index.html'), buildPage(entry, pngName), 'utf8');
  return pngName;
}

function main() {
  const { id, keep } = parseArgs(process.argv.slice(2));
  const entry = loadEntry(id);
  const python = findPython();

  fs.mkdirSync(PREVIEW_ROOT, { recursive: true });
  const previewDir = fs.mkdtempSync(path.join(PREVIEW_ROOT, `artworld-preview-${id}-`));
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
    copyIntoPreview(previewDir, entry);
  } catch (error) {
    cleanup(true);
    die(`kunne ikke lage forhåndsvisningen: ${error.message}`);
  }

  console.log(`Lager forhåndsvisning av "${entry.id}" (${entry.name ?? ''}) …`);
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
