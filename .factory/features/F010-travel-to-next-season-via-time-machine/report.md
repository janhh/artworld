# Delivery report: F010

## Implementation

Implemented by builder. New `src/time-machine.js` (primitive time machine with collider near spawn, camera-attached hyperspeed streaks). `src/main.js` adds the 10/10 + leave-radius trigger hysteresis, timed hyperspeed → fade → next season → fade-back transition with a 6 s deadline, HUD return hint, single green "Fortsett" dialog, menu reduced to "Start på nytt" (reset to 0/10 in the same season), and a `?verify=1`-gated `window.__artworld` test hook. `index.html` and `src/styles.css` carry the new elements, fade/hyperspeed layers and mobile layout. `SPEC.md` §7 updated. `verification/browser.mjs` extended with AC1–AC8 assertions, a 390×844 run, fade-end waits and bounded cleanup retry._

## Verification

Final content: `static` passed 7/7 at sha256 858f3d0eefb3dae89f3a3fb03025eba26109b796931d77d1e3f0edc908beca71; `browser` passed 58/58 (28 desktop, 30 mobile 390×844) at sha256 d5df4f8e800ca16ad0449879a8be8a9c96cee9bd8e6122c544b4a3de54b78bd4. Earlier runs failed only on harness timing/cleanup (fixed in browser.mjs, re-trusted by the user). No HTML/CSS validator installed; markup checked by load/console only. Details below._

## Review

PASS: no blocking findings. All 8 acceptance criteria are met (time machine + collider near spawn, 10/10 gate, single "Fortsett" button, menu only "Start på nytt" resetting to 0/10 in the same season, 10 m/6 m hysteresis with exactly one transition, 6 s deadline with input restored, mobile layout); `?verify=1` hook is inert in normal play. Non-blocking notes: AC7 failure path (character field rejection during transition) is only covered indirectly; fallback machine placement always uses spawn+6 m. Reviewer did not rerun shell checks; relied on trusted static/browser evidence._

## Human decisions

_Review of revision 1: PASS, no blocking findings. Terrain sampling under the 2.15 m footprint uses the project's heightAt with correct world coordinates; base is one continuous cylinder extended to terrainMin - 0.25 m with no gap; top height, collider, trigger radii and position unchanged; grounding attribute is verify-gated. Non-blocking: base is buried 0.25 m by design on flat ground; no automated slope assertion beyond the recorded grounding dump._

_No decisions yet._

- 2026-12-30T13:35:40Z: Plan approved.

## Verification evidence (builder)

- `for file in src/*.js; do node --input-type=module --check < "$file"; done`: passed.
- `node --input-type=module --check < verification/browser.mjs`: passed.
- `python3 -m http.server 8000 --bind 127.0.0.1` + headless Chrome `--dump-dom`: exit 0; `#btn-complete-restart` absent; `#transition-fade`, `#hyperspeed`, `#hud-time-machine` present; 0 console errors.
- `git diff --check`: passed.
- `python3 .factory/tools/verify.py F010 static` (before harness edit): passed, 7/7 checks, hash `b156c8741ea02df579824b496b9e316dfec16fb7740961083756a962b0a4ff44`.
- `python3 .factory/tools/verify.py F010 static` (final tree): `trust_required` (content_changed), profile `static`, sha256 `7b52642cd56306a85c1d129b1b17cd010785baff9c353f67999d28fade8f7a84`, command `["node", "verification/static.mjs"]`.
- `python3 .factory/tools/verify.py F010 browser`: `trust_required` (content_changed), profile `browser`, sha256 `cbbc8ffbe64fbe6b17e37cc71fe5668a082321ab45324f3554a8beae9f50b733`, command `["node", "verification/browser.mjs"]`.
- Not run: extended browser profile (desktop + 390x844); new hash needs human trust approval.

- 2026-12-30T13:52:05Z: Verification profile static trusted at SHA-256 7b52642cd56306a85c1d129b1b17cd010785baff9c353f67999d28fade8f7a84.

## Verification evidence (post-trust rerun)

- `python3 .factory/tools/verify.py F010 static`: passed, 7/7 checks, profile `static`, sha256 `7b52642cd56306a85c1d129b1b17cd010785baff9c353f67999d28fade8f7a84`, command `["node", "verification/static.mjs"]`.
- `python3 .factory/tools/verify.py F010 browser`: `trust_required` (content_changed), profile `browser`, sha256 `cbbc8ffbe64fbe6b17e37cc71fe5668a082321ab45324f3554a8beae9f50b733`, command `["node", "verification/browser.mjs"]`. Not retried; trust records untouched.

