#!/usr/bin/env bash
# ingest-character.sh – add one reviewed character from a HEIC drawing.
#
# The script automates the deterministic work: HEIC -> PNG, PNG -> web JPEG,
# path derivation, crop/metadata validation, and an atomic append to
# src/characters.json. Identifying figures, choosing crops, writing
# descriptions, and deciding whether a 3D model is possible remain a
# human/AI review step.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="$ROOT/src/characters.json"
VALIDATOR="$ROOT/scripts/validate-characters.mjs"

SOURCE=""
ID=""
NAME=""
DESCRIPTION=""
BEHAVIOR=""
HABITAT=""
# Omitted --crop keeps the full normalized image as the starting point.
CROP="0,0,1,1"

usage() {
  cat <<'EOF'
Bruk: scripts/ingest-character.sh [valg]

Obligatoriske valg:
  --source <HEIC>      Kildefil, f.eks. assets/raw/IMG_3259.HEIC eller IMG_3259.HEIC
  --id <id>            Unik id (små bokstaver, tall og bindestrek)
  --name <navn>        Visningsnavn
  --description <tekst> Beskrivelse til manifestet
  --behavior <type>    roaming eller static
  --habitat <type>     land eller water

Valgfritt:
  --crop <x,y,w,h>     Normalisert utsnitt fra øvre venstre hjørne, f.eks. 0.445,0.085,0.415,0.765.
                       Standard er 0,0,1,1 (hele originalbildet). Juster senere med
                       node scripts/preview-character.mjs <id>.

Skriptet lager assets/drawings/<basename>.png og assets/drawings/web/<basename>.jpg
dersom paret mangler, og legger til én oppføring i src/characters.json.
Eksisterende tegninger overskrives aldri. Samme kilde kan gjenbrukes for flere
karakterer/utsnitt ved å kjøre kommandoen på nytt med ny id.

Etterpå må en menneske/AI-gjennomgang avgjøre om karakteren kan tolkes som en
komplett kropp og eventuelt legge inn en gjennomgått "model"-oppskrift.
Uten "model" brukes det vanlige bildeutsnittet i bilderammen.
EOF
}

die() {
  printf 'Feil: %s\n' "$*" >&2
  exit 1
}

while (($#)); do
  case "$1" in
    --source) SOURCE="${2:-}"; shift 2 ;;
    --id) ID="${2:-}"; shift 2 ;;
    --name) NAME="${2:-}"; shift 2 ;;
    --description) DESCRIPTION="${2:-}"; shift 2 ;;
    --behavior) BEHAVIOR="${2:-}"; shift 2 ;;
    --habitat) HABITAT="${2:-}"; shift 2 ;;
    --crop) CROP="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "ukjent argument: $1 (bruk --help)" ;;
  esac
done

[[ -n "$SOURCE" ]] || die "mangler --source (bruk --help)"
[[ -n "$ID" ]] || die "mangler --id (bruk --help)"
[[ -n "$NAME" ]] || die "mangler --name (bruk --help)"
[[ -n "$DESCRIPTION" ]] || die "mangler --description (bruk --help)"
[[ -n "$BEHAVIOR" ]] || die "mangler --behavior (bruk --help)"
[[ -n "$HABITAT" ]] || die "mangler --habitat (bruk --help)"

[[ "$ID" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] ||
  die "ugyldig --id \"$ID\": bruk små bokstaver, tall og bindestrek"
case "$BEHAVIOR" in
  roaming|static) ;;
  *) die "ugyldig --behavior \"$BEHAVIOR\": må være roaming eller static" ;;
esac
case "$HABITAT" in
  land|water) ;;
  *) die "ugyldig --habitat \"$HABITAT\": må være land eller water" ;;
esac

IFS=',' read -r CROP_X CROP_Y CROP_W CROP_H CROP_EXTRA <<<"$CROP"
[[ -z "${CROP_EXTRA:-}" ]] ||
  die "ugyldig --crop \"$CROP\": bruk fire kommaseparerte tall x,y,width,height"
for value in "$CROP_X" "$CROP_Y" "$CROP_W" "$CROP_H"; do
  [[ "$value" =~ ^([0-9]+([.][0-9]+)?|[.][0-9]+)$ ]] ||
    die "ugyldig --crop-verdi \"$value\": må være et ikke-negativt tall"
done

