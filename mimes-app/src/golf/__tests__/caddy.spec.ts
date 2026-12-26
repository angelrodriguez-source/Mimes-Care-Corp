import { describe, expect, it } from 'vitest'
import { aconsejar, bolsaDe, DISTANCIAS_TIPICAS, enEsteHoyo, esLaSalida, leerDistancias, PALOS_CON_DISTANCIA } from '../logica/caddy'
import type { Golpe, Partida } from '../logica/tipos'

const TIPICA = bolsaDe(undefined).palos

describe('las distancias de cada palo', () => {
  it('todos los palos menos el putt tienen la suya', () => {
    expect(PALOS_CON_DISTANCIA.map(p => p.id)).toEqual(['D', 'M', 'H', '4', '5', '6', '7', '8', '9', 'W', 'S'])
    expect(Object.keys(DISTANCIAS_TIPICAS).sort()).toEqual(PALOS_CON_DISTANCIA.map(p => p.id).sort())
  })

  it('las tipicas van de mas a menos, sin dos palos iguales', () => {
    const metros = PALOS_CON_DISTANCIA.map(p => DISTANCIAS_TIPICAS[p.id]!)
    expect(metros).toEqual([...new Set(metros)].sort((a, b) => b - a))
  })

  it('de lo guardado se queda lo que se entiende', () => {
    expect(leerDistancias({ D: 215, 7: '130', W: 88.4, P: 10, X: 100, 8: null, 9: '', S: 'mucho', M: 5, H: 9999 })).toEqual({ D: 215, 7: 130, W: 88 })
    for (const malo of [null, undefined, 'x', 7, []]) expect(leerDistancias(malo)).toEqual({})
  })

  it('sin distancias propias, la bolsa es la tipica entera', () => {
    const b = bolsaDe({})
    expect(b.propia).toBe(false)
    expect(b.palos).toHaveLength(11)
    expect(b.palos[0]).toEqual({ id: 'D', metros: 200 })
    expect(b.palos.at(-1)).toEqual({ id: 'S', metros: 70 })
  })

  it('con alguna propia, la bolsa son solo los palos medidos, del mas largo al mas corto', () => {
    const b = bolsaDe({ 7: 140, D: 230, S: 80 })
    expect(b.propia).toBe(true)
    expect(b.palos).toEqual([{ id: 'D', metros: 230 }, { id: '7', metros: 140 }, { id: 'S', metros: 80 }])
  })
})

describe('que palo coger', () => {
  it('el que deja mas cerca, con el de mas y el de menos al lado', () => {
    expect(aconsejar(120, TIPICA, false)).toEqual({ tipo: 'llega', palo: '7', hace: 125, sobra: 5, mas: { id: '6', metros: 135 }, menos: { id: '8', metros: 115 } })
  })

  it('antes palo de sobra que quedarse corto: entre dos palos, el corto solo si casi llega', () => {
    expect(aconsejar(121, TIPICA, false)!.palo).toBe('7')
    expect(aconsejar(120, TIPICA, false)!.palo).toBe('7')
    expect(aconsejar(119, TIPICA, false)!.palo).toBe('7')
    expect(aconsejar(118, TIPICA, false)).toMatchObject({ palo: '8', sobra: -3 })
    expect(aconsejar(115, TIPICA, false)).toMatchObject({ palo: '8', sobra: 0 })
  })

  it('el driver solo sale desde el tee', () => {
    expect(aconsejar(195, TIPICA, true)).toMatchObject({ tipo: 'llega', palo: 'D', sobra: 5, mas: undefined })
    // Desde la calle, la madera se queda al borde del green: vale
    expect(aconsejar(195, TIPICA, false)).toMatchObject({ tipo: 'llega', palo: 'M', hace: 180, sobra: -15 })
    expect(aconsejar(205, TIPICA, false)).toMatchObject({ tipo: 'lejos', palo: 'M', hace: 180, queda: 25, luego: 'S' })
  })

  it('con pocos palos medidos no manda uno que se pasa de largo si otro casi llega', () => {
    const pocos = bolsaDe({ D: 230, 7: 140, S: 80 }).palos
    expect(aconsejar(85, pocos, false)).toMatchObject({ tipo: 'llega', palo: 'S', sobra: -5 })
    expect(aconsejar(110, pocos, false)).toMatchObject({ tipo: 'llega', palo: '7', sobra: 30 })
    expect(aconsejar(225, pocos, false)).toMatchObject({ tipo: 'lejos', palo: '7', queda: 85, luego: 'S' })
  })

  it('si de uno no llega: el mas largo, lo que queda y con que', () => {
    expect(aconsejar(320, TIPICA, true)).toEqual({ tipo: 'lejos', palo: 'D', hace: 200, queda: 120, luego: '7' })
    expect(aconsejar(480, TIPICA, true)).toMatchObject({ tipo: 'lejos', palo: 'D', queda: 280, luego: 'M' })
  })

  it('por debajo de su palo mas corto ya no es un swing entero', () => {
    expect(aconsejar(66, TIPICA, false)).toMatchObject({ tipo: 'llega', palo: 'S' })
    expect(aconsejar(53, TIPICA, false)).toMatchObject({ tipo: 'llega', palo: 'S' })
    expect(aconsejar(52, TIPICA, false)).toEqual({ tipo: 'corto', palo: 'S', hace: 70 })
    expect(aconsejar(16, TIPICA, false)).toMatchObject({ tipo: 'corto', palo: 'S' })
  })

  it('junto al green, a patear', () => {
    expect(aconsejar(15, TIPICA, false)).toEqual({ tipo: 'green', palo: 'P', hace: 0 })
    expect(aconsejar(0, TIPICA, true)).toMatchObject({ tipo: 'green' })
  })

  it('con los palos del jugador, recomienda entre los suyos', () => {
    const suya = bolsaDe({ D: 230, 5: 160, 8: 130, W: 100 }).palos
    expect(aconsejar(150, suya, false)).toEqual({ tipo: 'llega', palo: '5', hace: 160, sobra: 10, mas: undefined, menos: { id: '8', metros: 130 } })
    expect(aconsejar(128, suya, false)!.palo).toBe('8')
    expect(aconsejar(200, suya, false)).toMatchObject({ tipo: 'lejos', palo: '5', queda: 40, luego: 'W' })
  })

  it('quien solo ha medido el driver juega con el, tambien desde la calle', () => {
    expect(aconsejar(180, [{ id: 'D', metros: 210 }], false)).toMatchObject({ tipo: 'llega', palo: 'D' })
  })

  it('sin palos o sin distancia no hay consejo', () => {
    expect(aconsejar(120, [], true)).toBeNull()
    expect(aconsejar(Number.NaN, TIPICA, true)).toBeNull()
    expect(aconsejar(-3, TIPICA, true)).toBeNull()
  })
})

