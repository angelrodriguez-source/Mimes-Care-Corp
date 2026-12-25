/** puntuacion.ts — Handicap, puntos y clasificaciones. Funciones puras. */
import { claveGolpe, type Barra, type Campo, type Hoyo, type Liga, type Partida } from './tipos'

export type Recorrido = 'completo' | 'primeros9' | 'segundos9' | 'dosVueltas'

/** Hoyos que se juegan. Dar dos vueltas a un campo de 9 reparte 18 handicaps. */
export function hoyosDe(campo: Campo, recorrido: Recorrido): Hoyo[] {
  if (recorrido === 'primeros9') return campo.hoyos.slice(0, 9)
  if (recorrido === 'segundos9') return campo.hoyos.slice(9)
  if (recorrido === 'completo') return campo.hoyos
  const orden = ordenDificultad(campo.hoyos)
  return [0, 1].flatMap(vuelta =>
    campo.hoyos.map((h, i) => ({ n: i + 1 + vuelta * 9, par: h.par, hcp: orden.get(h.n)! * 2 - 1 + vuelta })))
}

export const sumaPar = (hoyos: Hoyo[]) => hoyos.reduce((total, h) => total + h.par, 0)

/**
 * Handicap de campo para los hoyos que se juegan, sin redondear:
 *   indice x slope/113 + (valor de campo - par)
 * A menos hoyos, la parte proporcional. Sin slope o sin valor de campo se
 * ignora esa parte.
 */
export function handicapDeCampo(indice: number, barra: Barra | undefined, campo: Hoyo[], hoyosJugados: number): number {
  let ajuste = 0
  if (barra?.valor) {
    // En campos de 9 hay tarjetas que dan el valor para las dos vueltas
    const valor = campo.length === 9 && barra.valor > 50 ? barra.valor / 2 : barra.valor
    ajuste = (valor - sumaPar(campo)) * (hoyosJugados / campo.length)
  }
  return indice * (hoyosJugados / 18) * ((barra?.slope || 113) / 113) + ajuste
}

/** Golpes que recibe un jugador: su handicap de campo por el porcentaje, redondeado */
export function golpesDeJuego(
  indice: number, barra: Barra | undefined, campo: Hoyo[], hoyosJugados: number, porcentaje: number,
): number {
  // toFixed quita el error de coma flotante: 18.45 * 100 / 100 no es 18.45
  return Math.round(Number((handicapDeCampo(indice, barra, campo, hoyosJugados) * porcentaje / 100).toFixed(6))) || 0
}

/**
 * Recorrido a medida: `cuantos` hoyos empezando por el `desde`, dando la
 * vuelta al llegar al ultimo. En un campo de 9, mas de 9 son dos vueltas.
 */
export function recorridoDe(campo: Campo, desde: number, cuantos: number): Hoyo[] {
  const base = campo.hoyos.length === 9 && cuantos > 9 ? hoyosDe(campo, 'dosVueltas') : campo.hoyos
  const inicio = Math.max(0, base.findIndex(h => h.n === desde))
  return Array.from({ length: Math.min(cuantos, base.length) }, (_, i) => base[(inicio + i) % base.length]!)
}

/** Puesto de cada hoyo por dificultad entre los que se juegan (1 = mas dificil) */
function ordenDificultad(hoyos: Hoyo[]): Map<number, number> {
  return new Map([...hoyos].sort((a, b) => a.hcp - b.hcp).map((h, i) => [h.n, i + 1]))
}

/** Golpes recibidos en cada hoyo. Con handicap negativo se devuelven en los faciles. */
export function repartirGolpes(hcp: number, hoyos: Hoyo[]): Map<number, number> {
  const base = Math.floor(hcp / hoyos.length)
  const resto = hcp - base * hoyos.length
  return new Map([...ordenDificultad(hoyos)].map(([n, puesto]) => [n, base + (puesto <= resto ? 1 : 0)]))
}

