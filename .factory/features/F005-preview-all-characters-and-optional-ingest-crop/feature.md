# F005: Preview all characters and optional ingest crop

## Original request

Oppgave 1: Oppdater `scripts/preview-character.mjs` slik at dersom man ikke bruker id-parameter så vil nettsiden vise alle karakterene som den finner i `src/characters.json`. Rekkefølgen på karakterene følger rekkefølgen i `src/characters.json`. Dette er for å få raskere overblikk og korrigere crop der det behøves finjustering. Oppgave 2: `scripts/ingest-character.sh` bør oppdateres slik at `--crop` argumentet er valgfri. Crop kan ha fallback med å vise hele originalbildet (psuodo eksempel: x:0 y:0 height: maks width: maks), og ingest character skriptet kan skrive en oppfordring i konsollet om å kjøre `scripts/preview-character.mjs ny-character-id` for å korrigere crop-innstillingene i characters.json. Oppdater README.md etter behov etter begge oppgavene.

## Scope

- Extend `scripts/preview-character.mjs` so an omitted id generates an overview of every manifest entry in array order; positional ids, `--id`, `--keep`, help, and error handling remain supported.
- Reuse the existing original-drawing, normalized-crop editor, and model/fallback conventions. In overview mode, each entry is a self-contained card with an original thumbnail, crop canvas/editor, and a model panel; valid models are built only when their panel is expanded, while missing or invalid recipes show the existing fallback explanation.
- Keep crop state isolated per entry, including validation, last-valid rendering, reset-to-manifest values, metadata, and copy-as-JSON behavior. Do not write browser edits back to the manifest.
- Stage each distinct source drawing once, retain safe path resolution and loopback-only serving, and preserve `--keep`, shutdown, and cleanup behavior in both modes.
- Make `--crop` optional in `scripts/ingest-character.sh`, defaulting to and persisting `{x:0,y:0,width:1,height:1}`. Preserve explicit crop handling, validation, no-overwrite checks, staged validation, and atomic manifest replacement.
- Update command help and `README.md`; add focused Node/headless-Chrome regression tests using disposable fixtures.

## Out of scope

- No automatic crop saving, manifest editing UI, cross-character bulk editing, sorting, filtering, or search.
- No changes to game rendering, character/model schemas, validator rules, existing manifest crops, drawings, or reviewed model recipes.
- No redesign of HEIC conversion or asset optimization, no new dependencies/build step, and no automatic preview server left running after tests.
- No change to the existing immediate, full-size three-panel presentation for a requested single id.

## Acceptance criteria

1. `node scripts/preview-character.mjs` renders one card for each of the current 37 entries, with DOM order and ids exactly matching `src/characters.json`; every card exposes its id/name, original drawing, manifest crop values, and model/fallback panel.
2. Supplying an id positionally or through `--id` retains the current single-character original/crop/model behavior. `--keep` works in either mode; unknown, duplicate, missing, or invalid requested ids still fail clearly without starting a server.
3. Editing a valid crop updates only that card's canvas and metadata. Invalid/incomplete input preserves that card's last valid rendering; reset restores only its generation-time manifest crop, and copy exports only its current valid crop. Other cards' inputs, canvases, and reset defaults remain unchanged.
4. Overview originals/crops initialize lazily enough to avoid eagerly decoding and rendering all 37 cards. Valid models use the current builder and controls only after expansion; absent and invalid models retain clear image-crop fallback messages, and collapsed model panels create no renderer or animation loop.
5. Overview staging contains every required drawing but only one staged copy per distinct source path, plus shared model/Three.js modules at most once. Both modes use the existing random `/tmp/opencode/` directory, ephemeral loopback server, and cleanup/retention lifecycle.
6. Ingestion without `--crop` appends numeric crop values `0, 0, 1, 1` and prints `node scripts/preview-character.mjs <new-id>` with the actual new id. An explicit valid crop is stored unchanged; malformed/out-of-range crops and duplicate ids still fail without changing the original manifest or existing assets, and staged validation still precedes atomic replacement.
7. Help and README accurately document both preview modes, on-demand overview models, non-persistent editing, the full-image crop default, and the post-ingest preview command.
8. Final-gate revision: overview cards form one vertical list in manifest order with exactly one character per full-width row. Within each character, original/crop/model panels are side-by-side at wide and intermediate widths and stack vertically on narrow screens without horizontal overflow; single-id layout and lazy/crop/model behavior remain intact.
9. Second final-gate revision: before any model panel is expanded, every overview card visibly and accessibly distinguishes valid model, missing model, and invalid recipe using the shared recipe validator. A compact header summarizes counts. Classification must not construct models/renderers or defeat lazy behavior; single-id layout remains unchanged.

