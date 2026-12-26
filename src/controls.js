// controls.js – førstepersons bevegelse og kamera.
// WASD/piltaster + mus (pointer lock) med drag-fallback, og touch-spak.

import * as THREE from 'three';

const MOVE_SPEED = 8.5;
// 10 % faster than the previous sprint speed (14), so walking and running differ clearly.
const SPRINT_SPEED = 15.4;
const EYE_HEIGHT = 1.7;
const PLAYER_RADIUS = 0.7;
const MOUSE_SENSITIVITY = 0.0023;
const TOUCH_SENSITIVITY = 0.0045;
// 25% below the previous 2.1, so the touch look stick feels less twitchy.
const LOOK_JOY_SPEED = 1.575; // radians per second at full tilt

const MOVE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]);

export class FirstPersonControls {
  constructor(camera, domElement, options = {}) {
    this.camera = camera;
    this.dom = domElement;
    this.options = options;

    this.enabled = false;
    this.pointerLocked = false;
    // Some hybrids report a fine primary pointer even though the screen is
    // touch capable (e.g. an iPad in desktop-mode), so the mode is re-checked
    // when the media query changes or when a real finger touches the canvas.
    const coarseQuery = window.matchMedia('(pointer: coarse)');
    this.touchMode = coarseQuery.matches;
    if (typeof coarseQuery.addEventListener === 'function') {
      coarseQuery.addEventListener('change', (event) => this._setTouchMode(event.matches));
    } else if (typeof coarseQuery.addListener === 'function') {
      coarseQuery.addListener((query) => this._setTouchMode(query.matches));
    }

    // User settings (see src/settings.js), applied at runtime from the menu.
    this.alwaysRun = false;
    this.invertMouse = false;

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.eyeY = 0;
    this.bobPhase = 0;

    this.keys = new Set();
    this.dragLook = false;
    this.lookPointerId = null;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    this.joyPointerId = null;
    this.joyAxis = { x: 0, y: 0 };
    this.joyCenter = { x: 0, y: 0 };
    this.joyRadius = 46;

    // Separate pointer/axis state for the right-hand look joystick so both
    // sticks can be used at the same time with different fingers.
    this.lookJoyPointerId = null;
    this.lookJoyAxis = { x: 0, y: 0 };
    this.lookJoyCenter = { x: 0, y: 0 };
    this.lookJoyRadius = 46;

    camera.rotation.order = 'YXZ';
    this._bindEvents();
  }

  /* ----------------------------- Input ----------------------------- */

