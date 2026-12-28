# F001: Automated character ingestion and 3D conversion

## Original request

I `assets/drawings/*.png` (store bildefiler) og `assets/drawings/web/*.jpg` (web-klare bildefiler) har vi originalbilder av barnetegninger slik de er tatt fra mobil. Disse bildefilene inneholder karakterer (dvs. hele figurkropper - inkludert mer abstrakte ting som festning og tegning av hode til giraff). Karakterene i ArtWorld er definert i `src/characters.json`. Per nå så bruker ArtWorld bare en enkel crop fra bildefilene, og viser ett firkantet utsnitt av karakterer i fra bildene i spillet (vises i bilderamme). Min originale ide var at karakterene skulle bli "levende" i ArtWorld, det føler jeg ikke vi har oppnådd helt selv om bilderammene beveger seg fint rundt i ArtWorld (noen karakterer har egenskapen "roaming" mens andre er "static"). Mitt ønske er at dersom karakteren er mulig å tolke i fra crop så skal det lages en 3D versjon av karakteren, mens crop av karakter i bilderamme (slik som i dag) skal være fallback. Hva jeg mener med "mulig å tolke i fra crop" så mener jeg at man kan se hele karakterens kropp og det er en reproduktivbar måte å lage ett omriss av karakteren. Jeg ønsker at du skal se på muligheten for å lage ett shell-skript (ev. shell-skript i kombinasjon med manuell rutine) som kan bidra til å forenkle prosessen når nytt bilde fra mobil i HEIC format legges i `assets/raw`, konverteres til PNG fil i `assets/drawings`, konvertes til web-vennlig jpg fil i `assets/drawings/web`, oppdaterer `src/characters.json` og legger inn crop koordinater, og til slutt generer 3D versjon av karakterer (når det er mulig). Det kan tenkes at prosessen delvis må løses manuelt av menneske/AI-agent, men dersom det er mulig å automatisere dette så hadde det gjort det enklere å utvide verdenen med flere karakterer. Hvordan 3D versjon av karakter skal oppføre seg i verden (om man kan se den fra alle vinkler) vil være avhengig av hva som er mulig å automatisk hente ut fra en strek-tegning og hva som er mulig i "spillmotoren", her har jeg ikke en presis spesifikasjon da jeg er usikker på mulighetsrommet.

## Approved-scope feedback

"Svar på åpent spørsmål til F001: Stiliserte, menneske-/AI-gjennomgåtte 3D-modeller bygget av enkle former er akseptabelt. Jeg ser det også som en gevinst med automatisering at vi kan spare agent tokens ved å gjennomføre repeterende oppgaver relatert til import av bildemateriale (og prosessen med å oppdatere characters.json, konvertere filer, m.m.) i eget shell-skript."

## Scope

- Reduce repeated agent-token/manual work by putting deterministic conversion, path derivation, validation, and JSON updates in the dedicated shell script; reserve human/AI effort for image interpretation and artistic modeling decisions.
- Add a documented local ingestion command for one HEIC already in `assets/raw/`: create its PNG and web JPEG, then append one reviewed character entry with a normalized crop to `src/characters.json`.
- Support several character entries/crops from the same source image. Conversion and manifest update are automated; identifying figures, choosing crops, writing descriptions, and judging 3D eligibility remain human/AI review steps.
- Add an opt-in, declarative Three.js model recipe and mesh factory. Use the clear, complete `giant-chick` drawing (`IMG_3259.png`) as the single pilot; unmodelled entries retain the existing framed crop.
- Use reviewed, stylized primitive volumes with inferred hidden sides, not a claimed exact reconstruction. Models are inline in `characters.json`, so no new runtime assets or loader are needed.
- Preserve placement, habitats, roaming/static behavior, discovery, collision, and the original-drawing proximity window.

## Out of scope

- Fully automatic figure detection, crop selection, background removal, outline tracing, or single-image reconstruction of accurate occluded geometry.
- Converting all existing characters, skeletal rigs, advanced animation, photogrammetry, external AI/3D services, or new runtime/build dependencies.
- Changing gameplay, drawing originals, installing converter packages without approval, or automatically committing/deploying ingested content.

## Acceptance criteria

1. A documented command accepts a source HEIC, id, name, description, behavior, habitat, and normalized crop; it creates a same-basename PNG and a JPEG no more than 1100 px wide, and appends a valid manifest entry using relative paths. It preserves HEIC/PNG originals and can reuse an existing converted pair for another crop.
2. Duplicate ids, malformed metadata, invalid/out-of-bounds crops, missing inputs, and unavailable HEIC decoding fail with actionable errors; invalid input is rejected before manifest modification, and JSON replacement is atomic.
3. `giant-chick` has a reviewed model recipe rendered as a grounded Three.js mesh with visible depth and recognizable proportions/colors from front, side, and back. It is not camera-billboarded and still follows its existing roaming, terrain, discovery, and collision behavior.
4. An entry without `model` renders exactly through the current framed-crop path. An unsupported/invalid runtime recipe also falls back to that card without preventing the world from loading; the proximity window still shows the full original drawing.
5. Manifest validation checks unique ids, required fields, relative PNG/web-JPEG existence, crop bounds, and the bounded model schema. The Pages workflow runs it while retaining its existing web-copy failsafe.
6. The documented workflow requires only local tools and checked-in static files, works below a GitHub Pages subpath, and introduces no uncaught browser console errors on desktop or mobile.
7. Final-approval revision: a documented `scripts` preview command accepts a character id, generates a disposable static page in a random `/tmp/opencode/` subdirectory, and serves the original drawing, exact manifest crop, and interactive model or explicit no-model state. It handles invalid ids safely, stops and cleans up predictably, and does not modify project assets.

