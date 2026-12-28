# ArtWorld – Grunnregler

## Mål
En liten interaktiv 3D-verden i nettleseren basert på håndtegnede karakterer, hostet på GitHub Pages. 

## Teknologi og arkitektur
- Bruk ren HTML, CSS og moderne JavaScript (ES-moduler) + Three.js (via CDN eller enkel bundle).
- Unngå tunge byggsteg (ingen Webpack/Next.js/React med mindre det blir eksplisitt godkjent).
- Alle filstier til bilder, skript og ressurser MÅ være relative (`./assets/...`), aldri absolutte (`/assets/...`), slik at siden fungerer på GitHub Pages.
- Spillet må fungere på tvers av ulike skjermstørrelser, typisk fra mobil (liten) til PC skjerm (stor).
- Dersom det savnes verktøy for å gjennomføre oppgaven på utviklingsmaskin, stopp opp og vurder alternativer sammen med utvikler.
- Etter at en feature er implementert, verifisert, gjennomgått og sluttgodkjent av utvikleren, commit til lokalt Git-repo med en kort og presis oppsummering. Ikke bytt branch automatisk; commit på den branchen utvikleren har valgt.

## Verifisering

- Ved JavaScript-endringer, kjør `for file in src/*.js; do node --input-type=module --check < "$file" || exit 1; done`. stdin og `--input-type=module` er nødvendig fordi prosjektet bruker ES-moduler uten `package.json`.
- Nye barnetegninger må ha en weboptimalisert variant under `assets/drawings/web/`. Kjør stegene `Prepare static site` og `Verify drawings have web copies` fra `.github/workflows/pages.yml` lokalt for å kontrollere manifestet og web-kopiene.
- Ved relevante UI-, 3D- eller ressursendringer, start en lokal HTTP-server og valider den aktuelle featuren i headless Chrome/Chromium. Kontroller både funksjonen og konsollen, ikke bare at HTML returneres.
- En enkel lastesjekk kan bruke `python3 -m http.server 8000 --bind 127.0.0.1` og `google-chrome --headless --disable-gpu --no-first-run --user-data-dir=/tmp/opencode/artworld-chrome --enable-logging=stderr --dump-dom http://127.0.0.1:8000/`.
- Bruk en faktisk validator for HTML/CSS hvis den allerede er tilgjengelig. Rapporter ellers kontrollen som ikke kjørt; en visuell gjennomgang er ikke syntaksvalidering.
- Rapporter alltid faktiske kommandoer og resultater. Kontroller som ikke er kjørt, skal aldri beskrives som bestått.

## Mappestruktur
- `index.html` – inngangspunkt
- `src/` – JS-logikk (`world.js`, `characters.js`, `controls.js`)
- `assets/raw/` – originale tegninger (ikke slett eller overskriv originaler)
- `assets/drawings/` – PNG versjon av tegninger og en tekstfil som beskriver innholdet i bildefilene (ikke slett eller overskriv)
- `SPEC.md` – beskrivelse av verden, karakterer og funksjoner

## Arbeidsregler for agenter
- Gjør små, avgrensede endringer – én oppgave av gangen.
- Ikke installer nye pakker eller kjør destruktive kommandoer uten å spørre først.
- Hold koden lesbar og godt kommentert på engelsk (UI-tekst kan være norsk).
- Verifiser at det ikke er syntaksfeil eller brukne relative stier før du sier deg ferdig.
