import { describe, expect, it } from 'vitest'
import { handicapAmistoso, MINIMO_VUELTAS, vueltaDe } from '../logica/handicap'
import type { Campo, Partida } from '../logica/tipos'
import { campo18, partidaDe, type Tarjeta } from './ayudas'

// Par 72, valor 71 y slope 113: el diferencial es el ajustado menos 71
const campo: Campo = { id: 'c1', nombre: 'Campo de pruebas', hoyos: campo18(), barras: [{ nombre: 'Amarillas', valor: 71, slope: 113 }] }
const sobrePar = (extra: number[]): Tarjeta => campo.hoyos.map((h, i) => h.par + (extra[i] ?? 0))

/** Una vuelta cerrada de 'ana' (handicap de campo 18: un golpe por hoyo) con `golpes` de mas repartidos de uno en uno */
function vuelta(n: number, sobre: number, cambios: Partial<Partida> = {}): Partida {
  return {
    ...partidaDe({ hoyos: campo.hoyos, jugadores: { ana: 18 }, tarjetas: { ana: sobrePar(Array(sobre).fill(1)) }, estado: 'cerrada' }),
    id: `p${n}`, campoId: 'c1', fecha: `2027-01-${String(n).padStart(2, '0')}`, ...cambios,
  }
}

describe('vueltaDe', () => {
  it('diferencial: ajustado menos valor de campo, por 113 entre el slope', () => {
    expect(vueltaDe(vuelta(1, 18), 'ana', [campo])).toMatchObject({ bruto: 90, ajustado: 90, diferencial: 19 })
    const inclinado: Campo = { ...campo, barras: [{ nombre: 'Amarillas', valor: 71, slope: 130 }] }
    expect(vueltaDe(vuelta(1, 18), 'ana', [inclinado])!.diferencial).toBe(16.5) // 19 x 113 / 130
  })

  it('cada hoyo se limita a doble bogey neto, y una raya vale ese tope', () => {
    // Hoyo 1 (par 4, recibe 1): tope 7. Un 10 cuenta 7; una raya en el 2 (par 4) cuenta 7
    const tarjeta: Tarjeta = sobrePar([])
    tarjeta[0] = 10
    tarjeta[1] = 'x'
    const p = { ...vuelta(1, 0), golpes: partidaDe({ hoyos: campo.hoyos, jugadores: { ana: 18 }, tarjetas: { ana: tarjeta } }).golpes }
    expect(vueltaDe(p, 'ana', [campo])).toMatchObject({ bruto: 72 - 8 + 10 + 7, ajustado: 72 - 8 + 7 + 7 })
  })

  it('no valen las de 9 hoyos, las de practica, las abiertas ni las de campos sin valor o slope', () => {
    expect(vueltaDe({ ...vuelta(1, 0), hoyos: campo.hoyos.slice(0, 9) }, 'ana', [campo])).toBeNull()
    expect(vueltaDe(vuelta(1, 0, { ajustes: { tipo: 'practica' } }), 'ana', [campo])).toBeNull()
    expect(vueltaDe(vuelta(1, 0, { estado: 'en_juego' }), 'ana', [campo])).toBeNull()
    expect(vueltaDe(vuelta(1, 0), 'ana', [{ ...campo, barras: [{ nombre: 'Amarillas', valor: null, slope: 113 }] }])).toBeNull()
    expect(vueltaDe(vuelta(1, 0), 'ana', [])).toBeNull()
    expect(vueltaDe(vuelta(1, 0), 'luis', [campo])).toBeNull()
  })

  it('una vuelta casi entera a rayas no vale', () => {
    const tarjeta: Tarjeta = campo.hoyos.map((h, i) => (i < 13 ? h.par : 'x'))
    const p = { ...vuelta(1, 0), golpes: partidaDe({ hoyos: campo.hoyos, jugadores: { ana: 18 }, tarjetas: { ana: tarjeta } }).golpes }
    expect(vueltaDe(p, 'ana', [campo])).toBeNull()
  })

  it('campo de 9 a dos vueltas: dobla el valor si la tarjeta lo da para una', () => {
    const nueve: Campo = { id: 'c9', nombre: 'Nueve', hoyos: campo.hoyos.slice(0, 9), barras: [{ nombre: 'Amarillas', valor: 35, slope: 113 }] }
    const p = vuelta(1, 18, { campoId: 'c9' })
    expect(vueltaDe(p, 'ana', [nueve])!.diferencial).toBe(20) // 90 - 70
  })
})

describe('handicapAmistoso', () => {
  it('con menos de tres vueltas dice cuantas faltan', () => {
    const h = handicapAmistoso('ana', [vuelta(1, 18)], [campo])
    expect(h).toMatchObject({ indice: null, faltan: MINIMO_VUELTAS - 1 })
    expect(h.vueltas).toHaveLength(1)
  })

  it('con tres, la mejor menos 2', () => {
    const h = handicapAmistoso('ana', [vuelta(1, 20), vuelta(2, 15), vuelta(3, 18)], [campo])
    expect(h.indice).toBe(14) // mejor: 87 - 71 = 16; 16 - 2
    expect(h.vueltas.map(v => v.cuenta)).toEqual([false, true, false]) // de la mas reciente a la mas antigua
  })

  it('con veinte o mas, la media de las 8 mejores de las ultimas 20', () => {
    // 22 vueltas: las dos mas antiguas (dias 1 y 2) son las mejores, pero ya no entran
    const partidas = Array.from({ length: 22 }, (_, i) => vuelta(i + 1, i < 2 ? 0 : 10 + ((i * 7) % 12)))
    const h = handicapAmistoso('ana', partidas, [campo])
    expect(h.vueltas).toHaveLength(20)
    expect(h.mejores).toBe(8)
    const mejores = partidas.slice(2).map(p => vueltaDe(p, 'ana', [campo])!.diferencial).sort((a, b) => a - b).slice(0, 8)
    expect(h.indice).toBeCloseTo(mejores.reduce((a, b) => a + b, 0) / 8, 1)
    expect(h.vueltas.filter(v => v.cuenta)).toHaveLength(8)
  })

  it('nunca pasa de 54', () => {
    const malas = [1, 2, 3].map(n => vuelta(n, 0, { jugadores: [{ id: 'ana', indice: 54, barra: null, hcp: 72, hcpCampo: 72 }], golpes: partidaDe({ hoyos: campo.hoyos, jugadores: { ana: 72 }, tarjetas: { ana: campo.hoyos.map(h => h.par + 5) } }).golpes }))
    expect(handicapAmistoso('ana', malas, [campo]).indice).toBe(54)
  })
})
