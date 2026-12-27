#!/usr/bin/env python3
"""
mapa-campo.py — El plano de un campo, hoyo a hoyo, a partir de lo que tiene
dibujado OpenStreetMap. Lo llama scripts/mapas-campos.sh, campo a campo.

Lee  la respuesta de Overpass con lo que hay alrededor del campo (calles,
     greens, bunkers, salidas, agua y el trazado de cada hoyo)
Deja el plano para la app (formato de datos/mapas-v1/, ver mapas-campos.sh):

  {"n": nombre, "s": [lat, lon],
   "h": {"1": {"l": [dy, dx, dy, dx, ...], "p": 4}, ...},
   "f": [["c", [dy, dx, ...]], ...],
   "o": ["osm"]}

  h  la linea de juego de cada hoyo, de la salida al green, y su par si el mapa lo dice
  f  las figuras del campo: c calle, g green, b bunker, s salida, a agua y
     r el recinto del campo
  Los puntos van en millonesimas de grado (unos 10 cm) contadas desde `s`.

El numero de cada hoyo sale de su etiqueta `ref` si no se repite en el campo. Lo
que falte se casa con los greens de datos/greens-aportados.json: el hoyo que
acaba en el green 7 es el 7. En un campo con la numeracion confirmada mandan
esos greens. Un green sabido que el mapa no tiene dibujado se pinta como un
circulo en su sitio: con el recinto y los greens ya hay plano, aunque pobre.

Un campo que el mapa no tiene dibujado se puede trazar a mano (datos/mapas/a-mano/):
el mismo formato con los puntos en grados, [lat, lon], y "o" con la fuente del
trazado. Si hay capa a mano, manda entera: del mapa solo se queda el recinto.
El plano dice de donde sale en "o" (osm, pnoa), que la app cita al pie.

Uso:  python3 scripts/mapa-campo.py CRUDO.json LAT LON NOMBRE SALIDA.json [APORTADOS.json [A_MANO.json]]
Sale con 3, sin escribir nada, si el mapa no tiene nada dibujado de ese campo.
"""
import json
import math
import re
import sys

MISMO_CAMPO_M = 150    # hasta aqui del centro pedido, un campo del mapa es el pedido
SIN_CONTORNO_M = 1200  # si el campo no tiene contorno, vale lo que haya hasta aqui
BORDE_M = 40           # lo que puede salirse una figura del contorno del campo
GREEN_CERCA_M = 30     # hasta aqui del final del hoyo, un green es el suyo
GREEN_ENCIMA_M = 15    # y hasta aqui del principio, el hoyo esta dibujado al reves
FINURA_M = 0.8         # lo que puede apartarse una figura de su dibujo al aligerarla
FINURA_LINEA_M = 2
GREEN_PINTADO_M = 9    # el radio del green que se pinta cuando el mapa no lo trae
SIN_DIBUJO = 3         # codigo de salida: el mapa no tiene nada de ese campo
A_MANO_LEJOS_M = 3000  # mas lejos del centro, un punto trazado a mano es un error
FUENTES_A_MANO = {'pnoa'}  # ortofoto del PNOA (CC BY 4.0, scne.es)
TIPOS = {'fairway': 'c', 'green': 'g', 'bunker': 'b', 'tee': 's',
         'water_hazard': 'a', 'lateral_water_hazard': 'a'}


def metros(a, b):
    """Distancia entre dos puntos (lat, lon)"""
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(min(1.0, math.sqrt(h)))


def puntos_de(geometria):
    return [(g['lat'], g['lon']) for g in (geometria or []) if g]


def coser(tramos):
    """Une los tramos de una relacion en anillos"""
    pendientes, anillos = [t for t in tramos if len(t) >= 2], []
    while pendientes:
        actual, avanza = list(pendientes.pop()), True
        while actual[0] != actual[-1] and avanza:
            avanza = False
            for i, t in enumerate(pendientes):
                if t[0] == actual[-1]: actual += t[1:]
                elif t[-1] == actual[-1]: actual += t[-2::-1]
                elif t[-1] == actual[0]: actual = t[:-1] + actual
                elif t[0] == actual[0]: actual = t[:0:-1] + actual
                else: continue
                pendientes.pop(i)
                avanza = True
                break
        if len(actual) >= 3:
            anillos.append(actual)
    return anillos


def anillos_de(elemento):
    """Los contornos de una via cerrada o de una relacion (sin sus huecos)"""
    if elemento['type'] == 'way':
        puntos = puntos_de(elemento.get('geometry'))
        return [puntos] if len(puntos) >= 3 else []
    if elemento['type'] == 'relation':
        return coser([puntos_de(m.get('geometry')) for m in elemento.get('members', [])
                      if m.get('type') == 'way' and m.get('role') != 'inner'])
    return []


def centro_de(puntos):
    return (sum(p[0] for p in puntos) / len(puntos), sum(p[1] for p in puntos) / len(puntos))


