# F011: River waterfall source and outflow

## Original request

Det går en elv igjennom kartet. Når jeg beveger spilleren i enden av kartet så ser det ut som at elven forsvinner ut i luften, dette gir en slags illusjon om at vannet renner utfor en foss (fra vinkelen til spilleren). Denne effekten finnes på begge sider av kartet, men man kan ikke ha en elv med vann som forsvinner ned i en foss i begge ender. Denne oppgaven går ut på å finne opp en logisk løsning på dette problemet. Vi har ikke noe kompass i spillet så jeg kan ikke si hva som er sør, øst, vest, nord. Men visst vi tar utgangspunkt i den retningen som spilleren ser når vi starter ett nytt spill, og spilleren snur seg 90%. I den retningen så tenker jeg at det kunne blitt lagt til en fallende foss som sender vann til elven. Vannet fra fossen må lande der elven starter. Fossen kan ikke starte i fra løse luften da det blir litt merkelig. Jeg tenker det kanskje bør lages ett fjelllandskap på den siden av elven der vannet i fossen faller ned i elven. For vintersesongen så vil vannet i fossen og elven fryse, men for de andre tre sesongene så kan det lages litt bevegelse i vannet slik at man får inntrykk av at vannstrømmen går i og fra vannfallet, mot fossen på motsatt side av kartet der vannet faller ut av kartet. Målet med oppgaven er å lage et vannfall til elven på ene siden og vannfall ut av kartet på andre side, slik at vi får en illusjon om at fysikkens lover for vannet også gjelder i denne verdenen.

## Direction reference

- A new game makes the player look along −Z (`yaw = 0`, `controls.js` "fram = -Z når yaw = 0").
- **Ahead of spawn** = what you see at start (world z negative, map edge z ≈ −210).
- **Behind spawn** = what you see after turning 180° (world z positive, map edge z ≈ +210).
- The **mountain with the source waterfall behind spawn** is the game's landmark for describing directions ("towards the mountain" / "towards the outflow") once F011 is built. SPEC.md should use it that way.
- The time machine is placed 6 m from spawn on a dry, non-river ring spot (`time-machine.js findMachineSpot`); it stays where it is.
- The player can walk to within ~16 m of either map edge (circular walk limit, radius 194; `WORLD_HALF` 210).

## Chosen solution (revised per user feedback: ends swapped)

- **Source = river end BEHIND spawn (z positive).** A rock massif straddles the river's head at the +z end, with a waterfall ribbon dropping from a notch (≥ 6 m above the water) into a plunge pool with a foam disc exactly where the river starts. Every rock body registers circle collider(s) in `world.obstacles`. Distance from spawn ≈ 195 m (user-measured; terrain/spawn are deterministic, so the harness records the exact value). **Revision 2 shape (replaces the 7 loose dodecahedron rocks and the floating overhang built in round 1):** one procedural flat-shaded cliff strip `source-cliff` (single `BufferGeometry` heightfield with a vertical front face, z ≈ +197.6…+206, spanning x = river centre ± 36, base sunk to the river bed so nothing floats, top ≈ 22–26 m at the notch shoulders tapering into the valley walls at both ends), with a notch at the river centre (half-width ≈ 3.2 m, sill at the ribbon top) whose floor ledge and back wall are solid rock behind the ribbon top; 4 grounded talus boulders at its foot; behind it a named group `source-ridges` with 3 tent-shaped ridge strips (z ≈ +213/+222/+232, peaks ≈ 30/38/46 m, x ± 150) in progressively lower-saturation colours mixed towards the season fog colour. No textures or new assets.
- **Outflow = river end AHEAD of spawn (z negative, ≈ −210).** The existing "river disappears into air" illusion is kept: the water still reaches the map edge, and a waterfall ribbon falls down over the edge at the river mouth (z ≈ −210), with a foam lip on the surface. **No rocks on this end.** Distance from spawn ≈ 210–216 m (harness records the exact value).
- **Flow motion (spring, summer, autumn):** one transparent streak-textured strip mesh (`CanvasTexture`, `RepeatWrapping`) laid over the river along `riverCenterX(z)` and scrolling **from the source (z positive) toward the outflow (z negative)**, i.e. the streaks move in the same direction the player faces at start; vertical scrolling on both waterfall ribbons. No custom GLSL. Revision 2: the strip spans ≈ 90 % of the locally wetted river width (measured from `terrainHeightAt`, ≈ 6–7 m half-width instead of the fixed 3 m) with lower-contrast streaks (opacity ≈ 0.35, softer alpha), and the bright sun specular blob on the water is softened by raising the water roughness / lowering metalness in `seasons.js`. Mesh budget ≤ 20 new meshes (Revision 2, was 16).
- **Winter:** `seasons.js` gains `water.frozen` (true only for winter). `applySeason` hides the flow strip and foam, stops all texture scrolling and makes the water plane stop bobbing, so river and waterfalls are still and ice-coloured. Switching back to a warm season restores motion.
- Swapping the ends back must be possible by changing only the placement constants in `src/world.js` (`SOURCE_Z_SIGN`/`OUTFLOW_Z_SIGN` and the z ranges), nothing else.

