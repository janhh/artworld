// settings.js – user settings, persisted per app version in localStorage.

import { APP_VERSION } from './config.js';

const STORAGE_PREFIX = 'artworld:settings:';
export const SETTINGS_STORAGE_KEY = `${STORAGE_PREFIX}${APP_VERSION}`;

export const DEFAULT_SETTINGS = Object.freeze({
  alwaysRun: false,
  invertMouse: false,
});

/** localStorage can throw (blocked storage), in which case settings last for the session only. */
function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Removes settings written by other app versions so stale state never lingers. */
function removeOutdatedSettings(storage) {
  if (!storage) return;
  try {
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX) && key !== SETTINGS_STORAGE_KEY) {
        storage.removeItem(key);
      }
    }
  } catch {
    /* ignore broken storage */
  }
}

/**
 * Reads the settings for the current app version. Missing or corrupt values
 * fall back to DEFAULT_SETTINGS, which is what happens after a version bump.
 */
export function loadSettings(storage = getStorage()) {
  removeOutdatedSettings(storage);

  const settings = { ...DEFAULT_SETTINGS };
  if (!storage) return settings;

  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return settings;
    const stored = JSON.parse(raw);
    settings.alwaysRun = stored?.alwaysRun === true;
    settings.invertMouse = stored?.invertMouse === true;
  } catch {
    /* corrupt values fall back to defaults */
  }

  return settings;
}

/** Persists only the known settings flags under the current version's key. */
export function saveSettings(settings, storage = getStorage()) {
  if (!storage) return;
  try {
    storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        alwaysRun: settings.alwaysRun === true,
        invertMouse: settings.invertMouse === true,
      }),
    );
  } catch {
    /* ignore quota and private-mode errors */
  }
}
