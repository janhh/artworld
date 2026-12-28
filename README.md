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
  --habitat land \
  --crop 0.1,0.1,0.3,0.4
```

Bytt id, navn, beskrivelse og crop med figuren du legger til. Eksempelet
gjenbruker det allerede konverterte kyllingbildet, så det overskriver ingen
originaler; en helt ny HEIC konverteres automatisk første gang.

`--crop` er normalisert `x,y,width,height` fra øvre venstre hjørne av
originalbildet. `--behavior` er `roaming` eller `static`; `--habitat` er `land`
eller `water`. Skriptet:

- validerer argumenter, duplikate id-er og crop før det skriver noe,
- finner en HEIC-dekoder (`heif-convert`, ImageMagick med HEIC-støtte eller
  ffmpeg) uten å installere pakker,
- lager `assets/drawings/<basename>.png` og en web-JPEG som er maks 1100 px
  bred, og overskriver aldri eksisterende tegninger,
- legger til én oppføring i `src/characters.json` med atomisk JSON-oppdatering,
- kjører `scripts/validate-characters.mjs`.

Kjør kommandoen på nytt med ny `--id` og et annet `--crop` for flere figurer
fra samme bilde; det eksisterende PNG/JPEG-paret gjenbrukes. Krever `node`,
`python3` og `ffmpeg`/`ffprobe`; HEIC-dekoding krever i tillegg `heif-convert`
(libheif) eller ImageMagick med HEIC-støtte.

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

### Visuell validering av én karakter

`scripts/preview-character.mjs` lager en midlertidig nettside som viser
originaltegningen, det nøyaktige utsnittet fra `src/characters.json` og – når
oppføringen har en `model` – en interaktiv Three.js-modell:

```sh
node scripts/preview-character.mjs giant-chick
node scripts/preview-character.mjs rainbow-cat --keep
```

Siden genereres i en tilfeldig mappe under `/tmp/opencode/`, kopierer bare de
nødvendige filene, og serveres på en ledig `127.0.0.1`-port. Åpne adressen som
skrives ut; dra for å rotere modellen, rull for å zoome, og bruk
Front/Side/Bak-knappene. `Ctrl+C` stopper serveren og sletter mappen. `--keep`
beholder mappen etter avslutning. Skriptet krever `node` og `python3`, endrer
ingen originaler eller produksjonsfiler, og viser en tydelig melding når
karakteren ikke har noen modell (eller oppskriften er ugyldig).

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
