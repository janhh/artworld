# F006: Add 3D models for nineteen characters

## Original request

Jeg ønsker at du skal generere 3D-modeller av karakterene med ID `heart-balloon`, `red-nailed-hand`, `sparkling-kitten`, `heart-bunny`, `winking-lion`, `tiny-unicorn-cat`, `winged-squishmallow-unicorn`, `overalls-rodent`, `ballerina`, `four-legged-rooster`, `winged-guinea-pig-unicorn`, `rabbit-mother`, `rabbit-children`, `winged-hamster-unicorn`, `forest-dinosaur`, `seal-pair`, `pumpkin-cat`, `halloween-goth-girl`, `pomni`. Bruk all tilgjengelig informasjon om hver karakter for å generere 3D-modell, f.eks. om bildeutsnitt er vanskelig å tyde så legg mer vekt på karakterens beskrivelse. Dersom det er vanskelig å lage en presis 3D-modell av en karakter så er det lov å gå videre til neste karakter istedenfor å sette seg fast. Lag en oppsummering om de karakterene som ble problematiske. Dette er en endring hvor versjonsnummer konstanten kan oppdateres med en minor-versjon (semver).

## Scope

- Attempt all 19 requested entries, in request order, using their inspected manifest metadata, descriptions/notes, and the 15 relevant source drawings. Add each successful recipe directly to that entry in `src/characters.json`.
- Use only model schema version 1 and its existing `sphere`, `box`, `cylinder`, and `cone` primitives, with at most 40 parts per entry. Follow `giant-chick` and `rainbow-unicorn`: y-up local coordinates, face/front details toward +z, real x/y/z volume, connected silhouettes, and geometry normalized and grounded by the existing builder.
- Preserve every entry's id, source file, crop, name, description, behavior, and habitat. Models replace only the in-world crop card when valid; the original-drawing proximity window remains unchanged.
- Keep `rabbit-children` as three visually distinct children in one recipe and `seal-pair` as both seals in one recipe, so each existing manifest entity moves as a coherent group without new behavior code. Do not merge the separate `rabbit-mother` entry or duplicate the two views in `IMG_3267.png` into two guinea pigs.
- Bump `APP_VERSION` in `src/config.js` from `1.2.0` to `1.3.0`.
- Record a concise per-character outcome (`modeled` or `skipped`), important simplifications, and the reason for every problematic/skipped character in this feature's `report.md`.
- Production changes are content-only. If the existing preview regression test is run, permit only its hard-coded model-count assertion in `scripts/test-preview-character.mjs` to be derived from the manifest; do not change preview/runtime behavior.

## Out of scope

- New primitive types, model-schema versions, animation, following/group AI, gameplay, rendering, UI, height, collision, or placement changes.
- Changes to `src/character-models.js`, `src/characters.js`, `scripts/preview-character.mjs`, assets, crops, drawing notes, other manifest entries, or the existing `rainbow-unicorn` recipe. The later user revision permits only the documented giant-chick foot removal/leg grounding in criterion 11.
- New dependencies, build tooling, imported meshes/textures, automatic image-to-mesh conversion, or production verification harnesses.
- Exact hidden-side reconstruction, photorealism, backgrounds unrelated to the named character, or blocking the batch on a difficult entry.
- Automatic commit, deployment, or factory state/report updates beyond the required implementation report.

## Acceptance criteria

