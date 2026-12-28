# ArtWorld 🎨

En liten interaktiv 3D-verden i nettleseren, bygget på håndtegnede karakterer
tegnet av ung kunstner. Gå rundt i en prosedyregenerert skog med bekk, sol og
årstider, og finn alle tegningene som står rundt i landskapet.

**▶ Spill her:** <https://janhh.github.io/artworld/> (publisert via GitHub Pages)

## Spillet

- **Førstepersonsmodus:** WASD/piltaster + mus (pointer lock med dra-fallback),
  spak + drag på touch-skjermer.
- **Finn karakterene:** 10 tegninger velges tilfeldig fra biblioteket hver
  runde. Når du kommer nær en karakter, vises originaltegningen i et vindu.
- **Årstidssyklus:** Sommer → høst → vinter → vår; landskap, lys og himmel
  farges om uten å bygge scenen på nytt. Årstiden lagres versjonsbundet i
  `localStorage`, sammen med innstillinger (alltid løp, inverter mus).
- Mobilvennlig og responsiv, fra liten skjerm til PC.

## Teknologi

- Ren **HTML/CSS + moderne JavaScript (ES-moduler)** og **Three.js** v0.160.0
  (medbragt i repoet, se `src/vendor/`) – ingen byggsteg eller rammeverk, og
  ingen avhengighet av eksterne CDN-er ved kjøring.
- Verdenen genereres deterministisk (høydekart, elv, trær, skyer); karakterene
  er som standard billboard-kort med utklipp fra originaltegningene. Enkelte
  karakterer kan i tillegg ha en gjennomgått 3D-modell bygget av enkle
  primitive former (se [`src/character-models.js`](src/character-models.js)).
- Alle ressursestier er relative, slik at siden fungerer under et subpath på
  GitHub Pages.

## Kjør lokalt

Krever en statisk webserver (ES-moduler og `fetch` fungerer ikke over `file://`):

```bash
python3 -m http.server 8000
# åpne http://localhost:8000
```

## Legge til en ny karakter

Nye mobilbilder legges i `assets/raw/` (HEIC er lokal arbeidsmappe og ignoreres
av git). Når et bilde er klart, legger `scripts/ingest-character.sh` til én
karakter om gangen:

```sh
scripts/ingest-character.sh \
  --source assets/raw/IMG_3259.HEIC \
  --id new-character \
  --name "Ny karakter" \
  --description "Kort beskrivelse av figuren." \
  --behavior roaming \
  --habitat land
```

`--crop` er valgfritt. Uten det lagres hele det normaliserte originalbildet
(`0,0,1,1`), og du kan finjustere utsnittet etterpå i forhåndsvisningen. For et
bestemt utsnitt med en gang:

```sh
scripts/ingest-character.sh \
  --source assets/raw/IMG_3259.HEIC \
  --id new-character \
  --name "Ny karakter" \
  --description "Kort beskrivelse av figuren." \
  --behavior roaming \
  --habitat land \
  --crop 0.1,0.1,0.3,0.4
```

Bytt id, navn og beskrivelse med figuren du legger til. Eksempelet gjenbruker
det allerede konverterte kyllingbildet, så det overskriver ingen originaler; en
helt ny HEIC konverteres automatisk første gang.

`--crop` er normalisert `x,y,width,height` fra øvre venstre hjørne av
originalbildet. `--behavior` er `roaming` eller `static`; `--habitat` er `land`
eller `water`. Skriptet:

- validerer argumenter, duplikate id-er og crop før det skriver noe,
- finner en HEIC-dekoder (`heif-convert`, ImageMagick med HEIC-støtte eller
  ffmpeg) uten å installere pakker,
- lager `assets/drawings/<basename>.png` og en web-JPEG som er maks 1100 px
  bred, og overskriver aldri eksisterende tegninger,
- legger til én oppføring i `src/characters.json` med atomisk JSON-oppdatering,
- kjører `scripts/validate-characters.mjs`,
- skriver ut `node scripts/preview-character.mjs <id>` for den nye karakteren.

Kjør kommandoen på nytt med ny `--id` og eventuelt et annet `--crop` for flere
figurer fra samme bilde; det eksisterende PNG/JPEG-paret gjenbrukes. Krever
`node`, `python3` og `ffmpeg`/`ffprobe`; HEIC-dekoding krever i tillegg
`heif-convert` (libheif) eller ImageMagick med HEIC-støtte.

### 3D-modell eller bildeutsnitt

Konvertering, stier, validering og manifest er automatisert, men tolkningen er
en gjennomgangsoppgave. En oppføring kan få en `model`-oppskrift bare når hele
kroppen er synlig i utsnittet, hovedformer og farger kan skilles, og tolkningen
kan reproduseres. Modellen er en stilisert tolkning av enkle volum – ikke en
nøyaktig rekonstruksjon av skjulte sider. Oppføringer uten `model`, eller med
en ugyldig oppskrift, vises som i dag med utklippet i bilderammen.
Nærhetsvinduet viser alltid hele originaltegningen.

