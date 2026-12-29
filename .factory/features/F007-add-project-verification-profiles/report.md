# Delivery report: F007

## Implementation

Added only the approved project-owned verification files:
- `verification/profiles.json`: runner schema-v1 manifest defining `static` and `browser`, commands, timeouts, and hashed file inventories.
- `verification/static.mjs`: ES-module syntax, manifest validation, existing ingest tests, Pages staging/web-copy checks, `git diff --check`, and cleanup.
- `verification/browser.mjs`: existing preview Chromium suite plus real-app smoke for startup/play state, HUD, canvas, console/resources, with bounded asynchronous Chrome control and cleanup.

No application, workflow, existing-test, dependency, or test-framework changes were made. An initial browser timeout was repaired by replacing synchronous virtual-time DOM dumping with a bounded POST-result harness.

## Verification

- `python3 .factory/tools/verify.py F007 static` — PASS, exit 0, SHA-256 `b156c8741ea02df579824b496b9e316dfec16fb7740961083756a962b0a4ff44`. Covered syntax for 14 modules, manifest validation, ingest regressions, Pages layout, 28 staged web copies, cleanup, and diff checks.
- `python3 .factory/tools/verify.py F007 browser` — PASS, exit 0, SHA-256 `02e6765b8e48123c3563205b10c7fd948fb43055684e08f3dec4e31acf83a7a2`. Covered 20 preview checks and real-app Chrome smoke: version 1.3.0, enabled start, transition to playing with HUD `0/10`, 1280x800 canvas, 19 core resources, no page errors, clean console, and cleanup.
- Both profiles reported disposable-directory removal. No matching `artworld-verify-*` directories or browser/static smoke processes remained under `/tmp/opencode/`.

Residual risks: two transient preview failures occurred in an earlier browser run but passed in two later runs without test suppression. Browser success is environment-dependent on headless WebGL/SwiftShader. Browser trust fingerprints its invoked scripts, not app data used for expectations; static intentionally includes `browser.mjs` in its hash. `git diff --check` does not cover untracked new files.

## Review

PASS: Independent inspection found no blocking correctness, security, scope, or acceptance-criteria findings. The three new files match the approved `static`/`browser` scope; runner evidence matches the trusted hashes, Pages staging semantics and existing preview suite are preserved, real-app checks are substantive, and cleanup is guarded and placed in `finally`.

Non-blocking residual risks are disclosed: untracked files are outside `git diff --check`; browser trust does not fingerprint runtime app-data expectations; rare Chrome exit/termination races may cause false failure or incomplete exit confirmation; WebGL and transient preview behavior remain environment-sensitive. The reviewer did not independently recompute hashes or rerun scripts.

## Human decisions

_No decisions yet._

- 2026-12-29T20:08:29Z: Plan approved.

- 2026-12-29T20:27:23Z: Verification profile static trusted at SHA-256 1bdc6bcb5683261bcf3f9146a904e807b6b7f1c9ff457199f2a47589f6d9eb21.

- 2026-12-29T20:28:42Z: Verification profile browser trusted at SHA-256 83731b3dfb9fbb3a098f2c12ffe3ea7e9aca7a61b00eff05bffc4cc16d47b166.

- 2026-12-29T20:38:17Z: Verification profile browser trusted at SHA-256 02e6765b8e48123c3563205b10c7fd948fb43055684e08f3dec4e31acf83a7a2.

- 2026-12-29T20:40:47Z: Verification profile static trusted at SHA-256 b156c8741ea02df579824b496b9e316dfec16fb7740961083756a962b0a4ff44.

- 2026-12-29T20:42:37Z: Final delivery approved.
