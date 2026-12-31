// cave.js – the secret cave behind the source waterfall (F013).
//
// The cave is a second world state, not a part of the outdoor map: it owns its
// own flat ground, circle colliders and a small radial walk limit. main.js
// swaps the outdoor world group and the controls options when the player
// enters or leaves. Everything here is built from plain Three.js primitives:
// no image files, no loaded resources, no point lights and no shaders.
//
// Layout along z (the player arrives at the south end and walks towards -z):
//   entrance hall (z 12 .. 14.6) -> 5 x 7 maze (z 12 .. -16) -> final chamber
//   (z -16 .. -23) with the glass copy of the time machine at z -20.5.

import * as THREE from 'three';
// The same CanvasTextures the outdoor waterfall uses, so the entrance seen
// from inside reads as the falls (no extra image files are loaded).
import { makeFoamTexture, makeStreakTexture } from './world.js';
import { createCaveDie } from './cave-die.js';

// The four glow colours used by the time machine (see src/time-machine.js).
export const CAVE_GLOW_COLOURS = [0x7fd8ff, 0x1d6f9a, 0x65d4ff, 0xe6fbff];

const CELL = 4;
const COLS = 5;
const ROWS = 7;
const WALL_THICKNESS = 0.35;
const WALL_HEIGHT = 3.1;
const CEILING_Y = 3.05;
const CHAMBER_CEILING_Y = 5.6;
const WALL_COLLIDER_RADIUS = 0.55;

// The maze sits between the entrance hall and the final chamber.
const MAZE_Z0 = 10; // centre z of the entrance row
const ENTRANCE_Z = MAZE_Z0 + CELL / 2; // 12, the south edge of the maze
const CHAMBER_Z = ENTRANCE_Z - ROWS * CELL; // -16, the north edge of the maze
const CHAMBER_DEPTH = 7;
const CHAMBER_BACK_Z = CHAMBER_Z - CHAMBER_DEPTH; // -23
const CHAMBER_HALF_WIDTH = 6.5;
const MACHINE_Z = CHAMBER_Z - 4.5; // -20.5
const ENTRANCE_HALL_DEPTH = 2.6;
const ENTRANCE_WALL_Z = ENTRANCE_Z + ENTRANCE_HALL_DEPTH; // 14.6
const SPAWN_Z = ENTRANCE_Z + 1.0; // just inside the entrance wall
const WALK_LIMIT = 23;
const EXIT_RADIUS = 3;

// Half width of the entrance hall, i.e. the x of its two side walls.
const HALL_WALL_X = 2.2;

// The entrance and exit of the maze share the centre column.
const CENTRE_COL = (COLS - 1) / 2;
const ENTRANCE_COL = CENTRE_COL;
const EXIT_COL = CENTRE_COL;

// The channel volume in front of the waterfall that triggers the entry.
const TRIGGER_HALF_WIDTH = 3.2;
const TRIGGER_MIN_Z = 192;

/* ------------------------------------------------------------------ */
/* Hjelpere                                                            */
/* ------------------------------------------------------------------ */

/** Small deterministic PRNG (mulberry32) so the maze is identical every run. */
function makeRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isEntranceOrExit(cell) {
  return (
    (cell.col === ENTRANCE_COL && cell.row === 0) ||
    (cell.col === EXIT_COL && cell.row === ROWS - 1)
  );
}

function openLinkCount(cell) {
  return (cell.links.n ? 1 : 0) + (cell.links.e ? 1 : 0) +
    (cell.links.s ? 1 : 0) + (cell.links.w ? 1 : 0);
}

function isDeadEnd(cell) {
  return openLinkCount(cell) === 1;
}

/**
 * Carves a perfect maze with a depth-first walk, then opens a few extra walls
 * so it ends up with two or three dead ends instead of dozens.
 */
