#!/usr/bin/env python3
"""
tarjetas-app.py — Prepara para la app las tarjetas de los campos.

Lee  datos/tarjetas/tarjetas.json   (lo extraido, con fuentes y notas)
Deja mimes-app/public/datos/tarjetas-v1.json, que se publica junto a la web (si
cambia el formato, cambia el numero: las versiones viejas de la app siguen con el suyo):

  [{"n": nombre, "s": [[lat, lon], ...],
    "r": [{"n": recorrido, "p": "443545...", "h": [7, 13, ...] | null,
           "b": [[barra, valor | null, slope | null, [metros por hoyo] | null], ...]}]}]

Solo pasan los recorridos de 9 o 18 hoyos con todos los pares. Lo dudoso se
queda en blanco para que lo rellene quien tenga la tarjeta delante:
  - el handicap de los hoyos, si falta alguno o hay repetidos;
  - el valor y el slope de una barra cuando no casan con su longitud.

Casi ninguna fuente dice si el valor de campo es el de caballeros o el de
damas. Se deduce de la longitud (valor ≈ yardas/220 + 40,9 para caballeros y
yardas/180 + 40,1 para damas) y la barra de damas lleva «(damas)» en el nombre.
Ante la duda, en blanco: si no hay longitud con que comparar, si no casa con
ninguno, o si en un recorrido todas saldrian de damas (lo normal es que sea un
campo dificil con sus valores de caballeros, y no hay forma de saberlo).

Uso, desde la raiz del repo:  python3 scripts/tarjetas-app.py
"""
import json
import re
import sys

ENTRADA = 'datos/tarjetas/tarjetas.json'
SALIDA = 'mimes-app/public/datos/tarjetas-v1.json'
MAX_BARRAS = 8
MARGEN = 2.5  # cuanto puede separarse el valor de campo del que sale de la longitud

SIN_NOMBRE = re.compile(r'^(sin[ _]|est[aá]ndar|principal|[uú]nica|barras?[ _]?\d{3,}|barras?[ _]?\d?$|\d{3,}$)', re.I)
CABALLEROS = {'caballeros', 'gentlemen', 'hombres', 'men'}
DAMAS = {'señoras', 'ladies', 'damas', 'mujeres', 'women'}


def nombre_de(barra, sola):
    """El nombre con el que se vera la barra; None si no hay forma de llamarla"""
    crudo = (barra.get('nombre') or '').strip()
    limpio = crudo.replace('_', ' ').lower()
    if limpio in CABALLEROS: return 'Caballeros'
    if limpio in DAMAS: return 'Damas'
    if re.fullmatch(r'\d{2}', limpio): return f'Barras {limpio}'
    if not limpio or SIN_NOMBRE.match(limpio):
        metros = barra.get('metros_total')
        return f'{metros} m' if metros else ('Única' if sola else None)
    return limpio[0].upper() + limpio[1:]


def sexo_de(barra, metros, hoyos):
    """'H' o 'M' si la fuente lo dice ('dicho') o sale de la longitud ('deducido'); None si no hay forma de saberlo"""
    if barra.get('sexo') in ('H', 'M'): return barra['sexo'], 'dicho'
    valor = barra.get('valor')
    if not valor or not metros: return None, None
    lejos = {'H': 99.0, 'M': 99.0}
    # En campos de 9, el valor y los metros pueden venir de una vuelta o de las dos
    for yardas in ([metros * 1.0936] if hoyos == 18 else [metros * 1.0936, metros * 2.1872]):
        for sexo, esperado in (('H', yardas / 220 + 40.9), ('M', yardas / 180 + 40.1)):
            for v in ([valor] if hoyos == 18 else [valor, valor * 2]):
                lejos[sexo] = min(lejos[sexo], abs(v - esperado))
    # En campos cortos las dos cuentas se parecen: si puede ser el de caballeros, lo es
    if lejos['H'] <= MARGEN: return 'H', 'deducido'
    return ('M', 'deducido') if lejos['M'] <= MARGEN else (None, None)


