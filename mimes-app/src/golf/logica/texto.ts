/** texto.ts — Formatos que se repiten en las pantallas. */
import { formatoDe, juegosDe } from './motor/catalogo'
import type { ResultadoJuego } from './motor/nucleo'
import type { Cuentas } from './motor/reparto'
import type { Apunte, Partida } from './tipos'

/** Hoy en hora local (toISOString daria el dia en UTC) */
export function diaDe(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}
export const hoy = () => diaDe(new Date())

export const fechaCorta = (fecha: string) =>
  new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** Un instante del servidor, como dia: «3 abr 2027» */
export const diaDeMarca = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

export const decimal = (n: number, cifras = 1) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: cifras, maximumFractionDigits: cifras })

/** Colores de ficha: todos aguantan letras blancas */
export const COLORES = ['#0d4a33', '#b4451f', '#2c5f8a', '#7a4a9e', '#96690f', '#1f7a6d', '#9c2f5a', '#4a5d23', '#3d4a8f', '#5c5247']

/** El color que eligio el jugador o, si no, uno fijo que sale de su id */
export function colorDe(id: string, elegido?: string): string {
  if (elegido && COLORES.includes(elegido)) return elegido
  let suma = 0
  for (const letra of id) suma = (suma * 31 + letra.charCodeAt(0)) >>> 0
  return COLORES[suma % COLORES.length]!
}

/** "Ana" -> "AN", "Luis Miguel" -> "LM" */
export function inicialesDe(apodo: string): string {
  const palabras = apodo.trim().split(/\s+/).filter(Boolean)
  const letras = palabras.length > 1 ? palabras[0]![0]! + palabras[1]![0]! : (palabras[0] ?? '?').slice(0, 2)
  return letras.toUpperCase()
}

/** "+3", "Par", "−2" */
export const conSigno = (n: number) => (n === 0 ? 'Par' : n > 0 ? `+${n}` : `−${-n}`)

/** Numero escrito a mano, con coma o punto. undefined = no es un numero */
export function leerNumero(texto: string): number | null | undefined {
  const limpio = texto.trim().replace(',', '.')
  if (!limpio) return null
  return /^[+-]?\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : undefined
}

/** Indice de handicap. En golf "+2,1" es mejor que 0: se guarda como -2,1 */
export function leerIndice(texto: string): number | null | undefined {
  const n = leerNumero(texto)
  return n && texto.trim().startsWith('+') ? -n : n
}
export const escribirIndice = (indice: number | null | undefined) =>
  indice == null ? '' : `${indice < 0 ? '+' : ''}${String(Math.abs(indice)).replace('.', ',')}`

/** "8 €", "3 cañas", "1,5 puntos" */
export function conUnidad(n: number, unidad = 'puntos'): string {
  const cifra = Math.abs(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })
  return `${n < 0 ? '−' : ''}${cifra} ${unidad}`
}

/** El resultado de todos los juegos y las cuentas, en texto para mandarlo */
export function resumenParaCompartir(
  partida: Partida, resultados: Map<string, ResultadoJuego>, cuentas: Cuentas, apodo: (id: string) => string,
): string {
  const nombres = (ids: string[]) => ids.map(apodo).join(' y ')
  const juegos = juegosDe(partida).flatMap((juego) => {
    const r = resultados.get(juego.id)
    if (!r?.filas.length) return []
    const filas = r.filas.map(f => `${f.puesto === null ? '–' : `${f.puesto}.`} ${nombres(f.miembros)}: ${f.marcador}`)
    return ['', `${formatoDe(juego.formato).nombre} · ${r.estado}`, ...filas]
  })
  const pagos = cuentas.pagos.map(p => `${apodo(p.de)} paga ${conUnidad(p.cuanto, partida.ajustes?.unidad)} a ${apodo(p.a)}`)
  return [`⛳ ${partida.campo}, ${fechaCorta(partida.fecha)}`, ...juegos, ...(pagos.length ? ['', 'Cuentas', ...pagos] : [])].join('\n')
}

const SALIDA_ES = { recta: 'a la calle', izquierda: 'a la izquierda', derecha: 'a la derecha' } as const

/**
 * Un apunte entero en pocas palabras, para elegir entre lo de dos moviles:
 * todo lo que puede chocar tiene que verse, o las dos opciones se leen igual.
 */
export function describirApunte(a: Apunte, apodo: (id: string) => string): string {
  const lobo = a.extra?.lobo
  return [
    a.raya ? 'raya' : a.golpes === null ? 'sin golpes' : `${a.golpes}${a.putts === null ? '' : ` (${a.putts} ${a.putts === 1 ? 'putt' : 'putts'})`}`,
    a.salida && `salida ${SALIDA_ES[a.salida]}`,
    a.penalidad ? `${a.penalidad} de penalidad` : '',
    a.bunker && 'búnker',
    lobo && (lobo === 'solo' ? 'lobo solo' : lobo === 'ciego' ? 'lobo solo, a ciegas' : `lobo con ${apodo(lobo)}`),
    a.extra?.salidaDe && `salida de ${apodo(a.extra.salidaDe)}`,
  ].filter(Boolean).join(' · ')
}
