import { describe, expect, it } from 'vitest'
import { PENA, deHilo, hiloDe, hilosDe, juntar, limpiarTexto, marcaDe, masLeido, nombreDeDia, paraMiSinLeer, porDias, recortar, sinLeer, type Mensaje } from '../logica/mensajes'

let n = 0
const m = (de: string, texto: string, mas: Partial<Mensaje> = {}): Mensaje => ({
  id: `m${String(++n).padStart(3, '0')}`, de, para: null, privado: false, texto, en: `2027-04-03T10:${String(n).padStart(2, '0')}:00+00:00`, ...mas,
})
const YO = 'ana'

describe('a que conversacion va cada mensaje', () => {
  it('lo que ve todo el grupo va a la peña, aunque sea para uno', () => {
    expect(hiloDe(m('luis', 'hola'), YO)).toBe(PENA)
    expect(hiloDe(m('luis', 'para ti', { para: YO }), YO)).toBe(PENA)
    expect(hiloDe(m(YO, 'para Luis', { para: 'luis' }), YO)).toBe(PENA)
  })

  it('un privado va a la conversacion con el otro, lo escriba quien lo escriba', () => {
    expect(hiloDe(m('luis', 'secreto', { para: YO, privado: true }), YO)).toBe('luis')
    expect(hiloDe(m(YO, 'respuesta', { para: 'luis', privado: true }), YO)).toBe('luis')
  })

  it('deHilo separa las conversaciones', () => {
    const lista = [m('luis', 'a'), m('luis', 'b', { para: YO, privado: true }), m(YO, 'c', { para: 'eva', privado: true }), m('eva', 'd')]
    expect(deHilo(lista, YO, PENA).map(x => x.texto)).toEqual(['a', 'd'])
    expect(deHilo(lista, YO, 'luis').map(x => x.texto)).toEqual(['b'])
    expect(deHilo(lista, YO, 'eva').map(x => x.texto)).toEqual(['c'])
  })
})

describe('juntar', () => {
  it('añade lo nuevo, cambia lo que ya estaba y quita lo borrado', () => {
    const a = m('luis', 'uno'); const b = m('eva', 'dos'); const c = m('luis', 'tres')
    const junto = juntar([a, b], [{ ...b, borrado: true, texto: '' }, c, { ...a, texto: 'uno bis' }])
    expect(junto.map(x => x.texto)).toEqual(['uno bis', 'tres'])
  })

  it('ordena por fecha aunque lleguen desordenados y con formatos de fecha distintos', () => {
    const viejo = m('luis', 'viejo', { en: '2027-04-03T09:00:00.5+00:00' })
    const medio = m('luis', 'medio', { en: '2027-04-03T09:00:00.750Z' })
    const nuevo = m('luis', 'nuevo', { en: '2027-04-03T11:00:01+02:00' })
    expect(juntar([nuevo], [medio, viejo]).map(x => x.texto)).toEqual(['viejo', 'medio', 'nuevo'])
  })

  it('recortar se queda con los mas recientes de cada conversacion, no de entre todas', () => {
    const privado = m('eva', 'privado viejo', { para: YO, privado: true })
    const chat = Array.from({ length: 10 }, (_, i) => m('luis', `n${i}`))
    const mio = m(YO, 'privado mio', { para: 'luis', privado: true })
    const todos = [privado, ...chat, mio]
    expect(recortar(todos, YO, 3).map(x => x.texto)).toEqual(['privado viejo', 'n7', 'n8', 'n9', 'privado mio'])
    expect(recortar(todos, YO, 10)).toBe(todos)
  })

  it('un borrado que no se tenia no añade nada', () => {
    expect(juntar([], [m('luis', '', { borrado: true })])).toEqual([])
  })
})

