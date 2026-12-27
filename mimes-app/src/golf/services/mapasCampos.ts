/**
 * mapasCampos.ts — Los planos de los campos: se publican junto a la web, uno
 * por campo y solo de los que se han pedido (scripts/mapas-campos.sh). El que
 * se baja se queda en el movil: en el campo puede no haber cobertura.
 */
import { entradaEn, esEntradaMapa, esMapaCampo, type EntradaMapa, type MapaCampo } from '../logica/mapaHoyo'
import type { Punto } from '../logica/tipos'

const BASE = `${import.meta.env.BASE_URL}datos/mapas-v1/`
const CLAVE = 'mimesgolf-mapas'
/** Los planos de los ultimos campos jugados: mas no caben comodos en el movil */
const GUARDADOS = 6

interface Guardado {
  indice: EntradaMapa[]
  mapas: Record<string, { en: number; mapa: MapaCampo }>
}

function leerGuardado(): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Partial<Guardado> | null
    return {
      indice: Array.isArray(g?.indice) ? g.indice.filter(esEntradaMapa) : [],
      mapas: Object.fromEntries(Object.entries(g?.mapas ?? {}).filter(([, m]) => esMapaCampo(m?.mapa))),
    }
  } catch {
    return { indice: [], mapas: {} }
  }
}

function guardar(cambio: (g: Guardado) => void) {
  const g = leerGuardado()
  cambio(g)
  const recientes = Object.entries(g.mapas).sort(([, a], [, b]) => b.en - a.en).slice(0, GUARDADOS)
  try { localStorage.setItem(CLAVE, JSON.stringify({ indice: g.indice, mapas: Object.fromEntries(recientes) } satisfies Guardado)) } catch { /* sin sitio: se vuelve a bajar */ }
}

async function bajar(fichero: string): Promise<unknown> {
  try {
    const respuesta = await fetch(`${BASE}${fichero}.json`)
    return respuesta.ok ? await respuesta.json() as unknown : null
  } catch {
    return null
  }
}

async function bajarIndice(): Promise<EntradaMapa[] | null> {
  const lista = await bajar('indice')
  if (!Array.isArray(lista)) return null
  const indice = lista.filter(esEntradaMapa)
  guardar((g) => { g.indice = indice })
  return indice
}

async function bajarMapa(fichero: string): Promise<MapaCampo | null> {
  const mapa = await bajar(fichero)
  if (!esMapaCampo(mapa)) return null
  guardar((g) => { g.mapas[fichero] = { en: Date.now(), mapa } })
  return mapa
}

/**
 * El plano del campo que esta en ese sitio (o, si no esta situado, el del campo
 * de ese green); null si no lo tiene. Con una copia en el movil se responde con
 * ella sin esperar a la red, y se renueva por detras.
 */
export async function cargarMapa(sitio: Punto | null, green: Punto | null = null): Promise<MapaCampo | null> {
  if (!sitio && !green) return null
  const guardado = leerGuardado()
  const sabida = entradaEn(guardado.indice, sitio, green)
  const copia = sabida ? guardado.mapas[sabida.f]?.mapa : undefined
  const fresco = (async () => {
    const entrada = entradaEn(await bajarIndice() ?? guardado.indice, sitio, green)
    return entrada ? await bajarMapa(entrada.f) ?? guardado.mapas[entrada.f]?.mapa ?? null : null
  })()
  return copia ?? fresco
}
