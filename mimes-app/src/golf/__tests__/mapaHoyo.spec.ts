import { describe, expect, it } from 'vitest'
import { creditosDe, entradaEn, esEntradaMapa, esMapaCampo, hoyosCon, planoDe, type MapaCampo } from '../logica/mapaHoyo'
import type { Punto } from '../logica/tipos'

/** Un campo en el ecuador, donde un grado mide lo mismo a lo largo que a lo ancho: 9 millonesimas son un metro */
const M = 1e6 / 111_320
const a = (este: number, norte: number) => [Math.round(norte * M), Math.round(este * M)]
const plegar = (...puntos: number[][]) => puntos.flat()
const punto = (este: number, norte: number): Punto => [norte / 111_320, este / 111_320]

const mapa: MapaCampo = {
  n: 'Campo de prueba',
  s: [0, 0],
  h: {
    // Un par 4 recto hacia el este, de 300 m
    1: { l: plegar(a(0, 0), a(300, 0)), p: 4 },
    // Un dogleg: 200 m al norte y 100 al este
    2: { l: plegar(a(0, 100), a(0, 300), a(100, 300)) },
  },
  f: [
    ['b', plegar(a(280, 12), a(290, 12), a(290, 20), a(280, 20))],
    ['c', plegar(a(20, -15), a(270, -15), a(270, 15), a(20, 15))],
    ['a', plegar(a(900, 900), a(950, 900), a(950, 950))],
    ['r', plegar(a(-500, -500), a(1000, -500), a(1000, 1000), a(-500, 1000))],
  ],
}

describe('el plano de un hoyo', () => {
  it('se juega hacia arriba: la salida abajo y el green arriba, en el centro', () => {
    const plano = planoDe(mapa, 1, null)!
    expect(plano.salida!.y).toBeCloseTo(0, 0)
    expect(plano.bandera.y).toBeCloseTo(-300, 0)
    expect(plano.bandera.x).toBeCloseTo(plano.salida!.x, 0)
    const { caja } = plano
    expect(caja.y).toBeLessThan(plano.bandera.y)
    expect(caja.y + caja.alto).toBeGreaterThan(plano.salida!.y)
    expect(caja.x + caja.ancho / 2).toBeCloseTo(plano.bandera.x, 0)
  })

  it('no se estira mas de lo que cabe en la pantalla', () => {
    const { caja } = planoDe(mapa, 1, null)!
    expect(caja.alto / caja.ancho).toBeLessThanOrEqual(1.5 + 1e-9)
  })

  it('pinta lo que cae en el hoyo, el recinto siempre, y el bunker encima de la calle', () => {
    const tipos = planoDe(mapa, 1, null)!.figuras.map(f => f.tipo)
    expect(tipos).toEqual(['r', 'c', 'b'])
  })

  it('pone las marcas de 100, 150 y 200 m contando desde el green', () => {
    const plano = planoDe(mapa, 1, null)!
    expect(plano.marcas.map(m => m.metros)).toEqual([100, 150, 200])
    expect(plano.marcas.map(m => Math.round(m.y - plano.bandera.y))).toEqual([100, 150, 200])
  })

  it('en un dogleg las marcas siguen la linea, no el vuelo del pajaro', () => {
    const plano = planoDe(mapa, 2, null)!
    const de150 = plano.marcas.find(m => m.metros === 150)!
    // 100 m por el ultimo tramo y 50 por el primero: a 112 m en linea recta
    expect(Math.round(Math.hypot(de150.x - plano.bandera.x, de150.y - plano.bandera.y))).toBe(112)
  })

  it('el green marcado por el grupo manda sobre el final de la linea', () => {
    const plano = planoDe(mapa, 1, punto(310, 5))!
    expect(Math.round(Math.hypot(plano.bandera.x - plano.salida!.x, plano.bandera.y - plano.salida!.y))).toBe(310)
  })

  it('situa al jugador y dice lo que le queda', () => {
    const plano = planoDe(mapa, 1, null, { punto: punto(180, 0), precision: 6 })!
    expect(plano.yo!.metros).toBe(120)
    expect(plano.yo!.y - plano.bandera.y).toBeCloseTo(120, 0)
    expect(plano.lejos).toBe(false)
  })

  it('al acercar, solo se ve lo que queda', () => {
    const aqui = { punto: punto(180, 0), precision: 6 }
    const entero = planoDe(mapa, 1, null, aqui)!
    const cerca = planoDe(mapa, 1, null, aqui, true)!
    expect(cerca.caja.alto).toBeLessThan(entero.caja.alto)
    expect(cerca.salida!.y).toBeGreaterThan(cerca.caja.y + cerca.caja.alto)
  })

  it('quien esta en otro hoyo no sale, y se dice', () => {
    const plano = planoDe(mapa, 1, null, { punto: punto(150, 600), precision: 6 })!
    expect(plano.yo).toBeNull()
    expect(plano.lejos).toBe(true)
  })

  it('sin linea de juego dibuja los alrededores del green, con el norte arriba', () => {
    const plano = planoDe(mapa, 7, punto(900, 900))!
    expect(plano.linea).toBeNull()
    expect(plano.salida).toBeNull()
    expect(plano.figuras.map(f => f.tipo)).toContain('a')
    const alNorte = planoDe(mapa, 7, punto(900, 900), { punto: punto(900, 950), precision: 5 })!
    expect(alNorte.yo!.y).toBeLessThan(alNorte.bandera.y)
  })

  it('avisa cuando del hoyo solo se sabe el green', () => {
    const soloGreens: MapaCampo = { ...mapa, h: {}, f: [['g', plegar(a(295, -5), a(305, -5), a(300, 5))], ['r', mapa.f[3]![1]]] }
    expect(planoDe(soloGreens, 1, punto(300, 0))!.pobre).toBe(true)
    expect(planoDe(mapa, 1, null)!.pobre).toBe(false)
    expect(planoDe(mapa, 7, punto(900, 900))!.pobre).toBe(false)
  })

  it('de un hoyo del que no se sabe nada no hay plano', () => {
    expect(planoDe(mapa, 7, null)).toBeNull()
  })

  it('en la segunda vuelta a un campo de 9, el hoyo 10 es el 1', () => {
    expect(planoDe(mapa, 10, null)!.linea).toBe(planoDe(mapa, 1, null)!.linea)
    const de18: MapaCampo = { ...mapa, h: { ...mapa.h, 12: { l: plegar(a(0, 0), a(0, 150)) } } }
    expect(planoDe(de18, 10, null)).toBeNull()
  })
})

