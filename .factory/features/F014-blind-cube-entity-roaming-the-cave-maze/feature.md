# F014: Blind cube entity roaming the cave maze

## Original request

Jeg ønsker at hulen bak fossen skal gi litt spill-opplevelse. I hulens labyrint skal det bo en entitet som beveger seg rundt i hule-korridorene. Entiteten skal være farlig for spilleren. Dersom spiller og entiteten i hulen støter borti hverandre så ryker spilleren tilbake til sitt startutgangspunkt i hulen (der spiller har fossen bak ryggen). Friområdene til spiller vil være startutgangspunktet i hulen og det store rommet der tidsmaskinen befinner seg. Entiteten er blind og ser ikke spilleren, det er til spillerens fordel. Men den beveger seg uforutsigbart. Den står i ro en liten stund, og så beveger den seg raskt 1-3 "ruter". Kommer entiteten nært startutgangspunktet til spilleren må den etter en liten stund trekke seg tilbake slik at labyrinten ikke blir blokkert for spilleren. Entiteten skal være en firkantig terning med seks flate sider. Den skal være laget av samme type materiale som de lysende krystallene (som om den er hugget ut av samme materiale). Når den beveger til ny rute skal den animeres som en terning som tipper over i den retningen den beveger seg. Terningen skal være stor nok til å blokkere veien slik at spilleren ikke kan lure seg forbi. Terningen beveger seg helst midt i korridoren slik at den ikke kolliderer med veggene. Terningens sider skal ha prikkeantall som matcher en terning; 1, 2, 3, 4, 5, 6 - prikker. Terning-entiteten er ikke smart nok til å lete opp spilleren, men den er såpass uforutsigbar slik at spilleren lærer at hen ikke bør stå i nærheten.

## Research facts (from the current code)

- Maze (`src/cave.js`): 5 cols × 7 rows of 4 m cells; cell centres at `x = (col - 2) * 4`, `z = 10 - row * 4`; internal `cells` carry `links {n,e,s,w}` (perfect maze + 2–3 dead ends). Entrance cell (2,0) at z 10 opens south into the entrance hall (z 12 .. 14.6); spawn `cave.spawn = (0, 0, 13)`; exit cell (2,6) at z -14 opens north into the chamber (z -16 .. -23, glass machine at z -20.5, exit radius 3 m). Walls are 0.35 m thick with circle colliders (r 0.55) on the wall centre line; `PLAYER_RADIUS` is 0.7, so a player centre has only ±0.75 m lateral room in a corridor: a centred cube of ~1.8 m edge cannot be passed.
- Crystals: `gemMaterials` = `MeshStandardMaterial({ color, emissive: colour, emissiveIntensity ~1.4, roughness 0.35, metalness 0.1, flatShading })` in the four glow colours, pulsed in `cave.update(elapsed)`.
- `src/main.js`: `updateProximity()` runs the in-cave branch (`checkCaveExit()`), `cave?.update(elapsed)` in the frame loop (dt is available there), `controls.reset(cave.spawn)` places the player at the cave start facing the maze (waterfall behind), `showToast(text)` exists, `runTransition` is the 6 s hyperspeed + fade. `window.__artworld.cave` is exposed under `?verify=1`; `cave.maze.cells` in the hook is a copy, so the die must use the internal `cells`.
- Harness (`verification/browser.mjs`): the F013 cave block (desktop and mobile share it) enters the cave through the real trigger, drives `hook.controls.update(1/60)` loops and ends with the glass-machine exit check; `caveMazeWallsAndDeadEnds` reads `cave.maze.wallColliders` (same array as `cave.colliders`).

## Scope

- New `src/cave-die.js`: `createCaveDie(...)` returning a Three.js group with a cube (six flat faces, edge 1.8 m) made of a crystal material (same parameters as the gem materials, one glow colour), with 1–6 dark pips per face (opposite faces sum to 7), plus a state machine: rest (0.8–2.0 s) → tumble 1–3 linked cells (0.3 s per cell, pivot on the leading bottom edge, 90° per cell) → rest. Blind: choices never read the player position. Domain: maze cells only (the entrance cell's south link and the exit cell's north link are closed to it). Retreat: a BFS distance map from the entrance cell; when within 2 cells for 1.5 s, the next move goes 2–3 cells away.
- `src/cave.js`: build the die with its own seeded PRNG (maze layout unchanged), add it to the cave group, expose `cave.die`, reset it in `enter()`, step it in `update(elapsed, dt)` while in the cave.
- `src/main.js`: pass `dt`; in the in-cave branch of `updateProximity()` check `cave.die.touches(x, z)` (distance ≤ circumradius + 0.7, skipped in the safe zones: hall `z >= 12` and chamber `z <= -16`) → knock-back: `controls.reset(cave.spawn)`, short Norwegian toast, pointer-lock re-request; no transition, phase and season untouched.
- `SPEC.md`: one bullet in section 9 about the die.
- `verification/browser.mjs`: `caveDie*` checks in the cave block (see validation).

## Out of scope

- Sound, point lights, shaders, new image/asset files, CSS, `index.html`, `src/controls.js` changes (the die is not a controls collider: touching it is the hazard).
- Several dice, difficulty levels, treasure or rewards, a hit counter or lives, changes to the maze layout, colliders, glass machine, exit radius or season logic.
- The knock-back as a hyperspeed/fade transition (decision 1 below).

## Design choices needing user confirmation

