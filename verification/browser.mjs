#!/usr/bin/env node
// browser.mjs – project "browser" verification profile.
//
//   1. runs the existing headless-Chrome preview regression suite unchanged
//   2. serves the real checkout on 127.0.0.1 and drives installed Chrome
//      through a disposable same-origin smoke harness that checks app version,
//      start readiness, the start->playing transition, the HUD and the canvas
//   3. fails on page errors, unhandled rejections, console output and failed
//      resource requests
//
// Only Node built-ins, the existing project scripts and an installed
// Chrome/Chromium are used. The harness and Chrome profile live in a unique
// /tmp/opencode/ directory that is removed in finally cleanup; pre-existing
// /tmp/opencode/ content is left alone. Set CHROME=/path/to/chrome to override
// binary discovery.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const TMP_ROOT = '/tmp/opencode';
const WORK_PREFIX = 'artworld-verify-browser-';
const SMOKE_FILE = '__f007_smoke.html';
const RESULT_PATH = '/__f007_smoke_result';
const RESULT_WAIT_MS = 120000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const results = [];
let failures = 0;

function record(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
  if (!ok) failures += 1;
}

function summarize(text, lines = 6) {
  return String(text || '')
    .trim()
    .split('\n')
    .filter(Boolean)
    .slice(-lines)
    .join(' | ');
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const candidate of ['google-chrome', 'chromium', 'chromium-browser']) {
    const probe = spawnSync('which', [candidate], { encoding: 'utf8' });
    if (probe.status === 0 && probe.stdout.trim()) return probe.stdout.trim();
  }
  throw new Error('found no Chrome/Chromium; set CHROME=/path/to/chrome');
}

