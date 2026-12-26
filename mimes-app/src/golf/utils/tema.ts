/**
 * tema.ts — Modo claro u oscuro. Se elige en «Yo» y se queda en el movil: es cosa
 * de la pantalla de cada uno, no de su ficha. Va directo a localStorage y no al
 * almacen del ejemplo, para que el recorrido se vea igual que la app de verdad.
 *
 * Aqui solo se decide el modo y se marca en <html data-tema>; los colores de cada
 * uno estan en golf.css.
 */
import { computed, ref, watchEffect } from 'vue'

export type Tema = 'claro' | 'oscuro' | 'auto'
export type Modo = Exclude<Tema, 'auto'>

export const TEMAS: { id: Tema; texto: string }[] = [
  { id: 'claro', texto: 'Claro' },
  { id: 'oscuro', texto: 'Oscuro' },
  { id: 'auto', texto: 'Como el móvil' },
]
export const TEMA_DE_SERIE: Tema = 'claro'
const CLAVE = 'mimesgolf-tema'

/** El color de la barra del sistema en cada modo: el del cielo de arriba */
export const COLOR_BARRA: Record<Modo, string> = { claro: '#dff3fb', oscuro: '#0a1a30' }
/** El de Mimes Care Corp, que no tiene modos */
const COLOR_BARRA_MIMES = '#5c6bc0'

/** Lo guardado solo vale si es uno de los tres: lo demas, el de serie */
export const comoTema = (guardado: unknown): Tema =>
  TEMAS.some(t => t.id === guardado) ? (guardado as Tema) : TEMA_DE_SERIE

/** El modo que toca: el elegido o, en «Como el móvil», el que tenga puesto el movil */
export const modoDe = (elegido: Tema, movilOscuro: boolean): Modo =>
  elegido === 'auto' ? (movilOscuro ? 'oscuro' : 'claro') : elegido

function leer(): Tema {
  try {
    return comoTema(localStorage.getItem(CLAVE))
  } catch {
    return TEMA_DE_SERIE
  }
}

const movil = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
const movilOscuro = ref(!!movil?.matches)
movil?.addEventListener('change', e => { movilOscuro.value = e.matches })

/** Lo elegido en «Yo» */
export const tema = ref<Tema>(leer())
export const modo = computed(() => modoDe(tema.value, movilOscuro.value))

export function elegirTema(nuevo: Tema) {
  tema.value = nuevo
  try {
    localStorage.setItem(CLAVE, nuevo)
  } catch {
    // Sin sitio donde guardarlo vale para esta vez
  }
}

const enGolf = ref(false)
/** Lo llama el router en cada pantalla: la barra del sistema va con la app en la que se esta */
export const vestir = (golf: boolean) => { enGolf.value = golf }

if (typeof document !== 'undefined') {
  watchEffect(() => {
    document.documentElement.dataset.tema = modo.value
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', enGolf.value ? COLOR_BARRA[modo.value] : COLOR_BARRA_MIMES)
  })
}