Valider hele manifestet manuelt med:

```sh
node scripts/validate-characters.mjs
```

### Visuell validering av karakterer

`scripts/preview-character.mjs` lager en midlertidig nettside. Uten id vises
alle oppføringene i `src/characters.json` som kort, i manifestrekkefølge; med
id vises bare én karakter i full størrelse:

```sh
node scripts/preview-character.mjs
node scripts/preview-character.mjs giant-chick
node scripts/preview-character.mjs --id rainbow-cat --keep
```

Hvert kort viser originaltegningen, det nøyaktige utsnittet fra
`src/characters.json` og en modellpanel. Hver karakter får sin egen rad i
manifestrekkefølge. Original, utsnitt og modell vises ved siden av hverandre når
vinduet er bredt nok, og stables vertikalt på smale skjermer. Hvert kort har en
alltid synlig status for 3D-modellen (gyldig, mangler eller ugyldig oppskrift),
og oversikten viser en samlet telling. Statusen bruker samme validering som
modellbyggeren, men bygger ingen modell før panelet åpnes. I enkeltvisning
vises en gyldig Three.js-modell med en gang. I oversikten bygges modellen først
når panelet åpnes; lukkede paneler starter ingen renderer eller animasjonsløkke.
Oppføringer uten `model`, eller med en ugyldig oppskrift, viser en tydelig
bildeutsnitt-fallback i stedet.

Siden genereres i en tilfeldig mappe under `/tmp/opencode/`, kopierer hver
unike tegning bare én gang, og serveres på en ledig `127.0.0.1`-port. Åpne
adressen som skrives ut; dra for å rotere modellen, rull for å zoome, og bruk
Front/Side/Bak-knappene. `Ctrl+C` stopper serveren og sletter mappen. `--keep`
beholder mappen etter avslutning. Skriptet krever `node` og `python3`, og endrer
ingen originaler eller produksjonsfiler.

I utsnittspanelet kan du justere `x`, `y`, `width` og `height` direkte. Hver
gyldige endring tegner utsnittet på nytt og oppdaterer normaliserte verdier og
kilde-/visningsdimensjoner umiddelbart. Tomme eller ugyldige verdier (negative
`x`/`y`, `width`/`height` ≤ 0, eller et utsnitt utenfor `[0,1]`) gir en
feilmelding, mens det siste gyldige utsnittet blir stående. **Nullstill** setter
alle fire tilbake til verdiene som ble lest fra `src/characters.json` da siden
ble generert. **Kopier crop som JSON** legger de gjeldende, gyldige verdiene på
utklippstavlen som et JSON-objekt (for eksempel
`{ "x": 0.155, "y": 0.22, "width": 0.645, "height": 0.705 }`) klart til å
erstatte `crop`-verdien i manifestet. Ugyldige eller ufullstendige verdier
kopieres ikke; knappen viser da en feilmelding i stedet.

Hvert kort har sin egen crop-tilstand. Endringer i ett kort påvirker ikke
andre kort, heller ikke kort som deler samme originaltegning. Endringene finnes
bare i nettleserens minne og lagres ikke. Når du er fornøyd, kopierer du de
ønskede verdiene manuelt inn i `src/characters.json`. Last siden på nytt for å
starte fra manifestverdiene igjen.

## Mappestruktur

| Sti | Innhold |
|---|---|
| `index.html` | Inngangspunkt (HUD, meny, canvas) |
| `src/` | Spilllogikk: `main.js`, `world.js`, `characters.js`, `character-models.js`, `controls.js`, `seasons.js`, `settings.js`, `config.js`, `characters.json`, `styles.css` |
| `scripts/` | `ingest-character.sh` (HEIC → PNG/JPEG + manifest), `validate-characters.mjs` og `preview-character.mjs` (visuell kontroll) |
| `assets/drawings/` | Tegningene som PNG + lette `web/`-kopier og lisens (`LICENSE.md`) |
| `assets/raw/` | Rå kameroriginaler (HEIC) – kun lokalt, ikke i repoet |
| `.github/workflows/` | GitHub Pages-deploy (`pages.yml`) |
| `SPEC.md` | Beskrivelse av verden, karakterer og funksjoner |

## Lisenser

- **Kode:** MIT – se [`LICENSE.md`](LICENSE.md).
- **Kunstverkene** under `assets/drawings/` er artistens originalverk med
  alle rettigheter forbeholdt – se
  [`assets/drawings/LICENSE.md`](assets/drawings/LICENSE.md).
