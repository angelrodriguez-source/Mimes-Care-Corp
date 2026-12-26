import { describe, expect, it } from 'vitest'
import { calcularJuego, filasDe } from '../logica/motor/catalogo'
import {
  ajustarJuegos, ajustesHeredados, ajustesPara, avanceDe, cambiarJuegos, casillasQueFaltan, enMarcha, enPausa, esADistancia,
  hoyosCompletos, montarPartida, participante, principalParaGolpes, puedeTocar, repetir,
} from '../logica/partida'
import { pesoEnServidor, plantillasQueCaben, TOPE_PERFIL } from '../logica/perfil'
import { describirApunte } from '../logica/texto'
import type { Campo, Juego, Plantilla } from '../logica/tipos'
import { apodo, campo18, pares4, partidaDe } from './ayudas'

const alta = (id: string, hcpCampo: number) => ({ id, indice: hcpCampo, barra: null, hcpCampo })
const campo: Campo = { id: 'c1', nombre: 'Campo de pruebas', hoyos: campo18(), barras: [] }

describe('participante', () => {
  it('sus golpes individuales son el porcentaje del juego principal si es individual, o el 95 %', () => {
    expect(participante(alta('ana', 20), { id: 'j1', formato: 'stableford', pct: 100 }).hcp).toBe(20)
    expect(participante(alta('ana', 20), { id: 'j1', formato: 'stableford' }).hcp).toBe(19)
    expect(participante(alta('ana', 20), { id: 'j1', formato: 'skins', pct: 100 }).hcp).toBe(19)
  })

  it('los golpes puestos a mano en el juego principal individual son los que valen para todo', () => {
    expect(participante(alta('ana', 20), { id: 'j1', formato: 'golpes', pct: 100, hcp: { ana: 14 } }).hcp).toBe(14)
    // En un juego que no es individual, lo puesto a mano es cosa de ese juego
    expect(participante(alta('ana', 20), { id: 'j1', formato: 'skins', hcp: { ana: 14 } }).hcp).toBe(19)
  })
})

describe('principalParaGolpes', () => {
  it('en una partida de antes de los juegos, cambiar el handicap de campo cambia los golpes', () => {
    const antigua = partidaDe({ jugadores: { ana: 10 }, tarjetas: { ana: [4] } })
    delete antigua.juegos
    antigua.porcentaje = 100
    expect(participante({ ...alta('ana', 18) }, principalParaGolpes(antigua)).hcp).toBe(18)
  })

  it('con juegos, lo puesto a mano en el principal sigue mandando', () => {
    const p = partidaDe({ jugadores: { ana: 10 }, tarjetas: { ana: [4] }, juegos: [{ id: 'j1', formato: 'golpes', pct: 100, hcp: { ana: 14 } }] })
    expect(participante(alta('ana', 18), principalParaGolpes(p)).hcp).toBe(14)
  })
})

describe('ajustesPara', () => {
  it('un final a ciegas que taparia toda la vuelta se quita', () => {
    expect(ajustesPara({ ciegos: 9, unidad: '€' }, pares4(9))).toEqual({ unidad: '€' })
    expect(ajustesPara({ ciegos: 6 }, pares4(9))).toEqual({ ciegos: 6 })
  })

  it('los concursos de hoyos que hoy no se juegan se quitan', () => {
    expect(ajustesPara({ concursos: { 3: ['cerca'], 12: ['largo'] } }, pares4(9))).toEqual({ concursos: { 3: ['cerca'] } })
    expect(ajustesPara({ concursos: { 12: ['largo'] } }, pares4(9))).toEqual({})
  })

  it('una partida de 9 heredada de una de 18 se ve desde el primer hoyo', () => {
    const nueva = montarPartida({
      campo, hoyos: campo.hoyos.slice(0, 9), fecha: '2027-01-01', ligaId: null, altas: [alta('ana', 10)],
      juegos: [{ id: 'j1', formato: 'stableford' }], ajustes: { ciegos: 9, concursos: { 16: ['cerca'] } },
    })
    expect(nueva.ajustes).toEqual({})
  })
})

describe('ajustarJuegos', () => {
  const mejorBola: Juego = { id: 'j1', formato: 'mejorbola', bandos: [['a', 'b'], ['c', 'd']] }
  const cuatro = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, hcp: i * 10 }))

  it('cambiar el orden de salida no deshace las parejas hechas a mano', () => {
    const ahora = [cuatro[1]!, cuatro[0]!, cuatro[2]!, cuatro[3]!]
    expect(ajustarJuegos([mejorBola], ['a', 'b', 'c', 'd'], ahora)).toEqual([mejorBola])
  })

  it('si cambia quien juega, se rehacen', () => {
    const [juego] = ajustarJuegos([mejorBola], ['a', 'b', 'c', 'd'], [...cuatro.slice(0, 3), { id: 'e', hcp: 5 }])
    expect(juego!.bandos!.flat().sort()).toEqual(['a', 'b', 'c', 'e'])
  })
})