## Scope

- `src/world.js`: `buildRiverEnds()` (mountain, source falls, outflow falls), `buildFlowStrip()` (flow strip), `makeStreakTexture()`, season handling in `applySeason`, animation in `update`, new returned values `riverEnds`, `frozen`, named objects `source-mountain`, `source-falls`, `outflow-falls`, `river-flow`.
- Revision 2 adds: `buildRidgeStrip()`-style procedural heightfield helper, `source-cliff` and `source-ridges` (named `ridge-1..3`) built in `buildRiverEnds`, `paintMassif()` vertex colours in `applySeason` (same grass/rock rule as `paintTerrain`, so winter gives snow on the tops), ridge colours mixed towards `season.fog.color`, wetted-width measurement in `buildFlowStrip`, softer foam (radial-alpha `CanvasTexture`).
- `src/seasons.js`: `water.frozen` flag per season. Revision 2 adds: `water.roughness` ≈ 0.45 and `water.metalness` ≤ 0.05 for summer/spring/autumn (winter unchanged) to soften the specular blob.
- `src/main.js`: expose `getSeason` on the existing `?verify=1`-gated `window.__artworld` hook.
- `verification/browser.mjs`: extend the smoke harness in place with the F011 checks below (Revision 2 changes listed in Validation).
- `SPEC.md` §2: one-line note about the river source/outflow and the mountain as direction landmark (documentation only).

> **Scope widening that needs user approval before building (Revision 2):** mesh budget 16 → 20; new procedural geometry (cliff strip + 3 ridge strips) and a new named group `source-ridges` without colliders (beyond the walk limit); `seasons.js` water roughness/metalness values change for all warm seasons (visual effect on the whole water plane); foam gets a canvas texture. Terrain height field (`terrainHeightAt`), river course and spawn stay untouched.

## Out of scope

- New image assets, texture files, shaders (`ShaderMaterial`), sounds, npm packages or build steps.
- Terrain height field changes (`terrainHeightAt`), river course, spawn/time machine placement, character placement rules.
- Ice you can walk on, spray particles, audio, real shadow mapping, walkable area behind the cliff.

## Acceptance criteria