describe('lo que queda por leer', () => {
  const a = m('luis', 'peña 1'); const b = m(YO, 'mio'); const c = m('luis', 'privado', { para: YO, privado: true })
  const d = m('eva', 'para ti, a la vista', { para: YO }); const e = m('eva', 'peña 2')
  const lista = [a, b, c, d, e]

  it('sin marcas, todo lo de otros', () => {
    expect(sinLeer(lista, YO, {})).toBe(4)
    expect(sinLeer(lista, YO, {}, PENA)).toBe(3)
    expect(sinLeer(lista, YO, {}, 'luis')).toBe(1)
    expect(paraMiSinLeer(lista, YO, {})).toBe(1)
  })

  it('cada conversacion tiene su marca', () => {
    expect(sinLeer(lista, YO, { [PENA]: a.en })).toBe(3)
    expect(sinLeer(lista, YO, { [PENA]: e.en })).toBe(1)
    expect(sinLeer(lista, YO, { [PENA]: e.en, luis: c.en })).toBe(0)
    expect(paraMiSinLeer(lista, YO, { [PENA]: d.en })).toBe(0)
  })

  it('la marca se compara como instante, no como texto', () => {
    expect(sinLeer([m('luis', 'x', { en: '2027-04-03T12:00:00+02:00' })], YO, { [PENA]: '2027-04-03T10:00:00.000Z' })).toBe(0)
    expect(sinLeer([m('luis', 'x', { en: '2027-04-03T12:00:01+02:00' })], YO, { [PENA]: '2027-04-03T10:00:00.000Z' })).toBe(1)
  })

  it('marcaDe no cuenta los propios: llevan la hora del movil hasta que vuelven del servidor', () => {
    const mio = m(YO, 'recien escrito', { en: '2027-04-03T23:00:00+00:00' })
    expect(marcaDe([...lista, mio], YO, PENA, {})).toBe(e.en)
    expect(marcaDe([mio], YO, PENA, {})).toBeNull()
  })

  it('marcaDe da la del ultimo mensaje solo si adelanta', () => {
    expect(marcaDe(lista, YO, PENA, {})).toBe(e.en)
    expect(marcaDe(lista, YO, PENA, { [PENA]: e.en })).toBeNull()
    expect(marcaDe(lista, YO, 'luis', { [PENA]: e.en })).toBe(c.en)
    expect(marcaDe(lista, YO, 'nadie', {})).toBeNull()
  })

  it('masLeido se queda con la marca mas adelantada de cada una', () => {
    expect(masLeido({ [PENA]: a.en, luis: c.en }, { [PENA]: e.en, eva: d.en })).toEqual({ [PENA]: e.en, luis: c.en, eva: d.en })
    expect(masLeido({ [PENA]: e.en }, { [PENA]: a.en })).toEqual({ [PENA]: e.en })
  })
})

describe('hilosDe', () => {
  it('la peña siempre va primero, aunque este vacia', () => {
    expect(hilosDe([], YO, {})).toEqual([{ hilo: PENA, ultimo: null, sinLeer: 0 }])
  })

  it('luego las privadas, la mas reciente arriba, con su ultimo mensaje y lo que falta por leer', () => {
    const a = m('luis', 'privado viejo', { para: YO, privado: true }); const b = m('eva', 'peña'); const c = m(YO, 'a Eva', { para: 'eva', privado: true })
    const d = m('luis', 'privado nuevo', { para: YO, privado: true }); const e = m('eva', 'de Eva', { para: YO, privado: true })
    const lista = hilosDe([a, b, c, d, e], YO, { luis: a.en })
    expect(lista.map(h => [h.hilo, h.ultimo?.texto, h.sinLeer])).toEqual([[PENA, 'peña', 1], ['eva', 'de Eva', 1], ['luis', 'privado nuevo', 1]])
  })
})

describe('para enseñarlos', () => {
  it('porDias parte por el dia del movil', () => {
    const lista = [m('luis', 'a', { en: '2027-04-03T10:00:00Z' }), m('luis', 'b', { en: '2027-04-03T11:00:00Z' }), m('luis', 'c', { en: '2027-04-05T10:00:00Z' })]
    expect(porDias(lista).map(d => [d.dia, d.mensajes.length])).toEqual([['2027-04-03', 2], ['2027-04-05', 1]])
    expect(porDias([])).toEqual([])
  })

  it('nombreDeDia dice hoy, ayer o la fecha', () => {
    const fecha = (d: string) => `el ${d}`
    expect(nombreDeDia('2027-04-03', '2027-04-03', fecha)).toBe('Hoy')
    expect(nombreDeDia('2027-04-02', '2027-04-03', fecha)).toBe('Ayer')
    expect(nombreDeDia('2027-03-31', '2027-04-01', fecha)).toBe('Ayer')
    expect(nombreDeDia('2027-04-01', '2027-04-03', fecha)).toBe('el 2027-04-01')
  })

  it('limpiarTexto quita lo que sobra y rechaza lo vacio o lo demasiado largo', () => {
    expect(limpiarTexto('  hola  ')).toBe('hola')
    expect(limpiarTexto('uno\r\n\r\n\r\n\r\ndos')).toBe('uno\n\ndos')
    expect(limpiarTexto('   \n ')).toBeNull()
    expect(limpiarTexto('\u200B\u00A0 \uFEFF')).toBeNull()
    expect(limpiarTexto('\u200Bhola\u200B')).toBe('hola')
    expect(limpiarTexto('a'.repeat(500))).toHaveLength(500)
    expect(limpiarTexto('a'.repeat(501))).toBeNull()
  })
})
