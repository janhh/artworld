// cave-die.js – the blind die entity that roams the secret cave maze (F014).
//
// The die is a 1.8 m cube cut from the same glowing crystal material as the
// cave gems. It is blind: it never reads the player position. It rests for a
// short while, then tumbles one to three linked maze cells, always centred in
// the corridor. When it lingers near the maze entrance it backs away again so
// the only way into the maze stays open.
//
// The module is independent of the cave builder: it receives the maze cells and
// returns a group plus a small state machine. src/cave.js adds the group and
// steps it; src/main.js only asks `touches(x, z)` for the hazard.

import * as THREE from 'three';

const SIZE = 1.8; // cube edge in metres, wide enough to block a 4 m corridor
const STEP_SECONDS = 0.3; // animation time per maze cell
const REST_MIN = 0.8;
const REST_MAX = 2.0;
const MOVE_MIN = 1;
const MOVE_MAX = 3;
const RETREAT_DISTANCE = 2; // maze cells from the entrance that count as "near"
const RETREAT_DELAY = 1.5; // seconds near the entrance before backing away
const RETREAT_CELLS_MIN = 2;
const RETREAT_CELLS_MAX = 3;
const SAFE_HALL_Z = 12; // the entrance hall and everything south of it
const SAFE_CHAMBER_Z = 16; // the final chamber is at negative z <= -16
const CIRCUMRADIUS = SIZE * Math.sqrt(3) / 2; // half the cube's space diagonal

// Maze grid directions: the cave's row index grows towards the chamber, and the
// world z of a cell is `mazeZ0 - row * cellSize`.
const DIRS = {
  n: { dc: 0, dr: -1, x: 0, z: 1 },
  e: { dc: 1, dr: 0, x: 1, z: 0 },
  s: { dc: 0, dr: 1, x: 0, z: -1 },
  w: { dc: -1, dr: 0, x: -1, z: 0 },
};
const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };
const DIR_ORDER = ['n', 'e', 's', 'w'];
const UP = new THREE.Vector3(0, 1, 0);
const PIP_FORWARD = new THREE.Vector3(0, 0, 1);

// Face layout on a standard die: opposite faces sum to 7.
// [normal, u axis, v axis, pip count]
const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0], 1],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 6],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1], 2],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1], 5],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0], 3],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 4],
];

// Pip positions per face in face coordinates (-1..1 on both axes).
const PIP_LAYOUTS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  5: [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};

/** Small deterministic PRNG (mulberry32). */
function makeRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the die entity.
 *
 * `cells` must be the live maze cells (with their `links`), not the copy in the
 * verification hook. `centreCol` is the entrance/exit column. The die picks a
 * deterministic maze cell to start on and reseeds its PRNG on every reset, so a
 * reset always produces the same walk.
 */
