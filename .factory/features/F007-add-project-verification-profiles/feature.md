# F007: Add project verification profiles

## Original request

Lag prosjektdefinerte static- og browser-verifiseringsprofiler under verification/, basert på AGENTS.md, Pages-workflowen og eksisterende scripts. Bruk eksisterende avhengigheter og verktøy uten å introdusere et nytt test-rammeverk.
Profilene bør dekke:
 - static: JavaScript-syntaks, manifestvalidering, eksisterende Node-tester, Pages/web-kopier og git diff `--check`.
 - browser: eksisterende Chromium-tester, relevant app-smoke, konsoll/ressurskontroll og full opprydding under `/tmp/opencode/`.

## Scope

- Add project-owned `verification/profiles.json` with `static` and `browser` profiles compatible with `.factory/tools/verify.py`.
- Add `verification/static.mjs` to orchestrate the existing syntax, manifest, Node-test, Pages-staging/web-copy, and whitespace checks using Node built-ins and installed tools.
- Add `verification/browser.mjs` to run the existing preview Chromium regression suite and a real-app load/start smoke test with console and resource checks.
- Use unique disposable directories below `/tmp/opencode/`; clean up child processes and directories on success and failure.

## Out of scope

- Changes to application code, character content, existing test behavior, the Pages workflow, or factory runner/tools.
- New packages, test frameworks, browser automation dependencies, deployment, or persistent screenshots/reports.
- HTML/CSS validation without an already-installed validator, exhaustive gameplay testing, or visual/artistic approval.

## Acceptance criteria

- [ ] 1. `verification/profiles.json` uses runner schema version 1 and defines only the requested `static` and `browser` profiles. Each has a project-relative hashed script entrypoint, a bounded timeout, and a `files` list covering its entrypoint and every project script/helper it invokes.
- [ ] 2. `static` checks every `src/*.js`, `scripts/*.mjs`, and `verification/*.mjs` as an ES module; runs `scripts/validate-characters.mjs` and `scripts/test-ingest-character.mjs`; reproduces the Pages file layout in a temporary staging directory; verifies every manifest web-JPEG in that staged layout; and runs `git diff --check`. Any failed step produces a non-zero exit.
- [ ] 3. `browser` runs `node scripts/test-preview-character.mjs`, then serves the actual app over loopback HTTP and drives installed Chrome/Chromium. It confirms the configured app version, an enabled start button with the manifest-derived library status, and a click transition to the playing UI with a sized scene canvas and `0/10` HUD.
- [ ] 4. Browser checks fail on uncaught errors, unhandled rejections, unexpected `console.error` output, and failed app resource/HTTP requests; the existing preview suite's explicit WebGL-fallback allowance remains limited to that suite.
- [ ] 5. Both profiles report concise per-step results and fail rather than silently skip missing required tools. Browser-owned servers/browser processes and temporary profiles/harnesses are removed in `finally` cleanup, including failure paths, without deleting pre-existing `/tmp/opencode/` content.
- [ ] 6. The feature adds only the two verification scripts and profile manifest; no production behavior or dependency changes are required.

## Implementation plan

1. Create `verification/static.mjs` with small command-runner, ES-module syntax, staging, web-copy, and cleanup helpers. Invoke the existing validator and ingest regression test unchanged, copy exactly `index.html`, `src/`, and `assets/drawings/web/` into the staged layout from `.github/workflows/pages.yml`, perform the staged manifest/web-copy assertions with Node built-ins, then run `git diff --check`.
2. Create `verification/browser.mjs`. Reuse Chrome discovery and the `CHROME` override convention from `scripts/test-preview-character.mjs`; run that suite unchanged. Start an ephemeral `127.0.0.1` static server for the real checkout, use a disposable same-origin smoke harness/profile under `/tmp/opencode/`, and collect DOM assertions plus page/console/resource failures before exiting non-zero on any failure.
3. In the browser smoke harness, observe startup through `#app-version`, `#btn-start`, and `#start-status`; click start and observe `#start-screen`, `#loading`, `#hud`, `#hud-found`, `#hud-total`, and `#scene`. Use bounded waits and always terminate owned Chrome/server children and remove only the unique work directory.
4. Add `verification/profiles.json`: commands `node verification/static.mjs` and `node verification/browser.mjs`, suitable static/browser timeouts, and explicit `files` inventories. Include the invoked existing scripts (`validate-characters.mjs`, `test-ingest-character.mjs`, `ingest-character.sh`, `test-preview-character.mjs`, and `preview-character.mjs`) so their relevant content is fingerprinted with the profile.
5. Review that all paths are project-relative, no step mutates application files, output stays within the runner's practical output limit, and failure/cleanup paths preserve the original failing exit status.

## Risks and open questions

- **Risk:** Headless Chrome availability and WebGL support vary by machine. Treat missing Chrome or an actual app WebGL fatal state as an explicit failed browser verification, not a pass or silent skip; the existing preview suite may retain its documented fallback checks.
- **Risk:** The runner truncates captured output. Keep normal output concise and print actionable failure summaries so the exit status and primary failure remain visible.
- **Open questions:** None. The existing scripts and Pages workflow provide enough expected behavior for both profiles.

## Validation approach

The sibling `verification.json` requests `create_or_update` for both new profiles: `static` proposes `verification/profiles.json` and `verification/static.mjs`; `browser` proposes the same manifest and `verification/browser.mjs`. Their `files` inventories will also name the existing invoked scripts listed above.

After implementation and the required human trust decision, run:

```sh
python3 .factory/tools/verify.py F007 static
python3 .factory/tools/verify.py F007 browser
```

Require runner status `passed` for each and record the exact profile hashes and outcomes. Confirm the browser summary includes both the existing preview suite and actual-app start smoke, and that its unique work directory is gone. If the human selects guarded execution, run `node verification/static.mjs` and `node verification/browser.mjs` directly with normal shell approvals instead; do not claim either profile passed before it has actually run.
