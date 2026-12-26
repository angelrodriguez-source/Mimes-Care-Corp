/** estadisticas.ts — Numeros de un jugador sobre sus partidas cerradas. Puro. */
import { cuentaParaNumeros } from './motor/catalogo'
import type { ResultadoJuego } from './motor/nucleo'
import { resultadoDe } from './puntuacion'
import { cogioCalle, leerTiros } from './tiros'
import { claveGolpe, type Partida } from './tipos'

const TIPOS = ['Eagle o mejor', 'Birdie', 'Par', 'Bogey', 'Doble o peor'] as const

export interface Estadisticas {
  partidas: number
  /** Puntos Stableford por cada 18 hoyos */
  mediaPuntos: number | null
  /** Mejor partida de 18 hoyos */
  mejorPuntos: number | null
  mejorGolpes: number | null
  /** Media de golpes sobre el par segun el par del hoyo */
  porPar: { par: number; media: number; hoyos: number }[]
  reparto: { tipo: string; cuantos: number }[]
  /** Los siguientes, salvo la penalidad, solo cuentan hoyos donde se apunto el dato */
  puttsPorHoyo: number | null
  calles: number | null
  greenes: number | null
  penalidadPorVuelta: number | null
}

export function estadisticasDe(jugadorId: string, partidas: Partida[]): Estadisticas {
  const suyas = partidas.filter(p => cuentaParaNumeros(p) && p.jugadores.some(j => j.id === jugadorId))
  const reparto = TIPOS.map(tipo => ({ tipo, cuantos: 0 }))
  const porPar = new Map<number, number[]>()
  const putts: number[] = []
  const calles: number[] = []
  const greenes: number[] = []
  let penalidad = 0
  let hoyosConPenalidad = 0
  const vueltas: { puntos: number; golpes: number | null }[] = []
  let puntos = 0
  let hoyos = 0
  let jugadas = 0

  for (const p of suyas) {
    const r = resultadoDe(p, jugadorId)
    if (!r.jugados) continue
    jugadas++
    puntos += r.puntos
    hoyos += r.jugados
    if (r.jugados === 18) vueltas.push({ puntos: r.puntos, golpes: r.rayas ? null : r.golpes })

    // Se suele apuntar solo cuando la hay: el resto de esa partida cuenta como 0
    const penalidades = p.hoyos.flatMap(h => p.golpes[claveGolpe(jugadorId, h.n)]?.penalidad ?? [])
    if (penalidades.length) {
      penalidad += penalidades.reduce((a, b) => a + b, 0)
      hoyosConPenalidad += r.jugados
    }

    for (const h of p.hoyos) {
      const g = p.golpes[claveGolpe(jugadorId, h.n)]
      if (!g) continue
      // Salida solo tiene sentido con calle: los pares 3 van directos a green
      // Quien va golpe a golpe no dice el lado: cuenta donde acabo su primer golpe
      const calle = g.salida ? g.salida === 'recta' : cogioCalle(leerTiros(g.extra?.tiros))
      if (calle !== null && h.par > 3) calles.push(calle ? 1 : 0)
      if (!g.golpes) continue
      const sobre = g.golpes - h.par
      reparto[Math.max(0, Math.min(4, sobre + 2))]!.cuantos++
      porPar.set(h.par, [...(porPar.get(h.par) ?? []), sobre])
      if (g.putts !== null) {
        putts.push(g.putts)
        greenes.push(g.golpes - g.putts <= h.par - 2 ? 1 : 0)
      }
    }
  }

  const golpes = vueltas.flatMap(v => v.golpes ?? [])
  return {
    partidas: jugadas,
    mediaPuntos: hoyos ? (puntos / hoyos) * 18 : null,
    mejorPuntos: vueltas.length ? Math.max(...vueltas.map(v => v.puntos)) : null,
    mejorGolpes: golpes.length ? Math.min(...golpes) : null,
    porPar: [...porPar].sort((a, b) => a[0] - b[0]).map(([par, s]) => ({ par, media: media(s)!, hoyos: s.length })),
    reparto,
    puttsPorHoyo: media(putts),
    calles: media(calles),
    greenes: media(greenes),
    penalidadPorVuelta: hoyosConPenalidad ? (penalidad / hoyosConPenalidad) * 18 : null,
  }
}

const media = (valores: number[]) =>
  valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null

export interface CaraACara { juntos: number; gano: number; pierdo: number }

/**
 * Tu y el: de las partidas en que jugasteis los dos, cuantas acabo cada uno
 * por delante en el juego principal. Si ibais en el mismo bando, no cuenta.
 */
export function caraACara(yo: string, otro: string, principales: ResultadoJuego[]): CaraACara {
  const cuenta = { juntos: 0, gano: 0, pierdo: 0 }
  for (const r of principales) {
    const mio = r.filas.find(f => f.miembros.includes(yo))
    const suyo = r.filas.find(f => f.miembros.includes(otro))
    if (!mio || !suyo || mio === suyo || mio.puesto === null || suyo.puesto === null) continue
    cuenta.juntos++
    if (mio.puesto < suyo.puesto) cuenta.gano++
    else if (mio.puesto > suyo.puesto) cuenta.pierdo++
  }
  return cuenta
}

export interface Actuacion { partidaId: string; fecha: string; campo: string; puesto: number; de: number; marcador: string }

/**
 * Como le fue al jugador en el juego principal de cada partida, en el mismo
 * orden en que llegan `partidas` y `principales` (que van a la par).
 */
export function actuacionesDe(jugadorId: string, partidas: Partida[], principales: ResultadoJuego[]): Actuacion[] {
  return partidas.flatMap((p, i) => {
    const r = principales[i]
    const fila = r?.filas.find(f => f.miembros.includes(jugadorId))
    return r && fila?.puesto ? [{ partidaId: p.id, fecha: p.fecha, campo: p.campo, puesto: fila.puesto, de: r.filas.length, marcador: fila.marcador }] : []
  })
}