## Implementation plan

1. **Document the contract and review gate** in `README.md` and `assets/drawings/web/README.md`: normalized top-left crop coordinates, one command per character, repeat use for multi-figure images, and the distinction between automated conversion and human/AI modeling. Eligible models require a complete body inside the crop, distinguishable major appendages/colors, and a reproducible interpretation; otherwise leave `model` absent.
2. **Add `scripts/ingest-character.sh`.** Validate all arguments first; detect an installed HEIC-capable converter (`magick`, `heif-convert`, or HEIC-enabled `ffmpeg`) without installing anything. Respect source orientation, stage outputs safely, create the lossless PNG and quality-controlled max-1100px JPEG, and never overwrite an existing drawing. Reuse an existing PNG/JPEG pair only for additional entries from that same basename.
3. **Update the manifest safely** from the ingestion script using Python standard-library JSON handling (or a tiny helper if clearer). Derive `./assets/drawings/<basename>.png`, enforce finite normalized `x/y/width/height` within `[0,1]`, stable unique ids, and `behavior`/`habitat` enums, then atomically append and run validation. Print the reviewed 3D-model/fallback next step rather than pretending image-to-3D is automatic.
4. **Add `scripts/validate-characters.mjs`** using only Node built-ins. Validate all current and new entries, web copies, relative paths, crops, and model recipes (recipe version, allowed primitive types, finite bounded transforms/colors, and a sensible part-count limit). Invoke it from ingestion and add a pre-deploy step in `.github/workflows/pages.yml`.
5. **Add `src/character-models.js`.** Define a small whitelisted recipe such as `{ "version": 1, "parts": [...] }`, using scaled spheres/boxes/cylinders/cones with y-up coordinates and ground at `y=0`. Build real `MeshStandardMaterial` geometry, normalize its bounds to the character height, share reusable resources where practical, and return `null` for invalid recipes so the caller can fall back.
6. **Integrate in `src/characters.js`.** Keep crop texture loading for fallback, select model versus card per entry, skip camera-facing yaw only for models, and retain the blob shadow, check sprite, bob, roaming, habitat, and collider logic. Optionally turn roaming models toward travel; do not rotate static models to the camera. Extend disposal to release model resources without disposing shared resources prematurely.
7. **Add the reviewed `giant-chick` recipe to `src/characters.json`**, using its round body, eyes, beak, comb/tuft, and two feet as a deliberately approximate all-angle interpretation. Leave every other existing entry unmodelled in this feature and update the README rendering description.

## Risks and open questions

- A single line drawing does not determine back/side geometry; symmetry and primitive depth are explicit artistic assumptions. Human/AI review and the original-drawing overlay are required to avoid presenting guesses as recovered truth.
- HEIC support varies by local ffmpeg/ImageMagick/libheif installation. The script must detect capability and stop cleanly; any package installation needs separate approval.
- Many primitives can increase draw calls. Cap recipe complexity, share geometry/materials where safe, and inspect the pilot on mobile before expanding the approach.
- **Resolved scope decision:** Human/AI-reviewed stylized models built from simple primitives are explicitly accepted. Automation should minimize repetitive agent/manual ingestion work, not make automatic artistic decisions. No critical open questions remain.

## Validation approach

- Run `bash -n scripts/ingest-character.sh`, `node --check scripts/validate-characters.mjs`, `python3 -m json.tool src/characters.json >/dev/null`, and `node scripts/validate-characters.mjs`.
- Run the required JavaScript check: `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`.
- In a disposable fixture under `/tmp/opencode/artworld-f001/`, copy an existing HEIC and the scripts; run the documented command and verify PNG/JPEG formats and dimensions, normalized crop, manifest append, same-source second crop, and unchanged source checksums. Exercise duplicate id, invalid crop, missing input, and rerun/no-overwrite failures; if no HEIC decoder exists, record that conversion was not run rather than claiming success.
- Execute the `Prepare static site` and `Verify drawings have web copies` steps from `.github/workflows/pages.yml` locally, plus the new validator step; confirm the staged site needs no raw HEIC or large PNG at runtime.
- Serve a disposable two-entry manifest (pilot model and no-model fallback) with `python3 -m http.server 8000 --bind 127.0.0.1`, then use the documented headless Chrome command with `--enable-logging=stderr --dump-dom`. Inspect front/side/back model views, roaming/grounding/discovery/proximity behavior, an invalid-model fallback, and desktop/mobile layouts; check both rendering and console output.
