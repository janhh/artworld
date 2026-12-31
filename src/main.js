// main.js – oppstart, spilltilstand, HUD, nærhetsvindu og meny.

import * as THREE from 'three';
import { APP_VERSION } from './config.js';
import { getSeason, loadSeason, nextSeason, saveSeason } from './seasons.js';
import { loadSettings, saveSettings } from './settings.js';
import { createWorld } from './world.js';
import { FirstPersonControls } from './controls.js';
import {
  CHARACTER_PICK_COUNT,
  HIDE_RADIUS,
  createCharacterField,
  loadCharacters,
  optimizedImagePath,
} from './characters.js';
import {
  TIME_MACHINE_ARM_DISTANCE,
  TIME_MACHINE_TRIGGER_RADIUS,
  createTimeMachine,
} from './time-machine.js';
import { CAVE_GLOW_COLOURS, createCave } from './cave.js';

const dom = {
  canvas: document.getElementById('scene'),
  appVersion: document.getElementById('app-version'),
  hud: document.getElementById('hud'),
  hudFound: document.getElementById('hud-found'),
  hudTotal: document.getElementById('hud-total'),
  hudRemaining: document.getElementById('hud-remaining'),
  hudBarFill: document.getElementById('hud-bar-fill'),
  hudTimeMachine: document.getElementById('hud-time-machine'),
  hudSeasonName: document.getElementById('hud-season-name'),
  hudSeasonDot: document.getElementById('hud-season-dot'),
  seasonToast: document.getElementById('season-toast'),
  drawingWindow: document.getElementById('drawing-window'),
  drawingImage: document.getElementById('drawing-image'),
  drawingTitle: document.getElementById('drawing-title'),
  drawingDesc: document.getElementById('drawing-desc'),
  hint: document.getElementById('hint'),
  joystick: document.getElementById('joystick'),
  joystickKnob: document.getElementById('joystick-knob'),
  lookJoystick: document.getElementById('look-joystick'),
  lookJoystickKnob: document.getElementById('look-joystick-knob'),
  btnMenu: document.getElementById('btn-menu'),
  loading: document.getElementById('loading'),
  startScreen: document.getElementById('start-screen'),
  startStatus: document.getElementById('start-status'),
  btnStart: document.getElementById('btn-start'),
  menu: document.getElementById('menu'),
  btnResume: document.getElementById('btn-resume'),
  btnRestart: document.getElementById('btn-restart'),
  btnSettings: document.getElementById('btn-settings'),
  settingsBox: document.getElementById('settings-box'),
  settingAlwaysRun: document.getElementById('setting-always-run'),
  settingInvertMouse: document.getElementById('setting-invert-mouse'),
  btnHelp: document.getElementById('btn-help'),
  helpBox: document.getElementById('help-box'),
  complete: document.getElementById('complete'),
  btnCompleteContinue: document.getElementById('btn-complete-continue'),
  hyperspeed: document.getElementById('hyperspeed'),
  transitionFade: document.getElementById('transition-fade'),
};

// Version comes from the single source of truth and is injected into the UI.
dom.appVersion.textContent = APP_VERSION;

// Settings and the season are scoped to APP_VERSION; stale keys are removed.
const settings = loadSettings();
let currentSeasonId = loadSeason();
let seasonToastTimer = 0;
let seasonToastHideTimer = 0;

const state = {
  phase: 'boot', // boot | start | loading | playing | paused | complete
  manifest: [],
  field: null,
  shownEntityId: null,
  celebrated: false,
  pendingCompletion: false,
  pendingCompletionEntity: null,
  starting: false,
  token: 0,
  menuOpenedAt: 0,
  transition: 'idle', // idle | hyperspeed | faded
  triggerArmed: false,
};

let renderer;
let scene;
let camera;
let world;
let controls;
let timeMachine;
let cave;
let fadeHideTimer = 0;
let transitionRun = 0;
let elapsed = 0;
let lastTime = 0;
// Intensities of the outdoor lights before the cave dimmed them (F013).
let savedLightIntensities = null;
// Outdoor sky background colour saved while the cave is shown (F013).
let savedSceneBackground = null;
let caveHintShown = false;

start();