describe('lo que se baja', () => {
  it('reconoce un plano bien formado y descarta el que no', () => {
    expect(esMapaCampo(mapa)).toBe(true)
    expect(esMapaCampo({ ...mapa, h: { 19: { l: [0, 0, 1, 1] } } })).toBe(false)
    expect(esMapaCampo({ ...mapa, h: { 1: { l: [0, 0, 1] } } })).toBe(false)
    expect(esMapaCampo({ ...mapa, f: [['x', [0, 0, 1, 1, 2, 2]]] })).toBe(false)
    expect(esMapaCampo({ ...mapa, f: [['c', [0, 0, 1.5, 1, 2, 2]]] })).toBe(false)
    expect(esMapaCampo({ ...mapa, s: [91, 0] })).toBe(false)
    expect(esMapaCampo(null)).toBe(false)
  })

  it('cita de donde sale el dibujo: del mapa, de la ortofoto o de los dos', () => {
    expect(creditosDe(mapa)).toBe('© colaboradores de OpenStreetMap')
    expect(creditosDe({ ...mapa, o: ['osm', 'pnoa'] })).toBe('© colaboradores de OpenStreetMap; trazado sobre la ortofoto del PNOA, CC BY 4.0 scne.es')
    expect(creditosDe({ ...mapa, o: ['pnoa'] })).toBe('trazado sobre la ortofoto del PNOA, CC BY 4.0 scne.es')
    // Una fuente que esta version no conoce no deja el plano sin cita
    expect(creditosDe({ ...mapa, o: ['otra'] })).toBe('© colaboradores de OpenStreetMap')
    expect(esMapaCampo({ ...mapa, o: ['osm', 'pnoa'] })).toBe(true)
    expect(esMapaCampo({ ...mapa, o: 'pnoa' })).toBe(false)
    expect(esMapaCampo({ ...mapa, o: [3] })).toBe(false)
  })

  it('dice que hoyos tiene trazados, en orden', () => {
    expect(hoyosCon({ ...mapa, h: { 10: { l: [0, 0, 1, 1] }, 2: { l: [0, 0, 1, 1] } } })).toEqual([2, 10])
  })

  it('del indice solo vale una clave con forma de coordenadas: va a una direccion', () => {
    expect(esEntradaMapa({ s: [43.5358, -6.9535], f: '43.5358_-6.9535' })).toBe(true)
    expect(esEntradaMapa({ s: [43.5358, -6.9535], f: '../../otro' })).toBe(false)
    expect(esEntradaMapa({ s: [43.5358, -6.9535], f: 'https://x.y/z' })).toBe(false)
    expect(esEntradaMapa({ s: [43.5358], f: '43.5358_-6.9535' })).toBe(false)
  })

  it('casa el campo con su plano por el sitio', () => {
    const indice = [{ s: [43.5358, -6.9535] as Punto, f: '43.5358_-6.9535' }]
    expect(entradaEn(indice, [43.53582, -6.95352])?.f).toBe('43.5358_-6.9535')
    expect(entradaEn(indice, [43.54, -6.95])).toBeNull()
    expect(entradaEn(indice, null)).toBeNull()
  })

  it('un campo sin situar se reconoce por uno de sus greens, si no queda lejos', () => {
    const indice = [{ s: [43.5358, -6.9535] as Punto, f: '43.5358_-6.9535' }, { s: [43.3845, -8.3989] as Punto, f: '43.3845_-8.3989' }]
    expect(entradaEn(indice, null, [43.5348, -6.9566])?.f).toBe('43.5358_-6.9535')
    expect(entradaEn(indice, null, [43.6, -6.9])).toBeNull()
    // Situado manda: un campo en otro sitio no se queda con el plano del vecino por un green
    expect(entradaEn(indice, [43.52, -6.95], [43.5348, -6.9566])).toBeNull()
  })
})
