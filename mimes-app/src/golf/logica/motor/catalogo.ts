/**
 * catalogo.ts — La puerta del motor: los 34 formatos, y como se calcula,
 * se comprueba y se propone un juego sobre la tarjeta de una partida.
 */
import type { Juego, Partida } from '../tipos'
import { wolf } from './formatos/alianzas'
import { matchplay, nassau, sixes } from './formatos/duelos'
import { brutoneto, chachacha, irishrumble, mejorbola, mejoresbolas, shamble, vegas } from './formatos/equipos'
import { borron, chicago, escalera, golpes, maximo, multiplicador, parbogey, stableford } from './formatos/individuales'
import { bbb, defender, nueves, rabbit, skins, snake, splitsixes } from './formatos/puntos'
import { chapman, foursome, greensome, miami, multscramble, scramble, scramble2, texas } from './formatos/unabola'
import { crearCtx, plural, type Ctx, type Familia, type Formato, type Lado, type Pide, type ResultadoJuego } from './nucleo'

/** En el orden en que se ensenan */
export const FORMATOS: Formato[] = [
  // Individuales
  golpes, stableford, parbogey, maximo, skins, borron, multiplicador, chicago, bbb, rabbit, snake, escalera,
  // Duelos y trios
  matchplay, nassau, nueves, splitsixes, defender,
  // Alianzas que cambian
  wolf, sixes,
  // Parejas
  mejorbola, foursome, greensome, chapman, scramble2, vegas,
  // Equipos
  scramble, texas, miami, shamble, mejoresbolas, chachacha, irishrumble, brutoneto, multscramble,
]

export const FAMILIAS: { id: Familia; nombre: string }[] = [
  { id: 'individual', nombre: 'Individuales' },
  { id: 'duelo', nombre: 'Duelos y tríos' },
  { id: 'alianzas', nombre: 'Alianzas que cambian' },
  { id: 'parejas', nombre: 'Parejas' },
  { id: 'equipos', nombre: 'Equipos' },
]

const POR_ID = new Map(FORMATOS.map(f => [f.id, f]))
export const formatoDe = (id: string): Formato => POR_ID.get(id) ?? stableford

// ------------------------------------------------------------
// Los juegos de una partida
// ------------------------------------------------------------

/**
 * Los juegos de una partida. Las partidas de antes de que hubiera juegos
 * tienen uno solo: su modalidad, con los golpes que ya llevaba cada jugador.
 */
export function juegosDe(partida: Partida): Juego[] {
  if (partida.juegos?.length) return partida.juegos
  return [{
    id: 'principal',
    formato: partida.modalidad === 'medal' ? 'golpes' : 'stableford',
    pct: partida.porcentaje,
    hcp: Object.fromEntries(partida.jugadores.map(j => [j.id, j.hcp])),
  }]
}

/** El juego que manda: el primero. De el salen las filas de la tarjeta */
export const juegoPrincipal = (partida: Partida): Juego => juegosDe(partida)[0]!

/**
 * Quien tiene fila en la tarjeta: cada jugador, o cada bando si el juego
 * principal se juega con una sola bola.
 */
/**
 * Cuenta para ligas, numeros y cara a cara: cerrada, de las de verdad y con
 * cada uno jugando su bola (en una sola bola la tarjeta es del equipo).
 */
export const cuentaParaNumeros = (partida: Partida): boolean =>
  partida.estado === 'cerrada' && (partida.ajustes?.tipo ?? 'normal') === 'normal'
  && !formatoDe(juegoPrincipal(partida).formato).unaBola

export function filasDe(partida: Partida): Lado[] {
  const principal = juegoPrincipal(partida)
  const enPartida = partida.jugadores.map(j => j.id)
  if (formatoDe(principal.formato).unaBola) {
    const bandos = (principal.bandos ?? []).map(b => b.filter(id => enPartida.includes(id))).filter(b => b.length)
    if (bandos.length) return bandos.map(miembros => ({ id: miembros[0]!, miembros }))
  }
  return enPartida.map(id => ({ id, miembros: [id] }))
}