async function start() {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: dom.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    showFatal('Nettleseren din støtter ikke WebGL. Prøv en nyere nettleser for å spille ArtWorld.');
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xcfe6f6, 1);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1600);
  // The camera must be part of the scene graph so camera-attached objects
  // (the hyperspeed streaks) are traversed and rendered.
  scene.add(camera);

  world = createWorld(scene, getSeason(currentSeasonId));
  updateSeasonUi(getSeason(currentSeasonId));
  timeMachine = createTimeMachine(scene, world);
  cave = createCave({
    glowColours: CAVE_GLOW_COLOURS,
    sourceX: world.riverEnds.source.x,
  });
  scene.add(cave.group);

  // One mutable options object: main.js swaps its fields when the player enters
  // or leaves the cave (controls.js reads them on every update).
  controls = new FirstPersonControls(camera, dom.canvas, {
    heightAt: world.heightAt,
    waterLevel: world.waterLevel,
    walkLimit: world.walkLimit,
    getColliders: outdoorColliders,
    onLockLost: () => {
      if (state.phase === 'playing') openMenu();
    },
    joystick: dom.joystick,
    joystickKnob: dom.joystickKnob,
    lookJoystick: dom.lookJoystick,
    lookJoystickKnob: dom.lookJoystickKnob,
    // Touches inside the HUD/hint (or the transition fade) should not start a
    // camera drag. The fade is hidden whenever no transition is running.
    uiBlockers: [dom.hud, dom.hint, dom.transitionFade],
    // S1: hybrid devices can switch input mode mid-session; sync the UI when
    // controls adopts touch mode (or leaves it).
    onTouchModeChange: () => {
      document.body.classList.toggle('touch', controls.touchMode);
      if (state.phase === 'playing') syncTouchControls();
    },
  });

  controls.setAlwaysRun(settings.alwaysRun);
  controls.setInvertMouse(settings.invertMouse);
  controls.reset(world.spawn);
  document.body.classList.toggle('touch', controls.touchMode);

  bindUi();
  updateHud();
  installVerificationHook();

  lastTime = performance.now();
  requestAnimationFrame(tick);

  try {
    state.manifest = await loadCharacters();
    if (state.manifest.length === 0) throw new Error('Karakterbiblioteket er tomt');
    state.phase = 'start';
    dom.btnStart.disabled = false;
    dom.startStatus.textContent = `${state.manifest.length} tegninger i biblioteket · ${CHARACTER_PICK_COUNT} velges tilfeldig hver runde`;
  } catch (error) {
    showFatal(`Kunne ikke laste karakterene (${error.message}). Sjekk at ./src/characters.json finnes.`);
  }
}

function bindUi() {
  dom.btnStart.addEventListener('click', () => startGame());
  dom.btnResume.addEventListener('click', () => closeMenu());
  dom.btnRestart.addEventListener('click', () => {
    // Restart always stays in the current season; the time machine owns the
    // season transition now.
    closeMenu();
    startGame();
  });
  dom.btnHelp.addEventListener('click', () => {
    const visible = dom.helpBox.classList.toggle('hidden');
    dom.btnHelp.setAttribute('aria-expanded', String(!visible));
  });

  // Settings panel sits between the "Innstillinger" and "Hjelp" buttons.
  dom.settingAlwaysRun.checked = settings.alwaysRun;
  dom.settingInvertMouse.checked = settings.invertMouse;

  dom.btnSettings.addEventListener('click', () => {
    const visible = dom.settingsBox.classList.toggle('hidden');
    dom.btnSettings.setAttribute('aria-expanded', String(!visible));
  });

  dom.settingAlwaysRun.addEventListener('change', () => {
    settings.alwaysRun = dom.settingAlwaysRun.checked;
    controls.setAlwaysRun(settings.alwaysRun);
    saveSettings(settings);
  });

  dom.settingInvertMouse.addEventListener('change', () => {
    settings.invertMouse = dom.settingInvertMouse.checked;
    controls.setInvertMouse(settings.invertMouse);
    saveSettings(settings);
  });

  dom.btnMenu.addEventListener('click', () => openMenu());

  dom.btnCompleteContinue.addEventListener('click', () => {
    dom.complete.classList.add('hidden');
    resumePlay();
    // The player still has 10/10; the HUD now points back to the time machine.
    updateHud();
  });

  // A click on the world or a movement key re-acquires the mouse look.
  // If the browser dropped pointer lock (for example on a window focus change),
  // the next canvas click or movement key re-acquires it, so the player never
  // has to click the browser window first.
  const reacquirePointerLock = () => {
    if (state.phase !== 'playing' || controls.touchMode) return;
    if (!controls.pointerLocked) controls.requestPointerLock();
  };
  dom.canvas.addEventListener('pointerdown', reacquirePointerLock);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Escape') return;
    const target = event.target;
    const tag = target && target.tagName ? target.tagName : '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
    reacquirePointerLock();
  });

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape') return;
    if (state.phase === 'playing') {
      event.preventDefault();
      openMenu();
    } else if (state.phase === 'paused' && performance.now() - state.menuOpenedAt > 350) {
      closeMenu();
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'playing') openMenu();
  });
}

