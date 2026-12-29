# Delivery report: F008

## Implementation

- Changed only `src/characters.json`: added version-1 primitive recipes for `ragdoll-cat` (37 parts) and `dog-with-neckerchief` (39 parts), based on their drawings, crops, and descriptions.
- Preserved unrelated entries, both characters' metadata/crops/behavior, runtime code, assets, and verification tooling.
- Multi-angle visual refinement covered front, both sides, back, and three-quarter views. Both models have positive volume and grounded geometry. Remaining cosmetic limitations are segmented sphere-chain tails and a slight seam in the dog's two-lobe blaze.

## Verification

- `python3 .factory/tools/verify.py F008 static` — PASS on final content; profile `static`, SHA-256 `b156c8741ea02df579824b496b9e316dfec16fb7740961083756a962b0a4ff44`. ES-module syntax (14 files), manifest/ingest checks, Pages staging, 30 web copies, cleanup, and diff checks passed.
- `python3 .factory/tools/verify.py F008 browser` — PASS on final content; profile `browser`, SHA-256 `02e6765b8e48123c3563205b10c7fd948fb43055684e08f3dec4e31acf83a7a2`. Twenty preview checks and real-app startup/HUD/canvas/resource/console smoke passed.
- `node check.mjs` in `/tmp/opencode/f008-visual` — saved 12 final-content images across front, side, back, opposite-side, and three-quarter views; cat/dog min y = 0 and coherent proportions/attachments were visually reviewed.
- `node /tmp/opencode/f008-world/check.mjs` — PASS, 53/53 checks. Both entries render as meshes with no fallback cards; cat remains static and dog roams on land with terrain grounding; original/crop/model pairing, resources, and clean console verified.
- No `trust_required`, `trust_rejected`, or `not_in_plan` outcome occurred.

## Review

- PASS: no blocking findings. Reviewer inspected both final recipes at `src/characters.json:998-1039` and `src/characters.json:1049-1092`, their visual evidence, scope, acceptance criteria, and trusted profile records. Both models use supported primitives within the part cap, preserve metadata/behavior, match the defining crop features, and have grounded positive-volume geometry.
- Static/browser hashes match trusted records, with no profile/script changes recorded. Reviewer directly inspected rendered images/metrics but did not independently rerun git, browser, world, or preview commands; the change-scope claim relies on the passing static profile's diff checks.

## Human decisions

_No decisions yet._

- 2026-12-29T22:39:08Z: Plan approved.

- 2026-12-29T22:49:25Z: Final delivery approved.
