import { describe, expect, it } from 'vitest'
import { clasificar, clasificarLiga, golpesDeJuego, hoyosDe, puntosStableford, repartirGolpes, resultadoDe } from '../logica/puntuacion'
import { estadisticasDe } from '../logica/estadisticas'
import { conSigno, escribirIndice, leerIndice, leerNumero } from '../logica/texto'
import { claveGolpe, SIN_APUNTAR, type Hoyo, type Partida } from '../logica/tipos'

const HCP = [7, 15, 3, 11, 17, 1, 9, 13, 5, 8, 16, 4, 12, 18, 2, 10, 14, 6]
const PAR = [4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4]
const campo18: Hoyo[] = HCP.map((hcp, i) => ({ n: i + 1, par: PAR[i]!, hcp })) // par 72
const campo9: Hoyo[] = campo18.slice(0, 9) // par 36

function partida(cambios: Partial<Partida> = {}, tarjetas: Record<string, (number | 'raya' | null)[]> = {}): Partida {
  const hoyos = cambios.hoyos ?? campo18
  const golpes: Partida['golpes'] = {}
  for (const [id, t] of Object.entries(tarjetas)) {
    t.forEach((g, i) => { golpes[claveGolpe(id, hoyos[i]!.n)] = { ...SIN_APUNTAR, golpes: g === 'raya' ? null : g, raya: g === 'raya', version: 1 } })
  }
  return {
    id: 'p', campoId: null, campo: 'Prueba', fecha: '2026-12-26', hoyos, modalidad: 'stableford', porcentaje: 100,
    estado: 'cerrada', ligaId: null, creadaPor: 'a', creadaEn: '',
    jugadores: Object.keys(tarjetas).map(id => ({ id, indice: 0, barra: null, hcp: 0 })), golpes, ...cambios,
  }
}
const alPar = (extra = 0) => campo18.map(h => h.par + extra)

describe('golpes que recibe cada uno', () => {
  const barra = { nombre: 'Amarillas', slope: 128, valor: 71.2 }
  it('indice x slope/113 + (valor de campo - par)', () => {
    // 18,4 x 128/113 = 20,84; menos 0,8 = 20,04
    expect(golpesDeJuego(18.4, barra, campo18, 18, 100)).toBe(20)
    expect(golpesDeJuego(18.4, barra, campo18, 18, 95)).toBe(19)
  })
  it('sin slope ni valor de campo usa el indice', () => {
    expect(golpesDeJuego(18.5, undefined, campo18, 18, 100)).toBe(19)
    expect(golpesDeJuego(18.4, { nombre: 'x', slope: null, valor: null }, campo18, 18, 100)).toBe(18)
  })
  it('a 9 hoyos, la mitad', () => {
    expect(golpesDeJuego(18.4, barra, campo18, 9, 100)).toBe(10)
  })
  it('campo de 9: da igual si el valor viene para una vuelta o para dos', () => {
    const una = golpesDeJuego(20, { nombre: 'x', slope: 120, valor: 34 }, campo9, 9, 100)
    expect(una).toBe(9) // 10 x 120/113 - 2 = 8,6
    expect(golpesDeJuego(20, { nombre: 'x', slope: 120, valor: 68 }, campo9, 9, 100)).toBe(una)
    expect(golpesDeJuego(20, { nombre: 'x', slope: 120, valor: 34 }, campo9, 18, 100)).toBe(17) // 21,2 - 4
  })
  it('sin indice no da -0', () => {
    expect(Object.is(golpesDeJuego(0, undefined, campo18, 18, 100), 0)).toBe(true)
  })
})

