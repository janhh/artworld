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
    // F012: snapshot the machine so every state change can prove that the
    // geometry, collider and trigger radius stay identical.
    const machineSnapshot = {
      x: tm.position.x.toFixed(4),
      y: tm.position.y.toFixed(4),
      z: tm.position.z.toFixed(4),
      name: tm.group.name,
      triggerRadius: tm.triggerRadius,
      colliders: hook.world.obstacles.filter(function (obstacle) {
        return Math.hypot(obstacle.x - tm.position.x, obstacle.z - tm.position.z) < 0.001;
      }).length,
    };
    const sameMachine = function () {
      return tm.position.x.toFixed(4) === machineSnapshot.x &&
        tm.position.y.toFixed(4) === machineSnapshot.y &&
        tm.position.z.toFixed(4) === machineSnapshot.z &&
        tm.group.name === machineSnapshot.name &&
        tm.triggerRadius === machineSnapshot.triggerRadius &&
        hook.world.obstacles.filter(function (obstacle) {
          return Math.hypot(obstacle.x - tm.position.x, obstacle.z - tm.position.z) < 0.001;
        }).length === machineSnapshot.colliders;
    };
    teleport(hook, tm.position.x, tm.position.z);
    const ringAtStartA = tm.parts.ring.rotation.y;
    const offAtStart = tm.isOn === false && tm.parts.glow.visible === false &&
      tm.parts.glow.material.opacity === 0 && ringAtStartA === 0;
    await sleep(600);
    check('noTriggerBelowTen',
      !fadeActive(doc) && !hyperspeedVisible(doc) && seasonLabel(doc) === seasonAtStart && hook.state.phase === 'playing',
      'phase=' + hook.state.phase + ' season=' + seasonLabel(doc));

    // AC1: a fresh round has the machine off: no glow and a flat, still ring.
    const ringAtStartB = tm.parts.ring.rotation.y;
    check('machineOffAtStart',
      offAtStart && ringAtStartB === 0 && tm.isOn === false &&
        tm.parts.glow.visible === false && tm.parts.glow.material.opacity === 0 &&
        tm.triggerRadius === 6 && sameMachine(),
      'isOn=' + tm.isOn + ' glow=' + tm.parts.glow.visible +
        ' opacity=' + tm.parts.glow.material.opacity +
        ' ring=' + ringAtStartA + '->' + ringAtStartB +
        ' triggerRadius=' + tm.triggerRadius);

    check('menuRestartLabelAtZero',
      doc.getElementById('btn-restart').textContent.trim() === 'Start på nytt',
      doc.getElementById('btn-restart').textContent.trim());

    // AC4/AC5 at 10/10: the menu only offers a same-season restart.
    const firstEntity = hook.state.field.entities[0];
    teleport(hook, firstEntity.group.position.x + 2, firstEntity.group.position.z + 2);
    markAllFound(hook);
    // AC3: the 10th find alone does not switch the machine on.
    check('machineOffAtTenFoundBeforeDialog',
      tm.isOn === false && tm.parts.glow.visible === false &&
        tm.parts.ring.rotation.y === 0 &&
        doc.getElementById('complete').classList.contains('hidden') &&
        hook.state.phase === 'playing',
      'isOn=' + tm.isOn + ' glow=' + tm.parts.glow.visible +
        ' ring=' + tm.parts.ring.rotation.y + ' phase=' + hook.state.phase);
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
    // AC2/AC5: "Start på nytt" stays in the season and switches the machine off.
    const offAfterRestart = await waitFor(function () {
      return hook.state.phase === 'playing' && tm.isOn === false &&
        tm.parts.glow.visible === false && tm.parts.ring.rotation.y === 0;
    }, 15, 100);
    check('machineOffAfterRestart',
      Boolean(offAfterRestart) && sameMachine(),
      'isOn=' + tm.isOn + ' glow=' + tm.parts.glow.visible +
        ' ring=' + tm.parts.ring.rotation.y + ' same=' + sameMachine());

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
    // AC3 (second half): showing the dialog activates the machine immediately;
    // the visuals follow inside the 1 s budget while the dialog is open.
    const dialogOnImmediately = tm.isOn === true && !complete.classList.contains('hidden');
    const ringDialogA = tm.parts.ring.rotation.y;
    await sleep(450);
    const ringDialogB = tm.parts.ring.rotation.y;
    const dialogGlowLit = await waitFor(function () {
      return tm.parts.glow.visible && tm.parts.glow.material.opacity > 0.2;
    }, 12, 100);
    check('machineOnWhenDialogAppears',
      dialogOnImmediately && Boolean(dialogGlowLit) && ringDialogB !== ringDialogA,
      'isOn=' + tm.isOn + ' glow=' + tm.parts.glow.visible +
        ' opacity=' + tm.parts.glow.material.opacity.toFixed(3) +
        ' ring=' + ringDialogA.toFixed(3) + '->' + ringDialogB.toFixed(3));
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
    // AC6: dismissing the dialog keeps the machine on while the player walks back.
    const ringContinueA = tm.parts.ring.rotation.y;
    const continueOn = tm.isOn === true && tm.parts.glow.visible === true;
    const previousSeason = seasonLabel(doc);
    teleport(hook, spawn.x, spawn.z + 25);
    await sleep(400);
    const ringContinueB = tm.parts.ring.rotation.y;
    check('machineOnAfterContinue',
      continueOn && ringContinueB !== ringContinueA,
      'isOn=' + tm.isOn + ' glow=' + tm.parts.glow.visible +
        ' ring=' + ringContinueA.toFixed(3) + '->' + ringContinueB.toFixed(3));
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
    // AC2/AC6: the new season starts with the machine off again and the HUD
    // hint back to the machine hidden.
    const offNextSeason = await waitFor(function () {
      return hook.state.phase === 'playing' && tm.isOn === false &&
        tm.parts.glow.visible === false && tm.parts.ring.rotation.y === 0;
    }, 15, 100);
    const hintHidden = doc.getElementById('hud-time-machine').classList.contains('hidden');
    check('machineOffNextSeason',
      Boolean(offNextSeason) && sameMachine() && hintHidden &&
        doc.getElementById('hud-found').textContent.trim() === '0',
      'isOn=' + tm.isOn + ' glow=' + tm.parts.glow.visible +
        ' ring=' + tm.parts.ring.rotation.y + ' same=' + sameMachine() +
        ' hintHidden=' + hintHidden);
  }

  // ---- F011: river source massif, source waterfall, outflow waterfall ----
  if (playing && hook && hook.world) {
    const world = hook.world;
    const scene = hook.camera.parent;
    const spawn = world.spawn;
    const sourceMountain = scene.getObjectByName('source-mountain');
    const sourceFalls = scene.getObjectByName('source-falls');
    const outflowFalls = scene.getObjectByName('outflow-falls');
    const riverFlow = scene.getObjectByName('river-flow');
    const sourceRidges = scene.getObjectByName('source-ridges');
    const waterMesh = scene.getObjectByName('water');
    check('riverEndGroupsExist',
      Boolean(sourceMountain && sourceFalls && outflowFalls && riverFlow && waterMesh),
      'mountain=' + Boolean(sourceMountain) + ' source=' + Boolean(sourceFalls) +
        ' outflow=' + Boolean(outflowFalls) + ' flow=' + Boolean(riverFlow));
    check('seasonLookupExposed', typeof hook.getSeason === 'function', typeof hook.getSeason);

    const ribbonBox = function (mesh) {
      const geometry = mesh.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      return {
        top: mesh.position.y + geometry.boundingBox.max.y,
        bottom: mesh.position.y + geometry.boundingBox.min.y,
      };
    };
    const colliderOf = function (mesh) {
      return world.obstacles.find(function (obstacle) {
        return Math.hypot(obstacle.x - mesh.position.x, obstacle.z - mesh.position.z) < 0.001;
      });
    };
    // Revision 2: one cliff heightfield plus four talus boulders (no loose rocks).
    const cliff = sourceMountain ? sourceMountain.getObjectByName('source-cliff') : null;
    const talus = sourceMountain ? sourceMountain.children.filter(function (child) {
      return child.isMesh && child.name.indexOf('source-talus') === 0;
    }) : [];
    let cliffBox = null;
    if (cliff) {
      cliff.geometry.computeBoundingBox();
      cliffBox = cliff.geometry.boundingBox;
    }

    const sourceRibbon = sourceFalls ? sourceFalls.getObjectByName('source-falls-ribbon') : null;
    const outflowRibbon = outflowFalls ? outflowFalls.getObjectByName('outflow-falls-ribbon') : null;
    const sourceFoam = sourceFalls ? sourceFalls.getObjectByName('source-foam') : null;
    const outflowFoam = outflowFalls ? outflowFalls.getObjectByName('outflow-foam') : null;
    check('riverFallsRibbonsExist', Boolean(sourceRibbon && outflowRibbon && sourceFoam && outflowFoam),
      'source=' + Boolean(sourceRibbon) + ' outflow=' + Boolean(outflowRibbon) +
        ' foam=' + Boolean(sourceFoam) + '/' + Boolean(outflowFoam));

    // AC1: the source sits at the river end behind spawn (+z) and the outflow
    // at the end ahead of spawn (-z); both report their position through
    // world.riverEnds and both are far from spawn.
    const sourceDist = Math.hypot(world.riverEnds.source.x - spawn.x, world.riverEnds.source.z - spawn.z);
    const outflowDist = Math.hypot(world.riverEnds.outflow.x - spawn.x, world.riverEnds.outflow.z - spawn.z);
    check('riverSourceBehindSpawn',
      Boolean(sourceRibbon) && world.riverEnds.source.z > 0 && sourceRibbon.position.z > 0 &&
        world.riverDistance(sourceRibbon.position.x, sourceRibbon.position.z) < 2,
      'z=' + world.riverEnds.source.z.toFixed(1) + ' riverDistance=' +
        (sourceRibbon ? world.riverDistance(sourceRibbon.position.x, sourceRibbon.position.z).toFixed(2) : 'n/a'));
    check('riverSourceDistanceFromSpawn', sourceDist > 80,
      Math.hypot(world.riverEnds.source.x - spawn.x, world.riverEnds.source.z - spawn.z).toFixed(1) + ' m from spawn');

    // AC2: the ribbon lands at water level in the channel and is fed from a
    // notch under rock, at least 6 m above the water.
    const sourceHeight = sourceRibbon ? ribbonBox(sourceRibbon) : null;
    check('riverSourceLandsInChannel',
      Boolean(sourceHeight) && Math.abs(sourceHeight.bottom - world.waterLevel) <= 0.3,
      sourceHeight ? 'bottom=' + sourceHeight.bottom.toFixed(2) + ' water=' + world.waterLevel : 'missing');
    check('riverSourceDropHeight',
      Boolean(sourceHeight) && sourceHeight.top - world.waterLevel >= 6,
      sourceHeight ? (sourceHeight.top - world.waterLevel).toFixed(2) + ' m above water' : 'missing');
    check('riverCliffClosesValley',
      Boolean(cliffBox && sourceRibbon) &&
        cliffBox.min.x < sourceRibbon.position.x - 3 && cliffBox.max.x > sourceRibbon.position.x + 3 &&
        cliffBox.min.y <= -1.7 && cliffBox.max.y - world.waterLevel >= 14,
      cliffBox && sourceRibbon
        ? 'x=[' + cliffBox.min.x.toFixed(1) + ',' + cliffBox.max.x.toFixed(1) + '] base=' +
          cliffBox.min.y.toFixed(2) + ' top=' + (cliffBox.max.y - world.waterLevel).toFixed(1) + ' m above water'
        : 'missing');

    // AC2 (R2): the ribbon emerges from a notch in solid rock - the cliff has a
    // back wall behind the ribbon top and tall flanking walls on both sides.
    let behindTop = 0;
    let leftFlank = 0;
    let rightFlank = 0;
    if (cliff && sourceHeight) {
      const cliffPosition = cliff.geometry.attributes.position;
      const ribbonX = sourceRibbon.position.x;
      const ribbonZ = sourceRibbon.position.z;
      for (let i = 0; i < cliffPosition.count; i += 1) {
        const dx = cliffPosition.getX(i) - ribbonX;
        const y = cliffPosition.getY(i);
        const z = cliffPosition.getZ(i);
        if (z < ribbonZ + 1) continue;
        if (Math.abs(dx) <= 3.5 && y >= sourceHeight.top - 0.3) behindTop += 1;
        if (dx <= -3.5 && dx >= -9 && y >= sourceHeight.top + 4) leftFlank += 1;
        if (dx >= 3.5 && dx <= 9 && y >= sourceHeight.top + 4) rightFlank += 1;
      }
    }
    check('riverSourceFedFromRock',
      behindTop > 0 && leftFlank > 0 && rightFlank > 0,
      'rock behind ribbon top=' + behindTop + ' flanking wall vertices=' +
        leftFlank + '/' + rightFlank);

    // Revision 3: the notch, its sill lip and the ribbon share one axis, and the
    // sill lip is symmetric around the river centre line.
    let lipMinX = Infinity;
    let lipMaxX = -Infinity;
    if (cliff && sourceHeight) {
      const lipPosition = cliff.geometry.attributes.position;
      for (let i = 0; i < lipPosition.count; i += 1) {
        const y = lipPosition.getY(i);
        if (y < sourceHeight.top - 0.6 || y > sourceHeight.top + 0.6) continue;
        const x = lipPosition.getX(i);
        // Only the notch itself: the whole face has facets at similar heights.
        if (Math.abs(x - sourceRibbon.position.x) > 5) continue;
        lipMinX = Math.min(lipMinX, x);
        lipMaxX = Math.max(lipMaxX, x);
      }
    }
    const lipCentre = (lipMinX + lipMaxX) / 2;
    const lipHalf = (lipMaxX - lipMinX) / 2;
    check('riverNotchCentredOnRiver',
      Number.isFinite(lipMinX) && sourceRibbon &&
        Math.abs(lipCentre - sourceRibbon.position.x) < 0.5 && lipHalf >= 2 && lipHalf <= 4.5,
      'lip centre=' + (Number.isFinite(lipCentre) ? lipCentre.toFixed(2) : 'n/a') +
        ' ribbon x=' + (sourceRibbon ? sourceRibbon.position.x.toFixed(2) : 'n/a') +
        ' half-width=' + (Number.isFinite(lipHalf) ? lipHalf.toFixed(2) : 'n/a'));

    // AC3 (R2): every massif body is grounded, the cliff foot has a collider row
    // and the whole massif has colliders far from spawn.
    const missingTalusColliders = talus.filter(function (mesh) { return !colliderOf(mesh); });
    const floatingTalus = talus.filter(function (mesh) {
      return mesh.position.y - mesh.scale.y > world.heightAt(mesh.position.x, mesh.position.z) + 0.01;
    });
    const cliffColliders = world.obstacles.filter(function (obstacle) {
      const z = Math.abs(obstacle.z);
      return obstacle.r >= 3 && z >= 197 && z <= 206;
    });
    check('riverMassifSolidAndGrounded',
      Boolean(cliff) && talus.length === 4 && missingTalusColliders.length === 0 &&
        floatingTalus.length === 0 && cliffColliders.length >= 6 &&
        Boolean(cliffBox) && cliffBox.min.y <= -1.7,
      'talus=' + talus.length + ' missingColliders=' + missingTalusColliders.length +
        ' floating=' + floatingTalus.length + ' cliffColliders=' + cliffColliders.length +
        ' cliffBase=' + (cliffBox ? cliffBox.min.y.toFixed(2) : 'n/a'));
    const buriedTalus = talus.filter(function (mesh) {
      const ground = world.heightAt(mesh.position.x, mesh.position.z);
      return mesh.position.y + mesh.scale.y - ground < 1.2;
    });
    check('riverTalusProtrudes',
      talus.length === 4 && floatingTalus.length === 0 && buriedTalus.length === 0,
      talus.length + ' boulder(s), floating=' + floatingTalus.length + ' buried=' + buriedTalus.length);
    const massifColliders = cliffColliders.concat(talus.map(colliderOf).filter(Boolean));
    const nearestMassif = massifColliders.length
      ? Math.min.apply(null, massifColliders.map(function (obstacle) {
        return Math.hypot(obstacle.x - spawn.x, obstacle.z - spawn.z);
      }))
      : 0;
    check('riverMassifClearOfSpawn', massifColliders.length >= 10 && nearestMassif > 80,
      massifColliders.length + ' massif collider(s), nearest ' + nearestMassif.toFixed(1) + ' m from spawn');
    const channelBlockers = world.obstacles.filter(function (obstacle) {
      return obstacle.z < 196 && world.riverDistance(obstacle.x, obstacle.z) < 7;
    });
    check('riverChannelStaysWadeable', channelBlockers.length === 0,
      channelBlockers.length + ' collider(s) in the channel below z 196');

    // Walk straight into the massif for 2 s; the colliders must keep the
    // player outside every rock body.
    const restore = { x: hook.controls.position.x, z: hook.controls.position.z, yaw: hook.controls.yaw };
    const walkX = world.riverEnds.source.x;
    hook.controls.position.set(walkX, world.heightAt(walkX, world.walkLimit - 6), world.walkLimit - 6);
    hook.controls.velocity.set(0, 0, 0);
    hook.controls.yaw = Math.PI; // face +z, towards the massif
    hook.controls.keys.add('KeyW');
    for (let step = 0; step < 120; step += 1) hook.controls.update(1 / 60);
    hook.controls.keys.delete('KeyW');
    let worstClearance = Infinity;
    for (const collider of world.obstacles) {
      if (collider.z <= 190) continue;
      const distance = Math.hypot(hook.controls.position.x - collider.x, hook.controls.position.z - collider.z);
      worstClearance = Math.min(worstClearance, distance - collider.r - 0.7);
    }
    check('riverMountainBlocksPlayer', Number.isFinite(worstClearance) && worstClearance >= -0.05,
      'clearance ' + (Number.isFinite(worstClearance) ? worstClearance.toFixed(2) : 'n/a') +
        ' m beyond collider radius + player radius');
    hook.controls.position.set(restore.x, world.heightAt(restore.x, restore.z), restore.z);
    hook.controls.velocity.set(0, 0, 0);
    hook.controls.yaw = restore.yaw;

    // AC4: the outflow hangs off the map edge ahead of spawn, with no rocks.
    const outflowHeight = outflowRibbon ? ribbonBox(outflowRibbon) : null;
    check('riverOutflowAheadOfSpawn',
      Boolean(outflowRibbon) && world.riverEnds.outflow.z < 0 && outflowRibbon.position.z < 0 &&
        world.riverDistance(outflowRibbon.position.x, outflowRibbon.position.z) < 2,
      'z=' + world.riverEnds.outflow.z.toFixed(1) + ' riverDistance=' +
        (outflowRibbon ? world.riverDistance(outflowRibbon.position.x, outflowRibbon.position.z).toFixed(2) : 'n/a') +
        ' distance=' + outflowDist.toFixed(1) + ' m from spawn');
    check('riverOutflowFallsOffMap',
      Boolean(outflowHeight) && outflowHeight.bottom < world.waterLevel - 3 &&
        Math.abs(outflowRibbon.position.z) > world.worldHalf - 1,
      outflowHeight ? 'bottom=' + outflowHeight.bottom.toFixed(2) + ' z=' + outflowRibbon.position.z.toFixed(1) : 'missing');
    // Only the outflow end is checked: pre-existing trees elsewhere on the map
    // may sit within 30 m of the river and are not part of this feature.
    const outflowRocks = world.obstacles.filter(function (obstacle) {
      return obstacle.z < -150 && world.riverDistance(obstacle.x, obstacle.z) < 30;
    });
    check('riverOutflowHasNoRocks', outflowRocks.length === 0,
      'no new collider near the outflow (' + outflowRocks.length + ' found)');

    // AC7: a small number of meshes, no shaders and canvas-only textures.
    let meshCount = 0;
    const shaderMaterials = [];
    const maps = [];
    for (const root of [sourceMountain, sourceFalls, outflowFalls, riverFlow, sourceRidges]) {
      if (!root) continue;
      root.traverse(function (object) {
        if (!object.isMesh) return;
        meshCount += 1;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!material) continue;
          if (material.isShaderMaterial) shaderMaterials.push(object.name || 'unnamed');
          if (material.map && maps.indexOf(material.map) === -1) maps.push(material.map);
        }
      });
    }
    check('riverEndMeshBudget', meshCount > 0 && meshCount <= 20, meshCount + ' meshes');
    check('riverEndNoShaderMaterial', shaderMaterials.length === 0, shaderMaterials.join(' | '));
    check('riverEndOnlyCanvasTextures',
      maps.length > 0 && maps.every(function (map) { return map.isCanvasTexture === true; }),
      maps.length + ' texture(s)');
    const newResources = win.performance.getEntriesByType('resource')
      .map(function (entry) { return entry.name; })
      .filter(function (name) { return /waterfall|foam|streak|river-flow/i.test(name); });
    check('riverEndNoNewResources', newResources.length === 0, newResources.join(' | '));

    // AC9 (R2): three backdrop ridge layers behind the massif, beyond the map
    // edge, with increasing depth and peak height.
    if (sourceRidges) {
      const layers = sourceRidges.children.filter(function (child) { return child.isMesh; })
        .map(function (mesh) {
          mesh.geometry.computeBoundingBox();
          const box = mesh.geometry.boundingBox;
          return { z: Math.abs(box.min.z), peak: box.max.y };
        })
        .sort(function (a, b) { return a.z - b.z; });
      const beyond = layers.length === 3 && layers.every(function (layer) {
        return layer.z > world.worldHalf;
      });
      // Revision 4: bigger peaks pushed further back with wide spacing, so the
      // layers give parallax depth; z >= 250, gaps >= 40 m, peaks >= 45/60/75 m.
      const ordered = layers.length === 3 &&
        layers[1].z > layers[0].z && layers[2].z > layers[1].z &&
        layers[1].peak > layers[0].peak && layers[2].peak > layers[1].peak;
      const deepEnough = layers.length === 3 && layers[0].z >= 250 &&
        layers[1].z - layers[0].z >= 40 && layers[2].z - layers[1].z >= 40 &&
        layers[0].peak >= 45 && layers[1].peak >= 60 && layers[2].peak >= 75;
      check('riverBackdropLayers', beyond && ordered && deepEnough,
        layers.length + ' layer(s) z=' + layers.map(function (layer) {
          return layer.z.toFixed(0) + '/' + layer.peak.toFixed(0) + 'm';
        }).join(', ') + ' gaps=' + (layers.length === 3
          ? (layers[1].z - layers[0].z).toFixed(0) + '/' + (layers[2].z - layers[1].z).toFixed(0)
          : 'n/a'));
    } else {
      check('riverBackdropLayers', false, 'source-ridges missing');
    }

    // AC5/AC6: the flow and the ribbons scroll from the source towards the
    // outflow in warm seasons and freeze completely in winter.
    if (typeof hook.getSeason === 'function') {
      const flowMap = riverFlow.material.map;
      const fallsMap = sourceRibbon.material.map;
      const position = riverFlow.geometry.attributes.position;
      const uv = riverFlow.geometry.attributes.uv;
      let minIndex = 0;
      let maxIndex = 0;
      for (let i = 0; i < position.count; i += 1) {
        if (position.getZ(i) < position.getZ(minIndex)) minIndex = i;
        if (position.getZ(i) > position.getZ(maxIndex)) maxIndex = i;
      }
      const uvTowardsSource = uv.getY(maxIndex) > uv.getY(minIndex);

      // AC10 (R2): the strip spans 60-100 % of the locally wetted river width
      // and never reaches the banks. Each strip row is a vertex pair.
      const flowRows = [];
      for (let i = 0; i + 1 < position.count; i += 2) {
        flowRows.push({
          z: position.getZ(i),
          centre: (position.getX(i) + position.getX(i + 1)) / 2,
          half: Math.abs(position.getX(i + 1) - position.getX(i)) / 2,
        });
      }
      let ratioMin = Infinity;
      let ratioMax = 0;
      let bankViolations = 0;
      let offCentreRows = 0;
      for (let i = 0; i < flowRows.length; i += 24) {
        const row = flowRows[i];
        const scan = function (direction) {
          for (let d = 0.5; d <= 14; d += 0.5) {
            if (world.heightAt(row.centre + direction * d, row.z) >= world.waterLevel) return d - 0.5;
          }
          return 14;
        };
        const wetted = Math.min(scan(-1), scan(1));
        const ratio = wetted > 0 ? row.half / wetted : 0;
        ratioMin = Math.min(ratioMin, ratio);
        ratioMax = Math.max(ratioMax, ratio);
        if (world.heightAt(row.centre - row.half, row.z) >= world.waterLevel ||
          world.heightAt(row.centre + row.half, row.z) >= world.waterLevel) bankViolations += 1;
        if (world.riverDistance(row.centre, row.z) > 0.01) offCentreRows += 1;
      }
      check('riverFlowFollowsRiver',
        Number.isFinite(ratioMin) && ratioMin >= 0.6 && ratioMax <= 1 && bankViolations === 0 &&
          offCentreRows === 0 && uvTowardsSource,
        'half-width/wetted ' + ratioMin.toFixed(2) + '-' + ratioMax.toFixed(2) +
          ' bankOverlap=' + bankViolations + ' offCentreRows=' + offCentreRows +
          ' uv increases towards +z=' + uvTowardsSource);
      check('riverFlowLowContrast',
        riverFlow.material.opacity <= 0.4 && sourceFoam.material.opacity <= 0.35,
        'flow opacity=' + riverFlow.material.opacity + ' foam opacity=' + sourceFoam.material.opacity);

      const warmLabel = seasonLabel(doc);
      const warmId = { 'Sommer': 'summer', 'Høst': 'autumn', 'Vinter': 'winter', 'Vår': 'spring' }[warmLabel] || 'summer';
      world.applySeason(hook.getSeason('summer'));
      // Texture offsets wrap with RepeatWrapping, so compare them as a
      // forward delta modulo one texture period instead of raw values.
      const forward = function (from, to) { return ((to - from) % 1 + 1) % 1; };
      // AC11 (R2): softened specular; AC9: the cliff is vertex-coloured by the
      // season palette (winter repaint gives snow on the tops).
      check('riverWaterHighlightSoft',
        waterMesh.material.roughness >= 0.4 && waterMesh.material.metalness <= 0.1,
        'roughness=' + waterMesh.material.roughness + ' metalness=' + waterMesh.material.metalness);
      const cliffColours = cliff && cliff.geometry.attributes.color;
      const summerColours = cliffColours ? Array.prototype.slice.call(cliffColours.array, 0, 12) : [];

      // Revision 3: the notch interior is water/wet-rock coloured, not grass.
      const summer = hook.getSeason('summer');
      // Vertex colours are stored in linear space, so compare in linear space.
      const toLinear = function (value) {
        return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
      };
      const channel = function (hex) {
        return [
          toLinear((hex >> 16 & 255) / 255),
          toLinear((hex >> 8 & 255) / 255),
          toLinear((hex & 255) / 255),
        ];
      };
      const waterRGB = channel(summer.water.color);
      const grassRGB = channel(summer.terrain.grassA);
      let notchSamples = 0;
      let grassLike = 0;
      if (cliff && cliffColours && sourceHeight) {
        const notchPosition = cliff.geometry.attributes.position;
        for (let i = 0; i < notchPosition.count; i += 1) {
          const dx = notchPosition.getX(i) - sourceRibbon.position.x;
          const y = notchPosition.getY(i);
          if (Math.abs(dx) > 3.2 || y < sourceHeight.top - 0.6 || y > sourceHeight.top + 7) continue;
          if (notchPosition.getZ(i) < sourceRibbon.position.z) continue;
          const colour = [cliffColours.array[i * 3], cliffColours.array[i * 3 + 1], cliffColours.array[i * 3 + 2]];
          const toWater = Math.abs(colour[0] - waterRGB[0]) + Math.abs(colour[1] - waterRGB[1]) +
            Math.abs(colour[2] - waterRGB[2]);
          const toGrass = Math.abs(colour[0] - grassRGB[0]) + Math.abs(colour[1] - grassRGB[1]) +
            Math.abs(colour[2] - grassRGB[2]);
          notchSamples += 1;
          if (toGrass <= toWater) grassLike += 1;
        }
      }
      check('riverNotchPaintedAsWater', notchSamples > 0 && grassLike === 0,
        notchSamples + ' notch vertex colour(s), grass-like=' + grassLike);
      const warmBefore = { flow: flowMap.offset.y, falls: fallsMap.offset.y };
      const warmVisible = riverFlow.visible && sourceFoam.visible && outflowFoam.visible;
      world.update(1, 0.1, hook.camera);
      const warmAfter = { flow: flowMap.offset.y, falls: fallsMap.offset.y };
      check('riverFlowVisibleInSummer', warmVisible,
        'flow=' + riverFlow.visible + ' foam=' + sourceFoam.visible + '/' + outflowFoam.visible);
      const flowStep = forward(warmBefore.flow, warmAfter.flow);
      const fallsStep = forward(warmBefore.falls, warmAfter.falls);
      // Revision 3 halves the scroll speed: dt 0.1 gives 0.025 (flow) and
      // 0.055 (ribbons) texture units per update.
      check('riverFlowScrollsToOutflow', Math.abs(flowStep - 0.025) < 0.005,
        'flow offset ' + warmBefore.flow.toFixed(4) + ' -> ' + warmAfter.flow.toFixed(4) +
          ' (step ' + flowStep.toFixed(4) + ', expected 0.0250)');
      check('riverFallsScrollDown', Math.abs(fallsStep - 0.055) < 0.008,
        'falls offset ' + warmBefore.falls.toFixed(4) + ' -> ' + warmAfter.falls.toFixed(4) +
          ' (step ' + fallsStep.toFixed(4) + ', expected 0.0550)');

      world.applySeason(hook.getSeason('winter'));
      const winterBefore = { flow: flowMap.offset.y, falls: fallsMap.offset.y };
      world.update(2, 0.1, hook.camera);
      world.update(3, 0.1, hook.camera);
      check('riverFrozenInWinter',
        world.frozen === true && !riverFlow.visible &&
          !sourceFoam.visible && !outflowFoam.visible &&
          flowMap.offset.y === winterBefore.flow && fallsMap.offset.y === winterBefore.falls,
        'frozen=' + world.frozen + ' flow=' + riverFlow.visible + ' foam=' +
          sourceFoam.visible + '/' + outflowFoam.visible +
          ' offsets=' + (flowMap.offset.y === winterBefore.flow && fallsMap.offset.y === winterBefore.falls));
      check('riverStillWaterInWinter', waterMesh.position.y === world.waterLevel,
        'water y=' + waterMesh.position.y.toFixed(4) + ' level=' + world.waterLevel);
      const winterColours = cliffColours ? Array.prototype.slice.call(cliffColours.array, 0, 12) : [];
      const repainted = summerColours.length > 0 &&
        summerColours.some(function (value, index) {
          return Math.abs(value - winterColours[index]) > 0.02;
        });
      check('riverMassifVertexColoured',
        Boolean(cliff) && cliff.material.vertexColors === true && Boolean(cliffColours) && repainted,
        'vertexColors=' + (cliff ? cliff.material.vertexColors : 'n/a') +
          ' repaintedBySeason=' + repainted);
      const winterWater = hook.getSeason('winter').water;
      check('riverWinterWaterUnchanged',
        winterWater.roughness === 0.42 && winterWater.metalness === 0.04,
        'roughness=' + winterWater.roughness + ' metalness=' + winterWater.metalness);

      world.applySeason(hook.getSeason(warmId));
      const restoreBefore = flowMap.offset.y;
      world.update(1, 0.1, hook.camera);
      check('riverFlowRestoredAfterWinter',
        world.frozen === false && riverFlow.visible && sourceFoam.visible && outflowFoam.visible &&
          forward(restoreBefore, flowMap.offset.y) > 0 && waterMesh.position.y !== world.waterLevel,
        'frozen=' + world.frozen + ' flow=' + riverFlow.visible + ' bob=' + (waterMesh.position.y - world.waterLevel).toFixed(4));
    }
  }

  // ---- F013: secret cave behind the source waterfall ----
  if (playing && hook && hook.world) {
    const world = hook.world;
    const cave = hook.cave;
    const tm = hook.timeMachine;
    const sourceX = world.riverEnds.source.x;
    const spawn = world.spawn;
    const scene = hook.camera.parent;
    const seasonIdOfLabel = function (label) {
      return { 'Sommer': 'summer', 'Høst': 'autumn', 'Vinter': 'winter', 'Vår': 'spring' }[label] || 'summer';
    };
    const storedSeasonKey = 'artworld:season:' + EXPECTED_VERSION;

    check('caveHookExposed',
      Boolean(cave && cave.group && cave.trigger && cave.maze && cave.glassMachine) &&
        cave.inCave === false && cave.walkLimit > 0,
      cave ? 'group=' + (cave.group ? cave.group.name : 'missing') + ' walkLimit=' + cave.walkLimit : 'no cave hook');

    if (cave && cave.group) {
      // AC1: a dark opening behind the lower part of the source ribbon.
      const sourceRibbonElement = scene.getObjectByName('source-falls-ribbon');
      const opening = scene.getObjectByName('source-cave-opening');
      let ribbonTopY = 0;
      let ribbonZ = 0;
      if (sourceRibbonElement) {
        sourceRibbonElement.geometry.computeBoundingBox();
        ribbonTopY = sourceRibbonElement.position.y + sourceRibbonElement.geometry.boundingBox.max.y;
        ribbonZ = sourceRibbonElement.position.z;
      }
      let openingTopY = 0;
      if (opening) {
        opening.geometry.computeBoundingBox();
        openingTopY = opening.position.y + opening.geometry.boundingBox.max.y;
      }
      const openingDark = Boolean(opening) && opening.material.color.getHex() <= 0x202020;
      check('caveOpeningBehindRibbon',
        Boolean(opening && sourceRibbonElement) &&
          Math.abs(opening.position.x - sourceRibbonElement.position.x) <= 0.5 &&
          opening.position.z > ribbonZ &&
          openingTopY < ribbonTopY &&
          openingDark,
        opening && sourceRibbonElement
          ? 'dx=' + (opening.position.x - sourceRibbonElement.position.x).toFixed(2) +
            ' z=' + opening.position.z.toFixed(2) + ' ribbonZ=' + ribbonZ.toFixed(2) +
            ' top=' + openingTopY.toFixed(2) + ' ribbonTop=' + ribbonTopY.toFixed(2) +
            ' dark=' + openingDark
          : 'opening or ribbon missing');

      const seasonLabelAtEntry = seasonLabel(doc);
      const seasonAtEntry = seasonIdOfLabel(seasonLabelAtEntry);
      const foundAtEntry = doc.getElementById('hud-found').textContent.trim();
      const machineOnAtEntry = tm.isOn;
      const storedSeasonAtEntry = win.localStorage.getItem(storedSeasonKey);

      // AC2: walking into the channel volume starts the hyperspeed + fade.
      teleport(hook, sourceX, 193);
      let overlaysSeen = false;
      const transitionSeen = await waitFor(function () {
        overlaysSeen = overlaysSeen || fadeActive(doc) || hyperspeedVisible(doc);
        return hook.state.phase === 'transition';
      }, 40, 50);
      check('caveEntryTriggersFade', Boolean(transitionSeen) && overlaysSeen,
        'phase=' + hook.state.phase + ' fade=' + fadeActive(doc) +
          ' hyperspeed=' + hyperspeedVisible(doc));

      // AC2 (second half): after the fade the player is inside the cave.
      const entered = await waitFor(function () {
        return cave.inCave === true && hook.state.phase === 'playing';
      }, 120, 100);
      check('cavePlayerInCave',
        Boolean(entered) &&
          Math.hypot(hook.controls.position.x, hook.controls.position.z) <= cave.walkLimit + 0.01,
        'inCave=' + cave.inCave + ' phase=' + hook.state.phase +
          ' at ' + Math.hypot(hook.controls.position.x, hook.controls.position.z).toFixed(2) +
          ' m, walkLimit=' + cave.walkLimit);

      // AC3: outdoor world hidden and unchanged (season, found set, machine).
      const lights = world.lights ? [world.lights.hemi, world.lights.sun, world.lights.fill] : [];
      const lightsDimmed = lights.length === 3 && lights.every(function (light) {
        return light.intensity === 0;
      });
      check('caveOutdoorHiddenUntouched',
        cave.inCave === true && world.group.visible === false && cave.group.visible === true &&
          lightsDimmed &&
          seasonLabel(doc) === seasonLabelAtEntry &&
          doc.getElementById('hud-found').textContent.trim() === foundAtEntry &&
          tm.isOn === machineOnAtEntry,
        'worldVisible=' + world.group.visible + ' caveVisible=' + cave.group.visible +
          ' lightsDimmed=' + lightsDimmed + ' season=' + seasonLabel(doc) +
          ' found=' + doc.getElementById('hud-found').textContent.trim() + ' isOn=' + tm.isOn);

      // Outdoor objects that are parented to the scene directly (characters and
      // the time machine) must vanish together with world.group inside the cave.
      const charGroup = scene.getObjectByName('characters');
      const machineGroup = scene.getObjectByName('time-machine');
      check('caveOutdoorObjectsHidden',
        Boolean(charGroup) && charGroup.visible === false &&
          Boolean(machineGroup) && machineGroup.visible === false,
        'characters=' + (charGroup ? charGroup.visible : 'missing') +
          ' timeMachine=' + (machineGroup ? machineGroup.visible : 'missing'));

      // HUD hint: one short Norwegian line on the first entry only.
      const hintText = doc.getElementById('season-toast').textContent.trim();
      check('caveFirstEntryHint', hintText === 'Finn veien gjennom hulen', hintText);

      // AC5: emissive gems in the four time-machine glow colours, on the walls
      // and on the ceilings, with no point lights in the cave.
      const allowedColours = ['7fd8ff', '1d6f9a', '65d4ff', 'e6fbff'];
      const gemMeshes = Array.isArray(cave.gems) ? cave.gems : [];
      const usedColours = [];
      let foreignColours = 0;
      let wallGems = 0;
      let ceilingGems = 0;
      for (const gem of gemMeshes) {
        if (!gem.material || !gem.material.emissive || !gem.material.color) {
          foreignColours += 1;
          continue;
        }
        const emissive = gem.material.emissive.getHexString();
        const surface = gem.material.color.getHexString();
        if (allowedColours.indexOf(emissive) === -1 || allowedColours.indexOf(surface) === -1) {
          foreignColours += 1;
          continue;
        }
        if (usedColours.indexOf(emissive) === -1) usedColours.push(emissive);
        if (gem.position.y > 2.5) ceilingGems += 1;
        else if (gem.position.y >= 0.8) wallGems += 1;
      }
      check('caveGemsGlowColours',
        gemMeshes.length >= 12 && foreignColours === 0 && usedColours.length === 4 &&
          wallGems >= 4 && ceilingGems >= 4,
        gemMeshes.length + ' gem(s) colours=' + usedColours.join(',') +
          ' foreign=' + foreignColours + ' wall=' + wallGems + ' ceiling=' + ceilingGems);
      let pointLights = 0;
      let hemisphereLights = 0;
      cave.group.traverse(function (object) {
        if (object.isPointLight) pointLights += 1;
        if (object.isHemisphereLight) hemisphereLights += 1;
      });
      check('caveLightBudget', pointLights === 0 && hemisphereLights >= 1,
        'point=' + pointLights + ' hemisphere=' + hemisphereLights);

      // AC4: the entrance wall is ice in winter and water in the other seasons.
      const warmSeasonIds = ['summer', 'spring', 'autumn'];
      cave.enter(hook.getSeason('winter'), machineOnAtEntry);
      const winterKind = cave.entranceWall.userData.kind;
      const iceMaterialId = cave.entranceWall.material.uuid;
      const warmKinds = warmSeasonIds.map(function (id) {
        cave.enter(hook.getSeason(id), machineOnAtEntry);
        return cave.entranceWall.userData.kind;
      });
      const waterMaterialDifferent = cave.entranceWall.material.uuid !== iceMaterialId;
      cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
      check('caveSeasonWallMatchesSeason',
        winterKind === 'ice' &&
          warmKinds.every(function (kind) { return kind === 'water'; }) &&
          waterMaterialDifferent,
        'winter=' + winterKind + ' warm=' + warmKinds.join(',') +
          ' materialsDifferent=' + waterMaterialDifferent);

      // AC6: a real maze with wall colliders and two or three dead ends, and a
      // wall that actually stops the player.
      const mazeCells = cave.maze.cells;
      const exitCells = [
        [Math.floor(cave.maze.cols / 2), 0],
        [Math.floor(cave.maze.cols / 2), cave.maze.rows - 1],
      ];
      const isExitCell = function (cell) {
        return exitCells.some(function (pair) {
          return pair[0] === cell.col && pair[1] === cell.row;
        });
      };
      const openCount = function (cell) {
        return ['n', 'e', 's', 'w'].filter(function (key) {
          return cell.links[key] === true;
        }).length;
      };
      const deadEndCount = mazeCells.filter(function (cell) {
        return openCount(cell) === 1 && !isExitCell(cell);
      }).length;
      const southEdge = Math.max.apply(null, mazeCells.map(function (cell) { return cell.z; })) +
        cave.maze.cellSize / 2;
      const southWall = cave.maze.wallColliders.filter(function (collider) {
        return Math.abs(collider.z - southEdge) < 0.2 && collider.x > 3 && collider.x < 9;
      })[0];
      let blockedZ = 0;
      if (southWall) {
        hook.controls.position.set(southWall.x, 0, southEdge - 2.6);
        hook.controls.velocity.set(0, 0, 0);
        hook.controls.yaw = Math.PI; // face +z, towards the entrance wall
        hook.controls.keys.add('KeyW');
        for (let step = 0; step < 90; step += 1) hook.controls.update(1 / 60);
        hook.controls.keys.delete('KeyW');
        blockedZ = hook.controls.position.z;
        hook.controls.position.set(cave.spawn.x, 0, cave.spawn.z);
        hook.controls.velocity.set(0, 0, 0);
        hook.controls.yaw = 0;
      }
      const stoppedByWall = Boolean(southWall) &&
        blockedZ <= southWall.z - southWall.r - 0.7 + 0.06 &&
        blockedZ >= southEdge - 2.6;
      check('caveMazeWallsAndDeadEnds',
        mazeCells.length === cave.maze.cols * cave.maze.rows &&
          cave.maze.wallColliders.length >= 8 &&
          deadEndCount >= 2 &&
          stoppedByWall,
        mazeCells.length + ' cells, ' + cave.maze.wallColliders.length + ' wall collider(s), ' +
          deadEndCount + ' dead end(s), wall stop at z=' + blockedZ.toFixed(2) +
          ' (wall z=' + southEdge.toFixed(2) + ')');

      // AC7: the transparent glass machine mirrors the real machine's state
      // captured at entry (both off and on).
      const glass = cave.glassMachine;
      const glassMeshes = [];
      glass.group.traverse(function (object) {
        if (object.isMesh) glassMeshes.push(object);
      });
      const transparentMeshes = glassMeshes.filter(function (mesh) {
        return Boolean(mesh.material) && mesh.material.transparent === true &&
          mesh.material.opacity < 0.7;
      });
      const snapshotMatches = glass.isOn === machineOnAtEntry;
      cave.enter(hook.getSeason(seasonAtEntry), false);
      const offMatches = glass.glow.visible === false && glass.ring.rotation.y === 0;
      cave.enter(hook.getSeason(seasonAtEntry), true);
      const onMatches = glass.glow.visible === true && glass.ring.rotation.y !== 0;
      cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
      check('caveGlassMachineMirrorsState',
        glassMeshes.length >= 5 && transparentMeshes.length >= 3 &&
          snapshotMatches && offMatches && onMatches && glass.isOn === machineOnAtEntry,
        glassMeshes.length + ' mesh(es), transparent=' + transparentMeshes.length +
          ' snapshot=' + snapshotMatches + ' off=' + offMatches + ' on=' + onMatches);

      // ---- F014: the blind die that roams the maze ----
      {
        const die = cave.die;
        const dieBox = die && die.cube;
        const dieCells = cave.maze.cells;
        const dieCellSize = cave.maze.cellSize;
        const entranceCol = Math.floor(cave.maze.cols / 2);
        const exitRow = cave.maze.rows - 1;
        const cellKey = function (cell) { return cell.col + ',' + cell.row; };
        const cellAt = function (col, row) {
          return dieCells.filter(function (cell) {
            return cell.col === col && cell.row === row;
          })[0];
        };
        const qMul = function (a, b) {
          return {
            x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
            y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
            z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
            w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
          };
        };
        const qConj = function (a) { return { x: -a.x, y: -a.y, z: -a.z, w: a.w }; };
        const qOf = function () {
          return {
            x: dieBox.quaternion.x,
            y: dieBox.quaternion.y,
            z: dieBox.quaternion.z,
            w: dieBox.quaternion.w,
          };
        };
        const qAngleAxis = function (q) {
          const w = Math.min(1, Math.abs(q.w));
          const angle = 2 * Math.acos(w);
          const s = Math.sqrt(Math.max(0, 1 - w * w));
          return { angle: angle, axis: s < 1e-6 ? [0, 0, 0] : [q.x / s, q.y / s, q.z / s] };
        };
        const qRotate = function (q, v) {
          const r = qMul(qMul(q, { x: v[0], y: v[1], z: v[2], w: 0 }), qConj(q));
          return [r.x, r.y, r.z];
        };
        const allowedDieColours = ['7fd8ff', '1d6f9a', '65d4ff', 'e6fbff'];

        // AC1 + AC2: the hook exposes a crystal cube with six flat faces,
        // resting flat on a maze cell centre two or more rows into the maze.
        const dieMaterial = dieBox && dieBox.material;
        const dieParams = dieBox && dieBox.geometry ? dieBox.geometry.parameters : null;
        const dieColour = dieMaterial && dieMaterial.color ? dieMaterial.color.getHexString() : '';
        const dieEmissive = dieMaterial && dieMaterial.emissive ? dieMaterial.emissive.getHexString() : '';
        const dieShapeOk = Boolean(dieParams) && dieParams.width >= 1.6 &&
          dieParams.height >= 1.6 && dieParams.depth >= 1.6;
        const dieMaterialOk = Boolean(dieMaterial) &&
          allowedDieColours.indexOf(dieColour) !== -1 &&
          allowedDieColours.indexOf(dieEmissive) !== -1 &&
          Math.abs(dieMaterial.emissiveIntensity - 1.4) < 0.05 &&
          Math.abs(dieMaterial.roughness - 0.35) < 1e-6 &&
          Math.abs(dieMaterial.metalness - 0.1) < 1e-6 &&
          dieMaterial.flatShading === true;
        const dieCell = die ? die.cell : null;
        const dieAtCellCentre = die ? dieCells.filter(function (cell) {
          return Math.abs(cell.x - die.group.position.x) < 0.01 &&
            Math.abs(cell.z - die.group.position.z) < 0.01;
        })[0] : null;
        const dieFlat = Boolean(die) && Math.abs(die.group.position.y) < 1e-6 &&
          Math.abs(die.cube.position.y - die.size / 2) < 1e-6;
        check('caveDieHookExposed',
          Boolean(die && dieBox && dieBox.isMesh) && dieShapeOk && dieMaterialOk &&
            die.group.parent === cave.group && dieFlat &&
            Boolean(dieAtCellCentre) && dieCell.row >= 1 && dieCell.row <= exitRow,
          die ? 'size=' + (dieParams ? dieParams.width : '?') + ' colour=' + dieColour +
            '/' + dieEmissive + ' parent=' + (die.group.parent === cave.group) +
            ' flat=' + dieFlat + ' cell=' + dieCell.col + ',' + dieCell.row
            : 'no cave.die hook');

        // AC1: 21 pips, standard 1-6 layout, opposite faces summing to 7.
        const pipFaces = { 'x+': 0, 'x-': 0, 'y+': 0, 'y-': 0, 'z+': 0, 'z-': 0 };
        const pips = die ? die.pips : [];
        let pipMaterialsOk = pips.length > 0;
        for (const pip of pips) {
          if (!pip.material || !pip.material.emissive ||
              pip.material.emissive.getHex() !== 0 ||
              !pip.material.color || pip.material.color.getHex() > 0x202020 ||
              pip.parent !== dieBox) {
            pipMaterialsOk = false;
          }
          const px = pip.position.x;
          const py = pip.position.y;
          const pz = pip.position.z;
          const ax = Math.abs(px);
          const ay = Math.abs(py);
          const az = Math.abs(pz);
          if (ax >= ay && ax >= az) pipFaces[px > 0 ? 'x+' : 'x-'] += 1;
          else if (ay >= az) pipFaces[py > 0 ? 'y+' : 'y-'] += 1;
          else pipFaces[pz > 0 ? 'z+' : 'z-'] += 1;
        }
        const pipCounts = Object.keys(pipFaces).map(function (key) {
          return pipFaces[key];
        }).sort(function (a, b) { return a - b; });
        const pipCountsOk = pipCounts.join(',') === '1,2,3,4,5,6';
        const oppositeOk = pipFaces['x+'] + pipFaces['x-'] === 7 &&
          pipFaces['y+'] + pipFaces['y-'] === 7 &&
          pipFaces['z+'] + pipFaces['z-'] === 7;
        check('caveDieFacesHavePips',
          Boolean(dieBox) && pips.length === 21 && pipCountsOk && oppositeOk && pipMaterialsOk,
          pips.length + ' pip(s) faces=' + Object.keys(pipFaces).map(function (key) {
            return key + ':' + pipFaces[key];
          }).join(' ') + ' dark=' + pipMaterialsOk);

        // AC3: two 180 s simulations with the player in different places must
        // produce the same cell sequence (the die never reads the player), with
        // 1-3 cell moves along links and rests in between, inside the maze only.
        const validDieCells = {};
        for (const cell of dieCells) validDieCells[cellKey(cell)] = cell;
        const simulateDie = function (playerX, playerZ) {
          cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
          hook.controls.position.set(playerX, 0, playerZ);
          hook.controls.velocity.set(0, 0, 0);
          const visited = [cellKey(die.cell)];
          const moves = [];
          let moveLength = 0;
          let restFrames = 0;
          let previousState = die.state;
          for (let step = 0; step < 180 * 60; step += 1) {
            const before = cellKey(die.cell);
            die.update(1 / 60);
            const after = cellKey(die.cell);
            if (after !== before) {
              moveLength += 1;
              visited.push(after);
            }
            if (die.state === 'rest') restFrames += 1;
            if (previousState === 'tumble' && die.state === 'rest') {
              moves.push(moveLength);
              moveLength = 0;
            }
            previousState = die.state;
          }
          return { visited: visited, moves: moves, restFrames: restFrames };
        };
        const blindRunA = simulateDie(cave.spawn.x, cave.spawn.z);
        const blindRunB = simulateDie(0, -18);
        const blindCellsOk = blindRunA.visited.every(function (key) {
          return validDieCells[key] !== undefined;
        });
        const blindMovesOk = blindRunA.moves.length >= 2 && blindRunA.moves.every(function (length) {
          return length >= 1 && length <= 3;
        });
        const blindRestsOk = blindRunA.restFrames > 180 * 60 * 0.3;
        const blindIdentical = blindRunA.visited.join(' ') === blindRunB.visited.join(' ');
        check('caveDieBlindRandomWalk',
          blindCellsOk && blindMovesOk && blindRestsOk && blindIdentical &&
            blindRunA.visited.length > 10,
          blindRunA.visited.length + ' cells, ' + blindRunA.moves.length + ' move(s) of ' +
            (blindRunA.moves.length ? blindRunA.moves.join('/') : 'none') +
            ' in maze=' + blindCellsOk + ' identical=' + blindIdentical +
            ' restFrames=' + blindRunA.restFrames);

        // AC4: placed on the entrance cell, the die backs away to at least two
        // cells of path distance within six seconds.
        const distanceMap = new Map();
        const entranceCell = cellAt(entranceCol, 0);
        const distanceDirs = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
        const oppositeDir = { n: 's', s: 'n', e: 'w', w: 'e' };
        distanceMap.set(entranceCell, 0);
        const distanceQueue = [entranceCell];
        while (distanceQueue.length > 0) {
          const current = distanceQueue.shift();
          for (const dir of ['n', 'e', 's', 'w']) {
            if (!current.links[dir]) continue;
            const next = cellAt(current.col + distanceDirs[dir][0], current.row + distanceDirs[dir][1]);
            if (!next || !next.links[oppositeDir[dir]] || distanceMap.has(next)) continue;
            distanceMap.set(next, distanceMap.get(current) + 1);
            distanceQueue.push(next);
          }
        }
        const mazeDistance = function (cell) {
          const found = distanceMap.get(cellAt(cell.col, cell.row));
          return found === undefined ? Infinity : found;
        };
        cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
        die.place(entranceCol, 0);
        const retreatStart = mazeDistance(die.cell);
        let retreatReachedAt = null;
        for (let step = 0; step < 6 * 60; step += 1) {
          die.update(1 / 60);
          if (mazeDistance(die.cell) >= 2) {
            retreatReachedAt = (step + 1) / 60;
            break;
          }
        }
        check('caveDieRetreatsFromEntrance',
          retreatStart === 0 && retreatReachedAt !== null && retreatReachedAt <= 6,
          'start distance=' + retreatStart + ' reached >=2 at t=' +
            (retreatReachedAt === null ? 'never' : retreatReachedAt.toFixed(2) + ' s'));

        // AC5: one step is a 90 degree turn about the leading bottom edge
        // (axis perpendicular to travel) and ends flat on the next cell centre.
        cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
        let tumbleQuat = null;
        let tumbleDir = null;
        let tumbleStartCell = null;
        let tumbleHalf = null;
        let tumbleEnd = null;
        let tumblePrevProgress = 0;
        for (let step = 0; step < 1200 && !tumbleEnd; step += 1) {
          const wasRest = die.state === 'rest';
          const beforeQuat = qOf();
          const beforeCell = cellAt(die.cell.col, die.cell.row);
          const progress = die.stepProgress;
          die.update(1 / 60);
          if (wasRest && die.state === 'tumble') {
            tumbleQuat = beforeQuat;
            tumbleDir = die.stepDirection;
            tumbleStartCell = beforeCell;
          }
          if (tumbleQuat && !tumbleHalf && die.state === 'tumble' && die.stepProgress >= 0.5) {
            tumbleHalf = { quat: qOf(), progress: die.stepProgress };
          }
          if (tumbleQuat && !tumbleEnd && tumblePrevProgress > 0.8 &&
              (die.state === 'rest' || die.stepProgress < 0.3)) {
            tumbleEnd = {
              quat: qOf(),
              cell: cellAt(die.cell.col, die.cell.row),
              position: { x: die.group.position.x, z: die.group.position.z },
              localY: die.cube.position.y,
            };
          }
          tumblePrevProgress = progress;
        }
        let tumbleOk = false;
        let tumbleDetail = 'no tumble observed';
        if (tumbleQuat && tumbleEnd && tumbleStartCell && tumbleEnd.cell) {
          const dx = tumbleEnd.cell.x - tumbleStartCell.x;
          const dz = tumbleEnd.cell.z - tumbleStartCell.z;
          const length = Math.hypot(dx, dz);
          const expectedAxis = [dz / length, 0, -dx / length];
          const relFull = qAngleAxis(qMul(tumbleEnd.quat, qConj(tumbleQuat)));
          const fullAxisDot = relFull.axis[0] * expectedAxis[0] +
            relFull.axis[1] * expectedAxis[1] + relFull.axis[2] * expectedAxis[2];
          const relHalf = tumbleHalf
            ? qAngleAxis(qMul(tumbleHalf.quat, qConj(tumbleQuat)))
            : { angle: NaN, axis: [0, 0, 0] };
          const halfAxisDot = relHalf.axis[0] * expectedAxis[0] +
            relHalf.axis[2] * expectedAxis[2];
          const flatUp = qRotate(tumbleEnd.quat, [0, 1, 0]);
          const flat = Math.max(Math.abs(flatUp[0]), Math.abs(flatUp[1]), Math.abs(flatUp[2])) > 0.999;
          const endCentreOk = Math.hypot(
            tumbleEnd.position.x - tumbleEnd.cell.x,
            tumbleEnd.position.z - tumbleEnd.cell.z,
          ) <= 0.05 && Math.abs(tumbleEnd.localY - die.size / 2) <= 0.05;
          const adjacent = Math.abs(tumbleStartCell.col - tumbleEnd.cell.col) +
            Math.abs(tumbleStartCell.row - tumbleEnd.cell.row) === 1;
          tumbleOk = adjacent && endCentreOk && flat &&
            Math.abs(relFull.angle - Math.PI / 2) < 0.02 && fullAxisDot > 0.99 &&
            Math.abs(relHalf.angle - Math.PI / 4) < 0.02 && halfAxisDot > 0.99;
          tumbleDetail = 'dir=' + tumbleDir + ' cell=' + tumbleStartCell.col + ',' +
            tumbleStartCell.row + '->' + tumbleEnd.cell.col + ',' + tumbleEnd.cell.row +
            ' angle=' + relFull.angle.toFixed(3) + ' half=' + relHalf.angle.toFixed(3) +
            ' axisDot=' + fullAxisDot.toFixed(3) + '/' + halfAxisDot.toFixed(3) +
            ' flat=' + flat + ' centre=' + endCentreOk;
        }
        check('caveDieTumbles', tumbleOk, tumbleDetail);

        // AC6: walking into the resting die resets the player to the cave spawn
        // (the die placed one cell west of the entrance), with no transition.
        cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
        die.place(entranceCol - 1, 0);
        hook.controls.position.set(cellAt(entranceCol, 0).x, 0, cellAt(entranceCol, 0).z);
        hook.controls.velocity.set(0, 0, 0);
        hook.controls.yaw = Math.PI / 2; // face -x, towards the die
        hook.controls.keys.add('KeyW');
        const dieX = die.position.x;
        let hitMinX = hook.controls.position.x;
        let hitReachedSpawn = false;
        for (let frame = 0; frame < 60; frame += 1) {
          await sleep(16);
          hitMinX = Math.min(hitMinX, hook.controls.position.x);
          if (Math.hypot(hook.controls.position.x - cave.spawn.x,
            hook.controls.position.z - cave.spawn.z) < 0.3) {
            hitReachedSpawn = true;
            break;
          }
        }
        hook.controls.keys.delete('KeyW');
        const hitToast = doc.getElementById('season-toast').textContent.trim();
        check('caveDieHitKnocksBackToSpawn',
          hitReachedSpawn && hitMinX > dieX &&
            cave.inCave === true && hook.state.phase === 'playing' &&
            hook.state.transition === 'idle' &&
            hitToast === 'Terningen traff deg – tilbake til start',
          'reachedSpawn=' + hitReachedSpawn + ' minX=' + hitMinX.toFixed(2) +
            ' dieX=' + dieX.toFixed(2) + ' inCave=' + cave.inCave +
            ' phase=' + hook.state.phase + ' transition=' + hook.state.transition +
            ' toast="' + hitToast + '"');

        // AC7: the entrance hall and the chamber are safe zones; standing in
        // them for two seconds never moves the player.
        cave.enter(hook.getSeason(seasonAtEntry), machineOnAtEntry);
        die.place(entranceCol, 0);
        hook.controls.position.set(cave.spawn.x, 0, cave.spawn.z);
        hook.controls.velocity.set(0, 0, 0);
        const safeSpawnBefore = { x: hook.controls.position.x, z: hook.controls.position.z };
        await sleep(2000);
        const safeSpawnMoved = Math.hypot(
          hook.controls.position.x - safeSpawnBefore.x,
          hook.controls.position.z - safeSpawnBefore.z,
        );
        die.place(entranceCol, exitRow);
        hook.controls.position.set(0, 0, -16.1);
        hook.controls.velocity.set(0, 0, 0);
        const safeChamberBefore = { x: hook.controls.position.x, z: hook.controls.position.z };
        await sleep(2000);
        const safeChamberMoved = Math.hypot(
          hook.controls.position.x - safeChamberBefore.x,
          hook.controls.position.z - safeChamberBefore.z,
        );
        check('caveDieSafeZones',
          safeSpawnMoved < 0.05 && safeChamberMoved < 0.05 &&
            cave.inCave === true && hook.state.phase === 'playing' &&
            hook.state.transition === 'idle',
          'spawn moved=' + safeSpawnMoved.toFixed(3) +
            ' chamber moved=' + safeChamberMoved.toFixed(3) +
            ' inCave=' + cave.inCave + ' phase=' + hook.state.phase);

        // Leave the die at its deterministic start cell for the exit check.
        die.reset();
      }

      // AC8: walking up to the glass machine returns to the exact spawn with
      // the same season and found set, and no season transition.
      hook.controls.position.set(glass.position.x, 0, glass.position.z + glass.exitRadius - 0.3);
      hook.controls.velocity.set(0, 0, 0);
      const exitStarted = await waitFor(function () {
        return hook.state.phase === 'transition' || fadeActive(doc) || hyperspeedVisible(doc);
      }, 40, 50);
      const exitDone = await waitFor(function () {
        return cave.inCave === false && hook.state.phase === 'playing' &&
          hook.state.transition === 'idle';
      }, 140, 100);
      const spawnDistance = Math.hypot(
        hook.controls.position.x - spawn.x,
        hook.controls.position.z - spawn.z,
      );
      check('caveOutdoorObjectsRestored',
        Boolean(exitDone) && Boolean(charGroup) && charGroup.visible === true &&
          Boolean(machineGroup) && machineGroup.visible === true,
        'characters=' + (charGroup ? charGroup.visible : 'missing') +
          ' timeMachine=' + (machineGroup ? machineGroup.visible : 'missing'));
      await sleep(2000);
      const seasonAfterExit = seasonLabel(doc);
      check('caveExitReturnsToSpawn',
        Boolean(exitStarted) && Boolean(exitDone) && spawnDistance < 0.5 &&
          seasonAfterExit === seasonLabelAtEntry &&
          doc.getElementById('hud-found').textContent.trim() === foundAtEntry &&
          world.group.visible === true && cave.group.visible === false &&
          hook.state.phase === 'playing' && hook.state.transition === 'idle' &&
          win.localStorage.getItem(storedSeasonKey) === storedSeasonAtEntry,
        'distance=' + spawnDistance.toFixed(2) + ' season=' + seasonAfterExit +
          ' (was ' + seasonLabelAtEntry + ') found=' +
          doc.getElementById('hud-found').textContent.trim() + ' worldVisible=' +
          world.group.visible + ' caveVisible=' + cave.group.visible +
          ' phase=' + hook.state.phase + ' transition=' + hook.state.transition);
    }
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
