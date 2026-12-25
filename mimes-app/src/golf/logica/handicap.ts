/**
 * handicap.ts — El handicap amistoso: el indice que saldria de las vueltas
 * apuntadas aqui, con la cuenta del sistema mundial. No es el oficial: sirve
 * para jugar entre amigos con un numero que se mueve solo. Puro.
 */
import { cuentaParaNumeros } from './motor/catalogo'
import { repartirGolpes } from './puntuacion'
import { claveGolpe, type Campo, type Partida } from './tipos'

const SLOPE_NEUTRO = 113
const ULTIMAS = 20
const TOPE = 54
/** Con cuantas vueltas, cuantas de las mejores cuentan y que ajuste llevan */
const TABLA: { hasta: number; mejores: number; ajuste: number }[] = [
  { hasta: 3, mejores: 1, ajuste: -2 }, { hasta: 4, mejores: 1, ajuste: -1 }, { hasta: 5, mejores: 1, ajuste: 0 },
  { hasta: 6, mejores: 2, ajuste: -1 }, { hasta: 8, mejores: 2, ajuste: 0 }, { hasta: 11, mejores: 3, ajuste: 0 },
  { hasta: 14, mejores: 4, ajuste: 0 }, { hasta: 16, mejores: 5, ajuste: 0 }, { hasta: 18, mejores: 6, ajuste: 0 },
  { hasta: 19, mejores: 7, ajuste: 0 }, { hasta: ULTIMAS, mejores: 8, ajuste: 0 },
]
export const MINIMO_VUELTAS = TABLA[0]!.hasta

export interface Vuelta {
  partidaId: string
  fecha: string
  campo: string
  /** Golpes tal cual; una raya cuenta como el tope del hoyo */
  bruto: number
  /** Con cada hoyo limitado a doble bogey neto */
  ajustado: number
  diferencial: number
  /** Es una de las mejores: entra en la media */
  cuenta: boolean
}

export interface HandicapAmistoso {
  indice: number | null
  /** Las ultimas vueltas que valen, de la mas reciente a la mas antigua */
  vueltas: Vuelta[]
  /** Cuantas de ellas entran en la media */
  mejores: number
  /** Vueltas que faltan para tener numero */
  faltan: number
}

const aUnDecimal = (n: number) => Math.round(n * 10) / 10

/**
 * Lo que vale una vuelta para el handicap, o null si no sirve: tiene que ser
 * de 18 hoyos, cada uno con su bola, y en un campo con valor y slope.
 */
export function vueltaDe(partida: Partida, jugadorId: string, campos: Campo[]): Omit<Vuelta, 'cuenta'> | null {
  const jugador = partida.jugadores.find(j => j.id === jugadorId)
  if (!jugador || !cuentaParaNumeros(partida) || partida.hoyos.length !== 18) return null
  const campo = campos.find(c => c.id === partida.campoId)
  const barra = campo?.barras.find(b => b.nombre === jugador.barra) ?? (campo?.barras.length === 1 ? campo.barras[0] : undefined)
  if (!campo || !barra?.valor || !barra.slope) return null
  // En campos de 9 hay tarjetas que dan el valor de una vuelta y otras el de las dos
  const valor = campo.hoyos.length === 9 && barra.valor <= 50 ? barra.valor * 2 : barra.valor

  const recibe = repartirGolpes(Math.round(jugador.hcpCampo ?? jugador.hcp), partida.hoyos)
  let bruto = 0
  let ajustado = 0
  let jugados = 0
  for (const h of partida.hoyos) {
    const g = partida.golpes[claveGolpe(jugadorId, h.n)]
    const tope = h.par + 2 + Math.max(0, recibe.get(h.n) ?? 0)
    if (g?.golpes) jugados++
    bruto += g?.golpes ?? tope
    ajustado += Math.min(g?.golpes ?? tope, tope)
  }
  // Una vuelta casi entera a rayas no dice nada de como juega
  if (jugados < 14) return null
  return {
    partidaId: partida.id, fecha: partida.fecha, campo: partida.campo, bruto, ajustado,
    diferencial: aUnDecimal((SLOPE_NEUTRO / barra.slope) * (ajustado - valor)),
  }
}

/** El handicap amistoso de un jugador con sus ultimas 20 vueltas validas */
export function handicapAmistoso(jugadorId: string, partidas: Partida[], campos: Campo[]): HandicapAmistoso {
  const ultimas = [...partidas]
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadaEn.localeCompare(a.creadaEn))
    .flatMap(p => vueltaDe(p, jugadorId, campos) ?? [])
    .slice(0, ULTIMAS)
  const regla = TABLA.find(t => ultimas.length <= t.hasta)
  if (ultimas.length < MINIMO_VUELTAS || !regla) {
    return { indice: null, vueltas: ultimas.map(v => ({ ...v, cuenta: false })), mejores: 0, faltan: MINIMO_VUELTAS - ultimas.length }
  }
  const buenas = new Set([...ultimas].sort((a, b) => a.diferencial - b.diferencial).slice(0, regla.mejores))
  const media = [...buenas].reduce((suma, v) => suma + v.diferencial, 0) / buenas.size
  return {
    indice: Math.min(TOPE, aUnDecimal(media + regla.ajuste)),
    vueltas: ultimas.map(v => ({ ...v, cuenta: buenas.has(v) })),
    mejores: regla.mejores,
    faltan: 0,
  }
}
