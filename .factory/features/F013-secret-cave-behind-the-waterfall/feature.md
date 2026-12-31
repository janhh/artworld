# F013: Secret cave behind the waterfall

## Original request

Jeg ønsker å legge til noen hemmelige spillområder i ArtWorld, og tenker at vi kan starte med fossen ([Image 1] ). Bak nedre del av fossefallet kan det legges til ett mørkt område slik at det ser ut som en hule der. Dersom spilleren velger å gå nær og "inn i fossen", så starter samme "hyperspeed" effekt som når spiller reiser til ny sesong. Når skjermen fader tilbake fra sort så står spilleren inne i en hule hvor utgangen er blokkert av en vegg av vann eller is (avhengig av sesong i det ordinære spillområde). Dette er ett separat spillområde på siden av det ordinære åpne område med karakterer og sesonger. Spilleren starter det nye spillområde ved å se inn i en mørk hule/tunnell. Veggene og taket i tunnelen har lysende edelsteiner i samme farger som glow effekten på tidsmaskinen. Dette gjør det mulig for spilleren å finne veien. Spilleren må passere en labyrint med noen blindveier, og i enden av labyrinten finner spilleren ett større rom i hulen, med en gjennomsiktig kopi/klone av den virkelige tidsmaskinen i den ordinære verdenen. Tidsmaskinen i labyrinten er en parallell versjon av den som finnes i den ordinære verdenen og ser ut som at den er laget av glass. Den parallelle versjonen speiler den virkelige tidsmaskinen og vises som avslått eller aktivert avhengig av status til den virkelige tidsmaskinen. Når spilleren kommer nær den parallelle tidsmaskinen så kommer hyperscaler-effekten på nytt og spilleren flyttes tilbake til der hen startet runden i den ordinære verden. Tilbake i den ordinære verdenen så er ingenting endret, oppdaget og uoppdagede karakterer er de samme som før spilleren ble borte i hulen bak fossefallet, og sesongen er den samme som før. På sikt kan vi se for oss at den hemmelige hulen kan inneholde en skatt eller noe annet en spiller vil få tak i, men i første omgang så lager vi dette som et lite "side quest" der spilleren bare skal finne veien ut av labyrinten.

## Research facts (from the current code)

- Source ribbon `source-falls-ribbon` sits at z 197.5 and is 4.6 m wide; the cliff collider row is at z 198.6; the channel is wadeable within |dx| < ~6.8; the radial walk limit (194) lets the player reach z ≈ 194 in the channel.
- `src/main.js` `startTransition()` hard-codes `startGame({ advanceSeason: true })` at the end of the hyperspeed + fade sequence.
- `src/controls.js` clamps to a radial `walkLimit` and reads `heightAt` / `getColliders` / `walkLimit` from its options object on every update; `controls.reset(world.spawn)` repositions the player without `startGame()`, so season and the found set are untouched.
- The season trigger needs 10/10 found, the dialog shown (armed) and a 10 m arm distance; spawn is 4–8 m from the time machine. `timeMachine.isOn` is exposed (`window.__artworld.timeMachine` under `?verify=1`).
- Time-machine glow colours: `#7fd8ff`, `#1d6f9a`, `#65d4ff`, `#e6fbff`.

## Scope

- **Cave as a second world state** (`src/cave.js`, new): a `THREE.Group` with its own flat ground, circle colliders (pushed onto the existing obstacle list via the controls options) and a small radial walk limit; the outdoor world group is hidden (`visible = false`) while the cave group is shown. Everything outdoor (characters, time machine, river, season) stays mounted and untouched.
- **Entry trigger**: a volume in the wadeable channel in front of the ribbon, `|x - ribbonCentreX| <= 3.2 && z >= 192`, checked in the playing phase. No collider changes; `riverChannelStaysWadeable` and `riverMountainBlocksPlayer` stay green.
- **Cave opening**: a dark unlit opening mesh drawn behind the lower part of the ribbon, so the waterfall reads as falling in front of a cave mouth.
- **Entry / exit sequence**: reuse of the hyperspeed + fade sequence through a shared refactor of `startTransition()` in `src/main.js` (sequence takes a post-fade action). Entry = cave shown, player placed at the cave entrance; exit = outdoor world shown, player placed at the exact spawn via `controls.reset(world.spawn)` without `startGame()`.
- **Entrance wall**: water (spring/summer/autumn) or ice (winter) behind the player at the cave entrance, chosen from the season at entry.
- **Tunnel walls and ceiling** with emissive gem meshes in the glow colours above.
- **Maze**: a cell grid of about 5 × 7 cells (4 m cells) with two or three dead ends; walls are thin box meshes colliding through circle colliders on the existing obstacle list.
- **Final chamber** with a glass-like transparent copy of the time machine (same primitive recipe as `src/time-machine.js`, transparent material) whose glow/ring show the real machine's `isOn` state as snapshotted at entry.
- **Exit trigger**: approaching the glass machine (radius: see choices) fires the exit sequence.
- **HUD hint**: optional short Norwegian hint on first entry (see choices).
- **Verification hook**: `window.__artworld.cave` (group, trigger volume, maze cells, glass machine, `inCave` flag) under the existing `?verify=1` hook.
- `SPEC.md`: new short section describing the secret cave as a side area.

