# F009: Add mermaid cat 3D model

## Original request

Jeg ønsker at du skal lage 3D-modell av karakteren `mermaid-cat`. Bruk tilgjengelig informasjon om karakterene, slik som crop detaljer og beskrivelse, når du analyserer bilde av karakterene. Med denne karakteren så er tegningen mangellfull (lite detaljer, ingen farger), så du må bruke litt fantasi. Forestill deg en søt kattepus, den er glad og fornøyd, men dette er en spesiell kattepus, fordi den har en fiskehale og elsker å svømme i vannet. Fiskehalen kan være blå-grønn med glitrende skjell, og kattepusens overkropp og hode kan ha hvit pels. Dette er ei jente-kattepus. Være kreativ og lag en søt figur.

## Current status

This is a proposed plan only. No production implementation has occurred, and `src/characters.json` is intentionally unchanged because the workflow stopped at plan approval as required. The proposed manifest change will be made only after plan approval, during the implementation phase; the model is not implemented yet.

## Scope

- After plan approval, add a reviewed version-1 primitive `model` recipe to the existing `mermaid-cat` entry in `src/characters.json`.
- Base its silhouette on the top figure in `IMG_3262.png` and crop `{x:0.385,y:0.021,width:0.19,height:0.21}`: pointed cat ears, a small upper body, little forepaws, and a long curved fish tail ending in a split fin. Do not model the separate cat/fish intermediate stages or surrounding arrows and hearts.
- Creatively interpret the sparse pencil drawing as a happy, contented girl cat with white head/upper body, a blue-green tail, light sparkling-scale accents, and a small pink accessory such as a bow or cheeks.
- Preserve the existing source file, crop, roaming behavior, water habitat, original-drawing proximity view, and shared model normalization/grounding.

## Out of scope

- Changes to `character-models.js`, character placement, swimming mechanics, water rendering, animations, controls, or other manifest characters.
- New geometry types, textures, image assets, dependencies, build tooling, or imported/external 3D assets.
- Exact reconstruction of details absent from the drawing; the requested colors and feminine styling are intentionally creative additions.

## Acceptance criteria

1. `mermaid-cat` has a valid version-1 recipe using only the existing `sphere`, `box`, `cylinder`, and `cone` primitives, with at most 40 parts and valid colors, vectors, and finite values.
2. The rendered model is recognizable from the front, side, and back as a cute white cat above a long, curved blue-green fish tail; pointed ears, facial features/whiskers, forepaws, and a clearly split or flared tail fin remain visible without relying on the crop card.
3. The face reads as happy and contented, and restrained pink detailing plus a few contrasting light tail accents communicate the requested girl-cat styling and glittering scales without obscuring the main silhouette.
4. The model is coherent in 3D, with connected major parts, no obviously floating facial/body parts, and proportions that remain readable at normal in-game viewing distance; it uses the existing height normalization and sits at the water surface through the current habitat logic.
5. The manifest retains `IMG_3262.png`, the existing crop, `behavior: "roaming"`, and `habitat: "water"`; only the final mermaid-cat is represented, and the game and character preview load without console or resource errors.

## Implementation plan

1. Re-check the top mermaid figure in `assets/drawings/web/IMG_3262.jpg`, its manifest crop, and the interpretation in `assets/drawings/notes.md`. Use `sparkling-kitten`, `tiny-unicorn-cat`, and `rainbow-unicorn` in `src/characters.json` as conventions for y-up placement, front-facing +z facial details, soft colors, and compact recipes.
2. Edit only the `mermaid-cat` entry in `src/characters.json`: refine its description to record the approved creative interpretation and add the model recipe. Build a rounded white head/body and forepaws, cone ears with pink insets, contented eyes/smile, nose, whiskers, and a small pink accessory.
3. Form the fish tail from overlapping tapered/rotated primitives that curve away below the torso, then add two flattened fin lobes. Spend the remaining part budget on a sparse set of pale aqua/white scale highlights; prioritize silhouette and face over dense decoration.
4. Generate the existing single-character preview with `node scripts/preview-character.mjs mermaid-cat`, inspect front/side/back at desktop and a narrow viewport, and refine positions/rotations/scales until the acceptance criteria are met. Keep the recipe declarative so the existing renderer and fallback behavior remain unchanged.

## Risks and open questions

- **Risk:** The 40-part limit can make a detailed tail, facial expression, bow, and scale pattern compete for budget. Mitigate by reusing overlapping primitives for the tail and using a few larger scale highlights rather than many tiny parts.
- **Risk:** White surfaces and thin whiskers/fin details may disappear against bright water or at distance. Mitigate with restrained pink/dark contrast, adequate thickness, and multi-angle preview checks.
- **Open questions:** None; the request explicitly authorizes creative choices for colors and feminine details.

## Validation approach

- Use the existing `static` runner profile (`python3 .factory/tools/verify.py F009 static`) for ES-module syntax, manifest/model validation, ingest regressions, Pages staging and web-copy checks, and `git diff --check`.
- Use the existing `browser` runner profile (`python3 .factory/tools/verify.py F009 browser`) for the headless-Chrome preview regression suite and real-app start/canvas/HUD/resource/console smoke checks.
- Supplement the profiles with the existing `node scripts/preview-character.mjs mermaid-cat` preview and headless-Chrome visual/console inspection of front, side, and back at desktop and narrow viewport sizes. Record actual commands and outcomes; do not describe unrun checks as passed.
- No verification scripts or profiles need to be created or updated.
