import { describe, expect, it } from 'vitest'
import { autoriaDe, cambiosDeGreens, escribirPunto, huellaDe, esGreensCatalogo, greensEn, leerPunto, nombreLlano, parecidos, repetidos } from '../logica/campos'
import type { Campo } from '../logica/tipos'

const hoyos = (pares: string) => [...pares].map((par, i) => ({ n: i + 1, par: Number(par), hcp: i + 1 }))
const campo = (id: string, nombre: string, sitio: [number, number] | null = null, pares = '434534434', mas: Partial<Campo> = {}): Campo => ({
  id, nombre, hoyos: hoyos(pares), barras: [], ...(sitio ? { lat: sitio[0], lon: sitio[1] } : {}), ...mas,
})

describe('leerPunto y escribirPunto', () => {
  it('lee lo que se copia de un mapa', () => {
    expect(leerPunto('43.53581, -6.95351')).toEqual([43.53581, -6.95351])
    expect(leerPunto('  43.53581 -6.95351 ')).toEqual([43.53581, -6.95351])
    expect(leerPunto('43,53581; -6,95351')).toEqual([43.53581, -6.95351])
    expect(leerPunto('43,53581, -6,95351')).toEqual([43.53581, -6.95351])
    expect(leerPunto('40, -3')).toEqual([40, -3])
  })

  it('con la letra del hemisferio, sur y oeste son negativos', () => {
    expect(leerPunto('43.5358° N, 6.9535° W')).toEqual([43.5358, -6.9535])
    expect(leerPunto('43.5358 N 6.9535 O')).toEqual([43.5358, -6.9535])
    expect(leerPunto('N 43,5358 W 6,9535')).toEqual([43.5358, -6.9535])
    expect(leerPunto('36.5 S, 6.2 E')).toEqual([-36.5, 6.2])
    expect(leerPunto('6.9535° W, 43.5358° N')).toEqual([43.5358, -6.9535])
    expect(leerPunto('43.5358n, -6.9535w')).toEqual([43.5358, -6.9535])
  })

  it('una letra suelta, dos latitudes o minutos y segundos no se adivinan', () => {
    expect(leerPunto('43.5358 N, 6.9535')).toBeUndefined()
    expect(leerPunto('43.5358 N, 6.9535 S')).toBeUndefined()
    expect(leerPunto('43° 32\' 9" N, 6° 57\' 12" W')).toBeUndefined()
    expect(leerPunto('43 32 9, 6 57 12')).toBeUndefined()
  })

  it('vacio no es un error; lo que no se entiende, si', () => {
    expect(leerPunto('')).toBeNull()
    expect(leerPunto('   ')).toBeNull()
    expect(leerPunto('43.53581')).toBeUndefined()
    expect(leerPunto('43.5, -6.9, 12')).toBeUndefined()
    expect(leerPunto('green del 7')).toBeUndefined()
    expect(leerPunto('143.5, -6.9')).toBeUndefined()
    expect(leerPunto('43.5, -186.9')).toBeUndefined()
    expect(leerPunto('https://maps.example/43.5,-6.9')).toBeUndefined()
  })

  it('escribe con cinco decimales, y lo escrito se vuelve a leer igual', () => {
    expect(escribirPunto([43.535812345, -6.9535])).toBe('43.53581, -6.95350')
    expect(escribirPunto(null)).toBe('')
    expect(leerPunto(escribirPunto([43.53581, -6.95351]))).toEqual([43.53581, -6.95351])
  })
})