export function createCaveDie({
  cells,
  cols,
  rows,
  cellSize = 4,
  centreCol,
  hallZ = SAFE_HALL_Z,
  chamberZ = -SAFE_CHAMBER_Z,
  seed = 0xd1ce5eed,
} = {}) {
  const cellAt = (col, row) => {
    if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
    return cells[row * cols + col];
  };
  const enterHallZ = hallZ;
  const enterChamberZ = chamberZ;
  const entrance = cellAt(centreCol, 0);

  /* --------------------------- Crystal cube -------------------------- */

  const group = new THREE.Group();
  group.name = 'cave-die';

  // Same material recipe as the cave gems (src/cave.js), one glow colour.
  const crystalMaterial = new THREE.MeshStandardMaterial({
    color: 0x7fd8ff,
    emissive: 0x7fd8ff,
    emissiveIntensity: 1.4,
    roughness: 0.35,
    metalness: 0.1,
    flatShading: true,
  });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(SIZE, SIZE, SIZE), crystalMaterial);
  cube.name = 'cave-die-cube';
  cube.position.set(0, SIZE / 2, 0);
  group.add(cube);

  // Dark, non-emissive pips sit a few millimetres proud of each face.
  const pipMaterial = new THREE.MeshStandardMaterial({
    color: 0x08131c,
    roughness: 0.7,
    metalness: 0.1,
    flatShading: true,
  });
  const pipGeometry = new THREE.SphereGeometry(0.12, 12, 8);
  pipGeometry.scale(1, 1, 0.45);
  const pipOffset = 0.42;
  const pips = [];
  for (const [normal, u, v, count] of FACES) {
    const normalVector = new THREE.Vector3(...normal);
    const uVector = new THREE.Vector3(...u);
    const vVector = new THREE.Vector3(...v);
    const layout = PIP_LAYOUTS[count];
    for (const [pu, pv] of layout) {
      const pip = new THREE.Mesh(pipGeometry, pipMaterial);
      pip.name = `cave-die-pip-${pips.length}`;
      pip.position.copy(normalVector).multiplyScalar(SIZE / 2 + 0.01)
        .addScaledVector(uVector, pu * pipOffset)
        .addScaledVector(vVector, pv * pipOffset);
      pip.quaternion.setFromUnitVectors(PIP_FORWARD, normalVector);
      cube.add(pip);
      pips.push(pip);
    }
  }

  /* ------------------------- Maze topology --------------------------- */

  /** Moves along a link that exists on both sides, so the hall/exit markers
   *  (one-way flags in the maze builder) can never lead the die out. */
  function movesFrom(cell) {
    const list = [];
    for (const dir of DIR_ORDER) {
      if (!cell.links[dir]) continue;
      const target = cellAt(cell.col + DIRS[dir].dc, cell.row + DIRS[dir].dr);
      if (!target) continue;
      if (!target.links[OPPOSITE[dir]]) continue;
      list.push({ dir, cell: target });
    }
    return list;
  }

  // BFS distance from the entrance cell, used by the retreat rule.
  const distance = new Map();
  if (entrance) {
    distance.set(entrance, 0);
    const queue = [entrance];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const move of movesFrom(current)) {
        if (distance.has(move.cell)) continue;
        distance.set(move.cell, distance.get(current) + 1);
        queue.push(move.cell);
      }
    }
  }
  const distanceOf = (cell) => (distance.has(cell) ? distance.get(cell) : Infinity);

  /* ---------------------------- State -------------------------------- */

  let rng = makeRandom(seed);
  // Start a couple of cells into the maze, never in the hall or the chamber.
  const startCell = cellAt(centreCol, Math.min(2, rows - 1)) || entrance;

  let cell = startCell;
  let state = 'rest'; // 'rest' | 'tumble'
  let restTimer = 0;
  let path = []; // remaining single-cell steps of the current move
  let stepIndex = 0;
  let stepFrom = null;
  let stepTo = null;
  let stepElapsed = 0;
  let nearEntrance = 0;
  let baseQuat = new THREE.Quaternion();

  const centre = new THREE.Vector3();
  const stepPivot = new THREE.Vector3();
  const stepStartCentre = new THREE.Vector3();
  const stepAxis = new THREE.Vector3();
  const tempOffset = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();

  /** Places the root group at the current cell centre with no tumble rotation. */
  function applyBase() {
    group.position.set(cell.x, 0, cell.z);
    cube.position.set(0, SIZE / 2, 0);
    cube.quaternion.copy(baseQuat);
    centre.set(cell.x, 0, cell.z);
  }

  /** Resets the die to its deterministic starting cell. */
  function reset() {
    rng = makeRandom(seed);
    cell = startCell;
    state = 'rest';
    restTimer = REST_MIN + rng() * (REST_MAX - REST_MIN);
    path = [];
    stepIndex = 0;
    stepFrom = null;
    stepTo = null;
    stepElapsed = 0;
    nearEntrance = 0;
    baseQuat = new THREE.Quaternion();
    applyBase();
  }

  /** Places the die on a specific maze cell (verification and reset helper). */
  function place(col, row) {
    const target = cellAt(col, row);
    if (!target) return false;
    rng = makeRandom(seed);
    cell = target;
    state = 'rest';
    // A full rest so a freshly placed die cannot move out from under a caller.
    restTimer = REST_MAX;
    path = [];
    stepIndex = 0;
    stepFrom = null;
    stepTo = null;
    stepElapsed = 0;
    nearEntrance = 0;
    baseQuat = new THREE.Quaternion();
    applyBase();
    return true;
  }

  /** Begins the tumble of one cell, pivoting on the leading bottom edge. */
  function beginStep(dir) {
    stepFrom = cell;
    stepTo = cellAt(cell.col + DIRS[dir].dc, cell.row + DIRS[dir].dr);
    stepElapsed = 0;
    stepStartCentre.set(cell.x, SIZE / 2, cell.z);
    stepPivot.set(
      cell.x + DIRS[dir].x * SIZE / 2,
      0,
      cell.z + DIRS[dir].z * SIZE / 2,
    );
    // Leading-edge axis: up x travel direction. The extra translation below
    // covers the difference between a single cube edge and one maze cell.
    stepAxis.copy(UP)
      .cross(new THREE.Vector3(DIRS[dir].x, 0, DIRS[dir].z))
      .normalize();
    group.position.set(stepFrom.x, 0, stepFrom.z);
  }

  function chooseRandomPath() {
    const length = MOVE_MIN + Math.floor(rng() * (MOVE_MAX - MOVE_MIN + 1));
    const result = [];
    let current = cell;
    let previous = null;
    for (let i = 0; i < length; i += 1) {
      let options = movesFrom(current);
      if (previous) {
        const back = OPPOSITE[previous];
        const filtered = options.filter((move) => move.dir !== back);
        if (filtered.length > 0) options = filtered;
      }
      if (options.length === 0) break;
      const pick = options[Math.floor(rng() * options.length)];
      result.push(pick.dir);
      previous = pick.dir;
      current = pick.cell;
    }
    return result;
  }

  /** A walk of `length` cells that strictly increases the distance to the entrance. */
  function retreatPath(length) {
    const result = [];
    let current = cell;
    for (let i = 0; i < length; i += 1) {
      const options = movesFrom(current).filter(
        (move) => distanceOf(move.cell) === distanceOf(current) + 1,
      );
      if (options.length === 0) return null;
      const pick = options[Math.floor(rng() * options.length)];
      result.push(pick.dir);
      current = pick.cell;
    }
    return result;
  }

  /** Chooses the next move: back away from the entrance, otherwise a random walk. */
  function chooseMove() {
    let retreat = null;
    if (nearEntrance >= RETREAT_DELAY) {
      const preferred = RETREAT_CELLS_MIN +
        Math.floor(rng() * (RETREAT_CELLS_MAX - RETREAT_CELLS_MIN + 1));
      for (let length = preferred; length >= RETREAT_CELLS_MIN && !retreat; length -= 1) {
        retreat = retreatPath(length);
      }
      // A short retreat is still better than lingering on the entrance cell.
      if (!retreat) retreat = retreatPath(1);
      if (retreat) nearEntrance = 0;
    }
    return retreat && retreat.length > 0 ? retreat : chooseRandomPath();
  }

  function startMove() {
    path = chooseMove();
    if (path.length === 0) {
      state = 'rest';
      restTimer = REST_MIN + rng() * (REST_MAX - REST_MIN);
      return;
    }
    stepIndex = 0;
    state = 'tumble';
    beginStep(path[0]);
  }

  function finishStep() {
    // Bake the quarter turn into the resting orientation.
    tempQuat.setFromAxisAngle(stepAxis, Math.PI / 2);
    baseQuat = tempQuat.multiply(baseQuat).clone();
    cell = stepTo;
    stepIndex += 1;
    if (stepIndex < path.length) {
      beginStep(path[stepIndex]);
      return;
    }
    state = 'rest';
    restTimer = REST_MIN + rng() * (REST_MAX - REST_MIN);
    group.position.set(cell.x, 0, cell.z);
    cube.position.set(0, SIZE / 2, 0);
    cube.quaternion.copy(baseQuat);
    centre.set(cell.x, 0, cell.z);
  }

  function advanceTumble(dt) {
    const remaining = STEP_SECONDS - stepElapsed;
    const local = Math.min(dt, remaining);
    stepElapsed += local;
    const t = Math.min(1, stepElapsed / STEP_SECONDS);
    const angle = t * Math.PI / 2;
    tempQuat.setFromAxisAngle(stepAxis, angle);

    // Rotation about the leading bottom edge plus the slide that covers the
    // remaining distance between two maze cell centres.
    tempOffset.copy(stepStartCentre).sub(stepPivot).applyQuaternion(tempQuat);
    const slide = (cellSize - SIZE) * t;
    const cx = stepPivot.x + tempOffset.x + DIRS[path[stepIndex]].x * slide;
    const cy = stepPivot.y + tempOffset.y;
    const cz = stepPivot.z + tempOffset.z + DIRS[path[stepIndex]].z * slide;

    cube.position.set(cx - stepFrom.x, cy, cz - stepFrom.z);
    cube.quaternion.copy(tempQuat).multiply(baseQuat);
    centre.set(cx, 0, cz);

    if (stepElapsed >= STEP_SECONDS - 1e-9) finishStep();
  }

  /** Steps the die; `dt` is the frame time in seconds. */
  function update(dt) {
    if (!(dt > 0)) return;
    if (distanceOf(cell) <= RETREAT_DISTANCE) nearEntrance += dt;
    else nearEntrance = 0;

    if (state === 'rest') {
      restTimer -= dt;
      if (restTimer <= 0) startMove();
      return;
    }
    advanceTumble(dt);
  }

  /** True when the player at (x, z) touches the die outside the safe zones. */
  function touches(x, z) {
    if (isSafeZone(x, z)) return false;
    const dx = x - centre.x;
    const dz = z - centre.z;
    return dx * dx + dz * dz <= (CIRCUMRADIUS + 0.7) * (CIRCUMRADIUS + 0.7);
  }

  /** The entrance hall (z >= 12) and the final chamber (z <= -16) are safe. */
  function isSafeZone(x, z) {
    return z >= enterHallZ || z <= enterChamberZ;
  }

  reset();

  return {
    group,
    cube,
    pips,
    size: SIZE,
    touchRadius: CIRCUMRADIUS + 0.7,
    get state() {
      return state;
    },
    get cell() {
      return { col: cell.col, row: cell.row };
    },
    get position() {
      return group.position;
    },
    get stepDirection() {
      return state === 'tumble' ? path[stepIndex] : null;
    },
    get stepProgress() {
      return state === 'tumble' ? Math.min(1, stepElapsed / STEP_SECONDS) : 0;
    },
    get distanceFromEntrance() {
      return distanceOf(cell);
    },
    reset,
    place,
    update,
    touches,
    isSafeZone,
  };
}
