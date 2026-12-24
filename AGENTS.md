# ArtWorld – Grunnregler

## Mål
En liten interaktiv 3D-verden i nettleseren basert på håndtegnede karakterer, hostet på GitHub Pages.

## Teknologi og arkitektur
- Bruk ren HTML, CSS og moderne JavaScript (ES-moduler) + Three.js (via CDN eller enkel bundle).
- Unngå tunge byggsteg (ingen Webpack/Next.js/React med mindre det blir eksplisitt godkjent).
- Alle filstier til bilder, skript og ressurser MÅ være relative (`./assets/...`), aldri absolutte (`/assets/...`), slik at siden fungerer på GitHub Pages.

## Mappestruktur
- `index.html` – inngangspunkt
- `src/` – JS-logikk (`world.js`, `characters.js`, `controls.js`)
- `assets/drawings/` – originale/behandlede tegninger (ikke slett eller overskriv originaler)
- `SPEC.md` – beskrivelse av verden, karakterer og funksjoner

## Arbeidsregler for agenter
- Gjør små, avgrensede endringer – én oppgave av gangen.
- Ikke installer nye pakker eller kjør destruktive kommandoer uten å spørre først.
- Hold koden lesbar og godt kommentert på engelsk (UI-tekst kan være norsk).
- Verifiser at det ikke er syntaksfeil eller brukne relative stier før du sier deg ferdig.
