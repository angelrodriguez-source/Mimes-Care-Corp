/** cercania.ts — Distancias sobre el mapa y busqueda en el catalogo de campos. Puro. */
import type { Punto } from './tipos'

/** Un campo del catalogo publico (OpenStreetMap): solo como se llama y donde esta */
export interface CampoCatalogo {
  /** Nombre */
  n: string
  lat: number
  lon: number
  /** Hoyos, si se sabe */
  h: number | null
  /** Municipio y provincia, si se saben */
  m: string | null
  p: string | null
  /** Pitch & putt o pares 3 */
  pp?: boolean
  /** Pais, cuando no es España */
  c?: string
}

export interface Cercano<T> { x: T; metros: number | null }

const RADIO_TIERRA = 6_371_000
const enRadianes = (grados: number) => (grados * Math.PI) / 180

/** Metros en linea recta entre dos puntos (haversine) */
export function metrosEntre([lat1, lon1]: Punto, [lat2, lon2]: Punto): number {
  const dLat = enRadianes(lat2 - lat1)
  const dLon = enRadianes(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(enRadianes(lat1)) * Math.cos(enRadianes(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * RADIO_TIERRA * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** "350 m", "2,4 km", "38 km" */
export function escribirDistancia(metros: number): string {
  if (metros < 950) return `${Math.max(10, Math.round(metros / 10) * 10)} m`
  const km = Math.round(metros / 100) / 10
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`
}

/** Los mas cercanos a `desde`, de cerca a lejos. Lo que no tiene sitio no entra */
export function masCercanos<T>(lista: T[], desde: Punto, donde: (x: T) => Punto | null, cuantos = 1): { x: T; metros: number }[] {
  return lista
    .flatMap((x) => {
      const punto = donde(x)
      return punto ? [{ x, metros: metrosEntre(desde, punto) }] : []
    })
    .sort((a, b) => a.metros - b.metros)
    .slice(0, cuantos)
}

/** Sin acentos ni mayusculas, para comparar lo que se escribe con lo que hay */
export const sinAcentos = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Campos del catalogo que casan con lo escrito (todas las palabras, en el
 * nombre, el municipio o la provincia). Con ubicacion, de cerca a lejos; sin
 * ella, por nombre. Sin nada escrito y sin ubicacion no hay por donde empezar.
 */
export function buscarCampos(catalogo: CampoCatalogo[], texto: string, desde: Punto | null, cuantos = 6): Cercano<CampoCatalogo>[] {
  const palabras = sinAcentos(texto).split(/\s+/).filter(Boolean)
  if (!palabras.length && !desde) return []
  const casan = palabras.length
    ? catalogo.filter((c) => {
        const donde = sinAcentos(`${c.n} ${c.m ?? ''} ${c.p ?? ''}`)
        return palabras.every(p => donde.includes(p))
      })
    : catalogo
  if (desde) return masCercanos(casan, desde, c => [c.lat, c.lon], cuantos)
  return [...casan].sort((a, b) => a.n.localeCompare(b.n, 'es')).slice(0, cuantos).map(x => ({ x, metros: null }))
}