## Implementation plan

1. **Manifest/CLI preparation — `scripts/preview-character.mjs`:** allow a null id, load the manifest once, select either one validated entry or the complete ordered array, and validate all selected drawing paths before creating/serving the page. Keep single-id duplicate/error checks and make overview fail cleanly on invalid entries.
2. **Page structure — `scripts/preview-character.mjs`:** generalize page generation over selected entries. Keep the current single-id layout; for overview, emit ordered `<article>` cards with index/id-scoped DOM hooks, lazy original thumbnails and crop editors, and collapsible model panels. Serialize escaped entry data safely rather than sharing mutable DOM ids or crop objects.
3. **Browser controllers — generated module in `scripts/preview-character.mjs`:** extract the existing crop mapping, validation, rendering, reset, and clipboard fallback into a per-card controller with its own frozen original crop and current state. Initialize image/crop work near the viewport. Initialize Three.js models on first expansion using `buildCharacterModel`; show the existing no-model/invalid-model/WebGL fallback without constructing a renderer, and render only active expanded models.
4. **Staging/lifecycle — `scripts/preview-character.mjs`:** deduplicate source copies by resolved drawing path/basename, copy shared modules only when needed, use an overview-specific temporary-directory label, and retain the current server announcement, signal handling, failure cleanup, and `--keep` semantics.
5. **Optional ingest crop — `scripts/ingest-character.sh`:** assign `CROP="0,0,1,1"` before argument parsing (or immediately after it when omitted), remove only the mandatory-crop check, and move `--crop` to optional help text with its default. Leave both Python validation passes and staged/atomic update flow intact; add the exact id-specific Node preview command to the final next-step output.
6. **Documentation — `README.md` and both help texts:** show no-id and single-id examples, explain overview card/model behavior and manual crop copying, and provide omitted/default versus explicit ingest examples without implying browser edits are saved.
7. **Regression coverage — new focused test helpers under `scripts/`:** add a disposable-fixture ingest test and a generated-page/headless-Chrome preview test, using only available Node, Python, shell, and Chrome/Chromium facilities and cleaning up their servers and `/tmp/opencode/` directories.

## Risks and open questions

- Thirty-seven large originals and multiple WebGL contexts can exhaust memory or make the overview slow; lazy crop work, explicit model expansion, and avoiding perpetual hidden animation loops are required, not optional polish.
- Repeated source images must not cause shared crop state, and generated ids/listeners must not collide; tests must edit at least two entries sharing a drawing as well as entries with different crops.
- Clipboard permissions and WebGL differ in headless Chrome; tests should exercise the existing manual-copy fallback and accept the explicit WebGL-unavailable message while still checking builder/fallback selection and console/network errors.
- Fixture ingestion must use pre-existing sentinel PNG/JPEG pairs to avoid HEIC tools and must verify bytes before/after failures; tests must never write the real manifest or assets.
- **Open questions:** none critical. The planned convention is original + crop + on-demand valid model per overview card, with immediate model display retained only in single-id mode.

## Validation approach

- Run syntax and existing manifest checks: `node --check scripts/preview-character.mjs`, `bash -n scripts/ingest-character.sh`, and `node scripts/validate-characters.mjs` (expected current baseline: 37 entries). Also smoke-test both commands' `--help` output.
- Run `node scripts/test-ingest-character.mjs`: in isolated fixture repositories, cover omitted crop, explicit crop, malformed and out-of-range crop, duplicate id, and a staged-validator failure. Assert exact appended values/order and the id-specific preview instruction; on every failure assert unchanged manifest bytes and sentinel asset contents, and on success confirm final validation.
- Run `node scripts/test-preview-character.mjs`: launch the real generator/server and drive headless Chrome/Chromium. Assert all 37 ids in exact manifest order, all crop defaults and non-empty correctly sized canvases after scrolling cards into view, and required original/model elements. Edit/reset/copy two cards sharing one source plus another card, verify invalid input keeps the last valid canvas and no other card changes, and inspect reset against original manifest values.
- In the same preview suite, expand both currently modeled entries (`rainbow-unicorn`, `giant-chick`) and verify successful model or explicit WebGL-unavailable handling, check no-model fallback, then use a copied fixture with an invalid recipe to verify invalid-model fallback. Confirm collapsed panels do not create canvases/renderers, no browser console errors or failed asset requests occur, and single-id/`--id` and `--keep` behavior still works.
- Report the exact Chrome/Chromium binary and commands used. Run an HTML/CSS validator on generated output only if one is already installed; otherwise report that syntax validation as not run. No tests or checks have been run during planning.