# Resolve the source: a bare filename is looked up in assets/raw/, otherwise
# the path is resolved relative to the repository root.
if [[ "$SOURCE" != */* ]]; then
  SRC="$ROOT/assets/raw/$SOURCE"
elif [[ "$SOURCE" = /* ]]; then
  SRC="$SOURCE"
else
  SRC="$ROOT/$SOURCE"
fi
[[ -f "$SRC" ]] || die "finner ikke kildefilen: $SRC"
case "${SRC,,}" in
  *.heic|*.heif) ;;
  *) die "kildefilen må være HEIC/HEIF: $SRC" ;;
esac

BASENAME="$(basename "$SRC")"
STEM="${BASENAME%.*}"
[[ "$STEM" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] ||
  die "filnavnet \"$STEM\" inneholder tegn som ikke støttes"

PNG_REL="./assets/drawings/$STEM.png"
JPG_REL="./assets/drawings/web/$STEM.jpg"
PNG_ABS="$ROOT/assets/drawings/$STEM.png"
JPG_ABS="$ROOT/assets/drawings/web/$STEM.jpg"

command -v node >/dev/null 2>&1 || die "mangler node (kreves for manifestvalidering)"
command -v python3 >/dev/null 2>&1 || die "mangler python3 (kreves for trygg JSON-oppdatering)"
[[ -f "$MANIFEST" ]] || die "finner ikke manifestet: $MANIFEST"
[[ -f "$VALIDATOR" ]] || die "finner ikke valideringsskriptet: $VALIDATOR"

# Reject duplicates and bad crops before doing any conversion work.
MANIFEST="$MANIFEST" ID="$ID" CROP_X="$CROP_X" CROP_Y="$CROP_Y" CROP_W="$CROP_W" CROP_H="$CROP_H" \
python3 <<'PY'
import json
import math
import os
import sys

manifest_path = os.environ["MANIFEST"]
entry_id = os.environ["ID"]
values = {
    key: float(os.environ[key])
    for key in ("CROP_X", "CROP_Y", "CROP_W", "CROP_H")
}

try:
    with open(manifest_path, encoding="utf-8") as handle:
        data = json.load(handle)
except (OSError, ValueError) as error:
    sys.exit(f"Kunne ikke lese manifestet: {error}")

if not isinstance(data, list):
    sys.exit("Manifestet må være en JSON-liste.")

if any(isinstance(entry, dict) and entry.get("id") == entry_id for entry in data):
    sys.exit(f'Duplikat id "{entry_id}" finnes allerede i manifestet.')

x, y, width, height = (values[key] for key in ("CROP_X", "CROP_Y", "CROP_W", "CROP_H"))
if not all(math.isfinite(v) for v in (x, y, width, height)):
    sys.exit("Crop må bare inneholde endelige tall.")
if x < 0 or y < 0 or width <= 0 or height <= 0:
    sys.exit("Crop må ha x/y ≥ 0 og width/height > 0.")
if x + width > 1.000001 or y + height > 1.000001:
    sys.exit("Crop strekker seg utenfor [0,1]. Bruk normaliserte koordinater.")
PY

TMP_DIR=""
TMP_MANIFEST=""
cleanup() {
  if [[ -n "$TMP_MANIFEST" && -f "$TMP_MANIFEST" ]]; then rm -f "$TMP_MANIFEST"; fi
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then rm -rf "$TMP_DIR"; fi
}
trap cleanup EXIT

if [[ -f "$PNG_ABS" && -f "$JPG_ABS" ]]; then
  echo "Gjenbruker eksisterende PNG/JPEG-par for $STEM."
elif [[ -f "$PNG_ABS" || -f "$JPG_ABS" ]]; then
  die "bare én av $PNG_REL og $JPG_REL finnes. Rydd opp manuelt; originaler overskrives ikke."
else
  # Detect a HEIC-capable converter without installing anything.
  HEIC_TOOL=""
  if command -v heif-convert >/dev/null 2>&1; then
    HEIC_TOOL="heif-convert"
  elif command -v magick >/dev/null 2>&1 && magick -list format 2>/dev/null | grep -qi 'HEIC'; then
    HEIC_TOOL="magick"
  elif command -v convert >/dev/null 2>&1 && convert -list format 2>/dev/null | grep -qi 'HEIC'; then
    HEIC_TOOL="convert"
  elif command -v ffmpeg >/dev/null 2>&1 &&
    ffmpeg -hide_banner -decoders 2>/dev/null | grep -qiE 'hevc|heic'; then
    HEIC_TOOL="ffmpeg"
  fi
  [[ -n "$HEIC_TOOL" ]] ||
    die "ingen HEIC-dekoder funnet. Installer heif-convert (libheif) eller ImageMagick med HEIC-støtte, eller konverter til PNG manuelt."

  command -v ffprobe >/dev/null 2>&1 ||
    die "mangler ffprobe (brukes til å kontrollere bildeformat og bredde)"

  TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/artworld-ingest.XXXXXX")"
  PNG_TMP="$TMP_DIR/$STEM.png"
  JPG_TMP="$TMP_DIR/$STEM.jpg"

  echo "Konverterer $BASENAME til PNG med $HEIC_TOOL …"
  case "$HEIC_TOOL" in
    heif-convert)
      heif-convert "$SRC" "$PNG_TMP" >/dev/null ||
        die "heif-convert kunne ikke dekode $BASENAME. Sjekk at libheif støtter filen."
      ;;
    magick)
      magick "$SRC" -auto-orient "$PNG_TMP" ||
        die "ImageMagick kunne ikke dekode $BASENAME. Sjekk HEIC-støtten."
      ;;
    convert)
      convert "$SRC" -auto-orient "$PNG_TMP" ||
        die "ImageMagick kunne ikke dekode $BASENAME. Sjekk HEIC-støtten."
      ;;
    ffmpeg)
      ffmpeg -y -v error -i "$SRC" -frames:v 1 "$PNG_TMP" ||
        die "ffmpeg kunne ikke dekode $BASENAME. Installer libheif/heif-convert og prøv igjen."
      ;;
  esac

  [[ -s "$PNG_TMP" ]] || die "HEIC-dekoding med $HEIC_TOOL ga ingen PNG. Sjekk at verktøyet støtter HEIC."
  PNG_DIMS="$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$PNG_TMP")" ||
    die "kunne ikke lese PNG-resultatet fra $HEIC_TOOL"
  PNG_W="${PNG_DIMS%,*}"
  PNG_H="${PNG_DIMS#*,}"
  [[ "$PNG_W" =~ ^[0-9]+$ && "$PNG_H" =~ ^[0-9]+$ && "$PNG_W" -gt 0 && "$PNG_H" -gt 0 ]] ||
    die "ugyldige dimensjoner på PNG-resultatet: $PNG_DIMS"

  if ((PNG_W > 1100)); then JPG_W=1100; else JPG_W="$PNG_W"; fi
  echo "Lager web-JPEG (${JPG_W} px bred) …"
  if command -v ffmpeg >/dev/null 2>&1; then
    ffmpeg -y -v error -i "$PNG_TMP" -vf "scale=$JPG_W:-2" -q:v 4 "$JPG_TMP"
  elif command -v magick >/dev/null 2>&1; then
    magick "$PNG_TMP" -resize "${JPG_W}x>" -quality 82 "$JPG_TMP"
  elif command -v convert >/dev/null 2>&1; then
    convert "$PNG_TMP" -resize "${JPG_W}x>" -quality 82 "$JPG_TMP"
  else
    die "mangler ffmpeg eller ImageMagick for å lage web-JPEG"
  fi

  [[ -s "$JPG_TMP" ]] || die "kunne ikke lage web-JPEG"
  JPG_DIMS="$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$JPG_TMP")" ||
    die "kunne ikke lese JPEG-resultatet"
  JPG_W_ACTUAL="${JPG_DIMS%,*}"
  [[ "$JPG_W_ACTUAL" =~ ^[0-9]+$ ]] || die "ugyldig JPEG-bredde: $JPG_DIMS"
  ((JPG_W_ACTUAL <= 1100)) || die "JPEG ble ${JPG_W_ACTUAL} px bred; maks er 1100"

  if [[ -e "$PNG_ABS" || -e "$JPG_ABS" ]]; then
    die "målfilene ble opprettet av en annen prosess; avbryter for ikke å overskrive."
  fi
  mkdir -p "$(dirname "$JPG_ABS")"
  mv "$PNG_TMP" "$PNG_ABS"
  mv "$JPG_TMP" "$JPG_ABS"
  echo "Skrev $PNG_REL og $JPG_REL."
fi

TMP_MANIFEST="$(mktemp "$ROOT/src/.characters.json.XXXXXX")"
export MANIFEST ID NAME DESCRIPTION BEHAVIOR HABITAT
export CROP_X CROP_Y CROP_W CROP_H
export PNG_REL JPG_REL TMP_MANIFEST ROOT

python3 <<'PY'
import json
import math
import os
import stat
import sys

manifest_path = os.environ["MANIFEST"]
tmp_path = os.environ["TMP_MANIFEST"]
entry_id = os.environ["ID"]
name = os.environ["NAME"]
description = os.environ["DESCRIPTION"]
behavior = os.environ["BEHAVIOR"]
habitat = os.environ["HABITAT"]
png_rel = os.environ["PNG_REL"]
jpg_rel = os.environ["JPG_REL"]
repo_root = os.environ["ROOT"]
crop = {
    key: float(os.environ[key])
    for key in ("CROP_X", "CROP_Y", "CROP_W", "CROP_H")
}

if not name.strip() or not description.strip():
    sys.exit("Navn og beskrivelse må være ikke-tomme.")
if behavior not in ("roaming", "static"):
    sys.exit("Behavior må være roaming eller static.")
if habitat not in ("land", "water"):
    sys.exit("Habitat må være land eller water.")

x, y, width, height = (crop[key] for key in ("CROP_X", "CROP_Y", "CROP_W", "CROP_H"))
if not all(math.isfinite(v) for v in (x, y, width, height)):
    sys.exit("Crop må bare inneholde endelige tall.")
if x < 0 or y < 0 or width <= 0 or height <= 0:
    sys.exit("Crop må ha x/y ≥ 0 og width/height > 0.")
if x + width > 1.000001 or y + height > 1.000001:
    sys.exit("Crop strekker seg utenfor [0,1].")

for relative in (png_rel, jpg_rel):
    absolute = os.path.normpath(os.path.join(repo_root, relative))
    if not os.path.isfile(absolute):
        sys.exit(f"Mangler bildefil: {relative}")

try:
    with open(manifest_path, encoding="utf-8") as handle:
        text = handle.read()
    data = json.loads(text)
except (OSError, ValueError) as error:
    sys.exit(f"Kunne ikke lese manifestet: {error}")
if not isinstance(data, list):
    sys.exit("Manifestet må være en JSON-liste.")
if any(isinstance(entry, dict) and entry.get("id") == entry_id for entry in data):
    sys.exit(f'Duplikat id "{entry_id}" finnes allerede i manifestet.')

entry = {
    "id": entry_id,
    "file": png_rel,
    "name": name,
    "behavior": behavior,
    "habitat": habitat,
    "description": description,
    "crop": {
        "x": x,
        "y": y,
        "width": width,
        "height": height,
    },
}

# Append as text so existing entries keep their formatting. json.loads below
# proves the result is still valid JSON before anything replaces the original.
stripped = text.rstrip()
if not stripped.endswith("]"):
    sys.exit("Manifestet slutter ikke med ] og kan ikke oppdateres trygt.")
closing_index = len(stripped) - 1
head = stripped[:closing_index].rstrip()
closing = "]" + text[len(stripped):]
entry_text = "\n".join("  " + line for line in json.dumps(entry, ensure_ascii=False, indent=2).splitlines())
if data:
    new_text = head + ",\n" + entry_text + "\n" + closing
else:
    new_text = head + "\n" + entry_text + "\n" + closing

try:
    parsed = json.loads(new_text)
except ValueError as error:
    sys.exit(f"Intern feil: den nye manifestteksten er ikke gyldig JSON: {error}")
if parsed != data + [entry]:
    sys.exit("Intern feil: manifestet ble ikke oppdatert som forventet.")

with open(tmp_path, "w", encoding="utf-8") as handle:
    handle.write(new_text)
    handle.flush()
    os.fsync(handle.fileno())
os.chmod(tmp_path, stat.S_IMODE(os.stat(manifest_path).st_mode))
PY

# Validate against the staged manifest before replacing the original.
node "$VALIDATOR" "$TMP_MANIFEST" ||
  die "valideringen feilet; manifestet er ikke endret."

mv -f "$TMP_MANIFEST" "$MANIFEST"
TMP_MANIFEST=""
echo "La til \"$ID\" i src/characters.json."

node "$VALIDATOR" || die "validering av det endelige manifestet feilet."

cat <<EOF

Neste steg – menneskelig/AI-gjennomgang:
  1. Kontroller og finjuster utsnittet i nettleseren:
     node scripts/preview-character.mjs $ID
     Kopier eventuelle nye crop-verdier manuelt inn i src/characters.json.
  2. Se på utsnittet (crop $CROP_X,$CROP_Y,$CROP_W,$CROP_H) og avgjør om hele kroppen
     kan tolkes med gjenkjennbare hovedformer og farger.
  3. Hvis ja: legg en gjennomgått "model"-oppskrift i src/characters.json
     (se README.md og src/character-models.js).
  4. Hvis nei: la "model" være utelatt. Da brukes bildeutsnittet i bilderammen.
  5. Kjør node scripts/validate-characters.mjs etter manuell redigering.
EOF