export const puntosStableford = (par: number, golpes: number, recibidos: number) =>
  Math.max(0, 2 + par + recibidos - golpes)

export interface Resultado {
  id: string
  /** Hoyos con golpes o raya */
  jugados: number
  rayas: number
  golpes: number
  puntos: number
  /** Respecto al par de los hoyos con golpes, sin y con handicap */
  sobrePar: number
  sobreParNeto: number
  /** Total neto; null si en medal falta algun hoyo o hay raya */
  neto: number | null
}

export function resultadoDe(partida: Partida, jugadorId: string): Resultado {
  const hcp = partida.jugadores.find(j => j.id === jugadorId)?.hcp ?? 0
  const recibidos = repartirGolpes(hcp, partida.hoyos)
  const r = { id: jugadorId, jugados: 0, rayas: 0, golpes: 0, puntos: 0, sobrePar: 0, sobreParNeto: 0 }
  for (const h of partida.hoyos) {
    const g = partida.golpes[claveGolpe(jugadorId, h.n)]
    if (g?.raya) {
      r.jugados++
      r.rayas++
    } else if (g?.golpes) {
      const extra = recibidos.get(h.n)!
      r.jugados++
      r.golpes += g.golpes
      r.puntos += puntosStableford(h.par, g.golpes, extra)
      r.sobrePar += g.golpes - h.par
      r.sobreParNeto += g.golpes - h.par - extra
    }
  }
  const completa = r.jugados === partida.hoyos.length && r.rayas === 0
  return { ...r, neto: completa ? r.golpes - hcp : null }
}

export interface Puesto extends Resultado {
  /** null = sin resultado (raya en medal, o no ha jugado) */
  puesto: number | null
}

/** Clasificacion de una partida, acabada o en marcha. Los empates comparten puesto. */
export function clasificar(partida: Partida): Puesto[] {
  const medal = partida.modalidad === 'medal'
  const resultados = partida.jugadores.map(j => resultadoDe(partida, j.id))
  const vale = (r: Resultado) => r.jugados > 0 && !(medal && (r.rayas > 0 || (partida.estado === 'cerrada' && r.neto === null)))
  const valor = (r: Resultado) => (medal ? -r.sobreParNeto : r.puntos)
  return puestos(resultados.filter(vale), valor)
    .concat(resultados.filter(r => !vale(r)).map(r => ({ ...r, puesto: null })))
}

function puestos<T>(filas: T[], valor: (fila: T) => number): (T & { puesto: number | null })[] {
  const orden = [...filas].sort((a, b) => valor(b) - valor(a))
  return orden.map(fila => ({ ...fila, puesto: orden.findIndex(otra => valor(otra) === valor(fila)) + 1 }))
}

export interface PuestoLiga {
  id: string
  puntos: number
  partidas: number
  victorias: number
  puesto: number | null
}

/**
 * Clasificacion de una liga: suma de puntos Stableford de las partidas
 * cerradas (las mejores N, si la liga lo dice). Una partida medal tambien
 * reparte sus puntos Stableford, para poder mezclar modalidades.
 */
export function clasificarLiga(liga: Liga, partidas: Partida[]): PuestoLiga[] {
  const porJugador = new Map<string, { puntos: number[]; victorias: number }>()
  for (const p of partidas) {
    if (p.ligaId !== liga.id || p.estado !== 'cerrada') continue
    for (const r of clasificar(p)) {
      if (!r.jugados) continue
      const fila = porJugador.get(r.id) ?? { puntos: [], victorias: 0 }
      fila.puntos.push(r.puntos)
      if (r.puesto === 1 && p.jugadores.length > 1) fila.victorias++
      porJugador.set(r.id, fila)
    }
  }
  const filas = [...porJugador].map(([id, f]) => ({
    id,
    puntos: f.puntos.sort((a, b) => b - a).slice(0, liga.mejores ?? undefined).reduce((a, b) => a + b, 0),
    partidas: f.puntos.length,
    victorias: f.victorias,
  }))
  return puestos(filas, f => f.puntos)
}