/* ------------------------------------------------------------------ */
/* Spillflyt                                                           */
/* ------------------------------------------------------------------ */

async function startGame({ advanceSeason = false } = {}) {
  if (state.starting || state.manifest.length === 0) return;

  state.starting = true;
  const token = (state.token += 1);

  // A new round must never inherit a deferred completion dialog or an armed
  // time-machine trigger.
  state.pendingCompletion = false;
  state.pendingCompletionEntity = null;
  state.triggerArmed = false;
  state.shownEntityId = null;
  // Every new round starts with the time machine switched off.
  timeMachine?.setOn(false);
  // A restart while inside the secret cave returns to the outdoor world first.
  if (cave?.inCave) {
    cave.exit();
    showOutdoorWorld();
  }

  if (advanceSeason) {
    currentSeasonId = nextSeason(currentSeasonId);
    saveSeason(currentSeasonId);
  }

  const season = getSeason(currentSeasonId);
  world.applySeason(season);
  updateSeasonUi(season);

  hideOverlays();
  dom.loading.classList.remove('hidden');
  dom.btnStart.disabled = true;
  dom.drawingWindow.classList.add('hidden');
  dom.hud.classList.add('hidden');
  dom.hint.classList.add('hidden');
  dom.joystick.classList.add('hidden');
  dom.lookJoystick.classList.add('hidden');
  dom.btnMenu.classList.add('hidden');
  dom.hud.classList.remove('hud-suppressed');

  state.phase = 'loading';
  controls.setEnabled(false);
  controls.requestPointerLock();

  try {
    const seed = (Math.random() * 0xffffffff) >>> 0;
    const field = await createCharacterField(scene, world, state.manifest, seed);
    if (token !== state.token) {
      field.dispose();
      return;
    }

    state.field?.dispose();
    state.field = field;
    state.shownEntityId = null;
    state.celebrated = false;

    controls.reset(world.spawn);
    controls.setEnabled(true);

    state.phase = 'playing';
    dom.loading.classList.add('hidden');
    dom.hud.classList.remove('hidden');
    dom.hint.classList.remove('hidden');
    syncTouchControls();
    updateHud();
    showSeasonToast(season);
    // M2 retry: the lock request during loading may have been denied (e.g. the
    // browser's cooldown after leaving pointer lock). Try again once playing.
    if (!controls.touchMode) controls.requestPointerLock();
  } catch (error) {
    state.phase = 'start';
    dom.loading.classList.add('hidden');
    dom.startScreen.classList.remove('hidden');
    dom.startStatus.textContent = `Noe gikk galt under lasting av karakterene: ${error.message}`;
    dom.btnStart.disabled = false;
    if (document.pointerLockElement) document.exitPointerLock();
  } finally {
    state.starting = false;
    // A transition owns the overlays until the round has loaded (or failed).
    if (state.transition !== 'idle') endTransition();
  }
}

