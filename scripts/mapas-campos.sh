#!/usr/bin/env bash
# mapas-campos.sh — El plano, hoyo a hoyo, de los campos que se han pedido. No se
# sacan todos: solo los de datos/mapas/pedidos.json, que se van añadiendo uno a uno.
# De cada uno baja de OpenStreetMap (Overpass) lo que hay dibujado a su alrededor y
# scripts/mapa-campo.py lo deja como plano. Lo ejecuta .github/workflows/mapas.yml,
# que publica el resultado junto a la web; MimesGolf lo usa para dibujar el hoyo que
# se juega y situar al jugador encima.
# Solo necesita bash, curl y python3 (biblioteca estandar).
#
# Uso:
#   scripts/mapas-campos.sh [DIR_SALIDA]      # por defecto ./mapas-salida
#
# Variables opcionales:
#   PEDIDOS=ruta        Los campos pedidos: [{"n": nombre, "s": [lat, lon]}], con el
#                       centro del catalogo. Por defecto datos/mapas/pedidos.json.
#   APORTADOS=ruta      Greens con los que numerar los hoyos que el mapa no numera.
#                       Por defecto datos/greens-aportados.json.
#   A_MANO=dir          Campos trazados a mano, uno por fichero LAT_LON.json (formato
#                       en mapa-campo.py). Por defecto datos/mapas/a-mano.
#   SIN_RED=1           No descarga: reutiliza DIR_SALIDA/crudo/*.json (pruebas).
#   OVERPASS_URLS="..." Servidores Overpass, separados por espacios.
#
# Salida:
#   DIR_SALIDA/mapas-v1/indice.json     [{"s": [lat, lon], "f": "LAT_LON"}]: los campos con plano
#   DIR_SALIDA/mapas-v1/LAT_LON.json    el plano de cada uno (formato en mapa-campo.py)
#   DIR_SALIDA/mapas-v1/ATRIBUCION.txt  Aviso de la licencia ODbL: acompana siempre a los JSON
#   DIR_SALIDA/crudo/                   Respuestas de Overpass sin procesar
#
# Un campo del que el mapa no tiene nada dibujado se queda sin plano y sale como
# AVISO. Si falla la descarga de alguno no se publica nada: se queda lo anterior.
#
# Los datos generados llevan licencia ODbL 1.0 (ver ATRIBUCION.txt). Este guion y
# mapa-campo.py son el "metodo de las alteraciones" que pide su seccion 4.6.b.

set -euo pipefail

AQUI="$(dirname "$0")"
SALIDA="${1:-./mapas-salida}"
PEDIDOS="${PEDIDOS:-$AQUI/../datos/mapas/pedidos.json}"
APORTADOS="${APORTADOS:-$AQUI/../datos/greens-aportados.json}"
A_MANO="${A_MANO:-$AQUI/../datos/mapas/a-mano}"
SIN_RED="${SIN_RED:-0}"
OVERPASS_URLS="${OVERPASS_URLS:-https://overpass-api.de/api/interpreter https://overpass.private.coffee/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter}"
# User-Agent generico: no identifica ni al proyecto ni a personas.
UA="campos-golf/1.0 (script; curl)"
# Lo que se mira alrededor del centro del campo, en grados (unos 2 km)
MARGEN="0.02"

CRUDO="$SALIDA/crudo"
MAPAS="$SALIDA/mapas-v1"
mkdir -p "$CRUDO" "$MAPAS"

for bin in curl python3; do
  command -v "$bin" >/dev/null 2>&1 || { echo "ERROR: falta $bin" >&2; exit 1; }
done

# Lo dibujado alrededor de un punto: el campo, sus hoyos y sus figuras, y el agua
consulta() {
  python3 -I - "$1" "$2" "$MARGEN" <<'PY'
import sys
lat, lon, margen = (float(v) for v in sys.argv[1:4])
caja = f"{lat - margen:.5f},{lon - margen * 1.4:.5f},{lat + margen:.5f},{lon + margen * 1.4:.5f}"
print(f"""[out:json][timeout:120][maxsize:268435456];
(
  nwr["leisure"="golf_course"]({caja});
  way["golf"]({caja});
  relation["golf"]({caja});
  way["natural"="water"]({caja});
  relation["natural"="water"]({caja});
);
out tags geom;""")
PY
}

