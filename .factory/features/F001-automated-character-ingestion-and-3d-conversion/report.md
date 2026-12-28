# Delivery report: F001

## Implementation

- Added `scripts/ingest-character.sh` for reviewed HEIC ingestion, PNG/web-JPEG conversion or same-source reuse, normalized crop/metadata validation, atomic manifest append, and post-update validation.
- Added `scripts/validate-characters.mjs` and a Pages workflow validation step; documented the command and human/AI modeling gate in `README.md` and `assets/drawings/web/README.md`.
- Added `src/character-models.js`, integrated model/card fallback and existing character behavior in `src/characters.js`, and added the reviewed `giant-chick` primitive recipe to `src/characters.json`.
- Final-gate revision: added `scripts/preview-character.mjs` and relevant documentation for a local static visual check of the original drawing, exact manifest crop, and interactive model or explicit no-model state. It uses a random `/tmp/opencode/` directory, Python HTTP server, safe id handling, and cleanup/`--keep` behavior.

## Verification

- Passed: shell/Node/JSON syntax checks, all `src/*.js` ES-module checks, manifest validation (`37` unique characters, one model), and `git diff --check`.
- Disposable HEIC fixture: `heif-convert` produced `4032x3024` PNG and `1100x826` JPEG; source stayed unchanged, same-source crop reuse preserved output checksums, and all tested invalid inputs failed before manifest modification.
- Local Pages preparation, manifest validation, and web-copy failsafe passed; staged site contained no HEIC/PNG files.
- Headless Chromium exercised the real character factory and manifest: pilot model, invalid-model fallback, billboarding behavior, colliders, discovery, roaming, front/side/back views, and zero captured errors. Real `index.html` loaded 37 drawings at desktop and mobile viewport sizes without console errors or fatal overlay.
- Final-gate preview revision passed Node checks and real generated-site/headless Chromium checks for `giant-chick` and no-model `rainbow-cat`, with HTTP 200, expected original/crop/model UI, and no application console errors. Unknown, unsafe, and missing ids failed cleanly; Ctrl+C cleanup, port shutdown, and documented `--keep` behavior were exercised.
- Not fully verified: successful ffmpeg-only HEIC conversion, full manual terrain gameplay, and physical desktop/mobile GPU rendering. Headless checks used SwiftShader and a disposable flat-world harness for focused behavior. Preview models use a labeled fixed height and do not re-test in-world behavior.

## Review

- **PASS:** Independent static review of the actual diff found no blocking correctness, security, or acceptance-criteria findings. All six criteria were checked, including atomic ingestion, bounded validation, safe resource disposal, and unchanged framed-crop fallback.
- Non-blocking disclosed limitations remain for the untested ffmpeg-only HEIC path/orientation handling. Reviewer could not rerun commands because runtime permission was denied; this does not replace the builder's recorded passing verification.
- **Final-revision PASS:** Static review found criterion 7 satisfied with safe id/path handling, exact crop math, model/no-model views, disposable local serving and reliable cleanup, without regressions to the prior six criteria. Fixed preview height and omission of the game's cosmetic crop contrast filter are non-blocking and disclosed.

## Human decisions

_No decisions yet._

- 2026-12-28T10:43:54Z: Revision requested: Svar på åpent spørsmål til F001: Stiliserte, menneske-/AI-gjennomgåtte 3D-modeller bygget av enkle former er akseptabelt. Jeg ser det også som en gevinst med automatisering at vi kan spare agent tokens ved å gjennomføre repeterende oppgaver relatert til import av bildemateriale (og prosessen med å oppdatere characters.json, konvertere filer, m.m.) i eget shell-skript.

- 2026-12-28T10:44:50Z: Plan approved.

- 2026-12-28T11:16:11Z: Revision requested: Arbeidet som er gjort ser tilsynelatende bra ut. For å gjøre det enklere å validere resultatet for utvikler, så har jeg ett ønske: Legg til ett skript i den nye `scripts` mappen for visuell sjekk av originalt bilde (fra assets/drawings), croppet versjon som definert i `src/characters.json` og eventuelt model som er definert i `src/characters.json`. Skriptet generer statisk nettside i random mappe under `/tmp/` og kjører opp med `python -m http.server` eller tilsvarende. Input til skriptet bør være character id, f.eks. `giant-chick`. Dokumentasjon for bruk av dette visuelle valideringsskriptet må dokumenteres på relevante steder. Takk.

- 2026-12-28T11:29:23Z: Final delivery approved.