describe('cambiarJuegos', () => {
  const scramble = (bandos: string[][]): Juego => ({ id: 'j1', formato: 'scramble', pct: 100, bandos })
  const empezada = partidaDe({
    jugadores: { a: 10, b: 20, c: 15, d: 5 },
    tarjetas: { a: [3, 3, 3], c: [4, 4, 4] },
    juegos: [scramble([['a', 'b'], ['c', 'd']])],
  })

  it('en una sola bola, quien lleva la tarjeta del equipo sigue el primero aunque se recoloque', () => {
    const { juegos } = cambiarJuegos(empezada, [scramble([['b', 'a'], ['c', 'd']])])
    expect(juegos[0]!.bandos).toEqual([['a', 'b'], ['c', 'd']])
    const despues = { ...empezada, juegos }
    expect(filasDe(despues).map(f => f.id)).toEqual(['a', 'c'])
    expect(calcularJuego(despues, juegos[0]!, apodo).filas.map(f => f.marcador)).toEqual(
      calcularJuego(empezada, empezada.juegos![0]!, apodo).filas.map(f => f.marcador))
  })

  it('con dos juegos de una sola bola, la tarjeta manda en los dos', () => {
    const otro = (bandos: string[][]): Juego => ({ id: 'j2', formato: 'scramble', pct: 100, bandos })
    const { juegos } = cambiarJuegos(empezada, [scramble([['b', 'a'], ['c', 'd']]), otro([['b', 'a'], ['d', 'c']])])
    expect(juegos.map(j => j.bandos)).toEqual([[['a', 'b'], ['c', 'd']], [['a', 'b'], ['c', 'd']]])
  })

  it('las rayas que se ponen solas no le quitan la tarjeta a quien tiene los golpes', () => {
    // a y c llevaban las tarjetas; b y d solo tienen las rayas de haber pasado por un juego individual
    const conRayas = partidaDe({
      jugadores: { a: 10, b: 20, c: 15, d: 5 },
      tarjetas: { a: [3, 3, 3], b: ['x', 'x', 'x'], c: [4, 4, 4], d: ['x', 'x', 'x'] },
      juegos: [{ id: 'j1', formato: 'stableford' }],
    })
    const { juegos } = cambiarJuegos(conRayas, [scramble([['b', 'a'], ['d', 'c']])])
    expect(juegos[0]!.bandos).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('si de verdad cambian los equipos, cada tarjeta se queda con el equipo de quien la llevaba', () => {
    const { juegos } = cambiarJuegos(empezada, [scramble([['b', 'c'], ['d', 'a']])])
    expect(juegos[0]!.bandos).toEqual([['c', 'b'], ['a', 'd']])
  })

  it('cambiar el porcentaje del juego principal individual mueve los golpes que usan liga y numeros', () => {
    const p = { ...partidaDe({ jugadores: { ana: 20, luis: 10 }, tarjetas: { ana: [4] }, juegos: [{ id: 'j1', formato: 'stableford', pct: 95 }] }) }
    p.jugadores = p.jugadores.map(j => participante({ ...j, hcpCampo: j.hcpCampo! }, p.juegos![0]!))
    expect(p.jugadores.map(j => j.hcp)).toEqual([19, 10])
    expect(cambiarJuegos(p, [{ id: 'j1', formato: 'stableford', pct: 100 }])).toEqual({
      juegos: [{ id: 'j1', formato: 'stableford', pct: 100 }], hcp: { ana: 20 },
    })
  })

  it('añadir otro juego no toca los golpes de nadie, ni los de una partida antigua sin handicap de campo', () => {
    const p = partidaDe({ jugadores: { ana: 20 }, tarjetas: { ana: [4] }, juegos: [{ id: 'j1', formato: 'stableford', pct: 95 }] })
    p.jugadores = [{ id: 'ana', indice: 20, barra: null, hcp: 17 }]
    const juegos: Juego[] = [{ id: 'j1', formato: 'stableford', pct: 100 }, { id: 'j2', formato: 'skins' }]
    expect(cambiarJuegos(p, juegos)).toEqual({ juegos })
  })
})

describe('como va una partida abierta', () => {
  const p = () => partidaDe({ jugadores: { ana: 10, luis: 20 }, tarjetas: { ana: [4, 5, 'raya'], luis: [4] } })

  it('en pausa o a distancia sigue abierta, pero no se esta jugando ahora', () => {
    const normal = p()
    expect([enMarcha(normal), enPausa(normal), esADistancia(normal)]).toEqual([true, false, false])
    const pausada = { ...p(), ajustes: { pausa: '2026-12-26T10:00:00Z' } }
    expect([enMarcha(pausada), enPausa(pausada)]).toEqual([false, true])
    const lejos = { ...p(), ajustes: { aDistancia: true } }
    expect([enMarcha(lejos), enPausa(lejos), esADistancia(lejos)]).toEqual([false, false, true])
    // Cerrada ya no esta en pausa, diga lo que diga un ajuste que se quedo atras
    expect(enPausa({ ...pausada, estado: 'cerrada' })).toBe(false)
  })

  it('cuenta lo que lleva cada uno, los hoyos que tienen todos y lo que falta', () => {
    const partida = p()
    expect(avanceDe(partida).map(f => [f.id, f.hechos])).toEqual([['ana', 3], ['luis', 1]])
    expect(hoyosCompletos(partida)).toBe(1)
    expect(casillasQueFaltan(partida)).toBe(2 * partida.hoyos.length - 4)
  })

  it('la tocan el admin, quien la creo y quien juega; nadie mas', () => {
    const partida = { ...p(), creadaPor: 'eva' }
    expect(['ana', 'eva', 'otro', undefined].map(yo => puedeTocar(partida, yo, false))).toEqual([true, true, false, false])
    expect(puedeTocar(partida, 'otro', true)).toBe(true)
  })

  it('una partida nueva no hereda la pausa ni el plazo de otra, pero si que es a distancia', () => {
    expect(ajustesHeredados({ pausa: 'x', hasta: '2027-01-15', aDistancia: true, unidad: '€' })).toEqual({ aDistancia: true, unidad: '€' })
    expect(ajustesHeredados(undefined)).toEqual({})
    // El plazo que se pone al crearla si se guarda; una pausa no tiene sentido antes de empezar
    expect(ajustesPara({ pausa: 'x', hasta: '2027-01-15', aDistancia: true }, campo.hoyos)).toEqual({ hasta: '2027-01-15', aDistancia: true })
    const vieja = { ...p(), campoId: campo.id, ajustes: { pausa: 'x', hasta: '2026-01-01', aDistancia: true } }
    const jugadores = ['ana', 'luis'].map(id => ({ id, apodo: id, activo: true, indice: 10 }))
    expect(repetir(vieja, campo, jugadores, '2026-12-27')?.ajustes).toEqual({ aDistancia: true })
  })
})

describe('describirApunte', () => {
  const nombre = (id: string) => ({ l: 'Luis' })[id] ?? id
  const base = { golpes: 5, raya: false, putts: null, salida: null, penalidad: null, bunker: false }

  it('dos apuntes que chocan no se leen igual', () => {
    expect(describirApunte(base, nombre)).toBe('5')
    expect(describirApunte({ ...base, penalidad: 1 }, nombre)).toBe('5 · 1 de penalidad')
    expect(describirApunte({ ...base, putts: 1, salida: 'izquierda', bunker: true }, nombre)).toBe('5 (1 putt) · salida a la izquierda · búnker')
    expect(describirApunte({ ...base, golpes: null, raya: true }, nombre)).toBe('raya')
  })

  it('el lobo y la salida elegida tambien se ven', () => {
    const sin = { ...base, golpes: null }
    expect(describirApunte({ ...sin, extra: { lobo: 'l' } }, nombre)).toBe('sin golpes · lobo con Luis')
    expect(describirApunte({ ...sin, extra: { lobo: 'solo' } }, nombre)).toBe('sin golpes · lobo solo')
    expect(describirApunte({ ...base, extra: { salidaDe: 'l' } }, nombre)).toBe('5 · salida de Luis')
  })
})

describe('plantillasQueCaben', () => {
  // Con equipos hechos y golpes a mano, que es cuando mas ocupa
  const plantilla = (n: number, cuantos: number): Plantilla => {
    const jugadores = Array.from({ length: cuantos }, (_, i) => `00000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`)
    return {
      id: `00000000-0000-4000-8000-00000000000${n}`, nombre: `Los sábados ${n}`, campoId: '00000000-0000-4000-8000-0000000000aa', recorrido: '1:18',
      jugadores, ajustes: { unidad: '€' },
      juegos: [
        { id: 'j1', formato: 'stableford', pct: 95, hcp: Object.fromEntries(jugadores.map((id, i) => [id, i])) },
        { id: 'j2', formato: 'mejorbola', bandos: [jugadores.slice(0, cuantos / 2), jugadores.slice(cuantos / 2)] },
      ],
    }
  }

  it('el peso es el del texto que guarda el servidor, con su espacio tras cada coma y cada dos puntos', () => {
    expect(pesoEnServidor({ a: 1, b: [1, 2, 'ñ'] })).toBe('{"a": 1, "b": [1, 2, "ñ"]}'.length + 1)
    expect(pesoEnServidor({})).toBe(2)
  })

  it('las de siempre caben todas', () => {
    const seis = [1, 2, 3, 4, 5, 6].map(n => plantilla(n, 4))
    expect(plantillasQueCaben({ lema: 'A por todas' }, seis)).toHaveLength(6)
  })

  it('si no caben, se caen las mas antiguas y el perfil se puede seguir guardando', () => {
    const grandes = [1, 2, 3, 4, 5, 6].map(n => plantilla(n, 12))
    const caben = plantillasQueCaben({ lema: 'A por todas' }, grandes)
    expect(caben.length).toBeLessThan(6)
    expect(caben.map(p => p.id)).toEqual(grandes.slice(0, caben.length).map(p => p.id))
    expect(pesoEnServidor({ lema: 'A por todas', plantillas: caben })).toBeLessThanOrEqual(TOPE_PERFIL)
  })
})