describe('si el golpe que viene es la salida', () => {
  it('con algo ya apuntado en el hoyo, no', () => {
    expect(esLaSalida(1, 300, 320, 4)).toBe(false)
  })
  it('sin nada apuntado y sin saber lo que queda, si', () => {
    expect(esLaSalida(0, null, null, 4)).toBe(true)
    expect(esLaSalida(0, null, 320, 4)).toBe(true)
  })
  it('sabiendo lo que mide el hoyo: mientras no se le haya comido un buen trozo', () => {
    expect(esLaSalida(0, 300, 320, 4)).toBe(true)
    expect(esLaSalida(0, 256, 320, 4)).toBe(true)
    expect(esLaSalida(0, 120, 320, 4)).toBe(false)
  })
  it('sin saberlo, por el par: a 150 m de un par 4 ya no se esta en el tee; de un par 3, puede', () => {
    expect(esLaSalida(0, 150, null, 3)).toBe(true)
    expect(esLaSalida(0, 150, null, 4)).toBe(false)
    expect(esLaSalida(0, 320, null, 4)).toBe(true)
    expect(esLaSalida(0, 320, null, 5)).toBe(false)
    expect(esLaSalida(0, 480, null, 5)).toBe(true)
  })
})

describe('lo hecho otras veces en el hoyo', () => {
  const golpe = (golpes: number | null, raya = false) => ({ golpes, raya }) as Golpe
  const partida = (campoId: string, estado: Partida['estado'], golpes: Record<string, Golpe>) => ({ campoId, estado, golpes }) as Partida
  const partidas = [
    partida('c1', 'cerrada', { 'ana:7': golpe(5), 'luis:7': golpe(9), 'ana:8': golpe(3) }),
    partida('c1', 'cerrada', { 'ana:7': golpe(4) }),
    partida('c1', 'cerrada', { 'ana:7': golpe(null, true) }),
    partida('c1', 'en_juego', { 'ana:7': golpe(2) }),
    partida('c2', 'cerrada', { 'ana:7': golpe(8) }),
  ]

  it('cuenta las cerradas de ese campo, sin rayas ni las de otros', () => {
    expect(enEsteHoyo(partidas, 'c1', 'ana', 7)).toEqual({ veces: 2, media: 4.5, mejor: 4 })
  })
  it('sin vueltas antes (o sin campo) no dice nada', () => {
    expect(enEsteHoyo(partidas, 'c1', 'ana', 9)).toBeNull()
    expect(enEsteHoyo(partidas, 'c3', 'ana', 7)).toBeNull()
    expect(enEsteHoyo(partidas, null, 'ana', 7)).toBeNull()
  })
})
