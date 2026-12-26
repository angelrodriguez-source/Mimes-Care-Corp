import { describe, expect, it } from 'vitest'
import { alAzar, esEmoji, frasesDe, limpiarFrase, titularPique, type Frase } from '../logica/piques'

const f = (id: string, clase: Frase['clase'], texto: string): Frase => ({ id, clase, emoji: '🤡', texto, de: null })
const LISTA = [f('1', 'insulto', 'uno'), f('2', 'halago', 'dos'), f('3', 'insulto', 'tres')]

describe('emoticonos', () => {
  it('vale uno o varios, tambien los compuestos', () => {
    expect(esEmoji('😈')).toBe(true)
    expect(esEmoji('🏖️')).toBe(true)
    expect(esEmoji('👨‍👩‍👧')).toBe(true)
    expect(esEmoji('🔥🔥')).toBe(true)
  })

  it('no valen letras, cifras, espacios, marcas ni nada', () => {
    for (const bueno of ['⛳', '🇪🇸', '👍🏽', '❤️', '☠️', '🤦‍♂️', '©', '‼️']) expect(esEmoji(bueno), bueno).toBe(true)
    for (const malo of ['', 'a', 'ñ', '7', 'Привет', '你好', ':-)', '!!!', '&', "'", '😈 😈', 'x😈', '<b>', '"', ' ', '😈'.repeat(17)]) expect(esEmoji(malo), malo).toBe(false)
    // Lo que no se ve, lo que da la vuelta al texto y las piezas de union solas
    for (const malo of ['\u200B', '\u00A0', '\u202E', '\uFEFF', '\u00AD', '\uFE0F', '\u200D', '\u{1F3FD}', '\u0301\u0301', '😈\u202E', '\u200B😈', '😈\n']) expect(esEmoji(malo), JSON.stringify(malo)).toBe(false)
  })
})

describe('frases', () => {
  it('limpiarFrase la deja en una linea y rechaza la vacia o la larga', () => {
    expect(limpiarFrase('  Juegas   como un\npato  ')).toBe('Juegas como un pato')
    expect(limpiarFrase(' x ')).toBeNull()
    expect(limpiarFrase('a'.repeat(141))).toBeNull()
    expect(limpiarFrase('a'.repeat(140))).toHaveLength(140)
    // Lo que no se ve no cuenta ni se guarda; los emoticonos compuestos no se rompen
    for (const vacia of ['\u00A0\u00A0\u00A0', '\u200B\u200B\u200B\u200B', 'a\u200D\u200D\u200D\uFEFF', '😈x']) expect(limpiarFrase(vacia), JSON.stringify(vacia)).toBeNull()
    expect(limpiarFrase('\u202EAl\u00A0revés \u200Bno vale 👨‍👩‍👧 ni\u2003así\u200B')).toBe('Al revés no vale 👨‍👩‍👧 ni así')
    expect(limpiarFrase('😈'.repeat(140))).not.toBeNull()
  })

  it('frasesDe da las de su clase, lo ultimo arriba', () => {
    expect(frasesDe(LISTA, 'insulto').map(x => x.id)).toEqual(['3', '1'])
    expect(frasesDe(LISTA, 'halago').map(x => x.id)).toEqual(['2'])
  })

  it('alAzar saca una de su clase, y nada si no hay', () => {
    expect(alAzar(LISTA, 'insulto', 0)?.id).toBe('1')
    expect(alAzar(LISTA, 'insulto', 0.99)?.id).toBe('3')
    expect(alAzar(LISTA, 'insulto', 1)?.id).toBe('3')
    expect(alAzar([], 'halago')).toBeUndefined()
  })
})

describe('titularPique', () => {
  const apodo = (id: string) => ({ a: 'Ana', l: 'Luis', e: 'Eva' })[id] ?? '?'
  it('lo cuenta segun quien mira', () => {
    expect(titularPique('insulto', 'l', 'a', 'e', apodo)).toBe('Luis insulta a Ana')
    expect(titularPique('insulto', 'l', 'a', 'a', apodo)).toBe('Te insulta Luis')
    expect(titularPique('halago', 'a', 'l', 'a', apodo)).toBe('Halagas a Luis')
    expect(titularPique('halago', 'e', 'a', 'a', apodo)).toBe('Te halaga Eva')
  })
})
