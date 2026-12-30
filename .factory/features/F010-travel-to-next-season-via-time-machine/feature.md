# F010: Travel to next season via time machine

## Original request

Jeg ønsker en endring i måten spilleren går fra en sesong til en annen. Akkurat nå får spilleren beskjeden «Alle er funnet – gratulerer, du har funnet alle karakterene, trykk på start ny sesong for å oppdage nye karakterer». Når spilleren trykker på knappen merket med «start ny sesong», nullstilles spillet, men man befinner seg i en annen sesong.

Her er planen min, som jeg tror vil fungere bedre:

* Når spilleren spawner i verdenen, står det en tidsmaskin ved siden av spilleren som en fast installasjon i landskapet.
* Spilleren må utforske og finne alle de ti karakterene som er plassert ute i landskapet.
* Etter at spilleren har funnet den tiende og siste karakteren, skal dialogvinduet ikke lenger gi direkte tilgang til ny sesong. I stedet skal det bare være én knapp: en grønn «Fortsett»-knapp. Teksten i dialogvindu kan for eksempel være: «ALLE ER FUNNET! Gratulerer! Du har funnet alle karakterene. Finn veien tilbake til tidsmaskinen for å oppdage nye karakterer.»
* Spilleren må deretter vende tilbake til sin utgangsposisjon ved tidsmaskinen.
* Når spilleren kommer tilbake til tidsmaskinen, vil jeg ha en overgangsanimasjon – for eksempel stjerner som fyker raskt forbi og en sci-fi «hyperspeed»-effekt. Deretter fader bildet til svart mens ny sesong starter, og når den er lastet, fader det tilbake til normal visning slik at spilleren kan lete opp alle ti karakterene på nytt.
* Dette vil sannsynligvis påvirke menyen, der vi i dag har både «Start på nytt» og «Start ny sesong» når 10/10 karakterer er funnet. Menyen bør endres slik at den alltid kun viser «Start på nytt», uavhengig av om 10/10 karakterer er funnet. Hvis spilleren åpner menyen og velger «Start på nytt» mens det bare gjenstår å gå tilbake til tidsmaskinen, må spilleren finne alle ti karakterene på nytt før hen kan gå til tidsmaskinen og bytte sesong.

## Scope

- Fixed time machine installation next to the spawn point, built from existing Three.js primitives in the project style (cylinders, torus, cones, `flatShading`, additive sprite glow), registered as a collider in `world.obstacles`.
- Proximity trigger for the season transition: fires only when `state.field.foundCount >= state.field.total` (10/10) **and** the player enters `TIME_MACHINE_TRIGGER_RADIUS` (6 m) of the machine **after** having left it (hysteresis: player must be > 10 m away once since the 10th find before the trigger arms). Prevents accidental trigger at spawn, after "Fortsett", and after the new round spawns the player beside the machine.
- All-found dialog: single green `Fortsett` button (`btn primary`), example text; `#btn-complete-restart` removed from `index.html` and `main.js`.
- Menu: only `Start på nytt` (same season, 0/10, no season advance); the `Start ny sesong` label logic removed.
- Transition sequence: hyperspeed star streaks (camera-attached `THREE.LineSegments`/points) → fade to black (fixed overlay `#transition-fade`) → `startGame({ advanceSeason: true })` → fade back in. Controls disabled and input cleared during the sequence; a hard timeout (≤ 6 s) always restores control so input is never blocked permanently.
- Mobile: overlay is pure CSS; star field is camera-relative so it works at any aspect ratio; `uiBlockers` extended with the fade overlay.

## Out of scope

- Persisting found state across reloads; new character art, manifest changes or new seasons (next season = existing `nextSeason()` cycle).
- Sound effects, settings changes, new npm packages or build steps.
- Changes to `verification/*.mjs` or `verification/profiles.json` (see validation approach: existing profiles suffice).

## Acceptance criteria

