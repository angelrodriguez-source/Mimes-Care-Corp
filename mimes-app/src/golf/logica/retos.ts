/**
 * retos.ts — Retos e insignias, calculados con las partidas que ya hay.
 *
 * Un reto es una meta entre dos fechas («diez birdies netos este verano»).
 * El servidor solo guarda la definicion: el progreso sale de los golpes.
 * Varios tipos cuentan con los golpes de ventaja de cada uno, para que un
 * handicap alto pueda ganarle a uno bajo.
 */
import { formatoDe, juegoPrincipal } from './motor/catalogo'
import { puntosStableford, repartirGolpes } from './puntuacion'
import { claveGolpe, type Partida, type Reto } from './tipos'

/** Lo que hizo un jugador en un hoyo, con lo que hace falta para cualquier reto */
interface HoyoJugado {
  par: number
  golpes: number
  putts: number | null
  /** Puntos Stableford con sus golpes de ventaja */
  puntos: number
}
interface Vuelta {
  partida: Partida
  cerrada: boolean
  /** En el orden en que se jugaron; null = raya o sin apuntar */
  hoyos: (HoyoJugado | null)[]
}

export interface TipoReto {
  id: string
  nombre: string
  ayuda: string
  /** Cuenta con los golpes de ventaja: iguala niveles */
  ajustado?: boolean
  /** Metas que se proponen al crearlo */
  metas: number[]
  /** Como se dice una cantidad: «3 birdies» */
  cuanto: (n: number) => string
  valor: (vueltas: Vuelta[]) => number
}

const plural = (uno: string, varios: string) => (n: number) => `${n} ${n === 1 ? uno : varios}`
const hoyosDe = (vueltas: Vuelta[]) => vueltas.flatMap(v => v.hoyos)
const cuenta = (vueltas: Vuelta[], vale: (h: HoyoJugado) => boolean) => hoyosDe(vueltas).filter(h => h && vale(h)).length

/** La racha mas larga de hoyos seguidos que cumplen, sin cortarse entre partidas */
function racha(vueltas: Vuelta[], vale: (h: HoyoJugado) => boolean): number {
  let mejor = 0
  let actual = 0
  for (const h of hoyosDe(vueltas)) {
    actual = h && vale(h) ? actual + 1 : 0
    mejor = Math.max(mejor, actual)
  }
  return mejor
}

export const TIPOS_RETO: TipoReto[] = [
  {
    id: 'netos', nombre: 'Birdies netos', ajustado: true, metas: [5, 10, 20],
    ayuda: 'Hoyos con birdie o mejor contando los golpes de ventaja de cada uno.',
    cuanto: plural('birdie neto', 'birdies netos'), valor: v => cuenta(v, h => h.puntos >= 3),
  },
  {
    id: 'birdies', nombre: 'Birdies', metas: [3, 5, 10],
    ayuda: 'Hoyos con birdie o mejor, sin golpes de ventaja.',
    cuanto: plural('birdie', 'birdies'), valor: v => cuenta(v, h => h.golpes < h.par),
  },
  {
    id: 'puntos', nombre: 'Puntos Stableford', ajustado: true, metas: [100, 250, 500],
    ayuda: 'Todos los puntos Stableford que se sumen, partida a partida.',
    cuanto: plural('punto', 'puntos'), valor: v => hoyosDe(v).reduce((n, h) => n + (h?.puntos ?? 0), 0),
  },
  {
    id: 'mejor', nombre: 'Vuelta redonda', ajustado: true, metas: [32, 36, 40],
    ayuda: 'Llegar a esos puntos Stableford en una sola vuelta de 18 hoyos.',
    cuanto: plural('punto', 'puntos'),
    valor: v => Math.max(0, ...v.filter(x => x.hoyos.length === 18).map(x => x.hoyos.reduce((n, h) => n + (h?.puntos ?? 0), 0))),
  },
  {
    id: 'racha', nombre: 'Racha de pares netos', ajustado: true, metas: [4, 6, 9],
    ayuda: 'Hoyos seguidos haciendo el par neto o mejor. Una raya la corta.',
    cuanto: plural('hoyo seguido', 'hoyos seguidos'), valor: v => racha(v, h => h.puntos >= 2),
  },
  {
    id: 'un_putt', nombre: 'Hoyos de un putt', metas: [10, 25, 50],
    ayuda: 'Hoyos acabados con un putt o ninguno. Solo cuentan los hoyos con los putts apuntados.',
    cuanto: plural('hoyo', 'hoyos'), valor: v => cuenta(v, h => h.putts !== null && h.putts <= 1),
  },
  {
    id: 'vueltas', nombre: 'Vueltas jugadas', metas: [5, 10, 20],
    ayuda: 'Partidas cerradas en las que se ha jugado.',
    cuanto: plural('vuelta', 'vueltas'), valor: v => v.filter(x => x.cerrada && x.hoyos.some(Boolean)).length,
  },
  {
    id: 'campos', nombre: 'Campos distintos', metas: [3, 5, 10],
    ayuda: 'Campos diferentes en los que se ha cerrado una partida.',
    cuanto: plural('campo', 'campos'),
    valor: v => new Set(v.filter(x => x.cerrada && x.hoyos.some(Boolean)).map(x => x.partida.campoId ?? x.partida.campo.trim().toLowerCase())).size,
  },
]
const POR_ID = new Map(TIPOS_RETO.map(t => [t.id, t]))
/** Un tipo que esta version no conoce (lo creo una mas nueva) no cuenta nada, pero no rompe */
export const tipoDe = (id: string): TipoReto => POR_ID.get(id) ?? {
  id, nombre: 'Reto', ayuda: 'Actualiza la app para ver este reto.', metas: [], cuanto: String, valor: () => 0,
}