## Out of scope

- Treasure, rewards, collectables, new characters or any persistent effect of visiting the cave.
- New assets, textures, image files, loaded resources, imports or CSS; sound; point lights or shaders.
- Changes to the time machine states/trigger (F010/F012), the river/waterfall geometry and colliders (F011), `src/controls.js` internals (only its options are used), `index.html`, `characters.js`, `seasons.js`.
- Other secret areas.

## Design choices needing user confirmation

1. **Cave as a second state** (hide outdoor group / show cave group with its own flat ground, circle colliders and a ~16 m walk limit through the existing controls options) rather than a physically extended outdoor map.
2. **Entry volume** `|x - centreX| <= 3.2, z >= 192` in the channel, with no collider changes.
3. **Dark cave opening** drawn behind the lower part of the ribbon (visual only).
4. **Shared hyperspeed + fade refactor** in `main.js` for entry and exit (the season transition keeps its exact behaviour).
5. **Season-based entrance wall**: water in spring/summer/autumn, ice in winter.
6. **Light budget**: one dim hemisphere light in the cave group plus emissive gems; the outdoor sun/ambient lights are dimmed to 0 while the cave is shown and restored on exit; no point lights.
7. **Maze**: ~5 × 7 grid of 4 m cells, two or three dead ends, thin box walls colliding via circle colliders.
8. **Glass time machine**: same primitive recipe with a transparent material; its glow/ring show the real machine's `isOn` state snapshotted at entry (no live sync).
9. **Exit radius**: 3 m from the glass machine centre.
10. **Return**: `controls.reset(world.spawn)` without `startGame()`; same season, same found set, outdoor world shown again. The existing proximity trigger (10/10 + armed + 10 m) stays unchanged, so a player who is already armed is still sent to the next season only by walking back to the machine, exactly as today.
11. **HUD hint**: one short Norwegian line (e.g. "Finn veien gjennom hulen") shown on the first cave entry only.

## Acceptance criteria

1. A dark opening mesh exists behind the lower part of `source-falls-ribbon` (centre x within ±0.5 of the ribbon, top below the ribbon top, behind z of the ribbon).
2. Walking into the channel volume (`|x - centreX| <= 3.2, z >= 192`) while playing sets `phase === 'transition'`, shows the hyperspeed and fade overlays, and after the fade the player is inside the cave (`cave.inCave === true`, player within the cave walk limit).
3. While in the cave the outdoor world group is `visible === false` and unmodified: same season, same found set, time machine `isOn` unchanged.
4. The entrance wall is water for spring/summer/autumn and ice for winter (checked by switching the season in the harness before entering).
5. Emissive gem meshes exist on tunnel walls and ceiling using only `#7fd8ff`, `#1d6f9a`, `#65d4ff`, `#e6fbff`.
6. The maze has at least 8 wall colliders that block the player and at least 2 dead ends (cells with one open neighbour that are not the entrance or chamber).
7. A transparent glass time machine exists in the final chamber, and its glow visibility / ring flatness equal the real machine's `isOn` state captured at entry (checked for both off and on).
8. Approaching the glass machine within the exit radius fires the exit sequence and the player is back at `world.spawn` (distance < 0.5) with an identical season and found set, `phase === 'playing'`, outdoor group visible, `state.transition === 'idle'`, and no season transition fired (season unchanged after 2 s).
9. The cliff collider row (z 198.6) and wadeable channel are unchanged: `riverChannelStaysWadeable` and `riverMountainBlocksPlayer` pass without modification.
10. No console errors, page errors or failed/new network resources on desktop (1280×800) and mobile (390×844); no new asset files (static manifest unchanged apart from the new `src/cave.js`).
11. Existing F010–F012 checks pass unchanged.

