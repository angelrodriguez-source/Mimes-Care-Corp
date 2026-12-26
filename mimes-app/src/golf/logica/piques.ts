/**
 * piques.ts — Insultos (de los de reirse) y halagos entre compañeros: una
 * frase con su emoticono que se le suelta a alguien. Puro.
 */

export type Clase = 'insulto' | 'halago'

/** Una frase de la lista de la peña. Sin `de`, de las que vienen de serie */
export interface Frase {
  id: string
  clase: Clase
  emoji: string
  texto: string
  de: string | null
}

/** Lo que lleva un mensaje cuando es un pique */
export interface Pique {
  clase: Clase
  emoji: string
}

export const CLASES: Record<Clase, { nombre: string; plural: string; verbo: string; emoji: string }> = {
  insulto: { nombre: 'Insulto', plural: 'Insultos', verbo: 'Insultar', emoji: '😈' },
  halago: { nombre: 'Halago', plural: 'Halagos', verbo: 'Halagar', emoji: '😇' },
}

/** Emoticonos a mano para una frase nueva */
export const EMOJIS: Record<Clase, string[]> = {
  insulto: ['🤡', '🐢', '🌲', '🏖️', '💦', '🪓', '🙈', '🧲', '🤦', '💩', '🦆', '😴'],
  halago: ['🔥', '🎯', '👑', '🚀', '🧊', '🏆', '👏', '🦅', '💪', '🍻', '🤩', '⛳'],
}

export const LARGO_FRASE = 140

// Lo mismo que comprueba el servidor (golf_emoji_ok y golf_frase_limpia): por lista de lo que
// vale, para que no cuele nada invisible ni que de la vuelta al texto.
/** Simbolos y emoticonos que se ven, sin los de los planos altos */
const SIMBOLOS = String.raw`\u{A9}\u{AE}\u{203C}\u{2049}\u{2122}\u{2139}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{24C2}\u{25A0}-\u{27BF}\u{2900}-\u{297F}\u{2B00}-\u{2BFF}\u{3030}\u{303D}\u{3297}\u{3299}`
/** Todo son emoticonos o sus piezas de union: variante, tono de piel, banderas */
const SOLO_EMOJIS = new RegExp(String.raw`^[${SIMBOLOS}\u{200D}\u{FE0F}\u{1F000}-\u{1FAFF}\u{E0020}-\u{E007F}]+$`, 'u')
/** Y alguno se ve: las piezas de union solas no son un emoticono */
const SE_VE = new RegExp(String.raw`[${SIMBOLOS}\u{1F000}-\u{1F3FA}\u{1F400}-\u{1FAFF}]`, 'u')
const INVISIBLES = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF9-\uFFFB]/g
const BLANCOS = /[\s\u0000-\u001F\u007F-\u009F]+/g

/** Lo que admite el servidor por emoticono: uno o varios, cortos, y nada mas */
export const esEmoji = (e: string) => [...e].length <= 16 && SOLO_EMOJIS.test(e) && SE_VE.test(e)

/** La frase lista para guardar: en una linea, sin espacios de sobra ni caracteres que no se ven; null si no vale */
export function limpiarFrase(texto: string): string | null {
  const limpia = texto.replace(INVISIBLES, '').replace(BLANCOS, ' ').replace(/^[ \u200D\uFE0E\uFE0F]+|[ \u200D]+$/g, '')
  const largo = [...limpia].length
  return largo >= 3 && largo <= LARGO_FRASE ? limpia : null
}

/** Las de una clase, las mas nuevas arriba: lo recien añadido se ve */
export const frasesDe = (frases: Frase[], clase: Clase) => frases.filter(f => f.clase === clase).reverse()

/** Una cualquiera de esa clase; `suerte` va de 0 a 1 */
export function alAzar(frases: Frase[], clase: Clase, suerte = Math.random()): Frase | undefined {
  const suyas = frases.filter(f => f.clase === clase)
  return suyas[Math.min(suyas.length - 1, Math.floor(suerte * suyas.length))]
}

/** «Luis insulta a Ana», «Te halaga Eva», «Halagas a Luis» */
export function titularPique(clase: Clase, de: string, para: string, yo: string, apodo: (id: string) => string): string {
  const [yoHago, hace] = clase === 'insulto' ? ['Insultas', 'insulta'] : ['Halagas', 'halaga']
  if (de === yo) return `${yoHago} a ${apodo(para)}`
  return para === yo ? `Te ${hace} ${apodo(de)}` : `${apodo(de)} ${hace} a ${apodo(para)}`
}
