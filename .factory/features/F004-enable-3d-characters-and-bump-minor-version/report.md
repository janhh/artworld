# Delivery report: F004

## Implementation

- Changed only `src/config.js`: `APP_VERSION` `1.1.2` → `1.2.0`. Reused the existing F001/F003 model selection, framed fallback, roaming yaw, grounding, discovery, and proximity integration without duplication.

## Verification

- Passed JSON parsing, manifest validation (`37` unique characters, two models), all `src/*.js` ES-module checks, `git diff --check`, and emulated Pages staging/manifest/web-copy checks.
- Real browser/factory harness passed 56/56 assertions: both modeled characters were grounded volumetric meshes without crop planes; absent/invalid models used textured three-plane framed fallback and camera billboarding; discovery and web-image paths remained intact.
- For both roaming models, measured travel along `+x/-x/+z/-z` aligned with transformed local `+z` front (`minDot=1.0000`, settled yaw lag `0.0000`) while retaining terrain grounding.
- Normal app at desktop and 390×844 displayed exactly `1.2.0`, loaded 37 drawings, enabled start, and produced no application console/network errors.
- Inspected ten focused screenshots: front/side/three-quarter views confirmed volume, eye-side/front versus tail, and grounding; ahead/side travel shots visually confirmed eyes lead measured movement for both models. No application errors occurred across these runs.
- Fallback visuals were assertion-checked rather than separately screenshotted. Mobile normal-app verification was DOM/console-based, and no human-played browser session was performed.

## Review

- **PASS:** Independent code and screenshot review found no blocking findings. Version binding, existing model/invalid-or-unmodelled fallback paths, and shortest-path travel-facing yaw support all acceptance criteria; inspected travel images corroborated the recorded 56/56 assertions.
- Reviewer could not rerun shell/diff checks. Fallback-card visuals and mobile normal-app behavior remain supported by builder assertions rather than separate reviewer screenshots; these are low-risk disclosed gaps for the version-only change.

## Human decisions

_No decisions yet._

- 2026-12-28T13:10:47Z: Plan approved.

- 2026-12-28T14:18:25Z: Final delivery approved.