1. [ ] Each of the 19 requested entries was attempted and ends with either a valid reviewed version-1 recipe or an unchanged fallback plus a documented skip; all other manifest content and the pre-existing rainbow-unicorn recipe are unchanged. Giant-chick is unchanged except for the explicit foot removal/grounding revision in criterion 11.
2. [ ] Every added recipe passes `node scripts/validate-characters.mjs`, uses 1–40 supported parts, has genuine depth and a coherent +z face/front, and is grounded without unintended floating, burial, detached parts, or severe intersections at rest.
3. [ ] Front/side/back preview review finds each accepted model recognizable from its crop and description, prioritizing the listed defining traits; unclear details are description-led stylizations rather than invented precision.
4. [ ] `rabbit-children` visibly contains all three described children (wink/tooth, carrot, squint). Final-gate revision: `seal-pair` contains one dark and one light seal with parallel longitudinal axes, both heads leading toward local +z and clear separation between bodies/tails; both entries remain single roaming manifest entities in their current habitats.
5. [ ] Existing static/roaming and land/water behavior is unchanged, including the heart balloon's static hover/string composition, and the application loads without new console/resource errors.
6. [ ] `APP_VERSION` is exactly `1.3.0`; verification evidence and a concise 19-character outcome/problematic summary appear in `report.md`.
7. [ ] Final-gate revision: `halloween-goth-girl` has one continuous cat tail attached to the rear of the torso, without detached/floating segments, while all unrelated recipes and metadata remain unchanged.
8. [ ] Second final-gate revision: `pumpkin-cat` has one continuous overlapping tail attached inside the rear body; `winged-guinea-pig-unicorn` has its joined bow lobes/knot overlapping the horn base rather than floating; `four-legged-rooster` retains four legs while its comb ridge runs along local z from the back of the head toward the +z beak. Unrelated recipes/metadata remain unchanged.
9. [ ] Third final-gate revision: `four-legged-rooster` has two coherent eyes/highlights and exactly four grounded legs whose shins attach to ankle/heel joints rather than middle toes, with the toe assembly attached below each ankle. `ballerina` has two continuous shoulder-attached arm arcs clearly above the hair, with hands meeting at the top center and no broken/floating/hair-colliding arm segments. Unrelated recipes/metadata remain unchanged.
10. [ ] Final rooster-leg simplification (supersedes all ankle/foot/toe requirements): remove every ankle/heel/foot-base and toe part. Retain exactly four existing leg/shin cylinders and all unrelated rooster parts; extend the cylinders downward without moving their upper attachment so each bottom contacts local y=0. Do not add replacement feet. All unrelated recipes/metadata remain unchanged.
11. [ ] Final giant-chick simplification: remove all six foot/toe boxes while retaining both existing leg cylinders and every unrelated part. Preserve upper-body attachment and ensure both cylinder bottoms contact local y=0, extending them only if necessary; do not add replacement feet. All unrelated recipes/metadata remain unchanged.
12. [ ] Final ballerina/rodent refinement: lower both ballerina arm attachments below the ears to the head-base/neck region while retaining continuous lengthened arcs and joined hands above the hair. Keep the rodent tail rear-attached with overlapping joined sections; front-heart requirements are superseded by criterion 13. All unrelated recipes/metadata remain unchanged.
13. [ ] Final rodent simplification: remove all six parts forming the two front hearts without replacements. Place the two existing yellow buttons on the front surface of the blue/gray overall panel near its upper-left/upper-right corners. Keep the inner tail rear-attached and position the outer cylinder's proximal start in physical contact/slight overlap with the inner cylinder's distal tip, verified from transformed geometry. All unrelated recipes/metadata remain unchanged.
14. [ ] Final cat/lion refinement: enlarge/broaden and splay both tiny-unicorn-cat ears so their projection from the head is comparable to the horn while remaining attached and symmetric. Keep winking-lion's tail base/body/face unchanged and move the brown tuft sphere into measured physical overlap with the transformed distal tail tip. All unrelated recipes/metadata remain unchanged.
15. [ ] Final sparkling-kitten refinement: remove all three pink neck-heart primitives and replace them with one larger round pink sphere embedded in the belly so only a rounded pink cap protrudes in front. Enlarge/broaden both attached symmetric ears substantially while preserving eyes, sparkles, body and grounding. All unrelated recipes/metadata remain unchanged.
16. [ ] Final hand/balloon simplification: remove all six pink side-heart primitives from red-nailed-hand without replacements while retaining palm/wrist, five fingers and five red nails. Replace heart-balloon's heart lobes/point with one ordinary round red balloon volume connected to the unchanged accepted wavy grounded string. All unrelated recipes/metadata remain unchanged.
17. [ ] Final handedness correction: mirror red-nailed-hand's existing thumb and red nail across the palm center so the +z front reads as the drawing's left hand. Keep thumb attached and nail front-facing; preserve the other four fingers/nails, palm/wrist/knuckles, absent hearts, 16 parts and grounding. All unrelated recipes/metadata remain unchanged.