describe('reparto por hoyos', () => {
  const suma = (hcp: number, hoyos = campo18) => [...repartirGolpes(hcp, hoyos).values()].reduce((a, b) => a + b, 0)
  it('reparte siempre el total exacto', () => {
    for (let h = -20; h <= 72; h++) {
      expect(suma(h)).toBe(h)
      expect(suma(h, campo9)).toBe(h)
    }
  })
  it('con 20 da dos en los hoyos 1 y 2 de handicap', () => {
    const r = repartirGolpes(20, campo18)
    expect([r.get(6), r.get(15), r.get(3), r.get(14)]).toEqual([2, 2, 1, 1])
  })
  it('un handicap negativo devuelve en los mas faciles', () => {
    const r = repartirGolpes(-2, campo18)
    expect([r.get(14), r.get(5), r.get(2)]).toEqual([-1, -1, 0])
  })
  it('a 9 hoyos cuenta el orden entre los que se juegan', () => {
    const r = repartirGolpes(1, campo18.slice(9))
    expect(r.get(15)).toBe(1) // handicap 2: el mas dificil de la segunda vuelta
  })
  it('dos vueltas a un campo de 9: 18 handicaps distintos y el dificil sigue siendolo', () => {
    const h = hoyosDe({ id: '', nombre: '', hoyos: campo9, barras: [] }, 'dosVueltas')
    expect(h.map(x => x.n)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
    expect(new Set(h.map(x => x.hcp)).size).toBe(18)
    expect([h[5]!.hcp, h[14]!.hcp]).toEqual([1, 2])
  })
})

describe('puntos y clasificacion', () => {
  it('Stableford', () => {
    expect([2, 3, 4, 5, 6, 7].map(g => puntosStableford(4, g, 0))).toEqual([4, 3, 2, 1, 0, 0])
    expect(puntosStableford(4, 6, 2)).toBe(2)
  })
  it('jugar justo el handicap son 36 puntos', () => {
    const p = partida({}, { a: alPar(1) })
    p.jugadores[0]!.hcp = 18
    expect(resultadoDe(p, 'a')).toMatchObject({ puntos: 36, golpes: 90, sobrePar: 18, sobreParNeto: 0, neto: 72 })
  })
  it('los empates comparten puesto y el siguiente salta', () => {
    const p = partida({}, { a: alPar(1), b: alPar(), c: alPar(), d: alPar(2) })
    expect(clasificar(p).map(r => [r.id, r.puesto])).toEqual([['b', 1], ['c', 1], ['a', 3], ['d', 4]])
  })
  it('una raya en Stableford son 0 puntos; en medal deja sin resultado', () => {
    const conRaya = ['raya' as const, ...alPar().slice(1)]
    expect(clasificar(partida({}, { a: conRaya }))[0]).toMatchObject({ puntos: 34, puesto: 1 })
    expect(clasificar(partida({ modalidad: 'medal' }, { a: conRaya, b: alPar(3) })).map(r => [r.id, r.puesto])).toEqual([['b', 1], ['a', null]])
  })
  it('en marcha, medal compara contra el par de lo jugado', () => {
    const p = partida({ modalidad: 'medal', estado: 'en_juego' }, { a: [5, 4], b: [4, 3, 5, 4, 5] })
    expect(clasificar(p).map(r => [r.id, r.sobreParNeto])).toEqual([['b', 1], ['a', 2]])
  })
})

describe('liga', () => {
  const liga = { id: 'l', nombre: 'L', mejores: 2, activa: true }
  it('suma las mejores N y cuenta victorias; ignora otras ligas y las no cerradas', () => {
    const ps = [
      partida({ ligaId: 'l' }, { a: alPar(), b: alPar(1) }), // 36, 18
      partida({ ligaId: 'l' }, { a: alPar(1), b: alPar() }), // 18, 36
      partida({ ligaId: 'l' }, { b: alPar(1) }), //                 18, sin rival: no es victoria
      partida({ ligaId: 'otra' }, { a: alPar() }),
      partida({ ligaId: 'l', estado: 'en_juego' }, { a: alPar() }),
    ]
    expect(clasificarLiga(liga, ps)).toEqual([
      { id: 'a', puntos: 54, partidas: 2, victorias: 1, puesto: 1 },
      { id: 'b', puntos: 54, partidas: 3, victorias: 1, puesto: 1 },
    ])
    expect(clasificarLiga({ ...liga, mejores: null }, ps)[0]).toMatchObject({ id: 'b', puntos: 72 })
  })
})

describe('estadisticas', () => {
  it('solo cuenta los hoyos con el dato apuntado', () => {
    const p = partida({}, { a: [3, 3, 5, 6] })
    Object.assign(p.golpes['a:1']!, { putts: 1, salida: 'recta' }) //  par 4 en 3, 1 putt: green en 2
    Object.assign(p.golpes['a:2']!, { putts: 2, salida: 'derecha' }) // par 3: green en 1; la salida no cuenta
    Object.assign(p.golpes['a:4']!, { putts: 2, salida: 'izquierda' }) // par 4 en 6: green en 4
    const e = estadisticasDe('a', [p, partida({ estado: 'en_juego' }, { a: alPar() })])
    expect(e).toMatchObject({ partidas: 1, calles: 0.5, penalidadPorVuelta: null, mejorPuntos: null })
    expect(e.greenes).toBeCloseTo(2 / 3)
    expect(e.puttsPorHoyo).toBeCloseTo(5 / 3)
    expect(e.reparto.map(r => r.cuantos)).toEqual([0, 1, 2, 0, 1])
  })
  it('quien va golpe a golpe cuenta la calle por donde acabo su primer golpe', () => {
    const p = partida({}, { a: [4, 3, 5, 5] })
    Object.assign(p.golpes['a:1']!, { salida: 'recta', extra: { tiros: 'Dc.7g.P.Po' } }) // calle
    Object.assign(p.golpes['a:2']!, { extra: { tiros: '7r.Wg.Po' } }) //                   par 3: no cuenta
    Object.assign(p.golpes['a:3']!, { extra: { tiros: 'Dr.7c.Wg.P.Po' } }) //               rough: fallada
    Object.assign(p.golpes['a:4']!, { extra: { tiros: 'D.7g.P.P.Po' } }) //                 sin apuntar donde acabo: no cuenta
    expect(estadisticasDe('a', [p]).calles).toBe(0.5)
  })
  it('la penalidad se reparte entre todos los hoyos de la partida', () => {
    const p = partida({}, { a: alPar() })
    p.golpes['a:5']!.penalidad = 1
    expect(estadisticasDe('a', [p, partida({}, { a: alPar() })]).penalidadPorVuelta).toBe(1)
  })
  it('sin partidas no inventa cifras', () => {
    expect(estadisticasDe('a', [])).toMatchObject({ partidas: 0, mediaPuntos: null, mejorGolpes: null })
  })
})

it('textos', () => {
  expect([leerNumero('18,4'), leerNumero(' '), leerNumero('1a'), leerNumero('-2')]).toEqual([18.4, null, undefined, -2])
  expect([leerIndice('+2,1'), leerIndice('18,4'), leerIndice(''), escribirIndice(-2.1), escribirIndice(0)]).toEqual([-2.1, 18.4, null, '+2,1', '0'])
  expect([conSigno(3), conSigno(0), conSigno(-2)]).toEqual(['+3', 'Par', '−2'])
})