1. **Time machine present near spawn.** After "Start eventyret" a named object group `time-machine` exists in the scene, within 4–8 m of `world.spawn` on terrain height, with a collider so the player cannot walk through it.
2. **No trigger below 10/10.** Walking into the trigger radius with < 10 found does nothing: no animation, no season change, no overlay.
3. **All-found dialog.** When the 10th character is found and the player leaves it, `#complete` shows the Norwegian text above and exactly one visible button `#btn-complete-continue` labelled "Fortsett" with class `primary` (green); `#btn-complete-restart` no longer exists anywhere in `index.html`.
4. **Menu always only "Start på nytt".** `#btn-restart` text is "Start på nytt" at 0/10 and at 10/10; `localStorage` season key is unchanged after clicking it.
5. **Reset semantics.** Clicking "Start på nytt" at 10/10 (before or after "Fortsett") starts a fresh round in the same season with HUD `0/10`, `celebrated` false and the trigger disarmed until 10/10 is found again.
6. **Return triggers transition once.** After "Fortsett" at 10/10 and walking back inside the trigger radius: a visible element `#transition-fade` (or `#hyperspeed`) gets a class such as `active` within 1 s, the sequence ends in `state.phase === 'playing'` with the next season name in `#hud-season-name`, HUD `0/10`, `#hud-total` 10 and `#transition-fade` hidden/transparent again.
7. **Transition never blocks input.** If `createCharacterField` rejects during the transition, the app returns to the start screen with an error status (existing behaviour) and `#transition-fade` is hidden; controls are re-enabled or the start button is enabled.
8. **Mobile layout.** At 390×844 viewport the complete dialog and fade overlay fill the viewport without overflow scrollbars; the single button is at least 44 px tall (existing `.btn` padding satisfies this).

## Implementation plan

1. **`src/time-machine.js` (new, ~150 lines)** – `createTimeMachine(scene, world)` returns `{ group, position, triggerRadius, update(elapsed, camera) }`. Built from `CylinderGeometry` base/booth, `TorusGeometry` ring, `ConeGeometry` antenna, `MeshStandardMaterial` flat shading, additive `Sprite` glow (reuse `makeGlowTexture`-style canvas texture). Pushes `{x, z, r: 2.2}` into `world.obstacles` and places itself at `spawn + (6, 0, 0)` rotated onto dry land (`terrainHeightAt`, check `riverDistance`). Exposes `startHyperspeed()`/`stopHyperspeed()` that create/dispose ~300 streak lines (`BufferGeometry`, `LineBasicMaterial`, additive) parented to `camera`.
2. **`src/main.js`** – import and create the machine after `createWorld`; add `state.transition = 'idle' | 'hyperspeed' | 'faded'` and `state.triggerArmed`; add `TIME_MACHINE_TRIGGER_RADIUS`/`TIME_MACHINE_ARM_DISTANCE` constants; new `checkTimeMachine()` called from `tick` after `updateProximity()`; `startTransition()` async function that runs the timed sequence (CSS transitions via class toggles and `setTimeout` promises, with a `Promise.race` deadline); pass `dom.transitionFade` into `controls.uiBlockers`; `startGame({ advanceSeason, keepField: false })` ends by removing the fade; remove `advanceSeason` logic from `btn-restart`; remove `btnCompleteRestart` handler and DOM ref; `updateHud` no longer rewrites `btn-restart` text.
3. **`index.html`** – remove `#btn-complete-restart`; change complete panel copy; add `<div id="transition-fade" class="transition-fade" aria-hidden="true"></div>` and `<div id="hyperspeed" class="hyperspeed hidden" aria-hidden="true"></div>` (CSS-only star layer fallback if WebGL streaks are not visible); add `<span id="hud-time-machine" class="hud-sub hud-remaining hidden">Gå tilbake til tidsmaskinen</span>` hint shown after "Fortsett".
4. **`src/styles.css`** – `.transition-fade` (fixed, inset 0, `background:#000`, `opacity:0`, `pointer-events:none`, `transition: opacity 600ms`, z-index above canvas below overlays), `.transition-fade.active`, `.hyperspeed` (repeating linear-gradient streak animation, `prefers-reduced-motion` fallback to instant fade), small-screen media query tweak for `#complete .panel` single button.
5. **`src/controls.js`** – no change expected; verify `uiBlockers` handles the fade overlay (it already iterates `uiBlockers`).
6. **`SPEC.md` §7 item 8** – one-line update to describe the time machine flow (documentation only).

