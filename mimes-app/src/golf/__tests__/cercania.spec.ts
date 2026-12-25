import { describe, expect, it } from 'vitest'
import { buscarCampos, escribirDistancia, masCercanos, metrosEntre, type CampoCatalogo } from '../logica/cercania'
import type { Punto } from '../logica/tipos'

const SOL: Punto = [40.4168, -3.7038]
const catalogo: CampoCatalogo[] = [
  { n: 'Club de Campo del Norte', lat: 40.52, lon: -3.70, h: 18, m: 'Alcobendas', p: 'Madrid' },
  { n: 'Golf Ría Baja', lat: 42.23, lon: -8.72, h: 9, m: 'Vigo', p: 'Pontevedra' },
  { n: 'Pitch & Putt El Olivar', lat: 40.40, lon: -3.69, h: 9, m: 'Madrid', p: 'Madrid', pp: true },
  { n: 'Campo Álamos', lat: 37.39, lon: -5.99, h: null, m: null, p: 'Sevilla' },
]

describe('metrosEntre', () => {
  it('un grado de latitud son unos 111 km', () => {
    expect(metrosEntre([40, -3], [41, -3]) / 1000).toBeCloseTo(111.2, 0)
  })
  it('un grado de longitud encoge con la latitud', () => {
    expect(metrosEntre([40, -3], [40, -4]) / 1000).toBeCloseTo(85.2, 0)
  })
  it('de un punto a si mismo, cero', () => {
    expect(metrosEntre(SOL, SOL)).toBe(0)
  })
})

describe('escribirDistancia', () => {
  it.each([[4, '10 m'], [347, '350 m'], [949, '950 m'], [960, '1,0 km'], [2440, '2,4 km'], [9960, '10 km'], [38400, '38 km']])('%i m → %s', (m, texto) => {
    expect(escribirDistancia(m)).toBe(texto)
  })
})

describe('masCercanos', () => {
  it('ordena de cerca a lejos y deja fuera lo que no tiene sitio', () => {
    const lista = [{ id: 'a', p: [42, -8] as Punto }, { id: 'b', p: null }, { id: 'c', p: [40.5, -3.7] as Punto }]
    expect(masCercanos(lista, SOL, x => x.p, 5).map(r => r.x.id)).toEqual(['c', 'a'])
  })
})

describe('buscarCampos', () => {
  it('con ubicacion y sin texto, los de al lado primero', () => {
    const r = buscarCampos(catalogo, '', SOL, 2)
    expect(r.map(c => c.x.n)).toEqual(['Pitch & Putt El Olivar', 'Club de Campo del Norte'])
    expect(r[0]!.metros).toBeLessThan(3000)
  })
  it('busca sin acentos ni mayusculas, tambien por municipio y provincia', () => {
    expect(buscarCampos(catalogo, 'ALAMOS', null).map(c => c.x.n)).toEqual(['Campo Álamos'])
    expect(buscarCampos(catalogo, 'ria', null).map(c => c.x.n)).toEqual(['Golf Ría Baja'])
    expect(buscarCampos(catalogo, 'vigo', null)).toHaveLength(1)
    expect(buscarCampos(catalogo, 'madrid', SOL).map(c => c.x.n)).toEqual(['Pitch & Putt El Olivar', 'Club de Campo del Norte'])
  })
  it('todas las palabras tienen que casar', () => {
    expect(buscarCampos(catalogo, 'campo sevilla', null).map(c => c.x.n)).toEqual(['Campo Álamos'])
    expect(buscarCampos(catalogo, 'campo vigo', null)).toEqual([])
  })
  it('sin ubicacion ordena por nombre y no da distancia', () => {
    const r = buscarCampos(catalogo, 'campo', null)
    expect(r.map(c => c.x.n)).toEqual(['Campo Álamos', 'Club de Campo del Norte'])
    expect(r[0]!.metros).toBeNull()
  })
  it('sin texto ni ubicacion no devuelve nada', () => {
    expect(buscarCampos(catalogo, '  ', null)).toEqual([])
  })
})