- 2026-12-30T13:53:26Z: Verification profile browser trusted at SHA-256 cbbc8ffbe64fbe6b17e37cc71fe5668a082321ab45324f3554a8beae9f50b733.

## Browser verification attempt (trusted hash cbbc8ffb...)

- `python3 .factory/tools/verify.py F010 browser`: failed 3 steps (desktop + mobile `fadeHiddenOrTransparent` checked before the 600 ms fade-back finished; mobile disposable profile removal raced Chrome flush).
- Fixed only `verification/browser.mjs`: wait for the fade end state and retry disposable-directory removal.
- New hashes after the fix: `static` trust_required `5013d796a95807e5af80360a166e40cdba927f78800de91b3d170a695ab19149`; `browser` trust_required `81f50b6e5b2da47fa86bfc17d3b890329e9ea3c11381caf6ad285284622fbcbb`. Not rerun pending trust.

- 2026-12-30T13:59:20Z: Verification profile static trusted at SHA-256 5013d796a95807e5af80360a166e40cdba927f78800de91b3d170a695ab19149.

- 2026-12-30T14:00:45Z: Verification profile browser trusted at SHA-256 81f50b6e5b2da47fa86bfc17d3b890329e9ea3c11381caf6ad285284622fbcbb.

## Cleanup fix round

- `verification/browser.mjs`: each disposable-directory removal attempt is wrapped in try/catch with a bounded 20 × 250 ms retry; `stopChrome`/`stopServer` remain awaited first.
- `node --input-type=module --check < verification/browser.mjs`: passed.
- `python3 .factory/tools/verify.py F010 static`: `trust_required` (content_changed), profile `static`, sha256 `858f3d0eefb3dae89f3a3fb03025eba26109b796931d77d1e3f0edc908beca71`, command `["node", "verification/static.mjs"]`. Stopped before browser per trust rule.

- 2026-12-30T14:03:13Z: Verification profile static trusted at SHA-256 858f3d0eefb3dae89f3a3fb03025eba26109b796931d77d1e3f0edc908beca71.

- 2026-12-30T15:59:29Z: Verification profile browser trusted at SHA-256 d5df4f8e800ca16ad0449879a8be8a9c96cee9bd8e6122c544b4a3de54b78bd4.

## Final verification (all passed)

- `python3 .factory/tools/verify.py F010 static`: passed, 7/7 checks, profile `static`, sha256 `858f3d0eefb3dae89f3a3fb03025eba26109b796931d77d1e3f0edc908beca71`, command `["node", "verification/static.mjs"]`.
- `python3 .factory/tools/verify.py F010 browser`: passed, 58/58 checks (28 desktop, 30 at 390×844 coarse pointer), profile `browser`, sha256 `d5df4f8e800ca16ad0449879a8be8a9c96cee9bd8e6122c544b4a3de54b78bd4`, command `["node", "verification/browser.mjs"]`.
- `git status --short`: only intended feature files plus this report directory; no disposable files in the repo.

- 2026-12-30T16:13:51Z: Revision requested: Etter en rask test-runde så ser det ut til at oppgaven er løst bra. Men tidsmaskinen er plassert i en skråning mot vannet. Det gjør at circa halve sokkelen under tidsmaskinen henger i luften. Det kan nok løses ved å feste tidsmaskinen lavere relatert til bakken (underlaget), samtidig som at sokkelen gjøres tilsvarende høyere. Dette bør gjøre sokkelen bedre plassert (rotfestet) i landskapet når tidsmaskinen står i en skråning.

## Revision 1 – pedestal grounded on slopes

- `src/time-machine.js`: samples terrain under the 2.15 m pedestal footprint (24 angles × 2 radii), keeps the group/top at spawn-side ground, and extends the base downward to `terrainMin - 0.25 m` so it is rooted on slopes.
- `src/main.js`: `?verify=1` now exposes the grounding numbers via `data-time-machine-grounding`.
- Grounding: groupY `3.1148`, terrainMin `2.5928`, terrainMax `3.5640`, pedestalBottomY `2.3428` (0.25 m below the lowest terrain), footprintRadius `2.15`.
- `for file in src/*.js; ... node --check`: passed. Headless `?verify=1` dump: 0 console errors. `git diff --check`: passed.
- `verify.py F010 static`: passed 7/7, sha256 `858f3d0eefb3dae89f3a3fb03025eba26109b796931d77d1e3f0edc908beca71`.
- `verify.py F010 browser`: first attempt failed only the unrelated preview regression suite (harness timeout); the immediate rerun passed 58/58 (desktop + 390×844), sha256 `d5df4f8e800ca16ad0449879a8be8a9c96cee9bd8e6122c544b4a3de54b78bd4`.

- 2026-12-30T16:22:11Z: Final delivery approved.