/** Por que esos juegos no pueden ir en la misma partida; null si pueden */
export function comprobarMezcla(juegos: Juego[]): string | null {
  const deUnaBola = juegos.filter(j => formatoDe(j.formato).unaBola)
  if (!deUnaBola.length) return null
  if (deUnaBola.length < juegos.length) {
    return `En ${formatoDe(deUnaBola[0]!.formato).nombre} el equipo juega una sola bola: no se puede combinar con juegos en los que cada uno juega la suya.`
  }
  const bandos = (j: Juego) => JSON.stringify((j.bandos ?? []).map(b => [...b].sort()).sort())
  return deUnaBola.every(j => bandos(j) === bandos(deUnaBola[0]!)) ? null : 'Los juegos de una sola bola tienen que llevar los mismos equipos.'
}

/** Hoyos a la vista: el final a ciegas oculta los ultimos hasta que se cierra */
export function hoyosVisibles(partida: Partida): number | undefined {
  const ciegos = partida.ajustes?.ciegos ?? 0
  return partida.estado === 'cerrada' || !ciegos ? undefined : Math.max(0, partida.hoyos.length - ciegos)
}

export function contextoDe(partida: Partida, juego: Juego, apodo: (id: string) => string, hasta = hoyosVisibles(partida)): Ctx {
  return crearCtx(partida, juego, formatoDe(juego.formato), apodo, hasta)
}

export function calcularJuego(
  partida: Partida, juego: Juego, apodo: (id: string) => string, hasta = hoyosVisibles(partida),
): ResultadoJuego {
  const formato = formatoDe(juego.formato)
  const fallo = comprobarJuego(juego, partida.jugadores.map(j => j.id))
  if (fallo) {
    return { filas: [], unidad: '', estado: fallo, hoyos: {}, siguiente: null, pendiente: fallo, terminado: false }
  }
  const resultado = formato.calcular(crearCtx(partida, juego, formato, apodo, hasta))
  if (hasta !== undefined && hasta < partida.hoyos.length) {
    resultado.siguiente = null
    resultado.estado += ` · Final a ciegas: ${plural(partida.hoyos.length - hasta, 'hoyo')} sin descubrir`
  }
  return resultado
}

/** Por que no se puede jugar asi; null si todo cuadra */
export function comprobarJuego(juego: Juego, enPartida: string[]): string | null {
  const f = POR_ID.get(juego.formato)
  if (!f) return 'Este juego es de una versión más nueva de la app. Actualízala para verlo.'
  const [min, max] = f.jugadores
  const deLaPartida = (ids: string[]) => ids.filter(id => enPartida.includes(id))

  if (!f.bandos) {
    const n = (juego.quien ? deLaPartida(juego.quien) : enPartida).length
    if (n < min || n > max) return `${f.nombre} es para ${rango(min, max, 'jugador', 'jugadores')} y aquí hay ${n}.`
    return null
  }
  const bandos = (juego.bandos ?? []).map(deLaPartida).filter(b => b.length)
  const [nMin, nMax] = f.bandos.n
  const [tMin, tMax] = f.bandos.tam
  const que = tMax === 2 ? ['pareja', 'parejas'] as const : ['equipo', 'equipos'] as const
  if (tMin === 1 && tMax === 2 && bandos.length === 2 && bandos[0]!.length !== bandos[1]!.length) {
    return `En ${f.nombre} los dos lados tienen que ser iguales: uno contra uno o pareja contra pareja.`
  }
  if (bandos.length < nMin || bandos.length > nMax) return `${f.nombre} necesita ${rango(nMin, nMax, que[0], que[1])}.`
  if (bandos.some(b => b.length < tMin || b.length > tMax)) {
    return `En ${f.nombre} cada ${que[0]} es de ${rango(tMin, tMax, 'jugador', 'jugadores')}.`
  }
  if (new Set(bandos.flat()).size !== bandos.flat().length) return 'Hay un jugador en dos bandos a la vez.'
  if (juego.opciones?.modo === 'match' && bandos.length !== 2) return `${f.nombre} en match play es entre dos ${que[1]}.`
  return null
}

const rango = (min: number, max: number, uno: string, varios: string) =>
  (min === max ? `${min} ${min === 1 ? uno : varios}` : max >= 12 ? `${min} ${min === 1 ? uno : varios} o más` : `entre ${min} y ${max} ${varios}`)