1. **Source on the end behind spawn.** After start, named groups `source-mountain` and `source-falls` exist at the river end behind spawn (z positive side, cliff front around z ≈ +197.6, body to ≈ +206) with `world.riverDistance(x, z) < 2` for the falls, and `world.riverEnds.source`/`outflow` report those positions.
2. **Falls land where the river starts and emerge from solid rock (R2).** The source waterfall's lowest water point lies in the river channel at water level (± 0.3) and its top is at least 6 m above the water. `source-cliff` spans the channel (bounding box covers ribbon x ± 3 m), its base is at or below the river bed, its top is ≥ 14 m above the water, and its geometry has rock behind the ribbon top (vertices with |x − ribbon x| ≤ 3.5, z ≥ ribbon z + 1, y ≥ ribbon top − 0.3) plus flanking walls on both sides (vertices at 3.5 ≤ |x − ribbon x| ≤ 9 with y ≥ ribbon top + 4).
3. **Massif is solid, grounded and clear (R2).** Every `source-mountain` mesh has at least one matching collider in `world.obstacles` (the cliff: a row of circle colliders along its foot, r ≈ 3.5, z ≥ 197); nothing floats (each talus boulder's bounding-box bottom ≤ terrain height at its position; cliff bottom ≤ `RIVER_BED`); walking straight into it for 2 s keeps the player outside every collider with z > 190 (distance ≥ r + 0.7 − 0.05); all massif colliders are > 80 m from `world.spawn`; the river channel from the plunge pool to the outflow stays wadeable (no massif collider with z < +196 and `riverDistance < 7`).
4. **Outflow on the end ahead of spawn.** Named group `outflow-falls` exists at the river end ahead of spawn (z negative side, ≈ −210, `riverDistance < 2`), falls below water level outside the map edge, **no rocks are added on the z negative end** (no new collider with z < −150 and `riverDistance < 30`; pre-existing trees nearer the river are not part of this feature), and the terrain/water at that end otherwise behave as before.
5. **Flow motion in warm seasons, source → outflow.** In summer (and spring/autumn) `river-flow` is visible and its texture offset changes monotonically between two `world.update` calls so that streaks move from +z (source, behind spawn) toward −z (outflow, ahead); both waterfall ribbons scroll downward too.
6. **Frozen in winter.** After `applySeason(getSeason('winter'))`: `river-flow` and foam are hidden, no texture offset changes between updates and the water plane y is constant (no bob). Applying summer again restores all of it.
7. **Cheap and asset-free (R2).** ≤ 20 new meshes across `source-mountain`, `source-ridges`, `source-falls`, `outflow-falls`, `river-flow` (estimate 13: cliff 1, talus 4, ridges 3, ribbons 2, foam 2, flow 1), no additional `ShaderMaterial`, no new network resources (only `CanvasTexture`s), relative paths only.
8. **Desktop and mobile.** Existing desktop and 390×844 mobile smoke checks still pass with a clean console, sized canvas and no page overflow; syntax check passes for all `src/*.js`.
9. **Layered backdrop (R2, new).** `source-ridges` exists behind the massif with 3 mesh children whose z positions strictly increase and lie beyond `world.worldHalf`, with increasing peak height, and the cliff material uses vertex colours repainted by `applySeason` (so snow on upward faces in winter like the terrain).
10. **Even, softer flow (R2, new).** `river-flow` follows `riverCenterX(z)` and its half-width at sampled z values is 60–100 % of the wetted half-width found by scanning `world.heightAt` outwards until the terrain rises above water level (never onto the bank: strip edge vertices sit over terrain below water level); `river-flow` material opacity ≤ 0.4.
11. **Softer water highlight (R2, new).** After `applySeason(getSeason('summer'))` the `water` mesh has roughness ≥ 0.4 and metalness ≤ 0.1 (broad sheen instead of a sharp sun blob); winter values are unchanged.

## Implementation plan

Round 1 (done): 1. `src/world.js` constants/helpers/builders/season/update; 2. `src/seasons.js` `frozen`; 3. `src/main.js` `getSeason` hook; 4. `verification/browser.mjs` checks; 5. `SPEC.md` §2 sentence.

## Revision 2 plan (this revision; same files)

1. `src/world.js` – add a small `buildStripGeometry(columns, rows, heightFn)` helper (flat-shaded heightfield with a vertical front skirt) used by the cliff and the ridges; rebuild the `rocks` array in `buildRiverEnds` as: `source-cliff` (x = centre ± 36 in ~3 m columns, z rows 197.6 → 206, top profile 22–26 m at the shoulders tapering to terrain height at the ends, notch |dx| ≤ 3.2 at sill y = `SOURCE_FALLS_TOP` − 0.3 with a floor ledge to z ≈ 200; jitter via `mulberry32`), 4 talus dodecahedrons sunk 40 % into the ground (riverDistance ≥ 8, z ≥ 197), collider row along the cliff foot; `source-ridges` group with 3 strips; `paintMassif()` in `applySeason` (reuse the `paintTerrain` grass/rock rule on the cliff; ridge colours = rock lerp fog colour by 0.35/0.55/0.7); `buildFlowStrip` measures the wetted half-width per segment (scan `terrainHeightAt` outward to `WATER_LEVEL − 0.3`, × 0.9) and uses lower-alpha streaks; foam disc opacity 0.3 with a radial-alpha canvas map; keep `frozen` handling, names, `riverEnds` and `SOURCE_Z_SIGN` swapping.
2. `src/seasons.js` – water `roughness` 0.22/0.3/0.2 → 0.45 and `metalness` 0.15/0.2/0.15 → 0.05 for summer/autumn/spring (winter untouched).
3. `verification/browser.mjs` – update/replace checks per Validation (hash changes → trust re-approval).
4. `SPEC.md` – no change expected (landmark sentence already there).

## Revision history (user feedback, verbatim)

- Round 1 revision: ends swapped so the source mountain is behind spawn (approved 2026-12-30, built, verified, reviewed).
- Revision 2 request: "Jeg har testet lokalt. Se bilder i `/tmp/foss-feature/`. Ved elvens start så ser jeg seks steiner på hver sin side, en foss som starter i luften, og en stein som henger i luften over/bak fossen. Dette er egentlig ikke ett fjell, så for meg at man kanskje kunne få ett backdrop med fjellformasjon og kanskje med noe dybde med fjelltopper lengre bak. Vannstrømningene er ganske instense, men bare synlig i midten av elven. Studer bildene i mappen (gi beskjed om du mangler tilgang) og lag en plan på hvordan dette kan forbedres. Takk."
- Planner reviewed the four screenshots in `/tmp/foss-feature/` (close-up and distant views of the river head, the river mid-course with the specular blob, and the empty valley head): loose boulders with sky between them, a flat rock floating above the fall, ribbon starting in mid-air, hard white foam disc, bright streaks only in the centre of the river, sharp sun blob on the water, sky above the valley head.

## Risks and open questions

- **Cliff must read as one landform and hide the map edge:** the strip's ends must taper into the valley walls (terrain ≈ 12–24 m at z ≈ 200) and its shoulders (22–26 m) must exceed them; the notch must stay just wide enough for the 4.6 m ribbon so no sky shows behind the ribbon top. Builder confirms visually in headless Chrome from the walk limit at the river head and from both banks (summer and winter).
- **Distant ridges and fog:** at z ≈ 213–232 the ridges are 55–65 % fogged in summer and almost fully in autumn/winter (fog far 255/235), which reads as haze; if they vanish too much, pull them to z ≈ 212–224 rather than changing fog.
- **Specular tweak is a taste call (open question):** roughness 0.45 / metalness 0.05 softens the blob for the whole water plane in all warm seasons; if the user prefers the shiny water, drop step 2 and AC11 only.
- **Walk limit and colliders:** the cliff foot (z ≈ 197.5, colliders r ≈ 3.5) overlaps the circular walk limit by ≈ 1 m at the river head only; existing collider clearance in `characters.js` keeps land characters out. Not moved.
- **Flow strip width measurement:** scanning `terrainHeightAt` per segment is deterministic and cheap (≈ 96 × 20 samples once); the strip edge must stay over water so streaks never appear on the banks.
- **Mobile cost:** ≤ 20 extra low-poly draw calls (est. 13) and ≤ 4 small canvas textures; verified by the existing mobile smoke run.
- **Scroll direction:** unchanged from round 1 (source +z → outflow −z).
- Open question: should the ridge layers also be visible above the valley walls from far away (x ≈ ±150, z ≈ 0)? Planner assumes yes (they span x ± 150); no gameplay impact.

## Validation approach

- **Profile `static`** (`node verification/static.mjs`, action `use`): ES-module syntax for all `src/*.js`, manifest validation, Pages staging layout and `git diff --check`. Its hash changes because `verification/browser.mjs` is hashed → trust re-approval.
- **Profile `browser`** (`node verification/browser.mjs`, action `use`, extended in place; hash changes → trust re-approval). Revision 2 harness changes: `riverSourceFedFromRock` → cliff-vertex check (AC2); `riverMountainRocksSolid` → `riverMassifSolidAndGrounded` (every `source-mountain` mesh grounded and colliders present; collider row z ≥ 197) and the walk test over colliders with z > 190 (AC3); `riverOutflowHasNoRocks` text now says "no new collider" (AC4 unchanged in effect); `riverEndMeshBudget` limit 16 → 20 and traverse also `source-ridges`; new `riverBackdropLayers` + `riverMassifVertexColoured` (AC9); `riverFlowFollowsRiver` → compare strip half-width with the wetted half-width scanned via `world.heightAt` (0.6–1.0) plus `riverFlowLowContrast` opacity ≤ 0.4 (AC10); new `riverWaterHighlightSoft` after `applySeason(getSeason('summer'))` (AC11). Existing checks for AC1, AC4–AC6, AC8 and the mobile/console/canvas/overflow checks stay.
- Manual load check per AGENTS.md: `python3 -m http.server 8000 --bind 127.0.0.1` and headless Chrome `--dump-dom http://127.0.0.1:8000/`, with a visual look at the river head (from the walk limit and both banks), the mid-river flow and the water highlight in summer and winter; screenshots for the user go under `/tmp/opencode/`.
