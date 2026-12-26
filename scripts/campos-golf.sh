#!/usr/bin/env bash
# campos-golf.sh — Catalogo de campos de golf con su ubicacion y el centro de sus
# greens, sacado de OpenStreetMap (Overpass). Lo ejecuta .github/workflows/campos.yml,
# que publica el resultado junto a la web; MimesGolf lo usa para proponer el campo
# mas cercano y para decir los metros que faltan al green.
# Solo necesita bash, curl y python3 (biblioteca estandar).
#
# Uso:
#   scripts/campos-golf.sh [DIR_SALIDA]      # por defecto ./campos-salida
#
# Variables opcionales:
#   PAISES="ES PT AD"   Codigos ISO3166-1 a descargar.
#   ENRIQUECER=1        1 = segunda consulta para municipio y provincia (lenta; si
#                       falla se sigue sin ella); 0 = solo las etiquetas del campo.
#   GREENS=1            1 = tercera consulta para el centro de cada green (si falla
#                       se sigue sin ella y no se escribe greens-v1.json).
#   SIN_RED=1           No descarga: reutiliza DIR_SALIDA/crudo/*.json (pruebas).
#   APORTADOS=ruta      Greens que el mapa no numera (los deja scripts/greens-aportados.py).
#                       Por defecto datos/greens-aportados.json; vacio = sin ellos.
#   OVERPASS_URLS="..." Servidores Overpass, separados por espacios.
#
# Salida:
#   DIR_SALIDA/campos.json      [{"n","lat","lon","h","m","p"[, "pp":true][, "c":"PT"]}]
#   DIR_SALIDA/greens-v1.json   [{"s":[lat,lon],"g":{"1":[lat,lon],...}}]: de cada campo
#                               (por su centro, el mismo de campos.json) el centro
#                               del green de cada hoyo, 5 decimales. Solo los campos
#                               con algun hoyo numerado en el mapa o aportado
#   DIR_SALIDA/ATRIBUCION.txt   Aviso de la licencia ODbL: acompana siempre a los JSON
#   DIR_SALIDA/crudo/           Respuestas de Overpass sin procesar
#
# Cada entrada:
#   n   nombre                  lat/lon  centro del campo, 4 decimales
#   h   hoyos o null            m  municipio o null      p  provincia o null
#   pp  true si es pitch & putt o pares 3 (solo aparece si lo es)
#   c   pais, solo si NO es ES
#
# Los datos generados llevan licencia ODbL 1.0 (ver ATRIBUCION.txt). Este guion es
# ademas el "metodo de las alteraciones" que pide su seccion 4.6.b.

set -euo pipefail

SALIDA="${1:-./campos-salida}"
PAISES="${PAISES:-ES PT AD}"
ENRIQUECER="${ENRIQUECER:-1}"
GREENS="${GREENS:-1}"
SIN_RED="${SIN_RED:-0}"
APORTADOS="${APORTADOS-$(dirname "$0")/../datos/greens-aportados.json}"
OVERPASS_URLS="${OVERPASS_URLS:-https://overpass-api.de/api/interpreter https://overpass.private.coffee/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter}"
# User-Agent generico: no identifica ni al proyecto ni a personas.
UA="campos-golf/1.0 (script; curl)"

CRUDO="$SALIDA/crudo"
mkdir -p "$CRUDO"

for bin in curl python3; do
  command -v "$bin" >/dev/null 2>&1 || { echo "ERROR: falta $bin" >&2; exit 1; }
done

# --- Consultas Overpass ------------------------------------------------------

# Consulta A (obligatoria): campos con geometria + hoyos (way golf=hole) con su
# centro, para poder contar hoyos cuando el campo no lleva la etiqueta.
# El minigolf en OSM es leisure=miniature_golf, asi que no entra en la consulta;
# los mal etiquetados se filtran despues por nombre.
consulta_a() {
  cat <<EOF
[out:json][timeout:300][maxsize:536870912];
area["ISO3166-1"="$1"]["admin_level"="2"]->.pais;
nwr["leisure"="golf_course"](area.pais);
out geom;
way["golf"="hole"](area.pais);
out tags center;
EOF
}