function openMenu() {
  if (state.phase !== 'playing') return;
  state.phase = 'paused';
  state.menuOpenedAt = performance.now();
  controls.setEnabled(false);
  dom.menu.classList.remove('hidden');
  dom.hint.classList.add('hidden');
  dom.joystick.classList.add('hidden');
  dom.lookJoystick.classList.add('hidden');
  dom.btnMenu.classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeMenu() {
  if (state.phase !== 'paused') return;
  dom.menu.classList.add('hidden');
  resumePlay();
}

function resumePlay() {
  state.phase = 'playing';
  controls.setEnabled(true);
  dom.hint.classList.remove('hidden');
  syncTouchControls();
  updateHud();
  if (!controls.touchMode) controls.requestPointerLock();
}

function completeGame() {
  if (state.celebrated) return;
  state.celebrated = true;
  state.pendingCompletion = false;
  state.pendingCompletionEntity = null;
  state.phase = 'complete';
  controls.setEnabled(false);
  dom.hint.classList.add('hidden');
  dom.joystick.classList.add('hidden');
  dom.lookJoystick.classList.add('hidden');
  dom.btnMenu.classList.add('hidden');
  dom.hud.classList.remove('hud-suppressed');
  dom.drawingWindow.classList.add('hidden');
  dom.complete.classList.remove('hidden');
  // The dialog asks the player to walk back: this is the single activation
  // point, so the machine is never lit up before the round is complete.
  timeMachine?.setOn(true);
  if (document.pointerLockElement) document.exitPointerLock();
}

function hideOverlays() {
  dom.startScreen.classList.add('hidden');
  dom.menu.classList.add('hidden');
  dom.complete.classList.add('hidden');
  dom.helpBox.classList.add('hidden');
  dom.btnHelp.setAttribute('aria-expanded', 'false');
  dom.settingsBox.classList.add('hidden');
  dom.btnSettings.setAttribute('aria-expanded', 'false');
}

function syncTouchControls() {
  dom.joystick.classList.toggle('hidden', !controls.touchMode);
  dom.lookJoystick.classList.toggle('hidden', !controls.touchMode);
  dom.btnMenu.classList.toggle('hidden', !controls.touchMode);
}

/* ------------------------------------------------------------------ */
/* Hule bak fossen (F013)                                              */
/* ------------------------------------------------------------------ */

/** Colliders of the outdoor round: world obstacles plus the character field. */
function outdoorColliders() {
  const list = world.obstacles.slice();
  if (state.field) list.push(...state.field.getColliders());
  return list;
}

/** Points the controls back at the outdoor terrain and its walk limit. */
function applyOutdoorControlsOptions() {
  controls.options.heightAt = world.heightAt;
  controls.options.waterLevel = world.waterLevel;
  controls.options.walkLimit = world.walkLimit;
  controls.options.getColliders = outdoorColliders;
}

/** Points the controls at the cave floor, its colliders and its small walk limit. */
function applyCaveControlsOptions() {
  controls.options.heightAt = cave.heightAt;
  controls.options.waterLevel = cave.waterLevel;
  controls.options.walkLimit = cave.walkLimit;
  controls.options.getColliders = () => cave.colliders;
}

/** Dims the outdoor lights to zero and remembers the exact values to restore. */
function dimOutdoorLights() {
  const lights = world.lights;
  if (!lights || savedLightIntensities) return;
  savedLightIntensities = {
    hemi: lights.hemi.intensity,
    sun: lights.sun.intensity,
    fill: lights.fill.intensity,
  };
  lights.hemi.intensity = 0;
  lights.sun.intensity = 0;
  lights.fill.intensity = 0;
}

/** Restores the outdoor light intensities captured on cave entry. */
function restoreOutdoorLights() {
  const lights = world.lights;
  if (!lights || !savedLightIntensities) return;
  lights.hemi.intensity = savedLightIntensities.hemi;
  lights.sun.intensity = savedLightIntensities.sun;
  lights.fill.intensity = savedLightIntensities.fill;
  savedLightIntensities = null;
}

/** Remembers the outdoor sky background and switches it to cave darkness. */
function saveSceneBackground() {
  if (!scene || !scene.background || savedSceneBackground) return;
  savedSceneBackground = scene.background.clone();
  scene.background.set(0x05070a);
}

/** Puts the exact outdoor sky colour back when the cave is left. */
function restoreSceneBackground() {
  if (!scene || !savedSceneBackground) return;
  scene.background.copy(savedSceneBackground);
  savedSceneBackground = null;
}

/**
 * All top-level outdoor object groups. The characters and the time machine
 * live outside `world.group` (they are added to the scene directly), so they
 * have to be hidden explicitly or they leak into the cave.
 */
function outdoorGroups() {
  const groups = [world.group];
  if (state.field) groups.push(state.field.group);
  if (timeMachine) groups.push(timeMachine.group);
  return groups.filter(Boolean);
}

/** Shows the outdoor world and hides the cave (also used by a restart). */
function showOutdoorWorld() {
  cave.group.visible = false;
  for (const group of outdoorGroups()) group.visible = true;
  restoreOutdoorLights();
  restoreSceneBackground();
  applyOutdoorControlsOptions();
}

/** Hides the outdoor world and shows the cave. */
function showCaveWorld() {
  for (const group of outdoorGroups()) group.visible = false;
  cave.group.visible = true;
  dimOutdoorLights();
  // The season sky colour belongs to the outdoor world; inside the cave the
  // background must stay dark so no daylight leaks through the rock.
  saveSceneBackground();
  applyCaveControlsOptions();
}

/** Entry trigger: the wadeable channel volume in front of the waterfall. */
function checkCaveEntry() {
  if (!cave || cave.inCave) return;
  if (state.phase !== 'playing' || state.transition !== 'idle') return;
  if (!cave.trigger.contains(controls.position.x, controls.position.z)) return;
  enterCave();
}

/** Exit trigger: the player comes within the exit radius of the glass machine. */
function checkCaveExit() {
  if (!cave || !cave.inCave) return;
  if (state.phase !== 'playing' || state.transition !== 'idle') return;
  const machine = cave.glassMachine.position;
  const distance = Math.hypot(
    controls.position.x - machine.x,
    controls.position.z - machine.z,
  );
  if (distance > cave.glassMachine.exitRadius) return;
  exitCave();
}

/**
 * F014 hazard: touching the blind die in the maze sends the player straight
 * back to the cave spawn (waterfall behind them). No transition, no phase or
 * season change: the die is a local reset, not a trip through time.
 */
function checkCaveDie() {
  if (!cave || !cave.inCave || !cave.die) return;
  if (state.phase !== 'playing' || state.transition !== 'idle') return;
  if (!cave.die.touches(controls.position.x, controls.position.z)) return;
  controls.reset(cave.spawn);
  if (!controls.touchMode) controls.requestPointerLock();
  showToast('Terningen traff deg – tilbake til start');
}

/** Hyperspeed + fade, then the cave with the player at its entrance. */
function enterCave() {
  if (!cave || cave.inCave) return;
  const season = getSeason(currentSeasonId);
  const machineOn = timeMachine ? timeMachine.isOn : false;

  runTransition(async () => {
    cave.enter(season, machineOn);
    showCaveWorld();
    // Reset after the options swap so the clamp uses the cave walk limit.
    controls.reset(cave.spawn);
    state.phase = 'playing';
    controls.setEnabled(true);
    // Best effort: the lock normally survives the fade, but re-request it when
    // the browser dropped it during the transition.
    if (!controls.touchMode) controls.requestPointerLock();
    showCaveHint();
    updateHud();
  });
}

/**
 * Hyperspeed + fade, then the outdoor world with the player back at the exact
 * spawn. No startGame(): the season and the found set stay untouched.
 */
function exitCave() {
  if (!cave || !cave.inCave) return;

  runTransition(async () => {
    cave.exit();
    showOutdoorWorld();
    // Reset after the options swap so the clamp uses the outdoor walk limit.
    controls.reset(world.spawn);
    state.phase = 'playing';
    controls.setEnabled(true);
    // Best effort: keep the mouse look working after the fade back.
    if (!controls.touchMode) controls.requestPointerLock();
    updateHud();
  });
}

/** One short Norwegian HUD line on the first cave entry only. */
function showCaveHint() {
  if (caveHintShown) return;
  caveHintShown = true;
  showToast('Finn veien gjennom hulen');
}

/* ------------------------------------------------------------------ */
/* Seasons                                                             */
/* ------------------------------------------------------------------ */

function updateSeasonUi(season) {
  dom.hudSeasonName.textContent = season.label;
  dom.hudSeasonDot.style.backgroundColor = `#${season.badgeColor.toString(16).padStart(6, '0')}`;
}

function showSeasonToast(season) {
  showToast(season.label);
}

/** Shows a short centred toast line (season label or a one-time cave hint). */
function showToast(text) {
  window.clearTimeout(seasonToastTimer);
  window.clearTimeout(seasonToastHideTimer);

  dom.seasonToast.textContent = text;
  dom.seasonToast.classList.remove('hidden');
  dom.seasonToast.classList.remove('show');
  // Force a reflow so the entrance transition also runs on back-to-back rounds.
  void dom.seasonToast.offsetWidth;
  dom.seasonToast.classList.add('show');

  seasonToastTimer = window.setTimeout(() => {
    dom.seasonToast.classList.remove('show');
    seasonToastHideTimer = window.setTimeout(() => {
      dom.seasonToast.classList.add('hidden');
    }, 320);
  }, 2200);
}

/* ------------------------------------------------------------------ */
/* HUD og nærhetsvindu                                                 */
/* ------------------------------------------------------------------ */

function updateHud() {
  const total = state.field ? state.field.total : CHARACTER_PICK_COUNT;
  const found = state.field ? state.field.foundCount : 0;

  dom.hudFound.textContent = String(found);
  dom.hudTotal.textContent = String(total);
  dom.hudRemaining.textContent = found >= total ? 'Alle er funnet!' : `${total - found} igjen å finne`;
  dom.hudBarFill.style.width = `${total > 0 ? (found / total) * 100 : 0}%`;

  // After the completion dialog has been dismissed, guide the player back to
  // the fixed time machine instead of offering a new season in the menu.
  const waitingForMachine = found >= total && state.celebrated && state.transition === 'idle';
  dom.hudTimeMachine.classList.toggle('hidden', !waitingForMachine);
}

function updateProximity() {
  // Inside the secret cave the outdoor characters and the time machine are out
  // of reach: only the glass-machine exit trigger and the roaming die are
  // checked.
  if (cave?.inCave) {
    checkCaveExit();
    checkCaveDie();
    return;
  }

  // Hysteresis: keep showing the current drawing until it has clearly left (HIDE_RADIUS).
  const near = state.field.nearest(controls.position, state.shownEntityId);

  if (near) {
    const entity = near.entity;
    if (state.shownEntityId !== entity.id) {
      state.shownEntityId = entity.id;
      dom.drawingTitle.textContent = entity.entry.name;
      dom.drawingDesc.textContent = entity.entry.description || '';
      dom.drawingImage.alt = entity.entry.name;
      dom.drawingImage.onerror = () => {
        dom.drawingImage.onerror = null;
        dom.drawingImage.src = entity.entry.file;
      };
      dom.drawingImage.src = optimizedImagePath(entity.entry.file);
    }
    dom.drawingWindow.classList.remove('hidden');
  } else {
    dom.drawingWindow.classList.add('hidden');
    // Forget the shown character so the window re-opens at the normal radius.
    state.shownEntityId = null;
  }

  // The window owns the top-left corner, so the season badge and found counter
  // step aside while it is visible and come back when it closes.
  dom.hud.classList.toggle('hud-suppressed', Boolean(near));

  const newlyFound = state.field.checkDiscoveries(controls.position);
  if (newlyFound > 0) {
    updateHud();
  }

  // Defer the completion dialog so the player gets to see the last drawing and
  // its found indicator. Celebrate once the last character has been left.
  if (state.field.foundCount >= state.field.total && !state.celebrated && !state.pendingCompletion) {
    state.pendingCompletion = true;
    state.pendingCompletionEntity = near ? near.entity : null;
  }

  if (state.pendingCompletion && hasLeftCompletingCharacter(near)) {
    completeGame();
  }

  // F013: walking into the channel volume in front of the waterfall enters the
  // secret cave.
  checkCaveEntry();
}

/** True once the window is closed or the completing character is out of reach. */
function hasLeftCompletingCharacter(near) {
  if (!near) return true;
  const entity = state.pendingCompletionEntity;
  if (!entity) return true;

  const distance = Math.hypot(
    entity.group.position.x - controls.position.x,
    entity.group.position.z - controls.position.z,
  );
  return distance > HIDE_RADIUS;
}

/* ------------------------------------------------------------------ */
/* Tidsmaskin og sesongovergang                                        */
/* ------------------------------------------------------------------ */

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Arms only after the player has been more than TIME_MACHINE_ARM_DISTANCE away
 * once since the 10th find, then fires inside the trigger radius. This avoids
 * an accidental transition at spawn or right after a new round.
 */
function checkTimeMachine() {
  if (state.phase !== 'playing' || state.transition !== 'idle' || cave?.inCave) return;
  if (!state.field || !timeMachine) return;

  const total = state.field.total;
  if (state.field.foundCount < total) {
    state.triggerArmed = false;
    return;
  }

  const distance = Math.hypot(
    controls.position.x - timeMachine.position.x,
    controls.position.z - timeMachine.position.z,
  );

  if (distance > TIME_MACHINE_ARM_DISTANCE) {
    state.triggerArmed = true;
    return;
  }

  if (state.triggerArmed && distance <= TIME_MACHINE_TRIGGER_RADIUS) {
    startTransition();
  }
}

/** Runs hyperspeed → fade to black → `after()` → fade back in. */
async function runTransition(after) {
  if (state.transition !== 'idle' || state.phase !== 'playing') return;

  state.transition = 'hyperspeed';
  state.phase = 'transition';
  state.triggerArmed = false;
  controls.setEnabled(false);
  dom.complete.classList.add('hidden');
  dom.drawingWindow.classList.add('hidden');
  dom.hudTimeMachine.classList.add('hidden');
  // Pointer lock is deliberately kept across the fade: releasing it here made
  // the mouse look die on every transition (cave entry and exit, season change)
  // until the player clicked the browser window again. The controls are simply
  // disabled, so stray mouse motion cannot move the camera mid-fade.

  timeMachine.startHyperspeed(camera);
  dom.hyperspeed.classList.remove('hidden');
  dom.transitionFade.classList.remove('hidden');
  dom.transitionFade.classList.remove('active');

  const run = (transitionRun += 1);
  const sequence = (async () => {
    await delay(850);
    if (run !== transitionRun) return;
    state.transition = 'faded';
    // Force a reflow so the opacity transition starts from 0.
    void dom.transitionFade.offsetWidth;
    dom.transitionFade.classList.add('active');
    await delay(650);
    if (run !== transitionRun) return;
    await after();
  })();

  // Hard deadline: the visual transition must never hold input hostage.
  const deadline = delay(6000);
  await Promise.race([sequence, deadline]);

  if (state.phase === 'loading') {
    // Abandon the pending round so the player gets a usable start screen.
    transitionRun += 1;
    state.token += 1;
    dom.loading.classList.add('hidden');
    dom.startScreen.classList.remove('hidden');
    dom.startStatus.textContent = 'Overgangen tok for lang tid. Prøv igjen.';
    dom.btnStart.disabled = false;
    state.phase = 'start';
  } else if (state.phase === 'transition') {
    // The deadline won before the post-fade action began; return to normal play.
    state.phase = 'playing';
    controls.setEnabled(true);
    updateHud();
  }

  endTransition();
}

/** Season transition at the time machine: unchanged behaviour. */
function startTransition() {
  return runTransition(() => startGame({ advanceSeason: true }));
}

/** Hides the transition layers and clears the transition state. */
function endTransition() {
  timeMachine?.stopHyperspeed();
  dom.hyperspeed.classList.add('hidden');
  dom.transitionFade.classList.remove('active');
  window.clearTimeout(fadeHideTimer);
  fadeHideTimer = window.setTimeout(() => {
    dom.transitionFade.classList.add('hidden');
  }, 650);
  state.transition = 'idle';
}

/* ------------------------------------------------------------------ */
/* Løkke                                                               */
/* ------------------------------------------------------------------ */

function tick(now) {
  requestAnimationFrame(tick);

  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  elapsed += dt;

  if (state.phase === 'playing') {
    controls.update(dt);
  }

  world.update(elapsed, dt, camera);
  if (state.field) state.field.update(dt, elapsed, camera);

  if (state.phase === 'playing' && state.field) {
    updateProximity();
    checkTimeMachine();
  }

  timeMachine?.update(elapsed, camera);
  cave?.update(elapsed, dt);
  renderer.render(scene, camera);
}

/**
 * Same-origin verification hook, active only with ?verify=1 so the browser
 * harness can reach deterministic states without changing normal play.
 */
function installVerificationHook() {
  if (new URLSearchParams(window.location.search).get('verify') !== '1') return;
  // Expose the pedestal grounding numbers for the harness/evidence dump.
  document.documentElement.dataset.timeMachineGrounding = JSON.stringify(timeMachine.grounding);
  window.__artworld = {
    state,
    world,
    camera,
    controls,
    timeMachine,
    cave,
    getSeason,
    updateHud,
    openMenu,
    startTransition,
    checkTimeMachine,
  };
}

function showFatal(message) {
  state.phase = 'start';
  dom.loading.classList.add('hidden');
  dom.startScreen.classList.remove('hidden');
  dom.btnStart.disabled = true;
  dom.startStatus.textContent = message;
}