def dentro(p, anillo):
    hay, j = False, len(anillo) - 1
    for i in range(len(anillo)):
        (yi, xi), (yj, xj) = anillo[i], anillo[j]
        if (yi > p[0]) != (yj > p[0]) and p[1] < (xj - xi) * (p[0] - yi) / (yj - yi) + xi:
            hay = not hay
        j = i
    return hay


def aligerar(puntos, finura, origen):
    """Douglas-Peucker en metros: quita los puntos que no cambian el dibujo"""
    k = math.cos(math.radians(origen[0])) * 111320
    xy = [((p[1] - origen[1]) * k, (p[0] - origen[0]) * 111320) for p in puntos]
    quedan = [False] * len(xy)
    quedan[0] = quedan[-1] = True
    pila = [(0, len(xy) - 1)]
    while pila:
        a, b = pila.pop()
        (ax, ay), (bx, by) = xy[a], xy[b]
        largo = math.hypot(bx - ax, by - ay)
        lejos, cual = 0.0, None
        for i in range(a + 1, b):
            x, y = xy[i]
            d = (abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / largo) if largo else math.hypot(x - ax, y - ay)
            if d > lejos:
                lejos, cual = d, i
        if cual is not None and lejos > finura:
            quedan[cual] = True
            pila += [(a, cual), (cual, b)]
    return [p for p, q in zip(puntos, quedan) if q]


def leer_a_mano(ruta, sitio):
    """La capa trazada a mano de un campo; ValueError si algo no cuadra"""
    with open(ruta, encoding='utf-8') as f:
        capa = json.load(f)

    def puntos(lista, minimo):
        if not isinstance(lista, list) or len(lista) < minimo:
            raise ValueError(f'faltan puntos: {lista!r}')
        for p in lista:
            if (not isinstance(p, list) or len(p) != 2 or any(isinstance(v, bool) or not isinstance(v, (int, float)) for v in p)
                    or not all(math.isfinite(v) for v in p) or metros(p, sitio) > A_MANO_LEJOS_M):
                raise ValueError(f'punto mal escrito o fuera del campo: {p!r}')
        return [tuple(p) for p in lista]

    if not isinstance(capa, dict) or capa.get('o') not in FUENTES_A_MANO:
        raise ValueError('la capa a mano no dice de donde sale ("o")')
    hoyos = {}
    for n, h in capa.get('h', {}).items():
        if not re.fullmatch(r'[1-9]|1[0-8]', n) or not isinstance(h, dict) or h.get('p') not in (None, 3, 4, 5, 6):
            raise ValueError(f'hoyo mal escrito: {n!r}')
        hoyos[int(n)] = {'trazo': puntos(h.get('l'), 2), 'par': h.get('p')}
    figuras = []
    for figura in capa.get('f', []):
        if not isinstance(figura, list) or len(figura) != 2 or figura[0] not in set(TIPOS.values()):
            raise ValueError(f'figura mal escrita: {str(figura)[:60]}')
        figuras.append((figura[0], puntos(figura[1], 3)))
    return {'o': capa['o'], 'h': hoyos, 'f': figuras}


