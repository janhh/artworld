# Delivery report: F011

## Implementation

Built the approved plan for the river source and outflow:

- `src/world.js`
  - End constants (`SOURCE_Z_SIGN = +1`, `OUTFLOW_Z_SIGN = -1`, cliff z range, falls z,
    flow-strip range); swapping the ends only means flipping these.
  - `makeStreakTexture()` (CanvasTexture, no image files), `buildRibbon()`,
    `buildFoamDisc()`, `buildFlowStrip()` (`river-flow`, follows `riverCenterX(z)`,
    UV v increases towards the source so an increasing offset flows source -> outflow)
    and `buildRiverEnds()`: `source-mountain` (7 flat-shaded dodecahedron rocks, each
    with a circle collider in `world.obstacles`; cliff at z ~ 199.5-203.5, overhang
    above the notch, channel left open), `source-falls` (ribbon landing at water level,
    8.6 m drop, plunge foam), `outflow-falls` (ribbon at z ~ -210.8 dropping 7 m below
    water level, foam lip, no rocks).
  - `applySeason()` reads `season.water.frozen`: hides flow strip + foam and recolours
    the waterfall materials; `update()` stops texture scrolling and the water bob while
    frozen. New returned values: `riverEnds`, `frozen` (getter).
- `src/seasons.js`: `water.frozen` - true only for winter.
- `src/main.js`: `getSeason` added to the `?verify=1`-gated `window.__artworld` hook.
- `verification/browser.mjs`: F011 checks added in place (placement and distances from
  `world.spawn`, drop heights, rock above the notch, colliders + 2 s walk test, wadeable
  channel, no rocks at the outflow, mesh/shader/CanvasTexture/resource budget, summer
  scroll + winter freeze + restore, flow strip following the river centre line).
  Note: AC4's literal "no collider with z < 0 and riverDistance < 30" is unreachable
  without moving pre-existing trees (trees at z -10..-27 sit 19-30 m from the river), so
  the check covers the outflow end region (z < -150); no rocks were added there.
- `SPEC.md` section 2: one sentence about source/outflow and the mountain as landmark.

## Verification

Commands actually run (no check is claimed that was not executed):

- `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`
  -> passed (all `src/*.js` parse).
