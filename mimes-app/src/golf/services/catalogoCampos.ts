/**
 * catalogoCampos.ts — El catalogo publico de campos de golf: un archivo que se
 * publica junto a la web (sale de OpenStreetMap, ver scripts/campos-golf.sh).
 */
import type { CampoCatalogo } from '../logica/cercania'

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
