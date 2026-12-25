/** perfil.ts — Lo que cabe en el perfil de un jugador. Puro. */
import type { Perfil, Plantilla } from './tipos'

/** El servidor admite menos de 6000 bytes de perfil: se deja margen para lo demas */
export const TOPE_PERFIL = 5600

/** Comas y dos puntos de un valor: el servidor escribe un espacio detras de cada uno */
function separadores(valor: unknown): number {
  if (valor === null || typeof valor !== 'object') return 0
  const hijos = Object.values(valor)
  const propios = Math.max(0, hijos.length - 1) + (Array.isArray(valor) ? 0 : hijos.length)
  return hijos.reduce<number>((n, hijo) => n + separadores(hijo), propios)
}

/** Lo que ocupa un valor guardado en el servidor, en bytes */
export function pesoEnServidor(valor: unknown): number {
  const texto = JSON.stringify(valor)
  return new TextEncoder().encode(texto).length + separadores(JSON.parse(texto))
}

/** Las plantillas que caben en el perfil, de la mas nueva a la mas antigua: las ultimas son las que se caen */
export function plantillasQueCaben(perfil: Perfil | undefined, plantillas: Plantilla[]): Plantilla[] {
  const caben = [...plantillas]
  while (caben.length && pesoEnServidor({ ...perfil, plantillas: caben }) > TOPE_PERFIL) caben.pop()
  return caben
}