function buildMazeCells(random) {
  const cells = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      cells.push({
        col,
        row,
        x: (col - CENTRE_COL) * CELL,
        z: MAZE_Z0 - row * CELL,
        links: { n: false, e: false, s: false, w: false },
        visited: false,
      });
    }
  }

  const at = (col, row) => {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    return cells[row * COLS + col];
  };
  const open = (a, b, dirA, dirB) => {
    a.links[dirA] = true;
    b.links[dirB] = true;
  };

  const start = at(ENTRANCE_COL, 0);
  start.visited = true;
  const stack = [start];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    const north = at(cell.col, cell.row - 1);
    if (north && !north.visited) options.push([north, 'n', 's']);
    const east = at(cell.col + 1, cell.row);
    if (east && !east.visited) options.push([east, 'e', 'w']);
    const south = at(cell.col, cell.row + 1);
    if (south && !south.visited) options.push([south, 's', 'n']);
    const west = at(cell.col - 1, cell.row);
    if (west && !west.visited) options.push([west, 'w', 'e']);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(random() * options.length)];
    open(cell, pick[0], pick[1], pick[2]);
    pick[0].visited = true;
    stack.push(pick[0]);
  }

  // The entrance cell opens south into the hall, the exit cell north into the
  // final chamber.
  start.links.s = true;
  at(EXIT_COL, ROWS - 1).links.n = true;

  // Prune extra dead ends: opening one more wall turns a dead end into a
  // corridor. The loop stops at two or three dead ends (outside the entrance
  // and the exit cell), so the walk stays a maze instead of a single path.
  for (let guard = 0; guard < 40; guard += 1) {
    const deadEnds = cells.filter((cell) => isDeadEnd(cell) && !isEntranceOrExit(cell));
    if (deadEnds.length <= 3) break;
    const cell = deadEnds[Math.floor(random() * deadEnds.length)];
    const options = [];
    const north = at(cell.col, cell.row - 1);
    if (north && !cell.links.n) options.push([north, 'n', 's']);
    const east = at(cell.col + 1, cell.row);
    if (east && !cell.links.e) options.push([east, 'e', 'w']);
    const south = at(cell.col, cell.row + 1);
    if (south && !cell.links.s) options.push([south, 's', 'n']);
    const west = at(cell.col - 1, cell.row);
    if (west && !cell.links.w) options.push([west, 'w', 'e']);
    if (options.length === 0) break;
    const pick = options[Math.floor(random() * options.length)];
    open(cell, pick[0], pick[1], pick[2]);
  }

  return cells;
}

