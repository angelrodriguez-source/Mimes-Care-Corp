import { describe, expect, it } from 'vitest'
import { datosDeEjemplo, FOTOS, PARTIDA_EN_JUEGO, YO } from '../guia/ejemplo'
import { PASOS } from '../guia/recorrido'
import { resumenDe, leerTiros } from '../logica/tiros'
import { clasificar, clasificarLiga } from '../logica/puntuacion'
import { clasificarReto, insigniasDe } from '../logica/retos'
import { comprobarJuegos } from '../logica/partida'
import { claveGolpe } from '../logica/tipos'

const HOY = new Date(2030, 0, 15, 10)
const ejemplo = datosDeEjemplo(HOY)
const partidas = Object.values(ejemplo.partidas)

describe('la peña del recorrido de ejemplo', () => {
  it('es siempre la misma', () => {
    expect(datosDeEjemplo(HOY)).toEqual(ejemplo)
  })

  it('tiene una partida a medias y cinco cerradas, ninguna en el futuro', () => {
    expect(partidas.filter(p => p.estado === 'cerrada')).toHaveLength(5)
    const viva = ejemplo.partidas[PARTIDA_EN_JUEGO]!
    expect(viva.estado).toBe('en_juego')
    expect(viva.fecha).toBe('2030-01-15')
    expect(partidas.every(p => p.fecha <= '2030-01-15')).toBe(true)
  })

  it('sus juegos valen para quienes juegan y todo el mundo puntua', () => {
    for (const p of partidas) {
      expect(comprobarJuegos(p.juegos!, p.jugadores.map(j => j.id))).toBeNull()
      const puestos = clasificar(p)
      expect(puestos).toHaveLength(p.jugadores.length)
      if (p.estado === 'cerrada') expect(puestos.every(x => x.jugados === 18 && x.puntos > 24 && x.puntos < 44)).toBe(true)
    }
  })

  it('los golpes apuntados son de este mundo', () => {
    for (const p of partidas) {
      for (const h of p.hoyos) {
        for (const j of p.jugadores) {
          const g = p.golpes[claveGolpe(j.id, h.n)]
          if (!g) continue
          expect(g.golpes).toBeGreaterThanOrEqual(h.par - 1)
          expect(g.golpes).toBeLessThanOrEqual(h.par + 6)
          expect(g.putts).toBeGreaterThanOrEqual(0)
          expect(g.putts!).toBeLessThan(g.golpes!)
        }
      }
    }
  })

  it('el golpe a golpe de Ana cuadra con lo que tiene apuntado en cada hoyo', () => {
    let hoyos = 0
    for (const p of partidas) {
      for (const h of p.hoyos) {
        const g = p.golpes[claveGolpe(YO, h.n)]
        if (!g) continue
        const r = resumenDe(leerTiros(g.extra?.tiros))
        expect(r).toMatchObject({ golpes: g.golpes, putts: g.putts, dentro: true, penalidad: g.penalidad ?? 0 })
        hoyos++
      }
    }
    expect(hoyos).toBe(5 * 18 + 5)
  })

  it('la liga, los retos y las insignias tienen algo que enseñar', () => {
    const liga = clasificarLiga(ejemplo.ligas[0]!, partidas)
    expect(liga.length).toBeGreaterThanOrEqual(3)
    const deLaPena = ejemplo.retos.find(r => !r.personal)!
    const puestos = clasificarReto(deLaPena, ejemplo.jugadores.map(j => j.id), partidas)
    expect(puestos.length).toBeGreaterThanOrEqual(3)
    expect(puestos.some(x => x.conseguido)).toBe(false)
    expect(ejemplo.retos.every(r => r.desde <= '2030-01-15' && r.hasta! > '2030-01-15')).toBe(true)
    const ganadas = insigniasDe(YO, partidas).filter(i => i.cuando)
    expect(ganadas.length).toBeGreaterThanOrEqual(3)
  })

  it('cada foto cae en un hoyo de su partida y las cuentas de fotos coinciden', () => {
    expect(ejemplo.momentos).toHaveLength(FOTOS.length)
    for (const p of partidas) expect(p.fotos ?? 0).toBe(ejemplo.momentos.filter(m => m.partida === p.id).length)
    for (const m of ejemplo.momentos.filter(x => x.partida)) {
      const p = ejemplo.partidas[m.partida!]!
      expect(m.hoyo === null || p.hoyos.some(h => h.n === m.hoyo)).toBe(true)
      expect(p.jugadores.some(j => j.id === m.autor)).toBe(true)
    }
  })

  it('en el muro hay ademas alguna publicacion: sin partida ni hoyo, de alguien de la peña', () => {
    const publicaciones = ejemplo.momentos.filter(m => !m.partida)
    expect(publicaciones.length).toBeGreaterThan(0)
    for (const m of publicaciones) {
      expect(m.hoyo).toBeNull()
      expect(m.campo).toBeNull()
      expect(ejemplo.jugadores.some(j => j.id === m.autor)).toBe(true)
    }
  })
})

describe('los pasos del recorrido', () => {
  it('empiezan y acaban en el inicio, y todos llevan a alguna pantalla', () => {
    expect(PASOS[0]!.ruta).toEqual({ name: 'golf-inicio' })
    expect(PASOS.at(-1)!.ruta).toEqual({ name: 'golf-inicio' })
    expect(PASOS.every(p => p.ruta && p.titulo && p.texto.length > 40 && p.texto.length < 260)).toBe(true)
  })

  it('no repiten titulo', () => {
    expect(new Set(PASOS.map(p => p.titulo)).size).toBe(PASOS.length)
  })
})