# Consulta G (opcional): los hoyos con su trazado (de la salida al green, con el
# numero en `ref`) y el contorno de los greens, para sacar el centro de cada uno.
# Va aparte de la A para que, si pesa demasiado o falla, el catalogo salga igual.
consulta_g() {
  cat <<EOF
[out:json][timeout:300][maxsize:536870912];
area["ISO3166-1"="$1"]["admin_level"="2"]->.pais;
way["golf"="hole"](area.pais);
out tags geom;
way["golf"="green"](area.pais);
out ids geom;
EOF
}

# Consulta B (opcional): para cada campo, las areas administrativas que lo
# contienen. La salida va en orden: un campo (solo id) y a continuacion sus areas.
# Niveles: ES 4=comunidad 6=provincia 8=municipio; PT 6=distrito 7=concelho;
# AD 7=parroquia.
consulta_b() {
  cat <<EOF
[out:json][timeout:900][maxsize:536870912];
area["ISO3166-1"="$1"]["admin_level"="2"]->.pais;
nwr["leisure"="golf_course"](area.pais)->.campos;
foreach.campos->.c(
  .c out ids;
  (.c; .c >;)->.x;
  node.x->.n;
  .n is_in->.a;
  area.a["admin_level"~"^(4|6|7|8)\$"];
  out tags;
);
EOF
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

# descargar <fichero_consulta> <fichero_salida> <max_time_seg>
descargar() {
  local ql="$1" out="$2" maxt="$3" url intento
  for intento in 1 2; do
    for url in $OVERPASS_URLS; do
      echo "  -> $url (intento $intento)" >&2
      if curl -sS --fail --compressed --max-time "$maxt" -A "$UA" \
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

if [ "$SIN_RED" != "1" ]; then
  for pais in $PAISES; do
    echo "[$pais] consulta A (campos + hoyos)" >&2
    consulta_a "$pais" > "$CRUDO/a_$pais.ql"
    descargar "$CRUDO/a_$pais.ql" "$CRUDO/a_$pais.json" 330 \
      || { echo "ERROR: no se pudo descargar la consulta A de $pais" >&2; exit 1; }
    sleep 5
    if [ "$GREENS" = "1" ]; then
      echo "[$pais] consulta G (hoyos y greens)" >&2
      consulta_g "$pais" > "$CRUDO/g_$pais.ql"
      descargar "$CRUDO/g_$pais.ql" "$CRUDO/g_$pais.json" 330 \
        || echo "AVISO: sin consulta G para $pais; sus campos saldran sin greens" >&2
      sleep 5
    fi
    if [ "$ENRIQUECER" = "1" ]; then
      echo "[$pais] consulta B (municipio/provincia)" >&2
      consulta_b "$pais" > "$CRUDO/b_$pais.ql"
      descargar "$CRUDO/b_$pais.ql" "$CRUDO/b_$pais.json" 930 \
        || echo "AVISO: sin consulta B para $pais; m/p saldran de addr:* o null" >&2
      sleep 5
    fi
  done
fi

# --- Proceso -----------------------------------------------------------------

python3 -I - "$CRUDO" "$SALIDA" "$PAISES" "$APORTADOS" <<'PY'
import gzip, json, math, os, re, sys, unicodedata

crudo, salida, paises, aportados = sys.argv[1], sys.argv[2], sys.argv[3].split(), sys.argv[4]

RE_MINIGOLF = re.compile(r"mini\s*-?\s*golf|miniature|golfito|crazy\s*golf", re.I)
RE_PP = re.compile(r"pitch\s*(&|and|y|i|e|'?n'?|\+)\s*putt|\bp\s*&\s*p\b|\bpar\s*-?\s*3\b|\bpares\s*3\b", re.I)
RE_PP_TAG = re.compile(r"pitch|par[_ -]?3", re.I)
HOYOS_PLAUSIBLES = {9, 18, 27, 36, 45, 54}
# Hasta aqui del final del hoyo, un green es el suyo
GREEN_CERCA_M = 30
# Y hasta aqui del principio, el hoyo esta dibujado al reves (del green a la salida)
GREEN_ENCIMA_M = 15
# Hasta aqui del centro de un campo, un aporte de greens es de ese campo
APORTE_CERCA_M = 150
# A mas de esto, el aporte y el mapa hablan de greens distintos...
APORTE_DISTINTO_M = 30
# ...y con mas hoyos asi que estos, o con uno de cada tantos de los que se pueden
# comparar, su numeracion no es la del mapa: no entra
APORTE_CHOQUES = 2
APORTE_CHOQUES_DE = 4


def norm(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", "", s.lower())


def dist_m(lat1, lon1, lat2, lon2):
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def coser(segmentos):
    """Une tramos de via (miembros de una relacion) en anillos."""
    pend = [s for s in segmentos if len(s) >= 2]
    anillos = []
    while pend:
        actual = list(pend.pop())
        avanzado = True
        while actual[0] != actual[-1] and avanzado:
            avanzado = False
            for i, s in enumerate(pend):
                if s[0] == actual[-1]:
                    actual += s[1:]
                elif s[-1] == actual[-1]:
                    actual += s[-2::-1]
                elif s[-1] == actual[0]:
                    actual = s[:-1] + actual
                elif s[0] == actual[0]:
                    actual = s[:0:-1] + actual
                else:
                    continue
                pend.pop(i)
                avanzado = True
                break
        if len(actual) >= 3:
            anillos.append(actual)
    return anillos


def anillos_de(el):
    def pts(geom):
        return [(g["lat"], g["lon"]) for g in (geom or []) if g]
    if el["type"] == "way":
        p = pts(el.get("geometry"))
        return [p] if len(p) >= 3 else []
    if el["type"] == "relation":
        segs = [pts(m.get("geometry")) for m in el.get("members", [])
                if m.get("type") == "way" and m.get("role") != "inner"]
        return coser(segs)
    return []


def centroide(el, anillos):
    if el["type"] == "node":
        return el["lat"], el["lon"]
    todos = [p for a in anillos for p in a]
    if todos:
        lat0 = sum(p[0] for p in todos) / len(todos)
        k = math.cos(math.radians(lat0))
        area_t = cx = cy = 0.0
        for a in anillos:
            xy = [(p[1] * k, p[0]) for p in a]
            if xy[0] != xy[-1]:
                xy.append(xy[0])
            s = sx = sy = 0.0
            for (x1, y1), (x2, y2) in zip(xy, xy[1:]):
                cr = x1 * y2 - x2 * y1
                s += cr; sx += (x1 + x2) * cr; sy += (y1 + y2) * cr
            if abs(s) > 1e-14:
                # centroide del anillo ponderado por su area (signo absorbido)
                area_t += abs(s) / 2
                cx += (sx / (3 * s)) * abs(s) / 2
                cy += (sy / (3 * s)) * abs(s) / 2
        if area_t > 0:
            return cy / area_t, (cx / area_t) / k
        return lat0, sum(p[1] for p in todos) / len(todos)
    if "center" in el:
        return el["center"]["lat"], el["center"]["lon"]
    b = el.get("bounds")
    if b:
        return (b["minlat"] + b["maxlat"]) / 2, (b["minlon"] + b["maxlon"]) / 2
    return None


def dentro(lat, lon, anillo):
    d = False
    n = len(anillo)
    j = n - 1
    for i in range(n):
        yi, xi = anillo[i]
        yj, xj = anillo[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            d = not d
        j = i
    return d


def hoyos_de_etiquetas(tags):
    for k, v in tags.items():
        kl = k.lower()
        if "hole" in kl or "hoyo" in kl:
            m = re.fullmatch(r"\s*(\d{1,2})\s*", str(v))
            if m and 1 <= int(m.group(1)) <= 72:
                return int(m.group(1))
    for k, v in tags.items():
        if k.lower().startswith("golf"):
            m = re.search(r"(\d{1,2})[ _-]?(holes?|hoyos?)", str(v), re.I)
            if m:
                return int(m.group(1))
    return None


def green_de(trazo, centros):
    """El centro del green de un hoyo y de donde sale: del contorno del green
    que hay al final del trazado o, si el mapa no lo tiene dibujado, del propio
    final (los hoyos se dibujan de la salida a la bandera)."""
    def mas_cerca(p):
        return min(((dist_m(p[0], p[1], c[0], c[1]), c) for c in centros),
                   key=lambda t: t[0], default=(float("inf"), None))
    d_fin, c_fin = mas_cerca(trazo[-1])
    d_ini, c_ini = mas_cerca(trazo[0])
    # Al reves: empieza encima de un green y acaba mas lejos de cualquier otro (la
    # salida de un hoyo suele quedar cerca del green anterior, pero no encima)
    if d_ini <= GREEN_ENCIMA_M and d_ini < d_fin:
        return c_ini, "contorno"
    if d_fin <= GREEN_CERCA_M:
        return c_fin, "contorno"
    return trazo[-1], "trazado"


def primero(tags, *claves):
    for c in claves:
        v = (tags.get(c) or "").strip()
        if v:
            return v
    return None


def cargar(nombre):
    ruta = os.path.join(crudo, nombre)
    if not os.path.exists(ruta):
        return None
    with open(ruta, encoding="utf-8") as f:
        return json.load(f).get("elements", [])


def leer_aportes(ruta):
    """Los greens aportados: [(nombre, centro, {hoyo: punto}, confirmado)]. Un fichero
    que no se entiende para el catalogo: publicar sin ellos seria ir a peor."""
    if not ruta:
        return []
    with open(ruta, encoding="utf-8") as f:
        lista = json.load(f)

    def punto(p):
        if (isinstance(p, list) and len(p) == 2
                and all(type(v) in (int, float) and math.isfinite(v) for v in p)
                and abs(p[0]) <= 90 and abs(p[1]) <= 180):
            return (float(p[0]), float(p[1]))
        raise ValueError(f"punto mal escrito: {p!r}")

    if not isinstance(lista, list):
        raise ValueError("los greens aportados no son una lista")
    aportes = []
    for a in lista:
        if not isinstance(a, dict) or not isinstance(a.get("n"), str) or not isinstance(a.get("g"), dict):
            raise ValueError(f"aporte de greens mal escrito: {a!r:.80}")
        if not all(re.fullmatch(r"[1-9]|1[0-8]", str(n)) for n in a["g"]):
            raise ValueError(f"aporte de greens con hoyos que no existen: {a['n']}")
        aportes.append((a["n"], punto(a.get("s")), {int(n): punto(p) for n, p in a["g"].items()},
                        a.get("f") is True))
    return aportes


aportes = leer_aportes(aportados)
stats = {"elementos": 0, "sin_nombre": 0, "minigolf": 0, "duplicados": 0,
         "h_etiqueta": 0, "h_contado": 0, "g_contorno": 0, "g_trazado": 0,
         "g_repetidos": 0, "g_aportado": 0}
# Paises con campos de los que no ha llegado (o no se ha podido leer) la consulta G
sin_greens = []
candidatos = []

for pais in paises:
    els = cargar(f"a_{pais}.json")
    if els is None:
        print(f"AVISO: falta a_{pais}.json, se omite {pais}", file=sys.stderr)
        continue

    # Areas administrativas por campo (consulta B), si existe.
    admin = {}
    els_b = cargar(f"b_{pais}.json")
    if els_b:
        actual = None
        for e in els_b:
            if e.get("type") in ("node", "way", "relation"):
                actual = (e["type"], e["id"])
                admin.setdefault(actual, {})
            elif e.get("type") == "area" and actual is not None:
                t = e.get("tags", {})
                nom = (t.get("name") or "").strip()
                if nom and t.get("admin_level"):
                    admin[actual].setdefault(t["admin_level"], set()).add(nom)

    campos = [e for e in els if e.get("tags", {}).get("leisure") == "golf_course"]
    hoyos = [e for e in els
             if e.get("type") == "way" and e.get("tags", {}).get("golf") == "hole"
             and "center" in e]
    stats["elementos"] += len(campos)

    prep = []
    for e in campos:
        an = anillos_de(e)
        c = centroide(e, an)
        if c is None:
            continue
        cajas = [(min(p[0] for p in a), max(p[0] for p in a),
                  min(p[1] for p in a), max(p[1] for p in a)) for a in an]
        prep.append({"el": e, "an": an, "cajas": cajas, "c": c, "nh": 0, "gr": {}})

    # Reparto de hoyos: al campo cuyo poligono contiene el centro del hoyo; si no
    # cae en ninguno, al campo mapeado como punto mas cercano a menos de 700 m.
    puntos = [p for p in prep if not p["an"]]

    def campos_de(la, lo):
        suyos = [p for p in prep
                 if any(y0 <= la <= y1 and x0 <= lo <= x1 and dentro(la, lo, a)
                        for a, (y0, y1, x0, x1) in zip(p["an"], p["cajas"]))]
        if not suyos and puntos:
            d, p = min(((dist_m(la, lo, q["c"][0], q["c"][1]), q) for q in puntos),
                       key=lambda t: t[0])
            if d < 700:
                suyos = [p]
        return suyos

    for h in hoyos:
        for p in campos_de(h["center"]["lat"], h["center"]["lon"]):
            p["nh"] += 1

    # Greens (consulta G): de cada hoyo numerado, el centro de su green. Lo que
    # falle aqui deja a ese pais sin greens, pero no estropea el catalogo.
    try:
        els_g = cargar(f"g_{pais}.json")
        if els_g is None:
            raise ValueError("no hay respuesta")
        centros = []
        for e in els_g:
            if e.get("type") == "way" and "tags" not in e:
                c = centroide(e, anillos_de(e))
                if c:
                    centros.append(c)
        # Por casillas de ~1 km: cada hoyo solo se compara con los greens de al lado
        casillas = {}
        for c in centros:
            casillas.setdefault((round(c[0], 2), round(c[1], 2)), []).append(c)
        hallados = []
        for e in els_g:
            t = e.get("tags", {})
            trazo = [(g["lat"], g["lon"]) for g in e.get("geometry") or [] if g]
            m = re.fullmatch(r"\s*0*(\d{1,2})\s*", str(t.get("ref", "")))
            if t.get("golf") != "hole" or len(trazo) < 2 or not m or not 1 <= int(m.group(1)) <= 18:
                continue
            la = (min(q[0] for q in trazo) + max(q[0] for q in trazo)) / 2
            lo = (min(q[1] for q in trazo) + max(q[1] for q in trazo)) / 2
            cerca = {c for q in (trazo[0], trazo[-1])
                     for dy in (-0.01, 0, 0.01) for dx in (-0.01, 0, 0.01)
                     for c in casillas.get((round(q[0] + dy, 2), round(q[1] + dx, 2)), [])}
            hallados.append((int(m.group(1)), la, lo, green_de(trazo, cerca)))
        for n, la, lo, green in hallados:
            for p in campos_de(la, lo):
                p["gr"].setdefault(n, []).append(green)
    except Exception as error:
        print(f"AVISO: sin greens de {pais}: {error!r}", file=sys.stderr)
        if prep:
            sin_greens.append(pais)
        for p in prep:
            p["gr"] = {}

    for p in prep:
        e, t = p["el"], p["el"].get("tags", {})
        nombre = primero(t, "name", "name:es", "official_name", "short_name")
        if not nombre:
            stats["sin_nombre"] += 1
            continue
        nombre = re.sub(r"\s+", " ", nombre)
        golf_vals = " ".join(str(v) for k, v in t.items()
                             if k.lower().startswith("golf") or k == "sport")
        if RE_MINIGOLF.search(nombre) or RE_MINIGOLF.search(golf_vals):
            stats["minigolf"] += 1
            continue

        h = hoyos_de_etiquetas(t)
        if h is not None:
            origen_h = "etiqueta"
        elif p["nh"] in HOYOS_PLAUSIBLES:
            h, origen_h = p["nh"], "contado"
        else:
            origen_h = None

        a = admin.get((e["type"], e["id"]), {})
        niv_m = ("8", "7") if pais == "ES" else ("7", "8")
        m = next((" / ".join(sorted(a[n])) for n in niv_m if a.get(n)), None)
        prov = next((" / ".join(sorted(a[n])) for n in ("6", "4") if a.get(n)), None)
        m = m or primero(t, "addr:city", "addr:municipality", "is_in:municipality",
                         "is_in:city")
        prov = prov or primero(t, "addr:province", "is_in:province", "addr:state",
                               "addr:district")

        candidatos.append({
            "n": nombre, "lat": round(p["c"][0], 4), "lon": round(p["c"][1], 4),
            "h": h, "m": m, "p": prov,
            "pp": bool(RE_PP.search(nombre) or RE_PP_TAG.search(golf_vals)),
            "c": pais, "_origen_h": origen_h,
            # Un numero que sale dos veces (dos recorridos en el mismo recinto) no
            # se sabe de cual es: se deja sin green antes que poner el de otro
            "_g": {n: v[0] for n, v in p["gr"].items() if len(v) == 1},
            "_g_dudas": {n: [g[0] for g in v] for n, v in p["gr"].items() if len(v) > 1},
            "_g_rep": sum(1 for v in p["gr"].values() if len(v) > 1),
            # calidad para decidir que duplicado conservar
            "_q": (1 if p["an"] else 0, 1 if h else 0, len(t)),
        })

# Duplicados: mismo nombre normalizado a menos de 500 m. Gana el de mas calidad
# (poligono > punto, con hoyos, mas etiquetas) y hereda lo que le falte.
candidatos.sort(key=lambda x: x["_q"], reverse=True)
por_nombre, finales = {}, []
for x in candidatos:
    clave = norm(x["n"])
    gemelo = next((y for y in por_nombre.get(clave, [])
                   if dist_m(x["lat"], x["lon"], y["lat"], y["lon"]) < 500), None)
    if gemelo:
        stats["duplicados"] += 1
        # una etiqueta explicita de hoyos manda sobre un recuento de golf=hole
        if x["_origen_h"] == "etiqueta" and gemelo["_origen_h"] != "etiqueta":
            gemelo["h"], gemelo["_origen_h"] = x["h"], "etiqueta"
        for k in ("h", "m", "p", "_origen_h"):
            if gemelo.get(k) is None and x.get(k) is not None:
                gemelo[k] = x[k]
        gemelo["pp"] = gemelo["pp"] or x["pp"]
        for n, v in x["_g"].items():
            gemelo["_g"].setdefault(n, v)
        for n, v in x["_g_dudas"].items():
            gemelo["_g_dudas"].setdefault(n, v)
        continue
    por_nombre.setdefault(clave, []).append(x)
    finales.append(x)

finales.sort(key=lambda x: (x["c"] != "ES", x["c"], norm(x["n"]), x["lat"], x["lon"]))

salida_json = []
for x in finales:
    if x["_origen_h"] == "etiqueta":
        stats["h_etiqueta"] += 1
    elif x["_origen_h"] == "contado":
        stats["h_contado"] += 1
    o = {"n": x["n"], "lat": x["lat"], "lon": x["lon"],
         "h": x["h"], "m": x["m"], "p": x["p"]}
    if x["pp"]:
        o["pp"] = True
    if x["c"] != "ES":
        o["c"] = x["c"]
    salida_json.append(o)

if not salida_json:
    print("ERROR: no ha salido ningun campo", file=sys.stderr)
    sys.exit(1)

datos = json.dumps(salida_json, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
with open(os.path.join(salida, "campos.json"), "wb") as f:
    f.write(datos + b"\n")

# Greens aportados: rellenan los hoyos que el mapa no numera. Solo los confirmados en
# el campo mandan sobre el mapa; el resto, si no casa con lo que el mapa si numera, o
# si no se sabe de que campo es, se queda fuera. Un numero que el mapa trae dos veces
# solo entra si el aporte señala uno de esos dos greens.
hay_mapa = any(x["_g"] for x in finales)
distinto = lambda p, q: dist_m(*p, *q) > APORTE_DISTINTO_M
por_campo, sin_entrar = {}, []
for nombre, centro, greens, confirmado in aportes:
    d, i = min((dist_m(*centro, x["lat"], x["lon"]), i) for i, x in enumerate(finales))
    if d > APORTE_CERCA_M:
        sin_entrar.append(f"{nombre} (no esta en el catalogo)")
    else:
        por_campo.setdefault(i, []).append((nombre, greens, confirmado))
for i, suyos in por_campo.items():
    nombre, greens, confirmado = suyos[0]
    mapa, dudas = finales[i]["_g"], finales[i]["_g_dudas"]
    if len(suyos) > 1:
        sin_entrar.append(f"{' / '.join(s[0] for s in suyos)} (mismo campo del catalogo)")
        continue
    comparables = [n for n in greens if n in mapa]
    choques = sorted(n for n in comparables if distinto(greens[n], mapa[n][0]))
    if not confirmado and (len(choques) > APORTE_CHOQUES
                           or len(choques) * APORTE_CHOQUES_DE > len(comparables)):
        sin_entrar.append(f"{nombre} (no casa con el mapa en {len(choques)} hoyos de {len(comparables)})")
        continue
    if choques and not confirmado:
        print(f"AVISO: {nombre}: se queda el green del mapa en los hoyos "
              f"{', '.join(map(str, choques))}, que el aporte pone en otro sitio", file=sys.stderr)
    for n, p in greens.items():
        # fuera: el que el mapa ya trae y el que no es ninguno de los dos que el mapa repite
        if not confirmado and (n in mapa or all(distinto(p, q) for q in dudas.get(n, [p]))):
            continue
        if dudas.pop(n, None):
            finales[i]["_g_rep"] -= 1
        mapa[n] = (p, "aportado")
for aviso in sin_entrar:
    print(f"AVISO: greens aportados sin entrar: {aviso}", file=sys.stderr)

# Los greens van en su propio fichero: solo los baja quien abre la ficha de un campo.
salida_greens = []
for x in finales:
    stats["g_repetidos"] += x["_g_rep"]
    for _, origen in x["_g"].values():
        stats["g_" + origen] += 1
    if x["_g"]:
        salida_greens.append({
            "s": [x["lat"], x["lon"]],
            "g": {str(n): [round(x["_g"][n][0][0], 5), round(x["_g"][n][0][1], 5)]
                  for n in sorted(x["_g"])}})
# Solo si ha llegado la consulta G de todos los paises y trae algo (los aportes solos
# no cuentan): a medias, o vacio,
# se queda el fichero anterior antes que publicar uno peor
con_greens = not sin_greens and hay_mapa
if con_greens:
    datos_g = json.dumps(salida_greens, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(os.path.join(salida, "greens-v1.json"), "wb") as f:
        f.write(datos_g + b"\n")

n = len(salida_json)
pct = lambda k: f"{100 * k / n:.1f}%"
por_pais = {}
for x in finales:
    por_pais[x["c"]] = por_pais.get(x["c"], 0) + 1
print(f"Campos: {n}  ({', '.join(f'{k}: {v}' for k, v in sorted(por_pais.items()))})")
print(f"Tamano: {len(datos) / 1024:.1f} KB bruto, "
      f"{len(gzip.compress(datos, 9)) / 1024:.1f} KB gzip")
print(f"Elementos OSM leidos: {stats['elementos']}; sin nombre descartados: "
      f"{stats['sin_nombre']}; minigolf descartados: {stats['minigolf']}; "
      f"duplicados fusionados: {stats['duplicados']}")
sin_h = sum(1 for o in salida_json if o["h"] is None)
print(f"Hoyos: {stats['h_etiqueta']} por etiqueta, {stats['h_contado']} contados "
      f"(golf=hole), {sin_h} sin dato ({pct(sin_h)})")
if con_greens:
    print(f"Greens: {len(salida_greens)} campos, {stats['g_contorno']} por el contorno del "
          f"green, {stats['g_trazado']} por el final del hoyo y {stats['g_aportado']} "
          f"aportados ({len(sin_entrar)} aportes sin entrar); {stats['g_repetidos']} "
          f"numeros repetidos sin poner; {len(datos_g) / 1024:.1f} KB bruto, "
          f"{len(gzip.compress(datos_g, 9)) / 1024:.1f} KB gzip")
else:
    print(f"Greens: no se escribe greens-v1.json ({'falta la consulta G de ' + ', '.join(sin_greens) if sin_greens else 'no ha salido ninguno'})")
print(f"Sin municipio: {pct(sum(1 for o in salida_json if o['m'] is None))}; "
      f"sin provincia: {pct(sum(1 for o in salida_json if o['p'] is None))}; "
      f"marcados pp: {sum(1 for o in salida_json if o.get('pp'))}")
PY

# --- Atribucion --------------------------------------------------------------

cat > "$SALIDA/ATRIBUCION.txt" <<EOF
campos.json y greens-v1.json — bases de datos derivadas de OpenStreetMap
Generadas el $(date -u +%Y-%m-%d) con campos-golf.sh (consultas Overpass de
leisure=golf_course, golf=hole y golf=green) y los greens de
datos/greens-aportados.json, que salen del mismo mapa y se han contrastado
con la tarjeta del campo. Los de algun campo se han situado a mano sobre
la ortofoto del PNOA (CC BY 4.0, cedido por (c) Instituto Geografico Nacional
de Espana).

Contiene informacion de OpenStreetMap (https://www.openstreetmap.org/), que se
ofrece aqui bajo la Open Database License (ODbL) 1.0:
https://opendatacommons.org/licenses/odbl/1-0/

(c) Colaboradores de OpenStreetMap — https://www.openstreetmap.org/copyright

Son bases de datos derivadas y se distribuyen bajo esa misma licencia
ODbL 1.0. Los derechos sobre cada contenido individual se rigen por la Database
Contents License 1.0: https://opendatacommons.org/licenses/dbcl/1-0/
Este aviso debe conservarse junto al fichero.

Texto a mostrar en la aplicacion (con enlaces):
  Campos de golf y greens: (c) colaboradores de OpenStreetMap, datos bajo licencia ODbL.
  https://www.openstreetmap.org/copyright
EOF

echo "Listo: $SALIDA/campos.json, greens-v1.json (si hubo consulta G) y ATRIBUCION.txt" >&2
