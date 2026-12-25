/** texto.ts — Formatos que se repiten en las pantallas. */
import { clasificar } from './puntuacion'
import type { Partida } from './tipos'

/** Hoy en hora local (toISOString daria el dia en UTC) */
export function hoy(): string {
  const d = new Date()
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

export const fechaCorta = (fecha: string) =>
  new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const decimal = (n: number, cifras = 1) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: cifras, maximumFractionDigits: cifras })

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

export function resumenParaCompartir(partida: Partida, apodo: (id: string) => string): string {
  const medal = partida.modalidad === 'medal'
  const lineas = clasificar(partida).map(r => {
    const resultado = medal
      ? r.puesto === null ? 'sin resultado' : `${conSigno(r.sobreParNeto)} neto (${r.golpes} golpes)`
      : `${r.puntos} puntos`
    return `${r.puesto === null ? '–' : `${r.puesto}.`} ${apodo(r.id)}: ${resultado}`
  })
  return [`⛳ ${partida.campo}, ${fechaCorta(partida.fecha)}`, ...lineas].join('\n')
}