/** Soft round glow sprite for the glass machine, same idea as the real one. */
function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'rgba(230, 251, 255, 1)');
  gradient.addColorStop(0.3, 'rgba(127, 216, 255, 0.7)');
  gradient.addColorStop(0.65, 'rgba(101, 212, 255, 0.2)');
  gradient.addColorStop(1, 'rgba(29, 111, 154, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ------------------------------------------------------------------ */
/* The cave                                                            */
/* ------------------------------------------------------------------ */

/**
 * Builds the cave. It is not added to the scene here: main.js owns the swap
 * between the outdoor world group and `group`.
 *
 * `options.sourceX` is the x position of the source waterfall in the outdoor
 * world; it centres the entry trigger volume in the wadeable channel.
 */
export function createCave({ glowColours = CAVE_GLOW_COLOURS, sourceX = 0 } = {}) {
  const random = makeRandom(0x5eed1337);
  const cells = buildMazeCells(random);

  const group = new THREE.Group();
  group.name = 'secret-cave';
  group.visible = false;

  const colliders = [];
  const gems = [];
  let inCave = false;
  let glassOn = false;

  /* ---------------------------- Materials ---------------------------- */

  // Two or three rock shades, picked per wall, so the maze reads as blocks
  // instead of one flat surface under the single dim cave light.
  const rockMaterials = [0x6a7d90, 0x5f7284, 0x74879a].map((color) => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.96,
    metalness: 0,
    flatShading: true,
  }));
  const rockMaterial = rockMaterials[0];
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x22303c,
    roughness: 0.98,
    metalness: 0,
    flatShading: true,
  });
  const gemMaterials = glowColours.map((colour, index) => new THREE.MeshStandardMaterial({
    color: colour,
    emissive: colour,
    emissiveIntensity: 1.4 + index * 0.12,
    roughness: 0.35,
    metalness: 0.1,
    flatShading: true,
  }));
  const gemGeometry = new THREE.OctahedronGeometry(0.2, 0);
  const wallGeometry = new THREE.BoxGeometry(1, 1, 1);

  /* ------------------------------ Lights ----------------------------- */

  // One dim hemisphere light: the cave stays dark and the gems do the guiding.
  // It lives inside the group, so it is ignored while the group is hidden.
  const caveLight = new THREE.HemisphereLight(0xbcd8ee, 0x2a3644, 2.0);
  caveLight.name = 'cave-hemisphere-light';
  group.add(caveLight);

  /* ------------------------------ Ground ----------------------------- */

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 42), groundMaterial);
  floor.name = 'cave-floor';
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -4);
  group.add(floor);

  /* --------------------------- Wall helpers -------------------------- */

  const addGem = (x, y, z, colourIndex) => {
    const gem = new THREE.Mesh(gemGeometry, gemMaterials[colourIndex % gemMaterials.length]);
    gem.name = `cave-gem-${gems.length}`;
    gem.position.set(x, y, z);
    gem.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    gem.scale.setScalar(0.8 + random() * 0.5);
    group.add(gem);
    gems.push(gem);
    return gem;
  };

  // Circle colliders along the wall centre line; thin walls are approximated by
  // a short row of circles on the existing obstacle list (controls options).
  const addWallColliders = (cx, cz, sizeX, sizeZ) => {
    const alongX = sizeX >= sizeZ;
    const length = alongX ? sizeX : sizeZ;
    const steps = Math.max(2, Math.ceil(length));
    const spread = Math.max(0, length - 0.7);
    for (let i = 0; i < steps; i += 1) {
      const t = steps === 1 ? 0 : (i / (steps - 1) - 0.5) * spread;
      colliders.push({
        x: cx + (alongX ? t : 0),
        z: cz + (alongX ? 0 : t),
        r: WALL_COLLIDER_RADIUS,
      });
    }
  };

  let wallCount = 0;
  // `height` defaults to the tunnel wall height; the larger final chamber uses
  // taller walls so it is closed up to its own higher ceiling (no sky visible).
  const addWall = (cx, cz, sizeX, sizeZ, height = WALL_HEIGHT) => {
    const wall = new THREE.Mesh(wallGeometry, rockMaterials[wallCount % rockMaterials.length]);
    wall.name = `cave-wall-${wallCount}`;
    wallCount += 1;
    wall.position.set(cx, height / 2, cz);
    wall.scale.set(sizeX, height, sizeZ);
    group.add(wall);
    addWallColliders(cx, cz, sizeX, sizeZ);

    // Gems on the wall faces at eye height guide the player through the maze.
    // One gem per ~8 m keeps long merged walls from looking empty.
    const alongX = sizeX >= sizeZ;
    const length = Math.max(sizeX, sizeZ);
    const gemCount = Math.max(1, Math.round(length / 8));
    const side = wallCount % 4 === 0 ? 1 : -1;
    // The gem centre sits only 6 cm proud of the wall face. With the random
    // orientation an octahedron reaches at least ~0.09 m along any direction,
    // so every crystal has part of its body inside the rock instead of
    // hovering a few centimetres off the wall.
    const offset = WALL_THICKNESS / 2 + 0.06;
    for (let i = 0; i < gemCount; i += 1) {
      const t = gemCount === 1 ? 0 : (i / (gemCount - 1) - 0.5) * (length - 1.6);
      addGem(
        cx + (alongX ? t : side * offset),
        1.2 + random() * 0.9,
        cz + (alongX ? side * offset : t),
        wallCount,
      );
    }
    return wall;
  };

  /* ------------------------------- Maze ------------------------------ */

  // Walls are merged into one box per straight run. Placing one box per cell
  // edge made neighbouring boxes overlap and put two faces in the same plane,
  // which shimmered as thin bands whenever the player moved. Merging also
  // removes the hidden interior faces, so the maze stays cheap to draw.
  const cellAt = (col, row) => (
    col < 0 || col >= COLS || row < 0 || row >= ROWS ? null : cells[row * COLS + col]
  );

  /** Merges the present edges of one wall line into runs of consecutive cells. */
  const mergeRuns = (hasEdge, count) => {
    const runs = [];
    let start = -1;
    for (let i = 0; i <= count; i += 1) {
      const present = i < count && hasEdge(i);
      if (present && start < 0) start = i;
      if (!present && start >= 0) {
        runs.push({ start, end: i - 1 });
        start = -1;
      }
    }
    return runs;
  };

  // Vertical wall lines at x = (k - COLS / 2) * CELL, k = 0..COLS. The outer two
  // lines are the perimeter, the rest sit between two cells.
  for (let k = 0; k <= COLS; k += 1) {
    const x = (k - COLS / 2) * CELL;
    const runs = mergeRuns((row) => {
      if (k === 0 || k === COLS) return true;
      const west = cellAt(k - 1, row);
      return Boolean(west) && !west.links.e;
    }, ROWS);
    for (const run of runs) {
      const length = (run.end - run.start + 1) * CELL;
      const z = ENTRANCE_Z - ((run.start + run.end + 1) / 2) * CELL;
      addWall(x, z, WALL_THICKNESS, length);
    }
  }

  // Horizontal wall lines at z = ENTRANCE_Z - j * CELL. The line behind the
  // last maze row is left to the chamber's own south wall below, so no two
  // walls ever share that plane.
  for (let j = 0; j < ROWS; j += 1) {
    const z = ENTRANCE_Z - j * CELL;
    const runs = mergeRuns((col) => {
      if (j === 0) return col !== ENTRANCE_COL;
      const south = cellAt(col, j - 1);
      return Boolean(south) && !south.links.s;
    }, COLS);
    for (const run of runs) {
      let minX = (run.start - COLS / 2) * CELL;
      let maxX = (run.end + 1 - COLS / 2) * CELL;
      // The entrance row runs meet the hall's side walls. They end on the hall
      // wall's centre line, so the end face is buried inside that wall instead
      // of sticking a few centimetres into the hall (which read as a thin strip
      // standing proud of the wall face).
      if (j === 0 && run.end === ENTRANCE_COL - 1) maxX = -HALL_WALL_X;
      if (j === 0 && run.start === ENTRANCE_COL + 1) minX = HALL_WALL_X;
      addWall((minX + maxX) / 2, z, maxX - minX, WALL_THICKNESS);
    }
  }

  // Entrance hall: two side walls and the wall of water/ice behind the player.
  // The hall walls start on the maze's entrance row plane (not half a thickness
  // past it) so their end face is hidden inside the merged entrance run: two
  // faces in the same plane with the same normal used to shimmer as a vertical
  // strip in the first corner left of the spawn. The far end still runs past the
  // fall wall so the corner is closed.
  const hallDepth = ENTRANCE_HALL_DEPTH + WALL_THICKNESS / 2;
  const hallZ = ENTRANCE_Z + hallDepth / 2;
  addWall(-HALL_WALL_X, hallZ, WALL_THICKNESS, hallDepth);
  addWall(HALL_WALL_X, hallZ, WALL_THICKNESS, hallDepth);
  addWallColliders(0, ENTRANCE_WALL_Z, 4.6, WALL_THICKNESS);

  /* ----------------------------- Chamber ----------------------------- */

  // South wall of the larger final room: one piece on each side of the maze
  // exit, reaching out past the maze perimeter so the last maze row is closed
  // all the way up to the chamber ceiling. The back, west and east walls follow.
  const southOuter = -(COLS / 2) * CELL - 0.25;
  const southInner = -CELL / 2;
  const southWidth = southInner - southOuter;
  addWall((southOuter + southInner) / 2, CHAMBER_Z, southWidth, WALL_THICKNESS, CHAMBER_CEILING_Y);
  addWall(-(southOuter + southInner) / 2, CHAMBER_Z, southWidth, WALL_THICKNESS, CHAMBER_CEILING_Y);
  addWall(-CHAMBER_HALF_WIDTH, (CHAMBER_Z + CHAMBER_BACK_Z) / 2, WALL_THICKNESS, CHAMBER_DEPTH, CHAMBER_CEILING_Y);
  addWall(CHAMBER_HALF_WIDTH, (CHAMBER_Z + CHAMBER_BACK_Z) / 2, WALL_THICKNESS, CHAMBER_DEPTH, CHAMBER_CEILING_Y);
  addWall(0, CHAMBER_BACK_Z, CHAMBER_HALF_WIDTH * 2 + WALL_THICKNESS, WALL_THICKNESS, CHAMBER_CEILING_Y);

  // Throat above the maze exit: closes the step from the low tunnel roof up to
  // the chamber ceiling, so the join reads as one continuous surface instead of
  // a black crack. It sits between the two south wall pieces, is pushed one
  // thickness into the chamber and overlaps both ceiling planes by 5 cm, so no
  // face of it is coplanar with either ceiling (that used to shimmer) while the
  // step stays fully covered from below.
  const throat = new THREE.Mesh(wallGeometry, rockMaterial);
  throat.name = 'cave-ceiling-throat';
  throat.scale.set(CELL, CHAMBER_CEILING_Y - CEILING_Y + 0.1, WALL_THICKNESS);
  throat.position.set(0, (CEILING_Y + CHAMBER_CEILING_Y) / 2, CHAMBER_Z + WALL_THICKNESS / 2);
  group.add(throat);

  // Ceilings: a low tunnel roof over the maze and hall, a high one over the
  // chamber so the glass time machine fits. The tunnel roof ends exactly on the
  // chamber's south wall plane and the chamber roof starts exactly there, so
  // neither a slot nor an overlap remains at the transition.
  const tunnelCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(24, ENTRANCE_WALL_Z - CHAMBER_Z),
    rockMaterial,
  );
  tunnelCeiling.name = 'cave-ceiling';
  tunnelCeiling.rotation.x = Math.PI / 2;
  tunnelCeiling.position.set(0, CEILING_Y, (ENTRANCE_WALL_Z + CHAMBER_Z) / 2);
  group.add(tunnelCeiling);

  const chamberCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(CHAMBER_HALF_WIDTH * 2 + 0.4, CHAMBER_DEPTH + 0.4),
    rockMaterial,
  );
  chamberCeiling.name = 'cave-chamber-ceiling';
  chamberCeiling.rotation.x = Math.PI / 2;
  chamberCeiling.position.set(0, CHAMBER_CEILING_Y, (CHAMBER_Z + CHAMBER_BACK_Z) / 2 - 0.2);
  group.add(chamberCeiling);

  /* ------------------------------- Gems ------------------------------ */

  // Ceiling gems: one over every second maze cell, plus a few in the chamber
  // and over the entrance hall. They are pushed 8 cm up into the roof plane so
  // the random orientation can never leave one hanging free of the ceiling.
  cells.forEach((cell, index) => {
    if (index % 2 !== 0) return;
    addGem(
      cell.x + (random() - 0.5) * 1.6,
      CEILING_Y - 0.08,
      cell.z + (random() - 0.5) * 1.6,
      index,
    );
  });
  for (let i = 0; i < 4; i += 1) {
    addGem(
      (i - 1.5) * 1.9,
      CEILING_Y - 0.08,
      ENTRANCE_Z + 1.2,
      i + 1,
    );
  }
  for (let i = 0; i < 6; i += 1) {
    addGem(
      (random() - 0.5) * (CHAMBER_HALF_WIDTH * 2 - 2),
      CHAMBER_CEILING_Y - 0.08,
      CHAMBER_Z - 1.2 - random() * (CHAMBER_DEPTH - 2.4),
      i + 2,
    );
  }
  // Two crystals grow out of the chamber's own walls: one on the west wall,
  // one on the back wall. Each base is buried 6 cm in the rock and the crystal
  // is turned to point away from that surface (instead of hanging in mid air),
  // keeping both well clear of the glass machine (>= 3 m from its centre) and
  // out of the sight line from the tunnel mouth.
  const chamberFaceX = CHAMBER_HALF_WIDTH - WALL_THICKNESS / 2 - 0.06;
  const westGem = addGem(-chamberFaceX, 2.2, MACHINE_Z + 1.0, 0);
  westGem.rotation.set(0, 0, Math.PI / 2);
  const backGem = addGem(2.3, 1.9, CHAMBER_BACK_Z + WALL_THICKNESS / 2 + 0.06, 2);
  backGem.rotation.set(Math.PI / 2, 0, 0);

  /* --------------------------- Die entity ---------------------------- */

  // The blind die (F014) roams the maze only. It gets the internal cells (with
  // live links) and its own seeded PRNG, so the maze layout stays unchanged.
  const die = createCaveDie({
    cells,
    cols: COLS,
    rows: ROWS,
    cellSize: CELL,
    centreCol: CENTRE_COL,
    hallZ: ENTRANCE_Z,
    chamberZ: CHAMBER_Z,
    seed: 0xd1ce5eed,
  });
  group.add(die.group);

  /* --------------------------- Entrance wall -------------------------- */

  // Seen from inside, the entrance must read as the waterfall the player just
  // walked through. It reuses the outdoor recipe: a water body, scrolling white
  // streaks and a foam band, all built from the same CanvasTextures. In winter
  // the same shapes turn pale and still, so the wall reads as ice.
  const waterBodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x4a9fd0,
    emissive: 0x1b4c6b,
    transparent: true,
    opacity: 0.62,
    roughness: 0.25,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const iceBodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xbfe0ec,
    emissive: 0x2c4b5c,
    transparent: true,
    opacity: 0.85,
    roughness: 0.35,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const waterStreakTexture = makeStreakTexture(4711, 2, 3);
  const iceStreakTexture = makeStreakTexture(9137, 2, 3, 0.45);
  const waterStreakMaterial = new THREE.MeshBasicMaterial({
    map: waterStreakTexture,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const iceStreakMaterial = new THREE.MeshBasicMaterial({
    map: iceStreakTexture,
    color: 0xf2fbff,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const entranceFoamMaterial = new THREE.MeshBasicMaterial({
    map: makeFoamTexture(),
    color: 0xf2fbff,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Dark rock behind the water/ice wall: without it the outdoor sky background
  // would show through the translucent wall and break the cave illusion.
  const entranceBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, WALL_HEIGHT),
    new THREE.MeshBasicMaterial({ color: 0x05070a, fog: false, toneMapped: false }),
  );
  entranceBackdrop.name = 'cave-entrance-backdrop';
  entranceBackdrop.position.set(0, WALL_HEIGHT / 2, ENTRANCE_WALL_Z + 0.12);
  entranceBackdrop.rotation.y = Math.PI;
  group.add(entranceBackdrop);

  // The water body sits just behind the streaks and faces the player.
  const entranceBody = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, WALL_HEIGHT),
    waterBodyMaterial,
  );
  entranceBody.name = 'cave-entrance-water';
  entranceBody.position.set(0, WALL_HEIGHT / 2, ENTRANCE_WALL_Z + 0.06);
  entranceBody.rotation.y = Math.PI;
  group.add(entranceBody);

  // The streak ribbon itself: the mesh exposed as `entranceWall`.
  const entranceWall = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, WALL_HEIGHT, 1, 4),
    waterStreakMaterial,
  );
  entranceWall.name = 'cave-entrance-wall';
  entranceWall.position.set(0, WALL_HEIGHT / 2, ENTRANCE_WALL_Z);
  entranceWall.rotation.y = Math.PI;
  entranceWall.renderOrder = 2;
  entranceWall.userData.kind = 'water';
  group.add(entranceWall);

  // Foam at the foot of the fall and a flat patch on the floor in front, so the
  // water lands instead of ending in a straight edge.
  const entranceFoamBand = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 1.2),
    entranceFoamMaterial,
  );
  entranceFoamBand.name = 'cave-entrance-foam-band';
  entranceFoamBand.position.set(0, 0.6, ENTRANCE_WALL_Z - 0.06);
  entranceFoamBand.rotation.y = Math.PI;
  entranceFoamBand.renderOrder = 1;
  group.add(entranceFoamBand);

  const entranceFoamPatch = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 20),
    entranceFoamMaterial,
  );
  entranceFoamPatch.name = 'cave-entrance-foam-patch';
  entranceFoamPatch.rotation.x = -Math.PI / 2;
  entranceFoamPatch.position.set(0, 0.02, ENTRANCE_WALL_Z - 1.4);
  entranceFoamPatch.renderOrder = 1;
  group.add(entranceFoamPatch);

  const entranceFoamMeshes = [entranceFoamBand, entranceFoamPatch];
  let frozenWater = false;

  /* ------------------------ Glass time machine ------------------------ */

  // Same primitive recipe as src/time-machine.js (base, booth, ring, orb,
  // antenna, glow sprite), built from transparent glass. Its glow and its ring
  // mirror the real machine's on/off state captured at entry.
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0xdff3ff,
    transparent: true,
    opacity: 0.32,
    roughness: 0.08,
    metalness: 0.2,
    flatShading: true,
    depthWrite: false,
  });
  const glassTrimMaterial = new THREE.MeshStandardMaterial({
    color: 0x7fd8ff,
    emissive: 0x1d6f9a,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.45,
    roughness: 0.15,
    metalness: 0.3,
    flatShading: true,
    depthWrite: false,
  });
  const glassCoreMaterial = new THREE.MeshStandardMaterial({
    color: 0xe6fbff,
    emissive: 0x65d4ff,
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.55,
    roughness: 0.1,
    metalness: 0.1,
    flatShading: true,
    depthWrite: false,
  });

  const glassMachine = new THREE.Group();
  glassMachine.name = 'cave-glass-time-machine';
  glassMachine.position.set(0, 0, MACHINE_Z);

  const glassBase = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.15, 2, 12), glassMaterial);
  glassBase.position.y = -0.5;
  const glassBooth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 2.4, 10), glassMaterial);
  glassBooth.position.y = 1.7;
  const glassRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.13, 8, 28), glassTrimMaterial);
  glassRing.rotation.x = Math.PI / 2;
  glassRing.position.y = 3.0;
  const glassOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), glassCoreMaterial);
  glassOrb.position.y = 3.0;
  const glassAntenna = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 8), glassTrimMaterial);
  glassAntenna.position.y = 3.95;

  const glassGlowMaterial = new THREE.SpriteMaterial({
    map: makeGlowTexture(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const glassGlow = new THREE.Sprite(glassGlowMaterial);
  glassGlow.scale.setScalar(6.5);
  glassGlow.position.y = 2.2;
  glassGlow.visible = false;
  glassGlowMaterial.opacity = 0;

  glassMachine.add(
    glassBase,
    glassBooth,
    glassRing,
    glassOrb,
    glassAntenna,
    glassGlow,
  );
  group.add(glassMachine);
  // The glass machine is solid, like the real one.
  colliders.push({ x: 0, z: MACHINE_Z, r: 1.9 });

  /* --------------------------- Entry trigger -------------------------- */

  const trigger = {
    centreX: sourceX,
    halfWidth: TRIGGER_HALF_WIDTH,
    minZ: TRIGGER_MIN_Z,
    contains(x, z) {
      return Math.abs(x - sourceX) <= TRIGGER_HALF_WIDTH && z >= TRIGGER_MIN_Z;
    },
  };

  /* ----------------------------- Behaviour ---------------------------- */

  /** Configures the cave for a stay: entrance wall by season, glass state. */
  function enter(season, machineOn) {
    inCave = true;
    const frozen = season?.water?.frozen === true || season?.id === 'winter';
    entranceWall.material = frozen ? iceStreakMaterial : waterStreakMaterial;
    entranceBody.material = frozen ? iceBodyMaterial : waterBodyMaterial;
    for (const mesh of entranceFoamMeshes) mesh.visible = !frozen;
    frozenWater = frozen;
    entranceWall.userData.kind = frozen ? 'ice' : 'water';
    entranceWall.userData.seasonId = season?.id ?? 'unknown';

    glassOn = Boolean(machineOn);
    glassGlow.visible = glassOn;
    glassGlowMaterial.opacity = glassOn ? 0.7 : 0;
    glassRing.rotation.y = glassOn ? 2.4 : 0;

    die.reset();
  }

  function exit() {
    inCave = false;
  }

  function update(elapsed, dt = 0) {
    // A slow pulse keeps the gems alive without any extra lights.
    gemMaterials.forEach((material, index) => {
      material.emissiveIntensity = 1.35 + Math.sin(elapsed * 1.6 + index * 1.3) * 0.3;
    });
    // The streak map scrolls downwards, exactly like the outdoor ribbons: a
    // positive offset drops the sampled texels, so the streaks run from the
    // ceiling to the floor (with gravity). The frozen (winter) wall stays still.
    if (inCave && !frozenWater) {
      waterStreakTexture.offset.y = (elapsed * 0.35) % 1;
    }
    // The die only roams while the player is inside the cave.
    if (inCave) die.update(dt);
  }

  const deadEnds = cells
    .filter((cell) => isDeadEnd(cell) && !isEntranceOrExit(cell))
    .map((cell) => ({ col: cell.col, row: cell.row, x: cell.x, z: cell.z }));

  return {
    group,
    get inCave() {
      return inCave;
    },
    enter,
    exit,
    update,
    colliders,
    walkLimit: WALK_LIMIT,
    // Flat cave floor; a negative water level keeps controls from lifting the
    // player onto a water plane.
    heightAt: () => 0,
    waterLevel: -1,
    spawn: new THREE.Vector3(0, 0, SPAWN_Z),
    trigger,
    maze: {
      cellSize: CELL,
      cols: COLS,
      rows: ROWS,
      cells: cells.map((cell) => ({
        col: cell.col,
        row: cell.row,
        x: cell.x,
        z: cell.z,
        links: { ...cell.links },
      })),
      deadEnds,
      wallColliders: colliders,
      wallCount,
    },
    glassMachine: {
      group: glassMachine,
      position: glassMachine.position,
      glow: glassGlow,
      ring: glassRing,
      exitRadius: EXIT_RADIUS,
      get isOn() {
        return glassOn;
      },
    },
    entranceWall,
    gems,
    die,
  };
}
