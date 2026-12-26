/**
 * caddy.ts — El caddy virtual: que palo coger para lo que queda hasta el green,
 * con las distancias de quien juega. Logica pura: no sabe de GPS ni de pantallas.
 */
import { PALOS } from './tiros'
import { claveGolpe, type Partida } from './tipos'

/** Lo que hace con cada palo un aficionado medio, en metros: vale mientras el jugador no ponga lo suyo */
export const DISTANCIAS_TIPICAS: Readonly<Record<string, number>> = {
  D: 200, M: 180, H: 165, 4: 155, 5: 145, 6: 135, 7: 125, 8: 115, 9: 105, W: 90, S: 70,
}
/** Los palos a los que se les pone distancia: todos menos el putt */
export const PALOS_CON_DISTANCIA = PALOS.filter(p => p.id in DISTANCIAS_TIPICAS)
export const METROS_MIN = 10
export const METROS_MAX = 400

const DRIVER = 'D'
const PUTT = 'P'
/** Mas cerca que esto ya se esta en el green o a su borde: el GPS no afina mas */
const JUNTO_AL_GREEN = 15
/** Por debajo de esta parte de su palo mas corto, el golpe ya no es un swing entero */
const MEDIO_SWING = 0.75
/** Quedarse corto pesa el doble que pasarse: antes palo de sobra que no llegar */
const PESO_CORTO = 2

export interface PaloMedido { id: string; metros: number }
export interface Bolsa {
  /** Del mas largo al mas corto */
  palos: PaloMedido[]
  /** Con las distancias del jugador; si no, con las tipicas */
  propia: boolean
}

/** Lo guardado en el perfil, sin lo que no se entiende ni los palos que no existen */
export function leerDistancias(valor: unknown): Record<string, number> {
  if (!valor || typeof valor !== 'object') return {}
  const guardadas = valor as Record<string, unknown>
  return Object.fromEntries(PALOS_CON_DISTANCIA.flatMap(({ id }) => {
    const metros = Number(guardadas[id])
    return guardadas[id] != null && guardadas[id] !== '' && Number.isFinite(metros) && metros >= METROS_MIN && metros <= METROS_MAX
      ? [[id, Math.round(metros)] as const] : []
  }))
}

/**
 * Los palos entre los que se recomienda: los que el jugador ha medido (son los que
 * lleva). Si no ha puesto ninguno, todos con su distancia tipica.
 */
export function bolsaDe(distancias: unknown): Bolsa {
  const suyas = leerDistancias(distancias)
  const propia = Object.keys(suyas).length > 0
  const palos = Object.entries(propia ? suyas : DISTANCIAS_TIPICAS).map(([id, metros]) => ({ id, metros }))
  return { palos: palos.sort((a, b) => b.metros - a.metros), propia }
}

export interface Consejo {
  /**
   * 'green': ya esta, a patear o a dar un toque. 'corto': menos que un swing entero de su
   * palo mas corto. 'llega': con ese palo se planta en el green o a su borde. 'lejos': de uno no llega.
   */
  tipo: 'green' | 'corto' | 'llega' | 'lejos'
  palo: string
  /** Lo que hace con ese palo (0 con el putt) */
  hace: number
  /** 'llega': lo que se pasaria dandole entero (negativo: lo que se queda corto) */
  sobra?: number
  /** Por si hay que coger mas o menos: cuesta arriba, viento, bandera al fondo... */
  mas?: PaloMedido
  menos?: PaloMedido
  /** 'lejos': lo que quedaria despues y con que */
  queda?: number
  luego?: string
}

/**
 * El palo para `metros`: el que deja mas cerca, contando doble lo que se queda corto
 * (antes palo de sobra que no llegar). El driver solo sale desde el tee.
 */
export function aconsejar(metros: number, bolsa: PaloMedido[], enElTee: boolean): Consejo | null {
  if (!Number.isFinite(metros) || metros < 0) return null
  if (metros <= JUNTO_AL_GREEN) return { tipo: 'green', palo: PUTT, hace: 0 }
  const sinDriver = bolsa.filter(p => p.id !== DRIVER)
  // (quien solo ha medido el driver, juega con el)
  const palos = enElTee || !sinDriver.length ? bolsa : sinDriver
  if (!palos.length) return null

  const corto = palos[palos.length - 1]!
  if (metros < corto.metros * MEDIO_SWING) return { tipo: 'corto', palo: corto.id, hace: corto.metros }

  const coste = (p: PaloMedido) => (p.metros >= metros ? p.metros - metros : (metros - p.metros) * PESO_CORTO)
  // Van del mas largo al mas corto: a igual coste se queda el mas largo
  const i = palos.reduce((mejor, p, n) => (coste(p) < coste(palos[mejor]!) ? n : mejor), 0)
  const elegido = palos[i]!
  const queda = Math.round(metros - elegido.metros)
  if (queda > JUNTO_AL_GREEN) return { tipo: 'lejos', palo: elegido.id, hace: elegido.metros, queda, luego: aconsejar(queda, bolsa, false)?.palo }
  return { tipo: 'llega', palo: elegido.id, hace: elegido.metros, sobra: Math.round(elegido.metros - metros), mas: palos[i - 1], menos: palos[i + 1] }
}

export interface EnEsteHoyo { veces: number; media: number; mejor: number }

/** Lo que ha hecho el jugador en este hoyo de este campo en las partidas ya cerradas */
export function enEsteHoyo(partidas: Partida[], campoId: string | null, jugador: string, hoyo: number): EnEsteHoyo | null {
  if (!campoId) return null
  const golpes = partidas.flatMap((p) => {
    if (p.campoId !== campoId || p.estado !== 'cerrada') return []
    const g = p.golpes[claveGolpe(jugador, hoyo)]
    return g && !g.raya && g.golpes !== null ? [g.golpes] : []
  })
  if (!golpes.length) return null
  return { veces: golpes.length, media: golpes.reduce((a, b) => a + b, 0) / golpes.length, mejor: Math.min(...golpes) }
}

/** Lo menos que suele medir un hoyo de ese par: mas cerca del green que esto, ya no se esta en el tee */
const LARGO_MINIMO: Record<number, number> = { 4: 220, 5: 400, 6: 550 }

/**
 * Si el golpe que viene es la salida: nada apuntado aun en el hoyo y sin haberle comido
 * todavia un buen trozo. Sin saber lo que mide el hoyo, se juzga por su par.
 */
export function esLaSalida(golpesDados: number, metros: number | null, largo: number | null, par: number): boolean {
  if (golpesDados > 0) return false
  if (metros === null) return true
  return largo !== null ? metros >= largo * 0.8 : metros >= (LARGO_MINIMO[par] ?? 0)
}