## Implementation plan

1. **Apply a bounded attempt/review/skip loop.** For each ID below, make one economical initial recipe, run manifest validation, and compare its original/crop with Front/Side/Bak in `scripts/preview-character.mjs`. Allow one focused correction/simplification pass. If it is still unrecognizable, structurally misleading, or cannot fit 40 parts, omit that entry's `model`, keep its crop fallback, record the concrete problem, and continue; do not weaken validation or repeatedly rework it.
2. **Author recipes in `src/characters.json` using these reviewed priorities.** Reuse established eye/highlight, cone-horn, limb, and segmented-tail patterns; approximate hearts with two rounded lobes plus a downward point and curves/sparkles with a few rotated primitives. Spend parts on silhouette and expression before decoration.

   | ID | Essential interpretation and main constraint |
   |---|---|
   | `heart-balloon` | Red heart balloon, long wavy thin string reaching the base; upper heart may hover while the complete static composition is grounded. |
   | `red-nailed-hand` | Thick upright palm/wrist relief, five separated fingers with five red nails on +z, one pink heart on each side; avoid a flat card. |
   | `sparkling-kitten` | Pale kitten, large glossy eyes, pink ears/belly/details, small limbs, and a few crossed-box star sparkles. |
   | `heart-bunny` | White rabbit with long pink-lined ears, heart pupils and large belly heart, arms/feet, and a fluffy rear tail. |
   | `winking-lion` | Orange face/body, scalloped brown mane, pink cheeks, one glossy open eye and one thin closed eye, with a readable tail/body. |
   | `tiny-unicorn-cat` | Small white cat with rainbow horn; omit the giant chick and henhouse. |
   | `winged-squishmallow-unicorn` | Soft rounded body, glossy eye/wink, rainbow horn and broad butterfly wings; add three yellow stars only within budget. |
   | `overalls-rodent` | Round rodent, bow and pink cheeks, overalls with yellow fasteners/heart pockets, small ears/feet and long tail. |
   | `ballerina` | Hair/head with closed eyes, arms arced overhead from simple segments, wide cone-like skirt, legs and crossed-lace ballet shoes. |
   | `four-legged-rooster` | Raised head, open beak, red comb, splayed tail feathers, and exactly four visible grounded legs. |
   | `winged-guinea-pig-unicorn` | One round guinea pig using both drawn views as references; huge eyes, horn, red bow and red butterfly wings. |
   | `rabbit-mother` | One larger static white rabbit with long ears, serious glossy eyes, cheeks/whiskers and grounded body; background rainbow is secondary. |
   | `rabbit-children` | Three smaller rabbits in one grounded cluster, each with ears and its own wink/large tooth, carrot, or contented squint. |
   | `winged-hamster-unicorn` | Round hamster with huge eye(s), pink cheeks, horn/bow, wings, belly heart and paw-like feet; simplify wing heart markings. |
   | `forest-dinosaur` | Friendly round head and large eyes, small body/arms/feet and substantial curved tail; omit forest trees. |
   | `seal-pair` | Final revision supersedes the initial opposed arrangement: dark and light elongated seals lie parallel with heads toward +z and clear body/tail separation, each with flippers and tail; omit scenery. |
   | `pumpkin-cat` | Orange rounded/ribbed pumpkin body, cat ears and large eyes, green stem and a segmented curled tail. |
   | `halloween-goth-girl` | Gray hair and cat ears/tail, blue eyes, tiny fangs, dark red-trimmed outfit and pumpkin bucket; simplify clothing/hair and skip rather than overfit. |
   | `pomni` | Large-eyed small figure, split red/blue suit and two-pronged jester hat, yellow hat pompoms, simple hands and mismatched red/blue feet. |

