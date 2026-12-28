# F002: Interactive crop preview controls

## Original request

Jeg ser jeg bør justere crop for rainbow-unicorn slik at man kan lage en model oppføring for denne. Når jeg leser i `src/characters.json` filen så viser denne at crop verdien er `"crop": { "x": 0.155, "y": 0.22, "width": 0.645, "height": 0.705 }`. Når jeg kjører `node scripts/preview-character.mjs rainbow-unicorn` så får jeg opp en nettside som veldig hjelpsomt viser meg "Utsnitt fra manifestet". Jeg ønsker meg mulighet for å teste nye verdier av x, y, width og height direkte på preview-siden og se endringene før jeg oppdaterer `src/characters.json`. Det må også legges til en "nullstill" mulighet slik at forhåndvisningen returnerer til originale crop-verdier.

## Scope

- Extend the generated page in `scripts/preview-character.mjs` with labeled numeric controls for normalized `x`, `y`, `width`, and `height`, initialized from the selected manifest entry.
- Redraw the existing crop canvas and update its normalized/pixel metadata immediately after each valid edit, using the existing preview crop-to-pixel mapping.
- Add a Norwegian **Nullstill** button that restores the crop captured when the page was generated.
- Validate finite, in-bounds crop values in the page and provide a clear inline error without breaking the last valid preview.
- Keep all edits in page memory only; do not write the manifest or persist edits across reloads.
- Document the interactive workflow in `README.md` and the script's usage/help text.

## Out of scope

- Changing `rainbow-unicorn` or any other values in `src/characters.json`.
- Adding or changing a 3D model recipe, runtime game rendering, or `src/characters.js` crop behavior.
- Dragging/resizing a crop rectangle, saving/applying values directly to JSON, or persistent browser storage. The approved final-gate clipboard helper copies values only.
- New dependencies, a build step, or a generalized test framework.

## Acceptance criteria

1. Running `node scripts/preview-character.mjs rainbow-unicorn` shows four labeled numeric inputs containing `0.155`, `0.22`, `0.645`, and `0.705`, alongside the existing original, crop, and model panels.
2. Editing any of the four inputs to another valid normalized crop immediately redraws the canvas with the existing normalized-to-pixel mapping and updates the displayed normalized values and source/display dimensions; the original drawing and model panels are unchanged.
3. Blank/non-numeric values, `x`/`y` below zero, non-positive width/height, or crops extending beyond `[0,1]` produce a visible inline validation message and leave the last valid canvas rendering intact, without an uncaught error.
4. **Nullstill** restores all four original manifest values, the initial canvas and metadata, and clears any validation message after one or several edits.
5. Edits and reset affect only transient page state: no repository file changes, no storage/network persistence is introduced, and reloading the generated page starts again from the manifest values embedded at generation time.
6. Controls are keyboard accessible, clearly labeled, usable without horizontal overflow at a mobile viewport, and the documentation explains editing, reset, and manual transfer of chosen values to `src/characters.json`.
7. Final-gate revision: an accessible copy button places the current valid crop on the clipboard as a JSON object with numeric `x`, `y`, `width`, and `height`. Invalid values cannot be copied; success/failure is announced, unavailable clipboard APIs produce a usable manual fallback, and the manifest remains unchanged.

## Implementation plan

1. In `scripts/preview-character.mjs`, add compact responsive form styling and labeled number inputs (decimal step) plus a **Nullstill** button and inline status/error element to the crop panel; update the panel wording so it distinguishes manifest defaults from the current preview.
2. Preserve an immutable `originalCrop` copy from the embedded entry and a separate current preview object. Extract the existing `source.onload` canvas drawing into a reusable render function without changing `cropToPixels` or the unrelated Three.js preview.
3. Wire input events to validate all four values against the same finite-number and bounds rules as `scripts/validate-characters.mjs`, render valid crops immediately, and retain the last valid rendering while showing an error for invalid/transient input. Wire reset to repopulate inputs, clear errors, and render `originalCrop`; do not add file writes, storage, or persistence.
4. Update `usage()` in `scripts/preview-character.mjs` and the visual-validation section of `README.md` with the interactive, preview-only workflow and reset behavior.
5. Perform the syntax, manifest, diff, and real generated-page browser checks below; leave `src/characters.json` unchanged.

## Risks and open questions

- **Risk:** Number inputs temporarily contain blank or partial values while typing. Validation must not turn those states into exceptions or silently substitute a different crop; the inputs remain editable while the last valid image stays visible.
- **Risk:** Preview validation and pixel conversion can drift from manifest/game semantics. Reuse the current preview conversion unchanged and align UI bounds with the existing manifest validator rather than introducing a second production crop implementation.
- **Risk:** Reset could accidentally use the latest edited object. Keep the generation-time values in a separate copied/frozen object.
- **Open questions:** None; the requested controls, reset behavior, and preview-only boundary are sufficiently specified.

## Validation approach

- Run `node --check scripts/preview-character.mjs` and the required project-wide ES-module check: `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`.
- Run `node scripts/validate-characters.mjs` and `git diff --check`. Compare a `sha256sum src/characters.json` checksum before and after browser interaction to demonstrate that preview edits do not modify the manifest.
- Generate the real page with `node scripts/preview-character.mjs rainbow-unicorn --keep`. Open the printed URL in headless Chrome/Chromium using a disposable profile under `/tmp/opencode/`; check initial values and metadata, HTTP/resource loading, and console output.
- Drive all four inputs through headless Chromium DevTools Protocol (a disposable driver under `/tmp/opencode/`, without adding dependencies): apply a known valid crop and verify changed canvas output (`toDataURL` or pixel data), values, and dimensions; test each invalid rule and confirm the last valid canvas remains; click **Nullstill** and verify exact initial values, canvas output, and metadata return.
- Repeat a representative edit/reset at desktop and mobile viewport sizes, checking labels, keyboard activation, horizontal overflow, and absence of application console errors. Use the documented `google-chrome --headless --disable-gpu --no-first-run --enable-logging=stderr` setup, and report any unavailable validator or browser check explicitly rather than as passed.
