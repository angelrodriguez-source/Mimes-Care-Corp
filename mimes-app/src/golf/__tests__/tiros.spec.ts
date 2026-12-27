import { describe, expect, it } from 'vitest'
import { ANTES_ES, apunteDeTiros, cogioCalle, escribirTiros, leerTiros, nombrePalo, paloDe, PALOS, paloSugerido, resumenDe, usoDePalos } from '../logica/tiros'
import { fundir, SIN_APUNTAR, type Partida } from '../logica/tipos'

const tiros = (texto: string) => leerTiros(texto)

describe('golpe a golpe', () => {
  it('se guarda como un texto corto y vuelve igual', () => {
    const lista = [{ palo: 'D', fin: 'c' }, { palo: '7', fin: 'g' }, { palo: 'P' }, { palo: 'P', fin: 'o' }]
    expect(escribirTiros(lista)).toBe('Dc.7g.P.Po')
    expect(leerTiros('Dc.7g.P.Po')).toEqual(lista)
    expect(escribirTiros([])).toBeUndefined()
  })

  it('lo que no entiende se lo salta sin romper el hoyo', () => {
    expect(leerTiros('Dc.??.7g.<script>')).toEqual([{ palo: 'D', fin: 'c' }, { palo: '7', fin: 'g' }])
    expect(leerTiros(undefined)).toEqual([])
  })

  it('cuenta golpes, putts, bunker y penalidades', () => {
    expect(resumenDe(tiros('Dx.Dc.Sb.Sg.P.Po'))).toEqual({ golpes: 7, putts: 2, bunker: true, penalidad: 1, dentro: true })
    expect(resumenDe(tiros('Dc.7'))).toMatchObject({ golpes: 2, dentro: false })
  })

  it('sin acabar el hoyo sigue pendiente; con la bola dentro queda apuntado entero', () => {
    expect(apunteDeTiros(tiros('Dc.7g'), 4, null)).toEqual({ golpes: null, raya: false, putts: null, bunker: false, penalidad: null, salida: 'recta' })
    expect(apunteDeTiros(tiros('Dr.7b.Sg.Po'), 4, null)).toEqual({ golpes: 4, raya: false, putts: 1, bunker: true, penalidad: null, salida: null })
  })

  it('de la salida solo sabe si cogio calle: el lado apuntado a mano se respeta', () => {
    expect(apunteDeTiros(tiros('Dr.7g'), 4, 'izquierda').salida).toBe('izquierda')
    expect(apunteDeTiros(tiros('Dr.7g'), 4, 'recta').salida).toBeNull()
    expect(apunteDeTiros(tiros('7g.Po'), 3, null).salida).toBeNull()
  })

  it('propone el driver para empezar y el putt en green', () => {
    expect(paloSugerido([])).toBe('D')
    expect(paloSugerido(tiros('Dc'))).toBeNull()
    expect(paloSugerido(tiros('Dc.7g'))).toBe('P')
    expect(paloSugerido(tiros('Dc.7g.P'))).toBe('P')
  })

  it('un hoyo de pesadilla no pasa de lo que admite el servidor', () => {
    // 20 golpes al agua son 40 con sus penalidades: el servidor admite 30 y 10
    const alAgua = [...Array.from({ length: 19 }, () => ({ palo: '7', fin: 'x' })), { palo: 'P', fin: 'o' }]
    expect(apunteDeTiros(alAgua, 4, null)).toMatchObject({ golpes: 30, penalidad: 10, putts: 1 })
    const soloPutts = [...Array.from({ length: 19 }, () => ({ palo: 'P' })), { palo: 'P', fin: 'o' }]
    expect(apunteDeTiros(soloPutts, 4, null)).toMatchObject({ golpes: 20, putts: 15 })
  })

  it('sabe si la salida cogio calle, y si no se apunto no lo inventa', () => {
    expect(cogioCalle(tiros('Dc.7g'))).toBe(true)
    expect(cogioCalle(tiros('Dr.7g'))).toBe(false)
    expect(cogioCalle(tiros('D.7g'))).toBeNull()
    expect(cogioCalle([])).toBeNull()
  })

  it('dos moviles con tiros distintos en el mismo hoyo no se juntan solos', () => {
    const mio = { ...SIN_APUNTAR, extra: { tiros: 'Dc' } }
    const suyo = { ...SIN_APUNTAR, extra: { tiros: 'Dr' } }
    expect(fundir(mio, suyo)).toBeNull()
    expect(fundir(mio, { ...SIN_APUNTAR, extra: { lobo: 'solo' } })?.extra).toEqual({ lobo: 'solo', tiros: 'Dc' })
  })

  it('cada palo tiene un id que cabe en lo apuntado, sin repetirse', () => {
    const ids = PALOS.map(p => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of [...ids, ...Object.keys(ANTES_ES)]) expect(id).toMatch(/^[A-Z0-9]{1,2}$/)
    expect(ids).toEqual(expect.arrayContaining(['M3', 'M5', 'M7', 'H3', '3', 'PW', '52', '56', '60']))
    // Los de antes no se ofrecen, y el que hace de cada uno existe
    for (const [antes, ahora] of Object.entries(ANTES_ES)) { expect(ids).not.toContain(antes); expect(ids).toContain(ahora) }
  })

  it('los palos con numero y grados se apuntan y se leen igual que los demas', () => {
    const tiros = leerTiros('M3c.52g.PW.Po')
    expect(tiros).toEqual([{ palo: 'M3', fin: 'c' }, { palo: '52', fin: 'g' }, { palo: 'PW' }, { palo: 'P', fin: 'o' }])
    expect(escribirTiros(tiros)).toBe('M3c.52g.PW.Po')
    expect([paloDe('M3'), paloDe('52'), nombrePalo('PW'), nombrePalo('56')]).toEqual(['Mad. 3', '52°', 'Pitching wedge', 'Wedge de 56°'])
  })

  it('lo apuntado con los palos de antes conserva su nombre', () => {
    expect(leerTiros('Mc.Hr.Wg.Sb').map(t => nombrePalo(t.palo))).toEqual(['Madera', 'Híbrido', 'Wedge', 'Sand'])
    expect(paloDe('S')).toBe('Sand')
    expect(nombrePalo('ZZ')).toBe('ZZ')
  })

  it('resume como le va con cada palo', () => {
    const partida = {
      hoyos: [{ n: 1, par: 4, hcp: 1 }, { n: 2, par: 3, hcp: 2 }],
      golpes: {
        'a:1': { ...SIN_APUNTAR, golpes: 4, version: 1, extra: { tiros: 'Dc.7g.P.Po' } },
        'a:2': { ...SIN_APUNTAR, golpes: 4, version: 1, extra: { tiros: '7r.Wg.P.Po' } },
        'b:1': { ...SIN_APUNTAR, golpes: 5, version: 1, extra: { tiros: 'Dx' } },
      },
    } as unknown as Partida
    expect(usoDePalos('a', [partida])).toEqual([
      { palo: 'D', veces: 1, buenos: 1, conFin: 1 },
      { palo: '7', veces: 2, buenos: 1, conFin: 2 },
      { palo: 'W', veces: 1, buenos: 1, conFin: 1 },
      { palo: 'P', veces: 4, buenos: 2, conFin: 2 },
    ])
  })
})
