# Nettversjoner av tegningene

Lette JPEG-kopier (maks 1100 px brede) av PNG-filene i mappen over. De brukes av
3D-kortene og nærhetsvinduet fordi originalene er flere megabyte store.

Originalene i `assets/drawings/*.png` er fasiten og skal ikke slettes eller
overskrives. Nye tegninger legges til med innhøstingsskriptet, som lager både
PNG, web-JPEG og manifestoppføringen i én kommando:

```sh
scripts/ingest-character.sh --source assets/raw/IMG_3259.HEIC \
  --id new-character --name "Ny karakter" \
  --description "…" --behavior roaming --habitat land \
  --crop 0.1,0.1,0.3,0.4
```

`--crop` er normalisert `x,y,width,height` fra øvre venstre hjørne. Skriptet
gjenbruker et eksisterende PNG/JPEG-par dersom samme bilde skal gi flere
karakterer, og overskriver aldri filene her.

Etterpå må en menneske/AI-gjennomgang avgjøre om figuren kan tolkes som en
komplett kropp. Bare da legges en gjennomgått `model`-oppskrift inn i
`src/characters.json` (se rot-README og `src/character-models.js`). Uten
`model` vises utklippet som før, og nærhetsvinduet viser alltid hele
originaltegningen.

Valider manifest og kopier med:

```sh
node scripts/validate-characters.mjs
```

For en visuell kontroll av original, manifestets utsnitt og eventuell 3D-modell:

```sh
node scripts/preview-character.mjs giant-chick
```

Skriptet lager en midlertidig nettside under `/tmp/opencode/` og serverer den
lokalt. `Ctrl+C` stopper serveren og rydder opp; se rot-README for detaljer.