def plano(elementos, sitio, nombre, greens_sabidos, confirmado, a_mano=None):
    """El plano del campo que esta en `sitio`, y un resumen de lo que trae"""
    campos = [e for e in elementos if e.get('tags', {}).get('leisure') == 'golf_course']
    contornos = []
    for campo in campos:
        anillos = anillos_de(campo)
        # El pedido es el campo que tiene el sitio dentro, o su centro al lado
        if anillos and (any(dentro(sitio, a) for a in anillos)
                        or metros(centro_de([p for a in anillos for p in a]), sitio) <= MISMO_CAMPO_M):
            contornos += anillos
    # De otro campo es lo que cae dentro del contorno de otro y fuera del pedido
    ajenos = [a for c in campos for a in anillos_de(c) if a not in contornos]

    def es_suyo(puntos):
        c = centro_de(puntos)
        if not contornos:
            return metros(c, sitio) <= SIN_CONTORNO_M and not any(dentro(c, a) for a in ajenos)
        return any(dentro(c, a) or min(metros(c, q) for q in a) <= BORDE_M for a in contornos)

    # Las figuras: las trazadas a mano si las hay y, si no, las del mapa
    def del_mapa():
        for e in elementos:
            etiquetas = e.get('tags', {})
            tipo = TIPOS.get(etiquetas.get('golf')) or ('a' if etiquetas.get('natural') == 'water' else None)
            for anillo in (anillos_de(e) if tipo else []):
                if es_suyo(anillo):
                    yield tipo, anillo

    figuras, greens, cuenta = [], [], {}
    for tipo, anillo in (a_mano['f'] if a_mano else del_mapa()):
        if tipo == 'g':
            greens.append(centro_de(anillo[:-1] if anillo[0] == anillo[-1] else anillo))
        ligero = aligerar(anillo, FINURA_M, sitio)
        if len(ligero) >= 3:
            figuras.append((tipo, ligero))
            cuenta[tipo] = cuenta.get(tipo, 0) + 1

    def cerca(p, lista):
        return min(((metros(p, q), q) for q in lista), default=(float('inf'), None))

    # Los greens que se saben y el mapa no dibuja (los de la segunda vuelta de un campo de 9 ya estan)
    pintados = 0
    for green in greens_sabidos.values():
        if cerca(green, greens)[0] > GREEN_CERCA_M:
            ancho = GREEN_PINTADO_M / 111320
            figuras.append(('g', [(green[0] + ancho * math.sin(a), green[1] + ancho * math.cos(a) / math.cos(math.radians(green[0])))
                                  for a in (2 * math.pi * i / 16 for i in range(17))]))
            greens.append(green)
            pintados += 1
    for anillo in contornos:
        figuras.append(('r', aligerar(anillo, FINURA_LINEA_M, sitio)))

    trazados = []
    for e in ([] if a_mano else elementos):
        etiquetas = e.get('tags', {})
        trazo = puntos_de(e.get('geometry'))
        if e['type'] != 'way' or etiquetas.get('golf') != 'hole' or len(trazo) < 2 or not es_suyo(trazo):
            continue
        # Dibujado al reves: empieza encima de un green y acaba mas lejos de cualquier otro
        d_ini, d_fin = cerca(trazo[0], greens)[0], cerca(trazo[-1], greens)[0]
        if d_ini <= GREEN_ENCIMA_M and d_ini < d_fin:
            trazo = trazo[::-1]
        numero = re.fullmatch(r'\s*0*(\d{1,2})\s*', str(etiquetas.get('ref', '')))
        par = re.fullmatch(r'\s*([3-6])\s*', str(etiquetas.get('par', '')))
        trazados.append({'trazo': trazo, 'ref': int(numero.group(1)) if numero and 1 <= int(numero.group(1)) <= 18 else None,
                         'par': int(par.group(1)) if par else None})

    hoyos = dict(a_mano['h']) if a_mano else {}
    if not confirmado and not a_mano:
        for n in range(1, 19):
            suyos = [t for t in trazados if t['ref'] == n]
            if len(suyos) == 1:
                hoyos[n] = suyos[0]
    for n, green in ({} if a_mano else greens_sabidos).items():
        if n in hoyos:
            continue
        d, cual = min(((metros(t['trazo'][-1], green), i) for i, t in enumerate(trazados)
                       if not any(t is h for h in hoyos.values())), default=(float('inf'), None))
        if d <= GREEN_CERCA_M:
            hoyos[n] = trazados[cual]

    def plegar(puntos):
        return [v for p in puntos for v in (round((p[0] - sitio[0]) * 1e6), round((p[1] - sitio[1]) * 1e6))]

    del_osm = bool(contornos) or not a_mano
    salida = {'n': nombre, 's': list(sitio), 'o': (['osm'] if del_osm else []) + ([a_mano['o']] if a_mano else []),
              'h': {str(n): {'l': plegar(aligerar(h['trazo'], FINURA_LINEA_M, sitio)), **({'p': h['par']} if h['par'] else {})}
                    for n, h in sorted(hoyos.items())},
              'f': [[tipo, plegar(puntos)] for tipo, puntos in figuras]}
    resumen = (f"{nombre}{' (trazado a mano)' if a_mano else ''}: contorno {'si' if contornos else 'NO'}; "
               f"calles {cuenta.get('c', 0)}, greens {cuenta.get('g', 0)}, bunkers {cuenta.get('b', 0)}, "
               f"salidas {cuenta.get('s', 0)}, agua {cuenta.get('a', 0)}, greens pintados {pintados}; "
               f"hoyos trazados {len(a_mano['h']) if a_mano else len(trazados)}, con numero {len(hoyos)} ({', '.join(map(str, sorted(hoyos))) or 'ninguno'})")
    return salida, resumen


def main():
    crudo, lat, lon, nombre, destino = sys.argv[1:6]
    sitio = (float(lat), float(lon))
    with open(crudo, encoding='utf-8') as f:
        elementos = json.load(f)['elements']
    sabidos, confirmado = {}, False
    if len(sys.argv) > 6 and sys.argv[6]:
        with open(sys.argv[6], encoding='utf-8') as f:
            for aporte in json.load(f):
                if metros(aporte['s'], sitio) <= MISMO_CAMPO_M:
                    sabidos = {int(n): tuple(p) for n, p in aporte['g'].items()}
                    confirmado = aporte.get('f') is True
    a_mano = leer_a_mano(sys.argv[7], sitio) if len(sys.argv) > 7 and sys.argv[7] else None
    salida, resumen = plano(elementos, sitio, nombre, sabidos, confirmado, a_mano)
    print(resumen)
    if not salida['h'] and all(tipo == 'r' for tipo, _ in salida['f']):
        sys.exit(SIN_DIBUJO)
    with open(destino, 'w', encoding='utf-8') as f:
        f.write(json.dumps(salida, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
