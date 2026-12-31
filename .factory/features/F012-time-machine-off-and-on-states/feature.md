# F012: Time machine off and on states

## Original request

Tidsmaskinen ([Image 1] ) har ett fint bakgrunnslys (eller glow) og en ring som beveger seg rundt. Dette fungerer bra for en tidsmaskin som er aktiv og klar til å ta spilleren med på en tidsreise. Jeg ønsker at tidsmaskinen skal ha to statuser, av og på. Når spilleren starter en ny sesong eller starter på nytt så skal tidsmaskinen være av. En indikator på at tidsmaskinen er av kan være at ringen ikke spinner (f.eks. ligger vannrett) og at tidsmaskinen ikke har glow. Når spiller har funnet alle karakterene så aktiveres tidsmaskinen og spilleren kan finne veien tilbake til tidsmaskinen for å reise til neste sesong.

(The screenshot shows the current "on" look: a bright glow sprite, a tilted spinning blue ring and a cone on top.)

Revision 1 (user feedback): the machine switches on when the "return to the time machine" dialog appears, not at the moment of the 10th discovery.

## Scope

- Two explicit visual states for the time machine, `off` and `on`, owned by `src/time-machine.js`.
  - **Off:** glow sprite hidden (opacity 0, `visible = false` once settled), ring lying flat and not spinning (`ring.rotation.y` eased to the nearest full turn, then held at exactly `0`), orb scale 1 (no pulse). Same geometry, position, collider and materials otherwise.
  - **On:** the current look, unchanged (pulsing additive glow, ring spinning/tilting, orb pulse).
- State exposure: `timeMachine.isOn` (boolean getter) and `timeMachine.setOn(boolean)` (idempotent) on the object returned by `createTimeMachine`; `timeMachine.parts = { ring, glow }` for inspection. Reached by the existing `?verify=1` hook via `window.__artworld.timeMachine` (no hook change needed).
- Transition: a short ease of about 0.8 s (hard limit 1 s) driven inside `timeMachine.update()` from the elapsed delta, so the glow fades in/out and the ring tilts up from flat / settles flat instead of snapping. `isOn` flips immediately; the visuals follow within the budget (`timeMachine.update` runs in every phase, so the ease completes while the dialog is open). Ring angle accumulates from flat at activation instead of using `elapsed * 0.8`, so the ring visibly rises from flat when the machine activates.
- Switch points in `src/main.js` (exactly two):
  - `setOn(false)` in `startGame()` next to `state.triggerArmed = false` (new game, menu "Start på nytt", new season after the transition).
  - `setOn(true)` in `completeGame()`, right where the completion dialog (`dom.complete`) is shown. `completeGame()` is the single activation point; it already guards with `state.celebrated`, so the call is idempotent and covers every path that completes a round (deferred dialog after leaving the last character, and the harness shortcut).
  - No change to `updateProximity()` / `checkDiscoveries()`: the 10th find itself does not touch the machine.

## Out of scope

- Trigger arming/hysteresis (`checkTimeMachine`), the deferred-dialog logic (`pendingCompletion`, `hasLeftCompletingCharacter`), transition timings, HUD "Gå tilbake til tidsmaskinen" hint, completion dialog copy/buttons, hyperspeed streaks — behaviour unchanged.
- New assets, textures, shaders, loaded resources, imports or CSS; changes to index.html, characters.js, seasons.js, world.js.
- Dimming emissive trim/core colours, sounds, HUD state text for the off state.

## Acceptance criteria

1. After a new game starts (0/10, playing) the machine is off: `isOn === false`, `parts.glow.visible === false` with `material.opacity === 0`, `parts.ring.rotation.y === 0` and that angle does not change over two samples ≥ 400 ms apart.
2. Position, `group.name`, collider entry and `triggerRadius` (6) are identical in both states and across restart/season change; no new obstacle is added.
3. The machine is still off right after the 10th find (10/10, completion dialog not yet shown): `isOn === false`, `parts.glow.visible === false`, `ring.rotation.y === 0`. When the "return to the time machine" dialog appears (`completeGame`, phase `complete`) `isOn === true` immediately, and within 1 s the glow is visible with `material.opacity > 0.2` and `ring.rotation.y` changes between two samples 400 ms apart.
4. In the on state the look matches today's: glow opacity oscillates in roughly 0.47–0.83 and the ring keeps spinning while the dialog is open and while playing.
5. Menu "Start på nytt" at 10/10 → same season, 0/10, machine off again (criterion 1 holds).
6. After "Fortsett" (HUD hint visible) the machine is still on; after the season transition completes (new season, 0/10, fade finished) the machine is off in the new season (criterion 1 holds) and the HUD hint is hidden.
7. Existing F010 checks pass unchanged: `noTriggerBelowTen`, `restartDisarmsTrigger`, `menuRestartStaysInSeason`, dialog checks, `transitionStarts`, `transitionCompletesNextSeason`, `fadeHiddenOrTransparent`.
8. Desktop (1280×800) and mobile (390×844) runs: no page errors, console errors, failed resources or new network entries.
9. Plain Three.js only; English code comments; no new files beyond the edited sources.

