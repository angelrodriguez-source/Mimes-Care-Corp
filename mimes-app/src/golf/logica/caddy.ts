/**
 * caddy.ts — El caddy virtual: que palo coger para lo que queda hasta el green,
 * con las distancias de quien juega. Logica pura: no sabe de GPS ni de pantallas.
 */
import { ANTES_ES, PALOS, type Palo } from './tiros'
import { claveGolpe, type Partida } from './tipos'

/** Lo que hace con cada palo un aficionado medio, en metros: vale mientras el jugador no ponga lo suyo */
export const DISTANCIAS_TIPICAS: Readonly<Record<string, number>> = {
  D: 200, M3: 185, M5: 175, M7: 165, H3: 170, H4: 160, H5: 150,
  3: 165, 4: 155, 5: 145, 6: 135, 7: 125, 8: 115, 9: 105,
  PW: 95, 50: 85, 52: 80, 54: 75, 56: 70, 58: 60, 60: 55,
}
/** La bolsa de quien no ha dicho que palos lleva: un juego corriente, sin repetir huecos */
const DE_SERIE = ['D', 'M3', 'M5', 'H4', '5', '6', '7', '8', '9', 'PW', '52', '56']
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

/** El palo de antes del que hereda cada uno su distancia, si la tenia puesta */
const ANTES_DE = Object.fromEntries(Object.entries(ANTES_ES).map(([antes, ahora]) => [ahora, antes]))

/**
 * Lo guardado en el perfil, sin lo que no se entiende ni los palos que no existen.
 * Lo puesto con los palos de antes («Madera», «Sand») pasa al que hace de ellos.
 */
export function leerDistancias(valor: unknown): Record<string, number> {
  if (!valor || typeof valor !== 'object') return {}
  const guardadas = valor as Record<string, unknown>
  const leida = (id: string | undefined): number | null => {
    const puesto = id === undefined ? null : guardadas[id]
    const metros = Number(puesto)
    return puesto != null && puesto !== '' && Number.isFinite(metros) && metros >= METROS_MIN && metros <= METROS_MAX ? Math.round(metros) : null
  }
  return Object.fromEntries(PALOS_CON_DISTANCIA.flatMap(({ id }) => {
    const metros = leida(id) ?? leida(ANTES_DE[id])
    return metros === null ? [] : [[id, metros] as const]
  }))
}

/**
 * Los palos que lleva en la bolsa, en el orden de la lista: los que ha elegido
 * (`perfil.palos`); si no ha elegido, los que tiene medidos; y si tampoco, un juego corriente.
 */
export function palosQueLleva(distancias: unknown, elegidos?: unknown): string[] {
  const dichos = Array.isArray(elegidos) ? PALOS_CON_DISTANCIA.filter(p => elegidos.includes(p.id)) : []
  if (dichos.length) return dichos.map(p => p.id)
  const suyas = leerDistancias(distancias)
  const medidos = PALOS_CON_DISTANCIA.filter(p => p.id in suyas).map(p => p.id)
  return medidos.length ? medidos : DE_SERIE
}

/**
 * Los palos entre los que se recomienda: de los que lleva, los que ha medido. Si no
 * ha medido ninguno, todos los que lleva con su distancia tipica.
 */
export function bolsaDe(distancias: unknown, elegidos?: unknown): Bolsa {
  const lleva = palosQueLleva(distancias, elegidos)
  const suyas = leerDistancias(distancias)
  const medidos = lleva.filter(id => id in suyas)
  const propia = medidos.length > 0
  const palos = propia
    ? medidos.map(id => ({ id, metros: suyas[id]! }))
    : lleva.map(id => ({ id, metros: DISTANCIAS_TIPICAS[id]! }))
  return { palos: palos.sort((a, b) => b.metros - a.metros), propia }
}

/** Los palos entre los que se apunta un golpe: los de su bolsa y el putt */
export function palosDeLaBolsa(distancias: unknown, elegidos?: unknown): Palo[] {
  const lleva = new Set(palosQueLleva(distancias, elegidos))
  return PALOS.filter(p => lleva.has(p.id) || p.id === PUTT)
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
