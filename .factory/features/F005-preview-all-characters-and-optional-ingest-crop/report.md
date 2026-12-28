# Delivery report: F005

## Implementation

- `scripts/preview-character.mjs`: no-id overview in manifest order, lazy originals/crops, independent per-card crop state, on-demand model panels with pause/resume and fallback, deduplicated staging, preserved single-id/`--keep`/cleanup behavior, and scoped single-mode controllers.
- `scripts/ingest-character.sh`: optional `--crop` defaulting to `0,0,1,1`, updated help, and id-specific Node preview next step; safe conversion/validation/atomic update flow retained.
- `README.md`: documented both modes, non-persistent crop editing, lazy models, full-image default, and post-ingest preview.
- Final-gate layout revision: overview is one full-width character per row in manifest order, with original/crop/model side-by-side at wide/intermediate widths and vertically stacked on narrow screens. Single-id presentation is unchanged; responsive tests and README were updated.
- Second final-gate UX revision: every collapsed overview card shows a text-based valid/missing/invalid 3D status badge, and the header summarizes counts. Classification reuses `isValidModelRecipe` without constructing models/renderers; tests and README were updated.
- Added focused disposable-fixture/headless regression helpers `scripts/test-ingest-character.mjs` and `scripts/test-preview-character.mjs`.

## Verification

- Passed all script syntax checks, `src/*.js` ES-module checks, manifest validation (`37` unique characters, two models), `git diff --check`, and local Pages staging/web-copy checks.
- `node scripts/test-ingest-character.mjs`: **11/11 PASS** for default/explicit crop and preview instruction, malformed/out-of-range/duplicate failures with byte-identical manifest/sentinels, same-source reuse, and staged-validator failure before atomic replacement.
- Initial suite (superseded by repaired **21/21** below): `node scripts/test-preview-character.mjs` using real headless Google Chrome returned **17/17 PASS** for 37 ordered cards, lazy originals/crops, 28 deduplicated sources, isolated edit/invalid/reset/copy behavior, collapsed/on-demand model states and fallback, 390 px layout, fixed single-id behavior, CLI errors, `--keep`, and cleanup.
- All F005 test servers/processes and disposable directories were cleaned. Pre-existing unrelated servers were left untouched. No installed HTML/CSS validator was available, so that validation was not run.
- Headless `--disable-gpu` exercised explicit WebGL-unavailable handling rather than live model rendering; manual clipboard fallback was tested because async clipboard permission was denied. Both are allowed by the approved validation plan.
- Repair round 1: `scripts/test-preview-character.mjs` now passes **21/21**, including a copied `version:999` invalid-model fallback fixture, measured lazy activation of only `2/37` cards in a 700 px viewport before separate full coverage, and real error/rejection/console/resource listeners with no unexpected failures. Ingest regression and syntax/manifest/diff checks also passed; F005 temporary processes/directories were cleaned.
- Final-gate layout verification: preview suite still passed **21/21** with new wide/intermediate/narrow assertions. Inspected real 1600×1200 and 1000×1200 screenshots confirmed one character per row and side-by-side panels; 390×1200 confirmed vertical panel stacking and no horizontal overflow. Lazy activation, invalid-model fallback, crop/model behavior, single-id, lifecycle and cleanup regressed successfully. Syntax/manifest/diff checks passed.
- 3D-status UX verification: preview suite still passed **21/21** with badges populated before expansion, summary `2 valid / 35 missing / 0 invalid`, real invalid-fixture status/count coverage, and no overview-only UI in single-id mode. Inspected 1600×1100 and 390×1100 screenshots confirmed visible badges/header, preserved row/stacked layouts, clean wrapping and no overflow. Syntax/manifest/diff checks and cleanup passed. Badges appear after the already-required preview module loads; live WebGL remains untested in `--disable-gpu` mode.

## Review

- **FAIL (round 1):** The required copied invalid-model recipe fixture was not exercised. The tall overview iframe also fails to distinguish lazy from eager activation, and `noScriptErrors` in the overview harness is a placeholder rather than a real listener-based assertion. Production code looked correct on static review; repair the focused tests and rerun them before re-review.
- **PASS (round 2):** Independent static re-review confirmed real disposable invalid-model coverage, separately measured 700 px lazy activation before full coverage, genuine browser error listeners, and a structurally consistent 21/21 result. No blocking findings or regressions. Shell test rerun remained unavailable to the reviewer; disclosed WebGL/clipboard/HTML-CSS limitations are acceptable under the approved plan.
- **Final-layout revision PASS:** Review confirmed a single-track vertical overview in manifest order, geometry-based side-by-side/stacked assertions, no overflow at tested widths, unchanged single-id behavior, and preserved crop/lazy/model/lifecycle coverage. No blocking findings; the historical 17/17 report line is now explicitly marked superseded by 21/21.
- **3D-status revision PASS:** Independent review confirmed safe, accessible pre-expansion badges and correct counts using the shared non-building validator, including invalid fixtures and unchanged lazy/single-id behavior. Genuine DOM assertions support the 21/21 result; no blocking findings.

## Human decisions

_No decisions yet._

- 2026-12-28T14:20:47Z: Plan approved.

- 2026-12-28T14:52:32Z: Revision requested: Jeg ser at du har fått dette til teknisk. Men jeg tenker at hver blokk med originaltegning / utsnitt / 3D-modell for en karakter bør ligge horisontalt når det er tilstrekkelig plass i bredden i nettleservinduet, og at hver karakter får en linje for seg selv når man skal liste ut alle karakterene. Med andre ord, så tenker jeg at karakterene skal ligge i en vertikal liste (i den rekkefølgen de ligger i characters.json), og hver karakter får en blokk med originaltegning, utsnitt, 3D-modell som vises vedsiden av hverandre om det er plass (eller stables oppå hverandre om skjermen er for smal). Denne kommentaren gjelder for preview-character.mjs.

- 2026-12-28T15:14:50Z: Revision requested: Endring på preview-character.mjs. Status for 3D-modell er ikke tilgjengelig før jeg faktisk aktiverer 3D-modell. Dette gjør det umulig for utvikleren å raskt se hvilken karakter som har 3D-modell og hvilken som ikke har det. Det må derfor gjøres tydelig hvilken karakter som har 3D-modell og hvilken som ikke har dette. Jeg overlater til deg å foreslå en UX løsning for gjøre det lett å få overblikk over hvilke karakterer som har 3D-modell og hvilke karakterer som mangler 3D-modell.

- 2026-12-28T15:19:00Z: Final delivery approved.
