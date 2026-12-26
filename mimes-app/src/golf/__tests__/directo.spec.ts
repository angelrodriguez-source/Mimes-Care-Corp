import { describe, expect, it } from 'vitest'
import { direccionDe, esEnlace, haceCuanto, partidaDeVista } from '../logica/directo'
import { hoyosVisibles } from '../logica/motor/catalogo'
import { resultadosDe } from '../logica/motor/reparto'
import type { PartidaVista } from '../logica/tipos'
import { pares4 } from './ayudas'

const vista = (cambios: Partial<PartidaVista> = {}): PartidaVista => ({
  ahora: '2027-01-01T10:00:00Z', campo: 'Campo de pruebas', fecha: '2027-01-01', hoyos: pares4(4),
  modalidad: 'stableford', porcentaje: 100, estado: 'en_juego',
  juegos: [{ id: 'j1', formato: 'stableford', pct: 100 }], ajustes: {},
  jugadores: [
    { id: 'a', apodo: 'Ana', color: '#0d4a33', hcp: 0, hcpCampo: 0 },
    { id: 'l', apodo: 'Luis', color: null, hcp: 4, hcpCampo: 4.2 },
  ],
  golpes: [
    { jugador: 'a', hoyo: 1, golpes: 4, raya: false, putts: null, extra: null },
    { jugador: 'l', hoyo: 1, golpes: 5, raya: false, putts: 2, extra: null },
    { jugador: 'l', hoyo: 2, golpes: null, raya: true, putts: null, extra: null },
  ],
  ...cambios,
})
const apodo = (id: string) => ({ a: 'Ana', l: 'Luis' })[id] ?? id

describe('esEnlace', () => {
  it('solo vale un identificador al azar con su forma', () => {
    expect(esEnlace('3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d')).toBe(true)
    expect(esEnlace('')).toBe(false)
    expect(esEnlace('3f2b8c1e-9a4d-4e7b-8c21')).toBe(false)
    expect(esEnlace("3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d' OR 1=1")).toBe(false)
  })

  it('la direccion publica cuelga de la raiz del sitio', () => {
    expect(direccionDe('abc', 'https://ejemplo.test/sitio/')).toBe('https://ejemplo.test/sitio/#/ver/abc')
  })
})

describe('partidaDeVista', () => {
  it('con lo que llega se calcula el mismo marcador que en la app', () => {
    const partida = partidaDeVista(vista())
    expect(partida.golpes['l:1']).toMatchObject({ golpes: 5, putts: 2, raya: false })
    expect(partida.golpes['l:2']).toMatchObject({ golpes: null, raya: true })
    const filas = resultadosDe(partida, apodo).get('j1')!.filas
    // Hoyo 1: Ana hace par (2 puntos) y Luis bogey con un golpe de ventaja (2). En el 2 solo ha apuntado Luis, raya
    expect(filas.map(f => [f.id, f.marcador])).toEqual([['a', '2'], ['l', '2']])
  })

  it('una partida de antes de que hubiera juegos tambien se ve', () => {
    const partida = partidaDeVista(vista({ juegos: null, ajustes: null }))
    expect(partida.juegos).toBeUndefined()
    expect(resultadosDe(partida, apodo).size).toBe(1)
  })

  it('el final a ciegas sigue tapado para quien mira', () => {
    const partida = partidaDeVista(vista({ ajustes: { ciegos: 2 } }))
    expect(hoyosVisibles(partida)).toBe(2)
    expect(hoyosVisibles(partidaDeVista(vista({ ajustes: { ciegos: 2 }, estado: 'cerrada' })))).toBeUndefined()
  })
})

describe('haceCuanto', () => {
  it('dice cuanto hace que llego lo que se ve', () => {
    const t = 1_000_000_000
    expect(haceCuanto(t, t + 20_000)).toBe('hace un momento')
    expect(haceCuanto(t, t + 5 * 60_000)).toBe('hace 5 min')
    expect(haceCuanto(t, t + 3 * 3_600_000)).toBe('hace 3 h')
  })
})
