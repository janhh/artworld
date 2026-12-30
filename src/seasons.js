// seasons.js – seasonal palettes and the versioned season persistence.
//
// A season only describes colours and light. The world geometry (terrain, trees,
// water, characters) is reused and restyled in place when the season changes.

import { APP_VERSION } from './config.js';

export const DEFAULT_SEASON = 'summer';
export const SEASON_ORDER = ['summer', 'autumn', 'winter', 'spring'];

export const SEASONS = {
  summer: {
    id: 'summer',
    label: 'Sommer',
    badgeColor: 0x6fae4a,
    terrain: {
      grassA: 0x6cad49,
      grassB: 0x93c95a,
      grassDark: 0x4f8f3f,
      sand: 0xcdb887,
      rock: 0x8a8d7c,
      mud: 0x6d7f5a,
    },
    water: { color: 0x4a9fd0, opacity: 0.84, roughness: 0.45, metalness: 0.05, frozen: false },
    sky: { top: 0x3f8fd6, bottom: 0xd2e7f7 },
    fog: { color: 0xd2e7f7, near: 90, far: 320 },
    light: {
      sunColor: 0xfff4d8,
      sunIntensity: 1.75,
      sunDirection: [0.42, 0.6, 0.34],
      sunSpriteColor: 0xffffff,
      hemiSky: 0xe4f4ff,
      hemiGround: 0x5d7b47,
      hemiIntensity: 0.95,
    },
    trees: {
      trunk: 0x6b4a30,
      leaves: [0x3f7d3a, 0x4a8c3f, 0x347033],
    },
    clouds: { color: 0xfafdff },
  },

  autumn: {
    id: 'autumn',
    label: 'Høst',
    badgeColor: 0xd08a2e,
    terrain: {
      grassA: 0xa8873f,
      grassB: 0xc9a24b,
      grassDark: 0x7f5f24,
      sand: 0xc1a072,
      rock: 0x8a7b68,
      mud: 0x6f6446,
    },
    water: { color: 0x2f6f7d, opacity: 0.88, roughness: 0.45, metalness: 0.05, frozen: false },
    sky: { top: 0x6f9cc7, bottom: 0xecd7a9 },
    fog: { color: 0xe8d3a8, near: 65, far: 255 },
    light: {
      sunColor: 0xffc46b,
      sunIntensity: 1.55,
      sunDirection: [0.52, 0.34, 0.26],
      sunSpriteColor: 0xffd9a3,
      hemiSky: 0xf4ddb3,
      hemiGround: 0x6c5a35,
      hemiIntensity: 0.88,
    },
    trees: {
      trunk: 0x5b3f27,
      // Conifers keep their summer needles in autumn; only the landscape turns.
      leaves: [0x3f7d3a, 0x4a8c3f, 0x347033],
    },
    clouds: { color: 0xffedcf },
  },

  winter: {
    id: 'winter',
    label: 'Vinter',
    badgeColor: 0x8fb4d8,
    terrain: {
      grassA: 0xeef4f9,
      grassB: 0xdde9f2,
      grassDark: 0xc7d9e6,
      sand: 0xd3e6ef,
      rock: 0x99abba,
      mud: 0xa7c2d4,
    },
    water: { color: 0xbfe0ec, opacity: 0.96, roughness: 0.42, metalness: 0.04, frozen: true },
    sky: { top: 0x8fb4d8, bottom: 0xe8f2fa },
    fog: { color: 0xe4eff8, near: 55, far: 235 },
    light: {
      sunColor: 0xdbeaff,
      sunIntensity: 1.15,
      sunDirection: [0.36, 0.3, 0.42],
      sunSpriteColor: 0xdcefff,
      hemiSky: 0xeaf4ff,
      hemiGround: 0x8b9aa7,
      hemiIntensity: 1,
    },
    trees: {
      trunk: 0x4d4237,
      leaves: [0xeaf3fa, 0xd9e8f2, 0xc6d9e6],
    },
    clouds: { color: 0xf4f9ff },
  },

  spring: {
    id: 'spring',
    label: 'Vår',
    badgeColor: 0x8fd46a,
    terrain: {
      grassA: 0x7cc653,
      grassB: 0xa6dc6c,
      grassDark: 0x5daa44,
      sand: 0xd8c79d,
      rock: 0x949c85,
      mud: 0x729468,
    },
    water: { color: 0x59b6dd, opacity: 0.8, roughness: 0.45, metalness: 0.05, frozen: false },
    sky: { top: 0x5aa9e2, bottom: 0xe2f4ff },
    fog: { color: 0xdff1fc, near: 95, far: 340 },
    light: {
      sunColor: 0xfff8e2,
      sunIntensity: 1.9,
      sunDirection: [0.4, 0.68, 0.3],
      sunSpriteColor: 0xffffff,
      hemiSky: 0xebf7ff,
      hemiGround: 0x6f9450,
      hemiIntensity: 1,
    },
    trees: {
      trunk: 0x70533a,
      // Light green with a few pink/white blossom trees.
      leaves: [0x8fd46a, 0xf0b6c8, 0xf6f0e2],
    },
    clouds: { color: 0xffffff },
  },
};

export function getSeason(id) {
  return SEASONS[id] ?? SEASONS[DEFAULT_SEASON];
}

/** summer -> autumn -> winter -> spring -> summer */
export function nextSeason(id) {
  const index = SEASON_ORDER.indexOf(id);
  return SEASON_ORDER[(index + 1) % SEASON_ORDER.length];
}

/* ------------------------------------------------------------------ */
/* Persistence (scoped to APP_VERSION)                                 */
/* ------------------------------------------------------------------ */

const STORAGE_PREFIX = 'artworld:season:';
export const SEASON_STORAGE_KEY = `${STORAGE_PREFIX}${APP_VERSION}`;

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Drops seasons written by other app versions, so a new version starts in summer. */
function removeOutdatedSeasons(storage) {
  if (!storage) return;
  try {
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX) && key !== SEASON_STORAGE_KEY) {
        storage.removeItem(key);
      }
    }
  } catch {
    /* ignore broken storage */
  }
}

/** Reads the stored season for this app version; missing/invalid means summer. */
export function loadSeason(storage = getStorage()) {
  removeOutdatedSeasons(storage);
  if (!storage) return DEFAULT_SEASON;

  try {
    const stored = storage.getItem(SEASON_STORAGE_KEY);
    return SEASON_ORDER.includes(stored) ? stored : DEFAULT_SEASON;
  } catch {
    return DEFAULT_SEASON;
  }
}

export function saveSeason(id, storage = getStorage()) {
  if (!SEASON_ORDER.includes(id) || !storage) return;
  try {
    storage.setItem(SEASON_STORAGE_KEY, id);
  } catch {
    /* ignore quota and private-mode errors */
  }
}
