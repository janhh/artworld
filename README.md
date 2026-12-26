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
  er billboard-kort med utklipp fra originaltegningene.
- Alle ressursestier er relative, slik at siden fungerer under et subpath på
  GitHub Pages.

## Kjør lokalt

Krever en statisk webserver (ES-moduler og `fetch` fungerer ikke over `file://`):

```bash
python3 -m http.server 8000
# åpne http://localhost:8000
```

## Mappestruktur

| Sti | Innhold |
|---|---|
| `index.html` | Inngangspunkt (HUD, meny, canvas) |
| `src/` | Spilllogikk: `main.js`, `world.js`, `characters.js`, `controls.js`, `seasons.js`, `settings.js`, `config.js`, `characters.json`, `styles.css` |
| `assets/drawings/` | Tegningene som PNG + lette `web/`-kopier og lisens (`LICENSE.md`) |
| `assets/raw/` | Rå kameroriginaler (HEIC) – kun lokalt, ikke i repoet |
| `.github/workflows/` | GitHub Pages-deploy (`pages.yml`) |
| `SPEC.md` | Beskrivelse av verden, karakterer og funksjoner |

## Lisenser

- **Kode:** MIT – se [`LICENSE.md`](LICENSE.md).
- **Kunstverkene** under `assets/drawings/` er artistens originalverk med
  alle rettigheter forbeholdt – se
  [`assets/drawings/LICENSE.md`](assets/drawings/LICENSE.md).