# Comprueba que el fichero es JSON de Overpass sin "remark" de error (Overpass
# devuelve HTTP 200 con un remark cuando agota tiempo o memoria).
respuesta_valida() {
  python3 -I - "$1" <<'PY'
import json, sys
try:
    with open(sys.argv[1], encoding="utf-8") as f:
        d = json.load(f)
except Exception as e:
    print(f"  respuesta no es JSON: {e}", file=sys.stderr); sys.exit(1)
if "elements" not in d:
    print("  respuesta sin 'elements'", file=sys.stderr); sys.exit(1)
if d.get("remark"):
    print(f"  Overpass remark: {d['remark']}", file=sys.stderr); sys.exit(1)
PY
}

# descargar <fichero_consulta> <fichero_salida>
descargar() {
  local ql="$1" out="$2" url intento
  for intento in 1 2; do
    for url in $OVERPASS_URLS; do
      echo "  -> $url (intento $intento)" >&2
      if curl -sS --fail --compressed --max-time 150 -A "$UA" \
              --data-urlencode "data@$ql" -o "$out.tmp" "$url" \
         && respuesta_valida "$out.tmp"; then
        mv "$out.tmp" "$out"
        return 0
      fi
      rm -f "$out.tmp"
      sleep 15
    done
    sleep 60
  done
  return 1
}

# Los pedidos, uno por linea: LAT_LON <tab> lat <tab> lon <tab> nombre
pedidos() {
  python3 -I - "$PEDIDOS" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    lista = json.load(f)
vistos = set()
for p in lista:
    lat, lon = (float(v) for v in p["s"])
    nombre = " ".join(str(p["n"]).split())
    if not nombre or not (abs(lat) <= 90 and abs(lon) <= 180):
        sys.exit(f"ERROR: pedido mal escrito: {p!r}")
    clave = f"{lat:.4f}_{lon:.4f}"
    if clave in vistos:
        sys.exit(f"ERROR: pedido repetido: {nombre}")
    vistos.add(clave)
    print(f"{clave}\t{lat}\t{lon}\t{nombre}")
PY
}

LISTA="$(pedidos)"
INDICE=""
while IFS=$'\t' read -r clave lat lon nombre; do
  [ -n "$clave" ] || continue
  echo "[$nombre]" >&2
  if [ "$SIN_RED" != "1" ]; then
    consulta "$lat" "$lon" > "$CRUDO/$clave.ql"
    descargar "$CRUDO/$clave.ql" "$CRUDO/$clave.json" \
      || { echo "ERROR: no se pudo descargar el mapa de $nombre" >&2; exit 1; }
    sleep 5
  fi
  estado=0
  a_mano=""
  [ -f "$A_MANO/$clave.json" ] && a_mano="$A_MANO/$clave.json"
  python3 -I "$AQUI/mapa-campo.py" "$CRUDO/$clave.json" "$lat" "$lon" "$nombre" "$MAPAS/$clave.json" "$APORTADOS" "$a_mano" || estado=$?
  if [ "$estado" = "3" ]; then
    echo "AVISO: el mapa no tiene nada dibujado de $nombre: se queda sin plano" >&2
  elif [ "$estado" != "0" ]; then
    echo "ERROR: no se pudo hacer el plano de $nombre" >&2; exit 1
  else
    INDICE="$INDICE{\"s\":[$lat,$lon],\"f\":\"$clave\"},"
  fi
done <<< "$LISTA"

printf '[%s]\n' "${INDICE%,}" > "$MAPAS/indice.json"

cat > "$MAPAS/ATRIBUCION.txt" <<EOF
Planos de campos de golf — bases de datos derivadas de OpenStreetMap
Generados el $(date -u +%Y-%m-%d) con mapas-campos.sh y mapa-campo.py (consulta
Overpass de leisure=golf_course, golf=* y natural=water alrededor de cada campo).

Contiene informacion de OpenStreetMap (https://www.openstreetmap.org/), que se
ofrece aqui bajo la Open Database License (ODbL) 1.0:
https://opendatacommons.org/licenses/odbl/1-0/

(c) Colaboradores de OpenStreetMap — https://www.openstreetmap.org/copyright

Son bases de datos derivadas y se distribuyen bajo esa misma licencia
ODbL 1.0. Los derechos sobre cada contenido individual se rigen por la Database
Contents License 1.0: https://opendatacommons.org/licenses/dbcl/1-0/

Los planos que llevan "pnoa" en su campo "o" tienen ademas figuras y lineas de
juego trazadas a mano sobre la ortofoto del PNOA (Instituto Geografico Nacional):
Obra derivada de PNOA CC BY 4.0 scne.es — https://www.scne.es/
Las salidas de esos planos estan deducidas de la foto y de la tarjeta del campo.

Este aviso debe conservarse junto a los ficheros.
EOF

echo "Listo: $(grep -o '"f"' "$MAPAS/indice.json" | wc -l) planos en $MAPAS" >&2
