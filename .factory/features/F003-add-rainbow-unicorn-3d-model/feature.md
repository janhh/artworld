# F003: Add rainbow unicorn 3D model

## Original request

Jeg har finjustert crop for rainbow-unicorn karakteren i characters.json filen, og ønsker nå at det skal genereres en 3D modell for denne på tilsvarende måte som det er gjort for giant-chick.

## Scope

- Add one reviewed, stylized `model` recipe to the existing `rainbow-unicorn` entry in `src/characters.json`, analogous to the reviewed `giant-chick` recipe.
- Interpret the adjusted crop and `IMG_1180.png` as an off-white, pony-like unicorn with an oversized rounded head, smaller body, short legs, large sparkling eyes, two ears, a rainbow horn, an orange-red bow, orange cheeks, and a multicolored tail.
- Use only the existing version-1 sphere/box/cylinder/cone primitives, materials, normalization, and grounding in `src/character-models.js`; give the model genuine volume and deliberate rear/side surfaces.
- Reuse the existing model integration in `src/characters.js`, including roaming, terrain following, travel-facing yaw, discovery, collision, and the original-drawing proximity window.

## Out of scope

- Changing the adjusted crop (`x=0.155`, `y=0.232`, `width=0.645`, `height=0.679`), drawing files, web copies, or any other manifest entry/metadata.
- Changing runtime/model-builder code, preview or validation tooling, gameplay, animation/rigging, or the generic modeling documentation.
- Exact reconstruction of occluded geometry, texture extraction, new primitive types, external models/services/dependencies, or models for other characters.

## Acceptance criteria

1. `rainbow-unicorn` has a valid inline `model` with `version: 1` and no more than 40 supported primitive parts. Its id, source path, behavior, habitat, description, and adjusted crop remain unchanged.
2. Front and three-quarter views recognizably match the drawing: a large rounded head over a smaller pony body, short grounded legs, two large dark sparkling eyes with light highlights, ears, a centered red/yellow/blue horn, a side bow, and the visible orange cheek accents.
3. Side and rear views show a volumetric body and legs plus a distinct, fanned rainbow tail attached at the rear haunch; the result is not a flat image/card and does not depend on one viewing angle to read as a unicorn.
4. The assembled model has positive width/height/depth, sits on `y=0` after the existing normalization, and has no obviously detached parts, accidental clipping, or severe z-fighting in front, both side, and back views.
5. In the world, the entry uses the mesh rather than the framed crop while retaining its existing roaming and land behavior, movement/turning, discovery indicator, collision, and full-original proximity view. Other characters and unmodelled fallback behavior are unaffected.
6. The existing preview shows the unchanged crop beside the interactive model, and preview/world browser checks produce no uncaught application errors or missing-resource errors.
7. Final-gate revision: reduce all four vertical leg lengths by exactly 50% from the reviewed initial recipe so they read as exaggerated short stubs. Keep hooves grounded and attached to the legs/body without gaps, floating, unrelated part changes, or metadata/runtime changes.

## Implementation plan

1. **Author the reviewed recipe only in `src/characters.json`.** Use y-up coordinates with the face toward `+z`: ellipsoid head and smaller torso, four short paired-in-depth legs, ear cones with inner accents, three compact horn sections in the drawing's rainbow colors, dark eye ellipsoids with sparse white highlights, flattened cheek accents and a simple mouth, a two-lobe bow with a small multicolor knot, and separate red/orange/yellow/blue tail strands. Add a restrained rainbow haunch accent only if it remains readable within the part budget.
2. **Review and refine through the existing tooling.** Run the manifest validator, then use `scripts/preview-character.mjs` to compare the model with the exact crop and tune proportions, colors, overlap, attachment points, and depth. Keep hidden-side choices deliberately symmetrical/simple and do not add runtime features to solve recipe-only issues.
3. **Check integration and the final diff.** Exercise the model in a disposable one-character world/harness, confirm the existing roaming and presentation paths, and verify that the only production change is the new `rainbow-unicorn.model` object. Obtain visual review before final approval.

## Risks and open questions

- **Risk:** The drawing does not specify hidden sides or exact leg placement. Treat the four-legged pony volume and rear details as reviewed artistic assumptions, not recovered geometry; all-angle preview is the safeguard against an incoherent interpretation.
- **Risk:** Segmented primitives can make the horn, bow, or tail bulky or disconnected. Keep these details compact, overlapping intentionally at attachment points, and subordinate to the large head/eyes silhouette; stay within the existing 40-part cap.
- **Open questions:** None. The adjusted crop, required features, primitive-based style, and reuse of existing roaming behavior are sufficiently specified.

## Validation approach

- Run `python3 -m json.tool src/characters.json >/dev/null`, `node scripts/validate-characters.mjs`, and `git diff --check`; confirm the validator reports two modeled characters and no errors.
- Run the project JavaScript syntax check as a regression check: `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`.
- In separate terminals, run `node scripts/preview-character.mjs rainbow-unicorn --keep` and open its printed URL with `google-chrome --headless --disable-gpu --no-first-run --user-data-dir=/tmp/opencode/artworld-f003-chrome --enable-logging=stderr --dump-dom <preview-url>`. Check resource/console output, model metadata, and that the crop inputs still contain `0.155`, `0.232`, `0.645`, and `0.679`.
- Drive the existing preview through headless Chromium DevTools Protocol with a disposable driver/profile under `/tmp/opencode/`: capture Front, Side, and Back screenshots, then orbit to the opposite side and a three-quarter view. Verify the listed silhouette/details, depth, grounding, attachments, and absence of clipping/z-fighting at desktop and mobile viewport sizes; do not use the crop editing controls to persist any change.
- Serve a disposable static copy under `/tmp/opencode/artworld-f003-world/` with a one-entry `rainbow-unicorn` manifest, or use an equivalent disposable browser module harness around `createCharacterField`. Assert `isModel === true` and `behavior === "roaming"`, sample position/yaw over updates to confirm travel and turning, and visually check terrain grounding. Load the normal world as a smoke test and confirm the proximity window still displays `IMG_1180.png`; record any browser check that cannot be run rather than claiming it passed.