## Implementation plan

1. `src/cave.js` (new): `createCave({ glowColours })` returning `{ group, inCave, enter(season, machineOn), exit(), colliders, walkLimit, trigger, glassMachine, update(elapsed) }`. Builds: ground plane, entrance wall (water/ice material toggle), tunnel walls + ceiling (dark unlit material), gems (emissive box/octahedron meshes), 5 × 7 maze grid with walls as thin boxes + circle colliders, final chamber, dim hemisphere light, glass time machine built from the same primitive recipe with a transparent material and its own glow sprite + ring that are shown only when `machineOn`. Exposes positions for the harness.
2. `src/main.js`: refactor `startTransition()` into `runTransition(after)` that keeps the current guards, overlay handling, `transitionRun` counter and 6 s deadline, then calls `after()` once the fade is black; `startTransition()` becomes `runTransition(() => startGame({ advanceSeason: true }))`. Add `enterCave()` / `exitCave()` that swap `world.group.visible` ↔ `cave.group.visible`, swap the controls options (`heightAt`, `getColliders`, `walkLimit`), dim/restore outdoor lights, place the player and re-enable controls after the fade-in. Add the channel trigger check in `updateProximity()` (playing phase only) and the glass-machine exit radius check while in the cave. Expose `window.__artworld.cave` under the existing `?verify=1` hook.
3. `src/world.js` (small edit): expose the cave-opening mesh (dark unlit quad behind the lower ribbon) or a hook point (`world.sourceOpening`) so the opening is placed from the ribbon position; no collider changes.
4. `SPEC.md`: add a short "Hemmelig hule bak fossen" section (entry, wall by season, gems, maze, glass time machine, return to spawn).
5. `verification/browser.mjs` (desktop and mobile share the block): add checks `caveOpeningBehindRibbon` (AC1), `caveEntryTriggersFade` + `cavePlayerInCave` (AC2), `caveOutdoorHiddenUntouched` (AC3), `caveSeasonWallMatchesSeason` (AC4), `caveGemsGlowColours` (AC5), `caveMazeWallsAndDeadEnds` (AC6), `caveGlassMachineMirrorsState` (AC7), `caveExitReturnsToSpawn` (AC8); keep `riverChannelStaysWadeable`, `riverMountainBlocksPlayer` and every F010–F012 check unchanged (AC9, AC11); console/resource cleanliness in both runs (AC10). Use existing helpers (`markAllFound`, season switches) to cover the on/off glass machine.

## Risks and open questions

- **Radial walk limit**: the channel trigger must sit where the player can actually reach (z ≤ ~194 given limit 194); z ≥ 192 is reachable but tight. If the harness cannot reach z 192 by walking, the check should teleport via the hook rather than relax the volume.
- **Controls options swap**: `controls.js` reads the options each update, so main must keep one mutable options object and swap its fields rather than create a new controls instance. `controls.reset()` must be called after the swap so the clamp uses the new limit.
- **Armed players**: if the player enters the cave at 10/10 after "Fortsett", the exit radius check and the season proximity trigger coexist; the exit sequence must not run while `state.transition !== 'idle'` (guard both triggers).
- **Lighting**: dimming outdoor lights changes `scene` lighting globally; restore exactly the previous intensities on exit. Alternative (unlit cave materials) is listed as choice 6.
- **`verification/browser.mjs`** changes, so both the `static` and `browser` profile hashes change and need trust re-approval before the builder can run them.
- **No blocking open questions.** The exit radius (3 m), HUD hint and light approach are the choices above.

## Validation approach

- Syntax (builder, direct command, from AGENTS.md): `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`.
- Profile `static` (`node verification/static.mjs`, action `use`): ES-module syntax, manifest validation, Pages staging layout, `git diff --check`. `verification/browser.mjs` is in its inventory → hash changes → trust re-approval needed.
- Profile `browser` (`node verification/browser.mjs`, action `use`, extended in place; hash changes → trust re-approval): must assert the eight `cave*` checks above plus the unchanged F010–F012 checks, in both desktop and mobile runs.
- Manual spot check in headless Chrome at `./index.html?verify=1` (desktop and 390×844): walk into the channel, confirm the fade and the cave, screenshot the entrance wall in two seasons, the gems, the maze and the glass machine off/on, then confirm the return to spawn with unchanged HUD counter and season.