describe('campos que parecen el mismo', () => {
  it('el nombre se compara sin las palabras de relleno', () => {
    expect(nombreLlano('Campo de Golf de Castropol')).toBe('castropol')
    expect(nombreLlano('Castropol')).toBe('castropol')
    expect(nombreLlano('Real Club de Golf La Coruña')).toBe('coruna')
    expect(nombreLlano('Golf Sur · Norte')).toBe('norte sur')
  })

  it('se llaman igual, aunque uno no tenga sitio', () => {
    const lista = [campo('a', 'Campo de Golf de Castropol', [43.5358, -6.9535]), campo('b', 'Castropol'), campo('c', 'Cierro Grande')]
    expect(parecidos(lista, { nombre: 'Golf Castropol', sitio: null }).map(c => c.id)).toEqual(['a', 'b'])
    expect(repetidos(lista)).toEqual({ a: [lista[1]], b: [lista[0]] })
  })

  it('estan en el mismo sitio con los mismos pares, se llamen como se llamen', () => {
    const lista = [campo('a', 'Castropol', [43.5358, -6.9535]), campo('b', 'El de la ría', [43.5361, -6.9541])]
    expect(Object.keys(repetidos(lista))).toEqual(['a', 'b'])
  })

  it('dos recorridos del mismo club no son un campo repetido', () => {
    const lista = [campo('a', 'Golf Sur · Norte', [36.5, -4.9], '434534434'), campo('b', 'Golf Sur · Sur', [36.5, -4.9], '534534434')]
    expect(repetidos(lista)).toEqual({})
    // Pero al dar de alta uno nuevo alli, sin tarjeta aun, se avisa de los que hay
    expect(parecidos(lista, { nombre: 'Otro', sitio: [36.5, -4.9] }).map(c => c.id)).toEqual(['a', 'b'])
  })

  it('lejos y con otro nombre, nada; y ni el mismo ni los retirados cuentan', () => {
    const lista = [campo('a', 'Castropol', [43.5358, -6.9535]), campo('b', 'Cierro Grande', [43.55, -6.9]), campo('c', 'Castropol', null, '434534434', { retirado: true })]
    expect(repetidos(lista)).toEqual({})
    expect(parecidos(lista, { id: 'a', nombre: 'Castropol', sitio: [43.5358, -6.9535] })).toEqual([])
  })

  it('un nombre hecho solo de relleno no casa con todo', () => {
    const lista = [campo('a', 'Club de Golf'), campo('b', 'Campo de Golf')]
    expect(repetidos(lista)).toEqual({})
  })
})

describe('los greens del mapa', () => {
  const lista = [{ s: [43.5358, -6.9535] as [number, number], g: { 1: [43.5359, -6.9536] as [number, number], 9: [43.5349, -6.9528] as [number, number] } }]

  it('son los del campo que esta en ese sitio', () => {
    expect(greensEn(lista, [43.5358, -6.9535])).toBe(lista[0]!.g)
    expect(greensEn(lista, [43.5362, -6.9535])).toBe(lista[0]!.g)
    expect(greensEn(lista, [43.54, -6.9535])).toEqual({})
    expect(greensEn(lista, null)).toEqual({})
    expect(greensEn([], [43.5358, -6.9535])).toEqual({})
  })

  it('lo bajado se comprueba antes de usarlo', () => {
    expect(esGreensCatalogo(lista[0])).toBe(true)
    expect(esGreensCatalogo({ s: [43, -6], g: {} })).toBe(true)
    expect(esGreensCatalogo(null)).toBe(false)
    expect(esGreensCatalogo({ s: [43], g: {} })).toBe(false)
    expect(esGreensCatalogo({ s: [43, -6], g: { 19: [43, -6] } })).toBe(false)
    expect(esGreensCatalogo({ s: [43, -6], g: { 1: [143, -6] } })).toBe(false)
    expect(esGreensCatalogo({ s: [43, -6], g: { 1: '43,-6' } })).toBe(false)
  })
})

