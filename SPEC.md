# ArtWorld – Spesifikasjon (SPEC.md)

## 1. Mål og konsept
En liten, vennlig interaktiv 3D-verden i nettleseren der spilleren utforsker i **førsteperson** (klassisk DOOM-følelse) og møter «levende» tolkninger av barnetegninger. Prosjektet skal kunne hostes statisk på GitHub Pages.

## 2. Verden og atmosfære
- **Stemning:** Lys, vennlig og åpen – skog, sol, små åser og bekker.
- **Terreng:** Sammenhengende høydekart/terreng med vannflate for bekk/elv og enkel lyssetting (himmel, sollys, lett tåke for dybde).
- **Plassering av karakterer:**
  - Hver tegning i `assets/drawings/` blir til en entitet/karakter i verden.
  - Plasseres tilfeldig (gjerne deterministisk med seed for reproduserbar testing), med **minimumsavstand** mellom hver entitet så spilleren må vandre gjennom landskapet for å oppdage neste.
  - Skal stå på terrengets høyde (ikke svevende eller begravd).

## 3. Karakterer og oppførsel
Begrepet «karakter» brukes bredt (både skapninger og landemerker/bygg).
- **Kreativ frihet:** Agentene kan eksperimentere med 3D-form, 2.5D/billboard-lag, farger og animasjoner så lenge sjarmen fra tegningen bevares.
- **Personlighet / bevegelsesprofiler:**
  - *Statisk landemerke* (f.eks. festning): Står i ro, evt. med subtile effekter (flagg, røyk, lys).
  - *Vandrende skapning* (f.eks. kanin): Beveger seg rolig i terrenget innenfor en radius, unngår å gå gjennom andre entiteter og følger terrenghøyden.
  - *Andre varianter* (ved behov): Stående/svaiende eller patruljerende.
- **Konfigurerbarhet:** En enkel manifest-fil (f.eks. `src/characters.json` eller metadata i kode) som kobler bildefil, tittel, rolle/type og evt. notater fra `notes.md`.

## 4. Styring og kamera
- **Førstepersons-kamera:**
  - Bevegelse: `WASD` / piltaster.
  - Utsyn: Mus (pointer lock) med fallback for tastatur/drag hvis pointer lock ikke er tilgjengelig.
  - Enkel kollisjon/grense mot kartkant og unngå at spilleren går rett gjennom store objekter.
- **Responsivt UI:** Skal fungere på både PC-skjerm og mindre skjermer (med enkle touch-/skjermkontroller eller tydelig melding hvis tastatur trengs).

## 5. Nærhetsvindu (Originaltegning)
- Når spilleren kommer innenfor en definert **nærhetsradius** til en karakter:
  - Vis et lite overlay-vindu som viser originaltegningen (og ev. tittel/kort bildetekst).
  - **Størrelse på PC:** Ca. 1/4 av skjermen (f.eks. hjørne-kort med maks bredde/høyde og responsiv skalering på mindre skjermer).
  - **Oppførsel:** Skjules automatisk så snart spilleren går utenfor radiusen. Hvis flere er innenfor, velg den nærmeste.

## 6. Teknisk avgrensning (GitHub Pages)
- Statisk frontend (HTML/CSS/JS + Three.js), kun relative stier (`./...`).
- Ingen backend eller krav om server-side prosessering ved kjøring.
- Skal laste uten konsollfeil når den åpnes via lokal HTTP-server eller GitHub Pages.

## 7. MVP (Første leveranse)
1. Grunnscene med terreng, bekk, himmel, sol og WASD + muse-look.
2. Minst 2–3 entiteter med ulik oppførsel (f.eks. én statisk festning og én bevegelig figur).
3. Fungerende nærhetsvindu (~1/4 skjerm på desktop) som åpnes og lukkes basert på avstand.
4. Enkel oversikt/HUD (f.eks. antall oppdagede karakterer og kort hjelpetekst).

## 8. Ikke med i v1 (bevisst utsatt)
- Flerspiller, avansert fysikkmotor eller kampsystem.
- Automatisk bilde-til-mesh-skulpturering som krever tunge eksterne API-er under bygg.
- Kompleks lydmiks (enkel valgfri stemningslyd kan komme senere).
