import { describe, expect, it } from 'vitest'
import { celda, golpesEnCsv } from '../logica/exportar'
import { apodo, partidaDe } from './ayudas'

const lineas = (csv: string) => csv.replace('\uFEFF', '').trimEnd().split('\r\n')

describe('celda', () => {
  it('los decimales van con coma y lo vacio se queda vacio', () => {
    expect(celda(12.4)).toBe('12,4')
    expect(celda(null)).toBe('')
    expect(celda(undefined)).toBe('')
  })

  it('entrecomilla lo que lleva punto y coma, comillas o salto de linea', () => {
    expect(celda('Campo; el viejo')).toBe('"Campo; el viejo"')
    expect(celda('El "Grande"')).toBe('"El ""Grande"""')
  })

  it('un texto que la hoja de calculo ejecutaria como formula sale desactivado', () => {
    expect(celda('=1+1')).toBe("'=1+1")
    expect(celda('+34 600')).toBe("'+34 600")
    expect(celda('-2')).toBe("'-2")
    expect(celda('@pepe')).toBe("'@pepe")
    expect(celda('=HYPERLINK("x";"y")')).toBe(`"'=HYPERLINK(""x"";""y"")"`)
    // Un numero negativo de verdad no es texto: se queda como esta
    expect(celda(-2)).toBe('-2')
  })
})

describe('golpesEnCsv', () => {
  it('una fila por jugador y hoyo apuntado; los hoyos sin tocar no salen', () => {
    const p = partidaDe({ jugadores: { ana: 12.4, luis: 20 }, tarjetas: { ana: [5, 'x', null], luis: [4, 4, 4] }, putts: { 'ana:1': 2 } })
    const [cabecera, ...filas] = lineas(golpesEnCsv([p], apodo))
    expect(cabecera).toBe('Fecha;Campo;Juego;Estado;Jugador;Indice;Barra;Hoyo;Par;Hcp del hoyo;Golpes;Raya;Putts;Salida;Penalidad;Bunker')
    expect(filas).toEqual([
      '2027-01-01;Campo de pruebas;Stableford;En juego;ana;12,4;;1;4;1;5;;2;;;',
      '2027-01-01;Campo de pruebas;Stableford;En juego;ana;12,4;;2;4;2;;Sí;;;;',
      '2027-01-01;Campo de pruebas;Stableford;En juego;luis;20;;1;4;1;4;;;;;',
      '2027-01-01;Campo de pruebas;Stableford;En juego;luis;20;;2;4;2;4;;;;;',
      '2027-01-01;Campo de pruebas;Stableford;En juego;luis;20;;3;4;3;4;;;;;',
    ])
  })

  it('empieza por la marca que necesita Excel y va de la partida mas nueva a la mas vieja', () => {
    const vieja = { ...partidaDe({ jugadores: { ana: 10 }, tarjetas: { ana: [4] } }), id: 'a', fecha: '2026-05-01' }
    const nueva = { ...partidaDe({ jugadores: { ana: 10 }, tarjetas: { ana: [5] }, estado: 'cerrada' }), id: 'b', fecha: '2027-02-01' }
    const csv = golpesEnCsv([vieja, nueva], apodo)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(lineas(csv).slice(1).map(f => f.split(';').slice(0, 4).join(' '))).toEqual([
      '2027-02-01 Campo de pruebas Stableford Cerrada',
      '2026-05-01 Campo de pruebas Stableford En juego',
    ])
  })

  it('en una sola bola hay una fila por bando, con los dos nombres y sin indice', () => {
    const p = partidaDe({
      jugadores: { ana: 10, luis: 20, eva: 15, paco: 5 },
      tarjetas: { ana: [4], eva: [5] },
      juegos: [{ id: 'j1', formato: 'scramble', pct: 100, hcp: {}, bandos: [['ana', 'luis'], ['eva', 'paco']] }],
    })
    expect(lineas(golpesEnCsv([p], apodo)).slice(1).map(f => f.split(';').slice(2, 11).join(';'))).toEqual([
      'Scramble;En juego;ana y luis;;;1;4;1;4',
      'Scramble;En juego;eva y paco;;;1;4;1;5',
    ])
  })

  it('un apodo con formula no llega vivo a la hoja', () => {
    const p = partidaDe({ jugadores: { ana: 10 }, tarjetas: { ana: [4] } })
    expect(lineas(golpesEnCsv([p], () => '=cmd|x'))[1]).toContain(";'=cmd|x;")
  })
})
