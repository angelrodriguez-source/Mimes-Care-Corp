/**
 * tarjetas.ts — Las tarjetas de los campos que se publican junto a la web
 * (scripts/tarjetas-app.py): pares, handicaps, barras y metros. Puro.
 *
 * Salen de lo que hay en internet, no de la tarjeta del campo: sirven para no
 * teclear, y quien guarda el campo las repasa.
 */
import { metrosEntre, sinAcentos } from './cercania'
import type { Barra, Campo, Hoyo, Punto } from './tipos'

/** [nombre, valor de campo, slope, metros de cada hoyo] */
export type BarraTarjeta = [nombre: string, valor: number | null, slope: number | null, metros: number[] | null]

export interface RecorridoTarjeta {
  /** Nombre del recorrido */
  n: string
  /** El par de cada hoyo, un digito por hoyo */
  p: string
  /** El handicap de cada hoyo; null si la fuente no lo trae entero */
  h: number[] | null
  b: BarraTarjeta[]
}

export interface TarjetaCampo {
  n: string
  /** Donde esta: los sitios del catalogo a los que corresponde */
  s: Punto[]
  r: RecorridoTarjeta[]
}

const esNumero = (x: unknown) => x === null || typeof x === 'number'

/** Lo bajado tiene la forma de una tarjeta: lo que no, se descarta en vez de romper la pantalla */
export function esTarjeta(x: unknown): x is TarjetaCampo {
  const t = x as Partial<TarjetaCampo> | null
  return typeof t?.n === 'string'
    && Array.isArray(t.s) && t.s.every(s => Array.isArray(s) && typeof s[0] === 'number' && typeof s[1] === 'number')
    && Array.isArray(t.r) && t.r.length > 0 && t.r.every(r => typeof r?.n === 'string' && /^[3-6]{9}([3-6]{9})?$/.test(r.p)
      && (r.h === null || (Array.isArray(r.h) && r.h.length === r.p.length))
      && Array.isArray(r.b) && r.b.every(b => Array.isArray(b) && typeof b[0] === 'string' && esNumero(b[1]) && esNumero(b[2])
        && (b[3] === null || (Array.isArray(b[3]) && b[3].length === r.p.length))))
}

/** Mas lejos que esto, la tarjeta es de otro campo */
const CERCA = 1000
/** Hasta aqui es el mismo punto del mapa: la tarjeta es la de ese campo y no la de un vecino */
export const MISMO_SITIO = 50
/** Lo que cabe en el nombre de un campo */
const LARGO_NOMBRE = 60

/** La tarjeta mas cercana a ese sitio y a cuantos metros queda, si hay alguna al lado */
export function tarjetaEn(tarjetas: TarjetaCampo[], sitio: Punto): { x: TarjetaCampo; metros: number } | undefined {
  let mejor: { x: TarjetaCampo; metros: number } | undefined
  for (const x of tarjetas) {
    for (const s of x.s) {
      const metros = metrosEntre(sitio, s)
      if (metros < (mejor?.metros ?? CERCA)) mejor = { x, metros }
    }
  }
  return mejor
}

/** Los hoyos del recorrido, como los pide un campo. Sin handicap donde no se sabe */
export const hoyosDe = (r: RecorridoTarjeta): { n: number; par: number; hcp: number | null }[] =>
  [...r.p].map((par, i) => ({ n: i + 1, par: Number(par), hcp: r.h?.[i] ?? null }))

export const barrasDe = (r: RecorridoTarjeta): Barra[] => r.b.map(([nombre, valor, slope]) => ({ nombre, valor, slope }))

/** Como se llama el campo con ese recorrido: el nombre solo, salvo que haya varios */
export const nombreCon = (t: TarjetaCampo, r: RecorridoTarjeta) => (t.r.length > 1 ? `${t.n} · ${r.n}` : t.n).slice(0, LARGO_NOMBRE).trim()

/**
 * El recorrido de la tarjeta que es el de esos hoyos: mismos pares, uno por uno.
 * Si hay varios con los mismos pares (pares 3), el que ademas tiene los mismos handicaps
 */
export function recorridoDe(t: TarjetaCampo | undefined, hoyos: Hoyo[]): RecorridoTarjeta | undefined {
  const pares = hoyos.map(h => h.par).join('')
  const iguales = t?.r.filter(r => r.p === pares) ?? []
  return iguales.length > 1 ? iguales.find(r => r.h?.join() === hoyos.map(h => h.hcp).join()) : iguales[0]
}

/** Metros del hoyo desde esa barra, si la tarjeta los trae */
export function metrosDe(r: RecorridoTarjeta | undefined, barra: string | null | undefined, hoyo: number): number | null {
  if (!r || !barra) return null
  const buscada = sinAcentos(barra.trim())
  return r.b.find(([nombre]) => sinAcentos(nombre) === buscada)?.[3]?.[hoyo - 1] ?? null
}

/**
 * Lo que mide un hoyo de un campo del grupo desde una barra: hace falta tener su
 * tarjeta y que sus pares sean los guardados. En la segunda vuelta a un campo de 9,
 * el hoyo 10 mide lo que el 1.
 */
export function metrosDelHoyo(tarjetas: TarjetaCampo[], campo: Campo | undefined, barra: string | null | undefined, hoyo: number): number | null {
  if (!campo || campo.lat == null || campo.lon == null) return null
  const recorrido = recorridoDe(tarjetaEn(tarjetas, [campo.lat, campo.lon])?.x, campo.hoyos)
  return metrosDe(recorrido, barra, ((hoyo - 1) % campo.hoyos.length) + 1)
}