/** Lo que hay que apuntar en cada hoyo ademas de los golpes, segun los juegos activos */
export function pideLaPartida(partida: Partida): Set<Pide> {
  return new Set(juegosDe(partida).flatMap(j => formatoDe(j.formato).pide ?? []))
}

/** Hay algun juego de una sola bola: esos jugadores no tienen tarjeta propia en el */
export const tarjetasDe = (partida: Partida, juego: Juego): string[] => {
  const f = formatoDe(juego.formato)
  const enPartida = partida.jugadores.map(j => j.id)
  if (f.unaBola) return (juego.bandos ?? []).map(b => b.find(id => enPartida.includes(id))).filter((id): id is string => !!id)
  return f.bandos ? (juego.bandos ?? []).flat().filter(id => enPartida.includes(id)) : (juego.quien?.filter(id => enPartida.includes(id)) ?? enPartida)
}

// ------------------------------------------------------------
// Ventaja: de donde sale lo que recibe cada uno
// ------------------------------------------------------------

export interface VentajaDeJuego {
  /** Porcentaje que se aplica (el recomendado o el que el grupo ha puesto) */
  pct: number
  recomendado: number
  modo: 'pleno' | 'diferencia'
  explica: string
  /** Golpes de cada tarjeta, ya redondeados */
  golpes: { id: string; nombre: string; golpes: number; aMano: boolean }[]
}

export function ventajaDe(partida: Partida, juego: Juego, apodo: (id: string) => string): VentajaDeJuego {
  const f = formatoDe(juego.formato)
  const c = contextoDe(partida, juego, apodo, undefined)
  // Con los bandos tal como juegan: sin quien ya no esta en la partida
  const recomendado = f.unaBola ? 100 : f.ventaja.pct(juego, c.lados.map(l => l.miembros))
  return {
    pct: juego.pct ?? recomendado,
    recomendado,
    modo: typeof f.ventaja.modo === 'function' ? f.ventaja.modo(juego) : f.ventaja.modo,
    explica: f.ventaja.explica,
    golpes: c.tarjetas.map(id => ({
      id, nombre: c.nombre(c.lados.find(l => l.id === id) ?? id), golpes: c.hcp(id), aMano: juego.hcp?.[id] !== undefined,
    })),
  }
}

// ------------------------------------------------------------
// Proponer formato y equipos
// ------------------------------------------------------------

export interface Sugerencia { formato: string; porque: string }

/**
 * Tres formatos para empezar sin pensar: segun cuantos sois, si se viene a
 * competir o a pasarlo bien, y si hay prisa.
 */
