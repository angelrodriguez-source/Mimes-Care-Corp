import { describe, expect, it } from 'vitest'
import { clasificarReto, estadoDe, insigniasDe, progresoDe, tipoDe, TIPOS_RETO } from '../logica/retos'
import type { Partida, Reto } from '../logica/tipos'
import { campo18, pares4, partidaDe, type Tarjeta } from './ayudas'

const reto = (tipo: string, meta: number, mas: Partial<Reto> = {}): Reto =>
  ({ id: 'r1', nombre: 'Reto', tipo, meta, desde: '2027-01-01', hasta: null, personal: false, creadoPor: 'a', ...mas })
const cerrada = (tarjetas: Record<string, Tarjeta>, jugadores: Record<string, number>, mas: Partial<Partida> = {}): Partida =>
  ({ ...partidaDe({ tarjetas, jugadores, estado: 'cerrada' }), ...mas })

describe('retos', () => {
  it('los birdies netos igualan niveles: quien recibe golpe hace birdie neto con el par', () => {
    // b recibe un golpe en cada uno de los 4 hoyos
    const p = cerrada({ a: [4, 3, 4, 5], b: [4, 4, 5, 4] }, { a: 0, b: 4 })
    expect(clasificarReto(reto('netos', 3), ['a', 'b'], [p])).toEqual([
      { id: 'b', valor: 3, avance: 1, conseguido: true },
      { id: 'a', valor: 1, avance: 1 / 3, conseguido: false },
    ])
    expect(clasificarReto(reto('birdies', 3), ['a', 'b'], [p]).map(x => [x.id, x.valor])).toEqual([['a', 1]])
  })

  it('solo cuentan las partidas entre las fechas del reto', () => {
    const antes = cerrada({ a: [3, 3] }, { a: 0 }, { id: 'p0', fecha: '2026-12-31' })
    const dentro = cerrada({ a: [3, 4] }, { a: 0 }, { id: 'p1', fecha: '2027-02-01' })
    const despues = cerrada({ a: [3, 3] }, { a: 0 }, { id: 'p2', fecha: '2027-04-01' })
    expect(progresoDe(reto('birdies', 5, { hasta: '2027-03-01' }), 'a', [antes, dentro, despues]).valor).toBe(1)
    expect(progresoDe(reto('birdies', 5), 'a', [antes, dentro, despues]).valor).toBe(3)
  })

  it('una partida en juego ya suma, pero no cuenta como vuelta ni como campo', () => {
    const p = partidaDe({ tarjetas: { a: [3, 4] }, jugadores: { a: 0 } })
    expect(progresoDe(reto('birdies', 5), 'a', [p]).valor).toBe(1)
    expect(progresoDe(reto('vueltas', 5), 'a', [p]).valor).toBe(0)
    expect(progresoDe(reto('campos', 5), 'a', [p]).valor).toBe(0)
  })

  it('las de practica y las de una sola bola no cuentan', () => {
    const practica = cerrada({ a: [3, 3] }, { a: 0 }, { ajustes: { tipo: 'practica' } })
    const scramble = cerrada({ a: [3, 3], b: [3, 3] }, { a: 0, b: 0 }, { juegos: [{ id: 'j', formato: 'scramble', bandos: [['a', 'b']] }] })
    expect(progresoDe(reto('birdies', 5), 'a', [practica, scramble]).valor).toBe(0)
  })

  it('la racha sigue de una partida a la siguiente y una raya la corta', () => {
    const una = cerrada({ a: [5, 4, 4] }, { a: 0 }, { id: 'p1', fecha: '2027-01-02' })
    const otra = cerrada({ a: [4, 4, 'x', 4] }, { a: 0 }, { id: 'p2', fecha: '2027-01-03' })
    expect(progresoDe(reto('racha', 6), 'a', [otra, una]).valor).toBe(4)
  })

  it('la vuelta redonda pide 18 hoyos y los putts solo cuentan si se apuntaron', () => {
    const corta = cerrada({ a: [3, 3, 3, 3] }, { a: 0 })
    const entera = { ...partidaDe({ hoyos: campo18(), tarjetas: { a: campo18().map(h => h.par) }, jugadores: { a: 0 }, estado: 'cerrada', putts: { 'a:1': 1, 'a:2': 2 } }), id: 'p2' }
    expect(progresoDe(reto('mejor', 36), 'a', [corta]).valor).toBe(0)
    expect(progresoDe(reto('mejor', 36), 'a', [corta, entera])).toMatchObject({ valor: 36, conseguido: true })
    expect(progresoDe(reto('un_putt', 5), 'a', [entera]).valor).toBe(1)
  })

  it('cuenta campos distintos por su id o, sin el, por su nombre', () => {
    const p = (id: string, campoId: string | null, campo: string) => cerrada({ a: [4] }, { a: 0 }, { id, campoId, campo })
    expect(progresoDe(reto('campos', 3), 'a', [p('1', 'c1', 'Uno'), p('2', 'c1', 'Uno bis'), p('3', null, 'Dos'), p('4', null, ' dos ')]).valor).toBe(2)
  })

  it('sabe si un reto no ha empezado, va en marcha o ha acabado', () => {
    const r = reto('birdies', 5, { desde: '2027-02-01', hasta: '2027-02-28' })
    expect([estadoDe(r, '2027-01-31'), estadoDe(r, '2027-02-28'), estadoDe(r, '2027-03-01')]).toEqual(['por_empezar', 'en_marcha', 'acabado'])
  })

  it('un tipo que esta version no conoce no cuenta nada y no rompe', () => {
    expect(tipoDe('del_futuro').nombre).toBe('Reto')
    expect(progresoDe(reto('del_futuro', 5), 'a', [cerrada({ a: [3] }, { a: 0 })]).valor).toBe(0)
    expect(TIPOS_RETO.every(t => /^[a-z_]{2,20}$/.test(t.id) && t.metas.length)).toBe(true)
  })
})

describe('insignias', () => {
  it('dan la fecha de la partida en que se consiguio cada una', () => {
    const sin = cerrada({ a: [4, 5] }, { a: 0 }, { id: 'p1', fecha: '2027-01-02' })
    const con = cerrada({ a: [3, 1] }, { a: 0 }, { id: 'p2', fecha: '2027-01-09', hoyos: pares4(2).map(h => ({ ...h, par: 4 })) })
    const mias = Object.fromEntries(insigniasDe('a', [con, sin]).map(i => [i.id, i.cuando]))
    expect(mias).toMatchObject({ estreno: '2027-01-02', birdie: '2027-01-09', eagle: '2027-01-09', hoyo_en_uno: '2027-01-09', fijo: null, viajero: null })
  })

  it('quien no ha jugado no tiene ninguna', () => {
    expect(insigniasDe('z', [cerrada({ a: [3] }, { a: 0 })]).every(i => i.cuando === null)).toBe(true)
  })
})