## Risks and open questions

- **Headless verification of the full flow:** walking to 10 characters in headless Chrome is impractical. The browser harness needs a deterministic hook; proposed minimal, non-invasive approach: expose `window.__artworld = { state, startTransition, controls }` **only** when `location.search` contains `verify=1`, or have the harness mark `field.entities[*].discovered = true` through the same hook. Open question: is a debug hook acceptable, or should the builder instead drive discovery by teleporting `controls.position` to each `entity.group.position` via the hook (same requirement).
- **Trigger at spawn:** the player spawns ~6 m from the machine. Mitigated by the arming rule (must have been > 10 m away after the 10th find). Risk: a player who finds the 10th character *within* 10 m of the machine; `SPAWN_CLEAR_RADIUS = 32` already prevents characters there, so this cannot happen.
- **Pointer lock loss during transition:** `onLockLost` calls `openMenu()` only in `playing`; during `transition` phase it is ignored, and the sequence re-requests lock on completion like `startGame` already does.
- **Reduced motion / low-end mobile:** hyperspeed uses `requestAnimationFrame` only; CSS streak layer disabled under `prefers-reduced-motion`.
- **Open question (non-blocking):** should the time machine glow/pulse when 10/10 is reached to guide the player back? Not required; builder may add a simple emissive pulse if trivial.

## Validation approach

- **Profile `static`** (`node verification/static.mjs`, action `use`): covers ES-module syntax for all `src/*.js` (incl. new `time-machine.js`), manifest validation, Pages staging layout and `git diff --check`.
- **Profile `browser`** (`node verification/browser.mjs`, action `use`): the existing smoke harness must be **extended in place** (same hashed file, covered by the normal trust re-approval for the new hash) to assert, via a same-origin `?verify=1` hook:
  1. `time-machine` group exists near `world.spawn` after start (AC1).
  2. Walking/teleporting into the trigger radius at 0/10 changes nothing (AC2).
  3. Marking all 10 entities discovered and leaving the last one shows `#complete` with exactly one visible button labelled "Fortsett" and `btn-complete-restart` absent (AC3).
  4. `#btn-restart` reads "Start på nytt" at both 0/10 and 10/10; after clicking it at 10/10 HUD is `0/10` and the stored season is unchanged (AC4, AC5).
  5. After "Fortsett" at 10/10, teleporting inside the trigger radius marks `#transition-fade.active` (or hyperspeed) within 1 s, then within 8 s the HUD season name equals the next season, HUD `0/10`, fade no longer active, phase `playing` (AC6).
  6. `noPageErrors` and console-clean checks still pass (AC7 indirectly).
  A second Chrome run with `--window-size=390,844` and `(pointer: coarse)` emulation checks the single button is ≥ 44 px tall and the dialog fits the viewport (AC8).
- **Direct commands (per AGENTS.md, run by the builder):** `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`; `python3 -m http.server 8000 --bind 127.0.0.1` + `google-chrome --headless --disable-gpu --no-first-run --user-data-dir=/tmp/opencode/artworld-chrome --enable-logging=stderr --dump-dom http://127.0.0.1:8000/` to confirm `#btn-complete-restart` is gone and the new overlay elements exist.
- No HTML/CSS validator is installed in the repo; report HTML/CSS checks as not run unless one is added later.
