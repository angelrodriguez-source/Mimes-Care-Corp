/**
 * tiros.ts — Golpe a golpe: cada golpe de un hoyo con su palo y donde acabo.
 *
 * Se guarda en el `extra` del hoyo como un texto corto («Dc.7g.P.Po»), asi
 * viaja, se versiona y se resuelve entre moviles igual que los golpes. Con
 * tiros apuntados, los golpes, putts, bunker y penalidad del hoyo salen de
 * ellos: no se teclean dos veces.
 */
import { claveGolpe, type Apunte, type Partida, type Salida } from './tipos'

export interface Tiro {
  palo: string
  /** Donde acabo; sin el, no se apunto */
  fin?: string
}

export interface Palo { id: string; nombre: string; corto: string }

/**
 * Los palos, del mas largo al mas corto. El id viaja en los golpes apuntados y
 * en las distancias del perfil: ni se cambia ni se reutiliza (una o dos letras
 * mayusculas o cifras, ver `leerTiros`).
 */
export const PALOS: Palo[] = [
  { id: 'D', nombre: 'Driver', corto: 'Driver' },
  { id: 'M3', nombre: 'Madera 3', corto: 'Mad. 3' },
  { id: 'M5', nombre: 'Madera 5', corto: 'Mad. 5' },
  { id: 'M7', nombre: 'Madera 7', corto: 'Mad. 7' },
  { id: 'H3', nombre: 'Híbrido 3', corto: 'Híb. 3' },
  { id: 'H4', nombre: 'Híbrido 4', corto: 'Híb. 4' },
  { id: 'H5', nombre: 'Híbrido 5', corto: 'Híb. 5' },
  { id: '3', nombre: 'Hierro 3', corto: 'H3' },
  { id: '4', nombre: 'Hierro 4', corto: 'H4' },
  { id: '5', nombre: 'Hierro 5', corto: 'H5' },
  { id: '6', nombre: 'Hierro 6', corto: 'H6' },
  { id: '7', nombre: 'Hierro 7', corto: 'H7' },
  { id: '8', nombre: 'Hierro 8', corto: 'H8' },
  { id: '9', nombre: 'Hierro 9', corto: 'H9' },
  { id: 'PW', nombre: 'Pitching wedge', corto: 'PW' },
  { id: '50', nombre: 'Wedge de 50°', corto: '50°' },
  { id: '52', nombre: 'Wedge de 52°', corto: '52°' },
  { id: '54', nombre: 'Wedge de 54°', corto: '54°' },
  { id: '56', nombre: 'Wedge de 56°', corto: '56°' },
  { id: '58', nombre: 'Wedge de 58°', corto: '58°' },
  { id: '60', nombre: 'Wedge de 60°', corto: '60°' },
  { id: 'P', nombre: 'Putt', corto: 'Putt' },
]
/**
 * Los palos de antes, sin numero ni grados. Ya no se ofrecen, pero lo apuntado
 * con ellos se sigue leyendo con su nombre de entonces.
 */
const DE_ANTES: Palo[] = [
  { id: 'M', nombre: 'Madera', corto: 'Madera' },
  { id: 'H', nombre: 'Híbrido', corto: 'Híbrido' },
  { id: 'W', nombre: 'Wedge', corto: 'Wedge' },
  { id: 'S', nombre: 'Sand', corto: 'Sand' },
]
/** El palo de ahora que hace de cada uno de los de antes: su sitio en las listas y su distancia */
export const ANTES_ES: Readonly<Record<string, string>> = { M: 'M3', H: 'H4', W: 'PW', S: '56' }
export const FINES: { id: string; nombre: string }[] = [
  { id: 'c', nombre: 'Calle' },
  { id: 'r', nombre: 'Rough' },
  { id: 'b', nombre: 'Búnker' },
  { id: 'g', nombre: 'Green' },
  { id: 'x', nombre: 'Agua o fuera' },
  { id: 'o', nombre: 'Dentro' },
]
const PUTT = 'P'
const DENTRO = 'o'
const PENALIDAD = 'x'
/** Lo que cabe en el `extra` del servidor con holgura */
export const MAX_TIROS = 20
// Los topes del servidor para un hoyo
const MAX_GOLPES = 30
const MAX_PUTTS = 15
const MAX_PENALIDAD = 10

/** Si la salida acabo en calle (o mejor). null = no se apunto donde acabo */
export function cogioCalle(tiros: Tiro[]): boolean | null {
  const fin = tiros[0]?.fin
  return fin ? ['c', 'g', DENTRO].includes(fin) : null
}