export function sugerir(jugadores: number, animo: 'competir' | 'relax', prisa: boolean): Sugerencia[] {
  const n = Math.max(1, jugadores)
  const s = (formato: string, porque: string): Sugerencia => ({ formato, porque })
  const candidatas: Sugerencia[] = []
  if (animo === 'competir') {
    if (n === 2) candidatas.push(s('matchplay', 'El duelo clásico: cada hoyo es una batalla y un mal hoyo no te hunde.'), s('nassau', 'Tres partidos en uno: aunque pierdas la ida, la vuelta empieza de cero.'))
    if (n === 3) candidatas.push(s('nueves', 'Pensado para tres: en cada hoyo se reparten 9 puntos y nadie se descuelga.'), s('defender', 'Uno defiende y dos atacan, por turnos. Tensión en cada hoyo.'))
    if (n === 4) candidatas.push(s('wolf', 'Las parejas cambian en cada hoyo y el lobo puede jugársela solo.'), s('mejorbola', 'Dos contra dos: tu compañero te cubre los hoyos malos.'), s('sixes', 'Jugáis un tercio de la vuelta con cada compañero.'))
    if (n >= 2) candidatas.push(s('skins', 'Cada hoyo vale un skin y los empates se acumulan: siempre hay algo en juego.'))
    if (n >= 5) candidatas.push(s('mejoresbolas', 'Por equipos: cuentan las mejores bolas de cada hoyo.'))
    candidatas.push(s('stableford', 'Todos contra todos por puntos, con hándicap. Un hoyo malo solo cuesta ese hoyo.'), s('golpes', 'Suma de golpes de toda la vida: cuenta cada uno.'))
  } else {
    if (n >= 4 && n % 2 === 0) candidatas.push(s('scramble2', 'Por parejas y siempre desde el mejor golpe: se juega rápido y sin sufrir.'))
    if (n >= 3) candidatas.push(s('scramble', 'En equipo y desde el mejor golpe: ideal si hay niveles muy distintos.'))
    if (n >= 2) candidatas.push(s('bbb', 'Tres puntos por hoyo que puede ganar cualquiera, sea cual sea su nivel.'), s('snake', 'Solo cuentan los tres putts: risas aseguradas en cada green.'))
    if (n === 4) candidatas.push(s('mejorbola', 'Dos contra dos: tu compañero te cubre los hoyos malos.'))
    candidatas.push(s('stableford', 'Por puntos, con hándicap: si un hoyo se tuerce, se levanta la bola y a otra cosa.'), s('multiplicador', 'Stableford con sorpresa: cada hoyo vale por 1, 2 o 3.'))
  }
  // Con prisa van delante los que dejan levantar la bola o juegan una sola
  const rapidos = new Set(['scramble', 'scramble2', 'stableford', 'matchplay', 'mejorbola', 'skins', 'multiplicador'])
  const validas = candidatas.filter(x => comprobarTamano(x.formato, n))
  const orden = prisa ? [...validas.filter(x => rapidos.has(x.formato)), ...validas.filter(x => !rapidos.has(x.formato))] : validas
  return orden.slice(0, 3)
}

/** Cabe ese numero de jugadores en el formato, se repartan como se repartan */
function comprobarTamano(id: string, n: number): boolean {
  const f = formatoDe(id)
  if (n < f.jugadores[0] || n > f.jugadores[1]) return false
  if (!f.bandos) return true
  const [tMin, tMax] = f.bandos.tam
  // Con dos bandos como minimo, salvo que el formato admita jugarlo un solo equipo
  for (let b = Math.max(2, f.bandos.n[0]); b <= f.bandos.n[1]; b++) if (n >= b * tMin && n <= b * tMax) return true
  return false
}

/** Formatos que se pueden jugar con ese numero de jugadores */
export const formatosPara = (n: number) => FORMATOS.filter(f => comprobarTamano(f.id, n) || (!f.bandos && n >= f.jugadores[0] && n <= f.jugadores[1]))

/**
 * Reparte jugadores en bandos lo mas parejos posible: del mejor al peor, en
 * zigzag (1-2-2-1). Con `azar` baraja primero: un sorteo.
 */
/**
 * Bandos con los que arranca un juego recien elegido: dos o mas si salen
 * completos (asi se compite) y, si no, los menos posibles.
 */
export function bandosIniciales(f: Formato, jugadores: { id: string; hcp: number }[], azar?: () => number): string[][] {
  if (!f.bandos) return []
  const { n: [nMin, nMax], tam: [tMin, tMax] } = f.bandos
  const total = jugadores.length
  const caben = Array.from({ length: nMax - nMin + 1 }, (_, i) => nMin + i)
    .filter(k => Math.ceil(total / k) <= tMax && Math.floor(total / k) >= tMin)
  return repartirBandos(jugadores, caben.find(k => k >= 2) ?? caben[0] ?? nMin, azar)
}

export function repartirBandos(jugadores: { id: string; hcp: number }[], nBandos: number, azar?: () => number): string[][] {
  const bandos: string[][] = Array.from({ length: Math.max(1, nBandos) }, () => [])
  let orden = [...jugadores]
  if (azar) {
    for (let i = orden.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1))
      ;[orden[i], orden[j]] = [orden[j]!, orden[i]!]
    }
  } else {
    orden = orden.sort((a, b) => a.hcp - b.hcp)
  }
  orden.forEach((j, i) => {
    const vuelta = Math.floor(i / bandos.length)
    const pos = i % bandos.length
    bandos[vuelta % 2 ? bandos.length - 1 - pos : pos]!.push(j.id)
  })
  return bandos.filter(b => b.length)
}
