# F004: Enable 3D characters and bump minor version

## Original request

Det finnes nå to karakterer i characters.json som har fått en "kropp" / 3D modell. Jeg ønsker at disse skal tas i bruk i ArtWorld; når en karakter har en 3D modell så skal denne vises i stedenfor ett crop / utsnitt av originalbilde med bilderamme. Visning av crop / utsnitt av originalbilde i bilderamme skal være fallback dersom karakteren ikke har en 3D modell. Karakterer som har roaming egenskap og har 3D modell må bevege kroppen i den retningen karakteren beveger seg. Det vil si at framsiden av karakteren (typisk den siden øynene befinner seg) må peke i den retningen karakteren går. Det er en stor milepæl å introdusere 3D modeller i ArtWorld, så APP_VERSION konstant må også oppdateres med ny minor-versjon (semver).

## Scope

- Complete the 3D-character milestone with the required semver minor release: change `APP_VERSION` from `1.1.2` to `1.2.0`, resetting the patch component.
- Verify the existing integration from accepted F001/F003: `giant-chick` and `rainbow-unicorn` already have reviewed recipes with their eyes/front toward local `+z`; `createCharacterField` already selects those real meshes, retains framed cards for absent/invalid models, and turns roaming models with `atan2(dx, dz)`.
- Retain the existing proximity drawing, discovery, collision, habitat, grounding, and version-driven start-screen display while regression-checking the integrated behavior.

## Out of scope

- Rewriting the working model factory, model/card selection, fallback, roaming, or yaw implementation.
- Changing either reviewed recipe, crops, drawings, other manifest entries, or the random ten-character selection so that both models always appear in a normal round.
- New model types, animation rigs, gameplay changes, storage migration, dependencies, or checked-in browser-test infrastructure.

## Acceptance criteria

1. `src/config.js` exports `APP_VERSION === "1.2.0"`; the normal start screen displays exactly `1.2.0` through the existing `#app-version` binding, with no separately hardcoded version.
2. In a real browser-created character field containing the two existing modeled entries, each selected entity has `isModel === true` and a visible, grounded `character-model` made of volumetric primitive meshes with positive width, height, and depth. Neither model uses the framed crop planes or camera billboarding.
3. An otherwise valid entry without `model`, and an entry with an invalid/unsupported model recipe, each load successfully with `isModel === false` and the existing textured rim/frame/face crop-card fallback; their presence does not prevent either valid model from rendering.
4. For both roaming models, after turning settles, the world-space local `+z` front (the side containing the eyes) aligns with the measured horizontal position delta, not merely the requested target. This holds for travel in opposing and perpendicular directions while the model remains terrain-grounded; card fallback continues to face the camera.
5. Focused world rendering and a normal-app smoke test produce no uncaught application errors, missing required resources, or fatal overlay. Existing drawing/proximity and discovery behavior remains intact.

## Implementation plan

1. **Make the sole expected production change in `src/config.js`:** bump `APP_VERSION` to `1.2.0`. Leave `src/main.js`, `src/settings.js`, and `src/seasons.js` unchanged because they already derive display/storage behavior from that constant.
2. **Preserve the completed integration:** do not duplicate changes in `src/characters.js`, `src/character-models.js`, or the two recipes in `src/characters.json`. Exercise those real modules with disposable verification fixtures under `/tmp/opencode/`, then review the final diff to confirm that no unrelated production behavior changed.

## Risks and open questions

- **Risk:** A normal round randomly selects only ten entries, so it cannot reliably demonstrate both models. Use an explicit fixture containing both models plus fallback cases for focused checks, and use the normal app separately as a smoke test.
- **Risk:** Checking only `desiredYaw` or the target vector could hide reversed fronts or stationary turning. The browser assertion must use actual before/after positions and the transformed model front; screenshots must corroborate that the eyes lead.
- **Risk:** The version bump intentionally rotates the existing version-scoped settings/season keys. Preserve the current stale-key behavior rather than adding migration in this feature.
- **Open questions:** None. Semver makes `1.1.2 → 1.2.0` unambiguous, and the requested runtime integration is already present.

## Validation approach

- Run the existing static checks and require success:
  - `python3 -m json.tool src/characters.json >/dev/null`
  - `node scripts/validate-characters.mjs` (expect 37 characters and two models)
  - `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`
  - `git diff --check`
- Run the existing `Prepare static site`, `Validate character manifest`, and `Verify drawings have web copies` steps from `.github/workflows/pages.yml` locally against the staged static copy.
- Build a disposable browser module harness under `/tmp/opencode/artworld-f004-world/` that imports the real Three.js, `createCharacterField`, and model factory. Pass a deterministic four-entry manifest containing `giant-chick`, `rainbow-unicorn`, unmodelled `rainbow-cat`, and a unique-id clone with an invalid model version/empty parts. Use actual drawing assets and a controlled world for movement assertions.
- In that harness, inspect the scene graph and render front/side/three-quarter screenshots: assert two `character-model` groups with only supported volumetric mesh primitives, no model crop-frame planes, and two three-plane framed fallback cards with textures. Check positive model bounds, `y=0` grounding, fallback billboarding, discovery, and the original-image proximity path.
- For each modeled roamer, set controlled targets along `+x`, `-x`, `+z`, and `-z`; advance `field.update` with small fixed time steps until yaw converges. For each moving sample, normalize the measured `(newPosition-oldPosition)` on xz and compare it with world-space `(0,0,1)` transformed by the model pivot; require near-parallel alignment and confirm in a front screenshot that the eyes face travel. Include a direction reversal to exercise shortest-path turning.
- Serve the harness and normal site separately with `python3 -m http.server 8000 --bind 127.0.0.1` (use another local port if needed). Use `google-chrome --headless --disable-gpu --no-first-run --user-data-dir=/tmp/opencode/artworld-f004-chrome --enable-logging=stderr --dump-dom <url>` for load smoke checks, and a disposable Chrome DevTools Protocol driver under `/tmp/opencode/` for assertions and screenshots.
- On the normal page, import/read the real `APP_VERSION`, assert `#app-version` is `1.2.0`, confirm the manifest loads and start button becomes enabled, and inspect console, exceptions, failed requests, and HTTP statuses at desktop and approximately 390 px mobile widths. Record any unavailable visual/browser check explicitly rather than claiming it passed.