/** Las partidas de verdad y con cada uno jugando su bola, en juego o cerradas */
const vale = (p: Partida) => (p.ajustes?.tipo ?? 'normal') === 'normal' && !formatoDe(juegoPrincipal(p).formato).unaBola

function vueltasDe(jugadorId: string, partidas: Partida[], desde = '', hasta: string | null = null): Vuelta[] {
  return partidas
    .filter(p => vale(p) && p.fecha >= desde && (!hasta || p.fecha <= hasta) && p.jugadores.some(j => j.id === jugadorId))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadaEn.localeCompare(b.creadaEn))
    .map((partida) => {
      const recibe = repartirGolpes(partida.jugadores.find(j => j.id === jugadorId)!.hcp, partida.hoyos)
      return {
        partida, cerrada: partida.estado === 'cerrada',
        hoyos: partida.hoyos.flatMap((h): (HoyoJugado | null)[] => {
          const g = partida.golpes[claveGolpe(jugadorId, h.n)]
          if (g?.raya) return [null]
          // Un hoyo aun sin apuntar no corta una racha: sencillamente no ha llegado
          if (!g?.golpes) return []
          return [{ par: h.par, golpes: g.golpes, putts: g.putts, puntos: puntosStableford(h.par, g.golpes, recibe.get(h.n) ?? 0) }]
        }),
      }
    })
}

export type EstadoReto = 'por_empezar' | 'en_marcha' | 'acabado'
export const estadoDe = (reto: Reto, hoy: string): EstadoReto =>
  (hoy < reto.desde ? 'por_empezar' : reto.hasta && hoy > reto.hasta ? 'acabado' : 'en_marcha')

export interface PuestoReto {
  id: string
  valor: number
  /** De 0 a 1 */
  avance: number
  conseguido: boolean
}

/** Como va cada jugador en un reto, del que mas lleva al que menos. Quien no ha sumado nada no sale */
export function clasificarReto(reto: Reto, jugadores: string[], partidas: Partida[]): PuestoReto[] {
  const tipo = tipoDe(reto.tipo)
  return jugadores
    .map((id) => {
      const valor = tipo.valor(vueltasDe(id, partidas, reto.desde, reto.hasta))
      return { id, valor, avance: Math.min(1, valor / reto.meta), conseguido: valor >= reto.meta }
    })
    .filter(p => p.valor > 0)
    .sort((a, b) => b.valor - a.valor)
}

export const progresoDe = (reto: Reto, jugadorId: string, partidas: Partida[]): PuestoReto =>
  clasificarReto(reto, [jugadorId], partidas)[0] ?? { id: jugadorId, valor: 0, avance: 0, conseguido: false }

// ------------------------------------------------------------
// Insignias: logros de verdad, no por abrir la app
// ------------------------------------------------------------

export interface Insignia {
  id: string
  nombre: string
  texto: string
  /** Fecha de la partida en que se consiguio; null = aun no */
  cuando: string | null
}

const INSIGNIAS: { id: string; nombre: string; texto: string; lograda: (hasta: Vuelta[]) => boolean }[] = [
  { id: 'estreno', nombre: 'Estreno', texto: 'Cerrar la primera vuelta', lograda: v => v.some(x => x.cerrada) },
  { id: 'birdie', nombre: 'Birdie', texto: 'El primer birdie', lograda: v => cuenta(v, h => h.golpes === h.par - 1) > 0 },
  { id: 'eagle', nombre: 'Eagle', texto: 'Dos bajo el par en un hoyo', lograda: v => cuenta(v, h => h.golpes <= h.par - 2) > 0 },
  { id: 'hoyo_en_uno', nombre: 'Hoyo en uno', texto: 'De una', lograda: v => cuenta(v, h => h.golpes === 1) > 0 },
  { id: 'a_su_nivel', nombre: 'A tu nivel', texto: '36 puntos en 18 hoyos', lograda: v => tipoDe('mejor').valor(v) >= 36 },
  { id: 'vuelta_grande', nombre: 'Vuelta grande', texto: '40 puntos en 18 hoyos', lograda: v => tipoDe('mejor').valor(v) >= 40 },
  { id: 'en_racha', nombre: 'En racha', texto: '6 pares netos seguidos', lograda: v => tipoDe('racha').valor(v) >= 6 },
  { id: 'fino', nombre: 'Mano fina', texto: '18 hoyos sin tres putts', lograda: v => v.some(x => x.hoyos.length === 18 && x.hoyos.every(h => h && h.putts !== null && h.putts <= 2)) },
  { id: 'viajero', nombre: 'Viajero', texto: '5 campos distintos', lograda: v => tipoDe('campos').valor(v) >= 5 },
  { id: 'fijo', nombre: 'Fijo', texto: '10 vueltas', lograda: v => tipoDe('vueltas').valor(v) >= 10 },
  { id: 'veterano', nombre: 'Veterano', texto: '25 vueltas', lograda: v => tipoDe('vueltas').valor(v) >= 25 },
]

/** Las insignias de un jugador, con la fecha en que cayo cada una */
export function insigniasDe(jugadorId: string, partidas: Partida[]): Insignia[] {
  const vueltas = vueltasDe(jugadorId, partidas)
  return INSIGNIAS.map(({ id, nombre, texto, lograda }) => {
    // Solo se busca la fecha de las que ya estan: la primera vuelta con la que se cumple
    const hasta = lograda(vueltas) ? vueltas.findIndex((_, i) => lograda(vueltas.slice(0, i + 1))) : -1
    return { id, nombre, texto, cuando: vueltas[hasta]?.partida.fecha ?? null }
  })
}
