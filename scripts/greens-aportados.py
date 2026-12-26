#!/usr/bin/env python3
"""
greens-aportados.py — Prepara los greens que el catalogo no saca solo del mapa.

Lee  datos/greens-campos-espana.md   (greens y salidas hoyo a hoyo, con su calidad)
Deja datos/greens-aportados.json, que scripts/campos-golf.sh mezcla con lo que
saca de OpenStreetMap al generar datos/greens-v1.json:

  [{"n": nombre, "s": [lat, lon], "g": {"1": [lat, lon], ...}[, "f": true]}]

  s  centro del campo, para casarlo con el del catalogo
  g  centro del green de cada hoyo, 5 decimales
  f  la numeracion esta confirmada en el campo: manda sobre la del mapa

Solo pasa lo que se puede dar por bueno. Se queda fuera, para que lo ponga a
mano quien conozca el campo:
  - las filas «dudoso» y «deducido» (salvo en un campo confirmado), y el campo
    entero si lo son un tercio o mas: ahi tampoco son de fiar las demas;
  - dos hoyos con el mismo green, si no son el mismo hoyo en cada vuelta de un
    campo de 9: uno de los dos esta mal y no se sabe cual;
  - los campos con varios recorridos, y los que salen en dos bloques: el
    catalogo guarda un solo juego de greens por campo y no se sabria cual es;
  - los campos con algun green lejos del centro o con un salto imposible entre
    dos hoyos seguidos: señal de que se han mezclado con los del campo de al lado.

Las salidas de amarillas del fichero no se usan todavia: se quedan en el MD.

Uso, desde la raiz del repo:  python3 scripts/greens-aportados.py
"""
import json
import math
import re
import sys

ENTRADA = 'datos/greens-campos-espana.md'
SALIDA = 'datos/greens-aportados.json'
MISMO_CAMPO_M = 150   # dos bloques con el centro mas cerca que esto son el mismo campo
LEJOS_M = 2000        # un green mas lejos que esto del centro no es de este campo
SALTO_M = 900         # ni hay tanto de un green al del hoyo siguiente
MISMO_GREEN_M = 10    # dos hoyos mas cerca que esto comparten green
DUDOSAS = 3           # con una fila dudosa de cada tantas, el campo entero se queda fuera

RE_CENTRO = re.compile(r'· Centro: (-?[\d.]+), (-?[\d.]+)')
RE_CONFIRMADO = re.compile(r'numeraci[oó]n confirmada', re.I)


def metros(a, b):
    """Distancia entre dos puntos [lat, lon]"""
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(min(1.0, math.sqrt(h)))


def numero(texto):
    try:
        return float(texto)
    except ValueError:
        return None


def leer(ruta):
    """Los campos del MD: nombre, centro, si esta confirmado y sus tablas (una por recorrido)"""
    campos, campo, tabla = [], None, None
    with open(ruta, encoding='utf-8') as f:
        for linea in f:
            linea = linea.strip()
            if linea.startswith('### '):
                campo, tabla = {'n': linea[4:].strip(), 's': None, 'f': False, 'tablas': []}, None
                campos.append(campo)
            elif campo is None:
                continue
            elif linea.startswith('- Provincia:'):
                centro = RE_CENTRO.search(linea)
                campo['s'] = [float(centro.group(1)), float(centro.group(2))] if centro else None
            elif linea.startswith('- Origen:'):
                campo['f'] = bool(RE_CONFIRMADO.search(linea))
            elif linea.startswith('| Hoyo'):
                # cada cabecera abre tabla: algun bloque no trae la linea «Recorrido»
                tabla = []
                campo['tablas'].append(tabla)
            elif linea.startswith('|') and tabla is not None:
                celdas = [c.strip() for c in linea.strip('|').split('|')]
                # Las coordenadas se cuentan desde el final: hay filas con las primeras celdas descolocadas
                if len(celdas) < 8 or not celdas[0].isdigit():
                    continue
                green = [numero(celdas[-6]), numero(celdas[-5])]
                if None not in green:
                    tabla.append({'n': int(celdas[0]), 'g': green, 'calidad': celdas[-1].split(' · ')})
    return campos


def fiable(fila):
    return 'ok' in fila['calidad'] and not {'dudoso', 'deducido'} & set(fila['calidad'])


def greens_de(campo, repetidos):
    """Los greens que pasan de un campo, o el motivo por el que se queda fuera"""
    if not campo['s']:
        return 'sin centro'
    if campo['n'] in repetidos:
        return 'sale en dos bloques'
    if len(campo['tablas']) != 1:
        return 'varios recorridos'
    tabla = [f for f in campo['tablas'][0] if 1 <= f['n'] <= 18]
    filas = [f for f in tabla if campo['f'] or fiable(f)]
    greens = {f['n']: f['g'] for f in filas}
    if not greens:
        return 'sin filas fiables'
    if len(greens) != len(filas):
        return 'hoyos repetidos'
    if (len(tabla) - len(filas)) * DUDOSAS >= len(tabla):
        return 'demasiadas filas dudosas'
    compartidos = {n for n in greens for m in greens
                   if n != m and abs(n - m) != 9 and metros(greens[n], greens[m]) <= MISMO_GREEN_M}
    greens = {n: g for n, g in greens.items() if n not in compartidos}
    if not greens:
        return 'sin filas fiables'
    if any(metros(g, campo['s']) > LEJOS_M for g in greens.values()):
        return 'greens lejos del centro'
    if any(n + 1 in greens and metros(greens[n], greens[n + 1]) > SALTO_M for n in greens):
        return 'saltos entre hoyos seguidos'
    return greens


def main():
    campos = leer(ENTRADA)
    repetidos = {a['n'] for a in campos for b in campos
                 if a is not b and a['s'] and b['s'] and metros(a['s'], b['s']) <= MISMO_CAMPO_M}
    salida, fuera = [], {}
    for campo in campos:
        greens = greens_de(campo, repetidos)
        if isinstance(greens, str):
            fuera.setdefault(greens, []).append(campo['n'])
            continue
        aporte = {'n': campo['n'], 's': campo['s'],
                  'g': {str(n): [round(greens[n][0], 5), round(greens[n][1], 5)] for n in sorted(greens)}}
        if campo['f']:
            aporte['f'] = True
        salida.append(aporte)
    if not salida:
        sys.exit(f'ERROR: no ha salido ningun campo de {ENTRADA}')
    salida.sort(key=lambda a: (a['n'], a['s']))
    with open(SALIDA, 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(a, ensure_ascii=False, separators=(',', ':')) for a in salida) + '\n]\n')
    print(f"{SALIDA}: {len(salida)} campos de {len(campos)}, {sum(len(a['g']) for a in salida)} greens; "
          f"{sum(1 for a in salida if a.get('f'))} confirmados")
    for motivo, nombres in sorted(fuera.items()):
        print(f"  fuera por {motivo} ({len(nombres)}): {', '.join(sorted(set(nombres)))}")


if __name__ == '__main__':
    main()