## Implementation plan

1. `src/time-machine.js`: keep `ring.rotation.x = Math.PI / 2`; add `ringAngle`, `visualMix`/`isOn` state, `setOn(on)`, `isOn` getter, `parts`; in `update(elapsed, camera)` compute `dt` from `elapsed` once (reuse for streaks), ease `visualMix` to target (≈ 0.8 s), set `glow.visible = mix > 0.01` and `glowMaterial.opacity = mix * pulse`, `orb.scale` pulse scaled by mix, accumulate `ringAngle += dt * 0.8 * mix` when on and ease to the nearest multiple of `2π` (then exactly 0) when off; assign `ring.rotation.y = ringAngle`.
2. `src/main.js` `startGame()`: `timeMachine?.setOn(false)` beside `state.triggerArmed = false`.
3. `src/main.js` `completeGame()`: add `timeMachine?.setOn(true)` after the `celebrated` guard, beside `dom.complete.classList.remove('hidden')`. No edit to `updateProximity()`.
4. `SPEC.md` §7 item 8: add one sentence stating the machine is off (no glow, flat ring) until all 10 characters are found and the return-to-time-machine dialog appears.
5. `verification/browser.mjs` (desktop and mobile share the block; no new helper — the existing `markAllFound` is used): capture `tm.position`/collider at start; add `machineOffAtStart` (criterion 1) using the existing 600 ms `noTriggerBelowTen` wait; after the first `markAllFound` (player still beside the first character, dialog deferred, `complete` hidden) add `machineOffAtTenFoundBeforeDialog` (criterion 3, first half); after `completeDialogShown` add `machineOnWhenDialogAppears` (criterion 3, second half, 1 s budget) with `complete` visible; add `machineOffAfterRestart` after `restartDisarmsTrigger` (criteria 2, 5); keep `machineOnAfterContinue` after the "Fortsett" click (criterion 6); add `machineOffNextSeason` after `fadeHiddenOrTransparent` (criteria 2, 6). Keep every existing check and the F011 block.

## Risks and open questions

- Ring flatness is only at `rotation.y ≡ 0 (mod 2π)`; the off state must normalise to exactly `0` when settled, otherwise the harness flatness check is brittle.
- `machineOffAtTenFoundBeforeDialog` depends on the existing deferred-dialog behaviour: at `firstEntity + 2` the player is inside `HIDE_RADIUS` (18) so the dialog waits. If the dialog ever shows immediately, the check fails with the phase in its detail rather than passing silently.
- The on-ease starts while the dialog is open (controls disabled, pointer lock released). `timeMachine.update` still runs in the `complete` phase, so the 1 s visual budget is met without extra waits; the harness waits are bounded so the 90 s smoke deadline is not threatened.
- Glow uses additive blending with `depthWrite: false`; hiding must use both `opacity` and `visible` so a zero-opacity sprite is not still drawn.
- `verification/browser.mjs` changes, so both the `static` and `browser` profile hashes change and need trust re-approval before the builder can run them.
- No blocking open questions. Activation point is settled by the revision-1 feedback.

## Validation approach

- Syntax (builder, direct command, from AGENTS.md): `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`.
- Profile `static` (`node verification/static.mjs`, action `use`): ES-module syntax, manifest validation, Pages staging layout, `git diff --check`. `verification/browser.mjs` is in its inventory → its hash changes → trust re-approval needed.
- Profile `browser` (`node verification/browser.mjs`, action `use`, extended in place; hash changes → trust re-approval): must assert `machineOffAtStart`, `machineOffAtTenFoundBeforeDialog`, `machineOnWhenDialogAppears`, `machineOffAfterRestart`, `machineOnAfterContinue`, `machineOffNextSeason` plus the unchanged F010 checks (criterion 7), console/page-error and resource-list cleanliness in both runs (criterion 8).
- Manual spot check in headless Chrome at `./index.html?verify=1`: before/after screenshots of the machine off and on, desktop and a 390×844 viewport.
