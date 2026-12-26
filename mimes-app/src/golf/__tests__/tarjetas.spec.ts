import { describe, expect, it } from 'vitest'
import { barrasDe, esTarjeta, hoyosDe, metrosDe, MISMO_SITIO, nombreCon, recorridoDe, tarjetaEn, type TarjetaCampo } from '../logica/tarjetas'

const PARES = '443545434453444354'
const HCP = [7, 13, 17, 1, 9, 3, 15, 11, 5, 8, 12, 2, 18, 6, 14, 16, 4, 10]
const METROS = Array.from({ length: 18 }, (_, i) => 300 + i)

const uno: TarjetaCampo = {
  n: 'Campo del Norte',
  s: [[40.5, -3.7]],
  r: [{ n: 'Principal', p: PARES, h: HCP, b: [['Amarillas', 70.6, 128, METROS], ['Rojas (damas)', 72.1, 126, null]] }],
}
const varios: TarjetaCampo = {
  n: 'Club del Sur',
  s: [[36.5, -4.9], [36.51, -4.9]],
  r: [
    { n: 'Viejo', p: PARES, h: null, b: [] },
    { n: 'Nuevo', p: '444444444', h: [1, 2, 3, 4, 5, 6, 7, 8, 9], b: [['Blancas', null, null, null]] },
  ],
}

describe('tarjetaEn', () => {
  it('da la del campo que esta en ese sitio', () => {
    expect(tarjetaEn([uno, varios], [40.5, -3.7])).toEqual({ x: uno, metros: 0 })
    expect(tarjetaEn([uno, varios], [36.51, -4.9])?.x).toBe(varios)
  })

  it('dice a cuanto queda, para no tomar por suya la del campo de al lado', () => {
    const cerca = tarjetaEn([uno, varios], [40.503, -3.7])!
    expect(cerca.x).toBe(uno)
    expect(cerca.metros).toBeGreaterThan(MISMO_SITIO)
    expect(tarjetaEn([uno], [40.5002, -3.7])!.metros).toBeLessThan(MISMO_SITIO)
  })

  it('lejos de todas no da ninguna', () => {
    expect(tarjetaEn([uno, varios], [40.52, -3.7])).toBeUndefined()
    expect(tarjetaEn([], [40.5, -3.7])).toBeUndefined()
  })

  it('entre dos que estan al lado, la mas cercana', () => {
    const vecino: TarjetaCampo = { ...uno, n: 'El de al lado', s: [[40.504, -3.7]] }
    expect(tarjetaEn([uno, vecino], [40.5035, -3.7])?.x).toBe(vecino)
    expect(tarjetaEn([uno, vecino], [40.501, -3.7])?.x).toBe(uno)
  })
})

describe('lo que trae un recorrido', () => {
  it('los hoyos, con su par y su handicap', () => {
    const hoyos = hoyosDe(uno.r[0]!)
    expect(hoyos).toHaveLength(18)
    expect(hoyos[0]).toEqual({ n: 1, par: 4, hcp: 7 })
    expect(hoyos[17]).toEqual({ n: 18, par: 4, hcp: 10 })
  })

  it('sin handicap cuando la fuente no lo trae', () => {
    expect(hoyosDe(varios.r[0]!).every(h => h.hcp === null)).toBe(true)
    expect(hoyosDe(varios.r[1]!)).toHaveLength(9)
  })

  it('las barras, como las guarda un campo', () => {
    expect(barrasDe(uno.r[0]!)).toEqual([
      { nombre: 'Amarillas', valor: 70.6, slope: 128 },
      { nombre: 'Rojas (damas)', valor: 72.1, slope: 126 },
    ])
  })

  it('el nombre lleva el recorrido solo si hay donde elegir', () => {
    expect(nombreCon(uno, uno.r[0]!)).toBe('Campo del Norte')
    expect(nombreCon(varios, varios.r[1]!)).toBe('Club del Sur · Nuevo')
    const largo: TarjetaCampo = { ...varios, n: 'Real Club de Golf de un Sitio con el Nombre Muy Largo de Verdad' }
    expect(nombreCon(largo, largo.r[1]!).length).toBeLessThanOrEqual(60)
  })
})

