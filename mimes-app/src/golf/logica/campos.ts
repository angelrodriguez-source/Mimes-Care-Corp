/**
 * campos.ts — Los campos del grupo: cuales parecen el mismo, los greens que
 * trae el mapa y como se escribe y se lee un punto. Puro.
 */
import { metrosEntre, sinAcentos } from './cercania'
import { MISMO_SITIO } from './tarjetas'
import { diaDeMarca } from './texto'
import type { Campo, Punto } from './tipos'

/** Los greens de un campo del catalogo: su sitio y el centro de cada green por numero de hoyo */
export interface GreensCatalogo {
  s: Punto
  g: Record<string, Punto>
}

const esPunto = (p: unknown): p is Punto =>
  Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180

/** Lo bajado tiene la forma esperada: lo que no, se descarta */
export function esGreensCatalogo(x: unknown): x is GreensCatalogo {
  const c = x as Partial<GreensCatalogo> | null
  return esPunto(c?.s) && typeof c.g === 'object' && c.g !== null
    && Object.entries(c.g).every(([hoyo, punto]) => /^([1-9]|1[0-8])$/.test(hoyo) && esPunto(punto))
}

/** Los greens que el mapa trae para el campo que esta en ese sitio */
export function greensEn(lista: GreensCatalogo[], sitio: Punto | null): Record<string, Punto> {
  return (sitio && lista.find(c => metrosEntre(c.s, sitio) <= MISMO_SITIO)?.g) || {}
}

/** "43.53581, -6.95351", como se copia de un mapa */
export const escribirPunto = (p: Punto | null | undefined) => (p ? `${p[0].toFixed(5)}, ${p[1].toFixed(5)}` : '')

/**
 * Lee un punto pegado de un mapa: latitud y longitud en grados decimales, con
 * punto o coma decimal, y con signo o con su letra (43.5358° N, 6.9535° W).
 * null si no hay nada escrito; undefined si no se entiende.
 */
export function leerPunto(texto: string): Punto | null | undefined {
  if (!texto.trim()) return null
  // La letra va delante de los dos numeros o detras de los dos
  const NUMERO = String.raw`[+-]?\d+(?:[.,]\d+)?\s*°?`
  const forma = new RegExp(/^\s*[NSEWO]/i.test(texto) ? String.raw`([NSEWO])\s*(${NUMERO})` : String.raw`(${NUMERO})\s*([NSEWO])?`, 'gi')
  const partes = [...texto.matchAll(forma)]
  // Dos numeros y nada mas alrededor: ni minutos y segundos, ni una direccion entera
  if (partes.length !== 2 || texto.replace(forma, '').replace(/[\s,;]/g, '')) return undefined
  const leidas = partes.map((p) => {
    const letra = p.slice(1).find(x => /^[NSEWO]$/i.test(x ?? ''))?.toUpperCase()
    const valor = Number(p.slice(1).find(x => /\d/.test(x ?? ''))!.replace(/[\s°]/g, '').replace(',', '.'))
    // La letra manda sobre el signo: sur y oeste son negativos
    return { letra, valor: letra ? Math.abs(valor) * ('SWO'.includes(letra) ? -1 : 1) : valor }
  })
  const [a, b] = leidas as [typeof leidas[0], typeof leidas[0]]
  // Una letra por numero o ninguna, y no dos latitudes ni dos longitudes
  const esLat = (l?: string) => l === 'N' || l === 'S'
  if (!a.letra !== !b.letra || (a.letra && esLat(a.letra) === esLat(b.letra))) return undefined
  // Con letras puede venir la longitud delante
  const punto: Punto = a.letra && !esLat(a.letra) ? [b.valor, a.valor] : [a.valor, b.valor]
  return esPunto(punto) ? punto : undefined
}

/** Palabras que no distinguen un campo de otro */
const RELLENO = new Set(['campo', 'club', 'golf', 'real', 'de', 'del', 'la', 'el', 'los', 'las', 'y', 'country', 'resort', 'course'])

