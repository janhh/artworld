# Delivery report: F009

## Implementation

- Final revision changes only `src/characters.json`: rebuilt the approved `mermaid-cat` description and recipe from scratch as 38 supported version-1 primitives, retaining the successful contented facial expression and white/pink/blue-green styling.
- The six-segment tail now narrows to a terminal peduncle. Exactly two flattened caudal-fin lobes attach inside the final tail segment and extend beyond it; the previous mid-tail dorsal fin and all non-terminal fin geometry were removed.
- Four whiskers now root inside the enlarged pink cheek surfaces and fan outward. Source drawing, crop, roaming behavior, water habitat, runtime, placement, and dependencies remain unchanged.
- Cosmetic limitations: the split fin becomes nearly edge-on from an exact side view, and overlapping tail spheres retain mild ridges.

## Verification

- `python3 .factory/tools/verify.py F009 static` — PASS on revised final content; profile `static`, SHA-256 `b156c8741ea02df579824b496b9e316dfec16fb7740961083756a962b0a4ff44`. Fourteen module syntax checks, manifest/ingest checks, Pages staging, 30 web copies, cleanup, and diff checks passed.
- `python3 .factory/tools/verify.py F009 browser` — PASS on revised final content; profile `browser`, SHA-256 `02e6765b8e48123c3563205b10c7fd948fb43055684e08f3dec4e31acf83a7a2`. Twenty preview checks, app startup/HUD/canvas, 20 resources, clean console/page errors, and cleanup passed.
- `node scripts/preview-character.mjs mermaid-cat --keep` plus headless Chrome — original/crop/model loaded at 1200×1800 and 390×2400; unchanged crop and 38-part model rendered without fallback or page/module errors.
- Fresh disposable multi-angle harness under `/tmp/opencode` — front, both sides, back, and opposing three-quarter/close-up renders confirmed terminal-only split fins and whisker roots visibly emerging from pink cheeks; artifacts cleaned afterward.
- `node scripts/validate-characters.mjs` — PASS: 39 characters, 39 unique ids, 24 models.
- No dedicated mermaid-cat world-placement harness was run; water-surface seating relies on preserved habitat and existing normalization/placement logic. No `trust_required`, `trust_rejected`, or `not_in_plan` outcome occurred.

## Review

- Final revision PASS: no blocking findings. Diff remains confined to `mermaid-cat`; the 38-part recipe at `src/characters.json:418-455` uses supported primitives and preserves the praised face, approved styling, crop, source, roaming, and water habitat.
- Exactly two caudal-fin cones at `src/characters.json:447-448` attach inside and flare beyond the terminal tail segment; the prior mid-tail fin is gone. Four whiskers at `src/characters.json:432-435` overlap the enlarged pink cheeks in x/y and fan outward.
- Non-blocking note: whisker boxes sit about 0.03 normalized units in front of the cheek spheres' z-extent, imperceptible at in-game distance; recorded fresh multi-angle renders confirm the intended cheek-rooted reading.
- Trusted static/browser hashes match final-content results, with no profile/script changes. Reviewer did not independently rerun runners or renders and relies on recorded evidence; unchanged shared water placement remains disclosed.

## Human decisions

_No decisions yet._

- 2026-12-29T23:12:48Z: Revision requested: det er ingen endring i src/characters.json. Implementasjon kan ikke ha blitt gjennomført?

- 2026-12-29T23:13:28Z: Plan approved.

- 2026-12-29T23:23:32Z: Revision requested: Ansiktsuttrykket til mermaid-cat er ganske treffende, men plassering av finnene på fiskehalen / havfruehalen er ikke rett. Finnene skal plasseres på enden av halen. Værhårene skulle nok peke ut i fra de røde skinnene. Jeg tenker at du starter forfra, så gir vi det en ny sjanse.

- 2026-12-29T23:32:30Z: Final delivery approved.