1. Knock-back = instant `controls.reset(cave.spawn)` plus a toast (e.g. "Terningen traff deg – tilbake til start"), not the 6 s hyperspeed + fade.
2. Cube edge 1.8 m (fits the 3.05 m tunnel roof, blocks a 4 m corridor), one glow colour (`0x7fd8ff`) with dark non-emissive pips slightly proud of each face.
3. Timing: rest 0.8–2.0 s, 0.3 s per cell, moves of 1–3 cells; retreat once within 2 maze cells of the entrance cell for 1.5 s, moving 2–3 cells away.

## Acceptance criteria

1. `window.__artworld.cave.die` exists under `?verify=1`: a box mesh with six flat faces of edge ≥ 1.6 m whose material has `color` and `emissive` equal to one of `7fd8ff`, `1d6f9a`, `65d4ff`, `e6fbff` and the gem material parameters; pip meshes give each face 1–6 pips, each count once, opposite faces summing to 7.
2. The die is a child of the cave group, sits flat on the floor at a maze cell centre, and after `cave.enter()` starts in a row ≥ 1 cell (never in the hall `z >= 12` or the chamber `z <= -16`).
3. Simulated through the hook for 180 s: every move is 1–3 cells along linked cells, rests occur between moves, the die never enters the hall or chamber, and the visited cell sequence is identical with the player at two different positions (blind).
4. Placed at the entrance cell, the die is at least 2 maze cells (path distance) from it within 6 s of simulated time.
5. During a step the cube rotates by 90° about its leading bottom edge (axis perpendicular to the travel direction) and ends flat at the next cell centre (±0.05 m).
6. A player within the touch distance of the die centre outside the safe zones is at `cave.spawn` (distance < 0.3) within 1 s, still `inCave`, `phase === 'playing'`, `transition === 'idle'`, with the toast shown; a player walking into the corridor cell where the die rests never gets past it.
7. With the die at the entrance cell or the exit cell, a player standing at the cave spawn or in the chamber (`z <= -16`) for 2 s is not moved.
8. All existing F010–F013 checks pass unchanged; no console errors, page errors or new resources on desktop (1280×800) and mobile (390×844); no new asset files (only `src/cave-die.js` added to `src/`).

## Implementation plan

1. `src/cave-die.js` (new): `createCaveDie({ cells, cols, rows, cellSize, mazeZ0, centreCol, hallZ, chamberZ, random })` → `{ group, size, touchRadius, state, cell, position, reset(), place(col, row), update(dt), touches(x, z), isSafeZone(x, z) }`. Build the cube from `BoxGeometry` with the crystal material and 21 pips (shared flattened sphere geometry, one dark material, standard layouts); a pivot `Object3D` at the leading bottom edge for the tumble, rotation baked into the cube quaternion at each step end; BFS distance map from the entrance cell for the retreat rule; the random walk avoids an immediate backtrack when other links exist.
2. `src/cave.js`: import and create the die after the gems with `makeRandom(0xd1ce5eed)`, add `die.group` to `group`, call `die.reset()` in `enter()` and `die.update(dt)` in `update(elapsed, dt)` when `inCave`; expose `die` in the returned object.
3. `src/main.js`: call `cave?.update(elapsed, dt)`; add `checkCaveDie()` in the in-cave branch of `updateProximity()` (guards: playing, transition idle) that calls `controls.reset(cave.spawn)`, re-requests pointer lock on desktop and shows the toast.
4. `SPEC.md`: add the die bullet to section 9.
5. `verification/browser.mjs`: before the glass-machine exit check add `caveDieHookExposed` (AC1, AC2), `caveDieFacesHavePips` (AC1), `caveDieBlindRandomWalk` (AC3, two 180 s simulations with different player positions), `caveDieRetreatsFromEntrance` (AC4), `caveDieTumbles` (AC5), `caveDieHitKnocksBackToSpawn` (AC6: die placed in the cell linked north/east/west of the entrance cell, player walks `KeyW` from the entrance cell, waits ≤ 1 s for the spawn), `caveDieSafeZones` (AC7); then `die.reset()` before the existing exit check. Existing checks untouched.

## Risks and open questions

- `verification/browser.mjs` changes, so the `static` and `browser` profile hashes change and need trust re-approval before the builder can run them.
- The runner truncates profile output (F013 never showed the mobile run); record desktop and mobile results from a direct harness run logged under `/tmp/opencode/` if the profile output is cut.
- A resting die blocks a single-path corridor for up to 2.5 s; the retreat rule keeps the entrance area open, and the player can always fall back to the hall. Constants may need tuning after a real play-through.
- Dark pips on an emissive face under the dim cave light must stay readable: check with a screenshot at a corridor distance.
- Open question (non-blocking): decision 1, instant knock-back instead of a fade; decisions 2–3 are tunable numbers.

## Validation approach

- Syntax (builder, direct command, from AGENTS.md): `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done` plus `node --check verification/browser.mjs`.
- Profile `static` (`node verification/static.mjs`, action `use`): ES-module syntax for the new `src/cave-die.js`, manifest, staging layout, `git diff --check`. Hash changes (browser.mjs is in its inventory) → trust re-approval.
- Profile `browser` (`node verification/browser.mjs`, action `use`, extended in place; hash changes → trust re-approval): must report the seven `caveDie*` checks plus every existing F010–F013 check in both desktop and mobile runs.
- Manual spot check in headless Chrome at `./index.html?verify=1`: screenshot the die in a corridor, watch one tumble, walk into it and confirm the return to the cave start with the waterfall behind.
