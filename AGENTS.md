# ArtWorld – Grunnregler

## Mål
En liten interaktiv 3D-verden i nettleseren basert på håndtegnede karakterer, hostet på GitHub Pages. 

## Teknologi og arkitektur
- Bruk ren HTML, CSS og moderne JavaScript (ES-moduler) + Three.js (via CDN eller enkel bundle).
- Unngå tunge byggsteg (ingen Webpack/Next.js/React med mindre det blir eksplisitt godkjent).
- Alle filstier til bilder, skript og ressurser MÅ være relative (`./assets/...`), aldri absolutte (`/assets/...`), slik at siden fungerer på GitHub Pages.
- Spillet må fungere på tvers av ulike skjermstørrelser, typisk fra mobil (liten) til PC skjerm (stor).
- Dersom det savnes verktøy for å gjennomføre oppgaven på utviklingsmaskin, stopp opp og vurder alternativer sammen med utvikler.
- Etterhvert som feature blir ferdigstilt, commit til lokal git repository med kort og presis oppsummering i melding om hva som er oppdatert.
- Opprettet initiell GitHub Workflow fil for å publisere programmet til GitHub Pages, oppgaven omfatter ikke testing og validering av GitHub Workflow da det rekker å få opp en filstruktur og initielt oppsett i første omgang.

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