def entre(v, minimo, maximo):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and minimo <= v <= maximo else None


# Media tarjeta de un campo de 18: dejaria el campo en 9 hoyos sin avisar
A_MEDIAS = re.compile(r'primeros 9|solo 9|9 de (los )?18', re.I)


def recorrido_de(r):
    if A_MEDIAS.search(r.get('nombre') or ''): return None
    hoyos = sorted(r.get('hoyos') or [], key=lambda h: h.get('n') or 0)
    cuantos = len(hoyos)
    if cuantos not in (9, 18) or [h.get('n') for h in hoyos] != list(range(1, cuantos + 1)): return None
    pares = [h.get('par') for h in hoyos]
    if any(not isinstance(p, int) or not 3 <= p <= 6 for p in pares): return None
    hcp = [h.get('hcp') for h in hoyos]
    hcp_ok = all(isinstance(x, int) and 1 <= x <= 18 for x in hcp) and len(set(hcp)) == cuantos

    origen = [b for b in r.get('barras') or [] if isinstance(b, dict)]
    barras, vistos = [], set()
    # Primero las de caballeros: a igual color, la que se queda con el nombre limpio
    juzgadas = []
    for b in origen:
        metros = [(h.get('metros') or {}).get(b.get('nombre')) for h in hoyos]
        metros = [round(m) for m in metros] if all(entre(m, 30, 700) for m in metros) else None
        # En pares 3 la cuenta de la longitud no vale: solo se fia lo que la fuente dice
        longitud = None if set(pares) == {3} else b.get('metros_total') or sum(metros or [])
        sexo, como = sexo_de(b, longitud, cuantos)
        juzgadas.append((b, sexo, como, metros))
    # Todas de damas y ninguna porque lo diga la fuente: no se sabe, y se quedan sin valor
    if not any(sexo == 'H' for _, sexo, _, _ in juzgadas):
        juzgadas = [(b, sexo if como == 'dicho' else None, como, metros) for b, sexo, como, metros in juzgadas]
    for b, sexo, _, metros in sorted(juzgadas, key=lambda x: x[1] == 'M'):
        nombre = nombre_de(b, len(origen) == 1)
        if not nombre: continue
        if sexo == 'M' and 'damas' not in nombre.lower(): nombre += ' (damas)'
        if nombre.lower() in vistos: continue
        vistos.add(nombre.lower())
        # Los mismos limites que pone la pantalla del campo al guardar
        valor = entre(b.get('valor'), 20, 90) if sexo else None
        slope = entre(b.get('slope'), 55, 155) if sexo else None
        barras.append([nombre[:40].strip(), valor, int(slope) if slope else None, metros])
    return {'n': (r.get('nombre') or 'Principal').strip(), 'p': ''.join(map(str, pares)), 'h': hcp if hcp_ok else None, 'b': barras[:MAX_BARRAS]}


def main():
    campos, cuenta = [], {'campos': 0, 'recorridos': 0, 'sin handicap': 0, 'barras': 0, 'con valor': 0, 'damas': 0, 'con metros': 0}
    for c in json.load(open(ENTRADA, encoding='utf-8')):
        if c.get('estado') not in ('ok', 'parcial') or not c.get('sitios'): continue
        recorridos = [x for x in map(recorrido_de, c.get('recorridos') or []) if x]
        if not recorridos: continue
        campos.append({'n': c['campo'], 's': c['sitios'], 'r': recorridos})
        cuenta['campos'] += 1
        for r in recorridos:
            cuenta['recorridos'] += 1
            cuenta['sin handicap'] += r['h'] is None
            for nombre, valor, _slope, metros in r['b']:
                cuenta['barras'] += 1
                cuenta['con valor'] += valor is not None
                cuenta['damas'] += 'damas' in nombre.lower()
                cuenta['con metros'] += metros is not None
    json.dump(campos, open(SALIDA, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(cuenta, file=sys.stderr)


if __name__ == '__main__':
    main()
