/**
 * mensajes.ts — El chat de la peña y los mensajes entre jugadores: a que
 * conversacion va cada uno, que queda por leer y como se juntan los que
 * llegan con los que ya habia. Puro.
 */

import type { Clase } from './piques'

export interface Mensaje {
  id: string
  de: string
  /** Sin destinatario es para toda la peña */
  para: string | null
  /** Solo lo ven quien lo escribe y quien lo recibe */
  privado: boolean
  texto: string
  /** Cuando lo recibio el servidor; en uno que aun no ha subido, cuando se escribio */
  en: string
  /** Asi avisa el servidor de que hay que quitarlo */
  borrado?: boolean
  /** Un pique: un insulto o un halago, con su emoticono */
  clase?: Clase | null
  emoji?: string | null
}

/** Hasta donde se ha leido cada conversacion: instante del ultimo mensaje visto */
export type Leidos = Record<string, string>

/** La conversacion de todo el grupo. Las demas se llaman como el otro jugador */
export const PENA = 'pena'
export const LARGO_MENSAJE = 500

/** La conversacion en la que cae un mensaje para quien lo mira */
export const hiloDe = (m: Mensaje, yo: string) => (m.privado ? (m.de === yo ? m.para ?? PENA : m.de) : PENA)

const instante = (iso: string | undefined) => (iso ? Date.parse(iso) : 0)
const porFecha = (a: Mensaje, b: Mensaje) => instante(a.en) - instante(b.en) || a.id.localeCompare(b.id)

/** Junta lo que habia con lo que llega: lo nuevo manda y lo borrado se va. Del mas viejo al mas nuevo */
export function juntar(habia: Mensaje[], llegan: Mensaje[]): Mensaje[] {
  const porId = new Map(habia.map(m => [m.id, m]))
  for (const m of llegan) {
    if (m.borrado) porId.delete(m.id)
    else porId.set(m.id, m)
  }
  return [...porId.values()].sort(porFecha)
}

/**
 * Los `tope` mas recientes de cada conversacion. El tope va por conversacion y
 * no entre todas: un chat muy movido no echa del movil una privada antigua.
 */
export function recortar(mensajes: Mensaje[], yo: string, tope: number): Mensaje[] {
  const quedan = new Map<string, number>()
  const dentro = new Set<string>()
  for (let i = mensajes.length - 1; i >= 0; i--) {
    const hilo = hiloDe(mensajes[i]!, yo)
    const van = quedan.get(hilo) ?? 0
    if (van < tope) dentro.add(mensajes[i]!.id)
    quedan.set(hilo, van + 1)
  }
  return dentro.size === mensajes.length ? mensajes : mensajes.filter(m => dentro.has(m.id))
}

/** Los de una conversacion, del mas viejo al mas nuevo */
export const deHilo = (mensajes: Mensaje[], yo: string, hilo: string) => mensajes.filter(m => hiloDe(m, yo) === hilo)

/** Un mensaje de otro que llego despues de lo ultimo leido en su conversacion */
const porLeer = (m: Mensaje, yo: string, leidos: Leidos) => m.de !== yo && instante(m.en) > instante(leidos[hiloDe(m, yo)])

export const sinLeer = (mensajes: Mensaje[], yo: string, leidos: Leidos, hilo?: string) =>
  mensajes.filter(m => porLeer(m, yo, leidos) && (hilo === undefined || hiloDe(m, yo) === hilo)).length

/** De lo que queda por leer en la peña, cuantos van para mi */
export const paraMiSinLeer = (mensajes: Mensaje[], yo: string, leidos: Leidos) =>
  mensajes.filter(m => m.para === yo && !m.privado && porLeer(m, yo, leidos)).length

export interface Hilo {
  hilo: string
  ultimo: Mensaje | null
  sinLeer: number
}

/** Las conversaciones: primero la de la peña, y luego las privadas, la mas reciente arriba */
export function hilosDe(mensajes: Mensaje[], yo: string, leidos: Leidos): Hilo[] {
  const porHilo = new Map<string, Hilo>([[PENA, { hilo: PENA, ultimo: null, sinLeer: 0 }]])
  for (const m of mensajes) {
    const hilo = hiloDe(m, yo)
    const h = porHilo.get(hilo) ?? { hilo, ultimo: null, sinLeer: 0 }
    if (!h.ultimo || porFecha(h.ultimo, m) < 0) h.ultimo = m
    if (porLeer(m, yo, leidos)) h.sinLeer++
    porHilo.set(hilo, h)
  }
  const [pena, ...privados] = [...porHilo.values()]
  return [pena!, ...privados.sort((a, b) => porFecha(b.ultimo!, a.ultimo!))]
}

/**
 * La marca de leido que deja ver una conversacion entera: la del ultimo mensaje
 * de otro, si adelanta a la que habia. Los propios no cuentan: nunca estan por
 * leer y, hasta que vuelven del servidor, llevan la hora del movil, que puede
 * adelantar a mensajes de otros que aun no han bajado.
 */
export function marcaDe(mensajes: Mensaje[], yo: string, hilo: string, leidos: Leidos): string | null {
  const ultimo = deHilo(mensajes, yo, hilo).filter(m => m.de !== yo).at(-1)
  return ultimo && instante(ultimo.en) > instante(leidos[hilo]) ? ultimo.en : null
}

/** De dos juegos de marcas, la mas adelantada de cada conversacion */
export function masLeido(a: Leidos, b: Leidos): Leidos {
  const junto = { ...a }
  for (const [hilo, hasta] of Object.entries(b)) if (instante(hasta) > instante(junto[hilo])) junto[hilo] = hasta
  return junto
}

/** Dia del movil en que cae un instante: «2027-04-03» */
const diaLocal = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Los mensajes partidos por dias, para poner la fecha entre unos y otros */
export function porDias(mensajes: Mensaje[]): { dia: string; mensajes: Mensaje[] }[] {
  const dias: { dia: string; mensajes: Mensaje[] }[] = []
  for (const m of mensajes) {
    const dia = diaLocal(m.en)
    const ultimo = dias.at(-1)
    if (ultimo?.dia === dia) ultimo.mensajes.push(m)
    else dias.push({ dia, mensajes: [m] })
  }
  return dias
}

/** «Hoy», «Ayer» o la fecha */
export function nombreDeDia(dia: string, hoy: string, fecha: (dia: string) => string): string {
  const ayer = new Date(`${hoy}T12:00:00`)
  ayer.setDate(ayer.getDate() - 1)
  return dia === hoy ? 'Hoy' : dia === diaLocal(ayer.toISOString()) ? 'Ayer' : fecha(dia)
}

export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
/** Cuando fue algo, en corto: hoy, la hora; otro dia, el dia («Ayer», o su fecha) */
export const cuandoFue = (iso: string, hoy: string, fecha: (dia: string) => string) =>
  (diaLocal(iso) === hoy ? horaDe(iso) : nombreDeDia(diaLocal(iso), hoy, fecha))

/** Blancos al principio o al final, tambien los que no se ven (de ancho cero) */
const BORDES = /^[\s\u200B-\u200D\u2060\uFEFF]+|[\s\u200B-\u200D\u2060\uFEFF]+$/g

/** El texto listo para mandar: sin blancos alrededor ni mas de dos saltos seguidos; null si no vale */
export function limpiarTexto(texto: string): string | null {
  const limpio = texto.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').replace(BORDES, '')
  return limpio && limpio.length <= LARGO_MENSAJE ? limpio : null
}
