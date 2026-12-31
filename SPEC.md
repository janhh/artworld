# ArtWorld – Spesifikasjon (SPEC.md)

## 1. Mål og konsept
En liten, vennlig interaktiv 3D-verden i nettleseren der spilleren utforsker i **førsteperson** (klassisk DOOM-følelse) og møter «levende» tolkninger av barnetegninger. Prosjektet skal kunne hostes statisk på GitHub Pages.

## 2. Verden og atmosfære
- **Stemning:** Lys, vennlig og åpen – skog, sol, små åser og bekker.
- **Terreng:** Sammenhengende høydekart/terreng med vannflate for bekk/elv og enkel lyssetting (himmel, sollys, lett tåke for dybde).
- **Elva:** Elva har utspring i en fjellfoss bak startpunktet (+Z, fjellmassivet er landemerket for retninger) og renner ut av kartet som en foss foran startpunktet (−Z). Om vinteren står elva og fossene stille (frosset).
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
  - *Andre varianter* (ved behov): Stående/svaiende, følger annen karakter eller patruljerende.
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

## 7. MVP (levert)

**Første leveranse er gjennomført.** Listen under er historikk og beskriver MVP-omfanget, ikke en aktiv backlog.

1. Grunnscene med terreng, bekk, himmel, sol og WASD + muse-look.
2. Minimum 2–3 karakterer/entiteter som har ulik oppførsel (f.eks. én statisk festning og én bevegelig/roaming figur).
3. Fungerende nærhetsvindu (~1/4 skjerm på desktop) som åpnes og lukkes basert på avstand.
4. Enkel oversikt/HUD (vis antall oppdagede og gjenstående karakterer, og kort hjelpetekst).
5. Enkel meny overlay, f.eks. ved trykk på ESC på tastatur. Valg kan omfatte "start på nytt" og "hjelp".
6. Karakterene utplasseres tilfeldige steder i 3D-verdenen ved oppstart av ett spill. Karakterene må plasseres med tilstrekkelig avstand fra hverandre i 3D verdenen - slik at spiller må lete for å finne den neste karakteren.
7. Ved nytt spill velges 10 karakterer tilfeldig fra karakter-biblioteket, det blir oppgave for spiller å finne alle 10.
8. Når alle 10 karakterer er funnet vises «ALLE ER FUNNET!» med én grønn «Fortsett»-knapp; spilleren går deretter tilbake til tidsmaskinen ved startpunktet, som spiller av en hyperspeed-overgang og starter en ny sesong. Tidsmaskinen er av (uten glow og med ringen liggende vannrett) til alle karakterene er funnet og dialogen for tilbakevending vises.

## 8. Bevisste avgrensninger

- Flerspiller, avansert fysikkmotor eller kampsystem.
- Automatisk bilde-til-mesh-skulpturering som krever tunge eksterne API-er under bygg.
- Kompleks lydmiks (enkel valgfri stemningslyd kan komme senere).

## 9. Hemmelig hule bak fossen

- **Inngang:** Går spilleren inn i bekken foran kildefossen starter den samme hyperspeed- og fade-overgangen som ved sesongskifte, og spilleren havner i en egen huleverden.
- **Hulen:** Bak spilleren står en vegg av vann (vår, sommer, høst) eller is (vinter). Tunnelvegger og tak har glødende edelsteiner i tidsmaskinens farger, og en labyrint med noen blindveier leder fram til et større rom.
- **Glassmaskinen:** I det siste rommet står en gjennomsiktig kopi av tidsmaskinen. Den viser samme av/på-status som den virkelige maskinen hadde da spilleren gikk inn.
- **Terningen:** I labyrinten ruller en stor, blind terning av samme glødende krystallmateriale som edelsteinene. Den står stille litt, tipper så 1–3 ruter og er farlig å ta på: berører spilleren den, havner spilleren rett tilbake ved starten av hulen. Den ser ikke spilleren, men trekker seg tilbake når den blir stående for nær inngangen.
- **Retur:** Kommer spilleren nær glassmaskinen, går turen med hyperspeed tilbake til nøyaktig startpunktet. Sesongen og de oppdagede karakterene er uendret, og ingen sesongovergang utløses.
