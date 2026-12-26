/**
 * catalogoCampos.ts — Lo que se sabe de los campos sin que nadie lo teclee: dos
 * archivos que se publican junto a la web. El catalogo (nombre y sitio) y los
 * greens salen de OpenStreetMap (scripts/campos-golf.sh); las tarjetas (pares,
 * handicaps y barras), de scripts/tarjetas-app.py.
 */
import type { CampoCatalogo } from '../logica/cercania'
import { esGreensCatalogo, type GreensCatalogo } from '../logica/campos'
import { esTarjeta, type TarjetaCampo } from '../logica/tarjetas'

const DIRECCION = `${import.meta.env.BASE_URL}datos/campos.json`
const CLAVE = 'mimesgolf-catalogo'
const CADUCA_MS = 7 * 86_400_000

interface Guardado { en: number; campos: CampoCatalogo[] }

function leerGuardado(): Guardado | null {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Guardado | null
    return Array.isArray(guardado?.campos) ? guardado : null
  } catch {
    return null
  }
}

/** Una lista publicada junto a la web; null si no se ha podido bajar */
async function bajar<T>(direccion: string): Promise<T[] | null> {
  try {
    const respuesta = await fetch(direccion)
    if (!respuesta.ok) return null
    const lista = await respuesta.json() as T[]
    return Array.isArray(lista) ? lista : null
  } catch {
    return null
  }
}

async function descargar(): Promise<CampoCatalogo[] | null> {
  const campos = await bajar<CampoCatalogo>(DIRECCION)
  if (!campos) return null
  try { localStorage.setItem(CLAVE, JSON.stringify({ en: Date.now(), campos } satisfies Guardado)) } catch { /* sin sitio: se vuelve a bajar */ }
  return campos
}

let pedido: Promise<CampoCatalogo[]> | null = null

/** El catalogo: de la copia del movil si es reciente, y si no de la red. Vacio si no hay forma */
export function cargarCatalogo(): Promise<CampoCatalogo[]> {
  pedido ??= (async () => {
    const guardado = leerGuardado()
    if (guardado && Date.now() - guardado.en < CADUCA_MS) return guardado.campos
    const campos = await descargar() ?? guardado?.campos ?? []
    if (!campos.length) pedido = null // que la proxima vez lo vuelva a intentar
    return campos
  })()
  return pedido
}

let tarjetas: Promise<TarjetaCampo[]> | null = null

/** Las tarjetas de los campos. No se guardan en el movil: sin red no hay, y se teclea como siempre */
export function cargarTarjetas(): Promise<TarjetaCampo[]> {
  // El numero va con el formato: si cambia, las versiones viejas de la app siguen leyendo el suyo
  tarjetas ??= bajar<unknown>(`${import.meta.env.BASE_URL}datos/tarjetas-v1.json`).then((lista) => {
    if (!lista) tarjetas = null // que la proxima vez lo vuelva a intentar
    return (lista ?? []).filter(esTarjeta)
  })
  return tarjetas
}

let greens: Promise<GreensCatalogo[]> | null = null

/** El centro de los greens que trae OpenStreetMap, campo a campo. Como las tarjetas: sin red no hay */
export function cargarGreens(): Promise<GreensCatalogo[]> {
  greens ??= bajar<unknown>(`${import.meta.env.BASE_URL}datos/greens-v1.json`).then((lista) => {
    if (!lista) greens = null
    return (lista ?? []).filter(esGreensCatalogo)
  })
  return greens
}
