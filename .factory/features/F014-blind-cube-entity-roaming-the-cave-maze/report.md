# Delivery report: F014

## Implementation

- New `src/cave-die.js`: 1.8 m crystal-material die (same recipe as the glowing crystals, colour 7fd8ff), 21 dark pips with opposite faces summing to 7, rest/tumble state machine over maze links, blind random walk, BFS retreat from the entrance, `touches()` / `isSafeZone()`.
- `src/cave.js`: creates the die (seed `0xd1ce5eed`), adds it to the cave group, resets it on `enter()`, steps it in `update(elapsed, dt)`, exposes `die`.
- `src/main.js`: passes `dt` to `cave.update`; `checkCaveDie()` in the in-cave branch of `updateProximity()` resets the player to the cave spawn with pointer-lock re-request and a Norwegian toast.
- `SPEC.md`: one section 9 bullet describing the die.
- `verification/browser.mjs`: seven `caveDie*` checks added to the shared F013 cave block (desktop and mobile).

## Verification

- `node --input-type=module --check` over all `src/*.js`, `node --check verification/browser.mjs`, `git diff --check`: passed.
- `static` profile, sha256 `29749fbedc4a95808740e795776dfd94f7e630ae8864956adc8507ffb59ef789`, reason content_changed, trusted by user: 7/7 passed.
- `browser` profile, sha256 `9a6e054b778abe02b3448cd0b08307e90f27daab71d5e1a0d8361f31b59d33b5`, reason content_changed, trusted by user: passed, exit 0, 57.1 s; runner output truncated (preview suite 20 checks and desktop checks visible).
- Direct harness run (not a profile run) to read the truncated tail: `node verification/browser.mjs`, exit 0, 182 PASS / 0 FAIL; desktop 90, mobile 92; all 7 `caveDie*` checks PASS on both (pips, blind walk, retreat to distance >= 2 at 2.62 s, tumble 90 deg on the leading edge, knock-back to spawn with toast, safe zones), all 21 F013 cave checks still PASS, app console clean on desktop and mobile.
- Not run: standalone AGENTS.md `--dump-dom` load check (shell permission denied); equivalent real-app load coverage is provided by the browser profile smoke runs.
- Not performed: human visual check of pip readability and one tumble in the dim cave.

## Review

PASS: no blocking findings. Full diff inspected (cave-die.js, cave.js, main.js, SPEC.md, browser.mjs). Confirmed blindness (no player reads), seeded PRNG, dt-based timing, retreat BFS that cannot leave the maze, safe zones matching cave constants, 21 pips with opposite faces summing to 7, reset on cave enter, and seven substantive caveDie* assertions with F013 checks untouched. Trusted hashes match the decision log. Reviewer did not rerun profiles or hashes.
Non-blocking: the tumble slides the remaining ~2.2 m per 4 m cell after the real 90 deg tip-over (approved plan); geometries/materials are not disposed (die lives for the app lifetime); manual visual spot check of pip readability in the dim cave not performed.

## Human decisions

- 2026-12-31T14:37:30Z: Plan approved.
- 2026-12-31T14:45:08Z: Verification trust: static / 29749fbedc4a95808740e795776dfd94f7e630ae8864956adc8507ffb59ef789.
- 2026-12-31T14:46:02Z: Verification trust: browser / 9a6e054b778abe02b3448cd0b08307e90f27daab71d5e1a0d8361f31b59d33b5.
- 2026-12-31T14:54:45Z: Final delivery approved.

- 2026-12-31T14:54:45Z: Final delivery approved.