const nombreDe = <T extends { id: string }>(lista: T[], id: string | undefined) => lista.find(x => x.id === id)
const palo = (id: string) => nombreDe(PALOS, id) ?? nombreDe(DE_ANTES, id)
export const paloDe = (id: string) => palo(id)?.corto ?? id
export const nombrePalo = (id: string) => palo(id)?.nombre ?? id
export const finDe = (id: string | undefined) => nombreDe(FINES, id)?.nombre ?? ''

/** Lo que no se entiende (otra version de la app) se salta: nunca rompe el hoyo */
export function leerTiros(texto: string | undefined | null): Tiro[] {
  if (!texto) return []
  return texto.split('.').flatMap((t) => {
    const partes = /^([A-Z0-9]{1,2})([a-z])?$/.exec(t)
    return partes ? [{ palo: partes[1]!, ...(partes[2] ? { fin: partes[2] } : {}) }] : []
  })
}

export const escribirTiros = (tiros: Tiro[]): string | undefined =>
  tiros.length ? tiros.slice(0, MAX_TIROS).map(t => t.palo + (t.fin ?? '')).join('.') : undefined

export interface ResumenTiros {
  /** Golpes del hoyo hasta ahora, con las penalidades */
  golpes: number
  putts: number
  bunker: boolean
  penalidad: number
  /** La bola esta dentro: el hoyo esta acabado */
  dentro: boolean
}

export function resumenDe(tiros: Tiro[]): ResumenTiros {
  const penalidad = tiros.filter(t => t.fin === PENALIDAD).length
  return {
    golpes: tiros.length + penalidad,
    putts: tiros.filter(t => t.palo === PUTT).length,
    bunker: tiros.some(t => t.fin === 'b'),
    penalidad,
    dentro: tiros.at(-1)?.fin === DENTRO,
  }
}

/**
 * Lo que los tiros dicen del hoyo. Sin acabar, el hoyo sigue pendiente (sin
 * golpes); con la bola dentro, quedan apuntados los golpes y todo lo demas.
 */
export function apunteDeTiros(tiros: Tiro[], par: number, salidaAntes: Salida | null): Pick<Apunte, 'golpes' | 'raya' | 'putts' | 'bunker' | 'penalidad' | 'salida'> {
  const r = resumenDe(tiros)
  // De la salida solo se sabe si cogio calle; el lado, si se apunto a mano, se respeta
  const enCalle = par > 3 && cogioCalle(tiros) === true
  const salida = enCalle ? 'recta' : salidaAntes === 'recta' && tiros[0]?.fin ? null : salidaAntes
  // Un hoyo de pesadilla no puede pasar de lo que admite el servidor
  const penalidad = Math.min(r.penalidad, MAX_PENALIDAD) || null
  if (!r.dentro) return { golpes: null, raya: false, putts: null, bunker: r.bunker, penalidad, salida }
  const golpes = Math.min(r.golpes, MAX_GOLPES)
  return { golpes, raya: false, putts: Math.min(r.putts, MAX_PUTTS, golpes), bunker: r.bunker, penalidad, salida }
}

/** El palo que toca proponer: en green, el putt */
export const paloSugerido = (tiros: Tiro[]): string | null =>
  (tiros.at(-1)?.fin === 'g' || tiros.at(-1)?.palo === PUTT ? PUTT : tiros.length ? null : 'D')

export interface UsoPalo {
  palo: string
  veces: number
  /** De los que se apunto donde acabaron, cuantos fueron a calle, a green o dentro */
  buenos: number
  conFin: number
}

/** Cuanto usa cada palo un jugador y como le va, en las partidas dadas */
export function usoDePalos(jugadorId: string, partidas: Partida[]): UsoPalo[] {
  const uso = new Map<string, UsoPalo>()
  for (const p of partidas) {
    for (const h of p.hoyos) {
      for (const t of leerTiros(p.golpes[claveGolpe(jugadorId, h.n)]?.extra?.tiros)) {
        const u = uso.get(t.palo) ?? { palo: t.palo, veces: 0, buenos: 0, conFin: 0 }
        u.veces++
        if (t.fin) u.conFin++
        if (t.fin && ['c', 'g', DENTRO].includes(t.fin)) u.buenos++
        uso.set(t.palo, u)
      }
    }
  }
  // Los de antes van junto al que hace de ellos, delante
  const orden = PALOS.map(p => p.id)
  const sitio = (id: string) => (id in ANTES_ES ? orden.indexOf(ANTES_ES[id]!) - 0.5 : orden.indexOf(id))
  return [...uso.values()].sort((a, b) => sitio(a.palo) - sitio(b.palo))
}
