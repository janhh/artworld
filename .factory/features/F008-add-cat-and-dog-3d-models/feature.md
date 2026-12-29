# F008: Add cat and dog 3D models

## Original request

Jeg ønsker at du skal lage 3D-modell av karakterene `ragdoll-cat` og `dog-with-neckerchief`. Bruk tilgjengelig informasjon om karakterene, slik som crop detaljer og beskrivelse, når du analyserer bilde av karakterene.

## Scope

- Add one reviewed, stylized inline `model` recipe to each requested entry in `src/characters.json`, using `IMG_6136.png` and `IMG_6137.png`, their existing crops, and their manifest descriptions as references.
- Use model schema version 1 and only the existing `sphere`, `box`, `cylinder`, and `cone` primitives, with at most 40 parts per character. Follow existing recipes: y-up coordinates, front/details toward local +z, real depth, connected parts, and builder-provided normalization/grounding.
- Preserve both entries' ids, source files, names, descriptions, crops, behavior, and habitat. Reuse the current rendering and roaming integration without runtime changes.

## Out of scope

- Changes to other manifest entries, existing recipes, drawing assets, web copies, crops, notes, or release/version metadata.
- Changes to `src/character-models.js`, `src/characters.js`, preview/verification tooling, gameplay, animation/rigging, UI, collision, placement, or character height logic.
- New primitive types, textures, imported meshes, external services/dependencies, automatic image-to-mesh conversion, exact hidden-side reconstruction, or photorealism.
- New verification scripts or profiles, automatic commit, deployment, or factory state/report edits.

## Acceptance criteria

1. [ ] Both `ragdoll-cat` and `dog-with-neckerchief` contain valid version-1 recipes with 1–40 supported parts; all unrelated manifest content and both entries' existing metadata/crops remain unchanged.
2. [ ] The seated ragdoll cat is recognizable from its crop: rounded off-white head and body, tall pointed ears with brown/tan and warm inner-ear accents, tan eye patches, oversized dark eyes with blue/turquoise lower irises and highlights, light muzzle, grounded front legs/paws, and an attached fluffy tail curling to its side.
3. [ ] The dog is recognizable from its crop: shaggy gray-and-white seated body and head, one upright and one floppy ear, large glossy dark eyes with pale cyan highlights, white muzzle, happy mouth with pink tongue, a prominent attached red neckerchief with knot/tails, grounded paws, and an attached bushy tail.
4. [ ] Front, side, opposite-side, back, and three-quarter preview review shows genuine volume, coherent proportions, intentional overlap/attachments, positive width/height/depth, and grounding at rest without unintended floating, burial, detached parts, severe intersections, or z-fighting.
5. [ ] In the existing world integration both entries render as meshes rather than framed crop cards; the cat remains static and the dog remains roaming on land with existing movement/turning, terrain grounding, discovery, collision, and full-original proximity behavior unchanged.
6. [ ] Existing static and browser verification passes, targeted previews load the correct original/crop/model, and no new application console, page, or resource errors occur.

## Implementation plan

1. **Translate the references into bounded compositions.** Reinspect the exact crop regions and descriptions in `src/characters.json` alongside the two source drawings. Prioritize silhouette, face, ears, seated limbs, and tails; omit paper/background and use simple symmetric hidden-side geometry where the drawings are silent.
2. **Author `ragdoll-cat.model` in `src/characters.json`.** Reuse established ellipsoid head/body, cone ear, layered eye/highlight, muzzle, paw, and segmented-tail patterns. Use flattened tan patches and sparse small tuft-like forms only where they improve recognition without disconnected fur or excessive part count.
3. **Author `dog-with-neckerchief.model` in the same file.** Build a gray volumetric head/body with white facial/chest/paw accents, asymmetric ears, glossy eyes and tongue. Form the red neckerchief as a compact overlapping band/front flap plus knot and tails, and keep the bushy tail visibly attached behind the seated body.
4. **Review and refine each recipe independently.** Run manifest validation, then use `node scripts/preview-character.mjs ragdoll-cat --keep` and `node scripts/preview-character.mjs dog-with-neckerchief --keep` to compare original/crop/model. Tune proportions, depth, contact points, and grounding from all available views; simplify detail rather than exceeding 40 parts or changing runtime code.
5. **Check integration and the final diff.** Confirm existing model construction and static/roaming behavior through the approved browser checks and targeted preview/world review. Ensure the production diff adds only the two requested `model` objects, then record actual visual and command outcomes in the implementation report.

## Risks and open questions

- **Part budget and fur detail:** Large eyes, layered ears, shaggy silhouettes, paws, bandana, and curved tails can consume the 40-part cap. Spend parts on defining features and use a few broad tufts instead of many small strokes.
- **Primitive fidelity:** Curled fur, floppy ear shape, tongue, cloth, and bushy tails will be stylized approximations. All-angle preview must catch bulky, flat, or disconnected results; hidden geometry is an artistic interpretation, not recovered detail.
- **Grounding and roaming:** Builder normalization grounds the initial bounds, but the dog still uses existing bob/travel yaw as a rigid seated model. Review rest contact and travel-facing orientation without adding special animation.
- **Open questions:** None critical; the source drawings, crops, descriptions, schema, and existing behaviors provide enough direction.

## Validation approach

1. Use the existing approved `static` profile (`python3 .factory/tools/verify.py F008 static`) for ES-module syntax, `scripts/validate-characters.mjs`, ingest regressions, Pages staging/web-copy checks, and `git diff --check`. Require both new recipes to validate and the modeled count to increase by exactly two.
2. Use the existing approved `browser` profile (`python3 .factory/tools/verify.py F008 browser`) for the headless preview regression suite and real-app startup/canvas/HUD/resource/console smoke test. Do not change either profile or its scripts.
3. Run the two existing per-character preview commands above and inspect Front, Side, Back, the opposite side, and a three-quarter view at desktop and narrow widths. Compare defining traits and crop/original pairing; DOM success alone is not visual approval.
4. Exercise the models through the existing world path with a disposable one/two-character manifest or browser harness under `/tmp/opencode/` if needed for deterministic selection. Assert model entities rather than fallback cards, finite positive bounds with minimum y approximately zero at rest, unchanged static/roaming behavior, and clean console/resources.
5. Report every command/profile and actual result, including visual-review outcomes. Record unavailable browser/WebGL or unrun checks as not run, never as passed; direct commands remain subject to normal shell approvals.