3. **Review groups and grounding explicitly.** Ensure every figure in a multi-figure recipe has its own lowest contact near the common base and remains legible after whole-model normalization; keep the children/seals close enough to read as one entry. Check static models with zero yaw and roaming models facing travel direction.
4. **Update release metadata and test expectation.** Change only `APP_VERSION` to `1.3.0` in `src/config.js`. Make the preview test's existing `2 valid / 35 missing` summary assertion compute counts from the loaded manifest so skips do not require brittle numeric edits.
5. **Verify incrementally and finally.** Validate after each recipe, visually review all accepted models, run the checks below, then fill `report.md` with per-ID outcomes, simplifications/problems, commands and actual results. A documented skip is not a batch failure; an invalid or unreviewed added recipe is.

## Risks and open questions

- **Part cap/detail:** Three rabbits, two seals, the hand, and the goth girl are most likely to exceed 40 parts or become cluttered. Use shared visual motifs but independent part counts, omit background decoration, and apply the bounded skip rule.
- **Primitive fidelity:** Hearts, wavy strings, winks, hair, lace, wings, and curved tails are approximations. Preserve expression/silhouette rather than adding many tiny parts or claiming exact geometry.
- **Grounding/motion:** Builder normalization grounds the initial bounding box, while existing pivot bob/roaming still applies. Review at rest and in the app; do not introduce special animation to compensate.
- **Group behavior:** A single recipe keeps children/seals together but they roam and rotate as one rigid group. This is the intentional no-new-runtime interpretation of the request.
- **Test sensitivity:** `scripts/test-preview-character.mjs` currently hard-codes two valid and 35 missing models; without the narrow test-only count fix it will report a false regression after this content batch.
- **Open questions:** None critical; the user explicitly permits documented skips, and unclear anatomy should be resolved conservatively from descriptions.

## Validation approach

1. Run `node scripts/validate-characters.mjs`; require all ids/crops/assets and every retained recipe to pass, with zero invalid requested recipes and the modeled count matching the report.
2. Run `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done` after the config change, and `node scripts/test-preview-character.mjs` after its count-only test maintenance.
3. Run `node scripts/preview-character.mjs --keep`. In the generated browser overview, confirm the summary and crop/original pairing, then open every requested accepted model and inspect Front/Side/Bak at desktop and narrow widths. Check recognition, +z facial details, actual depth, connected parts, grounding, four rooster legs, three rabbit children, and two opposed seals; record each outcome. Use per-ID preview (`node scripts/preview-character.mjs <id> --keep`) for corrections.
4. For practical all-model browser smoke coverage, use a disposable harness only under `/tmp/opencode/` against the real manifest/builder to construct every accepted requested recipe, assert finite nonzero x/y/z bounds and minimum y approximately zero, and collect browser console/resource errors and preview screenshots. Do not add this harness to production or treat a DOM-only load as visual approval.
5. Smoke-test the actual app using `python3 -m http.server 8000 --bind 127.0.0.1` and the documented headless Chrome/Chromium command with a profile under `/tmp/opencode/`; confirm `1.3.0`, successful startup, model/fallback rendering, and no unexpected console/resource failures. Since normal rounds randomly select 10 characters, rely on the all-model preview/harness for complete model coverage and report that distinction honestly.
6. No drawing ingestion is involved, so no new web copies are needed; nevertheless the manifest validator must confirm all existing PNG/web-JPEG paths remain present. Record any unavailable browser/WebGL or unrun check as not run, never as passed.
