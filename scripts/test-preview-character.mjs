#!/usr/bin/env node
// test-preview-character.mjs – generated-site/headless-Chrome regression tests
// for scripts/preview-character.mjs. Uses only Node, the real generator and an
// installed Chrome/Chromium; all servers and disposable directories are removed.
//
// Usage: node scripts/test-preview-character.mjs
// Set CHROME=/path/to/chrome to override binary discovery.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const PREVIEW = path.join(REPO_ROOT, 'scripts', 'preview-character.mjs');
const MANIFEST = path.join(REPO_ROOT, 'src', 'characters.json');
const MODEL_MODULE = path.join(REPO_ROOT, 'src', 'character-models.js');
const THREE_MODULE = path.join(REPO_ROOT, 'src', 'vendor', 'three.module.min.js');
const TMP_ROOT = '/tmp/opencode';

const results = [];
let failures = 0;
const cleanupDirs = [];
const liveChildren = new Set();

function check(name, fn) {
  try {
    fn();
    results.push(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    results.push(`FAIL ${name}: ${error.message}`);
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    results.push(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    results.push(`FAIL ${name}: ${error.message}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const candidate of ['google-chrome', 'chromium', 'chromium-browser']) {
    const probe = spawnSync('which', [candidate], { encoding: 'utf8' });
    if (probe.status === 0 && probe.stdout.trim()) return probe.stdout.trim();
  }
  throw new Error('fant ingen Chrome/Chromium; sett CHROME=/sti/til/chrome');
}

function waitForExit(child, timeout = 8000) {
  if (child.exitCode !== null) return Promise.resolve(child.exitCode);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('prosessen avsluttet ikke')), timeout);
    child.once('exit', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

async function stopPreview(child) {
  if (child.exitCode !== null) return child.exitCode;
  child.kill('SIGINT');
  return waitForExit(child);
}

async function startPreview(args, { script = PREVIEW, cwd = REPO_ROOT } = {}) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  liveChildren.add(child);
  let output = '';
  let errors = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { errors += chunk.toString(); });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (/Server: (http:\/\/127\.0\.0\.1:\d+\/)/.test(output) && /Mappe: (.+)/.test(output)) break;
    if (child.exitCode !== null) break;
    await sleep(100);
  }
  const url = output.match(/Server: (http:\/\/127\.0\.0\.1:\d+\/)/)?.[1];
  const dir = output.match(/Mappe: (.+)/)?.[1]?.trim();
  if (!url || !dir) {
    child.kill('SIGKILL');
    throw new Error(`forhåndsvisningen startet ikke.\nstdout:\n${output}\nstderr:\n${errors}`);
  }
  return { child, url, dir, output: () => output, errors: () => errors };
}

function prepareHarnessDir(dir, manifestPath = MANIFEST) {
  fs.copyFileSync(manifestPath, path.join(dir, 'src', 'characters.json'));
  cleanupDirs.push(dir);
}

function runChrome(chrome, url, { windowSize, budget = 30000 } = {}) {
  const userDataDir = fs.mkdtempSync(path.join(TMP_ROOT, 'artworld-chrome-test-'));
  cleanupDirs.push(userDataDir);
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--enable-logging=stderr',
    '--v=0',
    `--user-data-dir=${userDataDir}`,
    `--window-size=${windowSize}`,
    `--virtual-time-budget=${budget}`,
    '--dump-dom',
    url,
  ];
  const result = spawnSync(chrome, args, { encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
  return { status: result.status, dom: result.stdout || '', stderr: result.stderr || '' };
}

function parseHarness(dom) {
  const match = dom.match(/RESULTSTART\n([\s\S]*?)\nRESULTEND/);
  assert.ok(match, 'test-harnessen skrev ikke noe resultat');
  const data = JSON.parse(match[1]);
  const failed = data.filter((item) => !item.ok);
  assert.equal(failed.length, 0, failed.map((item) => `${item.name}: ${item.detail}`).join(' | '));
  return data;
}

function unexpectedConsole(stderr) {
  const bad = [];
  for (const line of stderr.split('\n')) {
    if (!line.includes('INFO:CONSOLE')) continue;
    // The only expected message is THREE's explicit unavailable-WebGL notice.
    if (line.includes('THREE.WebGLRenderer:')) continue;
    bad.push(line.trim());
  }
  if (/Failed to load resource/i.test(stderr)) bad.push('failed resource request');
  return bad;
}

const OVERVIEW_HARNESS = `<!doctype html>
<html><head><meta charset="utf-8"><title>harness</title></head>
<body>
<iframe id="lazy" src="./index.html" style="width:1200px;height:700px;border:0"></iframe>
<iframe id="frame" src="./index.html" style="width:1200px;height:40000px;border:0"></iframe>
<iframe id="mid" src="./index.html" style="width:1000px;height:900px;border:0"></iframe>
<iframe id="mobile" src="./index.html" style="width:390px;height:900px;border:0"></iframe>
<pre id="result">pending</pre>
<script>
const out = [];
function check(name, ok, detail) { out.push({ name, ok: !!ok, detail: String(detail ?? '') }); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function trackCount(value) { return value.split(' ').filter(Boolean).length; }
function panelTops(card) { return [...card.querySelector('.card-panels').children].map((el) => Math.round(el.getBoundingClientRect().top)); }
function finish() { document.getElementById('result').textContent = 'RESULTSTART\\n' + JSON.stringify(out, null, 1) + '\\nRESULTEND'; }

async function waitFor(fn, attempts = 100) {
  for (let i = 0; i < attempts; i += 1) { if (fn()) return true; await sleep(100); }
  return false;
}

async function run() {
  const frame = document.getElementById('frame');
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  const scriptErrors = [];
  win.addEventListener('error', (event) => {
    if (event.message) scriptErrors.push('error: ' + event.message);
    else if (event.target && (event.target.src || event.target.href)) scriptErrors.push('resource: ' + (event.target.src || event.target.href));
  }, true);
  win.addEventListener('unhandledrejection', (event) => scriptErrors.push('rejection: ' + String(event.reason)));
  const originalConsoleError = win.console.error.bind(win.console);
  win.console.error = (...args) => {
    scriptErrors.push('console.error: ' + args.map((value) => String(value)).join(' '));
    originalConsoleError(...args);
  };
  const cards = [...doc.querySelectorAll('.card')];
  const manifest = await (await fetch('./src/characters.json')).json();
  check('cardCount', cards.length === manifest.length, cards.length);
  const ids = cards.map((c) => c.querySelector('.entry-id').textContent.trim());
  check('manifestOrder', JSON.stringify(ids) === JSON.stringify(manifest.map((e) => e.id)), ids.length);
  check('everyCardStructure', cards.every((c) =>
    c.querySelector('.entry-title') && c.querySelector('.original') &&
    c.querySelectorAll('.crop-input').length === 4 && c.querySelector('.model-panel')), 'structure');

  // Model status must be readable before any model panel is expanded.
  await waitFor(() => cards.every((c) => {
    const badge = c.querySelector('.model-status');
    return badge && !badge.hidden && badge.dataset.status !== 'pending';
  }));
  const statusOf = (id) => cards.find((c) => c.querySelector('.entry-id').textContent.trim() === id).querySelector('.model-status');
  check('statusBadgesVisibleBeforeExpansion', cards.every((c) => {
    const badge = c.querySelector('.model-status');
    return badge && !badge.hidden && badge.textContent.trim().length > 0;
  }), cards.map((c) => c.querySelector('.model-status').dataset.status).join(','));
  check('statusBadgesMatchRecipes', statusOf('rainbow-unicorn').dataset.status === 'valid' && statusOf('rainbow-unicorn').textContent.includes('gyldig') && statusOf('giant-chick').dataset.status === 'valid' && statusOf('rainbow-cat').dataset.status === 'missing' && statusOf('rainbow-cat').textContent.includes('mangler'), 'recipes');
  const summary = doc.getElementById('model-summary');
  // Derive the expected summary from the manifest so content batches do not
  // require editing brittle numeric counts in this test.
  const looksValid = (m) => m && m.version === 1 && Array.isArray(m.parts) &&
    m.parts.length > 0 && m.parts.length <= 40 &&
    m.parts.every((p) => p && ['sphere', 'box', 'cylinder', 'cone'].includes(p.type) &&
      typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color));
  const validCount = manifest.filter((e) => looksValid(e.model)).length;
  const invalidCount = manifest.filter((e) => e.model && !looksValid(e.model)).length;
  const missingCount = manifest.filter((e) => !e.model).length;
  check('statusSummaryVisibleBeforeExpansion', summary && !summary.hidden && summary.textContent.includes(validCount + ' med gyldig 3D-modell') && summary.textContent.includes(missingCount + ' uten 3D-modell') && summary.textContent.includes(invalidCount + ' med ugyldig oppskrift'), summary ? summary.textContent : 'missing');
  check('statusBeforeExpansionNoOpenPanels', doc.querySelectorAll('details[open]').length === 0, doc.querySelectorAll('details[open]').length);

  // Lazy activation: a realistic 700 px viewport paints only nearby cards.
  const lazyFrame = document.getElementById('lazy');
  const lazyDoc = lazyFrame.contentDocument;
  const lazyCards = [...lazyDoc.querySelectorAll('.card')];
  const lazyActivated = () => lazyCards.filter((c) => c.querySelector('.crop-meta').textContent.includes('Normalisert:')).length;
  let initialActivated = 0;
  for (let i = 0; i < 30; i += 1) {
    initialActivated = lazyActivated();
    if (initialActivated > 0) break;
    await sleep(100);
  }
  await sleep(300);
  initialActivated = lazyActivated();
  check('lazyInitialActivationLimited', initialActivated > 0 && initialActivated < 10 && initialActivated < lazyCards.length, initialActivated + '/' + lazyCards.length);
  check('lazyUnactivatedCardsHaveNoCrop', lazyCards.some((c) => !c.querySelector('.crop-meta').textContent.includes('Normalisert:')), 'remaining lazy');

  // The tall viewport then activates the complete manifest for full coverage.
  await waitFor(() => cards.every((c) => c.querySelector('.crop-meta').textContent.includes('Normalisert:')));
  const unpainted = cards.filter((c) => !c.querySelector('.crop-meta').textContent.includes('Normalisert:'));
  check('fullCoverageAfterViewportExpansion', unpainted.length === 0, unpainted.map((c) => c.querySelector('.entry-id').textContent).join(','));
  check('allCropCanvasesSized', cards.every((c) => {
    const cv = c.querySelector('.crop-canvas');
    return cv.width > 1 && cv.height > 1;
  }), 'sizes');
  check('allOriginalsLoaded', cards.every((c) => {
    const img = c.querySelector('.original');
    return img.complete && img.naturalWidth > 0;
  }), 'originals');

  let defaultsOk = true;
  cards.forEach((c, i) => {
    const crop = manifest[i].crop || {};
    const got = {};
    c.querySelectorAll('.crop-input').forEach((input) => { got[input.dataset.key] = Number(input.value); });
    for (const key of ['x', 'y', 'width', 'height']) {
      if (Number.isFinite(Number(crop[key])) && Number(got[key]) !== Number(crop[key])) defaultsOk = false;
    }
  });
  check('cropDefaultsMatchManifest', defaultsOk, 'defaults');

  const shareIndexes = manifest.map((e, i) => e.file.includes('IMG_5978') ? i : -1).filter((i) => i >= 0).slice(0, 2);
  const otherIndex = manifest.findIndex((e) => !e.file.includes('IMG_5978'));
  const cardA = cards[shareIndexes[0]];
  const cardB = cards[shareIndexes[1]];
  const cardC = cards[otherIndex];
  const canvasA = cardA.querySelector('.crop-canvas');
  const canvasB = cardB.querySelector('.crop-canvas');
  const baselineA = [canvasA.width, canvasA.height];
  const baselineB = [canvasB.width, canvasB.height];
  const metaB = cardB.querySelector('.crop-meta').textContent;
  const metaC = cardC.querySelector('.crop-meta').textContent;
  const inputA = (key) => cardA.querySelector('.crop-input[data-key="' + key + '"]');

  inputA('x').value = '0.1';
  inputA('x').dispatchEvent(new win.Event('input', { bubbles: true }));
  inputA('width').value = '0.45';
  inputA('width').dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  check('validEditChangedCanvasA', canvasA.width !== baselineA[0] || canvasA.height !== baselineA[1], canvasA.width + 'x' + canvasA.height);
  check('validEditMetaA', cardA.querySelector('.crop-meta').textContent.includes('x=0.1000') && cardA.querySelector('.crop-meta').textContent.includes('width=0.4500'), cardA.querySelector('.crop-meta').textContent);
  check('cardBUnchangedAfterEdit', canvasB.width === baselineB[0] && canvasB.height === baselineB[1] && cardB.querySelector('.crop-meta').textContent === metaB, 'B');
  check('cardCUnchangedAfterEdit', cardC.querySelector('.crop-meta').textContent === metaC, 'C');

  const validSize = [canvasA.width, canvasA.height];
  inputA('width').value = '2';
  inputA('width').dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  check('invalidKeepsLastCanvas', canvasA.width === validSize[0] && canvasA.height === validSize[1], canvasA.width + 'x' + canvasA.height);
  check('invalidShowsError', !cardA.querySelector('.crop-error').hidden, cardA.querySelector('.crop-error').textContent);

  inputA('width').value = '0.5';
  inputA('width').dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  cardA.querySelector('.crop-copy').click();
  await sleep(400);
  const status = cardA.querySelector('.crop-status').textContent;
  const copiedOk = status.startsWith('Kopiert:') && status.includes('"width":0.5');
  const fallbackOk = status.includes('Merk og kopier manuelt') && status.includes('"width":0.5');
  check('copyExportsCurrentCrop', copiedOk || fallbackOk, status);
  check('copyDidNotChangeOthers', cardB.querySelector('.crop-meta').textContent === metaB, 'B');

  cardA.querySelector('.crop-reset').click();
  await sleep(100);
  const manifestX = Number((manifest[shareIndexes[0]].crop || {}).x || 0);
  check('resetRestoresManifestCropA', Math.abs(Number(inputA('x').value) - manifestX) < 1e-9, inputA('x').value + ' vs ' + manifestX);
  check('resetRestoresCanvasA', canvasA.width === baselineA[0] && canvasA.height === baselineA[1], canvasA.width + 'x' + canvasA.height);
  check('resetDoesNotChangeB', canvasB.width === baselineB[0] && cardB.querySelector('.crop-meta').textContent === metaB, 'B');

  const uniIndex = manifest.findIndex((e) => e.id === 'rainbow-unicorn');
  const chickIndex = manifest.findIndex((e) => e.id === 'giant-chick');
  const uniCard = cards[uniIndex];
  const chickCard = cards[chickIndex];
  check('collapsedModelNotBuilt', uniCard.querySelector('.model-canvas').classList.contains('hidden') && uniCard.querySelector('.model-meta').textContent.includes('Åpne panelet'), uniCard.querySelector('.model-meta').textContent);
  const noModelIndex = manifest.findIndex((e) => !e.model);

  async function expand(card) {
    card.querySelector('.model-panel').open = true;
    await sleep(800);
    const meta = card.querySelector('.model-meta').textContent;
    const empty = card.querySelector('.model-empty');
    const canvas = card.querySelector('.model-canvas');
    const webglFallback = !empty.classList.contains('hidden') && empty.textContent.includes('WebGL');
    const invalidFallback = !empty.classList.contains('hidden') && empty.textContent.includes('ugyldig');
    const built = !canvas.classList.contains('hidden') || webglFallback || invalidFallback;
    return { built, meta };
  }
  for (const [name, card] of [['rainbow-unicorn', uniCard], ['giant-chick', chickCard]]) {
    const r = await expand(card);
    check('modelExpansion-' + name, r.built && !r.meta.includes('Åpne panelet'), r.meta);
  }
  const noModelCard = cards[noModelIndex];
  await expand(noModelCard);
  check('noModelFallback', !noModelCard.querySelector('.model-empty').classList.contains('hidden') && noModelCard.querySelector('.model-empty').textContent.includes('Ingen 3D-modell'), noModelCard.querySelector('.model-empty').textContent);
  uniCard.querySelector('.model-panel').open = false;
  await sleep(100);
  check('modelPanelCloses', uniCard.querySelector('.model-panel').open === false, 'closed');

  // Layout: characters always get one row each; their three panels share a row
  // when the width allows and stack on narrow screens.
  const wideMain = doc.querySelector('main.overview');
  const wideTracks = trackCount(win.getComputedStyle(wideMain).gridTemplateColumns);
  check('overviewWideOneCharacterPerRow', wideTracks === 1, wideTracks);
  const widePanelTops = panelTops(cards[0]);
  check('overviewWidePanelsSideBySide', widePanelTops.length === 3 && new Set(widePanelTops).size === 1, widePanelTops.join(','));
  check('overviewWideNoHorizontalOverflow', doc.documentElement.scrollWidth <= win.innerWidth + 1, doc.documentElement.scrollWidth + ' vs ' + win.innerWidth);

  const midFrame = document.getElementById('mid');
  const midDoc = midFrame.contentDocument;
  const midWin = midFrame.contentWindow;
  await waitFor(() => midDoc.querySelectorAll('.card').length === manifest.length);
  const midMain = midDoc.querySelector('main.overview');
  const midTracks = trackCount(midWin.getComputedStyle(midMain).gridTemplateColumns);
  check('overviewIntermediateOneCharacterPerRow', midTracks === 1, midTracks);
  const midCard = midDoc.querySelector('.card');
  const midPanelTops = panelTops(midCard);
  check('overviewIntermediatePanelsSideBySide', midPanelTops.length === 3 && new Set(midPanelTops).size === 1, midPanelTops.join(','));
  check('overviewIntermediateNoHorizontalOverflow', midDoc.documentElement.scrollWidth <= midWin.innerWidth + 1, midDoc.documentElement.scrollWidth + ' vs ' + midWin.innerWidth);

  const mobileFrame = document.getElementById('mobile');
  const mobileDoc = mobileFrame.contentDocument;
  const mobileWin = mobileFrame.contentWindow;
  await waitFor(() => mobileDoc.querySelectorAll('.card').length === manifest.length);
  const mobileMain = mobileDoc.querySelector('main.overview');
  const columns = trackCount(mobileWin.getComputedStyle(mobileMain).gridTemplateColumns);
  check('responsiveSingleColumn', columns === 1, columns);
  const mobileCard = mobileDoc.querySelector('.card');
  const mobilePanelTracks = trackCount(mobileWin.getComputedStyle(mobileCard.querySelector('.card-panels')).gridTemplateColumns);
  check('overviewNarrowPanelsStack', mobilePanelTracks === 1, mobilePanelTracks);
  const mobileTops = panelTops(mobileCard);
  check('overviewNarrowPanelsStackVertically', mobileTops[1] > mobileTops[0] && mobileTops[2] > mobileTops[1], mobileTops.join(','));
  check('responsiveNoHorizontalOverflow', mobileDoc.documentElement.scrollWidth <= mobileWin.innerWidth + 1, mobileDoc.documentElement.scrollWidth + ' vs ' + mobileWin.innerWidth);

  const resources = win.performance.getEntriesByType('resource').map((r) => r.name);
  const badResources = [];
  for (const url of resources) {
    try {
      const response = await win.fetch(url, { cache: 'no-store' });
      if (!response.ok) badResources.push(response.status + ' ' + url);
    } catch (error) {
      badResources.push('ERR ' + url);
    }
  }
  check('resourcesLoad', badResources.length === 0, badResources.join(' | '));
  const unexpectedErrors = scriptErrors.filter((message) => !message.includes('THREE.WebGLRenderer:'));
  check('noUnexpectedScriptErrors', unexpectedErrors.length === 0, unexpectedErrors.join(' | '));
  check('onlyKnownWebGLErrors', scriptErrors.every((message) => message.includes('THREE.WebGLRenderer:')), scriptErrors.join(' | '));

  finish();
}

document.getElementById('frame').addEventListener('load', () => run().catch((e) => {
  check('harnessError', false, e && e.stack || e);
  finish();
}), { once: true });
</script>
</body></html>`;

const SINGLE_HARNESS = `<!doctype html>
<html><head><meta charset="utf-8"></head><body>
<iframe id="frame" src="./index.html" style="width:1600px;height:3200px;border:0"></iframe>
<pre id="result">pending</pre>
<script>
const out = [];
function check(name, ok, detail) { out.push({ name, ok: !!ok, detail: String(detail ?? '') }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = document.getElementById('frame');
const scriptErrors = [];
async function run() {
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  win.addEventListener('error', (e) => scriptErrors.push('error: ' + e.message));
  win.addEventListener('unhandledrejection', (e) => scriptErrors.push('rejection: ' + e.reason));
  const manifest = (await (await fetch('./src/characters.json')).json()).find((e) => e.id === 'giant-chick');
  const cropMeta = doc.querySelector('.crop-meta');
  const canvas = doc.querySelector('.crop-canvas');
  for (let i = 0; i < 60; i += 1) { if (cropMeta.textContent.includes('Normalisert:')) break; await sleep(100); }
  const baseline = [canvas.width, canvas.height];
  const baselineMeta = cropMeta.textContent;
  check('singleLayoutThreePanels', doc.querySelectorAll('main.single > .panel').length === 3, doc.querySelectorAll('main.single > .panel').length);
  check('originalLoaded', doc.querySelector('.original').complete && doc.querySelector('.original').naturalWidth > 0, doc.querySelector('.original').naturalWidth);
  check('cropPainted', baseline[0] > 1 && baseline[1] > 1, canvas.width + 'x' + canvas.height);
  const input = (key) => doc.querySelector('.crop-input[data-key="' + key + '"]');
  input('x').value = '0.2';
  input('x').dispatchEvent(new win.Event('input', { bubbles: true }));
  input('width').value = '0.6';
  input('width').dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  check('editUpdatesCanvas', canvas.width !== baseline[0] || canvas.height !== baseline[1], canvas.width + 'x' + canvas.height);
  check('editUpdatesMeta', cropMeta.textContent.includes('x=0.2000') && cropMeta.textContent.includes('width=0.6000'), cropMeta.textContent);
  const valid = [canvas.width, canvas.height];
  input('height').value = '2';
  input('height').dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  check('invalidKeepsCanvas', canvas.width === valid[0] && canvas.height === valid[1], canvas.width + 'x' + canvas.height);
  check('invalidShowsError', !doc.querySelector('.crop-error').hidden, doc.querySelector('.crop-error').textContent);
  input('height').value = '0.7';
  input('height').dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  doc.querySelector('.crop-copy').click();
  await sleep(400);
  const status = doc.querySelector('.crop-status').textContent;
  check('copyCurrentCrop', (status.startsWith('Kopiert:') && status.includes('"x":0.2')) || (status.includes('Merk og kopier manuelt') && status.includes('"x":0.2')), status);
  doc.querySelector('.crop-reset').click();
  await sleep(100);
  const expected = manifest.crop;
  check('resetRestoresValues', Number(input('x').value) === expected.x && Number(input('width').value) === expected.width, input('x').value + ',' + input('width').value);
  check('resetRestoresCanvas', canvas.width === baseline[0] && canvas.height === baseline[1], canvas.width + 'x' + canvas.height);
  check('resetRestoresMeta', cropMeta.textContent === baselineMeta, cropMeta.textContent);
  const modelMeta = doc.querySelector('.model-meta').textContent;
  const modelEmpty = doc.querySelector('.model-empty');
  const modelCanvas = doc.querySelector('.model-canvas');
  const modelImmediate = !modelMeta.includes('Laster') && (!modelCanvas.classList.contains('hidden') || (!modelEmpty.classList.contains('hidden') && (modelEmpty.textContent.includes('WebGL') || modelEmpty.textContent.includes('ugyldig'))));
  check('modelImmediate', modelImmediate, modelMeta);
  check('noDetails', doc.querySelectorAll('details').length === 0, doc.querySelectorAll('details').length);
  check('singleNoOverviewStatus', doc.querySelectorAll('.model-status').length === 0 && !doc.getElementById('model-summary'), 'none');
  const resources = win.performance.getEntriesByType('resource').map((r) => r.name);
  const badResources = [];
  for (const url of resources) {
    try {
      const response = await win.fetch(url, { cache: 'no-store' });
      if (!response.ok) badResources.push(response.status + ' ' + url);
    } catch (error) { badResources.push('ERR ' + url); }
  }
  check('resourcesLoad', badResources.length === 0, badResources.join(' | '));
  check('noScriptErrors', scriptErrors.length === 0, scriptErrors.join(' | '));
  document.getElementById('result').textContent = 'RESULTSTART\\n' + JSON.stringify(out, null, 1) + '\\nRESULTEND';
}
frame.addEventListener('load', () => run().catch((e) => {
  check('harnessError', false, e && e.stack || e);
  document.getElementById('result').textContent = 'RESULTSTART\\n' + JSON.stringify(out, null, 1) + '\\nRESULTEND';
}), { once: true });
</script></body></html>`;

const INVALID_FIXTURE_HARNESS = `<!doctype html>
<html><head><meta charset="utf-8"></head><body>
<iframe id="frame" src="./index.html" style="width:1200px;height:16000px;border:0"></iframe>
<pre id="result">pending</pre>
<script>
const out = [];
function check(name, ok, detail) { out.push({ name, ok: !!ok, detail: String(detail ?? '') }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) { if (fn()) return true; await sleep(100); }
  return false;
}
const frame = document.getElementById('frame');
async function run() {
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  const scriptErrors = [];
  win.addEventListener('error', (event) => {
    if (event.message) scriptErrors.push('error: ' + event.message);
    else if (event.target && (event.target.src || event.target.href)) scriptErrors.push('resource: ' + (event.target.src || event.target.href));
  }, true);
  win.addEventListener('unhandledrejection', (event) => scriptErrors.push('rejection: ' + String(event.reason)));
  const originalConsoleError = win.console.error.bind(win.console);
  win.console.error = (...args) => { scriptErrors.push('console.error: ' + args.map(String).join(' ')); originalConsoleError(...args); };
  const cards = [...doc.querySelectorAll('.card')];
  const byId = (id) => cards.find((c) => c.querySelector('.entry-id').textContent.trim() === id);
  check('fixtureCardCount', cards.length === 2, cards.length);
  for (const card of cards) {
    card.scrollIntoView({ block: 'center' });
    await waitFor(() => card.querySelector('.crop-meta').textContent.includes('Normalisert:'));
  }
  check('fixtureCropsPainted', cards.every((c) => c.querySelector('.crop-meta').textContent.includes('Normalisert:')), 'crops');
  const invalidCard = byId('invalid-model');
  const workingCard = byId('no-model');
  check('fixtureCardsFound', !!invalidCard && !!workingCard, 'ids');
  await waitFor(() => cards.every((c) => {
    const badge = c.querySelector('.model-status');
    return badge && !badge.hidden && badge.dataset.status !== 'pending';
  }));
  const invalidBadge = invalidCard.querySelector('.model-status');
  const workingBadge = workingCard.querySelector('.model-status');
  check('fixtureInvalidBadge', invalidBadge.dataset.status === 'invalid' && invalidBadge.textContent.includes('ugyldig oppskrift') && !invalidBadge.hidden, invalidBadge.textContent);
  check('fixtureMissingBadge', workingBadge.dataset.status === 'missing' && workingBadge.textContent.includes('mangler') && !workingBadge.hidden, workingBadge.textContent);
  const fixtureSummary = doc.getElementById('model-summary');
  check('fixtureStatusSummary', fixtureSummary && !fixtureSummary.hidden && fixtureSummary.textContent.includes('0 med gyldig 3D-modell') && fixtureSummary.textContent.includes('1 uten 3D-modell') && fixtureSummary.textContent.includes('1 med ugyldig oppskrift'), fixtureSummary ? fixtureSummary.textContent : 'missing');
  check('fixtureStatusBeforeExpansion', doc.querySelectorAll('details[open]').length === 0, doc.querySelectorAll('details[open]').length);
  invalidCard.querySelector('.model-panel').open = true;
  await sleep(600);
  const invalidEmpty = invalidCard.querySelector('.model-empty');
  check('invalidRecipeFallback', !invalidEmpty.classList.contains('hidden') && invalidEmpty.textContent.includes('ugyldig'), invalidEmpty.textContent);
  workingCard.querySelector('.model-panel').open = true;
  await sleep(400);
  const workingEmpty = workingCard.querySelector('.model-empty');
  check('otherEntryStillWorks', !workingEmpty.classList.contains('hidden') && workingEmpty.textContent.includes('Ingen 3D-modell'), workingEmpty.textContent);
  const canvas = workingCard.querySelector('.crop-canvas');
  const before = [canvas.width, canvas.height];
  const widthInput = workingCard.querySelector('.crop-input[data-key="width"]');
  widthInput.value = '0.5';
  widthInput.dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  check('otherEntryCropStillEditable', canvas.width !== before[0] || canvas.height !== before[1], canvas.width + 'x' + canvas.height);
  const resources = win.performance.getEntriesByType('resource').map((r) => r.name);
  const badResources = [];
  for (const url of resources) {
    try {
      const response = await win.fetch(url, { cache: 'no-store' });
      if (!response.ok) badResources.push(response.status + ' ' + url);
    } catch (error) { badResources.push('ERR ' + url); }
  }
  check('fixtureResourcesLoad', badResources.length === 0, badResources.join(' | '));
  const unexpectedErrors = scriptErrors.filter((message) => !message.includes('THREE.WebGLRenderer:'));
  check('fixtureNoUnexpectedErrors', unexpectedErrors.length === 0, unexpectedErrors.join(' | '));
  document.getElementById('result').textContent = 'RESULTSTART\\n' + JSON.stringify(out, null, 1) + '\\nRESULTEND';
}
frame.addEventListener('load', () => run().catch((e) => {
  check('harnessError', false, e && e.stack || e);
  document.getElementById('result').textContent = 'RESULTSTART\\n' + JSON.stringify(out, null, 1) + '\\nRESULTEND';
}), { once: true });
</script></body></html>`;

async function testOverview(chrome) {
  const preview = await startPreview(['--keep']);
  try {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    const distinct = new Set(manifest.map((entry) => path.basename(entry.file))).size;
    const staged = fs.readdirSync(path.join(preview.dir, 'assets', 'drawings')).filter((name) => name.endsWith('.png'));
    check('overview stages one copy per distinct source', () => assert.equal(staged.length, distinct, `${staged.length} vs ${distinct}`));
    check('overview stages shared modules once', () => {
      assert.ok(fs.existsSync(path.join(preview.dir, 'src', 'character-models.js')));
      assert.ok(fs.existsSync(path.join(preview.dir, 'src', 'vendor', 'three.module.min.js')));
      assert.ok(!fs.existsSync(path.join(preview.dir, 'src', 'characters.json')), 'generator must not copy extra manifest');
    });
    prepareHarnessDir(preview.dir);
    fs.writeFileSync(path.join(preview.dir, '__test_overview.html'), OVERVIEW_HARNESS, 'utf8');
    const desktop = runChrome(chrome, `${preview.url}__test_overview.html`, { windowSize: '1300,40000' });
    check('overview chrome exit', () => assert.equal(desktop.status, 0, desktop.stderr.slice(-800)));
    let data = [];
    check('overview harness checks', () => { data = parseHarness(desktop.dom); });
    const lazyItem = data.find((item) => item.name === 'lazyInitialActivationLimited');
    if (lazyItem) results.push(`INFO lazy activation ${lazyItem.detail}`);
    const badConsole = unexpectedConsole(desktop.stderr);
    check('overview console clean', () => assert.deepEqual(badConsole, []));
    // Guard against a silent regression where the checks never ran.
    check('overview check count', () => assert.ok(data.length >= 22, `only ${data.length} checks`));
  } finally {
    const code = await stopPreview(preview.child);
    liveChildren.delete(preview.child);
    check('overview --keep retained directory', () => assert.ok(fs.existsSync(preview.dir), preview.dir));
    assert.equal(code, 0, 'preview did not exit cleanly');
  }
}

async function testSingle(chrome) {
  const preview = await startPreview(['--id', 'giant-chick', '--keep']);
  try {
    prepareHarnessDir(preview.dir);
    fs.writeFileSync(path.join(preview.dir, '__test_single.html'), SINGLE_HARNESS, 'utf8');
    const desktop = runChrome(chrome, `${preview.url}__test_single.html`, { windowSize: '1700,3400', budget: 20000 });
    check('single chrome exit', () => assert.equal(desktop.status, 0, desktop.stderr.slice(-800)));
    let data = [];
    check('single harness checks', () => { data = parseHarness(desktop.dom); });
    const badConsole = unexpectedConsole(desktop.stderr);
    check('single console clean', () => assert.deepEqual(badConsole, []));
    check('single check count', () => assert.ok(data.length >= 14, `only ${data.length} checks`));
  } finally {
    const code = await stopPreview(preview.child);
    liveChildren.delete(preview.child);
    check('single --keep retained directory', () => assert.ok(fs.existsSync(preview.dir), preview.dir));
    assert.equal(code, 0, 'preview did not exit cleanly');
  }
}

async function testInvalidModelFixture(chrome) {
  const root = fs.mkdtempSync(path.join(TMP_ROOT, 'artworld-preview-fixture-'));
  cleanupDirs.push(root);
  const drawings = path.join(root, 'assets', 'drawings');
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src', 'vendor'), { recursive: true });
  fs.mkdirSync(drawings, { recursive: true });
  fs.copyFileSync(PREVIEW, path.join(root, 'scripts', 'preview-character.mjs'));
  fs.copyFileSync(MODEL_MODULE, path.join(root, 'src', 'character-models.js'));
  fs.copyFileSync(THREE_MODULE, path.join(root, 'src', 'vendor', 'three.module.min.js'));
  for (const name of ['IMG_3259.png', 'IMG_1180.png']) {
    fs.copyFileSync(path.join(REPO_ROOT, 'assets', 'drawings', name), path.join(drawings, name));
  }
  const fixtureManifest = [
    {
      id: 'invalid-model',
      file: './assets/drawings/IMG_3259.png',
      name: 'Invalid model fixture',
      behavior: 'roaming',
      habitat: 'land',
      description: 'Entry whose model recipe fails validation.',
      crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
      model: { version: 999, parts: [{ type: 'sphere', color: '#ffffff' }] },
    },
    {
      id: 'no-model',
      file: './assets/drawings/IMG_1180.png',
      name: 'Working fixture entry',
      behavior: 'static',
      habitat: 'water',
      description: 'Entry without a model that must keep working.',
      crop: { x: 0, y: 0, width: 1, height: 1 },
    },
  ];
  const fixtureManifestPath = path.join(root, 'src', 'characters.json');
  fs.writeFileSync(fixtureManifestPath, `${JSON.stringify(fixtureManifest, null, 2)}\n`, 'utf8');

  let preview = null;
  try {
    preview = await startPreview(['--keep'], {
      script: path.join(root, 'scripts', 'preview-character.mjs'),
      cwd: root,
    });
    prepareHarnessDir(preview.dir, fixtureManifestPath);
    fs.writeFileSync(path.join(preview.dir, '__test_invalid_model.html'), INVALID_FIXTURE_HARNESS, 'utf8');
    const run = runChrome(chrome, `${preview.url}__test_invalid_model.html`, { windowSize: '1400,1000', budget: 20000 });
    check('invalid fixture chrome exit', () => assert.equal(run.status, 0, run.stderr.slice(-800)));
    let data = [];
    check('invalid fixture harness checks', () => { data = parseHarness(run.dom); });
    check('invalid fixture check count', () => assert.ok(data.length >= 8, `only ${data.length} checks`));
    check('invalid fixture console clean', () => assert.deepEqual(unexpectedConsole(run.stderr), []));
  } finally {
    if (preview) {
      const code = await stopPreview(preview.child);
      liveChildren.delete(preview.child);
      assert.equal(code, 0, 'invalid fixture preview did not exit cleanly');
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function testCleanupWithoutKeep() {
  const preview = await startPreview([]);
  try {
    check('temporary directory exists while served', () => assert.ok(fs.existsSync(preview.dir), preview.dir));
  } finally {
    const code = await stopPreview(preview.child);
    liveChildren.delete(preview.child);
    await sleep(300);
    check('temporary directory removed without --keep', () => assert.ok(!fs.existsSync(preview.dir), preview.dir));
    assert.equal(code, 0, 'preview did not exit cleanly');
  }
}

function testCliErrors() {
  const unknown = spawnSync(process.execPath, [PREVIEW, 'no-such-character-zzz'], { cwd: REPO_ROOT, encoding: 'utf8' });
  check('unknown id fails without server', () => {
    assert.notEqual(unknown.status, 0);
    assert.match(unknown.stderr, /fant ingen karakter/);
    assert.ok(!/Server: /.test(unknown.stdout));
  });
  const duplicateFlag = spawnSync(process.execPath, [PREVIEW, '--id', 'a', '--id', 'b'], { cwd: REPO_ROOT, encoding: 'utf8' });
  check('duplicate --id fails without server', () => {
    assert.notEqual(duplicateFlag.status, 0);
    assert.match(duplicateFlag.stderr, /mer enn én gang/);
    assert.ok(!/Server: /.test(duplicateFlag.stdout));
  });
}

async function main() {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  const chrome = findChrome();
  results.push(`INFO chrome ${chrome}`);
  testCliErrors();
  await testOverview(chrome);
  await testSingle(chrome);
  await testInvalidModelFixture(chrome);
  await testCleanupWithoutKeep();
  console.log(results.join('\n'));
  if (failures > 0) {
    console.error(`\n${failures} preview-test(s) feilet.`);
    process.exitCode = 1;
  } else {
    console.log('\nAlle preview-tester besto.');
  }
}

try {
  await main();
} finally {
  for (const child of liveChildren) child.kill('SIGKILL');
  for (const dir of cleanupDirs.reverse()) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}
