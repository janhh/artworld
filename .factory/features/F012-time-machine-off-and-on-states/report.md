# Delivery report: F012

## Implementation

_Implementation recorded by orchestrator from builder report (builder's file tools were denied)._

- `src/time-machine.js`: explicit off/on state with `setOn`, `isOn`, `parts {ring, glow}`; off hides the glow, eases the ring to the nearest full turn then exactly 0 (flat) and stops the orb; on restores the previous look; eased transition of about 0.8 s inside `update()`.
- `src/main.js`: `setOn(false)` in `startGame()`; a single `setOn(true)` in `completeGame()` when the return-to-the-time-machine dialog appears; `updateProximity()` unchanged.
- `SPEC.md` section 7 item 8: one sentence. `verification/browser.mjs`: six new F012 checks plus a machine snapshot comparison; F010/F011 checks unchanged.

## Verification

_Builder-run, before trust (no profile has executed for F012)._

- `node --check` loop over `src/*.js` passed; `node --check` of `verification/browser.mjs` passed; `git diff --check` clean; headless load check passed with 0 app console errors (machineOffAtStart, machineOnWithDialog, machineOnAfterContinue, glow lit).
- `verify.py F012 static`: trust_required (content_changed), hash `3a320b07b0478fa4506e5c3aebc529107b8e0d9e2d59b8abf6f47f10dfde6989`.
- `verify.py F012 browser`: trust_required (content_changed), hash `55a89fe297efb9a7c146b8a82645f9b5a3260197e97a9cce6e92700723f6383e`.
- Screenshots `/tmp/opencode/f012-off.png` (flat horizontal ring, no glow at 0/10) and `f012-on.png` (tilted ring, orb and glow after Fortsett at 10/10).
- After user trust of `static` (sha256 3a320b07b0478fa4506e5c3aebc529107b8e0d9e2d59b8abf6f47f10dfde6989): `verify.py F012 static` passed 7/7. Hashed verification files unchanged before the run (browser.mjs cadb5ba2..., profiles.json 4a45f994...). `verify.py F012 browser`: trust_required (content_changed), hash 55a89fe297efb9a7c146b8a82645f9b5a3260197e97a9cce6e92700723f6383e, not executed.
- After user trust of `browser` (sha256 55a89fe297efb9a7c146b8a82645f9b5a3260197e97a9cce6e92700723f6383e): `verify.py F012 browser` passed (exit 0, 34.7 s): preview suite 20/20; desktop 1280x800 all PASS, 0 FAIL, including machineOffAtStart, machineOffAtTenFoundBeforeDialog, machineOnWhenDialogAppears, machineOffAfterRestart, machineOnAfterContinue, machineOffNextSeason and all F010/F011 checks; mobile 390x844 passed by exit code 0 with the runner truncating the per-check list, so mobile checks are not individually observable. Hashed verification files unchanged before the run (browser.mjs cadb5ba2..., profiles.json 4a45f994...).

## Review

PASS: no blocking findings. All 9 acceptance criteria implemented and exercised: off initialised before the first frame and set again in `startGame()` (no on-look flash), single idempotent activation in `completeGame()` when the dialog appears (also when deferred), none in `updateProximity()`; glow hidden by opacity 0 and visible=false; ring eases flat to the nearest full turn within about 0.36 s and restarts correctly on reactivation; switching off during the season transition does not disturb the fade/streak sequence; machine geometry, position, collider, trigger radius, HUD hint and dialog unchanged; SPEC.md one sentence; no new assets; six new harness checks and snapshot comparison are substantive; F010/F011 checks unchanged. Static 7/7 (sha256 3a320b07...) and browser (sha256 55a89fe2...) passed; screenshots show a flat ring with no glow when off and the previous look when on. Residual: mobile per-check list truncated in runner output (exit 0); reviewer did not rerun the profiles.

## Human decisions

_No decisions yet._

- 2026-12-31T08:13:35Z: Revision requested: Planen er god, men jeg tenker at tidsmaskinen kan aktiveres når dialogen om å vende tilbake til tidsmaskinen dukker opp.

- 2026-12-31T08:18:41Z: Plan approved.

- 2026-12-31T08:24:37Z: Verification profile static trusted at SHA-256 3a320b07b0478fa4506e5c3aebc529107b8e0d9e2d59b8abf6f47f10dfde6989.

- 2026-12-31T08:27:00Z: Verification profile browser trusted at SHA-256 55a89fe297efb9a7c146b8a82645f9b5a3260197e97a9cce6e92700723f6383e.

- 2026-12-31T08:32:00Z: Final delivery approved.