describe('cambiosDeGreens', () => {
  it('solo lo que cambia: lo nuevo, lo movido y lo quitado', () => {
    const antes = { 1: [43.1, -6.1] as [number, number], 2: [43.2, -6.2] as [number, number], 3: [43.3, -6.3] as [number, number] }
    expect(cambiosDeGreens(antes, { 1: [43.1, -6.1], 2: [43.25, -6.2], 4: [43.4, -6.4] }))
      .toEqual({ 2: [43.25, -6.2], 3: null, 4: [43.4, -6.4] })
  })

  it('sin cambios no hay nada que mandar', () => {
    expect(cambiosDeGreens({ 1: [43.1, -6.1] }, { 1: [43.1000001, -6.1] })).toEqual({})
    expect(cambiosDeGreens(undefined, {})).toEqual({})
    expect(cambiosDeGreens(undefined, { 7: [43, -6] })).toEqual({ 7: [43, -6] })
  })
})

describe('huellaDe', () => {
  it('es la misma venga el campo del movil o del servidor', () => {
    const mio = campo('a', 'Castropol', [43.5358, -6.9535], '434', { barras: [{ nombre: 'Amarillas', valor: 70.1, slope: 120 }] })
    const suyo = { ...mio, hoyos: mio.hoyos.map(h => ({ hcp: h.hcp, n: h.n, par: h.par })), greens: { 1: [43.5, -6.9] as [number, number] }, editadoPor: 'x', retirado: false }
    expect(huellaDe(suyo)).toBe(huellaDe(mio))
  })

  it('cambia con el nombre, un par, un handicap, una barra o el sitio', () => {
    const base = campo('a', 'Castropol', [43.5358, -6.9535], '434')
    const huella = huellaDe(base)
    expect(huellaDe({ ...base, nombre: 'Castropol 9' })).not.toBe(huella)
    expect(huellaDe(campo('a', 'Castropol', [43.5358, -6.9535], '435'))).not.toBe(huella)
    expect(huellaDe({ ...base, hoyos: base.hoyos.map(h => ({ ...h, hcp: 4 - h.hcp })) })).not.toBe(huella)
    expect(huellaDe({ ...base, barras: [{ nombre: 'Rojas' }] })).not.toBe(huella)
    expect(huellaDe({ ...base, lat: 43.6 })).not.toBe(huella)
    expect(huellaDe(campo('a', 'Castropol', null, '434'))).not.toBe(huella)
  })
})

describe('autoriaDe', () => {
  const apodo = (id: string) => ({ a: 'Ana', l: 'Luis' })[id] ?? 'Jugador'
  const con = (mas: Partial<Campo>) => autoriaDe(campo('c', 'Castropol', null, '434', mas), apodo)

  it('quien lo dio de alta y, si es otro o es otro dia, quien lo cambio', () => {
    expect(con({ creadoPor: 'a', creadoEn: '2027-04-03T10:00:00Z', editadoPor: 'a', editadoEn: '2027-04-03T10:00:00Z' })).toBe('Lo dio de alta Ana el 3 abr 2027')
    expect(con({ creadoPor: 'a', creadoEn: '2027-04-03T10:00:00Z', editadoPor: 'l', editadoEn: '2027-04-03T11:00:00Z' }))
      .toBe('Lo dio de alta Ana el 3 abr 2027 · último cambio: Luis, 3 abr 2027')
    expect(con({ creadoPor: 'a', creadoEn: '2027-04-03T10:00:00Z', editadoPor: 'a', editadoEn: '2027-05-09T11:00:00Z' }))
      .toBe('Lo dio de alta Ana el 3 abr 2027 · último cambio: Ana, 9 may 2027')
  })

  it('los campos de antes de llevar la cuenta no tienen fecha de alta', () => {
    expect(con({ creadoPor: 'a', creadoEn: null, editadoPor: 'a', editadoEn: '2027-04-03T10:00:00Z' })).toBe('Lo dio de alta Ana')
    expect(con({ creadoPor: 'a', creadoEn: null, editadoPor: 'l', editadoEn: '2027-04-03T10:00:00Z' })).toBe('Lo dio de alta Ana · último cambio: Luis, 3 abr 2027')
    expect(con({})).toBe('')
  })
})