describe('los metros de un hoyo', () => {
  const hoyos = hoyosDe(uno.r[0]!).map(h => ({ ...h, hcp: h.hcp! }))

  it('el recorrido es el que tiene los mismos pares', () => {
    expect(recorridoDe(uno, hoyos)).toBe(uno.r[0])
    expect(recorridoDe(varios, hoyos)).toBe(varios.r[0])
    expect(recorridoDe(uno, hoyos.map(h => ({ ...h, par: 5 })))).toBeUndefined()
    expect(recorridoDe(undefined, hoyos)).toBeUndefined()
  })

  it('con dos recorridos de pares iguales, el de los mismos handicaps; y si ninguno, ninguno', () => {
    const cortos: TarjetaCampo = { n: 'Pares 3', s: [[41, 2]], r: [
      { n: 'Uno', p: '333333333', h: [1, 2, 3, 4, 5, 6, 7, 8, 9], b: [] },
      { n: 'Otro', p: '333333333', h: [9, 8, 7, 6, 5, 4, 3, 2, 1], b: [] },
    ] }
    const suyos = (hcp: number[]) => hcp.map((h, i) => ({ n: i + 1, par: 3, hcp: h }))
    expect(recorridoDe(cortos, suyos([9, 8, 7, 6, 5, 4, 3, 2, 1]))).toBe(cortos.r[1])
    expect(recorridoDe(cortos, suyos([2, 1, 3, 4, 5, 6, 7, 8, 9]))).toBeUndefined()
  })

  it('desde la barra del jugador, se escriba como se escriba', () => {
    expect(metrosDe(uno.r[0], 'Amarillas', 1)).toBe(300)
    expect(metrosDe(uno.r[0], ' amarillas ', 18)).toBe(317)
  })

  it('nada si la barra no esta, no trae metros o no hay recorrido', () => {
    expect(metrosDe(uno.r[0], 'Blancas', 1)).toBeNull()
    expect(metrosDe(uno.r[0], 'Rojas (damas)', 1)).toBeNull()
    expect(metrosDe(uno.r[0], null, 1)).toBeNull()
    expect(metrosDe(undefined, 'Amarillas', 1)).toBeNull()
    expect(metrosDe(uno.r[0], 'Amarillas', 19)).toBeNull()
  })
})

describe('esTarjeta', () => {
  it('da por buenas las que tienen su forma', () => {
    expect(esTarjeta(uno)).toBe(true)
    expect(esTarjeta(varios)).toBe(true)
  })

  it('descarta lo que romperia la pantalla', () => {
    expect(esTarjeta(null)).toBe(false)
    expect(esTarjeta('tarjeta')).toBe(false)
    expect(esTarjeta({ n: 'Sin sitio', r: uno.r })).toBe(false)
    expect(esTarjeta({ ...uno, s: [['40.5', -3.7]] })).toBe(false)
    expect(esTarjeta({ ...uno, r: [] })).toBe(false)
    expect(esTarjeta({ ...uno, r: [{ ...uno.r[0]!, p: '4435' }] })).toBe(false)
    expect(esTarjeta({ ...uno, r: [{ ...uno.r[0]!, p: PARES.replace('4', '7') }] })).toBe(false)
    expect(esTarjeta({ ...uno, r: [{ ...uno.r[0]!, h: [1, 2, 3] }] })).toBe(false)
    expect(esTarjeta({ ...uno, r: [{ ...uno.r[0]!, b: [['Amarillas', '70,6', 128, null]] }] })).toBe(false)
    expect(esTarjeta({ ...uno, r: [{ ...uno.r[0]!, b: [['Amarillas', 70.6, 128, [300]]] }] })).toBe(false)
  })
})