function readExpectations() {
  const config = fs.readFileSync(path.join(REPO_ROOT, 'src', 'config.js'), 'utf8');
  const version = config.match(/export\s+const\s+APP_VERSION\s*=\s*(['"])([^'"]+)\1/)?.[2];
  if (!version) throw new Error('could not read APP_VERSION from src/config.js');

  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src', 'characters.json'), 'utf8'));
  if (!Array.isArray(manifest) || manifest.length === 0) {
    throw new Error('src/characters.json is empty or not a list');
  }

  const characters = fs.readFileSync(path.join(REPO_ROOT, 'src', 'characters.js'), 'utf8');
  const pickCount = Number(
    characters.match(/export\s+const\s+CHARACTER_PICK_COUNT\s*=\s*(\d+)/)?.[1] ?? 10,
  );
  if (!Number.isInteger(pickCount) || pickCount < 1) {
    throw new Error('could not read CHARACTER_PICK_COUNT from src/characters.js');
  }

  return {
    version,
    manifestCount: manifest.length,
    expectedTotal: Math.min(pickCount, manifest.length),
  };
}

function buildHarness(expected) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>ArtWorld smoke</title></head>
<body>
<iframe id="frame" style="border:0"></iframe>
<pre id="result">pending</pre>
<script>
const EXPECTED_VERSION = __EXPECTED_VERSION__;
const EXPECTED_LIBRARY_TEXT = __EXPECTED_LIBRARY_TEXT__;
const EXPECTED_TOTAL = __EXPECTED_TOTAL__;
const MOBILE = new URLSearchParams(location.search).get('mobile') === '1';
const out = [];
const pageErrors = [];
let finished = false;
function check(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: String(detail === undefined ? '' : detail) }); }
function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
async function waitFor(fn, attempts, interval) {
  for (let i = 0; i < attempts; i += 1) {
    try { const value = fn(); if (value) return value; } catch (error) { /* not ready */ }
    await sleep(interval);
  }
  return null;
}
function finish() {
  if (finished) return;
  finished = true;
  const text = JSON.stringify(out);
  document.getElementById('result').textContent = 'RESULTSTART\\n' + text + '\\nRESULTEND';
  try {
    fetch('__RESULT_PATH__', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: text,
      cache: 'no-store',
    }).catch(function () {});
  } catch (error) { /* the runner fails on the missing result */ }
}
function fadeActive(doc) {
  const element = doc.getElementById('transition-fade');
  return Boolean(element) && element.classList.contains('active');
}
function hyperspeedVisible(doc) {
  const element = doc.getElementById('hyperspeed');
  return Boolean(element) && !element.classList.contains('hidden');
}
function seasonLabel(doc) {
  return doc.getElementById('hud-season-name').textContent.trim();
}
function nextSeasonLabel(label) {
  const order = { 'Sommer': 'Høst', 'Høst': 'Vinter', 'Vinter': 'Vår', 'Vår': 'Sommer' };
  return order[label] || '';
}
function teleport(hook, x, z) {
  hook.controls.position.set(x, hook.world.heightAt(x, z), z);
}
function markAllFound(hook) {
  const field = hook.state.field;
  field.entities.forEach(function (entity) {
    entity.discovered = true;
    entity.indicator.visible = true;
  });
  hook.updateHud();
}
const frame = document.getElementById('frame');
frame.style.width = (MOBILE ? 390 : 1280) + 'px';
frame.style.height = (MOBILE ? 844 : 800) + 'px';
frame.addEventListener('load', function () {
  run().catch(function (error) { check('harnessError', false, error && error.stack || error); finish(); });
}, { once: true });
setTimeout(function () { check('harnessDeadline', false, 'smoke harness did not finish within 90 s'); finish(); }, 90000);
frame.src = './index.html?verify=1';
async function run() {
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  win.addEventListener('error', function (event) {
    if (event && event.message) pageErrors.push('error: ' + event.message);
    else if (event && event.target && (event.target.src || event.target.href)) pageErrors.push('resource: ' + (event.target.src || event.target.href));
  }, true);
  win.addEventListener('unhandledrejection', function (event) { pageErrors.push('rejection: ' + String(event.reason)); });
  const originalConsoleError = win.console.error.bind(win.console);
  win.console.error = function () {
    pageErrors.push('console.error: ' + Array.prototype.map.call(arguments, String).join(' '));
    originalConsoleError.apply(null, arguments);
  };

  const versionText = await waitFor(function () {
    const element = doc.getElementById('app-version');
    return element && element.textContent.trim();
  }, 100, 100);
  check('appVersionShown', versionText === EXPECTED_VERSION, versionText || 'missing');

  const startButton = doc.getElementById('btn-start');
  const startStatus = doc.getElementById('start-status');
  const ready = await waitFor(function () {
    return startButton && startStatus && !startButton.disabled &&
      startStatus.textContent.includes(EXPECTED_LIBRARY_TEXT);
  }, 200, 100);
  check('startEnabledWithLibraryStatus', Boolean(ready),
    (startButton ? 'disabled=' + startButton.disabled : 'no button') + ' | ' +
    (startStatus ? startStatus.textContent.trim() : 'no status'));

  if (ready) startButton.click();
  const playing = await waitFor(function () {
    const startScreen = doc.getElementById('start-screen');
    const hud = doc.getElementById('hud');
    return startScreen && startScreen.classList.contains('hidden') &&
      hud && !hud.classList.contains('hidden') &&
      doc.getElementById('hud-total').textContent.trim() === String(EXPECTED_TOTAL) &&
      doc.getElementById('hud-found').textContent.trim() === '0';
  }, 300, 100);
  const canvas = doc.getElementById('scene');
  check('startTransitionsToPlaying', Boolean(playing),
    'start=' + (doc.getElementById('start-screen').classList.contains('hidden') ? 'hidden' : 'shown') +
    ' hud=' + (doc.getElementById('hud').classList.contains('hidden') ? 'hidden' : 'shown') +
    ' count=' + doc.getElementById('hud-found').textContent.trim() + '/' +
    doc.getElementById('hud-total').textContent.trim());
  check('sceneCanvasSized', Boolean(canvas) && canvas.width > 1 && canvas.height > 1,
    canvas ? canvas.width + 'x' + canvas.height : 'missing');

  const hook = win.__artworld;
  check('verificationHookAvailable', Boolean(hook && hook.state && hook.timeMachine && hook.controls),
    'hook=' + Boolean(hook));

  if (playing && hook && hook.timeMachine) {
    const tm = hook.timeMachine;
    const spawn = hook.world.spawn;
    const machineDistance = Math.hypot(tm.position.x - spawn.x, tm.position.z - spawn.z);
    const hasCollider = hook.world.obstacles.some(function (obstacle) {
      return Math.hypot(obstacle.x - tm.position.x, obstacle.z - tm.position.z) < 0.001;
    });
    check('timeMachineNearSpawn',
      Boolean(tm.group) && tm.group.name === 'time-machine' && Boolean(tm.group.parent) &&
        machineDistance >= 4 && machineDistance <= 8,
      'name=' + (tm.group ? tm.group.name : 'missing') + ' distance=' + machineDistance.toFixed(2));
    check('timeMachineCollider', hasCollider, hasCollider ? 'registered' : 'missing');

    // AC2: walking into the trigger radius before 10/10 must do nothing.
    const seasonAtStart = seasonLabel(doc);
    teleport(hook, tm.position.x, tm.position.z);
    await sleep(600);
    check('noTriggerBelowTen',
      !fadeActive(doc) && !hyperspeedVisible(doc) && seasonLabel(doc) === seasonAtStart && hook.state.phase === 'playing',
      'phase=' + hook.state.phase + ' season=' + seasonLabel(doc));

    check('menuRestartLabelAtZero',
      doc.getElementById('btn-restart').textContent.trim() === 'Start på nytt',
      doc.getElementById('btn-restart').textContent.trim());

    // AC4/AC5 at 10/10: the menu only offers a same-season restart.
    const firstEntity = hook.state.field.entities[0];
    teleport(hook, firstEntity.group.position.x + 2, firstEntity.group.position.z + 2);
    markAllFound(hook);
    win.dispatchEvent(new win.KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    await sleep(250);
    const menu = doc.getElementById('menu');
    check('menuAtTenOnlyRestart',
      hook.state.phase === 'paused' && !menu.classList.contains('hidden') &&
        doc.getElementById('btn-restart').textContent.trim() === 'Start på nytt',
      'phase=' + hook.state.phase + ' label=' + doc.getElementById('btn-restart').textContent.trim());

    const seasonKey = 'artworld:season:' + EXPECTED_VERSION;
    const seasonBeforeRestart = win.localStorage.getItem(seasonKey);
    doc.getElementById('btn-restart').click();
    const restarted = await waitFor(function () {
      return hook.state.phase === 'playing' &&
        doc.getElementById('hud-found').textContent.trim() === '0' &&
        !doc.getElementById('hud').classList.contains('hidden');
    }, 150, 100);
    check('menuRestartStaysInSeason',
      Boolean(restarted) && win.localStorage.getItem(seasonKey) === seasonBeforeRestart,
      'stored=' + win.localStorage.getItem(seasonKey) + ' before=' + seasonBeforeRestart);
    check('restartDisarmsTrigger', hook.state.triggerArmed === false, String(hook.state.triggerArmed));

    // AC3: the completion dialog has a single green "Fortsett" button.
    markAllFound(hook);
    teleport(hook, spawn.x, spawn.z);
    const completeShown = await waitFor(function () {
      return !doc.getElementById('complete').classList.contains('hidden');
    }, 80, 100);
    const complete = doc.getElementById('complete');
    const buttons = complete.querySelectorAll('.btn');
    const visibleButtons = Array.prototype.filter.call(buttons, function (button) {
      return button.offsetParent !== null;
    });
    check('completeDialogShown', Boolean(completeShown), 'phase=' + hook.state.phase);
    check('completeSingleContinueButton',
      visibleButtons.length === 1 &&
        visibleButtons[0].id === 'btn-complete-continue' &&
        visibleButtons[0].classList.contains('primary') &&
        visibleButtons[0].textContent.trim() === 'Fortsett',
      'visible=' + visibleButtons.length);
    check('completeCopyMentionsTimeMachine',
      complete.textContent.indexOf('tidsmaskinen') !== -1 && complete.textContent.indexOf('ALLE ER FUNNET') !== -1,
      complete.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120));
    check('completeRestartRemoved', doc.getElementById('btn-complete-restart') === null,
      doc.getElementById('btn-complete-restart') ? 'still present' : 'absent');

    if (MOBILE) {
      const buttonHeight = visibleButtons.length ? visibleButtons[0].getBoundingClientRect().height : 0;
      const panel = complete.querySelector('.panel');
      const panelRect = panel ? panel.getBoundingClientRect() : null;
      check('mobileButtonHeight', buttonHeight >= 44, buttonHeight.toFixed(1) + ' px');
      check('mobileDialogFits',
        Boolean(panelRect) && panelRect.width <= 391 && panelRect.bottom <= 845 && panelRect.top >= -1,
        panelRect ? panelRect.width.toFixed(1) + 'x' + panelRect.height.toFixed(1) + ' bottom=' + panelRect.bottom.toFixed(1) : 'missing');
      check('mobileNoOverflow',
        doc.documentElement.scrollWidth <= 391 && doc.documentElement.scrollHeight <= 845,
        doc.documentElement.scrollWidth + 'x' + doc.documentElement.scrollHeight);
    }

    // AC6: returning to the machine after "Fortsett" advances the season once.
    doc.getElementById('btn-complete-continue').click();
    await waitFor(function () { return hook.state.phase === 'playing'; }, 50, 100);
    const previousSeason = seasonLabel(doc);
    teleport(hook, spawn.x, spawn.z + 25);
    await sleep(400);
    teleport(hook, tm.position.x, tm.position.z);
    const started = await waitFor(function () {
      return fadeActive(doc) || hyperspeedVisible(doc);
    }, 15, 100);
    check('transitionStarts', Boolean(started),
      'fade=' + fadeActive(doc) + ' hyperspeed=' + hyperspeedVisible(doc));

    if (MOBILE) {
      const fade = doc.getElementById('transition-fade');
      const rect = fade.getBoundingClientRect();
      check('mobileFadeCoversViewport', rect.width >= 389 && rect.height >= 843,
        rect.width.toFixed(1) + 'x' + rect.height.toFixed(1));
    }

    const expectedNext = nextSeasonLabel(previousSeason);
    const completed = await waitFor(function () {
      return hook.state.phase === 'playing' &&
        doc.getElementById('hud-found').textContent.trim() === '0' &&
        doc.getElementById('hud-total').textContent.trim() === '10' &&
        seasonLabel(doc) === expectedNext &&
        !fadeActive(doc) &&
        !hyperspeedVisible(doc);
    }, 80, 100);
    check('transitionCompletesNextSeason', Boolean(completed),
      'expected=' + expectedNext + ' actual=' + seasonLabel(doc) + ' phase=' + hook.state.phase);
    // The fade-back animation (600 ms) and the delayed hidden class finish just
    // after the new round starts playing, so wait for its real end state.
    const fadeFinished = await waitFor(function () {
      const fade = doc.getElementById('transition-fade');
      return !fade.classList.contains('active') &&
        (fade.classList.contains('hidden') || win.getComputedStyle(fade).opacity === '0');
    }, 20, 100);
    const fade = doc.getElementById('transition-fade');
    check('fadeHiddenOrTransparent', Boolean(fadeFinished),
      'class=' + fade.className + ' opacity=' + win.getComputedStyle(fade).opacity);
  }

  const resources = win.performance.getEntriesByType('resource')
    .map(function (entry) { return entry.name; })
    .filter(function (name) { return name.indexOf(location.origin + '/') === 0; });
  const badResources = [];
  for (const url of resources) {
    try {
      const response = await win.fetch(url, { cache: 'no-store' });
      if (!response.ok) badResources.push(response.status + ' ' + url);
    } catch (error) {
      badResources.push('ERR ' + url);
    }
  }
  check('appResourcesLoad', badResources.length === 0, badResources.join(' | '));
  check('coreResourcesLoaded',
    resources.some(function (name) { return name.endsWith('/src/main.js'); }) &&
    resources.some(function (name) { return name.endsWith('/src/characters.json'); }),
    resources.length + ' resource(s)');
  check('noPageErrors', pageErrors.length === 0, pageErrors.join(' | '));
  finish();
}
</script>
</body></html>`;
}

function readBody(request, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    request.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        reject(new Error('smoke result body too large'));
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    request.on('error', (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

function createServer(expected, { onResult, onError }) {
  const harness = buildHarness(expected)
    .replace('__EXPECTED_VERSION__', () => JSON.stringify(expected.version))
    .replace('__EXPECTED_LIBRARY_TEXT__', () => JSON.stringify(`${expected.manifestCount} tegninger i biblioteket`))
    .replace('__EXPECTED_TOTAL__', () => JSON.stringify(expected.expectedTotal))
    .replace('__RESULT_PATH__', () => RESULT_PATH);

  const server = http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
      return;
    }

    if (pathname === RESULT_PATH) {
      if (request.method !== 'POST') {
        response.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      readBody(request).then((body) => {
        let data;
        try {
          data = JSON.parse(body);
        } catch (error) {
          response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
          response.end('Bad result');
          onError(error);
          return;
        }
        response.writeHead(204, { 'cache-control': 'no-store' });
        response.end();
        onResult(data);
      }, (error) => {
        response.writeHead(413, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Result too large');
        onError(error);
      });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if (pathname === `/${SMOKE_FILE}`) {
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      });
      response.end(request.method === 'HEAD' ? undefined : harness);
      return;
    }

    if (pathname.endsWith('/')) pathname += 'index.html';
    const target = path.resolve(REPO_ROOT, '.' + pathname);
    if (!target.startsWith(REPO_ROOT + path.sep)) {
      response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Forbidden');
      return;
    }

    fs.stat(target, (error, stat) => {
      if (error || !stat.isFile()) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Not found');
        return;
      }
      response.writeHead(200, {
        'content-type': MIME_TYPES[path.extname(target).toLowerCase()] ?? 'application/octet-stream',
        'content-length': stat.size,
        'cache-control': 'no-store',
      });
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      const stream = fs.createReadStream(target);
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    });
  });

  return { server };
}

function startServer(expected) {
  return new Promise((resolve, reject) => {
    let resolveResult;
    let rejectResult;
    const result = new Promise((res, rej) => {
      resolveResult = res;
      rejectResult = rej;
    });
    const { server } = createServer(expected, {
      onResult: (data) => resolveResult(data),
      onError: (error) => rejectResult(error),
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      server.on('error', (error) => rejectResult(error));
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('could not obtain loopback port'));
        return;
      }
      resolve({ server, port: address.port, result });
    });
  });
}

function stopServer(server) {
  if (!server) return Promise.resolve();
  server.closeAllConnections?.();
  return new Promise((resolve) => server.close(() => resolve()));
}

function launchChrome(chrome, url, workDir, { mobile = false } = {}) {
  const viewport = mobile
    ? [
        '--window-size=390,844',
        // Emulates a coarse primary pointer so the app adopts touch mode.
        '--blink-settings=primaryPointerType=coarse,availablePointerTypes=coarse',
      ]
    : ['--window-size=1280,800'];
  const child = spawn(chrome, [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--hide-scrollbars',
    '--enable-logging=stderr',
    '--v=0',
    `--user-data-dir=${path.join(workDir, 'chrome-profile')}`,
    ...viewport,
    '--force-device-scale-factor=1',
    url,
  ], {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const state = { stdout: '', stderr: '' };
  const capture = (key) => (chunk) => {
    if (state[key].length < 256 * 1024) state[key] += chunk.toString();
  };
  child.stdout.on('data', capture('stdout'));
  child.stderr.on('data', capture('stderr'));

  const exited = new Promise((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const spawnError = new Promise((resolve) => {
    child.once('error', (error) => resolve(error));
  });

  return { child, state, exited, spawnError };
}

function stopChrome(child) {
  if (!child || !child.pid || child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve();
    };
    child.once('exit', finish);
    child.once('close', finish);
    timer = setTimeout(() => {
      child.kill('SIGKILL');
      setTimeout(finish, 1000);
    }, 5000);
    child.kill('SIGTERM');
  });
}

function checkConsole(stderr, label = '') {
  // No allowance is made for fallbacks here; this profile requires a real,
  // playable app start. Console/error lines are reported by Chrome on stderr.
  const lines = String(stderr || '')
    .split('\n')
    .filter((line) => line.includes(':CONSOLE(') || /Uncaught|Failed to load resource/i.test(line))
    .map((line) => line.trim())
    .slice(0, 6);
  record(`${label}app console clean`, lines.length === 0, lines.join(' | '));
}

function checkHarnessResult(data, stderr, label = '') {
  if (!Array.isArray(data)) {
    record(`${label}app smoke harness result`, false, 'result payload is not a list');
    checkConsole(stderr, label);
    return;
  }
  record(`${label}app smoke Chrome run`, true);
  for (const item of data) {
    record(`${label}${String(item.name)}`, Boolean(item.ok), item.detail);
  }
  checkConsole(stderr, label);
}

async function runAppSmoke(chrome, expected, { mobile = false } = {}) {
  const label = mobile ? 'mobile ' : '';
  let server = null;
  let workDir = null;
  let session = null;
  try {
    workDir = fs.mkdtempSync(path.join(TMP_ROOT, WORK_PREFIX));
    const started = await startServer(expected);
    server = started.server;
    const url = `http://127.0.0.1:${started.port}/${SMOKE_FILE}${mobile ? '?mobile=1' : ''}`;
    record(`${label}app server started`, true, `127.0.0.1:${started.port}`);

    session = launchChrome(chrome, url, workDir, { mobile });
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ kind: 'timeout' }), RESULT_WAIT_MS);
    });
    const resultOutcome = started.result.then(
      (data) => ({ kind: 'result', data }),
      (error) => ({ kind: 'resultError', error }),
    );
    const exitOutcome = session.exited.then((exit) => ({ kind: 'exit', exit }));
    const errorOutcome = session.spawnError.then((error) => ({ kind: 'error', error }));

    const outcome = await Promise.race([resultOutcome, exitOutcome, errorOutcome, timeout]);
    clearTimeout(timer);

    if (outcome.kind === 'result') {
      checkHarnessResult(outcome.data, session.state.stderr, label);
    } else if (outcome.kind === 'resultError') {
      record(`${label}app smoke harness result`, false, outcome.error.message);
      checkConsole(session.state.stderr, label);
    } else if (outcome.kind === 'error') {
      record(`${label}app smoke Chrome run`, false, outcome.error.message);
    } else if (outcome.kind === 'exit') {
      record(
        `${label}app smoke Chrome run`,
        false,
        `Chrome exited before posting a result (${outcome.exit.signal ?? outcome.exit.code})`,
      );
      checkConsole(session.state.stderr, label);
    } else {
      record(`${label}app smoke Chrome run`, false, `timed out after ${RESULT_WAIT_MS} ms waiting for a result`);
      checkConsole(session.state.stderr, label);
    }
  } finally {
    if (session) await stopChrome(session.child);
    try {
      await stopServer(server);
    } catch (error) {
      record(`${label}app server stopped`, false, error.message);
    }
    if (workDir) {
      try {
        await removeWorkDir(workDir);
        record(`${label}browser work directory removed`, true);
      } catch (error) {
        record(`${label}browser work directory removed`, false, error.message);
      }
    }
  }
}