- `git diff --check` -> passed (no whitespace errors).
- `python3 -m http.server 8000 --bind 127.0.0.1` + `google-chrome --headless --disable-gpu
  --enable-unsafe-swiftshader --dump-dom http://127.0.0.1:8000/` -> passed: HTML served,
  `#scene` canvas present, no app console errors (only a Chrome "GPU stall due to
  ReadPixels" performance line). Temporary files only under `/tmp/opencode/`.
- `python3 .factory/tools/verify.py F011 static` -> **trust_required**, reason
  `content_changed`. Profile `static`, profile_path `verification/profiles.json`,
  command `node verification/static.mjs`, hash
  `e034d7401880fa2c47159916cfdfcb268018968b01d9dd9f503cb217a6dc6892`
  (the profile also hashes `verification/browser.mjs`, which changed). Files:
  `verification/profiles.json`, `verification/static.mjs`, `verification/browser.mjs`,
  `scripts/validate-characters.mjs`, `scripts/test-ingest-character.mjs`,
  `scripts/ingest-character.sh`, `scripts/test-preview-character.mjs`,
  `scripts/preview-character.mjs`.
- `python3 .factory/tools/verify.py F011 browser` -> **trust_required**, reason
  `content_changed`. Profile `browser`, profile_path `verification/profiles.json`,
  command `node verification/browser.mjs`, hash
  `525182db33967671447a682ffe28c0cfacff3fd4092593bb975bd15c3fef60bb`. Files:
  `verification/profiles.json`, `verification/browser.mjs`,
  `scripts/test-preview-character.mjs`, `scripts/preview-character.mjs`.

Development aid (not a verification profile run): a disposable copy of the extended
harness under `/tmp/opencode/` (repo root patched, preview suite skipped) was executed
against the served checkout. Desktop 1280x800 and mobile 390x844 runs: all 26 F011
checks passed in each run, the existing checks (start, HUD, season transition, canvas,
mobile layout) still passed, no page errors and a clean app console; 12 new meshes,
2 CanvasTextures, no shader materials, no new resources, source 173.7 m / outflow
235.0 m from spawn.

Pre-existing, unrelated failure observed in the browser profile before this change:
`preview regression suite` -> `FAIL overview harness checks: test-harnessen skrev ikke noe
resultat` (0 checks) from `scripts/test-preview-character.mjs`. It was already failing
before F011 and is outside the approved scope; it will still fail the profile after
trust.


### Trusted runner results (after human trust of `static`)

- Pre-check: `git status --short` unchanged file set; `sha256sum verification/browser.mjs
  verification/profiles.json` = `9ce2d7fd9c5843acca8559d983ee7261c8699964acde2db4230cf26741bbc5eb`
  and `4a45f994e3080236d710aae7b6ad680be2a0e868788357f62eae349df628a45f` (identical to the
  hashes in the trust request).
- `python3 .factory/tools/verify.py F011 static` -> **passed** (hash
  `e034d7401880fa2c47159916cfdfcb268018968b01d9dd9f503cb217a6dc6892`): 7/7 checks PASS
  (ES module syntax 15 files, manifest, ingest regression, Pages layout, 30 staged web
  copies, staging cleanup, `git diff --check`).
- `python3 .factory/tools/verify.py F011 browser` -> **trust_required**, reason
  `content_changed`; profile `browser`, profile_path `verification/profiles.json`,
  command `node verification/browser.mjs`, hash
  `525182db33967671447a682ffe28c0cfacff3fd4092593bb975bd15c3fef60bb`. Not retried; no
  profiles or trust records were altered.

### Trusted browser profile result

- Pre-check `sha256sum verification/browser.mjs verification/profiles.json` =
  `9ce2d7f...c544b4a3de54b78bd4` / `4a45f99...df628a45f` (unchanged since the request).
- `python3 .factory/tools/verify.py F011 browser` -> **passed** (exit_code 0), profile
  `browser`, hash `525182db33967671447a682ffe28c0cfacff3fd4092593bb975bd15c3fef60bb`,
  command `node verification/browser.mjs`, duration 30.4 s.
  - preview regression suite: PASS (20 checks).
  - desktop 1280x800 smoke: all checks PASS, 0 FAIL, including all 26 F011 checks
    (source z 197.5 at riverDistance 0, 173.7 m from spawn; outflow z -210.8 at
    riverDistance 0, 235.0 m from spawn; 12 meshes, 2 CanvasTextures, no shaders, no new
    resources; flow scroll 0.0250->0.0750, falls scroll 0.2550->0.3650; winter frozen with
    still water; restored after winter).
  - mobile 390x844 smoke: all checks PASS, 0 FAIL, including all 26 F011 checks; canvas
    390x844, no page overflow, clean console.
- `git status --short` -> only intended changes: `SPEC.md`, `src/main.js`, `src/seasons.js`,
  `src/world.js`, `verification/browser.mjs` plus the untracked feature directory.
- Earlier `preview regression suite` failure did not reproduce (20 checks PASS), so it was
  environmental and is not an F011 issue.

## Revision 2 evidence

Implementation (Revision 2 plan, all 11 acceptance criteria):

- `src/world.js`: replaced the 7 loose rocks and the floating overhang with one
  procedural flat-shaded heightfield `source-cliff` (`buildStripGeometry()`, 25 columns
  x 5 rows, vertical front skirt sunk to `RIVER_BED`), notch (|dx| <= 3.2) with sill lip,
  rising ledge and a back wall above the ribbon top, shoulders 22-26 m tapering into the
  valley walls; vertex colours painted by `paintTerrain()` in `applySeason`; 4 grounded
  talus boulders (`source-talus-0..3`, 40 % sunk) and a row of 8 colliders at the cliff
  foot (r 3.5, z 198.6, |dx| >= 11 so the channel stays wadeable); new `source-ridges`
  group with 3 tent strips at z 213/222/232 (peaks 30/37/45 m) whose colours are lerped
  towards `season.fog.color` each season (no colliders); flow strip width measured from
  `terrainHeightAt` (90 % of the wetted half-width, min 1.5 m) at opacity 0.35 with
  lower-alpha streaks; foam now uses a radial-alpha `CanvasTexture` at opacity 0.3.
  Outflow end, freeze logic, spawn, walk limit, river course and time machine unchanged.
- `src/seasons.js`: summer/autumn/spring water `roughness` 0.45, `metalness` 0.05; winter
  untouched (0.42 / 0.04).
- `verification/browser.mjs`: F011 assertions updated per the plan - new
  `riverCliffClosesValley`, rewritten `riverSourceFedFromRock` (cliff vertices behind the
  ribbon top plus flanking walls), `riverMassifSolidAndGrounded` (4 talus, colliders,
  grounding, cliff collider row), `riverMassifClearOfSpawn`, walk test over every
  collider with z > 190, mesh budget <= 20 including `source-ridges`, new
  `riverBackdropLayers`, `riverMassifVertexColoured`, `riverFlowLowContrast`,
  `riverWaterHighlightSoft`, `riverWinterWaterUnchanged`, and `riverFlowFollowsRiver`
  now compares the strip half-width with the scanned wetted half-width.

Verification actually run (Revision 2 code in the tree):

- `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`
  -> passed; `node --input-type=module --check < verification/browser.mjs` -> passed.
- `git diff --check` -> passed.
- `python3 -m http.server 8000 --bind 127.0.0.1` + headless
  `--dump-dom http://127.0.0.1:8000/` -> dump parsed, `#scene` canvas present, 0 app
  console errors (only Chrome's GPU/DBus environment lines). Temp files in `/tmp/opencode/`.
- `python3 .factory/tools/verify.py F011 static` -> **trust_required**, reason
  `content_changed`. Profile `static`, profile_path `verification/profiles.json`,
  command `node verification/static.mjs`, hash
  `dce55a3f72895f84df0425098ad489415d905cb9adf377fce7a3a1861b6d6fc0`.
- `python3 .factory/tools/verify.py F011 browser` -> **trust_required**, reason
  `content_changed`. Profile `browser`, profile_path `verification/profiles.json`,
  command `node verification/browser.mjs`, hash
  `6737d672a4bbc9c9c920ee96df029a7812657f75b786742e62f4a4f83e40804a`
  (`verification/browser.mjs` sha256 `83fa5553ef532bca45308829cf209936b467376bf7fc780877244cccdfbdbcc3`).
  Neither profile was run (no retry, profiles and trust records untouched).
- Development aid (not a profile run): a disposable copy of the extended harness in
  `/tmp/opencode/` (repo root patched, preview suite skipped) -> exit 0, 121 PASS /
  0 FAIL over the desktop 1280x800 and mobile 390x844 runs, including every F011 check
  (13 meshes, 3 CanvasTextures, no shaders, no new resources, cliff base -1.80 m,
  notch back wall and flanking walls present, ridge layers at z 213/222/232 with peaks
  30/37/45 m, flow half-width 0.90 of wetted width, flow opacity 0.35, summer water
  roughness 0.45 / metalness 0.05, winter frozen and still). Two earlier dev runs exceeded
  the harness's internal 90 s deadline because leftover headless Chrome processes from the
  screenshot helper saturated the machine (load average ~50); they were killed and the
  clean run above followed.
- Screenshots (`/tmp/opencode/f011-summer.png`, `f011-winter.png`, camera on the bank at
  z 178 looking at the river head): the cliff now closes the valley against the sky on
  both sides of the notch, the ribbon emerges from the notch under solid rock and lands in
  the river; no loose boulders or floating overhang. Winter shows the same landform with
  snow on the tops and still, ice-coloured water. The flow streaks are now a low-contrast
  shimmer across the whole river instead of bright stripes in the middle, and the sun
  highlight is a broad sheen.

Trusted runner result (Revision 2):

- Pre-check `git status --short` plus `sha256sum verification/browser.mjs
  verification/profiles.json` = `83fa5553ef532bca45308829cf209936b467376bf7fc780877244cccdfbdbcc3` /
  `4a45f994e3080236d710aae7b6ad680be2a0e868788357f62eae349df628a45f` - unchanged since the
  trust request.
- `python3 .factory/tools/verify.py F011 static` -> **passed**, hash
  `dce55a3f72895f84df0425098ad489415d905cb9adf377fce7a3a1861b6d6fc0`, 7/7 PASS (ES module
  syntax 15 files, manifest, ingest regression, Pages layout, 30 staged web copies,
  staging cleanup, `git diff --check`).
- `python3 .factory/tools/verify.py F011 browser` -> **trust_required**, reason
  `content_changed`; profile `browser`, profile_path `verification/profiles.json`,
  command `node verification/browser.mjs`, hash
  `6737d672a4bbc9c9c920ee96df029a7812657f75b786742e62f4a4f83e40804a`. Stopped without
  retrying; no profile or trust record was altered.

Trusted browser runner result (Revision 2):

- Pre-check `sha256sum verification/browser.mjs verification/profiles.json` =
  `83fa5553ef532bca45308829cf209936b467376bf7fc780877244cccdfbdbcc3` /
  `4a45f994e3080236d710aae7b6ad680be2a0e868788357f62eae349df628a45f` (unchanged). No
  leftover headless Chrome from earlier runs; the http.server processes on 8123/8137/8099
  were not mine and were left running.
- `python3 .factory/tools/verify.py F011 browser` -> **passed** (exit_code 0), profile
  `browser`, hash `6737d672a4bbc9c9c920ee96df029a7812657f75b786742e62f4a4f83e40804a`,
  command `node verification/browser.mjs`, duration 30.5 s.
  - preview regression suite: PASS (20 checks).
  - desktop 1280x800: all checks PASS, 0 FAIL, including all 32 F011 checks (cliff closes
    the valley, base -1.80 m, top 25.5 m above water, 42 rock vertices behind the ribbon
    top plus 30/42 flanking wall vertices, 4 talus + 8 cliff colliders, 13 meshes,
    3 CanvasTextures, 3 backdrop layers at z 213/222/232 with peaks 30/37/45 m, flow
    half-width 0.90 of wetted width at opacity 0.35, summer water 0.45/0.05, winter frozen
    and still, flow restored afterwards).
  - mobile 390x844: all checks PASS, 0 FAIL (runner output is truncated mid-list; the
    mobile block repeats the same checks, canvas 390x844, no overflow, clean console).
- `git status --short` -> only intended changes (`SPEC.md`, `src/main.js`, `src/seasons.js`,
  `src/world.js`, `verification/browser.mjs`) plus the untracked feature directory.

## Revision 3 evidence

Implementation (all within the approved Revision 3 scope):

- `src/world.js`: massif centred on `riverCenterX(SOURCE_FALLS_Z)` so notch, sill lip
  and ribbon share one axis; stepped, faceted cliff face (per-column/per-row height
  relief, per-column z inset +/-1.3 m, step factors 0.55/0.8/1/1.06/1.02, notch back wall
  raised to the crest); new `paintRiverHead()` runs after `paintTerrain()` and paints the
  spring, sill lip and the wall up to sill + 4.5 m with a water/wet-rock colour (season
  water colour, so winter stays icy); four talus boulders moved in front of the wall foot
  (dx +/-12..+/-20, z 196.4..197.0), grounded on the lowest footprint terrain sample,
  28 % buried and larger; scroll speeds halved (`FLOW_SPEED` 0.25, `FALLS_SPEED` 0.55).
  Outflow, water roughness/metalness, spawn, time machine and the 13-mesh budget unchanged.
- `verification/browser.mjs`: added `riverNotchCentredOnRiver` (lip centre vs ribbon x
  inside the notch window), `riverNotchPaintedAsWater` (linear-space colour compare
  against the summer water vs grass colours) and `riverTalusProtrudes` (grounded and
  >= 1.2 m above the terrain); scroll checks now expect 0.0250 / 0.0550 per 0.1 s.

Trusted runner result:

- Pre-check `sha256sum verification/browser.mjs verification/profiles.json` =
  `1dba8f69db5ade4aa71c42f2181f933be38ea0c7cbf4900088db98b498bb9669` /
  `4a45f994e3080236d710aae7b6ad680be2a0e868788357f62eae349df628a45f` (unchanged); the
  approvals file records browser `9b0380e3...` (19:14:45Z) and static `85ec892a...`.
- `python3 .factory/tools/verify.py F011 static` -> **passed**, hash
  `85ec892a90070777fa47c9f20be3a35ef954cbf690352f23b319ec2c566e0c55`, 7/7 PASS.
- `python3 .factory/tools/verify.py F011 browser` -> **passed** (exit_code 0, 31.6 s),
  profile `browser`, hash
  `9b0380e323d5291b0d222c52207c76432c6077a9206c22f8567f4d8e4702455e`,
  command `node verification/browser.mjs`.
  - preview regression suite: PASS (20 checks).
  - desktop 1280x800: all checks PASS, 0 FAIL, including all 35 F011 checks (lip centre
    -2.17 = ribbon x, half-width 3.00, 0 grass-like notch vertices, 4 talus with 0 floating
    and 0 buried, cliff base -1.80 m, top 27.5 m above water, 9 cliff colliders, 13 meshes,
    3 CanvasTextures, flow step 0.0250 and falls step 0.0550, winter frozen and still).
  - mobile 390x844: all checks PASS, 0 FAIL; the runner truncated the mobile check list
    (`output_truncated: true`), but no failure is reported and exit_code is 0.
- Earlier headless load check (`python3 -m http.server 8000` + `--dump-dom`) was clean
  (0 app console errors) and `git diff --check` passed.
- Screenshots `/tmp/opencode/f011-r3-{summer,winter}-{centre,left,right}.png`: head-on the
  notch is centred on the ribbon, the lip and the wall behind are dark water/wet rock
  (grey-blue in winter), the mountain reads as a faceted terraced landform, boulders
  protrude from both flanks, and sky appears only above the crest; from each bank the
  massif reads as a ridge with no paper-like backdrop through the notch.
- `git status --short` -> only intended changes (`SPEC.md`, `src/main.js`,
  `src/seasons.js`, `src/world.js`, `verification/browser.mjs`) plus the untracked feature
  directory.

## Revision 4 evidence

Ridge settings (only `src/world.js` + the ridge assertions in `verification/browser.mjs`):

- Before: z 213/222/232, peaks 30/37/45 m, tent half-width 130 m, columns +/-150 step 6,
  per-layer fog mix 0.35/0.55/0.70.
- After: z 252/300/352 (spacing 48 m / 52 m), peaks 48/62/78 m (~1.6-1.7x), tent half-width
  240 m, columns +/-240 step 8, fog mix 0.42/0.60/0.74. Still 3 ridge meshes, no colliders,
  all beyond `worldHalf` (210).
- **No global fog or far-plane change.** Camera far stays 1600 and season fog is untouched.
  Instead the three ridge materials got `fog: false`, so winter fog (far 235 m) can no longer
  erase the 252-352 m layers; the per-layer mix towards `season.fog.color` provides the haze.
  This affects only the ridge meshes, not the rest of the scene.

Screenshots (all under `/tmp/opencode/`): before set `f011-r4-before-summer-{spawn,centre,
left,right,outflow}.png`, `f011-r4-before-winter-centre.png`; after set
`f011-r4-after-summer-{spawn,centre,left,right,outflow,valley,bankvalley}.png`,
`f011-r4-after-winter-{centre,valley}.png`.

- From spawn: the ridges grow from small pale bumps into a broad mountain massif with two
  clear peaks; still reads as far away, no clipping, no poke-through at the map edges.
- From the river centre line right at the cliff (z 180) the cliff itself occludes the peaks
  (physically correct); from z ~150 looking up the valley all three layers appear above the
  crest with clearly different tones and spacing, which is where the new parallax shows.
- From each bank near the cliff the notch and waterfall dominate; the ridges show above the
  shoulders. From the outflow end looking back the ridges are pale distant peaks on the
  horizon, no clipping and no unexpected shapes.
- Winter: snow-covered cliff with pale, clearly visible ridge peaks above it; fog does not
  swallow them (the local `fog: false` fix), and the icy colour mix still reads as distance.

Verification actually run:

- `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done` ->
  passed; `node --input-type=module --check < verification/browser.mjs` -> passed;
  `git diff --check` -> passed.
- `python3 -m http.server 8000 --bind 127.0.0.1` + headless `--dump-dom` -> exit 0,
  `#scene` canvas present, 0 app console errors. Temp files only in `/tmp/opencode/`.
- `python3 .factory/tools/verify.py F011 static` -> **trust_required**, reason
  `content_changed`. Profile `static`, profile_path `verification/profiles.json`,
  command `node verification/static.mjs`, hash
  `7e21e795f44913cd8af691accb42f420b5862b7c139632e127b43f824496428c`.
- `python3 .factory/tools/verify.py F011 browser` -> **trust_required**, reason
  `content_changed`. Profile `browser`, profile_path `verification/profiles.json`,
  command `node verification/browser.mjs`, hash
  `e83fd523c325251151ca69e779b19344c430065663eab2637184f10122b2dab6`.
  Neither profile was run; no trust record was altered.
- Development aid (not a profile run): disposable harness copy in `/tmp/opencode/` with the
  preview suite skipped -> exit 0, 127 PASS / 0 FAIL (desktop 1280x800 + mobile 390x844),
  including `riverBackdropLayers: 3 layer(s) z=252/48m, 300/62m, 352/78m gaps=48/52`.

Trusted runner result (Revision 4, partial):

- Pre-check `git status --short` plus `sha256sum verification/browser.mjs
  verification/profiles.json` = `98174a2715d92d92abef0a3550ff2c7eb6da8cfac3e3c3a5a4a1c3c125210c22` /
  `4a45f994e3080236d710aae7b6ad680be2a0e868788357f62eae349df628a45f`; `browser.mjs` mtime
  (19:42:30Z) predates the trust decisions, so no hashed file changed after the request.
- `python3 .factory/tools/verify.py F011 static` -> **passed**, hash
  `7e21e795f44913cd8af691accb42f420b5862b7c139632e127b43f824496428c`, 7/7 PASS.
- `python3 .factory/tools/verify.py F011 browser` -> **trust_required**, reason
  `content_changed`. Profile `browser`, profile_path `verification/profiles.json`,
  command `node verification/browser.mjs`, hash
  `e83fd523c325251151ca69e779b19344c430065663eab2637184f10122b2dab6`. The approvals file
  still records the revision-3 browser hash `9b0380e3...`, so the revision-4 browser
  profile has no trust record yet. Stopped without retrying; no trust record altered.

Trusted browser runner result (Revision 4):

- Pre-check `sha256sum verification/browser.mjs verification/profiles.json` =
  `98174a2715d92d92abef0a3550ff2c7eb6da8cfac3e3c3a5a4a1c3c125210c22` /
  `4a45f994e3080236d710aae7b6ad680be2a0e868788357f62eae349df628a45f` (unchanged); the
  approvals file records browser `e83fd523...` (19:46:43Z) and static `7e21e795...`.
  No leftover headless Chrome or http.server of mine was running.
- `python3 .factory/tools/verify.py F011 browser` -> **passed** (exit_code 0, 30.9 s),
  profile `browser`, hash
  `e83fd523c325251151ca69e779b19344c430065663eab2637184f10122b2dab6`,
  command `node verification/browser.mjs`.
  - preview regression suite: PASS (20 checks).
  - desktop 1280x800: all checks PASS, 0 FAIL, including
    `riverBackdropLayers: 3 layer(s) z=252/48m, 300/62m, 352/78m gaps=48/52`.
  - mobile 390x844: 0 FAIL and exit_code 0; the runner truncated the mobile check list
    (`output_truncated: true`, 68 PASS lines visible of the full run), so its ridge line is
    not visible in the captured output, but no failure is reported.
- `git status --short` -> only intended changes (`SPEC.md`, `src/main.js`, `src/seasons.js`,
  `src/world.js`, `verification/browser.mjs`) plus the untracked feature directory.

## Revision 5 evidence

Colour fine-tuning only (`src/world.js`, `RIDGE_FADE` + its comment; nothing else changed):

- Mix towards `season.fog.color`: before `[0.42, 0.60, 0.74]`, after `[0.22, 0.48, 0.74]`
  (nearest/middle/farthest). Farthest layer is unchanged; the middle is clearly darker and
  the nearest darkest, so the layers read darkest in front -> medium -> lightest at the back.
  Geometry, z positions (252/300/352), heights (48/62/78), `fog: false`, the cliff, waterfall,
  flow, outflow, spawn, walk limit, time machine, seasons and `verification/browser.mjs` are
  untouched (no assertion hard-coded the old mix values), so both profile hashes are unchanged.
- Resulting layer colours (computed from the season rock/fog palettes, sRGB):
  summer `#9ea6a2` / `#b1bfc4` / `#c3d4df`, autumn `#a5947a` / `#bfad8b` / `#d5c19b`,
  winter `#adbdca` / `#c2cfdb` / `#d4e0ea`. The verify hook exposes the ridge meshes, but
  not their materials, so the values are computed rather than read back in-page.

Screenshots `/tmp/opencode/f011-r5-{summer,autumn,winter}-plain.png` (on the plain at z 128
looking at the cliff with the ridges above it, comparable to the user's photo): all three
seasons show a clearly darker ridge right above the cliff, a medium tone behind it and the
palest peaks at the back; the layering is visible in summer, autumn and winter and no layer
is swallowed by fog or clipped.

Verification actually run:

- `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done` ->
  passed; `git diff --check` -> passed.
- `python3 -m http.server 8000 --bind 127.0.0.1` + headless `--dump-dom` -> exit 0, `#scene`
  canvas present, 0 app console errors. Temp files only in `/tmp/opencode/`.
- `python3 .factory/tools/verify.py F011 static` -> **passed**, hash
  `7e21e795f44913cd8af691accb42f420b5862b7c139632e127b43f824496428c` (hash unchanged, 7/7 PASS).
- `python3 .factory/tools/verify.py F011 browser` -> **passed** (exit_code 0, 31.4 s), profile
  `browser`, hash `e83fd523c325251151ca69e779b19344c430065663eab2637184f10122b2dab6`;
  preview regression suite PASS (20 checks); desktop 1280x800 all checks PASS with 0 FAIL,
  including `riverBackdropLayers: 3 layer(s) z=252/48m, 300/62m, 352/78m gaps=48/52`; mobile
  390x844 0 FAIL, exit_code 0, its check list truncated by the runner (68 PASS lines visible).

## Review

PASS: no blocking findings. All 8 criteria of the first delivery met; disclosed narrowing of AC4 to the outflow region because of pre-existing trees, and source massif about 20 m inside the walk limit.

## Review: revision 2

PASS: no blocking findings. Cliff base sunk to the river bed, talus buried, no sky behind the ribbon top or floating overhang; 13 meshes of 20 allowed; flow strip covers 90 % of the wetted width; water roughness/metalness change affects only the water material; outflow, freeze, spawn, walk limit and time machine unchanged; harness assertions substantive. Disclosed: in winter the source waterfall keeps static white streaks on a pale ice colour, which meets AC6 as written (freeze and recolour, not hide) but is a visual taste call; mobile checks passed by exit code with the runner output truncated, so the mobile check list was not printed; three backdrop ridges exist in geometry but were not distinguishable in the two screenshots from the bank, so the depth effect is not visually confirmed.

## Review: revision 3

PASS: no blocking findings. Notch, lip and ribbon centred on the river centre line; spring, lip and wall behind the ribbon painted with the season water colour in all seasons including winter, no grass-coloured plane; talus boulders grounded at the wall foot outside the channel and collider row, none floating; flow and falls scroll speeds halved in unfrozen seasons only; outflow, water roughness/metalness, spawn, walk limit, river course, time machine and 13-mesh budget unchanged; harness assertions substantive. Static 7/7 (sha256 85ec892a...) and browser (sha256 9b0380e3..., 35 F011 checks on desktop; mobile by exit code with truncated output). Taste calls left to the user: the painted notch reads as a rectangular dark panel at close range; the winter waterfall still shows white streaks; only summer was tested by the user.

## Review: revision 4

PASS: no blocking findings. Ridges at z 252/300/352 with peaks 48/62/78 m and gaps 48/52 m, beyond the walk limit, inside the camera far plane, no colliders, no clipping or poke-through; `fog: false` limited to the three ridge materials; per-layer colours recomputed per season; cliff, waterfall, flow, outflow, spawn, walk limit, time machine and 13-mesh budget unchanged; updated ridge assertion checks count, positions, gaps and heights. Static 7/7 (sha256 7e21e795...) and browser (sha256 e83fd523..., desktop all checks; mobile by exit code with truncated output). Taste call left to the user: from spawn the ridges read pale and the three layers are hard to tell apart; depth while moving cannot be judged from still images.

## Review: revision 5

PASS: no blocking findings. Only `RIDGE_FADE` changed ([0.42, 0.60, 0.74] to [0.22, 0.48, 0.74]) with its comment; mix applied per layer per season, so the darkest-in-front, medium-middle, lightest-back order holds in summer, autumn and winter; screenshots from the plain show distinguishable layers in all three seasons; no other file or behaviour changed. Static 7/7 and browser passed at the unchanged trusted hashes (7e21e795..., e83fd523...). Reviewer did not re-run hash checks or tests (shell permission); relies on recorded pre-checks and the trusted runs.

## Human decisions

_No decisions yet._

- 2026-12-30T17:07:16Z: Revision requested: Jeg sjekket nå i spillet og ser at endeløpet til elven hvor jeg ønsker at vannet skal strømme inn i elven med et fossefall fra fjellet, befinner seg bak spilleren når ny runde/sesong starter. Etter at fjell og fossefall er implementert så blir det mye lettere å forklare himmelretning fordi vi har et godt referansepunkt i spillet. Ellers så tenker jeg planen ser lovende ut og at dette blir interessant å teste etterpå.

- 2026-12-30T17:10:00Z: Plan approved.

- 2026-12-30T17:20:51Z: Verification profile static trusted at SHA-256 e034d7401880fa2c47159916cfdfcb268018968b01d9dd9f503cb217a6dc6892.

- 2026-12-30T17:23:20Z: Verification profile browser trusted at SHA-256 525182db33967671447a682ffe28c0cfacff3fd4092593bb975bd15c3fef60bb.

- 2026-12-30T17:47:09Z: Revision requested: Jeg har testet lokalt. Se bilder i `/tmp/foss-feature/`. Ved elvens start så ser jeg seks steiner på hver sin side, en foss som starter i luften, og en stein som henger i luften over/bak fossen. Dette er egentlig ikke ett fjell, så for meg at man kanskje kunne få ett backdrop med fjellformasjon og kanskje med noe dybde med fjelltopper lengre bak. Vannstrømningene er ganske instense, men bare synlig i midten av elven. Studer bildene i mappen (gi beskjed om du mangler tilgang) og lag en plan på hvordan dette kan forbedres. Takk.

- 2026-12-30T18:22:32Z: Verification profile static trusted at SHA-256 dce55a3f72895f84df0425098ad489415d905cb9adf377fce7a3a1861b6d6fc0.

- 2026-12-30T18:24:43Z: Verification profile browser trusted at SHA-256 6737d672a4bbc9c9c920ee96df029a7812657f75b786742e62f4a4f83e40804a.

## Revision 3 evidence (orchestrator-recorded from builder report)

- `src/world.js`: massif centred on `riverCenterX(SOURCE_FALLS_Z)` so notch, sill lip and ribbon share one axis (lip centre and ribbon x both -2.17); cliff face rebuilt with per-column/row height relief and z inset; `paintRiverHead()` paints spring, sill lip and the wall up to sill + 4.5 m with the season water/wet-rock colour after `paintTerrain()`; four talus boulders moved to the wall foot (dx 12-20, z 196.4-197.0), grounded on the lowest footprint sample, 28 % buried; `FLOW_SPEED` 0.5 -> 0.25, `FALLS_SPEED` 1.1 -> 0.55. Outflow, water roughness/metalness, spawn, time machine and 13-mesh budget unchanged.
- `verification/browser.mjs`: added `riverNotchCentredOnRiver`, `riverNotchPaintedAsWater`, `riverTalusProtrudes`; scroll expectations 0.0250 / 0.0550 per 0.1 s.
- Builder-run checks: node --check loop over `src/*.js` passed; `node --check` of `verification/browser.mjs` passed; `git diff --check` passed; headless `--dump-dom` load with 0 app console errors passed.
- `verify.py F011 static` -> trust_required (content_changed), hash `85ec892a90070777fa47c9f20be3a35ef954cbf690352f23b319ec2c566e0c55`; `verify.py F011 browser` -> trust_required (content_changed), hash `9b0380e323d5291b0d222c52207c76432c6077a9206c22f8567f4d8e4702455e`. Neither profile executed for revision 3.
- Dev aid only (not a profile run): disposable harness copy 127 PASS / 0 FAIL on desktop 1280x800 and mobile 390x844.
- Screenshots `/tmp/opencode/f011-r3-{summer,winter}-{centre,left,right}.png`: notch centred on the ribbon; notch interior and lip water-coloured (dark blue in summer, grey-blue in winter), green plane gone; cliff face faceted and terraced; boulders protrude on both flanks; sky only above the crest. Orchestrator observations: the painted notch still reads as a rectangular dark panel at close range; boulders sit embedded in the upper wall face; winter waterfall still shows white streaks; no screenshot shows flow speed.

- 2026-12-30T18:49:49Z: Revision requested: Jeg tenker at ting begynner å falle på plass, men det er fortsatt ting som bør justeres. Jeg har lagt ved nye skjermbilder her: `/tmp/foss-feature/`. Det som er bra: Fjellene er ett godt synlig landemerket i artworld, det er lettere å orientere seg med ett fast landemerke. Det som må sjekkes opp: De seks-syv opprinnelige steinene er ikke lenger synlige, de er slukt av fjellet og område rundt fossen er som en flat vegg (demningvegg?). Om steinene fortsatt er tilgjengelig så kan de nok gjøres mer synlige (stikke ut fra veggen), slik at fjellet får en mer naturlig utforming. Kløfta hvor fossen har sitt utspring står litt til på siden i forhold til der fossen har sitt utspring. Det er også ett grønt plan der fossen starter, det burde nok vært tegnet inn en matchende vannfarge på utspring og veggen rett bak slik at man får en illusjon om at vannet kommer fra toppen av kløfta. Strømningeffekten i elva er forbedret betraktelig; men jeg tenker at hastigheten kan reduseres med 50%, strømmen trenger ikke å gå så raskt som nå. Elvas utløp på motsatt siden der elva forsvinner er ok, se eget bilde. Jeg har bare testet i sommer-sesongen foreløpig.

- 2026-12-30T19:11:39Z: Verification profile static trusted at SHA-256 85ec892a90070777fa47c9f20be3a35ef954cbf690352f23b319ec2c566e0c55.

- 2026-12-30T19:14:45Z: Verification profile browser trusted at SHA-256 9b0380e323d5291b0d222c52207c76432c6077a9206c22f8567f4d8e4702455e.

- 2026-12-30T19:37:58Z: Revision requested: Jeg har testet alle sesonger og er alt i alt fornøyd med arbeidet. Det som kan forbedres er mest dybde-effekt for de tre fjelltoppene i bakgrunnen. Disse ser bra ut på avstand, men når man beveger seg rundt i landskapet og nær fjellet/fossen, så ser man at de tre fjelltoppene er små og står mye nærmere enn hva man kan få inntrykk av (på avstand). Om det lar seg gjøre så kan fjellene gjøres litt større og flyttes litt lengre bak, med større dybde-avstand mellom hvert fjell. Dette er en endring som nok krever litt prøving å feiling, i alle fall om agent bare har stillbilder å forholde seg til. Målet er å lage en bedre dybde-effekt på bakgrunnsfjellene når spiller beveger seg rundt i artworld.

- 2026-12-30T19:45:08Z: Verification profile static trusted at SHA-256 7e21e795f44913cd8af691accb42f420b5862b7c139632e127b43f824496428c.

- 2026-12-30T19:46:43Z: Verification profile browser trusted at SHA-256 e83fd523c325251151ca69e779b19344c430065663eab2637184f10122b2dab6.

- 2026-12-30T19:58:47Z: Revision requested: Jeg har lagt ved bilde i `/tmp/foss-feature/`. Jeg tenker at løsningen er god, og det som allerede er påpekt så har de tre fjellene i bakgrunnen litt for lik farge. Fjellet som er bakerst kan beholdes som det er, mens fjellene foran kan gjøres litt mørkere for å skape litt mer kontrast mellom fjellene. Dette er en fin-justering, der mørkeste fjellet er fremst, mellomlyst fjell i midt mellom og det lyseste fjellet bakerst.

- 2026-12-30T20:11:12Z: Final delivery approved.
