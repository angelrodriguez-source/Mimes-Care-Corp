/**
 * botonMas.ts — Los botones flotantes: lo que añade el (+) en cada pantalla y donde
 * ha dejado cada boton quien lo usa. El sitio se guarda como proporcion del hueco
 * libre de la pantalla, no en puntos: asi vale igual al girar el movil o en otro mas grande.
 */
import { nextTick } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import type { NombreIcono } from '../components/IconoLinea.vue'
import { almacen } from '../guia/modo'

/** Algo que se puede añadir desde la pantalla en la que se esta */
export interface AccionMas {
  texto: string
  icono: NombreIcono
  /** Una linea que lo aclara cuando hay varias cosas entre las que elegir */
  detalle?: string
  /** A donde lleva... */
  a?: RouteLocationRaw
  /** ...o lo que hace... */
  hacer?: () => void
  /** ...o entre que se elige despues (a quien se escribe, por ejemplo) */
  entre?: AccionMas[]
}

/** Donde esta el boton dentro de su hueco: 0 = arriba o a la izquierda, 1 = abajo o a la derecha */
export interface Sitio { x: number; y: number }

/**
 * Los botones flotantes que hay. Cada uno recuerda su sitio: las pantallas en las
 * que salen no se parecen, y lo que no estorba en una estorba en la otra.
 */
export type Flotante = 'mas' | 'caddy'
/** Abajo a la derecha, donde cae el pulgar */
export const SITIO_DE_SERIE: Sitio = { x: 1, y: 1 }
/** El caddy, abajo a la izquierda: a la derecha de la partida estan los + y − de los golpes */
const DE_SERIE: Record<Flotante, Sitio> = { mas: SITIO_DE_SERIE, caddy: { x: 0, y: 1 } }
/** Lo que hay que arrastrarlo para que cuente como moverlo y no como tocarlo */
export const UMBRAL_ARRASTRE = 8
/** Lo que lo mueve cada flecha del teclado */
export const PASO_TECLADO = 0.05

const clave = (cual: Flotante) => `mimesgolf-${cual}`
const entre0y1 = (n: number) => Math.min(1, Math.max(0, n))

/** El sitio que corresponde a un punto de la pantalla, sin salirse del hueco */
export function sitioEn(punto: { x: number; y: number }, hueco: { left: number; top: number; width: number; height: number }): Sitio {
  return {
    x: hueco.width > 0 ? entre0y1((punto.x - hueco.left) / hueco.width) : SITIO_DE_SERIE.x,
    y: hueco.height > 0 ? entre0y1((punto.y - hueco.top) / hueco.height) : SITIO_DE_SERIE.y,
  }
}

export const mover = (sitio: Sitio, dx: number, dy: number): Sitio => ({ x: entre0y1(sitio.x + dx), y: entre0y1(sitio.y + dy) })

/** Donde lo dejo la ultima vez; si no hay nada guardado (o no se entiende), en su sitio de serie */
export function leerSitio(cual: Flotante = 'mas'): Sitio {
  try {
    const guardado: unknown = JSON.parse(almacen.getItem(clave(cual)) ?? 'null')
    const { x, y } = (guardado ?? {}) as Partial<Sitio>
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) return { x: entre0y1(x), y: entre0y1(y) }
  } catch { /* lo guardado no vale: como si no hubiera */ }
  return { ...DE_SERIE[cual] }
}

export function guardarSitio(sitio: Sitio, cual: Flotante = 'mas') {
  try {
    almacen.setItem(clave(cual), JSON.stringify(sitio))
  } catch { /* sin sitio en el movil: se queda donde esta hasta cerrar la app */ }
}

/**
 * Lo que se abre al tocar el (+) puede caer fuera de la vista (se toca desde cualquier
 * punto de la pagina): se trae su principio a la pantalla y, si empieza por algo que
 * se escribe (marcado con `data-primero`), se deja ahi el cursor.
 */
export function traerALaVista(formulario: () => HTMLElement | null | undefined) {
  void nextTick(() => {
    const el = formulario()
    el?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    el?.querySelector<HTMLElement>('[data-primero]')?.focus({ preventScroll: true })
  })
}