function runPreviewSuite() {
  const result = spawnSync(process.execPath, ['scripts/test-preview-character.mjs'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 300000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    record('preview regression suite', false, result.error.message);
    return;
  }
  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  const lines = output.split('\n').map((line) => line.trim());
  const passes = lines.filter((line) => line.startsWith('PASS ')).length;
  const failed = lines.filter((line) => line.startsWith('FAIL ')).slice(0, 6);
  record(
    'preview regression suite',
    result.status === 0,
    result.status === 0 ? `${passes} checks` : (failed.join(' | ') || summarize(output)),
  );
}

async function removeWorkDir(workDir) {
  const resolved = path.resolve(workDir);
  const root = path.resolve(TMP_ROOT) + path.sep;
  if (!resolved.startsWith(root) || !path.basename(resolved).startsWith(WORK_PREFIX)) {
    throw new Error(`refusing to remove unexpected directory: ${resolved}`);
  }
  // Chrome can still be flushing profile files when the process exits, so each
  // removal attempt is isolated and retried briefly before reporting a failure.
  let lastError = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      fs.rmSync(resolved, { recursive: true, force: true });
    } catch (error) {
      lastError = error;
    }
    if (!fs.existsSync(resolved)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw lastError ?? new Error(`work directory still exists: ${resolved}`);
}

async function main() {
  fs.mkdirSync(TMP_ROOT, { recursive: true });

  let chrome = null;
  try {
    chrome = findChrome();
    record('Chrome discovered', true, chrome);
  } catch (error) {
    record('Chrome discovered', false, error.message);
  }

  runPreviewSuite();

  if (chrome) {
    const expected = readExpectations();
    try {
      await runAppSmoke(chrome, expected);
    } catch (error) {
      record('app smoke', false, summarize(error.stack || error.message));
    }
    // Second run: 390x844 with a coarse pointer to cover the mobile layout.
    try {
      await runAppSmoke(chrome, expected, { mobile: true });
    } catch (error) {
      record('mobile app smoke', false, summarize(error.stack || error.message));
    }
  }

  console.log(results.join('\n'));
  if (failures > 0) {
    console.error(`\n${failures} browser verification step(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('\nBrowser verification passed.');
  }
}

await main();