  _bindEvents() {
    window.addEventListener('keydown', (event) => this._onKeyDown(event));
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => this._clearInput());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._clearInput();
    });

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.dom;
      if (wasLocked && !this.pointerLocked) {
        this._clearInput();
        if (this.enabled) this.options.onLockLost?.();
      }
    });
    document.addEventListener('pointerlockerror', () => {
      this.pointerLocked = false;
    });

    // Pointer lock: listen on the document. Mouse look then works regardless of
    // which element has focus, and the player can walk (WASD) while looking
    // around. Without pointer lock, the drag fallback in _onPointerMove is used.
    document.addEventListener('mousemove', (event) => {
      if (!this.enabled || !this.pointerLocked) return;
      this._applyMouseLook(event.movementX || 0, event.movementY || 0);
    });

    this.dom.addEventListener('pointerdown', (event) => this._onPointerDown(event));
    this.dom.addEventListener('pointermove', (event) => this._onPointerMove(event));
    window.addEventListener('pointerup', (event) => this._onPointerUp(event));
    window.addEventListener('pointercancel', (event) => this._onPointerUp(event));

    // Spak for touch-skjermer.
    const joystick = this.options.joystick;
    if (joystick) {
      joystick.addEventListener('pointerdown', (event) => this._onJoystickDown(event));
      joystick.addEventListener('pointermove', (event) => this._onJoystickMove(event));
      joystick.addEventListener('pointerup', (event) => this._onJoystickUp(event));
      joystick.addEventListener('pointercancel', (event) => this._onJoystickUp(event));
    }

    // Right-hand joystick for looking around (touch only).
    const lookJoystick = this.options.lookJoystick;
    if (lookJoystick) {
      lookJoystick.addEventListener('pointerdown', (event) => this._onLookJoystickDown(event));
      lookJoystick.addEventListener('pointermove', (event) => this._onLookJoystickMove(event));
      lookJoystick.addEventListener('pointerup', (event) => this._onLookJoystickUp(event));
      lookJoystick.addEventListener('pointercancel', (event) => this._onLookJoystickUp(event));
    }
  }

  _onKeyDown(event) {
    if (event.code === 'Escape') return; // menyen håndteres av main.js
    if (!MOVE_KEYS.has(event.code)) return;
    if (!this.enabled) return;
    event.preventDefault();
    this.keys.add(event.code);
  }

  _onPointerDown(event) {
    // First real finger contact adopts touch mode on devices that were
    // misdetected as desktop (see the coarse pointer query in the constructor).
    if (event.pointerType === 'touch' && !this.touchMode) this._setTouchMode(true);

    if (!this.enabled) return;

    if (event.pointerType === 'mouse') {
      if (event.button !== 0) return;
      this.dragLook = true;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      if (!this.pointerLocked) this.requestPointerLock();
      return;
    }

    // Touch: drag the free screen to look around. Joysticks and HUD areas have
    // priority, and only one drag finger is tracked at a time.
    if (this.lookJoyPointerId !== null) return;
    if (this.lookPointerId !== null) return;
    if (this._isPointerOverUi(event.clientX, event.clientY)) return;

    this.lookPointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    try {
      this.dom.setPointerCapture(event.pointerId);
    } catch {
      /* noen nettlesere støtter ikke pointer capture */
    }
  }

  _onPointerMove(event) {
    if (!this.enabled) return;
    // With pointer lock active, mouse look is handled by document.mousemove above.
    if (this.pointerLocked) return;

    if (event.pointerType === 'touch' && this.lookPointerId === event.pointerId) {
      const dx = event.clientX - this.lastPointerX;
      const dy = event.clientY - this.lastPointerY;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this._look(dx, dy, TOUCH_SENSITIVITY);
      return;
    }

    if (event.pointerType === 'mouse' && this.dragLook) {
      const dx = event.clientX - this.lastPointerX;
      const dy = event.clientY - this.lastPointerY;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this._applyMouseLook(dx, dy);
    }
  }

  _onPointerUp(event) {
    if (event.pointerId === this.lookPointerId) this.lookPointerId = null;
    if (event.pointerType === 'mouse') this.dragLook = false;
  }

  /** True when the point lies inside a UI area that must not drag the camera. */
  _isPointerOverUi(x, y) {
    for (const element of this.options.uiBlockers ?? []) {
      if (!element || element.classList.contains('hidden')) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true;
    }
    return false;
  }

  /** Mouse look honours the invert-mouse setting; touch look stays unchanged. */
  _applyMouseLook(dx, dy) {
    this._look(dx, this.invertMouse ? -dy : dy, MOUSE_SENSITIVITY);
  }

  _look(dx, dy, sensitivity) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const limit = Math.PI / 2 - 0.08;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    this._applyRotation();
  }

  _applyRotation() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  /* ----------------------------- Joystick ----------------------------- */

  _onJoystickDown(event) {
    if (!this.enabled) return;
    if (this.joyPointerId !== null) return;
    event.preventDefault();
    this.joyPointerId = event.pointerId;

    const rect = this.options.joystick.getBoundingClientRect();
    this.joyCenter.x = rect.left + rect.width / 2;
    this.joyCenter.y = rect.top + rect.height / 2;
    this.joyRadius = rect.width * 0.38;

    try {
      this.options.joystick.setPointerCapture(event.pointerId);
    } catch {
      /* ignoreres */
    }
    this._updateJoystick(event.clientX, event.clientY);
  }

  _onJoystickMove(event) {
    if (this.joyPointerId !== event.pointerId) return;
    event.preventDefault();
    this._updateJoystick(event.clientX, event.clientY);
  }

  _onJoystickUp(event) {
    if (this.joyPointerId !== event.pointerId) return;
    this.joyPointerId = null;
    this.joyAxis.x = 0;
    this.joyAxis.y = 0;
    const knob = this.options.joystickKnob;
    if (knob) knob.style.transform = '';
  }

  _updateJoystick(clientX, clientY) {
    const dx = clientX - this.joyCenter.x;
    const dy = clientY - this.joyCenter.y;
    const length = Math.hypot(dx, dy);
    const max = Math.max(1, this.joyRadius);
    const scale = length > max ? max / length : 1;

    this.joyAxis.x = (dx * scale) / max;
    this.joyAxis.y = (dy * scale) / max;

    const knob = this.options.joystickKnob;
    if (knob) {
      knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    }
  }

  _onLookJoystickDown(event) {
    if (!this.enabled) return;
    if (this.lookJoyPointerId !== null) return;
    event.preventDefault();
    this.lookJoyPointerId = event.pointerId;

    const rect = this.options.lookJoystick.getBoundingClientRect();
    this.lookJoyCenter.x = rect.left + rect.width / 2;
    this.lookJoyCenter.y = rect.top + rect.height / 2;
    this.lookJoyRadius = rect.width * 0.38;

    try {
      this.options.lookJoystick.setPointerCapture(event.pointerId);
    } catch {
      /* ignore pointer capture failures */
    }
    this._updateLookJoystick(event.clientX, event.clientY);
  }

  _onLookJoystickMove(event) {
    if (this.lookJoyPointerId !== event.pointerId) return;
    event.preventDefault();
    this._updateLookJoystick(event.clientX, event.clientY);
  }

  _onLookJoystickUp(event) {
    if (this.lookJoyPointerId !== event.pointerId) return;
    this.lookJoyPointerId = null;
    this.lookJoyAxis.x = 0;
    this.lookJoyAxis.y = 0;
    const knob = this.options.lookJoystickKnob;
    if (knob) knob.style.transform = '';
  }

  _updateLookJoystick(clientX, clientY) {
    const dx = clientX - this.lookJoyCenter.x;
    const dy = clientY - this.lookJoyCenter.y;
    const length = Math.hypot(dx, dy);
    const max = Math.max(1, this.lookJoyRadius);
    const scale = length > max ? max / length : 1;

    this.lookJoyAxis.x = (dx * scale) / max;
    this.lookJoyAxis.y = (dy * scale) / max;

    const knob = this.options.lookJoystickKnob;
    if (knob) {
      knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    }
  }

  _clearInput() {
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.dragLook = false;
    this.lookPointerId = null;
    this.joyPointerId = null;
    this.joyAxis.x = 0;
    this.joyAxis.y = 0;
    const knob = this.options.joystickKnob;
    if (knob) knob.style.transform = '';

    this.lookJoyPointerId = null;
    this.lookJoyAxis.x = 0;
    this.lookJoyAxis.y = 0;
    const lookKnob = this.options.lookJoystickKnob;
    if (lookKnob) lookKnob.style.transform = '';
  }

  /* ----------------------------- Kamera ----------------------------- */

  setEnabled(enabled) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this._clearInput();
  }

  setAlwaysRun(enabled) {
    this.alwaysRun = enabled === true;
  }

  setInvertMouse(enabled) {
    this.invertMouse = enabled === true;
  }

  /** Flips touch/desktop mode once and lets main.js sync the HUD via callback. */
  _setTouchMode(enabled) {
    if (this.touchMode === Boolean(enabled)) return;
    this.touchMode = Boolean(enabled);
    this.options.onTouchModeChange?.();
  }

  requestPointerLock() {
    if (this.touchMode || !this.dom.requestPointerLock) return;
    if (this.pointerLocked) return;
    try {
      const result = this.dom.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {
      /* fallback: drag med musa fungerer uansett */
    }
  }

  reset(spawn) {
    const ground = Math.max(this.options.heightAt?.(spawn.x, spawn.z) ?? 0, (this.options.waterLevel ?? 0) - 0.3);
    this.position.set(spawn.x, ground, spawn.z);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.eyeY = ground + EYE_HEIGHT;
    this.bobPhase = 0;
    this.keys.clear();
    this.camera.position.set(spawn.x, this.eyeY, spawn.z);
    this._applyRotation();
  }

  update(dt) {
    if (!this.enabled || dt <= 0) return;

    // Right joystick (touch): look continuously while it is held. The pitch is
    // clamped inside _look, and invert-mouse also applies to this stick.
    if (this.lookJoyAxis.x !== 0 || this.lookJoyAxis.y !== 0) {
      const step = LOOK_JOY_SPEED * dt;
      const dy = this.invertMouse ? -this.lookJoyAxis.y : this.lookJoyAxis.y;
      this._look(this.lookJoyAxis.x * step, dy * step, 1);
    }

    // Ønsket retning i lokalt rom (fram = -Z når yaw = 0).
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    forward -= this.joyAxis.y;
    strafe += this.joyAxis.x;

    const inputLength = Math.hypot(forward, strafe);
    if (inputLength > 1) {
      forward /= inputLength;
      strafe /= inputLength;
    }

    const wantsToRun = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.alwaysRun;
    let speed = wantsToRun ? SPRINT_SPEED : MOVE_SPEED;

    const here = this.position;
    const inWater = here.y < (this.options.waterLevel ?? -Infinity);
    if (inWater) speed *= 0.6;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const targetX = (-sin * forward + cos * strafe) * speed;
    const targetZ = (-cos * forward - sin * strafe) * speed;

    const smoothing = 1 - Math.exp(-12 * dt);
    this.velocity.x += (targetX - this.velocity.x) * smoothing;
    this.velocity.z += (targetZ - this.velocity.z) * smoothing;

    let nextX = this.position.x + this.velocity.x * dt;
    let nextZ = this.position.z + this.velocity.z * dt;

    // Kollisjon mot karakterer, trær og steiner.
    const colliders = this.options.getColliders ? this.options.getColliders() : [];
    for (let pass = 0; pass < 2; pass += 1) {
      for (const collider of colliders) {
        const dx = nextX - collider.x;
        const dz = nextZ - collider.z;
        const minDistance = collider.r + PLAYER_RADIUS;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq >= minDistance * minDistance) continue;
        const distance = Math.sqrt(distanceSq);
        if (distance < 0.0001) {
          // Står vi helt oppå midten, dytter vi ut mot +X i stedet for å bli stående.
          nextX = collider.x + minDistance;
          nextZ = collider.z;
        } else {
          nextX = collider.x + (dx / distance) * minDistance;
          nextZ = collider.z + (dz / distance) * minDistance;
        }
      }
    }

    // Hold spilleren innenfor kartet.
    const limit = this.options.walkLimit ?? 190;
    const radius = Math.hypot(nextX, nextZ);
    if (radius > limit) {
      nextX = (nextX / radius) * limit;
      nextZ = (nextZ / radius) * limit;
    }

    this.position.x = nextX;
    this.position.z = nextZ;

    // Følg terrenget (og vade i bekken uten å havne under vannflaten).
    const ground = Math.max(
      this.options.heightAt?.(nextX, nextZ) ?? 0,
      (this.options.waterLevel ?? 0) - 0.3,
    );
    this.position.y = ground;

    const targetEyeY = ground + EYE_HEIGHT;
    this.eyeY += (targetEyeY - this.eyeY) * (1 - Math.exp(-14 * dt));

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const bobStrength = Math.min(1, horizontalSpeed / MOVE_SPEED);
    this.bobPhase += dt * 9 * bobStrength;
    const bob = Math.sin(this.bobPhase) * 0.055 * bobStrength;

    this.camera.position.set(this.position.x, this.eyeY + bob, this.position.z);
    this._applyRotation();
  }
}