/** El nombre reducido a lo que lo distingue: «Campo de Golf de Castropol» y «Castropol» son el mismo */
export const nombreLlano = (nombre: string) =>
  sinAcentos(nombre).split(/[^a-z0-9]+/).filter(p => p && !RELLENO.has(p)).sort().join(' ')

/** A menos de esto, dos campos estan en el mismo sitio */
const AL_LADO = 300

const sitioDe = (c: Pick<Campo, 'lat' | 'lon'>): Punto | null => (c.lat != null && c.lon != null ? [c.lat, c.lon] : null)
const paresDe = (c: Pick<Campo, 'hoyos'>) => c.hoyos.map(h => h.par).join('')

/**
 * Los campos de la lista (sin los retirados) que pueden ser este mismo: se
 * llaman igual, o estan en el mismo sitio. Con `hoyos`, estar en el mismo
 * sitio solo cuenta si ademas tienen los mismos pares: un club con dos
 * recorridos no es un campo repetido.
 */
export function parecidos(campos: Campo[], este: { id?: string; nombre: string; sitio: Punto | null; hoyos?: Campo['hoyos'] }): Campo[] {
  const llano = nombreLlano(este.nombre)
  return campos.filter((c) => {
    if (c.retirado || c.id === este.id) return false
    if (llano && nombreLlano(c.nombre) === llano) return true
    const sitio = sitioDe(c)
    if (!este.sitio || !sitio || metrosEntre(este.sitio, sitio) > AL_LADO) return false
    return !este.hoyos || paresDe(c) === paresDe({ hoyos: este.hoyos })
  })
}

/** De cada campo de la lista, con cuales puede estar repetido */
export function repetidos(campos: Campo[]): Record<string, Campo[]> {
  const vivos = campos.filter(c => !c.retirado)
  return Object.fromEntries(vivos.flatMap((c) => {
    const otros = parecidos(vivos, { id: c.id, nombre: c.nombre, sitio: sitioDe(c), hoyos: c.hoyos })
    return otros.length ? [[c.id, otros]] : []
  }))
}

/** La tarjeta de un campo, sin lo que no es suyo (greens, quien lo toco): para saber si ha cambiado */
export const huellaDe = (c: Pick<Campo, 'nombre' | 'hoyos' | 'barras' | 'lat' | 'lon'>) => JSON.stringify([
  c.nombre, c.hoyos.map(h => [h.n, h.par, h.hcp]), c.barras.map(b => [b.nombre, b.valor ?? null, b.slope ?? null]), c.lat ?? null, c.lon ?? null,
])

/**
 * «Lo dio de alta Ana el 3 abr 2027 · último cambio: Luis, 9 may 2027». El
 * cambio solo se dice si es de otro o de otro dia; '' si no se sabe nada.
 */
export function autoriaDe(c: Campo, apodo: (id: string) => string): string {
  const alta = c.creadoPor ? `Lo dio de alta ${apodo(c.creadoPor)}${c.creadoEn ? ` el ${diaDeMarca(c.creadoEn)}` : ''}` : ''
  const otroDia = !c.creadoEn || !c.editadoEn || diaDeMarca(c.editadoEn) !== diaDeMarca(c.creadoEn)
  const cambio = c.editadoPor && c.editadoEn && (c.editadoPor !== c.creadoPor || (c.creadoEn && otroDia))
    ? `último cambio: ${apodo(c.editadoPor)}, ${diaDeMarca(c.editadoEn)}` : ''
  return [alta, cambio].filter(Boolean).join(' · ')
}

/** Lo que cambia entre los greens guardados y los de la pantalla: con punto se ponen, con null se borran */
export function cambiosDeGreens(antes: Record<string, Punto> | undefined, ahora: Record<string, Punto>): Record<string, Punto | null> {
  const cambios: Record<string, Punto | null> = {}
  for (const [hoyo, punto] of Object.entries(ahora)) {
    if (escribirPunto(antes?.[hoyo]) !== escribirPunto(punto)) cambios[hoyo] = punto
  }
  for (const hoyo of Object.keys(antes ?? {})) if (!(hoyo in ahora)) cambios[hoyo] = null
  return cambios
}
