/**
 * catalogoCampos.ts — El catalogo publico de campos de golf y la ubicacion del
 * movil. El catalogo es un archivo que se publica junto a la web (sale de
 * OpenStreetMap, ver scripts/campos-golf.sh); la ubicacion no sale del movil.
 */
import type { CampoCatalogo } from '../logica/cercania'
import type { Punto } from '../logica/tipos'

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

async function descargar(): Promise<CampoCatalogo[] | null> {
  try {
    const respuesta = await fetch(DIRECCION)
    if (!respuesta.ok) return null
    const campos = await respuesta.json() as CampoCatalogo[]
    if (!Array.isArray(campos)) return null
    try { localStorage.setItem(CLAVE, JSON.stringify({ en: Date.now(), campos } satisfies Guardado)) } catch { /* sin sitio: se vuelve a bajar */ }
    return campos
  } catch {
    return null
  }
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

/** Si el movil ya dio permiso de ubicacion a esta web: se puede mirar sin molestar */
export async function ubicacionPermitida(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'
  } catch {
    return false
  }
}

/** Donde esta el movil, o null si no se puede o no se quiere. La primera vez pregunta el navegador */
export function pedirUbicacion(limiteMs = 12_000): Promise<Punto | null> {
  return new Promise((resolver) => {
    if (!('geolocation' in navigator)) return resolver(null)
    navigator.geolocation.getCurrentPosition(
      p => resolver([p.coords.latitude, p.coords.longitude]),
      () => resolver(null),
      { enableHighAccuracy: true, timeout: limiteMs, maximumAge: 60_000 },
    )
  })
}
