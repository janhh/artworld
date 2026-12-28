# F005: Preview all characters and optional ingest crop

## Original request

Oppgave 1: Oppdater `scripts/preview-character.mjs` slik at dersom man ikke bruker id-parameter så vil nettsiden vise alle karakterene som den finner i `src/characters.json`. Rekkefølgen på karakterene følger rekkefølgen i `src/characters.json`. Dette er for å få raskere overblikk og korrigere crop der det behøves finjustering. Oppgave 2: `scripts/ingest-character.sh` bør oppdateres slik at `--crop` argumentet er valgfri. Crop kan ha fallback med å vise hele originalbildet (psuodo eksempel: x:0 y:0 height: maks width: maks), og ingest character skriptet kan skrive en oppfordring i konsollet om å kjøre `scripts/preview-character.mjs ny-character-id` for å korrigere crop-innstillingene i characters.json. Oppdater README.md etter behov etter begge oppgavene.

## Scope

_To be completed by the planner._

## Out of scope

_To be completed by the planner._

## Acceptance criteria

- [ ] _To be completed by the planner._

## Implementation plan

_To be completed by the planner._

## Risks and open questions

_None recorded yet._

## Validation approach

_To be completed by the planner._
